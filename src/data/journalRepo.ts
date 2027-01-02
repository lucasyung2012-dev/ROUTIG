import { addDays, toDateKey } from '@/domain/dates';
import { isSleep } from '@/domain/night';
import { dayState } from '@/domain/habits';
import { setHabitLog } from './habitsRepo';
import { mendLines, mendTitle } from '@/domain/mendLines';
import { getDb } from './db';
import { completeStop, uncheckStop } from './routeRepo';
import { loadHistory } from './historyRepo';
import { isFileUsed } from './libraryRepo';
import { storeNoteFile } from './notesRepo';
import { newId, nowIso } from '@/domain/ids';
import type { ChangeEntry } from '@/domain/entity';
import type { DateKey } from '@/domain/dates';
import { fromMinutes, occurrencesInRange } from '@/domain/events';
import { cleanPatch, monthDays, placeLine, type JournalDay, type JournalLine, type JournalPatch, type JournalSheet, type JournalThing } from '@/domain/journal';
import { stampParts } from '@/domain/journalMerge';
import { editFeel, learnKey, putMood, sayFeel, type Feel, type MoodId } from '@/domain/moods';
import { iconFor, type RouteIcon } from '@/domain/routeIcons';
import { goalsOf } from '@/domain/habitLink';
import { routeOf, type RouteLog, type Stop } from '@/domain/route';
import { isSeason } from '@/domain/seasons';

export interface JournalHabit {
  id: string;
  name: string;
  color: string;
  goalIcon: RouteIcon | null;
}
export interface JournalMonth {
  month: string;
  habits: JournalHabit[];
  days: JournalSheet[];
  /** Primeiro mês com alguma coisa guardada. */
  first: string;
}

async function log(entry: Omit<ChangeEntry, 'at' | 'seq'>): Promise<void> {
  await getDb().changelog.add({ at: nowIso(), ...entry });
}

const idOf = (date: DateKey) => `jday-${date}`;

export const loadJournalMonth = async (month: string, today: DateKey): Promise<JournalMonth> => ({ month, ...(await loadSheets(monthDays(month), today)) });

