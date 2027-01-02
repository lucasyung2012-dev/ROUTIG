import { getDb, later, touch } from './db';
import { afterPurged, leavePurged } from './purged';
import { newId, nowIso } from '@/domain/ids';
import type { ChangeEntry, EntityRef } from '@/domain/entity';
import { MAX_FILE_BYTES, sha256Hex, type StoredFile } from '@/domain/inbox';
import { normalizeTags } from '@/domain/tasks';
import { blockFileIds, cloneBlocks, versionsToPrune, type Block, type Note, type NoteCollection, type Notebook, type NoteTemplate, type NoteVersion, type Stroke } from '@/domain/notes';

const ENTITY = 'note';
/** Intervalo mínimo entre versões automáticas do histórico. */
export const VERSION_INTERVAL_MS = 5 * 60 * 1000;

export class NoteRuleError extends Error {
  constructor(public code: 'not_found' | 'too_large' | 'quota' | 'invalid') {
    super(code);
  }
}

async function log(entry: Omit<ChangeEntry, 'at' | 'seq'>): Promise<void> {
  await getDb().changelog.add({ at: nowIso(), ...entry });
}

/** Quem está escrevendo: só existe com a sincronização ligada (mesmo registro de data/syncRepo.ts). */
function writer(): Pick<Note, 'by'> {
  try {
    const { deviceId } = JSON.parse(localStorage.getItem('routig.sync') ?? '{}') as { deviceId?: unknown };
    return typeof deviceId === 'string' && deviceId ? { by: deviceId } : {};
  } catch {
    return {};
  }
}

export type NoteInput = Pick<Note, 'title' | 'mode' | 'blocks' | 'notebookId' | 'collectionIds' | 'category' | 'tags' | 'favorite' | 'links'>;

export function emptyNoteInput(over: Partial<NoteInput> = {}): NoteInput {
  return { title: '', mode: 'quick', blocks: [{ id: newId('blk'), type: 'paragraph', text: '' }], notebookId: null, collectionIds: [], category: '', tags: [], favorite: false, links: [], ...over };
}

function clean(input: NoteInput): NoteInput {
  return {
    ...input,
    title: input.title.slice(0, 300),
    category: input.category.trim().slice(0, 60),
    tags: normalizeTags(input.tags),
    collectionIds: [...new Set(input.collectionIds)],
    blocks: input.blocks.length ? input.blocks : [{ id: newId('blk'), type: 'paragraph', text: '' }],
  };
}

export async function createNote(input: NoteInput): Promise<Note> {
  const at = nowIso();
  const note: Note = { ...clean(input), ...writer(), id: newId('note'), createdAt: at, updatedAt: at, deletedAt: null, rev: 1 };
  const db = getDb();
  await db.transaction('rw', db.notes, db.changelog, async () => {
    await db.notes.add(note);
    await log({ entityType: ENTITY, entityId: note.id, action: 'create' });
  });
  return note;
}

/**
 * Salva a nota (salvamento automático). Antes de sobrescrever, guarda uma versão
 * do conteúdo anterior se a última versão tiver mais de 5 minutos (Parte 17.4).
 */
export async function saveNote(id: string, input: NoteInput, now = Date.now()): Promise<Note> {
  const db = getDb();
  return db.transaction('rw', db.notes, db.noteVersions, db.changelog, async () => {
    const current = await db.notes.get(id);
    if (!current) throw new NoteRuleError('not_found');
    const data = clean(input);
    const contentChanged = current.title !== data.title || JSON.stringify(current.blocks) !== JSON.stringify(data.blocks);
    if (contentChanged) {
      const versions = await db.noteVersions.where('noteId').equals(id).toArray();
      const last = versions.reduce<string>((acc, v) => (v.at > acc ? v.at : acc), '');
      if (!last || now - new Date(last).getTime() >= VERSION_INTERVAL_MS) {
        await db.noteVersions.add({ id: newId('ver'), noteId: id, at: new Date(now).toISOString(), title: current.title, blocks: current.blocks });
        // Guarda as 50 versões mais novas; as mais antigas saem para não lotar o aparelho.
        const prune = versionsToPrune(await db.noteVersions.where('noteId').equals(id).toArray());
        if (prune.length) await db.noteVersions.bulkDelete(prune);
      }
    }
    const next: Note = { ...current, ...data, ...(contentChanged ? writer() : {}), updatedAt: later(nowIso(), current.updatedAt), rev: current.rev + 1 };
    await db.notes.put(next);
    const fields = (Object.keys(data) as (keyof NoteInput)[]).filter((k) => JSON.stringify(current[k]) !== JSON.stringify(data[k]));
    if (fields.length) await log({ entityType: ENTITY, entityId: id, action: 'update', fields });
    return next;
  });
}

