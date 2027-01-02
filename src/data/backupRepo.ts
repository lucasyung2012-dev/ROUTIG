import Dexie, { type EntityTable } from 'dexie';
import { isPurged, readPurged } from '@/domain/trash';
import { APP_VERSION } from '@/app/version';
import { DB_SCHEMA_VERSION, getDb, later, type KvRecord } from './db';
import { LOCAL_ONLY_KV } from '@/domain/sync';
import type { JournalDay } from '@/domain/journal';
import { keepLater, stampParts } from '@/domain/journalMerge';
import { newId, nowIso } from '@/domain/ids';
import {
  autoBackupDue,
  base64ToBytes,
  bytesToBase64,
  hasUserData,
  migrateBackupPrefs,
  oldAutoCopies,
  parseBackup,
  planRecovery,
  serializeBackup,
  type BackupFile,
  type BackupPrefs,
  type BackupTables,
  type ParsedBackup,
  type RecoverGroup,
  type RecoveryPlan,
} from '@/domain/backup';

const PREFS_KEY = 'backup.prefs';

export type SnapshotKind = 'auto' | 'manual' | 'beforeRestore';

/** Cópia interna completa, guardada fora do banco principal. */
export interface Snapshot {
  id: string;
  createdAt: string;
  kind: SnapshotKind;
  appVersion: string;
  schemaVersion: number;
  checksum: string;
  counts: Record<string, number>;
  size: number;
  /** O arquivo de backup inteiro, como texto. */
  text: string;
}

export type SnapshotInfo = Omit<Snapshot, 'text'>;

function infoOf({ text, ...info }: Snapshot): SnapshotInfo {
  void text;
  return info;
}

/** Registro de cada exportação (o arquivo em si fica onde o usuário salvou). */
export interface ExportRecord {
  id: string;
  at: string;
  fileName: string;
  size: number;
  checksum: string;
}

/**
 * Banco separado para as cópias: restaurar ou apagar o banco principal não
 * apaga as cópias. Nada aqui é excluído sem o usuário pedir (Parte 25).
 */
export class BackupDB extends Dexie {
  snapshots!: EntityTable<Snapshot, 'id'>;
  exports!: EntityTable<ExportRecord, 'id'>;

  constructor(name = 'routig-backups') {
    super(name);
    this.version(1).stores({ snapshots: 'id, createdAt, kind', exports: 'id, at' });
  }
}

let backupDb: BackupDB | null = null;
export function getBackupDb(): BackupDB {
  if (!backupDb) backupDb = new BackupDB();
  return backupDb;
}
/** Só para testes. */
export function setBackupDbForTests(db: BackupDB | null): void {
  backupDb = db;
}

/* ---------- Preferências ---------- */

export async function loadBackupPrefs(): Promise<BackupPrefs> {
  return migrateBackupPrefs((await getDb().kv.get(PREFS_KEY))?.value);
}

export async function saveBackupPrefs(prefs: BackupPrefs): Promise<void> {
  await getDb().kv.put({ key: PREFS_KEY, value: migrateBackupPrefs(prefs), updatedAt: nowIso() });
}

/* ---------- Ler e montar ---------- */

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : await new Response(blob).arrayBuffer();
  return bytesToBase64(new Uint8Array(buf));
}

/** Todas as tabelas do banco principal; arquivos binários viram base64. */
export async function collectTables(): Promise<BackupTables> {
  const db = getDb();
  const out: BackupTables = {};
  for (const table of db.tables) {
    const rows = await table.toArray();
    if (table.name === 'files') {
      out.files = await Promise.all(
        rows.map(async (r) => {
          const { blob, ...rest } = r as { blob: Blob } & Record<string, unknown>;
          return { ...rest, data: await blobToBase64(blob) };
        }),
      );
    } else out[table.name] = rows;
  }
  return out;
}

export async function currentCounts(): Promise<Record<string, number>> {
  const db = getDb();
  const entries = await Promise.all(db.tables.map(async (t) => [t.name, await t.count()] as const));
  return Object.fromEntries(entries);
}

export async function buildBackupText(): Promise<{ text: string; checksum: string; counts: Record<string, number>; createdAt: string }> {
  const createdAt = nowIso();
  const { text, header } = await serializeBackup(await collectTables(), { appVersion: APP_VERSION, schemaVersion: DB_SCHEMA_VERSION, createdAt });
  return { text, checksum: header.checksum, counts: header.counts, createdAt };
}

