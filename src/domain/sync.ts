/**
 * Sincronização entre aparelhos (V2, decisões D1, D2 e D10): regras puras, sem rede.
 * Cada aparelho guarda no Drive do usuário (pasta oculta do app) uma cópia criptografada dos
 * seus dados. Ao sincronizar, as cópias dos outros aparelhos são juntadas registro a registro:
 * fica a versão mais nova (rev maior; empate → updatedAt mais recente). Exclusões viajam como
 * registros marcados (`deletedAt`), então também chegam aos outros aparelhos.
 */
import type { BackupTables } from './backup';
import type { JournalDay } from './journal';
import { mergeDays } from './journalMerge';
import { keepAdded } from './restoreJoin';
import { isPurged, readPurged } from './trash';

/** Tabelas que não viajam: o log local, os arquivos binários (grandes) e o que é do aparelho. */
export const LOCAL_ONLY_TABLES = new Set(['changelog', 'files']);
/** Chaves de configuração que valem só para este aparelho (travas de tela, estado de foco etc.). */
export const LOCAL_ONLY_KV = new Set(['backup.prefs', 'focus.active', 'notifications.state', 'security', 'finance.pin', 'sync.local']);

type Row = Record<string, unknown>;

function keyOf(table: string, row: Row): string | null {
  const k = table === 'kv' ? row.key : row.id;
  return typeof k === 'string' || typeof k === 'number' ? String(k) : null;
}

function newer(a: Row, b: Row): boolean {
  const ra = typeof a.rev === 'number' ? a.rev : 0;
  const rb = typeof b.rev === 'number' ? b.rev : 0;
  if (ra !== rb) return ra > rb;
  const ua = typeof a.updatedAt === 'string' ? a.updatedAt : '';
  const ub = typeof b.updatedAt === 'string' ? b.updatedAt : '';
  return ua > ub;
}

/**
 * Chave restaurada em todos os aparelhos (`restored`: a hora da versão que o backup trocou). A outra versão,
 * escrita depois dessa hora, ganharia se ninguém tivesse restaurado: o que ela criou se junta ao restaurado.
 * Os dois lados chegam ao mesmo resultado, e a hora só anda quando entra algo novo. null: vale a regra comum.
 */
function joinRestored(a: Row, b: Row): Row | null {
  const aWins = newer(a, b) || (!newer(b, a) && JSON.stringify(a) >= JSON.stringify(b));
  const [won, late] = aWins ? [a, b] : [b, a];
  if (typeof won.restored !== 'string' || String(late.updatedAt ?? '') <= won.restored) return null;
  const value = keepAdded(String(won.key), won.value, late.value);
  if (sorted(value) === sorted(won.value)) return won;
  return { ...won, value, updatedAt: new Date(Date.parse(String(won.updatedAt)) + 1).toISOString() };
}
const sorted = (v: unknown) => JSON.stringify(v, (_, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1))) : x));

/** Só o que deve viajar (sem tabelas e chaves locais). */
export function syncable(tables: BackupTables): BackupTables {
  const out: BackupTables = {};
  for (const [name, rows] of Object.entries(tables)) {
    if (LOCAL_ONLY_TABLES.has(name)) continue;
    out[name] = name === 'kv' ? (rows as Row[]).filter((r) => typeof r.key === 'string' && !LOCAL_ONLY_KV.has(r.key)) : rows;
  }
  return out;
}

export interface MergeResult {
  /** Registros a gravar neste aparelho, por tabela (vindos de outro aparelho e mais novos). */
  incoming: Record<string, Row[]>;
  /** Registros deste aparelho que foram apagados de vez em outro: ids por tabela. */
  purged: Record<string, string[]>;
  /** Quantos registros mudaram aqui. */
  changed: number;
}

/** O que cada lado já tinha visto do outro: o que foi escrito depois disso foi escrito sem ver o outro. */
export interface Known {
  /** Este aparelho, e a hora (dele) da última cópia que enviou. */
  me: string;
  sentAt: string;
  /** Por aparelho, a hora (dele) da última cópia já juntada aqui antes desta vez. */
  seenAt: Record<string, string>;
  /** De que aparelho é cada cópia recebida agora, na mesma ordem. */
  devices: string[];
}

/**
 * A nota que perdeu, escrita por quem não tinha visto a que ganhou, vira uma versão do histórico.
 * Cópia só atrasada não entra. O id é fixo: os dois aparelhos guardam a mesma versão, uma vez.
 * `holder`: de qual cópia ela veio (null: deste aparelho). `here`: a que ganhou é deste aparelho.
 */
function lostNote(lost: Row, won: Row, holder: string | null, here: boolean, known: Known): Row | null {
  const at = typeof lost.updatedAt === 'string' ? lost.updatedAt : '';
  const author = typeof lost.by === 'string' ? lost.by : (holder ?? known.me);
  if (author === known.me ? holder !== null : holder === null) return null;
  const limit = author === known.me ? known.sentAt : (known.seenAt[author] ?? '');
  // Aparelho nunca visto, e as duas versões de fora: não dá para saber. Quem escreveu é que guarda.
  if (!limit && holder !== null && !here) return null;
  if (at <= limit || (lost.title === won.title && JSON.stringify(lost.blocks) === JSON.stringify(won.blocks))) return null;
  return { id: `ver-${String(lost.id)}-${String(lost.rev)}-${at}`, noteId: lost.id, at, title: lost.title, blocks: lost.blocks };
}

