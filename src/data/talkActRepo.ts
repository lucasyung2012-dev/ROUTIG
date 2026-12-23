import { getDb } from './db';
import { deleteOccurrence, inputOf, updateEvent, updateOccurrence } from './eventsRepo';
import { createHabit, softDeleteHabit } from './habitsRepo';
import { loadJournalDay, saveJournalDay } from './journalRepo';
import { addLifts } from './gymRepo';
import { createNote, emptyNoteInput, softDeleteNote } from './notesRepo';
import { setSeriesTime, setTaskTime } from './repeatTimeRepo';
import { createTask, softDeleteTask, restoreTask, skipOccurrence, updateTask } from './tasksRepo';
import { addDays, diffDays, todayKey, type DateKey } from '@/domain/dates';
import { fromMinutes, occurrencesInRange, toMinutes } from '@/domain/events';
import { emptyHabitInput, defaultFrequency } from '@/domain/habits';
import { newId } from '@/domain/ids';
import type { Act } from '@/domain/talkAct';
import { plain } from '@/domain/routeIcons';
import { currentBook, routeOf } from '@/domain/route';
import { isSeason, seasonKind } from '@/domain/seasons';
import { loadHistory } from './historyRepo';
import { emptyTaskInput } from '@/domain/tasks';

type Undo = () => Promise<unknown>;

/** Um compromisso ou tarefa que já existe e pode ser mudado pelo "+". */
export interface Thing {
  key: string;
  kind: 'event' | 'task';
  id: string;
  title: string;
  /** Dia em que aparece. */
  date: DateKey | null;
  time: string | null;
  minutes: number;
  /** Data na série, quando se repete. */
  series: DateKey | null;
}

export async function loadThings(today: DateKey): Promise<Thing[]> {
  const db = getDb();
  const to = addDays(today, 180);
  const events = (await db.events.toArray())
    .filter((e) => !e.deletedAt)
    .flatMap((e) => occurrencesInRange(e, today, to).slice(0, 30))
    .map((o): Thing => ({ key: `e:${o.event.id}:${o.seriesDate}`, kind: 'event', id: o.event.id, title: o.title, date: o.date, time: o.startTime, minutes: o.durationMin, series: o.event.recurrence ? o.seriesDate : null }));
  const tasks = (await db.tasks.toArray())
    .filter((t) => !t.deletedAt && !t.completedAt && !t.parentId)
    .map((t): Thing => ({ key: `t:${t.id}`, kind: 'task', id: t.id, title: t.title, date: t.dueDate, time: t.dueTime, minutes: 0, series: t.recurrence ? t.dueDate : null }));
  return [...events, ...tasks];
}

export async function removeThing(x: Thing): Promise<Undo> {
  const db = getDb();
  if (x.kind === 'event') {
    const before = inputOf((await db.events.get(x.id))!);
    await deleteOccurrence(x.id, x.series ?? x.date!);
    return async () => {
      const cur = await db.events.get(x.id);
      if (cur?.deletedAt) await db.events.put({ ...cur, deletedAt: null });
      await updateEvent(x.id, before);
    };
  }
  const before = (await db.tasks.get(x.id))!;
  if (before.recurrence) {
    await skipOccurrence(x.id);
    return () => updateTask(x.id, { recurrence: before.recurrence, dueDate: before.dueDate });
  }
  await softDeleteTask(x.id);
  return () => restoreTask(x.id);
}

/** O dia e a hora novos. "Em 1 hora" soma no que já estava marcado e pode passar da meia-noite. */
export function movedTo(x: Pick<Thing, 'date' | 'time'>, a: Extract<Act, { type: 'move' }>): [DateKey, string | null] {
  const date = a.date ?? x.date ?? todayKey();
  if (!a.shift) return [date, a.half && a.time && x.time && toMinutes(x.time) >= 720 ? fromMinutes(toMinutes(a.time) + 720) : (a.time ?? null)];
  if (!x.time) return [addDays(date, Math.trunc(a.shift / 1440)), null];
  const at = toMinutes(x.time) + a.shift;
  return [addDays(date, Math.floor(at / 1440)), fromMinutes(((at % 1440) + 1440) % 1440)];
}

export async function renameThing(x: Thing, title: string): Promise<Undo> {
  if (x.kind === 'task') {
    await updateTask(x.id, { title });
    return () => updateTask(x.id, { title: x.title });
  }
  const e = inputOf((await getDb().events.get(x.id))!);
  await updateEvent(x.id, { ...e, title });
  return () => updateEvent(x.id, e);
}

