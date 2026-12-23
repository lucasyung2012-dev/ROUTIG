import { usualMinutes } from './shelf';
import { fromMinutes, toMinutes } from './events';
import type { DateKey } from './dates';
import { plain } from './routeIcons';

export interface Busy {
  title: string;
  date: DateKey;
  time: string;
  minutes: number;
}
const hits = (a: number, len: number, b: Busy) => a < toMinutes(b.time) + b.minutes && toMinutes(b.time) < a + len;
const same = (a: string, b: string) => plain(a).trim() === plain(b).trim();

/** O que já está marcado em cima deste horário, e a próxima hora livre do mesmo tamanho. */
export function clashOf(x: Busy, busy: readonly Busy[]): { with: Busy; free: string | null } | null {
  const day = busy.filter((b) => b.date === x.date && b.minutes > 0 && b.minutes < 12 * 60).sort((a, b) => a.time.localeCompare(b.time));
  const at = toMinutes(x.time);
  const first = day.find((b) => hits(at, x.minutes, b));
  if (!first) return null;
  let to = at;
  for (let b: Busy | undefined = first; b; b = day.find((y) => hits(to, x.minutes, y))) to = toMinutes(b.time) + b.minutes;
  return { with: first, free: to + x.minutes <= 23 * 60 ? fromMinutes(to) : null };
}

/** A tarefa só bate quando invade mesmo o compromisso: 5 minutos não contam, nem uma duração que ninguém disse. */
export const taskMinutes = (title: string, minutes: number, said = false): number => Math.max(1, (said ? minutes : usualMinutes(title, Math.min(25, minutes))) - 5);

/** O mesmo compromisso já marcado naquele dia. */
export const twinOf = (x: Pick<Busy, 'title' | 'date'>, busy: readonly Busy[]): Busy | undefined => busy.find((b) => b.date === x.date && same(b.title, x.title));

/** Horas prováveis para perguntar, conforme o assunto. */
export function likelyTimes(guess: string): string[] {
  const g = toMinutes(guess);
  const list = g < 12 * 60 ? [8, 9, 10, 11, 14, 15, 16, 17] : g < 14 * 60 ? [11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15] : g >= 18 * 60 ? [18, 18.5, 19, 19.5, 20, 20.5, 21, 22] : [9, 10, 14, 15, 16, 17, 18, 19];
  return list.map((h) => fromMinutes(h * 60));
}