/**
 * Junta as cópias dos outros aparelhos com os dados locais. O que some de um lado continua do outro;
 * exclusões são registros com `deletedAt`. Só sai o que tem bilhete de "apagado de vez" (domain/trash.ts).
 * A folha do caderno é juntada parte por parte; a nota editada nos dois lados guarda a que perdeu no histórico.
 */
export function mergeRemote(local: BackupTables, remotes: BackupTables[], known?: Known): MergeResult {
  const incoming: Record<string, Row[]> = {};
  let changed = 0;
  const best = new Map<string, Map<string, Row>>();
  for (const [name, rows] of Object.entries(syncable(local))) {
    const m = new Map<string, Row>();
    for (const r of rows as Row[]) {
      const k = keyOf(name, r);
      if (k !== null) m.set(k, r);
    }
    best.set(name, m);
  }
  const localKeys = new Map<string, Map<string, Row>>([...best].map(([n, m]) => [n, new Map(m)]));
  const lost: Row[] = [];
  /** De qual cópia veio a melhor versão de cada nota (sem entrada: é a deste aparelho). */
  const from = new Map<string, string>();
  // Os bilhetes de todas as cópias primeiro: linha já apagada de vez não disputa com a que foi refeita depois.
  const dead = readPurged([local, ...remotes].flatMap((t) => t.kv ?? []));
  for (const [i, remote] of remotes.entries())
    for (const [name, rows] of Object.entries(syncable(remote))) {
      let m = best.get(name);
      if (!m) {
        m = new Map();
        best.set(name, m);
      }
      for (const r of rows as Row[]) {
        const k = keyOf(name, r);
        if (k === null) continue;
        if (isPurged(dead, name, r)) continue;
        const held = m.get(k);
        const cur = held && !isPurged(dead, name, held) ? held : undefined;
        if (cur && name === 'journalDays') {
          m.set(k, mergeDays(cur as unknown as JournalDay, r as unknown as JournalDay) as unknown as Row);
          continue;
        }
        const joined = cur && name === 'kv' ? joinRestored(cur, r) : null;
        if (joined) {
          m.set(k, joined);
          continue;
        }
        const wins = !cur || newer(r, cur);
        if (wins) m.set(k, r);
        if (cur && known && name === 'notes') {
          const src = from.get(k) ?? null;
          const v = wins ? lostNote(cur, r, src, false, known) : lostNote(r, cur, known.devices[i]!, src === null, known);
          if (v) lost.push(v);
        }
        if (wins && known && name === 'notes') from.set(k, known.devices[i]!);
      }
    }
  if (lost.length) {
    const versions = best.get('noteVersions') ?? new Map<string, Row>();
    best.set('noteVersions', versions);
    for (const v of lost) if (!versions.has(String(v.id)) && !isPurged(dead, 'notes', best.get('notes')!.get(String(v.noteId))!)) versions.set(String(v.id), v);
  }
  const purged: Record<string, string[]> = {};
  for (const [name, m] of best) {
    const mine = localKeys.get(name) ?? new Map<string, Row>();
    const list: Row[] = [];
    for (const [k, r] of m) {
      if (isPurged(dead, name, r)) {
        if (mine.has(k)) {
          (purged[name] ??= []).push(k);
          changed++;
        }
      } else if (mine.get(k) !== r) list.push(r);
    }
    if (list.length) {
      incoming[name] = list;
      changed += list.length;
    }
  }
  return { incoming, purged, changed };
}

/**
 * "Apagar em todos os aparelhos": o aparelho que apaga deixa na nuvem um arquivo vazio com a hora no
 * nome (routig-reset-<ms>.json). Cada aparelho guarda a última marca que já cumpriu; ao sincronizar,
 * uma marca mais nova manda apagar os dados locais antes de juntar. A hora vai no nome para não
 * precisar baixar nada a cada sincronização.
 */
export const RESET_PREFIX = 'routig-reset-';
export const resetFileName = (at: number) => `${RESET_PREFIX}${at}.json`;

/** A marca mais nova entre os nomes de arquivo da nuvem (0 = nenhuma). */
export function latestReset(names: readonly string[]): number {
  let best = 0;
  for (const n of names) {
    const m = /^routig-reset-(\d+)\.json$/.exec(n);
    const at = m ? Number(m[1]) : 0;
    if (at > best) best = at;
  }
  return best;
}

/** Este aparelho ainda precisa cumprir a marca da nuvem? */
export const mustReset = (cloud: number, seen: number): boolean => cloud > 0 && cloud > seen;

/** Código de recuperação: 24 letras e números (sem os que se confundem), em grupos de 4. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function formatRecoveryCode(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < 24; i++) s += ALPHABET[bytes[i % bytes.length]! % ALPHABET.length];
  return s.match(/.{4}/g)!.join('-');
}
export function normalizeRecoveryCode(input: string): string {
  const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean.length === 24 ? clean.match(/.{4}/g)!.join('-') : '';
}
