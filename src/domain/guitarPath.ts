import type { DateKey } from './dates';
import type { Song } from './music';
import { plain } from './routeIcons';

/* O treino do violão sai do que a pessoa está tocando: a música da aula, o trecho que travou e as que ficaram pela metade. */

export const isGuitar = (title: string): boolean => /\b(?:violao|guitarra|guitar|slap|fingerstyle|dedilhad[oa]|palhetada)\b/.test(plain(title));

type S = Pick<Song, 'id' | 'name' | 'status' | 'updatedAt' | 'pickedOn' | 'stuck' | 'askedOn' | 'progress' | 'parts'>;
const open = (s: S) => s.status === 'learning' || s.status === 'reviewing' || (!!s.askedOn && s.status !== 'archived');
/** A música de hoje: a que o professor passou, a que travou por último ou a que foi mexida por último. */
export function songToday<T extends S>(songs: readonly T[]): T | null {
  const sign = (s: S) => [s.pickedOn, s.askedOn].reduce<string>((m, d) => (d && d > m ? d : m), '');
  return songs.filter(open).sort((a, b) => sign(b).localeCompare(sign(a)) || (b.stuck?.date ?? '').localeCompare(a.stuck?.date ?? '') || b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}
/** Começou e não terminou. A de hoje fica de fora. */
export const halfDone = <T extends S>(songs: readonly T[], now?: string | null): T[] => songs.filter((s) => open(s) && s.id !== now).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
/** Pelo nome dito: sem acento nem maiúscula, e pode vir só um pedaço. */
export function songNamed<T extends { name: string; updatedAt: string }>(songs: readonly T[], said: string): T | undefined {
  const x = plain(said).replace(/[^a-z0-9]+/g, ' ').trim();
  const n = (s: T) => plain(s.name).replace(/[^a-z0-9]+/g, ' ').trim();
  return songs.find((s) => n(s) === x) ?? (x.length > 3 ? songs.filter((s) => n(s).includes(x) || (n(s).length > 3 && x.includes(n(s))))[0] : undefined);
}

export type Part = 'warm' | 'spot' | 'song';
/** Aquecer, o trecho que travou e a música inteira, nesta ordem. A música fica por último, como prêmio. */
export function partAt(minute: number, total: number): Part {
  const warm = Math.min(5, total * 0.2);
  return minute < warm ? 'warm' : minute < warm + total * 0.4 ? 'spot' : 'song';
}
/** Depois do treino: onde travou, ou nada. */
export const afterPractice = (part: string | null, date: DateKey): Pick<Song, 'stuck'> => ({ stuck: part ? { part, date } : null });
