import { addDays, todayKey, type DateKey } from '@/domain/dates';
import { emptyHabitInput, type Habit } from '@/domain/habits';
import { newId, nowIso } from '@/domain/ids';
import type { Stop } from '@/domain/route';
import { getDb } from './db';
import { createHabit, softDeleteHabit } from './habitsRepo';
import { restoreTask, softDeleteTask, updateTask } from './tasksRepo';

/*
 * Rotina: um hábito com passos ("Preparar para dormir": banho, dente). Os passos moram no hábito; o que já
 * foi marcado vale só para o dia, e por isso amanhã começa tudo desmarcado.
 */
const KEY = 'routineSteps';
export function readSteps(raw: unknown, date: DateKey): Record<string, string[]> {
  const r = raw as { date?: unknown; done?: unknown } | undefined;
  if (r?.date !== date || !r.done || typeof r.done !== 'object') return {};
  return Object.fromEntries(Object.entries(r.done).map(([k, v]) => [k, Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []]));
}
export const loadSteps = async (date: DateKey) => readSteps((await getDb().kv.get(KEY))?.value, date);

export const stepsOf = (h: Pick<Habit, 'id' | 'steps'>, done: Record<string, string[]>) => (h.steps ?? []).map((s) => ({ ...s, done: !!done[h.id]?.includes(s.id) }));

/** Marca ou desmarca um passo. Devolve se com isso todos ficaram feitos. */
export async function toggleStep(stop: Pick<Stop, 'source' | 'refId'>, stepId: string, date: DateKey): Promise<boolean> {
  const db = getDb();
  if (stop.source === 'task') {
    const t = await db.tasks.get(stop.refId);
    if (!t) return false;
    const checklist = t.checklist.map((x) => (x.id === stepId ? { ...x, done: !x.done } : x));
    await updateTask(t.id, { checklist });
    return checklist.every((x) => x.done);
  }
  const h = await db.habits.get(stop.refId);
  if (!h?.steps) return false;
  return db.transaction('rw', db.kv, async () => {
    const done = await loadSteps(date);
    const mine = done[h.id] ?? [];
    const next = mine.includes(stepId) ? mine.filter((x) => x !== stepId) : [...mine, stepId];
    await db.kv.put({ key: KEY, value: { date, done: { ...done, [h.id]: next } }, updatedAt: nowIso() });
    return h.steps!.every((x) => next.includes(x.id));
  });
}

/** A tarefa com passos passa a voltar todo dia. Já feita hoje, a rotina começa amanhã, e a tarefa fica no histórico. */
export async function makeRoutine(taskId: string, today = todayKey()): Promise<{ habit: Habit; undo: () => Promise<unknown> }> {
  const t = await getDb().tasks.get(taskId);
  if (!t || !t.checklist.length) throw new Error('not_found');
  const closed = !!t.completedAt;
  const habit = await createHabit(emptyHabitInput(closed ? addDays(today, 1) : today, { name: t.title, time: t.dueTime, steps: t.checklist.map((x) => ({ id: newId('stp'), text: x.text })) }));
  if (!closed) await softDeleteTask(t.id);
  return { habit, undo: async () => (await softDeleteHabit(habit.id), closed ? undefined : restoreTask(t.id)) };
}
