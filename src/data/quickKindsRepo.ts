import { getDb } from './db';
import { goalInputOf } from '@/domain/goals';
import { nowIso } from '@/domain/ids';
import { todayKey } from '@/domain/dates';
import type { QuickKind } from '@/domain/quickParse';
import { shortName } from '@/domain/route';
import { isSeason, seasonKind } from '@/domain/seasons';
import { kindKey } from '@/domain/quickTitle';
import { updateGoal } from './goalsRepo';

const KEY = 'quickKinds';
const KINDS = ['event', 'task', 'habit', 'goal'];
export type Learned = Record<string, QuickKind>;

/** Os tipos que a pessoa já corrigiu no "+", por nome. Vai junto na sincronização. */
export async function loadLearned(): Promise<Learned> {
  const v = (await getDb().kv.get(KEY))?.value;
  return v && typeof v === 'object' ? (Object.fromEntries(Object.entries(v).filter(([, k]) => KINDS.includes(k as string))) as Learned) : {};
}
export async function learnKinds(said: Learned): Promise<void> {
  if (!Object.keys(said).length) return;
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    const old = Object.entries(await loadLearned()).filter(([k]) => !(k in said));
    await db.kv.put({ key: KEY, value: Object.fromEntries([...old, ...Object.entries(said)].slice(-200)), updatedAt: nowIso() });
  });
}
export const learnedKey = kindKey;

/** O fim das férias marcadas (as que estão correndo ou as próximas). */
export async function vacationEnd(): Promise<string | null> {
  const list = await getDb().events.filter((e) => isSeason(e) && seasonKind(e) === 'vacation' && e.endDate >= todayKey()).sortBy('start');
  return list[0]?.endDate ?? null;
}

/** Objetivos antigos com o prazo no nome: o nome fica curto e o prazo vai para o lugar dele. */
export async function mendGoalNames(): Promise<void> {
  const long = await getDb().goals.filter((g) => !g.deletedAt && shortName(g.name) !== g.name).toArray();
  if (!long.length) return;
  const end = await vacationEnd();
  // Sem férias marcadas o prazo só existe no nome: espera.
  for (const g of long) if (g.deadline || end) await updateGoal(g.id, { ...goalInputOf(g), name: shortName(g.name), deadline: g.deadline ?? end }).catch(() => undefined);
}
