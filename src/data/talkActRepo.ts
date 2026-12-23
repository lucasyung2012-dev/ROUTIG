import { getDb } from './db';
import { deleteOccurrence, inputOf, updateEvent, updateOccurrence } from './eventsRepo';
import { createHabit, softDeleteHabit } from './habitsRepo';
import { loadJournalDay, saveJournalDay } from './journalRepo';
import { createNote, emptyNoteInput, softDeleteNote } from './notesRepo';
import { createTask, softDeleteTask, restoreTask, skipOccurrence, updateTask } from './tasksRepo';
import { addDays, diffDays, type DateKey } from '@/domain/dates';
import { occurrencesInRange } from '@/domain/events';
import { emptyHabitInput, defaultFrequency } from '@/domain/habits';
import { newId } from '@/domain/ids';
import type { Act } from '@/domain/talkAct';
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

export async function moveThing(x: Thing, a: Extract<Act, { type: 'move' }>): Promise<Undo> {
  const db = getDb();
  if (x.kind === 'task') {
    const before = (await db.tasks.get(x.id))!;
    await updateTask(x.id, { dueDate: a.date ?? before.dueDate ?? x.date, ...(a.time ? { dueTime: a.time } : {}) });
    return () => updateTask(x.id, { dueDate: before.dueDate, dueTime: before.dueTime });
  }
  const before = inputOf((await db.events.get(x.id))!);
  const date = a.date ?? x.date!;
  if (x.series) await updateOccurrence(x.id, x.series, { date, ...(a.time ? { startTime: a.time } : {}), ...(a.minutes ? { durationMin: a.minutes } : {}) });
  else await updateEvent(x.id, { ...before, start: date, endDate: addDays(date, diffDays(before.endDate, before.start)), ...(a.time ? { allDay: false, startTime: a.time, approx: false } : {}), ...(a.minutes ? { durationMin: a.minutes } : {}) });
  return () => updateEvent(x.id, before);
}

/** Guarda o que é novo: hábito, nota, lista e a frase do dia. */
export async function saveAct(a: Extract<Act, { type: 'habit' | 'note' | 'list' | 'phrase' }>, today: DateKey): Promise<Undo> {
  if (a.type === 'habit') {
    const h = await createHabit(emptyHabitInput(today, { name: a.title, time: a.time, frequency: { ...defaultFrequency(), ...(a.times ? { period: 'week' as const, times: a.times } : { weekdays: a.weekdays }) } }));
    return () => softDeleteHabit(h.id);
  }
  if (a.type === 'note') {
    const n = await createNote(emptyNoteInput({ title: a.title, blocks: [{ id: newId('blk'), type: 'paragraph', text: a.text === a.title ? '' : a.text }] }));
    return () => softDeleteNote(n.id);
  }
  if (a.type === 'list') {
    const t = await createTask(emptyTaskInput({ title: a.title, dueDate: a.date ?? today, checklist: a.items.map((text) => ({ id: newId('chk'), text, done: false })) }));
    return () => softDeleteTask(t.id);
  }
  const before = (await loadJournalDay(today))?.phrase ?? '';
  await saveJournalDay(today, { phrase: a.text });
  return () => saveJournalDay(today, { phrase: before });
}

export async function spentBetween(from: DateKey, to: DateKey): Promise<{ total: number; top: Array<{ name: string; amount: number }> }> {
  const db = getDb();
  const cats = new Map((await db.budgetCategories.toArray()).filter((c) => c.kind === 'expense').map((c) => [c.id, c.name]));
  const by = new Map<string, number>();
  for (const e of await db.budgetEntries.toArray()) if (!e.deletedAt && e.date >= from && e.date <= to && cats.has(e.categoryId)) by.set(cats.get(e.categoryId)!, (by.get(cats.get(e.categoryId)!) ?? 0) + e.amount);
  const top = [...by].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  return { total: top.reduce((n, x) => n + x.amount, 0), top: top.slice(0, 3) };
}
