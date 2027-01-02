import { getDb, later } from './db';
import { newId, nowIso } from '@/domain/ids';
import { PURGED_PREFIX, readPurged, type PurgedNote } from '@/domain/trash';

/**
 * Deixa o bilhete de "apagado de vez" (domain/trash.ts) antes de apagar: sem ele, o outro aparelho
 * devolve o registro. Dentro de uma transação, ela precisa ter `kv` e as tabelas citadas.
 */
export async function leavePurged(items: ReadonlyArray<readonly [table: string, id: string]>): Promise<void> {
  const db = getDb();
  let at = nowIso();
  // Mexido num aparelho de relógio adiantado, o registro pareceria mais novo que o bilhete e voltaria.
  for (const [t, id] of items) {
    const r = (await db.table(t).get(id)) as { updatedAt?: unknown } | undefined;
    if (typeof r?.updatedAt === 'string' && r.updatedAt > at) at = r.updatedAt;
  }
  await db.kv.put({ key: `${PURGED_PREFIX}${newId('del')}`, value: { at, ids: items.map(([t, x]) => `${t}:${x}`) } satisfies PurgedNote, updatedAt: nowIso() });
}

/** Registro de id fixo refeito depois de apagado de vez: a hora de agora, sempre depois do bilhete. */
export async function afterPurged(table: string, id: string): Promise<string> {
  return later(nowIso(), readPurged(await getDb().kv.where('key').startsWith(PURGED_PREFIX).toArray()).get(`${table}:${id}`));
}