/** As folhas de uma sequência de dias, com tudo o que os módulos sabem deles. */
export async function loadSheets(dates: readonly DateKey[], today: DateKey): Promise<Omit<JournalMonth, 'month'>> {
  const db = getDb();
  const [from, to] = [dates[0]!, dates[dates.length - 1]!];
  const [entries, history, habits, goals, events, skips] = await Promise.all([
    db.journalDays.filter((d) => !d.deletedAt).toArray(),
    loadHistory(true),
    db.habits.filter((h) => !h.deletedAt).sortBy('order'),
    db.goals.filter((g) => !g.deletedAt).toArray(),
    db.events.filter((e) => !e.deletedAt).toArray(),
    db.routeLogs.where('date').between(from, to, true, true).filter((l) => l.kind === 'skip' && l.source === 'event' && !l.deletedAt).toArray(),
  ]);
  const inMonth = history.filter((d) => d.date >= from && d.date <= to);
  const used = new Set(inMonth.filter((d) => d.source === 'habit').map((d) => d.refId));
  // Hábito apagado não conta mais: senão a folha dizia "4 de 3".
  const alive = new Set<string | null>(habits.map((h) => h.id));
  const planned = events.filter((e) => !isSeason(e)).flatMap((e) => occurrencesInRange(e, from, to)).filter((o) => o.date <= today);
  const first = [...entries.map((e) => e.date), ...history.map((d) => d.date), today].sort()[0]!.slice(0, 7);
  return {
    first,
    habits: habits
      .filter((h) => !h.archived || used.has(h.id))
      .map((h) => {
        const own = goalsOf(h, goals);
        const g = own.length === 1 ? own[0] : undefined;
        return { id: h.id, name: h.name, color: h.color, goalIcon: g ? routeOf(g).icon : null };
      }),
    days: dates.map((date) => {
      const done = inMonth.filter((d) => d.date === date);
      const things: JournalThing[] = done.filter((d) => d.source !== 'habit').map((d, i) => ({ key: `${d.source}:${d.refId}:${i}`, title: d.title, icon: d.icon, done: true, time: null, minutes: d.minutes, ...(d.from ? { from: d.from } : {}), ...(d.stamp !== undefined ? { stamp: d.stamp } : {}) }));
      for (const o of planned) {
        if (o.date !== date) continue;
        const same = things.find((x) => !x.time && /^(?:event|goal):/.test(x.key) && x.title === o.title);
        if (same) same.time = o.startTime;
        // A pessoa disse que não aconteceu: não fica mais esperando resposta.
        else if (!skips.some((l) => l.date === date && l.refId === `${o.event.id}:${o.seriesDate}`)) things.push({ key: `plan:${o.event.id}`, event: o.event.id, title: o.title, icon: iconFor(o.title, 'star'), done: false, time: o.startTime, minutes: o.durationMin });
      }
      // As linhas contadas entram na ordem delas; a que marcou um objetivo é a mesma coisa que a parada dele.
      const lines = entries.find((e) => e.date === date)?.lines ?? [];
      let absorbed = 0;
      const told: JournalThing[] = lines.map((l) => {
        const take = (ref: string | undefined) => {
          const i = ref ? things.findIndex((x) => x.done && x.key.startsWith(`${ref}:`)) : -1;
          return i >= 0 ? things.splice(i, 1)[0] : undefined;
        };
        const twin = take(l.ref);
        const more = (l.also ?? []).flatMap((r) => take(r)?.from ?? []);
        if (twin && !l.ref!.startsWith('goal:')) absorbed++;
        return { key: `line:${l.id}`, title: l.text, icon: l.icon, done: true, time: l.at === null ? null : fromMinutes(l.at), minutes: l.minutes || (twin?.minutes ?? 0), approx: l.approx, line: l, ...(twin?.from ? { from: twin.from } : {}), ...(more.length ? { more } : {}) };
      });
      const count = things.filter((x) => x.done).length + lines.filter((l) => l.ref?.startsWith('goal:')).length + absorbed;
      for (const x of things.splice(0)) {
        const i = x.time ? told.findIndex((y) => y.time && y.time > x.time!) : -1;
        if (i < 0) told.push(x);
        else told.splice(i, 0, x);
      }
      // O dia começa ao acordar e termina ao dormir, mesmo depois da meia-noite: a folha escreve os dois pelo sono guardado.
      const nextBed = date <= today ? (entries.find((e) => e.date === addDays(date, 1))?.bed ?? null) : null;
      const slept = nextBed !== null || (entries.find((e) => e.date === date)?.bed ?? null) !== null;
      const bed = slept ? told.findIndex((x) => x.done && !x.line && isSleep(x.title)) : -1;
      if (bed >= 0) told.splice(bed, 1);
      things.push(...told);
      const mine = [...new Set(done.filter((d) => d.source === 'habit').map((d) => d.refId))];
      return { date, entry: entries.find((e) => e.date === date) ?? null, habits: mine.filter((id) => alive.has(id)), due: habits.filter((h) => !['off', 'paused', 'before'].includes(dayState(h, undefined, date, today))).map((h) => h.id), things, nextBed, count: count + mine.filter((id) => !done.some((d) => d.echo && d.refId === id)).length };
    }),
  };
}

export const loadJournalDay = async (date: DateKey): Promise<JournalDay | null> => {
  const d = await getDb().journalDays.get(idOf(date));
  return d && !d.deletedAt ? d : null;
};

/** Guarda só o que mudou na folha do dia. O id é a data: dois aparelhos escrevem na mesma folha. */
export async function saveJournalDay(date: DateKey, patch: JournalPatch): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.journalDays, db.changelog, async () => {
    const at = nowIso();
    const cur = await db.journalDays.get(idOf(date));
    const old: JournalDay = cur && !cur.deletedAt ? cur : { id: idOf(date), date, mood: null, bed: null, wake: null, screen: null, phrase: '', photoId: null, createdAt: at, updatedAt: at, deletedAt: null, rev: cur?.rev ?? 0 };
    await db.journalDays.put(stampParts(old, { ...old, ...cleanPatch(patch), updatedAt: at, rev: old.rev + 1 }, at));
    await log({ entityType: 'journal', entityId: idOf(date), action: cur ? 'update' : 'create' });
  });
}

