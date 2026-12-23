import type { DateKey } from '@/domain/dates';
import { getDb } from './db';
import { inputOf, softDeleteEvent, updateEvent, updateFollowing, updateOccurrence } from './eventsRepo';
import { updateTask } from './tasksRepo';

type Undo = () => Promise<unknown>;

/** Muda a hora de um compromisso que se repete: só o daquele dia, ou daquele dia em diante. O que já passou não muda. */
export async function setSeriesTime(id: string, series: DateKey, time: string, always: boolean, minutes?: number | null): Promise<Undo> {
  const before = inputOf((await getDb().events.get(id))!);
  const long = minutes ? { durationMin: minutes } : {};
  if (!always) {
    await updateOccurrence(id, series, { startTime: time, ...long });
    return () => updateEvent(id, before);
  }
  // Se hoje já tinha uma hora só dele, a de sempre passa a valer hoje também.
  const { startTime: _t, ...own } = before.overrides[series] ?? {};
  const { [series]: _o, ...others } = before.overrides;
  const overrides = Object.keys(own).length ? { ...others, [series]: own } : others;
  await updateEvent(id, { ...before, overrides });
  const next = await updateFollowing(id, series, { ...before, overrides, allDay: false, startTime: time, approx: false, ...long });
  return async () => {
    if (next.id !== id) await softDeleteEvent(next.id);
    await updateEvent(id, before);
  };
}

/** A tarefa que se repete guarda a hora de sempre e volta para ela na próxima vez. */
export async function setTaskTime(id: string, date: DateKey | null, time: string, always: boolean): Promise<Undo> {
  const before = (await getDb().tasks.get(id))!;
  const once = before.recurrence && !always ? { time: before.once ? before.once.time : before.dueTime } : null;
  await updateTask(id, { dueDate: date, dueTime: time, once });
  return () => updateTask(id, { dueDate: before.dueDate, dueTime: before.dueTime, once: before.once ?? null });
}