/** Põe um aviso antes do compromisso (na série, vale para todos). */
export async function remindThing(x: Thing, before: number): Promise<Undo> {
  const e = inputOf((await getDb().events.get(x.id))!);
  await updateEvent(x.id, { ...e, reminders: [...new Set([...e.reminders, before])].sort((a, b) => a - b).slice(0, 10) });
  return () => updateEvent(x.id, e);
}

export async function moveThing(x: Thing, a: Extract<Act, { type: 'move' }>): Promise<Undo> {
  const db = getDb();
  if (x.kind === 'task') {
    const before = (await db.tasks.get(x.id))!;
    if (a.minutes && !a.date && !a.time && !a.shift) {
      await updateTask(x.id, { minutes: a.minutes });
      return () => updateTask(x.id, { minutes: before.minutes ?? null });
    }
    const [date, time] = movedTo(x, a);
    if (time) return setTaskTime(x.id, date, time, !!a.always);
    await updateTask(x.id, { dueDate: date });
    return () => updateTask(x.id, { dueDate: before.dueDate, dueTime: before.dueTime });
  }
  const before = inputOf((await db.events.get(x.id))!);
  const [date, time] = movedTo(x, a);
  if (x.series && a.always && time && date === x.date) return setSeriesTime(x.id, x.series, time, true, a.minutes);
  if (x.series) await updateOccurrence(x.id, x.series, { date, ...(time ? { startTime: time } : {}), ...(a.minutes ? { durationMin: a.minutes } : {}) });
  else await updateEvent(x.id, { ...before, start: date, endDate: addDays(date, diffDays(before.endDate, before.start)), ...(time ? { allDay: false, startTime: time, approx: false } : {}), ...(a.minutes ? { durationMin: a.minutes } : {}) });
  return () => updateEvent(x.id, before);
}

/** Passa várias para outro dia, na mesma hora. Se uma falhar, as outras voltam. */
export async function moveDay(list: readonly Thing[], date: DateKey): Promise<Undo> {
  const undos: Undo[] = [];
  const back = async () => {
    for (const u of undos.reverse()) await u();
  };
  try {
    for (const x of list) undos.push(await moveThing(x, { raw: '', type: 'move', q: '', from: null, date, time: null, minutes: null }));
  } catch (e) {
    await back();
    throw e;
  }
  return back;
}

/** Mudar a hora do que se repete: dá para ser só daquela vez ou sempre. */
export function canRepeat(x: Thing, a: Extract<Act, { type: 'move' }>): boolean {
  const [date, time] = movedTo(x, a);
  return !!x.series && !!time && time !== x.time && date === x.date;
}

/** Guarda o que é novo: hábito, nota, lista e a frase do dia. */
export async function saveAct(a: Extract<Act, { type: 'habit' | 'note' | 'list' | 'phrase' | 'lift' }>, today: DateKey): Promise<Undo> {
  if (a.type === 'lift') return (await addLifts(a.list, a.date, today)).undo;
  if (a.type === 'habit') {
    const h = await createHabit(emptyHabitInput(today, { name: a.title, time: a.time, frequency: { ...defaultFrequency(), ...(a.month ? { period: 'month' as const, times: a.month } : a.times ? { period: 'week' as const, times: a.times } : { weekdays: a.weekdays }) } }));
    return () => softDeleteHabit(h.id);
  }
  if (a.type === 'note') {
    const n = await createNote(emptyNoteInput({ title: a.title, blocks: [{ id: newId('blk'), type: 'paragraph', text: a.text === a.title ? '' : a.text }] }));
    return () => softDeleteNote(n.id);
  }
  if (a.type === 'list') {
    // A lista que já está aberta com esse nome ganha os itens novos.
    const key = (x: string) => plain(x).replace(/^(?:minha )?lista (?:de |para |pra )?/, '').trim();
    const open = (await getDb().tasks.filter((t) => !t.deletedAt && !t.completedAt && t.checklist.length > 0 && key(t.title) === key(a.title)).toArray()).at(-1);
    if (open) {
      const has = new Set(open.checklist.filter((c) => !c.done).map((c) => plain(c.text)));
      await updateTask(open.id, { checklist: [...open.checklist, ...a.items.filter((x) => !has.has(plain(x))).map((text) => ({ id: newId('chk'), text, done: false }))].slice(0, 200) });
      return () => updateTask(open.id, { checklist: open.checklist });
    }
    const t = await createTask(emptyTaskInput({ title: a.title, dueDate: a.date ?? today, checklist: a.items.map((text) => ({ id: newId('chk'), text, done: false })) }));
    return () => softDeleteTask(t.id);
  }
  const before = (await loadJournalDay(today))?.phrase ?? '';
  await saveJournalDay(today, { phrase: a.text });
  return () => saveJournalDay(today, { phrase: before });
}

