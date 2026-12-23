import { getDb } from './db';
import { purgeAssessment, purgeSubject } from './academyRepo';
import { purgeEvent } from './eventsRepo';
import { purgeDeck } from './flashcardsRepo';
import { purgeItem as purgeInbox } from './inboxRepo';
import { purgeInterest } from './interestsRepo';
import { isFileUsed, purgeItem as purgeLibrary } from './libraryRepo';
import { purgeNote } from './notesRepo';
import { purgeProject } from './projectsRepo';
import { purgeTask, restoreTask } from './tasksRepo';
import { restoreNote } from './notesRepo';
import { restoreEvent } from './eventsRepo';
import { restoreProject } from './projectsRepo';
import type { ModuleId } from '@/app/modules';
import { newId, nowIso } from '@/domain/ids';
import { FAMILY, PURGED_PREFIX, TRASH_HOME, trashLabel, type PurgedNote } from '@/domain/trash';

export interface TrashEntry {
  table: string;
  id: string;
  module: ModuleId;
  /** Vazio quando não tem nome ou quando Finanças está com PIN. */
  label: string;
  /** Sem nome próprio: de quem é ("Tocar violão") e de que dia. */
  owner: string;
  day: string;
  locked: boolean;
  deletedAt: string;
}

type Row = Record<string, unknown> & { id: string };

/** Tudo o que está na lixeira, de todos os módulos, do mais recente para o mais antigo. */
export async function loadTrash(): Promise<TrashEntry[]> {
  const db = getDb();
  const pin = !!(await db.kv.get('finance.pin'));
  const lists = await Promise.all(
    Object.entries(TRASH_HOME).map(async ([table, module]) => {
      const rows = (await db.table(table).filter((r: Row) => !!r.deletedAt).toArray()) as Row[];
      const locked = pin && module === 'finance';
      return rows.map((r): TrashEntry => ({ table, id: r.id, module, label: locked ? '' : trashLabel(r), owner: '', day: '', locked, deletedAt: String(r.deletedAt) }));
    }),
  );
  // Um registro não tem nome: vale o do hábito, da matéria ou do ativo dele.
  await Promise.all(
    lists.flat().filter((e) => !e.label && !e.locked).map(async (e) => {
      const r = (await db.table(e.table).get(e.id)) as Row | undefined;
      for (const [parent, kids] of Object.entries(FAMILY))
        for (const [child, field] of kids)
          if (r && child === e.table && field !== 'id' && typeof r[field] === 'string' && !e.owner) e.owner = trashLabel(((await db.table(parent).get(r[field] as string)) as Row | undefined) ?? {});
      if (r && typeof r.date === 'string') e.day = r.date.slice(0, 10);
    }),
  );
  return lists.flat().sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

/** Os módulos com regra própria (soltar tarefas de um projeto, apagar o arquivo que ninguém mais usa...). */
const OWN: Record<string, (id: string) => Promise<unknown>> = {
  tasks: purgeTask, events: purgeEvent, notes: purgeNote, projects: purgeProject, inbox: purgeInbox, libraryItems: purgeLibrary, interests: purgeInterest, subjects: purgeSubject, assessments: purgeAssessment, decks: purgeDeck,
};

async function family(table: string, id: string): Promise<Array<[string, string]>> {
  const db = getDb();
  const out: Array<[string, string]> = [[table, id]];
  const seen = new Set([`${table}:${id}`]);
  for (let i = 0; i < out.length; i++) {
    const [t, owner] = out[i]!;
    for (const [child, field] of FAMILY[t] ?? [])
      for (const r of (await db.table(child).filter((x: Row) => x[field] === owner).toArray()) as Row[])
        if (!seen.has(`${child}:${r.id}`)) {
          seen.add(`${child}:${r.id}`);
          out.push([child, r.id]);
        }
  }
  return out;
}

/** Apaga de vez, com tudo o que só existia por causa disso, e avisa os outros aparelhos para não devolver. */
export async function purgeForever(items: ReadonlyArray<{ table: string; id: string }>): Promise<void> {
  const db = getDb();
  const gone = new Set<string>();
  for (const { table, id } of items) {
    if (gone.has(`${table}:${id}`)) continue;
    const all = await family(table, id);
    const songs = (await db.songs.bulkGet(all.filter(([t]) => t === 'songs').map(([, x]) => x))).flatMap((s) => s?.files.map((f) => f.fileId) ?? []);
    // O bilhete vem antes: se o app fechar no meio, o que sobrou continua na lixeira e nada volta do outro aparelho.
    const at = nowIso();
    await db.kv.put({ key: `${PURGED_PREFIX}${newId('del')}`, value: { at, ids: all.map(([t, x]) => `${t}:${x}`) } satisfies PurgedNote, updatedAt: at });
    await OWN[table]?.(id);
    await db.transaction('rw', [...new Set(all.map(([t]) => t))].map((t) => db.table(t)), async () => {
      for (const [t, x] of all) await db.table(t).delete(x);
    });
    for (const f of songs) if (!(await isFileUsed(f))) await db.files.delete(f);
    all.forEach(([t, x]) => gone.add(`${t}:${x}`));
  }
}

const BACK: Record<string, (id: string) => Promise<unknown>> = { tasks: restoreTask, notes: restoreNote, events: restoreEvent, projects: restoreProject };

export async function restoreFromTrash({ table, id }: { table: string; id: string }): Promise<void> {
  if (BACK[table]) return void (await BACK[table]!(id));
  const db = getDb();
  await db.transaction('rw', db.table(table), async () => {
    const r = (await db.table(table).get(id)) as (Row & { rev?: number }) | undefined;
    if (r?.deletedAt) await db.table(table).put({ ...r, deletedAt: null, updatedAt: nowIso(), rev: (r.rev ?? 0) + 1 });
  });
}
