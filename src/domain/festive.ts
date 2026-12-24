import type { DateKey } from './dates';

/** A roupa que o app veste em cada data. Entra e sai sozinha pelo dia. */
export type Festive = 'xmas' | 'newYear';

export function festiveOf(date: DateKey): Festive | null {
  const md = date.slice(5);
  if (md >= '12-01' && md <= '12-27') return 'xmas';
  if (md >= '12-30' || md === '01-01') return 'newYear';
  return null;
}
