import type { DateKey } from '@/domain/dates';
import { SKILLS, trained, type GuitarPath, type Skill } from '@/domain/guitarPath';
import { nowIso } from '@/domain/ids';
import { getDb } from './db';

const KEY = 'guitarPath';
export async function loadGuitar(): Promise<GuitarPath> {
  const v = (await getDb().kv.get(KEY))?.value as Partial<GuitarPath> | undefined;
  return { skills: v?.skills && typeof v.skills === 'object' ? v.skills : {}, pick: SKILLS.find((s) => s === v?.pick) ?? null };
}
const save = async (p: GuitarPath) => void (await getDb().kv.put({ key: KEY, value: p, updatedAt: nowIso() }));
export const pickSkill = async (s: Skill | null) => save({ ...(await loadGuitar()), pick: s });
export async function saveTraining(s: Skill, date: DateKey, clean: boolean): Promise<boolean> {
  const { path, up } = trained(await loadGuitar(), s, date, clean);
  await save(path);
  return up;
}
/** A música que a pessoa está aprendendo no violão. */
export async function songNow(): Promise<string | null> {
  const db = getDb();
  const mine = await db.instruments.filter((i) => !i.deletedAt && i.kind === 'guitar').primaryKeys();
  const songs = await db.songs.filter((s) => !s.deletedAt && mine.includes(s.instrumentId) && (s.status === 'learning' || s.status === 'reviewing')).toArray();
  return songs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.name ?? null;
}
