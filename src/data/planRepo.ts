import { addDays, diffDays, startOfWeek, toDateKey, todayKey, type DateKey } from '@/domain/dates';
import { nowIso } from '@/domain/ids';
import { isSleep, isWake } from '@/domain/night';
import { mealAt, type PlanThing } from '@/domain/planDay';
import { familyLogs } from '@/domain/goalFamily';
import { isOpenGoal } from '@/domain/goals';
import { routeOf, shortName, type Stop } from '@/domain/route';
import { plain } from '@/domain/routeIcons';
import { stays } from '@/domain/shift';
import { weekDays, type TryFacts } from '@/domain/weekTry';
import { getDb } from './db';
import { usualSleep } from './dayTalkRepo';
import { loadPace } from './paceRepo';
import { loadPlan, plannedDays, putPlan, weekFirst, type DayPlan, type PlanOut } from './planStore';
import { dropLog, loadExams, loadRouteDay, oncePerDay, skipStop, type RouteDay } from './routeRepo';
import { updateTask } from './tasksRepo';

export interface PlanInput {
  day: RouteDay;
  things: Array<PlanThing & { stop: Stop }>;
  from: number;
  /** Hora de dormir de costume. */
  until: number;
}

const BED = 22 * 60;
/** Junta tudo o que o dia tem por fazer, com o tempo que cada coisa costuma levar e o quanto ela pesa. */
export async function loadPlanInput(date: DateKey, weekStartsOn: 0 | 1, now = new Date()): Promise<PlanInput> {
  const db = getDb();
  const today = todayKey();
  const clock = now.getHours() * 60 + now.getMinutes();
  const from = date === today ? clock : null;
  const week = startOfWeek(date, weekStartsOn);
  const [day, pace, [bed, wake], picks, exams, goals, tasks, logs] = await Promise.all([
    loadRouteDay(date, today, weekStartsOn),
    loadPace(today),
    usualSleep(),
    weekFirst(date, weekStartsOn),
    loadExams(date),
    db.goals.filter((g) => !g.deletedAt).toArray(),
    db.tasks.filter((t) => !t.deletedAt).toArray(),
    db.routeLogs.where('date').between(week, date, true, true).filter((l) => l.kind === 'done' && !l.deletedAt).toArray(),
  ]);
  const left = diffDays(addDays(week, 6), date) + 1;
  const once = oncePerDay(logs, goals);
  const weigh = (s: Stop): number => {
    if (s.source === 'study') {
      const e = exams.find((x) => x.key === s.refId);
      return e && diffDays(e.date, date) <= 2 ? 9 : 6;
    }
    const id = s.source === 'goal' ? s.refId : s.goal?.id;
    const g = id ? goals.find((x) => x.id === id) : undefined;
    // Escolhido na semana pesa mais; o que não cabe mais nos dias que faltam também.
    const goal = g ? 2 + (picks.includes(g.id) ? 3 : 0) + (routeOf(g).perWeek - once.filter((l) => l.refId === g.id).length >= left ? 1 : 0) : 0;
    const t = s.source === 'task' ? tasks.find((x) => x.id === s.refId) : undefined;
    if (!t) return goal || 3;
    const own = { urgent: 8, high: 6, medium: 4, low: 2, none: 3 }[t.priority as string] ?? 3;
    return Math.max(goal, own + Math.min(3, t.moved ?? 0) + (t.dueDate && t.dueDate < date ? 1 : 0));
  };
  const things = day.stops.flatMap((s): PlanInput['things'] => {
    if (s.done || isWake(s.title)) return [];
    const sleep = isSleep(s.title);
    const minutes = (s.guess ? pace(s.title) : null) ?? (s.minutes || 15);
    // Atividade da pessoa com a hora vencida volta para a fila. Compromisso com os outros fica onde estava.
    const lost = from !== null && s.at !== null && s.at + minutes <= from;
    if (lost && (s.source === 'event' || stays(s.title)) && !sleep) return [];
    const at = s.planned || lost || (s.at !== null && (s.at < 0 || s.at >= 1440)) ? null : s.at;
    return [{ key: s.key, source: s.source, title: s.title, minutes, at, weight: weigh(s), part: day.parts.get(s.source === 'goal' ? s.refId : (s.goal?.id ?? '')), within: mealAt(plain(s.title)), ...(sleep ? { sleep: true } : {}), stop: s }];
  });
  const usualBed = bed > 18 * 60 ? bed : 24 * 60;
  return { day, things, from: from ?? Math.min(Math.max(wake + 30, 6 * 60 + 30), 10 * 60 + 30), until: usualBed === 23 * 60 && bed === 23 * 60 && wake === 7 * 60 ? BED : usualBed };
}

