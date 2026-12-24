import { getDb } from './db';
import { setExtraStop } from './routeRepo';
import { createTask, loadTasksConfig, softDeleteTask, toggleDone, updateTask } from './tasksRepo';
import { addDays, todayKey, type DateKey } from '@/domain/dates';
import { nowIso } from '@/domain/ids';
import { occurrencesInRange } from '@/domain/events';
import { iconFor, plain, type RouteIcon } from '@/domain/routeIcons';
import type { Stop } from '@/domain/route';
import { emptyTaskInput, isClosedKind, statusKind, type Task } from '@/domain/tasks';

/** O que pode ir para a rota de hoje: um objetivo, uma tarefa que já existe ou algo do módulo, pelo nome. */
export interface Thing {
  title: string;
  goalId?: string;
  taskId?: string;
  subjectId?: string;
  module?: TodayModule;
}
export type TodayModule = 'music' | 'sports' | 'languages' | 'library' | 'academy' | 'projects';

const same = (a: string, b: string) => plain(a).trim() === plain(b).trim();
/** A parada de hoje desta coisa. A que falta vem antes da que já foi feita. */
export function stopOf(thing: Thing, stops: readonly Stop[]): Stop | undefined {
  const own = stops.filter((s) =>
    thing.taskId ? s.source === 'task' && s.refId === thing.taskId : (thing.goalId && ((s.source === 'goal' && s.refId === thing.goalId) || s.goal?.id === thing.goalId)) || same(s.title, thing.title),
  );
  return own.find((s) => !s.done) ?? own[0];
}

/** "Hoje não" dito antes: quem põe de volta mudou de ideia. */
async function unskip(source: string, refId: string, date: DateKey): Promise<() => Promise<unknown>> {
  const db = getDb();
  const rows = await db.routeLogs.where('date').equals(date).filter((l) => l.kind === 'skip' && !l.deletedAt && l.source === source && l.refId === refId).toArray();
  if (rows.length) await db.routeLogs.bulkPut(rows.map((l) => ({ ...l, deletedAt: nowIso(), updatedAt: nowIso(), rev: l.rev + 1 })));
  return async () => rows.length && db.routeLogs.bulkPut(rows.map((l) => ({ ...l, updatedAt: nowIso(), rev: l.rev + 2 })));
}

/** Põe na rota de hoje e devolve como desfazer. */
export async function putToday(thing: Thing, today: DateKey = todayKey()): Promise<() => Promise<unknown>> {
  if (thing.goalId) {
    const id = thing.goalId;
    const back = await unskip('goal', id, today);
    await setExtraStop(id, today, true);
    return async () => (await setExtraStop(id, today, false), back());
  }
  if (thing.taskId) {
    const id = thing.taskId;
    const before = await getDb().tasks.get(id);
    if (!before) throw new Error('not_found');
    const back = await unskip('task', id, today);
    await updateTask(id, { dueDate: today });
    return async () => (await updateTask(id, { dueDate: before.dueDate, dueTime: before.dueTime }), back());
  }
  const t = await createTask(emptyTaskInput({ title: thing.title, dueDate: today, originModule: thing.module ?? 'tasks', ...(thing.subjectId ? { subjectId: thing.subjectId } : {}) }));
  return () => softDeleteTask(t.id);
}

/** Tocou, treinou ou leu no módulo: a parada que saiu dali para o Hoje também fica feita. */
export async function closeToday(module: TodayModule, names: readonly string[], date: DateKey): Promise<void> {
  const said = names.map((n) => plain(n).trim()).filter(Boolean);
  if (!said.length) return;
  const cfg = await loadTasksConfig();
  const own = await getDb().tasks.filter((t) => !t.deletedAt && t.originModule === module && t.dueDate === date && !t.recurrence && !isClosedKind(statusKind(cfg, t.statusId)) && said.some((n) => plain(t.title).trim().endsWith(n))).toArray();
  for (const t of own) await toggleDone(t.id);
}

const BY_ICON: Partial<Record<RouteIcon, TodayModule>> = { music: 'music', sport: 'sports', language: 'languages', book: 'library', study: 'academy' };
const isOf = (id: TodayModule, icon: RouteIcon, task?: Task) => (id === 'projects' ? !!task?.projectId : task?.originModule === id || (id === 'academy' && !!task?.subjectId) || BY_ICON[icon] === id);

/** As paradas de hoje que são deste módulo. */
export async function stopsHere(id: TodayModule, stops: readonly Stop[]): Promise<Stop[]> {
  const tasks = await getDb().tasks.bulkGet(stops.map((s) => (s.source === 'task' ? s.refId : '')));
  return stops.filter((s, i) => isOf(id, s.icon, tasks[i]));
}

/** O que já está marcado neste módulo para os próximos sete dias. */
export async function comingHere(id: TodayModule, today: DateKey): Promise<Array<{ key: string; title: string; date: DateKey; time: string | null }>> {
  const db = getDb();
  const [from, to] = [addDays(today, 1), addDays(today, 7)];
  const [tasks, events, cfg] = await Promise.all([db.tasks.filter((t) => !t.deletedAt && !!t.dueDate && t.dueDate >= from && t.dueDate <= to).toArray(), id === 'projects' ? [] : db.events.filter((e) => !e.deletedAt).toArray(), loadTasksConfig()]);
  return [
    ...tasks.filter((t) => !isClosedKind(statusKind(cfg, t.statusId)) && isOf(id, iconFor(t.title, 'task'), t)).map((t) => ({ key: t.id, title: t.title, date: t.dueDate!, time: t.dueTime })),
    ...events.flatMap((e) => occurrencesInRange(e, from, to)).filter((o) => !o.allDay && isOf(id, iconFor(o.title, 'star'))).map((o) => ({ key: `${o.event.id}:${o.seriesDate}`, title: o.title, date: o.date, time: o.startTime })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '99').localeCompare(b.time ?? '99')).slice(0, 3);
}
