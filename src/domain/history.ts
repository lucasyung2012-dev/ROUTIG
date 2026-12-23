import { addDays, type DateKey } from './dates';
import type { RouteIcon } from './routeIcons';

/** Uma coisa feita, venha de onde vier. É a memória que o Sorteio, o parque e os filmes usam. */
/** Onde a coisa feita está guardada, para poder apagar. */
export interface DoneFrom {
  table: 'routeLogs' | 'tasks' | 'habitLogs' | 'practiceSessions' | 'sportActivities' | 'languageSessions' | 'studySessions' | 'focusSessions';
  id: string;
}

export interface Done {
  date: DateKey;
  title: string;
  icon: RouteIcon;
  minutes: number;
  source: string;
  refId: string;
  /** Hábito marcado por uma parada: é a mesma coisa feita, não conta de novo. */
  echo?: true;
  /** Minutos do dia em que foi marcado, quando foi no próprio dia. */
  stamp?: number;
  from?: DoneFrom;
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