/* ---------- Cópias internas ---------- */

export async function saveSnapshot(kind: SnapshotKind): Promise<SnapshotInfo> {
  const b = await buildBackupText();
  const snap: Snapshot = { id: newId('snap'), createdAt: b.createdAt, kind, appVersion: APP_VERSION, schemaVersion: DB_SCHEMA_VERSION, checksum: b.checksum, counts: b.counts, size: b.text.length, text: b.text };
  await getBackupDb().snapshots.add(snap);
  const info = infoOf(snap);
  saveSummaries({ ...readSummaries(), [info.id]: info });
  return info;
}

/** Quais cópias existem, da mais nova para a mais antiga: só pelos índices, sem abrir nenhuma. */
async function snapshotKeys(): Promise<Array<Pick<Snapshot, 'id' | 'createdAt' | 'kind'>>> {
  const table = getBackupDb().snapshots;
  const kinds = new Map<string, SnapshotKind>();
  await table.orderBy('kind').eachKey((kind, c) => void kinds.set(String(c.primaryKey), kind as SnapshotKind));
  const out: Array<Pick<Snapshot, 'id' | 'createdAt' | 'kind'>> = [];
  await table.orderBy('createdAt').reverse().eachKey((at, c) => void out.push({ id: String(c.primaryKey), createdAt: String(at), kind: kinds.get(String(c.primaryKey))! }));
  return out;
}

/* O resumo de cada cópia (tamanho, contagens) fica à parte, porque ler do banco traz o texto inteiro,
 * de muitos MB. É só um atalho: o que faltar aqui é tirado da própria cópia, uma por vez. */
const summariesKey = () => `routig.copies.${getBackupDb().name}`;
function readSummaries(): Record<string, SnapshotInfo> {
  try {
    const v = JSON.parse(localStorage.getItem(summariesKey()) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, SnapshotInfo>) : {};
  } catch {
    return {};
  }
}
function saveSummaries(all: Record<string, SnapshotInfo>): void {
  try {
    localStorage.setItem(summariesKey(), JSON.stringify(all));
  } catch {
    /* sem espaço: a próxima lista lê das cópias */
  }
}

/** Lista sem carregar o conteúdo (que pode ser grande). */
export async function listSnapshots(): Promise<SnapshotInfo[]> {
  const known = readSummaries();
  const out: SnapshotInfo[] = [];
  let missing = false;
  for (const { id } of await snapshotKeys()) {
    let info = known[id];
    if (!info?.counts) {
      const s = await getBackupDb().snapshots.get(id);
      if (!s) continue;
      info = infoOf(s);
      missing = true;
    }
    out.push(info);
  }
  if (missing || Object.keys(known).length !== out.length) saveSummaries({ ...Object.fromEntries(out.map((s) => [s.id, s])) });
  return out;
}

export async function snapshotText(id: string): Promise<string | null> {
  return (await getBackupDb().snapshots.get(id))?.text ?? null;
}

/** Só com confirmação do usuário na tela. */
export async function deleteSnapshot(id: string): Promise<void> {
  await getBackupDb().snapshots.delete(id);
}

/** Cópia automática diária: só se ligada, se há dados e se a última tem mais de 20 h. */
export async function runAutoBackupIfDue(now = new Date()): Promise<SnapshotInfo | null> {
  const prefs = await loadBackupPrefs();
  const last = (await snapshotKeys()).find((s) => s.kind === 'auto');
  if (!autoBackupDue(last?.createdAt ?? null, prefs, now)) return null;
  if (!hasUserData(await currentCounts())) return null;
  const snap = await saveSnapshot('auto');
  // Limite escolhido pelo usuário em Settings → Backup (0 = guarda todas).
  if (prefs.keepAuto > 0) await deleteOldAutoCopies(prefs.keepAuto);
  return snap;
}

/* ---------- Exportação ---------- */

export async function recordExport(fileName: string, size: number, checksum: string): Promise<void> {
  await getBackupDb().exports.add({ id: newId('exp'), at: nowIso(), fileName, size, checksum });
}