async function setLines(date: DateKey, change: (l: JournalLine[]) => JournalLine[]): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.journalDays, db.changelog, async () => {
    await saveJournalDay(date, {});
    const d = (await db.journalDays.get(idOf(date)))!;
    await db.journalDays.put(stampParts(d, { ...d, lines: change(d.lines ?? []) }, d.updatedAt));
  });
}
const MEND_DAY: DateKey = '2026-12-22';
/** Conserta as linhas que o "+" guardou erradas, e o tempo do objetivo e do hábito que elas marcaram. */
export async function mendJournal(): Promise<number> {
  const db = getDb();
  let count = 0;
  // Nomes do que foi ditado neste dia, no calendário, nas tarefas e na rota.
  const old = (x: { createdAt: string; title: string; deletedAt: string | null }) => !x.deletedAt && toDateKey(new Date(x.createdAt)) === MEND_DAY && mendTitle(x.title) !== x.title;
  for (const table of [db.events, db.tasks, db.routeLogs] as unknown as Array<typeof db.events>)
    for (const x of await table.filter(old).toArray()) {
      await table.put({ ...x, title: mendTitle(x.title), updatedAt: nowIso(), rev: x.rev + 1 });
      count++;
    }
  for (const d of await db.journalDays.filter((x) => !x.deletedAt && x.date >= '2026-12-20' && !!x.lines?.length).toArray()) {
    const overlap = d.date === MEND_DAY;
    const { fixed } = mendLines(d.lines!, overlap);
    if (!fixed.length) continue;
    await setLines(d.date, (l) => mendLines(l, overlap).lines);
    count += fixed.length;
    for (const { before, after } of fixed) {
      if (before.minutes === after.minutes || !before.ref) continue;
      const row = await db.routeLogs.where('date').equals(d.date).filter((l) => l.kind === 'done' && !l.deletedAt && `${l.source}:${l.refId}` === before.ref && l.minutes === before.minutes).first();
      if (!row) continue;
      await retime(row, after.minutes);
    }
  }
  return count;
}
/** Muda o tempo do que a linha marcou: o objetivo e o hábito contado em minutos andam juntos. */
async function retime(row: RouteLog, minutes: number): Promise<void> {
  const db = getDb();
  const fed = row.fed?.map((f) => (f.value === row.minutes ? { ...f, value: minutes } : f));
  for (const [i, f] of (row.fed ?? []).entries()) {
    const h = await db.habitLogs.where('[habitId+date]').equals([f.id, row.date]).filter((x) => !x.deletedAt).first();
    if (h && fed![i]!.value !== f.value && h.value - f.value + fed![i]!.value > 0) await setHabitLog(f.id, row.date, h.value - f.value + fed![i]!.value, h.note);
  }
  await db.routeLogs.put({ ...row, minutes, ...(fed ? { fed } : {}), updatedAt: nowIso(), rev: row.rev + 1 });
}

const refOf = (x: JournalThing): string | undefined => x.line?.ref ?? (x.line ? undefined : x.key.replace(/:\d+$/, ''));
/** Corrige uma coisa feita, venha de onde vier. O que era repetido vira uma linha só. */
export async function fixThing(date: DateKey, x: JournalThing & { also?: JournalThing[] }, p: { text: string; at: number | null; minutes: number; approx: boolean; /** Dentro de qual linha; null tira. */ of?: string | null }): Promise<void> {
  const others = x.also ?? [];
  const refs = [x, ...others].flatMap((y) => [refOf(y), ...(y.line?.also ?? [])]).filter((r): r is string => !!r);
  const ref = refs.find((r) => r.startsWith('goal:')) ?? refs[0];
  const also = [...new Set(refs)].filter((r) => r !== ref);
  const old = x.line ?? { id: newId('jl'), icon: x.icon };
  const of = p.of === undefined ? x.line?.of : (p.of ?? undefined);
  const line: JournalLine = { id: old.id, icon: x.title === p.text ? old.icon : iconFor(p.text, old.icon), text: p.text, at: p.at, approx: p.approx, minutes: p.minutes, ...(ref ? { ref } : {}), ...(also.length ? { also } : {}), ...(of ? { of } : {}) };
  const gone = new Set(others.flatMap((y) => (y.line ? [y.line.id] : [])));
  await setLines(date, (all) => placeLine(all.filter((l) => !gone.has(l.id)), line));
  const row = x.from?.table === 'routeLogs' ? await getDb().routeLogs.get(x.from.id) : undefined;
  if (row && !row.deletedAt && p.minutes > 0 && row.minutes !== p.minutes) await retime(row, p.minutes);
}

