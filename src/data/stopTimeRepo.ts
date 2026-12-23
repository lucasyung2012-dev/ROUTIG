import type { DateKey } from '@/domain/dates';
import { routeOf, type Stop } from '@/domain/route';
import { emptyTaskInput } from '@/domain/tasks';
import { getDb } from './db';
import { inputOf, updateEvent, updateOccurrence } from './eventsRepo';
import { createTask, softDeleteTask, updateTask } from './tasksRepo';

/** Muda só a hora de uma parada da rota. No que se repete no Calendário, vale só para este dia. */
export async function setStopTime(stop: Stop, date: DateKey, time: string): Promise<() => Promise<unknown>> {
  const db = getDb();
  if (stop.source === 'event') {
    const id = stop.refId.split(':')[0]!;
    const before = inputOf((await db.events.get(id))!);
    if (before.recurrence) await updateOccurrence(id, stop.refId.slice(id.length + 1), { startTime: time });
    else await updateEvent(id, { ...before, allDay: false, startTime: time, approx: false });
    return () => updateEvent(id, before);
  }
  if (stop.source === 'task') {
    const before = (await db.tasks.get(stop.refId))!;
    await updateTask(stop.refId, { dueDate: date, dueTime: time });
    return () => updateTask(stop.refId, { dueDate: before.dueDate, dueTime: before.dueTime });
  }
  // O objetivo não tem hora: a parada de hoje vira uma tarefa com hora, que marca o objetivo ao ser feita.
  const g = (await db.goals.get(stop.refId))!;
  const t = await createTask(emptyTaskInput({ title: g.name, dueDate: date, dueTime: time }));
  return () => softDeleteTask(t.id);
}

/** Tarefa, compromisso e objetivo de ritmo ou livro aceitam hora; prova dividida e etapas seguem o plano delas. */
export async function takesTime(stop: Stop): Promise<boolean> {
  if (stop.done || !stop.refId) return false;
  if (stop.source === 'event' || stop.source === 'task') return true;
  const g = stop.source === 'goal' ? await getDb().goals.get(stop.refId) : undefined;
  return !!g && routeOf(g).kind !== 'steps';
}
