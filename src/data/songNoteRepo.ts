import type { DateKey } from '@/domain/dates';
import { newId } from '@/domain/ids';
import type { Song } from '@/domain/music';
import { isTextBlock, type Block, type Note } from '@/domain/notes';
import { getDb } from './db';
import { patchSong } from './musicRepo';
import { createNote, emptyNoteInput, saveNote, softDeleteNote } from './notesRepo';

/* O caderno de cada música: uma nota comum, ligada a ela, com o que travou e o que o professor falou. */

export const SONG_SAID = ['stuck', 'teacher', 'idea'] as const;
export type SongEntryKind = (typeof SONG_SAID)[number];

/** As notas ligadas a esta música, a mais antiga primeiro: é nela que as linhas novas entram. */
export async function songNotes(songId: string): Promise<Note[]> {
  const all = await getDb().notes.filter((n) => !n.deletedAt && n.links.some((l) => l.type === 'song' && l.id === songId)).toArray();
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
/** As últimas linhas escritas, da mais nova para a mais velha. */
export const songLines = (n: Pick<Note, 'blocks'>): string[] => n.blocks.flatMap((b) => (isTextBlock(b) && b.type === 'bullet' && b.text.trim() ? [b.text.trim()] : []));

/** Escreve no caderno da música. "Travou" também vira o começo do próximo treino. Devolve como desfazer. */
export async function addSongEntry(song: Pick<Song, 'id' | 'name' | 'stuck'>, kind: SongEntryKind, text: string, date: DateKey, label: string): Promise<() => Promise<unknown>> {
  const said = text.trim().slice(0, 500);
  if (!said) return async () => undefined;
  const block: Block = { id: newId('blk'), type: 'bullet', text: `${date.slice(8)}/${date.slice(5, 7)} · ${label}: ${said}` };
  const [cur] = await songNotes(song.id);
  const id = cur?.id ?? (await createNote(emptyNoteInput({ title: song.name, mode: 'blocks', blocks: [block], links: [{ type: 'song', id: song.id }] }))).id;
  if (cur) await saveNote(cur.id, { ...cur, mode: 'blocks', blocks: [block, ...cur.blocks.filter((b) => !(isTextBlock(b) && !b.text.trim()))] });
  if (kind === 'stuck') await patchSong(song.id, { stuck: { part: said.slice(0, 60), date } });
  return async () => {
    const now = await getDb().notes.get(id);
    if (!cur) await softDeleteNote(id);
    else if (now) await saveNote(id, { ...now, blocks: now.blocks.filter((b) => b.id !== block.id) });
    if (kind === 'stuck') await patchSong(song.id, { stuck: song.stuck ?? null });
  };
}
/** O último recado do professor, para lembrar na hora de treinar. */
export async function lastTip(songId: string, label: string): Promise<string | null> {
  const lines = (await songNotes(songId)).flatMap(songLines);
  const line = lines.find((x) => x.includes(` · ${label}: `));
  return line ? line.slice(line.indexOf(`${label}: `) + label.length + 2) : null;
}
