import { addDays, diffDays, type DateKey } from './dates';
import { buildFilm, type Done } from './history';

/* O período contado em frases, do mais importante para o menos. Só o que os registros mostram. */

export type InsightLine =
  | { k: 'more' | 'less'; count: number; diff: number }
  | { k: 'same' | 'only'; count: number }
  | { k: 'top'; title: string; count: number }
  | { k: 'left'; title: string; count: number }
  | { k: 'days'; count: number; of: number }
  | { k: 'every'; count: number };

/** `old`: o período anterior, no mesmo pedaço; null = sem comparar. */
export function insightLines(done: Done[], old: Done[] | null, range: { from: DateKey; to: DateKey }, today: DateKey): InsightLine[] {
  if (!done.length) return [];
  const film = buildFilm(done);
  const out: InsightLine[] = [];
  if (!old?.length) out.push({ k: 'only', count: film.total });
  else if (film.total === old.length) out.push({ k: 'same', count: film.total });
  else out.push({ k: film.total > old.length ? 'more' : 'less', count: film.total, diff: Math.abs(film.total - old.length) });
  const top = film.top[0]!;
  if (top.count > 1) out.push({ k: 'top', title: top.title, count: top.count });
  // Hoje ainda não acabou: só entra na conta depois da primeira coisa feita.
  const last = done.some((d) => d.date === today) ? today : addDays(today, -1);
  const end = range.to < last ? range.to : last;
  const span = diffDays(end, range.from) + 1;
  const names = new Set(film.top.map((x) => x.title.toLowerCase()));
  // "Ficou de fora" só com o período já andado: na terça ainda dá tempo de tudo.
  const left = old && span >= 4 ? buildFilm(old).top.find((x) => x.count >= 3 && !names.has(x.title.toLowerCase())) : undefined;
  if (left) out.push({ k: 'left', title: left.title, count: left.count });
  if (span > 1) out.push(film.days === span ? { k: 'every', count: span } : { k: 'days', count: film.days, of: span });
  return out.slice(0, 3);
}

/** Quadradinhos das últimas semanas: uma coluna por semana, do mais antigo para hoje. */
export function lifeGrid(perDay: ReadonlyMap<DateKey, number>, weekStart: DateKey, today: DateKey, weeks: number): Array<Array<{ date: DateKey; n: number } | null>> {
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(weekStart, (w - weeks + 1) * 7 + d)).map((date) => (date > today ? null : { date, n: perDay.get(date) ?? 0 })));
}
