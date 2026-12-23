import { addDays, diffDays, type DateKey } from '@/domain/dates';
import type { Stop } from '@/domain/route';
import { isSleep, isWake } from '@/domain/night';
import { getDb } from './db';
import { inputOf, updateEvent, updateOccurrence } from './eventsRepo';
import { completeStop, setNextStop, skipStop } from './routeRepo';
import { skipOccurrence, updateTask } from './tasksRepo';

/** O que fazer com o que ficou: passar para o outro dia, contar como feito ou deixar para lá. */
export type Leftover = 'next' | 'done' | 'drop';

/** Depois da meia-noite, o dia que está fechando ainda é o de ontem. */
export const closingDay = (today: DateKey, hour: number): DateKey => (hour < 5 ? addDays(today, -1) : today);

/** O que ficou para trás e pode mudar de dia. O estudo da prova volta sozinho, e dormir é o fim do dia. */
export const leftovers = (stops: readonly Stop[]): Stop[] => stops.filter((s) => !s.done && s.source !== 'habit' && s.source !== 'study' && !isSleep(s.title) && !isWake(s.title));

/** Compromisso pode ter acontecido sem ninguém marcar: o app pergunta em vez de mudar sozinho. */
export const guessLeft = (s: Stop): Leftover | null => (s.source === 'event' ? null : 'next');

export async function settle(stop: Stop, what: Leftover, date: DateKey, target: DateKey): Promise<void> {
  if (what === 'done') return void (await completeStop(stop, date));
  if (stop.source === 'task') {
    const task = await getDb().tasks.get(stop.refId);
    if (!task) return;
    if (what === 'next') await updateTask(task.id, { dueDate: target });
    // A que se repete só pula esta vez; a outra fica em Tarefas, sem dia.
    else if (task.recurrence) await skipOccurrence(task.id);
    else await updateTask(task.id, { dueDate: null, dueTime: null });
    return;
  }
  if (what === 'drop') return void (await skipStop(stop, date));
  if (stop.source === 'goal') return setNextStop(stop.refId, target, true);
  const [id, series] = [stop.refId.split(':')[0]!, stop.refId.slice(stop.refId.indexOf(':') + 1)];
  const e = await getDb().events.get(id);
  if (!e) return;
  if (e.recurrence) return void (await updateOccurrence(id, series, { date: target }));
  await updateEvent(id, { ...inputOf(e), start: target, endDate: addDays(target, diffDays(e.endDate, e.start)) });
}
