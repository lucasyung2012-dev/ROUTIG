import type { DateKey } from '@/domain/dates';
import { routeOf, type Stop } from '@/domain/route';
import { emptyTaskInput } from '@/domain/tasks';
import { toMinutes } from '@/domain/events';
import { getDb } from './db';
import { movePlanned } from './planStore';
import { inputOf, updateEvent, updateOccurrence } from './eventsRepo';
import { setSeriesTime, setTaskTime } from './repeatTimeRepo';
import { createTask, softDeleteTask, updateTask } from './tasksRepo';

/** Muda só a hora de uma parada da rota. No que se repete, vale só para este dia, ou sempre. */
export async function setStopTime(stop: Stop, date: DateKey, time: string, always = false): Promise<() => Promise<unknown>> {
  const db = getDb();
  if (stop.source === 'event') {
    const id = stop.refId.split(':')[0]!;
    const before = inputOf((await db.events.get(id))!);
    if (before.recurrence) return setSeriesTime(id, stop.refId.slice(id.length + 1), time, always);
    await updateEvent(id, { ...before, allDay: false, startTime: time, approx: false });
    return () => updateEvent(id, before);
  }
  if (stop.source === 'task') return setTaskTime(stop.refId, date, time, always);
  // O objetivo não tem hora: a parada de hoje vira uma tarefa com hora, que marca o objetivo ao ser feita.
  const g = (await db.goals.get(stop.refId))!;
  const t = await createTask(emptyTaskInput({ title: g.name, dueDate: date, dueTime: time, minutes: stop.minutes || routeOf(g).minutes }));
  return () => softDeleteTask(t.id);
}

/** Quanto a parada leva. No compromisso que se repete, só neste dia; no objetivo, o ritmo dele não muda. */
export async function setStopMinutes(stop: Stop, minutes: number): Promise<() => Promise<unknown>> {
  const db = getDb();
  if (stop.source === 'event') {
    const id = stop.refId.split(':')[0]!;
    const before = inputOf((await db.events.get(id))!);
    if (before.recurrence) await updateOccurrence(id, stop.refId.slice(id.length + 1), { durationMin: minutes });
    else await updateEvent(id, { ...before, durationMin: minutes });
    return () => updateEvent(id, before);
  }
  if (stop.source !== 'task') return async () => undefined;
  const was = (await db.tasks.get(stop.refId))?.minutes ?? null;
  await updateTask(stop.refId, { minutes });
  return () => updateTask(stop.refId, { minutes: was });
}

/** Muda várias de uma vez, só hoje. Se uma falhar, as outras voltam. */
export async function setStopTimes(list: ReadonlyArray<{ stop: Stop; time: string }>, date: DateKey, always = false, pinFirst = true): Promise<() => Promise<unknown>> {
  const undos: Array<() => Promise<unknown>> = [];
  const back = async () => {
    for (const u of undos.reverse()) await u();
  };
  try {
    // "Sempre" vale só para a primeira, a que a pessoa abriu.
    for (const [i, x] of list.entries()) undos.push(x.stop.planned && !(pinFirst && i === 0) ? await movePlanned(x.stop.key, date, toMinutes(x.time)) : await setStopTime(x.stop, date, x.time, always && i === 0));
  } catch (e) {
    await back();
    throw e;
  }
  return back;
}

/** Tarefa, compromisso e objetivo de ritmo ou livro aceitam hora; prova dividida e etapas seguem o plano delas. */
export async function takesTime(stop: Stop): Promise<boolean> {
  if (stop.done || !stop.refId) return false;
  if (stop.source === 'event' || stop.source === 'task') return true;
  const g = stop.source === 'goal' ? await getDb().goals.get(stop.refId) : undefined;
  return !!g && routeOf(g).kind !== 'steps';
}

/** O que se repete tem uma hora de sempre, mesmo que hoje seja outra. */
export async function usualOf(stop: Stop): Promise<{ time: string | null } | null> {
  if (stop.source === 'event') {
    const e = await getDb().events.get(stop.refId.split(':')[0]!);
    return e?.recurrence ? { time: e.startTime } : null;
  }
  const t = stop.source === 'task' ? await getDb().tasks.get(stop.refId) : undefined;
  return t?.recurrence ? { time: t.once ? t.once.time : t.dueTime } : null;
}
