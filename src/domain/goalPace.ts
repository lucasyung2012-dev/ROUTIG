import { addDays, diffDays, startOfWeek, toDateKey, type DateKey } from './dates';
import { goalProgress, type Goal, type GoalCheckin } from './goals';
import { routeOf, type RouteLog } from './route';

/* O ritmo de um objetivo: quanto falta, quanto por dia o prazo pede e quando termina no passo de agora. */

export interface Pace {
  unit: 'chapters' | 'stages' | 'number';
  /** Unidade escrita pela pessoa ("livros"), quando é número. */
  name: string;
  done: number;
  total: number;
  left: number;
  daysLeft: number | null;
  /** Quanto por dia para chegar no prazo. */
  need: number | null;
  /** Quando termina no passo das últimas semanas. Sem movimento, não há previsão. */
  end: DateKey | null;
  /** A previsão cai antes ou depois do prazo. */
  fits: boolean | null;
}
type Log = Pick<RouteLog, 'date' | 'minutes' | 'read'>;
const WINDOW = 28;

export function goalPace(g: Goal, checkins: GoalCheckin[], logs: readonly Log[], today: DateKey): Pace | null {
  const r = routeOf(g);
  const born = toDateKey(new Date(g.createdAt));
  const span = Math.max(7, Math.min(WINDOW, diffDays(today, born) + 1));
  const from = addDays(today, 1 - span);
  let unit: Pace['unit'];
  let name = '';
  let done: number;
  let total: number;
  let moved: number;
  if (r.kind === 'book' && r.books.length) {
    unit = 'chapters';
    done = r.books.reduce((n, b) => n + b.read, 0);
    total = r.books.reduce((n, b) => n + b.chapters, 0);
    moved = logs.filter((l) => l.date >= from && l.date <= today).reduce((n, l) => n + (l.read?.count ?? 0), 0);
  } else if (g.type === 'measurable' && g.indicators.length === 1) {
    const p = goalProgress(g, checkins);
    if (p.kind !== 'percent') return null;
    const { indicator: i, current } = p.parts[0]!;
    const up = i.target > i.start ? 1 : -1;
    unit = 'number';
    name = i.unit;
    total = Math.abs(i.target - i.start);
    done = Math.max(0, Math.min(total, (current - i.start) * up));
    moved = (done * span) / Math.max(7, diffDays(today, born) + 1);
  } else if (g.milestones.length) {
    unit = 'stages';
    total = g.milestones.length;
    done = g.milestones.filter((m) => m.done).length;
    moved = g.milestones.filter((m) => m.done && m.doneAt && toDateKey(new Date(m.doneAt)) >= from).length;
  } else return null;
  const left = Math.max(0, Math.round((total - done) * 100) / 100);
  const daysLeft = g.deadline && g.deadline >= today ? diffDays(g.deadline, today) + 1 : null;
  const speed = moved / span;
  const days = speed > 0 ? Math.ceil(left / speed) : 0;
  const end = left > 0 && speed > 0 && days < 730 ? addDays(today, days) : null;
  return { unit, name, done, total, left, daysLeft, need: daysLeft && left ? left / daysLeft : null, end, fits: end && g.deadline ? end <= g.deadline : null };
}

export interface GoalTime {
  /** Dias diferentes em que ele andou. */
  days: number;
  minutes: number;
  /** Dias desta semana. */
  week: number;
  /** Semanas seguidas com pelo menos um dia (a de agora só conta se já teve). */
  run: number;
  weeks: Array<{ start: DateKey; minutes: number; days: number }>;
}

export function goalTime(logs: readonly Log[], today: DateKey, weekStartsOn: 0 | 1, count = 8): GoalTime {
  const by = new Map<DateKey, { minutes: number; days: Set<DateKey> }>();
  for (const l of logs) {
    const k = startOfWeek(l.date, weekStartsOn);
    const w = by.get(k) ?? { minutes: 0, days: new Set() };
    w.minutes += l.minutes;
    w.days.add(l.date);
    by.set(k, w);
  }
  const now = startOfWeek(today, weekStartsOn);
  let run = 0;
  for (let w = by.has(now) ? now : addDays(now, -7); by.has(w); w = addDays(w, -7)) run++;
  return {
    days: new Set(logs.map((l) => l.date)).size,
    minutes: logs.reduce((n, l) => n + l.minutes, 0),
    week: by.get(now)?.days.size ?? 0,
    run,
    weeks: Array.from({ length: count }, (_, i) => addDays(now, 7 * (i - count + 1))).map((start) => ({ start, minutes: by.get(start)?.minutes ?? 0, days: by.get(start)?.days.size ?? 0 })),
  };
}
