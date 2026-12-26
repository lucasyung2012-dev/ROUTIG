import { toMinutes } from '@/domain/events';
import { getDb } from './db';
import { addLine, loadJournalDay, removeLine, saveJournalDay, sayDayMood } from './journalRepo';
import { completeStop, createQuick, loadRouteDay, setExtraStop, setGoalRoute, setRouteOrder } from './routeRepo';
import { markDay, readTo } from './bookRepo';
import { shelfBook } from '@/domain/shelf';
import { gradeTarget, saveGrade } from './gradeRepo';
import { saveMoney, softDeleteBudgetEntry } from './financePlanRepo';
import type { DayFact } from '@/domain/dayTalk';
import { toDateKey, type DateKey } from '@/domain/dates';
import { completionTimes } from '@/domain/tasks';
import type { Goal } from '@/domain/goals';
import { matchGoal, matchTask, sameThing } from '@/domain/habitLink';
import { newId } from '@/domain/ids';
import type { JournalPatch } from '@/domain/journal';
import type { QuickItem } from '@/domain/quickParse';
import { sameSubject, toldAlready, type Known } from '@/domain/known';
import { currentBook, routeOf, type Stop } from '@/domain/route';

type Undo = () => Promise<unknown>;

export const openGoals = async (): Promise<Goal[]> => getDb().goals.filter((g) => !g.deletedAt && (g.status === 'active' || g.status === 'planned')).toArray();

export const openTasks = async () => getDb().tasks.filter((t) => !t.deletedAt && !t.completedAt && !t.parentId).toArray();

/** O que já está no caderno destes dias e na rota de hoje: serve para não repetir e para "depois do almoço". */
export async function loadKnown(dates: readonly DateKey[], today: DateKey): Promise<Known[]> {
  const pages = await getDb().journalDays.where('date').anyOf([...dates]).filter((d) => !d.deletedAt).toArray();
  const told = pages.flatMap((d) => (d.lines ?? []).map((l): Known => ({ key: l.id, date: d.date, title: l.text, at: l.at, minutes: l.minutes, place: 'journal' })));
  // De hoje, a rota inteira; dos dias que passaram, só os compromissos.
  const days = await Promise.all(dates.filter((d) => d <= today).map(async (date) => (await loadRouteDay(date, today, 0)).stops.filter((s) => date === today || s.source === 'event').map((s) => ({ ...s, date }))));
  const stops = days.flat();
  const route = stops.map((s): Known => ({ key: s.key, date: s.date, title: s.title, at: s.at, minutes: s.at === null ? 0 : s.minutes, place: 'route', done: s.done }));
  // O compromisso já feito guarda a hora dele no calendário.
  for (const k of route) {
    const s = k.done ? stops.find((x) => x.key === k.key && x.date === k.date) : undefined;
    if (s?.source !== 'event') continue;
    const cut = s.refId.lastIndexOf(':');
    const e = await getDb().events.get(s.refId.slice(0, cut));
    const time = e?.overrides[s.refId.slice(cut + 1)]?.startTime ?? e?.startTime;
    if (time) Object.assign(k, { at: toMinutes(time), minutes: s.minutes });
  }
  // Hábitos e etapas de rotina já marcados não são paradas, mas também já aconteceram.
  const [logs, habits, tasks] = await Promise.all([
    getDb().habitLogs.where('date').anyOf([...dates]).filter((l) => !l.deletedAt && l.value > 0).toArray(),
    getDb().habits.filter((h) => !h.deletedAt).toArray(),
    getDb().tasks.filter((t) => !t.deletedAt && completionTimes(t).some((at) => dates.includes(toDateKey(new Date(at))))).toArray(),
  ]);
  const mark = (key: string, date: DateKey, title: string): Known => ({ key, date, title, at: null, minutes: 0, place: 'route', done: true });
  const marked = [
    ...logs.flatMap((l) => habits.filter((h) => h.id === l.habitId).map((h) => mark(`habit:${h.id}`, l.date, h.name))),
    ...tasks.flatMap((t) => completionTimes(t).map((at) => mark(`task:${t.id}`, toDateKey(new Date(at)), t.title))),
  ].filter((k) => dates.includes(k.date) && !route.some((r) => r.key === k.key && r.date === k.date));
  return [...told, ...route, ...marked];
}

/** O sono da última folha preenchida. */
export async function usualSleep(): Promise<[number, number]> {
  const d = (await getDb().journalDays.filter((x) => !x.deletedAt && x.bed !== null && x.wake !== null).sortBy('date')).at(-1);
  return d ? [d.bed!, d.wake!] : [23 * 60, 7 * 60];
}

/** "Li 20 páginas de Duna" é de um livro com nome: não anda em outro. */
const namesOther = (title: string) => /(?:p[áa]ginas?|cap[ií]tulos?|edi[çc](?:[ãa]o|[õo]es)|partes?)(?: \d+)? d[eoa]s? (?!(?:hoje|ontem|(?:meu |um )?livro)\b)/i.test(title);