export async function noteVersions(id: string): Promise<NoteVersion[]> {
  return (await getDb().noteVersions.where('noteId').equals(id).toArray()).sort((a, b) => b.at.localeCompare(a.at));
}

/** Volta a uma versão. O conteúdo atual vira uma versão antes, então nada se perde. */
export async function restoreVersion(noteId: string, versionId: string): Promise<Note> {
  const db = getDb();
  return db.transaction('rw', db.notes, db.noteVersions, db.changelog, async () => {
    const note = await db.notes.get(noteId);
    const version = await db.noteVersions.get(versionId);
    if (!note || !version) throw new NoteRuleError('not_found');
    const at = nowIso();
    await db.noteVersions.add({ id: newId('ver'), noteId, at, title: note.title, blocks: note.blocks });
    const next: Note = { ...note, title: version.title, blocks: version.blocks, ...writer(), updatedAt: later(at, note.updatedAt), rev: note.rev + 1 };
    await db.notes.put(next);
    await log({ entityType: ENTITY, entityId: noteId, action: 'restore', note: version.at });
    return next;
  });
}

export async function softDeleteNote(id: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.notes, db.changelog, async () => {
    const n = await db.notes.get(id);
    if (!n) return;
    await db.notes.put({ ...n, deletedAt: nowIso(), updatedAt: later(nowIso(), n.updatedAt), rev: n.rev + 1 });
    await log({ entityType: ENTITY, entityId: id, action: 'delete' });
  });
}

export async function restoreNote(id: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.notes, db.changelog, async () => {
    const n = await db.notes.get(id);
    if (!n) return;
    await db.notes.put({ ...n, deletedAt: null, updatedAt: later(nowIso(), n.updatedAt), rev: n.rev + 1 });
    await log({ entityType: ENTITY, entityId: id, action: 'restore' });
  });
}

/** Exclusão definitiva: apaga a nota, as versões e os arquivos que só ela usava. */
export async function purgeNote(id: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', [db.notes, db.noteVersions, db.files, db.inbox, db.projects, db.interests, db.songs, db.libraryItems, db.journalDays, db.kv, db.changelog], async () => {
    const n = await db.notes.get(id);
    if (!n) return;
    await db.notes.delete(id);
    await db.noteVersions.where('noteId').equals(id).delete();
    // O mesmo arquivo (mesmo conteúdo) pode ser capa de projeto, foto do perfil, partitura de uma música ou fundo de desenho em outra nota.
    const avatar = ((await db.kv.get('settings'))?.value as { profile?: { avatarFileId?: string | null } } | undefined)?.profile?.avatarFileId;
    for (const fid of blockFileIds(n.blocks)) {
      const usedByNote = await db.notes.filter((o) => blockFileIds(o.blocks).includes(fid)).count();
      const usedByInbox = await db.inbox.filter((i) => i.fileId === fid).count();
      const usedAsCover = (await db.projects.filter((p) => p.coverFileId === fid).count()) + (await db.interests.filter((i) => i.coverFileId === fid).count());
      const usedBySong = await db.songs.filter((s) => s.files.some((x) => x.fileId === fid)).count();
      const usedByLibrary = await db.libraryItems.filter((i) => i.fileId === fid || i.coverId === fid).count();
      const usedByJournal = (await db.journalDays.filter((d) => d.photoId === fid).count()) + (await db.kv.where('key').startsWith('miss:').filter((r) => (r.value as { fileId?: string } | null)?.fileId === fid).count());
      if (usedByJournal === 0 && usedByNote === 0 && usedByInbox === 0 && usedAsCover === 0 && usedBySong === 0 && usedByLibrary === 0 && avatar !== fid) await db.files.delete(fid);
    }
    await log({ entityType: ENTITY, entityId: id, action: 'purge' });
  });
}

