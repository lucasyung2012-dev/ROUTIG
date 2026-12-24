import type { DateKey } from '@/domain/dates';
import { nowIso } from '@/domain/ids';
import { getDb } from './db';

/** Quantas vezes a pessoa saiu do app durante um foco, por dia. O aparelho não conta para onde foi. */
const key = (d: DateKey) => `focusExits:${d}`;
const num = (v: unknown) => (typeof v === 'number' && v > 0 ? Math.floor(v) : 0);
export const loadExits = async (d: DateKey) => num((await getDb().kv.get(key(d)))?.value);
export async function addExit(d: DateKey): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    await db.kv.put({ key: key(d), value: (await loadExits(d)) + 1, updatedAt: nowIso() });
  });
}
