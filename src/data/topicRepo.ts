import { addDays, type DateKey } from '@/domain/dates';
import { nowIso } from '@/domain/ids';
import { finished, newTopic, type Topic, type TopicLesson } from '@/domain/lesson';
import { plain } from '@/domain/routeIcons';
import { getDb } from './db';

/* Cada assunto é uma linha só dele no banco: dois aparelhos podem estudar coisas diferentes sem um apagar o outro. */

const PRE = 'topic:';
const isTopic = (v: unknown): v is Topic => !!v && typeof v === 'object' && typeof (v as Topic).id === 'string' && typeof (v as Topic).subject === 'string' && Array.isArray((v as Topic).runs);
export async function loadTopics(): Promise<Topic[]> {
  const rows = await getDb().kv.where('key').startsWith(PRE).toArray();
  return rows.map((r) => r.value).filter(isTopic).filter((t) => !t.deletedAt);
}
export const getTopic = async (id: string): Promise<Topic | null> => {
  const v = (await getDb().kv.get(PRE + id))?.value;
  return isTopic(v) && !v.deletedAt ? v : null;
};
const put = (t: Topic) => getDb().kv.put({ key: PRE + t.id, value: t, updatedAt: nowIso() });
export async function patchTopic(id: string, patch: Partial<Topic> | ((t: Topic) => Topic)): Promise<Topic | null> {
  const db = getDb();
  return db.transaction('rw', db.kv, async () => {
    const v = (await db.kv.get(PRE + id))?.value;
    if (!isTopic(v)) return null;
    const next = typeof patch === 'function' ? patch(v) : { ...v, ...patch };
    await put(next);
    return next;
  });
}
/** O mesmo assunto dito de novo não vira dois: volta a ficar para estudar. */
export async function addTopic(x: { subject: string; title: string; date: DateKey; said?: string; hard?: boolean }): Promise<{ topic: Topic; made: boolean; undo: () => Promise<unknown> }> {
  const same = (await loadTopics()).find((t) => plain(t.subject) === plain(x.subject) && plain(t.title) === plain(x.title));
  if (same) {
    const topic = (await patchTopic(same.id, { due: x.date, ...(x.hard ? { hard: true } : {}), ...(x.said && !same.said.includes(x.said) ? { said: [same.said, x.said].filter(Boolean).join('\n') } : {}) }))!;
    return { topic, made: false, undo: () => patchTopic(same.id, same) };
  }
  const topic = newTopic(x, nowIso());
  await put(topic);
  return { topic, made: true, undo: () => removeTopic(topic.id) };
}
/** Guarda uma lição do curso na primeira vez que ela é feita. O nome é fixo: dois aparelhos não criam duas. */
export async function ensureTopic(t: Topic): Promise<Topic> {
  const db = getDb();
  return db.transaction('rw', db.kv, async () => {
    const v = (await db.kv.get(PRE + t.id))?.value;
    if (isTopic(v) && !v.deletedAt) return v;
    const next = { ...t, createdAt: t.createdAt || nowIso() };
    await put(next);
    return next;
  });
}
export const putTopics = (list: readonly Topic[]) => getDb().kv.bulkPut(list.map((t) => ({ key: PRE + t.id, value: t, updatedAt: nowIso() })));
export const removeTopic = (id: string) => patchTopic(id, { deletedAt: nowIso() });
export const restoreTopic = (id: string) => patchTopic(id, { deletedAt: null });
export const setLesson = (id: string, lesson: TopicLesson) => patchTopic(id, { lesson, wrong: [] });
export const finishTopic = (id: string, date: DateKey, right: number, total: number, wrong: readonly string[]) => patchTopic(id, (t) => finished(t, date, right, total, wrong));

/** Dias seguidos com alguma lição feita. Hoje ainda por fazer não quebra. */
export function studyStreak(topics: readonly Topic[], today: DateKey): number {
  const days = new Set(topics.flatMap((t) => t.runs.map((r) => r.date)));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  for (; days.has(d); d = addDays(d, -1)) n++;
  return n;
}
