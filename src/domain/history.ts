import { addDays, type DateKey } from './dates';
import type { RouteIcon } from './routeIcons';

/** Uma coisa feita, venha de onde vier. É a memória que o Sorteio, o parque e os filmes usam. */
export interface Done {
  date: DateKey;
  title: string;
  icon: RouteIcon;
  minutes: number;
  source: string;
  refId: string;
  /** Hábito marcado por uma parada: é a mesma coisa feita, não conta de novo. */
  echo?: true;
}

/* ---------- Parque: a paisagem do Hoje cresce com o que a pessoa faz ---------- */

export const PLACES = ['library', 'school', 'court', 'stage', 'flags', 'lab', 'cafe'] as const;
export type Place = (typeof PLACES)[number];
const PLACE_OF: Partial<Record<RouteIcon, Place>> = { book: 'library', study: 'school', sport: 'court', music: 'stage', language: 'flags', code: 'lab', game: 'lab', food: 'cafe', party: 'cafe', trip: 'cafe' };
/** O lugar que cresce com este tipo de coisa (tarefa comum não tem lugar, mas o dia dela rende uma muda). */
export const placeOf = (i: RouteIcon): Place | null => PLACE_OF[i] ?? null;
/** Quantas vezes para cada tamanho. */
export const LEVELS = [1, 5, 15, 40] as const;

export interface Park {
  places: Array<{ id: Place; count: number; level: number; next: number | null }>;
  trees: number;
  days: number;
}
export function parkOf(done: Done[]): Park {
  const count = new Map<Place, number>();
  for (const d of done) {
    const p = PLACE_OF[d.icon];
    if (p) count.set(p, (count.get(p) ?? 0) + 1);
  }
  const days = new Set(done.map((d) => d.date)).size;
  return {
    places: PLACES.map((id) => {
      const n = count.get(id) ?? 0;
      const level = LEVELS.filter((l) => n >= l).length;
      return { id, count: n, level, next: LEVELS[level] ?? null };
    }),
    trees: Math.min(12, Math.ceil(days / 2)),
    days,
  };
}

/* ---------- Filme ---------- */

export interface Film {
  total: number;
  days: number;
  minutes: number;
  /** O que mais apareceu, do maior para o menor. */
  top: Array<{ title: string; icon: RouteIcon; count: number }>;
  first: Done | null;
  last: Done | null;
  /** Maior número de dias seguidos. */
  run: number;
  /** Quantas coisas em cada dia, para o quadro de dias acendendo. */
  perDay: Map<DateKey, number>;
}

/** "Em Chamas: capítulo 3" e "capítulo 4" são a mesma coisa num filme. */
const group = (title: string) => title.replace(/\s*[:,]\s*(cap[ií]tulo|chapter)\s+\d+$/i, '').replace(/,\s*(versão curta|short version)$/i, '');

export function buildFilm(done: Done[]): Film {
  const list = [...done].sort((a, b) => a.date.localeCompare(b.date));
  const by = new Map<string, { title: string; icon: RouteIcon; count: number }>();
  const perDay = new Map<DateKey, number>();
  for (const d of list) {
    const title = group(d.title);
    const k = title.toLowerCase();
    const cur = by.get(k) ?? { title, icon: d.icon, count: 0 };
    cur.count++;
    by.set(k, cur);
    perDay.set(d.date, (perDay.get(d.date) ?? 0) + 1);
  }
  let run = 0;
  for (const d of perDay.keys()) {
    if (perDay.has(addDays(d, -1))) continue;
    let n = 1;
    while (perDay.has(addDays(d, n))) n++;
    run = Math.max(run, n);
  }
  return { total: list.length, days: perDay.size, minutes: list.reduce((n, d) => n + d.minutes, 0), top: [...by.values()].sort((a, b) => b.count - a.count), first: list[0] ?? null, last: list.at(-1) ?? null, run, perDay };
}
