import { PLACES, type Park, type Place } from './history';

/** O terreno do parque: um tabuleiro invisível, para nada ficar em cima de nada. */
export const COLS = 10;
export const ROWS = 4;
export const CELLS = COLS * ROWS;
export const DECOR = ['tree', 'pine', 'flowers', 'bench', 'lamp', 'pond', 'fountain', 'picnic'] as const;
export type Decor = (typeof DECOR)[number];

export interface ParkPlan {
  places: Record<Place, number>;
  decor: Array<{ cell: number; kind: Decor }>;
  /** Tamanho de cada lugar na última visita: o que passou disso acabou de crescer. */
  seen: Partial<Record<Place, number>>;
  /** Missões da semana já premiadas ("semana|missão"): cada uma vale uma muda. */
  wins: string[];
}

const START: Record<Place, number> = { library: 1, court: 3, stage: 12, school: 14, flags: 21, lab: 23, cafe: 32 };
const isCell = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < CELLS;
const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Lê o que está guardado (ou veio de outro aparelho) e conserta o que não couber: cada espaço tem um dono só. */
export function readPlan(raw: unknown): ParkPlan {
  const r = rec(raw);
  const used = new Set<number>();
  const saved = rec(r.places);
  const places = {} as Record<Place, number>;
  for (const id of PLACES) {
    let c = isCell(saved[id]) ? (saved[id] as number) : START[id];
    while (used.has(c)) c = (c + 1) % CELLS;
    used.add(c);
    places[id] = c;
  }
  const decor: ParkPlan['decor'] = [];
  for (const d of Array.isArray(r.decor) ? r.decor : []) {
    const { cell, kind } = rec(d);
    if (!isCell(cell) || used.has(cell) || !DECOR.includes(kind as Decor)) continue;
    used.add(cell);
    decor.push({ cell, kind: kind as Decor });
  }
  const seenRaw = rec(r.seen);
  const seen: ParkPlan['seen'] = {};
  for (const id of PLACES) if (typeof seenRaw[id] === 'number') seen[id] = seenRaw[id] as number;
  const wins = [...new Set((Array.isArray(r.wins) ? r.wins : []).filter((x): x is string => typeof x === 'string'))];
  return { places, decor, seen, wins };
}

export const freeCells = (p: ParkPlan): number[] => {
  const used = new Set([...Object.values(p.places), ...p.decor.map((d) => d.cell)]);
  return Array.from({ length: CELLS }, (_, i) => i).filter((i) => !used.has(i));
};

/** Uma muda por dia em que algo foi feito e uma por missão completa. O que já foi plantado sai da conta, e guardar devolve. */
export const seedsLeft = (park: Pick<Park, 'days'>, p: ParkPlan) => Math.max(0, park.days + p.wins.length - p.decor.length);

export function plant(p: ParkPlan, cell: number, kind: Decor): ParkPlan {
  return freeCells(p).includes(cell) ? { ...p, decor: [...p.decor, { cell, kind }] } : p;
}

/** Muda de lugar o que está num espaço. Em espaço ocupado, os dois trocam. */
export function moveCell(p: ParkPlan, from: number, to: number): ParkPlan {
  if (from === to || !isCell(to)) return p;
  const swap = (c: number) => (c === from ? to : c === to ? from : c);
  return { ...p, places: Object.fromEntries(PLACES.map((id) => [id, swap(p.places[id])])) as Record<Place, number>, decor: p.decor.map((d) => ({ ...d, cell: swap(d.cell) })) };
}

export const pickUp = (p: ParkPlan, cell: number): ParkPlan => ({ ...p, decor: p.decor.filter((d) => d.cell !== cell) });

/** O que cresceu desde a última visita. */
export const grown = (park: Park, p: ParkPlan): Place[] => park.places.filter((x) => x.level > (p.seen[x.id] ?? 0)).map((x) => x.id);

/** O lugar aberto ou por abrir que está mais perto de crescer. */
export function nearest(park: Park): Park['places'][number] | null {
  return [...park.places].filter((x) => x.next !== null).sort((a, b) => a.next! - a.count - (b.next! - b.count) || b.count - a.count)[0] ?? null;
}
