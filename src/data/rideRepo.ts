import { rideStart } from '@/domain/ride';
import type { DateKey } from '@/domain/dates';
import type { Stop } from '@/domain/route';
import { getDb } from './db';
import { loadHistory } from './historyRepo';

/** Quantos dias da viagem, antes de hoje, tiveram alguma coisa feita. */
export async function loadRideDays(today: DateKey): Promise<number> {
  const from = rideStart(today);
  return new Set((await loadHistory()).filter((d) => d.date >= from && d.date < today).map((d) => d.date)).size;
}

/** O lugar escrito em cada compromisso do dia, pela chave da parada. */
export async function loadWhere(stops: readonly Stop[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const s of stops) {
    if (s.source !== 'event' || s.done) continue;
    const [id, day] = s.refId.split(':') as [string, string];
    const e = await getDb().events.get(id);
    const where = (e?.overrides[day]?.location ?? e?.location ?? '').trim();
    if (where) out[s.key] = where;
  }
  return out;
}