/** Vale o plano: grava as horas, e o que não coube sai de hoje. Devolve como desfazer tudo. */
export async function applyPlan(date: DateKey, plan: DayPlan, out: readonly Stop[]): Promise<() => Promise<void>> {
  const before = await loadPlan(date);
  const undos: Array<() => Promise<unknown>> = [() => putPlan(date, before)];
  // Montar de novo não esquece o que o plano de antes tirou.
  const gone: PlanOut[] = before ? await tookOut(date, before) : [];
  const back = async () => {
    for (const u of [...undos].reverse()) await u();
  };
  const skip = async (s: Stop) => {
    undos.push(await skipStop(s, date));
    const row = (await skipsOf(date)).find((l) => l.source === s.source && l.refId === s.refId);
    if (row) gone.push({ source: 'skip', id: row.id, of: `${s.source}:${s.refId}` });
  };
  try {
    for (const s of out) {
      if (s.source === 'task') {
        const t = await getDb().tasks.get(s.refId);
        if (!t || t.recurrence) await skip(s);
        else {
          await updateTask(t.id, { dueDate: addDays(date, 1) });
          undos.push(() => updateTask(t.id, { dueDate: t.dueDate }));
          gone.push({ source: 'task', id: t.id, due: t.dueDate });
        }
      } else if (s.source === 'goal') await skip(s);
    }
    await putPlan(date, { ...plan, out: gone });
  } catch (e) {
    await back();
    throw e;
  }
  return back;
}

const skipsOf = (date: DateKey) => getDb().routeLogs.where('date').equals(date).filter((l) => l.kind === 'skip' && !l.deletedAt).toArray();
/** O que o plano tirou do dia. Os de antes não anotavam: valem as saídas dos segundos logo depois de guardar o plano. */
async function tookOut(date: DateKey, plan: DayPlan): Promise<PlanOut[]> {
  if (plan.out) return plan.out;
  const at = Date.parse((await getDb().kv.get('dayPlans'))?.updatedAt ?? '');
  const near = (x: string) => Date.parse(x) - at >= -50 && Date.parse(x) - at < 5000;
  const skips = (await skipsOf(date)).filter((l) => (l.source === 'goal' || l.source === 'task') && near(l.createdAt));
  const tasks = await getDb().tasks.filter((t) => !t.deletedAt && !t.recurrence && !t.completedAt && t.dueDate === addDays(date, 1) && near(t.updatedAt)).toArray();
  return [...skips.map((l): PlanOut => ({ source: 'skip', id: l.id, of: `${l.source}:${l.refId}` })), ...tasks.map((t): PlanOut => ({ source: 'task', id: t.id, due: date }))];
}
/** Volta o dia ao que era antes de montar: sem as horas, e com tudo o que tinha saído. Devolve como refazer. */
export async function undoPlan(date: DateKey): Promise<() => Promise<void>> {
  const db = getDb();
  const plan = await loadPlan(date);
  if (!plan) return async () => undefined;
  const out = await tookOut(date, plan);
  const redo: Array<() => Promise<unknown>> = [];
  await putPlan(date, null);
  for (const o of out) {
    if (o.source === 'skip') {
      const row = (await skipsOf(date)).find((l) => l.id === o.id);
      if (!row) continue;
      await dropLog(row.id);
      redo.push(async () => db.routeLogs.put({ ...row, rev: ((await db.routeLogs.get(row.id))?.rev ?? row.rev) + 1, updatedAt: nowIso() }));
      continue;
    }
    const t = await db.tasks.get(o.id);
    // Se a pessoa já mexeu no dia da tarefa, vale o que ela escolheu.
    if (!t || t.deletedAt || t.completedAt || t.dueDate !== addDays(date, 1)) continue;
    await updateTask(t.id, { dueDate: o.due });
    redo.push(() => updateTask(t.id, { dueDate: t.dueDate }));
  }
  return async () => {
    for (const r of redo) await r();
    await putPlan(date, { ...plan, out });
  };
}

const DAY_USE = 14 * 60;
/** Quanto tempo livre cada dia da semana tem, tirando o que já está marcado. Dia fora fica com zero. */
export async function weekRoom(week: DateKey, weekStartsOn: 0 | 1): Promise<Array<{ date: DateKey; free: number }>> {
  const today = todayKey();
  return Promise.all(
    weekDays(week).filter((d) => d >= today).map(async (date) => {
      const day = await loadRouteDay(date, today, weekStartsOn);
      const busy = day.stops.filter((s) => s.source === 'event' && s.at !== null && s.at >= 0 && s.at < 1440 && !isSleep(s.title) && !isWake(s.title)).reduce((n, s) => n + s.minutes, 0);
      return { date, free: day.mode === 'away' ? 0 : Math.max(0, (DAY_USE - busy) * (day.mode === 'busy' ? 0.15 : 0.3)) };
    }),
  );
}

/** O que os números da semana dizem, para escolher (e conferir) a mudança. */
export async function weekFacts(week: DateKey): Promise<TryFacts> {
  const db = getDb();
  const [goals, logs, plans] = await Promise.all([
    db.goals.filter((g) => !g.deletedAt && isOpenGoal(g) && !g.route?.off).toArray(),
    db.routeLogs.where('date').between(week, addDays(week, 6), true, true).filter((l) => l.kind === 'done' && !l.deletedAt).toArray(),
    plannedDays(),
  ]);
  const days = (list: typeof logs) => new Set(list.map((l) => l.date)).size;
  return {
    goals: goals.map((g) => ({ id: g.id, name: shortName(g.name), perWeek: routeOf(g).perWeek, days: days(familyLogs(g, goals, logs)) })),
    early: days(logs.filter((l) => (l.source === 'goal' || l.source === 'task' || l.source === 'study') && toDateKey(new Date(l.createdAt)) === l.date && new Date(l.createdAt).getHours() < 12)),
    planned: weekDays(week).filter((d) => plans.has(d)).length,
    active: days(logs),
  };
}
