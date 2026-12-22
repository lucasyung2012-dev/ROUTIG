import { getDb } from './db';
import { completeStop, uncheckStop } from './routeRepo';
import { loadHistory } from './historyRepo';
import { isFileUsed } from './libraryRepo';
import { storeNoteFile } from './notesRepo';
import { nowIso } from '@/domain/ids';
import type { ChangeEntry } from '@/domain/entity';
import type { DateKey } from '@/domain/dates';
import { occurrencesInRange } from '@/domain/events';
import { cleanPatch, monthDays, type JournalDay, type JournalPatch, type JournalSheet, type JournalThing } from '@/domain/journal';
import { iconFor, type RouteIcon } from '@/domain/routeIcons';
import { goalsOf } from '@/domain/habitLink';
import { routeOf, type Stop } from '@/domain/route';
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

export async function loadJournalMonth(month: string, today: DateKey): Promise<JournalMonth> {
  const db = getDb();
  const dates = monthDays(month);
  const [from, to] = [dates[0]!, dates[dates.length - 1]!];
  const [entries, history, habits, goals, events] = await Promise.all([
    db.journalDays.filter((d) => !d.deletedAt).toArray(),
    loadHistory(true),
    db.habits.filter((h) => !h.deletedAt).sortBy('order'),
    db.goals.filter((g) => !g.deletedAt).toArray(),
    db.events.filter((e) => !e.deletedAt).toArray(),
  ]);
  const inMonth = history.filter((d) => d.date >= from && d.date <= to);
  const used = new Set(inMonth.filter((d) => d.source === 'habit').map((d) => d.refId));
  const planned = events.filter((e) => !isSeason(e)).flatMap((e) => occurrencesInRange(e, from, to)).filter((o) => o.date <= today);
  const first = [...entries.map((e) => e.date), ...history.map((d) => d.date), today].sort()[0]!.slice(0, 7);
  return {
    month,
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
      const things: JournalThing[] = done.filter((d) => d.source !== 'habit').map((d, i) => ({ key: `${d.source}:${d.refId}:${i}`, title: d.title, icon: d.icon, done: true, time: null, minutes: d.minutes }));
      for (const o of planned) {
        if (o.date !== date) continue;
        const same = things.find((x) => x.key.startsWith('event:') && x.title === o.title);
        if (same) same.time = o.startTime;
        else things.push({ key: `plan:${o.event.id}`, title: o.title, icon: iconFor(o.title, 'star'), done: false, time: o.startTime, minutes: o.durationMin });
      }
      const mine = [...new Set(done.filter((d) => d.source === 'habit').map((d) => d.refId))];
      return { date, entry: entries.find((e) => e.date === date) ?? null, habits: mine, things, count: things.filter((x) => x.done).length + mine.filter((id) => !done.some((d) => d.echo && d.refId === id)).length };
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
    await db.journalDays.put({ ...old, ...cleanPatch(patch), updatedAt: at, rev: old.rev + 1 });
    await log({ entityType: 'journal', entityId: idOf(date), action: cur ? 'update' : 'create' });
  });
}

/** Troca (ou tira) a foto do dia. A antiga só sai do aparelho se nada mais usa ela. */
export async function setDayPhoto(date: DateKey, photo: Blob | null): Promise<void> {
  const before = (await loadJournalDay(date))?.photoId ?? null;
  const file = photo ? await storeNoteFile(photo, `caderno-${date}.jpg`) : null;
  await saveJournalDay(date, { photoId: file?.id ?? null });
  if (before && before !== file?.id && !(await isFileUsed(before))) await getDb().files.delete(before);
}

/** O hábito como parada, para marcar pelo mesmo caminho do Hoje. */
export const habitStop = (h: { id: string; name: string }, done: boolean): Stop => ({ key: `habit:${h.id}`, source: 'habit', refId: h.id, title: h.name, from: '', icon: iconFor(h.name, 'habit'), minutes: 0, at: null, approx: false, done, short: false });

export async function toggleHabitOn(h: { id: string; name: string }, date: DateKey, done: boolean): Promise<void> {
  if (done) await uncheckStop(habitStop(h, true), date);
  else await completeStop(habitStop(h, false), date);
}