/** Guarda no caderno uma coisa que já aconteceu e marca o objetivo ou o hábito do mesmo assunto. `sleep` já vem completo. */
export async function saveFact(f: DayFact, o: { sleep: [number, number]; category: string; today: DateKey; gradeName?: (subject: string) => string; /** A linha dentro da qual isto aconteceu. */ parent?: string; /** Diz qual linha ficou no caderno. */ onLine?: (id: string) => void }): Promise<Undo> {
  if (f.type === 'money') {
    const e = await saveMoney(f.money, o.category, f.date, o.today);
    return () => softDeleteBudgetEntry(e.id);
  }
  if (f.type === 'mood') {
    const before = (await loadJournalDay(f.date))?.feels ?? [];
    const now = new Date();
    await sayDayMood(f.date, f.text, f.moods, f.date === o.today ? now.getHours() * 60 + now.getMinutes() : null);
    return () => saveJournalDay(f.date, { feels: before });
  }
  if (f.type !== 'did') {
    const cur = await loadJournalDay(f.date);
    const patch: JournalPatch = f.type === 'sleep' ? { bed: o.sleep[0], wake: o.sleep[1] } : { screen: f.hours };
    await saveJournalDay(f.date, patch);
    return () => saveJournalDay(f.date, Object.fromEntries(Object.keys(patch).map((k) => [k, cur?.[k as keyof JournalPatch] ?? null])) as JournalPatch);
  }
  const db = getDb();
  if (f.known) {
    // Já está no caderno: só completa a hora que faltava.
    const line = (await loadJournalDay(f.date))?.lines?.find((l) => l.id === f.known!.key);
    if (line) o.onLine?.(line.id);
    const into = line && o.parent && o.parent !== line.id && !line.of ? { of: o.parent } : {};
    if (!line) return async () => undefined;
    if (f.at === null || (!f.moved && line.at !== null && (line.minutes > 0 || !f.minutes))) {
      if (!('of' in into)) return async () => undefined;
      await addLine(f.date, { ...line, ...into });
    } else await addLine(f.date, { ...line, at: f.at, minutes: f.minutes, approx: f.approx, ...into });
    return () => addLine(f.date, line);
  }
  const undo: Undo[] = [];
  // "Tirei 9,5 em matemática" vai para a matéria, e não conta como ter estudado.
  const grade = await gradeTarget(f.title, f.date, o.gradeName ?? ((s) => s));
  if (grade) undo.push(await saveGrade(grade));
  const task = !grade && f.date === o.today ? matchTask(await openTasks(), f.title) : undefined;
  const goal = grade || task || f.icon === 'food' ? undefined : matchGoal(await openGoals(), f.title, f.icon, true);
  let ref: string | undefined;
  // O compromisso do calendário de que a pessoa está falando: vale como feito, e não vira outra linha.
  const route = grade ? [] : (await loadRouteDay(f.date, o.today, 0)).stops.filter((s) => s.source === 'event');
  const event = route.find((s) => toldAlready([{ key: s.key, date: f.date, title: s.title, at: s.at, minutes: s.minutes, place: 'journal' }], f));
  /** O livro da estante: "li o capítulo 5" anda nele. Com objetivo, só o contado em páginas; os outros andam pelo objetivo. */
  const onShelf = async () => {
    if (f.icon !== 'book') return;
    if (!f.chapters && !f.upTo) {
      // "Li Secret Wars": livro sem capítulos marca o dia.
      const whole = shelfBook(await db.libraryItems.toArray(), f.title, 'book');
      if (whole?.unit === 'none' && !whole.readLog?.[f.date]) undo.push(await markDay(whole.id, f.date, (b) => b));
      return;
    }
    const all = await db.libraryItems.filter((i) => !i.deletedAt && i.readStatus === 'reading' && !!i.chapters && !!f.pages === (i.unit === 'pages')).toArray();
    const reading = all.filter((i) => i.refs.every((r) => r.type !== 'goal' || (!!f.pages && r.id === goal?.id)));
    const book = reading.find((i) => sameThing(i.title, f.title, 'book')) ?? (reading.length === 1 && /(?:cap[ií]tulo|p[áa]gina|edi[çc][ãõ]|livro|chapter|page|book)/i.test(f.title) && !namesOther(f.title) ? reading[0] : undefined);
    if (book) undo.push(await readTo(book.id, f.upTo ? Math.max(book.read ?? 0, f.upTo) : (book.read ?? 0) + f.chapters!, (b) => b, f.date));
  };
  if (task) {
    ref = `task:${task.id}`;
    undo.push(await completeStop({ key: ref, source: 'task', refId: task.id, title: task.title, from: '', icon: f.icon, minutes: f.minutes, at: null, approx: false, done: false, short: false }, f.date));
  } else if (goal) {
    ref = `goal:${goal.id}`;
    const r = routeOf(goal);
    const done = await db.routeLogs.where('date').equals(f.date).filter((l) => l.kind === 'done' && l.source === 'goal' && l.refId === goal.id && !l.deletedAt).count();
    // "short": quantos capítulos ou qual passo, só quando a pessoa disse.
    if (!done) undo.push(await completeStop({ key: ref, source: 'goal', refId: goal.id, title: goal.name, from: '', icon: r.icon, minutes: f.minutes, at: null, approx: false, done: false, short: true }, f.date));
    if (!done && event && !event.done) {
      const row = (await db.routeLogs.where('date').equals(f.date).filter((l) => l.kind === 'done' && l.refId === goal.id && !l.deletedAt).toArray()).at(-1);
      if (row) await db.routeLogs.put({ ...row, of: `event:${event.refId}` });
    }
    const book = r.kind === 'book' ? currentBook(r) : undefined;
    const ended = /^(?:terminei|acabei|finished)\b/i.test(f.title) && /\b(?:livro|book)\b/i.test(f.title + (sameThing(book?.title ?? '', f.title, f.icon) ? ' livro' : ''));
    // "Li 20 páginas" de um livro contado em capítulos marca a leitura, sem inventar capítulo.
    if (book && (((f.chapters || f.upTo) && !f.pages) || ended)) {
      const read = Math.min(book.chapters, ended && (f.pages || (!f.upTo && !f.chapters)) ? book.chapters : f.upTo ? Math.max(book.read, f.upTo) : book.read + f.chapters!);
      await setGoalRoute(goal.id, { ...r, books: r.books.map((b) => (b === book ? { ...b, read } : b)) }, f.date);
      undo.push(() => setGoalRoute(goal.id, r, f.date));
    }
    if (f.pages) await onShelf();
  } else if (!grade) {
    if (event) {
      ref = `event:${event.refId}`;
      if (!event.done) undo.push(await completeStop(event, f.date, f.minutes || event.minutes));
    }
    await onShelf();
    for (const h of await db.habits.filter((x) => !x.deletedAt && !x.archived).toArray()) {
      if (!sameThing(h.name, f.title, f.icon)) continue;
      ref ??= `habit:${h.id}`;
      if (await db.habitLogs.where('[habitId+date]').equals([h.id, f.date]).filter((l) => !l.deletedAt && l.value > 0).count()) continue;
      const stop: Stop = { key: `habit:${h.id}`, source: 'habit', refId: h.id, title: h.name, from: '', icon: f.icon, minutes: f.minutes, at: null, approx: false, done: false, short: false };
      undo.push(await completeStop(stop, f.date));
    }
  }
  const id = newId('jl');
  await addLine(f.date, { id, text: f.at === null && f.until ? `${f.title} até ${Math.floor(f.until / 60)}:${String(f.until % 60).padStart(2, '0')}` : f.title, icon: f.icon, at: f.at, approx: f.approx, minutes: f.minutes, ...(ref ? { ref } : {}), ...(o.parent ? { of: o.parent } : {}) });
  o.onLine?.(id);
  undo.push(() => removeLine(f.date, id));
  return async () => {
    for (const u of undo.reverse()) await u();
  };
}