export async function listExports(): Promise<ExportRecord[]> {
  return getBackupDb().exports.orderBy('at').reverse().toArray();
}

/* ---------- Restauração ---------- */

export async function readBackup(text: string): Promise<ParsedBackup> {
  return parseBackup(
    text,
    getDb().tables.map((t) => t.name),
    DB_SCHEMA_VERSION,
  );
}

const isLocalKv = (r: unknown) => LOCAL_ONLY_KV.has(String((r as { key?: unknown }).key));

/**
 * Substitui todos os dados deste aparelho pelos do backup. Antes, guarda uma
 * cópia interna do estado atual ("antes de restaurar"), para dar para voltar.
 * O que é só deste aparelho (os PINs, as preferências de cópia) fica como está:
 * um PIN antigo, já esquecido, não tranca ninguém.
 */
export async function restoreBackup(backup: BackupFile): Promise<SnapshotInfo> {
  const safety = await saveSnapshot('beforeRestore');
  const db = getDb();
  const revive = await reviver();
  await db.transaction('rw', db.tables, async () => {
    const own = (await db.kv.toArray()).filter(isLocalKv);
    for (const table of db.tables) {
      await table.clear();
      const rows = backup.tables[table.name];
      if (!rows?.length) continue;
      if (table.name === 'kv') await db.kv.bulkAdd(rows.filter((r) => !isLocalKv(r)) as KvRecord[]);
      else await table.bulkAdd(table.name === 'files' ? rows.map(fileFromBackup) : revive(table.name, rows));
    }
    await db.kv.bulkPut(own);
  });
  return safety;
}

/**
 * Com a sincronização ligada: o que está no backup volta a valer em todos os aparelhos. O registro
 * que for diferente entra como a mudança mais nova. O que foi criado depois do backup continua, porque
 * o outro aparelho também tem. Guarda antes a mesma cópia "antes de restaurar".
 */
export async function restoreEverywhere(backup: BackupFile): Promise<SnapshotInfo> {
  const safety = await saveSnapshot('beforeRestore');
  const db = getDb();
  const at = reviveAt(readPurged(await db.kv.toArray()));
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      const rows = (backup.tables[table.name] ?? []) as Array<Record<string, unknown>>;
      if (table.name === 'changelog' || !rows.length) continue;
      const isKv = table.name === 'kv';
      const now = new Map<unknown, Record<string, unknown>>();
      if (table.name === 'files') for (const id of await table.toCollection().primaryKeys()) now.set(id, {});
      else for (const r of (await table.toArray()) as Array<Record<string, unknown>>) now.set(isKv ? r.key : r.id, r);
      const back: unknown[] = [];
      for (const r of rows) {
        const cur = now.get(isKv ? r.key : r.id);
        if (table.name === 'files') {
          if (!cur) back.push(fileFromBackup(r));
          continue;
        }
        if (isKv && isLocalKv(r)) continue;
        // Estava na lixeira no backup e hoje existe: voltou ou foi refeito depois. Continua.
        if (cur && !isKv && r.deletedAt && !cur.deletedAt) continue;
        const kept = !cur ? r : isKv ? { ...r, value: keepAdded(String(r.key), r.value, cur.value) } : table.name === 'journalDays' ? (keepLater(cur as unknown as JournalDay, r as unknown as JournalDay) as unknown as typeof r) : r;
        if (cur && sameRow(cur, kept)) continue;
        const rev = Math.max(Number(cur?.rev) || 0, Number(r.rev) || 0) + 1;
        const row = { ...kept, updatedAt: later(at, cur?.updatedAt), ...(isKv ? {} : { rev }) };
        back.push(table.name === 'journalDays' ? stampParts((cur ?? null) as unknown as JournalDay | null, row as unknown as JournalDay, at) : row);
      }
      if (back.length) await table.bulkPut(back);
    }
  });
  return safety;
}

