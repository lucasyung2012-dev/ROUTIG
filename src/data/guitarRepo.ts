import type { DateKey } from '@/domain/dates';
import type { SongSaid } from '@/domain/areaTalk';
import { afterPractice, songNamed, songToday } from '@/domain/guitarPath';
import { emptySongInput, GUITAR_PRESET, type Instrument, type Song } from '@/domain/music';
import type { TheorySkill } from '@/domain/theory';
import { nowIso } from '@/domain/ids';
import { getDb } from './db';
import { createInstrument, createSong, patchSong, softDeleteSong } from './musicRepo';

type Undo = () => Promise<unknown>;
/** O violão. Quem ainda não cadastrou nada ganha um sozinho, na primeira música dita. */
export async function ensureGuitar(): Promise<Instrument> {
  const all = (await getDb().instruments.filter((i) => !i.deletedAt).toArray()).sort((a, b) => a.order - b.order);
  return all.find((i) => i.kind === 'guitar') ?? all[0] ?? createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' });
}
export const openSongs = async (): Promise<Song[]> => getDb().songs.filter((s) => !s.deletedAt).toArray();
export const loadSongNow = async (): Promise<Song | null> => songToday(await openSongs());

/** O que foi dito de uma música. Se ela não existe, entra no repertório com o nome dito. */
export async function saySong(a: { name: string; is: SongSaid; part: string; date: DateKey }): Promise<{ song: Song; made: boolean; undo: Undo } | null> {
  const songs = await openSongs();
  const found = a.name ? songNamed(songs, a.name) : songToday(songs);
  if (!found && !a.name) return null;
  const song = found ?? (await createSong({ ...emptySongInput((await ensureGuitar()).id), name: a.name, status: a.is === 'learned' ? 'mastered' : 'learning' }));
  const before = { status: song.status, stuck: song.stuck ?? null, askedOn: song.askedOn ?? null, progress: song.progress };
  const up = song.status === 'want' || song.status === 'archived' ? { status: 'learning' as const } : {};
  await patchSong(song.id, a.is === 'stuck' ? { ...up, stuck: { part: a.part, date: a.date } } : a.is === 'learned' ? { status: 'mastered', stuck: null, askedOn: null, progress: 100 } : a.is === 'started' ? up : { ...(song.status === 'mastered' || song.status === 'want' || song.status === 'archived' ? { status: song.status === 'mastered' ? 'reviewing' : 'learning' } : {}), askedOn: a.date });
  return { song: (await getDb().songs.get(song.id))!, made: !found, undo: () => (found ? patchSong(song.id, before) : softDeleteSong(song.id)) };
}
/** No fim do treino: onde travou (ou nada) e a velocidade que saiu limpa. */
export const endPractice = (id: string, part: string | null, date: DateKey) => patchSong(id, afterPractice(part, date));

/* ---------- Teoria e ouvido: sobe a dificuldade sozinho, conforme acerta ---------- */
const KEY = 'theory';
export type TheoryLog = Partial<Record<TheorySkill, { level: number; best: number; last: DateKey; rounds: number }>>;
export async function loadTheory(): Promise<TheoryLog> {
  const v = (await getDb().kv.get(KEY))?.value;
  return v && typeof v === 'object' ? (v as TheoryLog) : {};
}
export async function saveTheory(skill: TheorySkill, right: number, date: DateKey): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    const all = await loadTheory();
    const was = all[skill] ?? { level: 1, best: 0, last: date, rounds: 0 };
    const level = right === 5 ? Math.min(5, was.level + 1) : right <= 1 ? Math.max(1, was.level - 1) : was.level;
    await db.kv.put({ key: KEY, value: { ...all, [skill]: { level, best: Math.max(was.best, right), last: date, rounds: was.rounds + 1 } }, updatedAt: nowIso() });
  });
}
