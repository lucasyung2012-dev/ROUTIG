import { addDays, type DateKey } from './dates';

/** A roupa que o app veste em cada data. Entra e sai sozinha pelo dia. */
export type Festive = 'xmas' | 'newYear' | 'easter' | 'carnival' | 'birthday';

/** Domingo de Páscoa (conta de Meeus). */
export function easterOf(year: number): DateKey {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}

/** `born`: o dia do aniversário (MM-DD), que ganha de qualquer outra festa. */
export function festiveOf(date: DateKey, born?: string | null): Festive | null {
  const md = date.slice(5);
  if (born && md === born) return 'birthday';
  if (md >= '12-01' && md <= '12-27') return 'xmas';
  if (md >= '12-30' || md === '01-01') return 'newYear';
  const easter = easterOf(Number(date.slice(0, 4)));
  if (date >= addDays(easter, -7) && date <= easter) return 'easter';
  // De sexta até a Quarta-feira de Cinzas.
  if (date >= addDays(easter, -51) && date <= addDays(easter, -46)) return 'carnival';
  return null;
}