/** Chaves que guardam uma lista de coisas criadas pela pessoa (fichas, categorias, cartas, ano). */
const LIST_KEYS = /^(gym\.plans|tasks\.config|calendar\.config|interests\.categories|history\.overrides|my\.letter|year\.)/;
/** O valor do backup com o que foi acrescentado depois dele. Lista de coisas sem id volta como no backup. */
function keepAdded(key: string, back: unknown, cur: unknown): unknown {
  return LIST_KEYS.test(key) ? join(back, cur) : back;
}
function join(back: unknown, cur: unknown): unknown {
  if (Array.isArray(back) && Array.isArray(cur)) {
    const idOf = (x: unknown) => (x && typeof x === 'object' ? (x as { id?: unknown }).id : x);
    if ([...back, ...cur].some((x) => idOf(x) === undefined)) return back;
    const has = new Set(back.map(idOf));
    return [...back, ...cur.filter((x) => !has.has(idOf(x)))];
  }
  if (!back || !cur || typeof back !== 'object' || typeof cur !== 'object' || Array.isArray(back) || Array.isArray(cur)) return back;
  const [b, c] = [back as Record<string, unknown>, cur as Record<string, unknown>];
  return { ...c, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, k in c ? join(v, c[k]) : v])) };
}

/** O mesmo conteúdo, sem contar a versão nem a ordem dos campos. */
function sameRow(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const text = ({ rev: _r, updatedAt: _u, ...x }: Record<string, unknown>) => JSON.stringify(x, (_, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => (p < q ? -1 : 1))) : v));
  return text(a) === text(b);
}

/** Depois de qualquer bilhete de "apagado de vez", mesmo feito num aparelho de relógio adiantado. */
function reviveAt(purged: ReadonlyMap<string, string>): string {
  const last = [...purged.values()].reduce((a, b) => (b > a ? b : a), '');
  const now = nowIso();
  return last < now ? now : new Date(Date.parse(last) + 1).toISOString();
}

/** O que foi apagado de vez e volta por um backup conta como mexido agora: a sincronização não apaga de novo. */
async function reviver() {
  const purged = readPurged(await getDb().kv.toArray());
  const at = reviveAt(purged);
  return (table: string, rows: readonly unknown[]) => (rows as Array<Record<string, unknown>>).map((r) => (isPurged(purged, table, r) ? { ...r, updatedAt: at } : r));
}

/** Arquivo do backup (base64) de volta para Blob. */
function fileFromBackup(r: unknown) {
  const { data, ...rest } = r as { data: string; mime?: string } & Record<string, unknown>;
  return { ...rest, blob: new Blob([base64ToBytes(data)], { type: rest.mime ?? '' }) };
}

/* ---------- Recuperar sem substituir ---------- */

/** Ids que existem agora em cada tabela (inclusive os da lixeira). */
export async function currentIds(): Promise<Record<string, Set<string>>> {
  const db = getDb();
  const out: Record<string, Set<string>> = {};
  for (const table of db.tables) out[table.name] = new Set((await table.toCollection().primaryKeys()).filter((k): k is string => typeof k === 'string'));
  return out;
}

export async function previewRecovery(backup: BackupFile, groups: readonly RecoverGroup[]): Promise<RecoveryPlan> {
  return planRecovery(backup.tables, await currentIds(), groups);
}

/**
 * Recupera do backup só o que falta neste aparelho, nos módulos escolhidos
 * (Parte 25). Nada que existe é alterado. Antes, guarda uma cópia "antes de
 * restaurar", para dar para voltar.
 */
export async function recoverFromBackup(backup: BackupFile, groups: readonly RecoverGroup[]): Promise<{ plan: RecoveryPlan; safety: SnapshotInfo | null }> {
  const plan = await previewRecovery(backup, groups);
  if (!Object.keys(plan.add).length) return { plan, safety: null };
  const safety = await saveSnapshot('beforeRestore');
  const db = getDb();
  const revive = await reviver();
  const tables = Object.keys(plan.add).map((name) => db.table(name));
  await db.transaction('rw', tables, async () => {
    for (const table of tables) {
      const rows = plan.add[table.name] ?? [];
      await table.bulkAdd(table.name === 'files' ? rows.map(fileFromBackup) : revive(table.name, rows));
    }
  });
  return { plan, safety };
}

/* ---------- Cópias automáticas antigas ---------- */

/** Apaga as cópias automáticas além das `keep` mais novas. Só quando o usuário pede, com confirmação na tela. */
export async function deleteOldAutoCopies(keep: number): Promise<number> {
  const old = oldAutoCopies(await snapshotKeys(), keep);
  await getBackupDb().snapshots.bulkDelete(old.map((s) => s.id));
  return old.length;
}
