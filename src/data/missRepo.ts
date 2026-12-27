import type { DateKey } from '@/domain/dates';
import { addDays } from '@/domain/dates';
import { newId, nowIso } from '@/domain/ids';
import { MISS_GAPS, tried, type Miss } from '@/domain/misses';
import { getDb } from './db';
import { storeNoteFile } from './notesRepo';

const PRE = 'miss:';
const isMiss = (v: unknown): v is Miss => !!v && typeof v === 'object' && typeof (v as Miss).fileId === 'string' && Array.isArray((v as Miss).tries);
export async function loadMisses(): Promise<Miss[]> {
  const rows = await getDb().kv.where('key').startsWith(PRE).toArray();
  return rows.map((r) => r.value).filter(isMiss).filter((m) => !m.deletedAt);
}
const put = (m: Miss) => getDb().kv.put({ key: PRE + m.id, value: m, updatedAt: nowIso() });
export async function addMiss(x: { subject: string; photo: File; answer: string; note: string; date: DateKey }): Promise<Miss> {
  const file = await storeNoteFile(x.photo, x.photo.name);
  const m: Miss = { id: newId('miss'), subject: x.subject, fileId: file.id, answer: x.answer.trim().slice(0, 600), note: x.note.trim().slice(0, 600), rights: 0, due: addDays(x.date, MISS_GAPS[0]), tries: [], createdAt: nowIso(), deletedAt: null };
  await put(m);
  return m;
}
async function change(id: string, by: (m: Miss) => Miss): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    const v = (await db.kv.get(PRE + id))?.value;
    if (isMiss(v)) await put(by(v));
  });
}
export const tryMiss = (id: string, date: DateKey, ok: boolean) => change(id, (m) => tried(m, date, ok));
export const removeMiss = (id: string) => change(id, (m) => ({ ...m, deletedAt: nowIso() }));
export const restoreMiss = (id: string) => change(id, (m) => ({ ...m, deletedAt: null }));
/** A foto de um erro guardado não pode sumir quando outra coisa que a usa é apagada. */
export const missUsesFile = async (fileId: string): Promise<boolean> => (await getDb().kv.where('key').startsWith(PRE).toArray()).some((r) => isMiss(r.value) && r.value.fileId === fileId);