/** Guarda um arquivo (imagem ou documento) para usar num bloco. Arquivo idêntico é reaproveitado. */
export async function storeNoteFile(blob: Blob, name: string): Promise<StoredFile> {
  if (blob.size > MAX_FILE_BYTES) throw new NoteRuleError('too_large');
  const hash = await sha256Hex(blob);
  const db = getDb();
  try {
    return await db.transaction('rw', db.files, async () => {
      const existing = await db.files.where('hash').equals(hash).first();
      if (existing) return existing;
      const file: StoredFile = { id: newId('file'), blob, name: name.slice(0, 200), mime: blob.type || 'application/octet-stream', size: blob.size, hash, createdAt: nowIso(), origin: 'notes' };
      await db.files.add(file);
      return file;
    });
  } catch (e) {
    if (e instanceof Error && /quota/i.test(`${e.name} ${e.message}`)) throw new NoteRuleError('quota');
    throw e;
  }
}

/* ---------- Cadernos, coleções e modelos ---------- */

export async function createNotebook(name: string, color: string): Promise<Notebook> {
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new NoteRuleError('invalid');
  const db = getDb();
  const nb: Notebook = { id: newId('nb'), name: clean, color, order: await db.notebooks.count(), createdAt: nowIso() };
  await db.notebooks.add(nb);
  await log({ entityType: 'notebook', entityId: nb.id, action: 'create' });
  return nb;
}

async function changeNotebook(id: string, change: { name?: string; color?: string }): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.notebooks, db.changelog, async () => {
    await db.notebooks.where('id').equals(id).modify((nb) => {
      Object.assign(nb, change);
      touch(nb);
    });
    await log({ entityType: 'notebook', entityId: id, action: 'update', fields: Object.keys(change) });
  });
}

export async function renameNotebook(id: string, name: string): Promise<void> {
  const clean = name.trim().slice(0, 60);
  if (!clean) return;
  await changeNotebook(id, { name: clean });
}

/** Muda nome e/ou cor do caderno. */
export async function updateNotebook(id: string, patch: { name?: string; color?: string }): Promise<void> {
  const change: { name?: string; color?: string } = {};
  if (patch.name !== undefined && patch.name.trim()) change.name = patch.name.trim().slice(0, 60);
  if (patch.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(patch.color)) change.color = patch.color;
  if (!Object.keys(change).length) return;
  await changeNotebook(id, change);
}

/** Exclui o caderno; as notas continuam existindo, sem caderno. */
export async function deleteNotebook(id: string): Promise<number> {
  const db = getDb();
  return db.transaction('rw', db.notebooks, db.notes, db.kv, db.changelog, async () => {
    const at = nowIso();
    await leavePurged([['notebooks', id]]);
    const moved = await db.notes
      .where('notebookId')
      .equals(id)
      .modify((n) => {
        n.notebookId = null;
        touch(n, at);
      });
    await db.notebooks.delete(id);
    await log({ entityType: 'notebook', entityId: id, action: 'purge', note: String(moved) });
    return moved;
  });
}

export async function createCollection(name: string): Promise<NoteCollection> {
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new NoteRuleError('invalid');
  const c: NoteCollection = { id: newId('col'), name: clean, createdAt: nowIso() };
  await getDb().noteCollections.add(c);
  await log({ entityType: 'noteCollection', entityId: c.id, action: 'create' });
  return c;
}

