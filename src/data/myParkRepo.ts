import { getDb } from './db';
import { nowIso } from '@/domain/ids';
import { readPlan, type ParkPlan } from '@/domain/myPark';

const KEY = 'myPark';
export const loadPlan = async (): Promise<ParkPlan> => readPlan((await getDb().kv.get(KEY))?.value);

/** Lê e grava na mesma transação: dois toques rápidos não se atropelam. */
export async function changePlan(fn: (p: ParkPlan) => ParkPlan): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    await db.kv.put({ key: KEY, value: fn(readPlan((await db.kv.get(KEY))?.value)), updatedAt: nowIso() });
  });
}