/** "Dormi", "toquei violão": quanto tempo e quantas vezes, nos dias pedidos. */
export async function timeOn(q: string, from: DateKey, to: DateKey): Promise<{ minutes: number; count: number; days: number }> {
  const words = plain(q).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(?:que|com|fiz|fui|tempo|toquei|joguei|estudei|treinei|pratiquei|fiquei|dia)$/.test(w));
  const root = (w: string) => w.replace(/(?:ei|ou|ar|er|ir|ndo|i)$/, '').slice(0, 7);
  const list = (await loadHistory()).filter((d) => d.date >= from && d.date <= to && (words.length ? words.every((w) => plain(d.title).split(/[^a-z0-9]+/).some((y) => y.startsWith(root(w)))) : plain(d.title).includes(plain(q))));
  const lines = (await getDb().journalDays.where('date').between(from, to, true, true).toArray()).filter((d) => !d.deletedAt).flatMap((d) => (d.lines ?? []).filter((l) => !l.ref && words.length && words.every((w) => plain(l.text).split(/[^a-z0-9]+/).some((y) => y.startsWith(root(w))))).map((l) => ({ date: d.date, minutes: l.minutes })));
  const all = [...list, ...lines];
  return { minutes: all.reduce((n, d) => n + d.minutes, 0), count: all.length, days: new Set(all.map((d) => d.date)).size };
}
export async function sleptSince(from: DateKey, to: DateKey): Promise<Array<{ date: DateKey; minutes: number }>> {
  const days = await getDb().journalDays.where('date').between(from, to, true, true).toArray();
  return days.filter((d) => !d.deletedAt && d.bed !== null && d.wake !== null).map((d) => ({ date: d.date, minutes: (d.wake! - d.bed! + 1440) % 1440 }));
}
export async function screenSince(from: DateKey, to: DateKey): Promise<Array<{ date: DateKey; hours: number }>> {
  const days = await getDb().journalDays.where('date').between(from, to, true, true).toArray();
  return days.filter((d) => !d.deletedAt && d.screen !== null && d.screen !== undefined).map((d) => ({ date: d.date, hours: d.screen! }));
}
/** A que horas dormiu e acordou, da noite mais nova para a mais velha. */
export async function nightsBefore(today: DateKey): Promise<Array<{ date: DateKey; bed: number; wake: number }>> {
  const days = await getDb().journalDays.where('date').between(addDays(today, -6), today, true, true).toArray();
  return days.filter((d) => !d.deletedAt && d.bed !== null && d.wake !== null).map((d) => ({ date: d.date, bed: d.bed!, wake: d.wake! })).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
}
export async function linesOf(date: DateKey): Promise<string[]> {
  const db = getDb();
  const d = (await db.journalDays.where('date').equals(date).toArray()).find((x) => !x.deletedAt);
  const lines = (d?.lines ?? []).filter((l) => !l.ref).map((l) => l.text);
  return [...new Set([...lines, ...(await loadHistory()).filter((h) => h.date === date).map((h) => h.title)])];
}
/** O fim das férias que estão valendo (ou das próximas). */
export async function vacationEnd(today: DateKey): Promise<DateKey | null> {
  const e = (await getDb().events.filter((x) => !x.deletedAt && isSeason(x) && seasonKind(x) === 'vacation' && x.endDate >= today).sortBy('start'))[0];
  return e?.endDate ?? null;
}
export async function booksLeft(q: string): Promise<Array<{ title: string; left: number; chapters: number }>> {
  const words = plain(q).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && w !== 'livro');
  return (await getDb().goals.filter((g) => !g.deletedAt && (g.status === 'active' || g.status === 'planned')).toArray()).flatMap((g) => {
    const r = routeOf(g);
    const b = r.kind === 'book' ? currentBook(r) : undefined;
    return b && words.every((w) => plain(`${b.title} ${g.name}`).includes(w)) ? [{ title: b.title, left: b.chapters - b.read, chapters: b.chapters }] : [];
  });
}

export async function spentBetween(from: DateKey, to: DateKey, q = ''): Promise<{ total: number; top: Array<{ name: string; amount: number }> }> {
  const db = getDb();
  const cats = new Map((await db.budgetCategories.toArray()).filter((c) => c.kind === 'expense').map((c) => [c.id, c.name]));
  const by = new Map<string, number>();
  for (const e of await db.budgetEntries.toArray()) if (!e.deletedAt && e.date >= from && e.date <= to && cats.has(e.categoryId) && (!q || plain(`${cats.get(e.categoryId)} ${e.description}`).includes(plain(q)))) by.set(cats.get(e.categoryId)!, (by.get(cats.get(e.categoryId)!) ?? 0) + e.amount);
  const top = [...by].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  return { total: top.reduce((n, x) => n + x.amount, 0), top: top.slice(0, 3) };
}