/** Exclui a coleção; as notas só deixam de fazer parte dela. */
export async function deleteCollection(id: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.noteCollections, db.notes, db.kv, db.changelog, async () => {
    await leavePurged([['noteCollections', id]]);
    await db.notes.where('collectionIds').equals(id).modify((n) => {
      n.collectionIds = n.collectionIds.filter((c) => c !== id);
      touch(n);
    });
    await db.noteCollections.delete(id);
    await log({ entityType: 'noteCollection', entityId: id, action: 'purge' });
  });
}

/** Salva a nota como modelo próprio. */
export async function saveAsTemplate(name: string, title: string, blocks: Block[]): Promise<NoteTemplate> {
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new NoteRuleError('invalid');
  const tpl: NoteTemplate = { id: newId('tpl'), name: clean, builtin: false, title, blocks: cloneBlocks(blocks) };
  await getDb().noteTemplates.add(tpl);
  return tpl;
}

export async function deleteTemplate(id: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.noteTemplates, db.kv, async () => {
    await leavePurged([['noteTemplates', id]]);
    await db.noteTemplates.delete(id);
  });
}

/** Liga a nota a um registro de outro módulo (sem copiar nada). */
export async function linkNote(id: string, ref: EntityRef): Promise<void> {
  const db = getDb();
  const n = await db.notes.get(id);
  if (!n || n.links.some((l) => l.type === ref.type && l.id === ref.id)) return;
  await saveNote(id, { ...n, links: [...n.links, ref] });
}

export async function unlinkNote(id: string, ref: EntityRef): Promise<void> {
  const n = await getDb().notes.get(id);
  if (n) await saveNote(id, { ...n, links: n.links.filter((l) => !(l.type === ref.type && l.id === ref.id)) });
}

/* ---------- Folha do dia (iPad) ---------- */

/** Uma folha por dia: é uma nota comum, então aparece no Notes e sincroniza como as outras. */
const daySheetId = (date: string) => `note-day-${date}`;

export async function loadDaySheet(date: string): Promise<Stroke[]> {
  const n = await getDb().notes.get(daySheetId(date));
  const b = n && !n.deletedAt ? n.blocks.find((x) => x.type === 'drawing') : undefined;
  return b?.type === 'drawing' ? b.strokes : [];
}

/** Guarda os traços. A nota só nasce com o primeiro traço; o que a pessoa escreveu nela pelo Notes continua. */
export async function saveDaySheet(date: string, title: string, strokes: Stroke[]): Promise<void> {
  const db = getDb();
  const id = daySheetId(date);
  const cur = await db.notes.get(id);
  if (cur && !cur.deletedAt) {
    const has = cur.blocks.some((b) => b.type === 'drawing');
    const blocks: Block[] = has ? cur.blocks.map((b, i) => (b.type === 'drawing' && i === cur.blocks.findIndex((x) => x.type === 'drawing') ? { ...b, strokes } : b)) : [...cur.blocks, { id: newId('blk'), type: 'drawing', strokes, height: 1300 }];
    const { title: name, mode, notebookId, collectionIds, category, tags, favorite, links } = cur;
    await saveNote(id, { title: name, mode, blocks, notebookId, collectionIds, category, tags, favorite, links });
    return;
  }
  if (!strokes.length) return;
  const at = cur ? later(nowIso(), cur.updatedAt) : await afterPurged('notes', id);
  const blocks: Block[] = [{ id: newId('blk'), type: 'drawing', strokes, height: 1300, background: 'dots' }];
  const note: Note = { ...emptyNoteInput({ title, mode: 'blocks', blocks }), ...writer(), id, createdAt: at, updatedAt: at, deletedAt: null, rev: (cur?.rev ?? 0) + 1 };
  await db.transaction('rw', db.notes, db.changelog, async () => {
    await db.notes.put(note);
    await log({ entityType: ENTITY, entityId: id, action: 'create' });
  });
}
