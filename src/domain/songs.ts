import { addDays, type DateKey } from './dates';
import type { MusicItem, PracticeSession, Song } from './music';

/* Uma música por dentro: as partes dela, os acordes e o quanto já foi tocada. */

/** 0 = ainda não sai, 1 = quase, 2 = sai. */
export type PartLevel = 0 | 1 | 2;
export interface SongPart {
  id: string;
  name: string;
  level: PartLevel;
}

export const partsProgress = (parts: readonly SongPart[]): number | null => (parts.length ? Math.round((parts.reduce((n, p) => n + p.level, 0) / (parts.length * 2)) * 100) : null);

/** Acordes abertos mais comuns, para o violão na afinação normal. */
const SHAPES: Record<string, string> = {
  C: 'x32010', D: 'xx0232', E: '022100', F: '133211', G: '320003', A: 'x02220', B: 'x24442',
  Cm: 'x35543', Dm: 'xx0231', Em: '022000', Fm: '133111', Gm: '355333', Am: 'x02210', Bm: 'x24432',
  C7: 'x32310', D7: 'xx0212', E7: '020100', F7: '131211', G7: '320001', A7: 'x02020', B7: 'x21202',
  Dm7: 'xx0211', Em7: '022030', Am7: 'x02010', Bm7: 'x24232', Cmaj7: 'x32000', Dmaj7: 'xx0222', Fmaj7: 'xx3210', Gmaj7: '320002', Amaj7: 'x02120',
  C7M: 'x32000', D7M: 'xx0222', F7M: 'xx3210', G7M: '320002', A7M: 'x02120',
  Dsus4: 'xx0233', Dsus2: 'xx0230', Asus4: 'x02230', Asus2: 'x02200', Esus4: '022200', Cadd9: 'x32030',
  'F#': '244322', 'F#m': '244222', Bb: 'x13331', 'C#m': 'x46654', 'G#m': '466444', Eb: 'x68886', Ab: '466544', 'D/F#': '200232', 'G/B': 'x20003', 'C/G': '332010', 'Am/G': '302210', 'C/E': '032010',
};

/** As casas do acorde: as que a pessoa cadastrou vêm antes das comuns. */
export function chordShape(name: string, items: ReadonlyArray<Pick<MusicItem, 'category' | 'name' | 'frets'>>, ins: { strings: number; tuning: string }): string | null {
  const own = items.find((i) => i.category === 'chord' && i.frets && i.name.trim().toLowerCase() === name.trim().toLowerCase());
  // "Am" e "AM" não são o mesmo acorde: aqui a letra importa.
  return own?.frets ?? (ins.strings === 6 && /^(?:e\s*a\s*d\s*g\s*b\s*e)?$/i.test(ins.tuning.trim()) ? (SHAPES[name.trim()] ?? null) : null);
}

export interface SongStats {
  times: number;
  minutes: number;
  last: DateKey | null;
  sessions: PracticeSession[];
}
/** O tempo de uma prática com duas músicas é dividido entre elas. */
export function songStats(id: string, sessions: readonly PracticeSession[]): SongStats {
  const mine = sessions.filter((s) => !s.deletedAt && s.songIds.includes(id)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return { times: mine.length, minutes: Math.round(mine.reduce((n, s) => n + s.durationMin / s.songIds.length, 0)), last: mine[0]?.date ?? null, sessions: mine };
}

/** A que mais pede atenção: aprendendo ou revisando, parada há mais tempo. */
export function songForToday(songs: readonly Song[], sessions: readonly PracticeSession[], today: DateKey): { song: Song; last: DateKey | null } | null {
  const list = songs.filter((s) => s.status === 'learning' || s.status === 'reviewing').map((song) => ({ song, last: songStats(song.id, sessions).last }));
  list.sort((a, b) => (a.last ?? '').localeCompare(b.last ?? '') || Number(b.song.status === 'learning') - Number(a.song.status === 'learning'));
  return list.find((x) => x.last !== today) ?? null;
}

/** "Wonderwall - Oasis" ou "Wonderwall, Oasis". */
export function parseSong(text: string): { name: string; artist: string } | null {
  // O traço vale mais que a vírgula: "Hey, Soul Sister - Train".
  const dash = /\s+[-–—]\s+/;
  const [name = '', artist = ''] = text.trim().split(dash.test(text.trim()) ? dash : /\s*,\s+/, 2);
  return name.trim() ? { name: name.trim().slice(0, 160), artist: artist.trim().slice(0, 120) } : null;
}

/** Soma por dia nos últimos 7 dias, do mais antigo para hoje. */
export const perDay = (list: ReadonlyArray<{ date: DateKey; n: number }>, today: DateKey) => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((date) => ({ date, n: Math.round(list.filter((x) => x.date === date).reduce((a, x) => a + x.n, 0)) }));
