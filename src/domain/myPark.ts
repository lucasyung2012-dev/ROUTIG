import { isPrize, THEMES, type Built, type Prize, type Theme } from './town';

/** O terreno do parque: um tabuleiro invisível, para nada ficar em cima de nada. */
export const COLS = 10;
export const ROWS = 4;
export const CELLS = COLS * ROWS;
export const DECOR = ['tree', 'pine', 'flowers', 'bench', 'lamp', 'pond', 'fountain', 'picnic'] as const;
export type Decor = (typeof DECOR)[number];
export type Item = Decor | Prize;

export interface ParkPlan {
  /** Onde fica a construção de cada objetivo. */
  spots: Record<string, number>;
  /** Construção escolhida pela pessoa no lugar da sugerida. */
  looks: Record<string, Theme>;
  /** Quanto de cada objetivo já foi visto aqui: o que passou disso acabou de crescer. */
  built: Record<string, number>;
  decor: Array<{ cell: number; kind: Item }>;
  /** Missões da semana já premiadas ("semana|missão"): cada uma vale uma muda. */
  wins: string[];
  /** Prêmios da sequência já abertos. */
  gifts: Prize[];
}

/** Ordem em que as construções ocupam o terreno: perto da rua e sem uma tapar a outra. */
const START = [12, 24, 16, 20, 14, 28, 18, 22, 10, 26, 3, 7, 35, 31, 38, 1, 5, 9];
const isCell = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < CELLS;
const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const pick = <T>(v: unknown, ok: (x: unknown) => x is T): Record<string, T> => Object.fromEntries(Object.entries(rec(v)).filter((e): e is [string, T] => ok(e[1])));

/** Lê o que está guardado (ou veio de outro aparelho) e conserta o que não couber: cada espaço tem um dono só. */
export function readPlan(raw: unknown): ParkPlan {
  const r = rec(raw);
  const used = new Set<number>();
  const spots: ParkPlan['spots'] = {};
  for (const [id, c] of Object.entries(pick(r.spots, isCell))) {
    if (used.has(c)) continue;
    used.add(c);
    spots[id] = c;
  }
  const decor: ParkPlan['decor'] = [];
  for (const d of Array.isArray(r.decor) ? r.decor : []) {
    const { cell, kind } = rec(d);
    // Cada prêmio é um só.
    if (!isCell(cell) || used.has(cell) || !(DECOR.includes(kind as Decor) || (isPrize(kind) && !decor.some((x) => x.kind === kind)))) continue;
    used.add(cell);
    decor.push({ cell, kind: kind as Item });
  }
  return {
    spots,
    decor,
    looks: pick(r.looks, (v): v is Theme => (THEMES as readonly unknown[]).includes(v)),
    built: pick(r.built, (v): v is number => typeof v === 'number' && v >= 0),
    wins: [...new Set((Array.isArray(r.wins) ? r.wins : []).filter((x): x is string => typeof x === 'string'))],
    gifts: [...new Set((Array.isArray(r.gifts) ? r.gifts : []).filter(isPrize))],
  };
}

export const freeCells = (p: ParkPlan): number[] => {
  const used = new Set([...Object.values(p.spots), ...p.decor.map((d) => d.cell)]);
  return Array.from({ length: CELLS }, (_, i) => i).filter((i) => !used.has(i));
};

/** Dá um espaço a cada construção que ainda não tem e solta o de objetivos que saíram. */
export function settle(p: ParkPlan, ids: readonly string[]): ParkPlan {
  const next: ParkPlan = { ...p, spots: Object.fromEntries(Object.entries(p.spots).filter(([id]) => ids.includes(id))) };
  for (const id of ids) {
    if (next.spots[id] !== undefined) continue;
    const free = freeCells(next);
    const c = START.find((x) => free.includes(x)) ?? free[0];
    if (c !== undefined) next.spots[id] = c;
  }
  return next;
}

/** As mudas que sobram: o que foi ganho menos o que está plantado. Guardar devolve, e prêmio não gasta muda. */
export const seedsLeft = (earned: number, p: ParkPlan) => Math.max(0, earned + p.wins.length - p.decor.filter((d) => !isPrize(d.kind)).length);

export function plant(p: ParkPlan, cell: number, kind: Item): ParkPlan {
  if (!freeCells(p).includes(cell) || (isPrize(kind) && p.decor.some((d) => d.kind === kind))) return p;
  return { ...p, decor: [...p.decor, { cell, kind }] };
}

/** Põe de uma vez o que estava guardado, nos lugares que mais aparecem. O que não couber continua guardado. */
export function plantAll(p: ParkPlan, kinds: readonly Item[]): ParkPlan {
  return kinds.reduce((q, k) => {
    const free = freeCells(q);
    const cell = START.find((x) => free.includes(x)) ?? free[0];
    return cell === undefined ? q : plant(q, cell, k);
  }, p);
}

/** Muda de lugar o que está num espaço. Em espaço ocupado, os dois trocam. */
export function moveCell(p: ParkPlan, from: number, to: number): ParkPlan {
  if (from === to || !isCell(to)) return p;
  const swap = (c: number) => (c === from ? to : c === to ? from : c);
  return { ...p, spots: Object.fromEntries(Object.entries(p.spots).map(([id, c]) => [id, swap(c)])), decor: p.decor.map((d) => ({ ...d, cell: swap(d.cell) })) };
}

export const pickUp = (p: ParkPlan, cell: number): ParkPlan => ({ ...p, decor: p.decor.filter((d) => d.cell !== cell) });

/** O que cresceu desde a última visita, da maior novidade para a menor. */
export const grown = (town: readonly Built[], p: ParkPlan): Built[] => town.filter((b) => b.n > (p.built[b.id] ?? 0) || (b.doneAt && p.built[b.id] === undefined));
/** Prêmios já ganhos. Os abertos ficam mesmo que a conta de dias mude. */
export const waiting = (won: readonly Prize[], p: ParkPlan): Prize[] => won.filter((x) => !p.gifts.includes(x));
export const stored = (p: ParkPlan): Prize[] => p.gifts.filter((x) => !p.decor.some((d) => d.kind === x));
