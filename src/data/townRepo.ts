import type { DateKey } from '@/domain/dates';
import { bestStreak } from '@/domain/route';
import { awayDays, prizesFor, seedsEarned, townOf, type Built, type Prize } from '@/domain/town';
import { seedsLeft, settle, waiting, type ParkPlan } from '@/domain/myPark';
import type { Done } from '@/domain/history';
import { getDb } from './db';
import { loadHistory } from './historyRepo';
import { loadPlan } from './myParkRepo';
import { countedDays } from './routeRepo';

export interface Town {
  town: Built[];
  plan: ParkPlan;
  history: Done[];
  seeds: number;
  /** Prêmios de sequência ganhos e ainda fechados. */
  gifts: Prize[];
  best: number;
  /** Dias em que algo foi feito. */
  days: number;
  /** Coisas feitas fora dos objetivos: viram flores do campo. */
  wild: number;
  away: number;
}
export async function loadTown(today: DateKey, weekStartsOn: 0 | 1): Promise<Town> {
  const [history, goals, raw, counted] = await Promise.all([loadHistory(), getDb().goals.toArray(), loadPlan(), countedDays(today)]);
  const town = townOf(goals, history, raw.looks);
  const plan = settle(raw, town.map((b) => b.id));
  const days = new Set([...history.map((d) => d.date), ...counted]);
  const best = bestStreak(counted, weekStartsOn);
  return { town, plan, history, best, seeds: seedsLeft(seedsEarned(days, weekStartsOn), plan), gifts: waiting(prizesFor(best), plan), days: days.size, wild: history.filter((d) => d.source !== 'goal').length, away: awayDays(counted, today) };
}
