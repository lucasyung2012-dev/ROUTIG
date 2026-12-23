import { weekday, type DateKey } from './dates';
import { habitPeriods, logMeets, scheduleAt, type Habit, type HabitLog } from './habits';

export interface HabitFacts {
  /** Dias em que foi cumprido. */
  times: number;
  /** Períodos seguidos cumpridos agora, e o recorde. Pausa não quebra. */
  run: number;
  best: number;
  /** Dia ou semana: em que a sequência é contada. */
  unit: 'day' | 'week' | 'month' | 'year';
  /** Quantas vezes em cada dia da semana (0 = domingo). */
  weekdays: number[];
}

export function habitFacts(h: Habit, logs: ReadonlyMap<DateKey, HabitLog>, today: DateKey, weekStartsOn: 0 | 1): HabitFacts {
  const met = [...logs.values()].filter((l) => logMeets(h.method, scheduleAt(h, l.date), l.value));
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  for (const l of met) weekdays[weekday(l.date)]!++;
  let run = 0;
  let best = 0;
  for (const p of habitPeriods(h, logs, h.startDate, today, today, weekStartsOn)) {
    if (p.met) best = Math.max(best, ++run);
    // O período de hoje ainda está em aberto, e pausa não conta contra.
    else if (!p.current && !p.paused) run = 0;
  }
  const period = scheduleAt(h, today)?.period ?? 'day';
  return { times: met.length, run, best, unit: period === 'interval' ? 'day' : period, weekdays };
}
