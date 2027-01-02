/**
 * A folha do dia escrita em dois aparelhos: junta parte por parte (cada linha, cada humor, a frase, a
 * foto, o sono e a tela), para nenhum lado sumir inteiro. Cada parte mexida leva a hora em `when`:
 * vale a mais nova. Linha que tem hora em `when` e não está na lista foi apagada, e não volta.
 * Sem hora dos dois lados (folha antiga, ou o outro aparelho numa versão antiga): vazio nunca apaga
 * cheio, e entre dois cheios vale a folha mexida por último.
 * A ordem de juntar não muda o resultado: os aparelhos chegam sozinhos na mesma folha.
 */
import type { JournalDay } from './journal';
import { upOf } from './moods';

const SCALARS = ['bed', 'wake', 'screen', 'phrase', 'photoId', 'mood'] as const;
const LISTS = ['lines', 'feels'] as const;
type Item = { id: string; at: number | null };
type Part = JournalDay & { when?: Record<string, string> };

const empty = (v: unknown) => v === null || v === undefined || v === '';
/** Texto igual para conteúdo igual, seja qual for a ordem dos campos. */
const text = (v: unknown): string =>
  JSON.stringify(v, (_, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? '';
const listOf = (d: Part | null, k: (typeof LISTS)[number]): Item[] => (Array.isArray(d?.[k]) ? (d![k] as Item[]) : []);
/** Mais nova que a anterior, mesmo com o relógio atrasado: quem corrige o que viu sempre ganha. */
const after = (at: string, before: string | undefined) => (before && before >= at ? new Date(Date.parse(before) + 1).toISOString() : at);

/** Com hora, entra no lugar certo; sem hora, no fim (como placeLine). */
function place(list: Item[], x: Item): void {
  const i = x.at === null ? -1 : list.findIndex((y) => y.at !== null && y.at > x.at!);
  list.splice(i < 0 ? list.length : i, 0, x);
}

/** A folha de um backup sobre a de agora: o que ele tem vale; o que foi escrito depois dele continua. */
export function keepLater(cur: JournalDay, back: JournalDay): JournalDay {
  if (cur.deletedAt) return back;
  const out = { ...cur, ...back } as unknown as Record<string, unknown>;
  for (const k of SCALARS) if (empty(back[k]) && !empty(cur[k])) out[k] = cur[k];
  for (const k of LISTS) {
    const list = [...listOf(back, k)];
    const has = new Set(list.map((x) => x.id));
    for (const x of listOf(cur, k)) if (!has.has(x.id)) place(list, x);
    if (back[k] || cur[k]) out[k] = list;
  }
  // O humor do dia é o do último que foi dito, também quando ele é de depois do backup.
  const [end, was] = [(out as unknown as Part).feels?.at(-1), back.feels?.at(-1)];
  if (end && end.id !== was?.id) out.mood = cur.feels?.at(-1)?.id === end.id ? cur.mood : Math.round(upOf(end.moods));
  return out as unknown as JournalDay;
}

/** Desfaz em `cur` só o que mudou de `before` para `after`: o que chegou depois continua. */
export function undoDay(before: JournalDay, after: JournalDay, cur: JournalDay): JournalDay {
  const out = { ...cur } as unknown as Record<string, unknown>;
  for (const k of SCALARS) if (text(before[k]) !== text(after[k])) out[k] = before[k];
  for (const k of LISTS) {
    const [old, then] = [listOf(before, k), new Map(listOf(after, k).map((x) => [x.id, x]))];
    const was = new Set(old.map((x) => x.id));
    const list = listOf(cur, k).filter((x) => was.has(x.id) || !then.has(x.id));
    for (const [i, x] of old.entries()) {
      if (text(then.get(x.id)) === text(x)) continue;
      const at = list.findIndex((y) => y.id === x.id);
      // Volta para depois da que vinha antes dela.
      if (at >= 0) list[at] = x;
      else list.splice(i ? list.findIndex((y) => y.id === old[i - 1]!.id) + 1 : 0, 0, x);
    }
    if (before[k] || cur[k]) out[k] = list;
  }
  return out as unknown as JournalDay;
}

/** Marca a hora de cada parte que mudou de `old` para `next`. */
export function stampParts(old: JournalDay | null, next: JournalDay, at: string): JournalDay {
  const when = { ...old?.when };
  const mark = (k: string) => (when[k] = after(at, when[k]));
  for (const k of SCALARS) if (empty(old?.[k]) ? !empty(next[k]) : old![k] !== next[k]) mark(k);
  for (const k of LISTS) {
    const now = new Map(listOf(next, k).map((x) => [x.id, x]));
    const was = new Map(listOf(old, k).map((x) => [x.id, x]));
    for (const [id, x] of was) if (!now.has(id) || text(now.get(id)) !== text(x)) mark(`${k}:${id}`);
    // Voltou depois de apagada (Desfazer): volta a valer nos outros aparelhos.
    for (const id of now.keys()) if (!was.has(id) && when[`${k}:${id}`]) mark(`${k}:${id}`);
  }
  const { when: _, ...rest } = next;
  return Object.keys(when).length ? { ...rest, when } : rest;
}

const order = (a: string | number, b: string | number) => (a === b ? 0 : a > b ? 1 : -1);
const bare = ({ rev: _r, updatedAt: _u, ...x }: Part) => x;
/** Positivo: `a` é a versão mais alta pela regra comum (rev, depois hora). */
const higher = (a: Part, b: Part) => order(a.rev || 0, b.rev || 0) || order(a.updatedAt || '', b.updatedAt || '');

/** Junta duas versões da mesma folha. Devolve a própria `a` ou `b` quando ela já tem tudo. */
export function mergeDays(a: Part, b: Part): JournalDay {
  if (a.deletedAt || b.deletedAt) return (higher(a, b) || order(text(a), text(b))) >= 0 ? a : b;
  const last = order(a.updatedAt || '', b.updatedAt || '') || order(a.rev || 0, b.rev || 0) || order(text(bare(a)), text(bare(b)));
  const [w, l] = last >= 0 ? [a, b] : [b, a];
  const stamp = (d: Part, k: string) => d.when?.[k] ?? '';
  const pick = <T>(k: string, vw: T, vl: T): T => {
    const t = order(stamp(w, k), stamp(l, k));
    return t ? (t > 0 ? vw : vl) : empty(vw) && !empty(vl) ? vl : vw;
  };

  const out: Part = { ...l, ...w };
  const set = (k: string, v: unknown) => ((out as unknown as Record<string, unknown>)[k] = v);
  for (const k of SCALARS) set(k, pick<unknown>(k, w[k], l[k]));
  for (const k of LISTS) {
    if (!w[k] && !l[k]) continue;
    const [mine, theirs] = [listOf(w, k), listOf(l, k)];
    const other = new Map(theirs.map((x) => [x.id, x]));
    const list = mine.flatMap((x) => pick<Item | undefined>(`${k}:${x.id}`, x, other.get(x.id)) ?? []);
    const has = new Set(mine.map((x) => x.id));
    for (const x of theirs) {
      if (has.has(x.id) || !pick<Item | undefined>(`${k}:${x.id}`, undefined, x)) continue;
      place(list, x);
    }
    set(k, list);
  }
  // O humor do dia sai do último que foi dito.
  const end = out.feels?.at(-1);
  if (end) {
    const own = [w, l].filter((d) => text(d.feels?.at(-1)) === text(end));
    if (own.length < 2) out.mood = own[0] ? own[0].mood : Math.round(upOf(end.moods));
  }
  const when: Record<string, string> = { ...l.when };
  for (const [k, t] of Object.entries(w.when ?? {})) if (t > (when[k] ?? '')) when[k] = t;
  if (Object.keys(when).length) out.when = when;

  const same = (d: Part) => text(bare(out)) === text(bare(d));
  const h = higher(a, b);
  if (h >= 0 && same(a)) return a;
  if (h <= 0 && same(b)) return b;
  return { ...out, rev: Math.max(a.rev || 0, b.rev || 0) + 1, updatedAt: (a.updatedAt || '') > (b.updatedAt || '') ? a.updatedAt : b.updatedAt };
}