/** Escreve (ou corrige) uma linha do dia. */
export const addLine = (date: DateKey, l: JournalLine) => setLines(date, (all) => placeLine(all, l));
export const removeLine = (date: DateKey, id: string) => setLines(date, (all) => all.filter((x) => x.id !== id));

async function setFeels(date: DateKey, change: (l: Feel[]) => Feel[]): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.journalDays, db.changelog, async () => saveJournalDay(date, { feels: change((await loadJournalDay(date))?.feels ?? []) }));
}
/** `now`: minutos do dia, ou null numa folha de outro dia. */
export const putDayMood = (date: DateKey, edit: string | null, moods: MoodId[], now: number | null) => setFeels(date, (l) => putMood(l, edit, moods, now, newId('jf')));
export const sayDayMood = (date: DateKey, text: string, moods: MoodId[], now: number | null) => setFeels(date, (l) => sayFeel(l, text, moods, now, newId('jf')));
export const saveFeel = (date: DateKey, x: Feel) => setFeels(date, (l) => editFeel(l, x, newId('jf')));
export const removeFeel = (date: DateKey, id: string) => setFeels(date, (l) => l.filter((f) => f.id !== id));

export const MOOD_WORDS_KEY = 'journalMoodWords';
/** A pessoa mostrou a carinha destas palavras: da próxima vez, o app já sabe. */
export async function learnMood(text: string, mood: MoodId): Promise<void> {
  const k = learnKey(text);
  if (!k) return;
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    const cur = (await db.kv.get(MOOD_WORDS_KEY))?.value;
    await db.kv.put({ key: MOOD_WORDS_KEY, value: { ...(cur && typeof cur === 'object' ? cur : {}), [k]: mood }, updatedAt: nowIso() });
  });
}

/** A frase que a pessoa escolheu para o mês. */
const mottoKey = (month: string) => `journalMotto:${month}`;
export const loadMotto = async (month: string): Promise<string> => {
  const v = (await getDb().kv.get(mottoKey(month)))?.value;
  return typeof v === 'string' ? v : '';
};
export const saveMotto = async (month: string, text: string): Promise<void> => {
  await getDb().kv.put({ key: mottoKey(month), value: text.slice(0, 160), updatedAt: nowIso() });
};

/** Troca (ou tira) a foto do dia. A antiga só sai do aparelho se nada mais usa ela. */
/** Troca ou tira a foto do dia. Devolve como trazer a anterior de volta. */
export async function setDayPhoto(date: DateKey, photo: Blob | null): Promise<() => Promise<void>> {
  const before = (await loadJournalDay(date))?.photoId ?? null;
  const kept = before ? await getDb().files.get(before) : undefined;
  const file = photo ? await storeNoteFile(photo, `caderno-${date}.jpg`) : null;
  await saveJournalDay(date, { photoId: file?.id ?? null });
  if (before && before !== file?.id && !(await isFileUsed(before))) await getDb().files.delete(before);
  return async () => {
    if (kept) await getDb().files.put(kept);
    await saveJournalDay(date, { photoId: before });
  };
}

/** O hábito como parada, para marcar pelo mesmo caminho do Hoje. */
export const habitStop = (h: { id: string; name: string }, done: boolean): Stop => ({ key: `habit:${h.id}`, source: 'habit', refId: h.id, title: h.name, from: '', icon: iconFor(h.name, 'habit'), minutes: 0, at: null, approx: false, done, short: false });

export async function toggleHabitOn(h: { id: string; name: string }, date: DateKey, done: boolean): Promise<void> {
  if (done) await uncheckStop(habitStop(h, true), date);
  else await completeStop(habitStop(h, false), date);
}
