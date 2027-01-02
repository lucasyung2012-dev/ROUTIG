import { addDays, diffDays, type DateKey } from '@/domain/dates';
import type { Stop } from '@/domain/route';
import { isSleep, isWake } from '@/domain/night';
import { nowIso } from '@/domain/ids';
import { getDb } from './db';
import { inputOf, updateEvent, updateOccurrence } from './eventsRepo';
import { completeStop, setNextStop, skipStop } from './routeRepo';
import { skipOccurrence, updateTask } from './tasksRepo';

/** O que fazer com o que ficou: passar para o outro dia, fazer ainda hoje, contar como feito ou deixar para lá. */
export type Leftover = 'next' | 'stay' | 'done' | 'drop';

/** Como a pessoa quer fechar o dia: para onde vai o que ficou e a partir de que hora o app oferece (0: nunca). */
export interface ClosePrefs {
  rest: 'next' | 'stay' | 'ask';
  hour: number;
}
export const CLOSE_HOURS = [19, 20, 21, 22, 0] as const;
export const CLOSE_DEFAULT: ClosePrefs = { rest: 'next', hour: 20 };
const PREFS_KEY = 'closeDayPrefs';
export async function loadClosePrefs(): Promise<ClosePrefs> {
  const v = (await getDb().kv.get(PREFS_KEY))?.value as Partial<ClosePrefs> | undefined;
  return {
    rest: v?.rest === 'stay' || v?.rest === 'ask' ? v.rest : 'next',
    hour: (CLOSE_HOURS as readonly unknown[]).includes(v?.hour) ? v!.hour! : CLOSE_DEFAULT.hour,
  };
}
export const saveClosePrefs = async (p: ClosePrefs): Promise<void> => void (await getDb().kv.put({ key: PREFS_KEY, value: p, updatedAt: nowIso() }));

/** Depois da meia-noite, o dia que está fechando ainda é o de ontem. */
export const closingDay = (today: DateKey, hour: number): DateKey => (hour < 5 ? addDays(today, -1) : today);

/** O que ficou para trás e pode mudar de dia. O estudo da prova volta sozinho, e dormir é o fim do dia. */
export const leftovers = (stops: readonly Stop[]): Stop[] => stops.filter((s) => !s.done && s.source !== 'habit' && s.source !== 'study' && !isSleep(s.title) && !isWake(s.title));

/** Compromisso pode ter acontecido sem ninguém marcar: o app pergunta em vez de mudar sozinho. */
export const guessLeft = (s: Stop, rest: ClosePrefs['rest'] = 'next'): Leftover | null => (s.source === 'event' || rest === 'ask' ? null : rest);

export async function settle(stop: Stop, what: Leftover, date: DateKey, target: DateKey): Promise<void> {
  if (what === 'stay') return;
  if (what === 'done') return void (await completeStop(stop, date));
  if (stop.source === 'task') {
    const task = await getDb().tasks.get(stop.refId);
    if (!task) return;
    if (what === 'next') await updateTask(task.id, { dueDate: target });
    // A que se repete só pula esta vez; a outra fica em Tarefas, sem dia.
    else if (task.recurrence) await skipOccurrence(task.id, task.dueDate);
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
