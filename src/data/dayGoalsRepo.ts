import { addDays, startOfWeek, type DateKey } from '@/domain/dates';
import { goalPace } from '@/domain/goalPace';
import { routeOf, shortName } from '@/domain/route';
import type { RouteIcon } from '@/domain/routeIcons';
import { getDb } from './db';

/** Um objetivo que andou no dia: o tempo daquele dia e onde ele está. */
export interface DayGoal {
  id: string;
  name: string;
  icon: RouteIcon;
  minutes: number;
  /** Dias da semana em que andou, até este, e quantos queria. */
  days: number;
  perWeek: number;
  /** De 0 a 100, quando dá para medir. */
  percent: number | null;
}

export async function loadDayGoals(date: DateKey): Promise<DayGoal[]> {
  const db = getDb();
  const from = startOfWeek(date, 1);
  const [goals, all, checkins] = await Promise.all([
    db.goals.filter((g) => !g.deletedAt).toArray(),
    db.routeLogs.where('date').belowOrEqual(date).filter((l) => l.kind === 'done' && !l.deletedAt && l.source === 'goal' && !!l.refId).toArray(),
    db.goalCheckins.filter((c) => !c.deletedAt && c.date <= date).toArray(),
  ]);
  return goals.flatMap((g) => {
    const own = all.filter((l) => l.refId === g.id);
    const today = own.filter((l) => l.date === date);
    if (!today.length) return [];
    const pace = goalPace(g, checkins.filter((c) => c.goalId === g.id), own, date);
    const r = routeOf(g);
    return [{ id: g.id, name: shortName(g.name), icon: r.icon, minutes: today.reduce((n, l) => n + l.minutes, 0), days: new Set(own.filter((l) => l.date >= from && l.date < addDays(from, 7)).map((l) => l.date)).size, perWeek: r.perWeek, percent: pace && pace.total ? Math.min(100, Math.round((pace.done / pace.total) * 100)) : null }];
  });
}
