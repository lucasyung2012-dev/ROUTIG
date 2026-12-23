import type { Assessment } from './academy';
import type { DateKey } from './dates';

export interface GradeDot {
  id: string;
  name: string;
  date: DateKey;
  score: number;
  max: number;
  /** A nota na escala da matéria: 3 de 4 vira 7,5 numa escala de 10. */
  value: number;
}

/** As notas da matéria no ano, na ordem em que aconteceram. Prova sem data não tem lugar na linha. */
export function gradeTrend(list: readonly Pick<Assessment, 'id' | 'name' | 'date' | 'score' | 'maxScore'>[], scale: number): GradeDot[] {
  return list
    .flatMap((a) => (a.score !== null && a.date && a.maxScore > 0 ? [{ id: a.id, name: a.name, date: a.date, score: a.score, max: a.maxScore, value: Math.min(scale, (a.score / a.maxScore) * scale) }] : []))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Para onde vão as notas: a metade mais nova contra a mais velha, a partir de 4 provas. */
export function trendOf(dots: readonly GradeDot[], scale: number): 'up' | 'down' | 'flat' | null {
  if (dots.length < 4) return null;
  const half = Math.floor(dots.length / 2);
  const avg = (l: readonly GradeDot[]) => l.reduce((n, d) => n + d.value, 0) / l.length;
  const d = avg(dots.slice(-half)) - avg(dots.slice(0, half));
  return Math.abs(d) < scale * 0.04 ? 'flat' : d > 0 ? 'up' : 'down';
}