/** O objetivo que já existe para isto, quando é coisa de hoje e sem hora: entra ele, e não uma tarefa repetida. */
export const planGoal = (i: QuickItem, goals: readonly Goal[], today: DateKey): Goal | undefined => (i.kind === 'task' && !i.own && (!i.time || (i.queue && i.approx)) && !i.repeat.length && i.date === today ? matchGoal(goals, i.title, i.icon) : undefined);

/** Já está na rota de hoje, por fazer: serve para a ordem, e não entra outra igual. */
export const inRoute = (i: QuickItem, known: readonly Known[], today: DateKey): Known | undefined => (i.kind === 'task' && !i.own && (!i.time || (i.queue && i.approx)) && !i.repeat.length && i.date === today ? known.find((k) => k.place === 'route' && !k.done && k.date === today && sameSubject(k.title, i.title)) : undefined);

/** Põe o plano na rota. `key` é a parada criada, para guardar a ordem em que foi dito. */
export async function savePlan(i: QuickItem, today: DateKey): Promise<{ undo: Undo; key: string | null }> {
  const goal = planGoal(i, await openGoals(), today);
  if (goal) {
    await setExtraStop(goal.id, today, true, i.ends || i.usual ? i.durationMin : undefined, i.time ? toMinutes(i.time) : undefined);
    return { key: `goal:${goal.id}`, undo: () => setExtraStop(goal.id, today, false) };
  }
  const r = await createQuick(i);
  return { undo: r.undo, key: i.kind === 'task' && !i.time && i.date === today ? `task:${r.id}` : null };
}
export const saveOrder = setRouteOrder;
