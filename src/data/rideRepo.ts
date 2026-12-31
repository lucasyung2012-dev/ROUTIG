import { rideStart } from '@/domain/ride';
import type { DateKey } from '@/domain/dates';
import { loadHistory } from './historyRepo';

/** Quantos dias da viagem, antes de hoje, tiveram alguma coisa feita. */
export async function loadRideDays(today: DateKey): Promise<number> {
  const from = rideStart(today);
  return new Set((await loadHistory()).filter((d) => d.date >= from && d.date < today).map((d) => d.date)).size;
}
