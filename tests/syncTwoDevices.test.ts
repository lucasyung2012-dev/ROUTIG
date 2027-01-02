import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import Dexie from 'dexie';
import { createElement, type ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { SettingsProvider } from '@/app/SettingsProvider';
import { DB_SCHEMA_VERSION, getDb, localMark, RoutigDB, setDbForTests } from '@/data/db';
import { BackupDB, buildBackupText, readBackup, restoreBackup, restoreEverywhere, setBackupDbForTests } from '@/data/backupRepo';
import { changeMyYear, loadMyYear } from '@/data/myYearRepo';
import { loadPlan, putPlan } from '@/data/planStore';
import { createList, createTask, deleteList, softDeleteTask, updateList, updateTask } from '@/data/tasksRepo';
import { createCollection, createNotebook, createNote, deleteCollection, deleteNotebook, deleteTemplate, emptyNoteInput, loadDaySheet, noteVersions, renameNotebook, saveDaySheet, softDeleteNote, saveAsTemplate, saveNote, updateNotebook } from '@/data/notesRepo';
import { createTeacher, deleteTeacher } from '@/data/academyRepo';
import { createHabit, setHabitLog } from '@/data/habitsRepo';
import { emptyHabitInput } from '@/domain/habits';
import { addLine, loadJournalDay, removeLine, saveJournalDay } from '@/data/journalRepo';
import { eraseThing } from '@/data/eraseRepo';
import { addTopic, loadTopics } from '@/data/topicRepo';
import { setAppPin } from '@/data/securityRepo';
import { purgeForever } from '@/data/trashRepo';
import { useNotesData } from '@/features/notes/useNotesData';
import { useTasksData } from '@/features/tasks/useTasksData';
import { EMPTY_FILTER, emptyTaskInput, matchesFilter } from '@/domain/tasks';
import { eraseEverywhere, loadSyncProblem, loadSyncState, saveSyncState, syncNow, type SyncState } from '@/data/syncRepo';
import { resetFileName } from '@/domain/sync';
import { encryptText, exportKey, importKey, newDataKey } from '@/services/syncCrypto';

if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
const CLIENT = 'x.apps.googleusercontent.com';
const store = new Map<string, { text: string; rev: number }>();
let uploads = 0;
let onUpload: ((name: string) => Promise<void>) | null = null;

/** Uma pasta do Google Drive de mentira, a mesma para os dois aparelhos. */
function drive() {
  store.clear();
  uploads = 0;
  onUpload = null;
  const idOf = (n: string) => `id${n.replace(/\W/g, '_')}`;
  const byId = (id: string) => [...store.keys()].find((k) => idOf(k) === id)!;
  vi.stubGlobal('fetch', async (url: string, init: { method?: string; body?: unknown }) => {
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 });
    if (url.includes('/userinfo')) return json({ email: 'a@b.c', name: 'A' });
    if (url.includes('/upload/drive/')) {
      const parts = String(init.body).split('\r\n\r\n');
      const meta = JSON.parse(parts[1]!.split('\r\n--')[0]!) as { name?: string };
      const text = parts.slice(2).join('\r\n\r\n').replace(/\r\n--routig\w+--$/, '');
      const name = init.method === 'PATCH' ? byId(url.split('/files/')[1]!.split('?')[0]!) : meta.name!;
      uploads++;
      await onUpload?.(name);
      store.set(name, { text, rev: (store.get(name)?.rev ?? 0) + 1 });
      return json({ id: idOf(name) });
    }
    if (init.method === 'DELETE') {
      store.delete(byId(url.split('/files/')[1]!));
      return new Response(null, { status: 204 });
    }
    if (url.includes('alt=media')) return new Response(store.get(byId(url.split('/files/')[1]!.split('?')[0]!))!.text);
    return json({ files: [...store].map(([n, f]) => ({ id: idOf(n), name: n, modifiedTime: `r${f.rev}` })) });
  });
}
class Device {
  db = new RoutigDB(`test-dois-${Math.random().toString(36).slice(2)}`);
  constructor(public s: SyncState) {}
  use() {
    setDbForTests(this.db);
    saveSyncState(this.s);
    return this;
  }
  async sync() {
    this.use();
    const r = await syncNow(this.s);
    this.s = r.state;
    return r;
  }
}
let A: Device;
let B: Device;
const tick = () => new Promise((r) => setTimeout(r, 5));
const both = async (times = 1) => {
  for (let i = 0; i < times; i++) {
    await A.sync();
    await B.sync();
  }
};
beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem('routig.google.token', JSON.stringify({ value: 'acc', until: Date.now() + 3_600_000, clientId: CLIENT }));
  drive();
  const key = await exportKey(await newDataKey());
  const s = { ...loadSyncState(), clientId: CLIENT, email: 'a@b.c', key };
  A = new Device({ ...s, deviceId: 'iphone' });
  B = new Device({ ...s, deviceId: 'ipad' });
  setBackupDbForTests(new BackupDB(`test-dois-b-${Math.random().toString(36).slice(2)}`));
});
afterEach(() => vi.unstubAllGlobals());

const task = (title: string) => createTask({ ...emptyTaskInput(), title });
const titles = async (d: Device) => (await d.db.tasks.toArray()).map((t) => t.title).sort();
const line = (id: string, text: string) => ({ id, text, icon: 'star' as const, at: null, approx: false, minutes: 0 });
const DAY = '2026-12-10';

describe('dois aparelhos: o que há para enviar', () => {
  it('o que é escrito enquanto um arquivo sobe vai junto ou no envio seguinte', async () => {
    A.use();
    await task('primeira');
    await both();
    A.use();
    await getDb().files.put({ id: 'file_foto', name: 'f', mime: 'text/plain', size: 1, hash: 'h', createdAt: 'x', origin: 'notes', blob: new Blob(['a']) });
    await task('segunda');
    onUpload = async (n) => {
      if (!n.startsWith('routig-file-')) return;
      onUpload = null;
      await task('durante o envio');
    };
    await A.sync();
    await both();
    expect(await titles(B)).toEqual(['durante o envio', 'primeira', 'segunda']);
  });

  it('o que é escrito enquanto a cópia dos dados sobe continua por enviar', async () => {
    A.use();
    await task('primeira');
    onUpload = async (n) => {
      if (!n.startsWith('routig-device-')) return;
      onUpload = null;
      await task('no meio');
    };
    await A.sync();
    await B.sync();
    expect(await titles(B)).toEqual(['primeira']);
    await both();
    expect(await titles(B)).toEqual(['no meio', 'primeira']);
  });

  it('hábito marcado e assunto de estudo vão sozinhos, sem esperar outra mudança', async () => {
    A.use();
    const h = await createHabit(emptyHabitInput(DAY, { name: 'Ler' }));
    await both();
    A.use();
    await setHabitLog(h.id, DAY, 1, '');
    await addTopic({ subject: 'Física', title: 'Ondas', date: DAY });
    await both();
    expect(await B.db.habitLogs.count()).toBe(1);
    B.use();
    expect((await loadTopics()).map((t) => t.title)).toEqual(['Ondas']);
  });

  it('o que chega da nuvem não marca envio: sem mudança, ninguém envia de novo', async () => {
    A.use();
    await task('um');
    await saveJournalDay(DAY, { phrase: 'do iPhone' });
    B.use();
    await task('dois');
    await saveJournalDay(DAY, { screen: 2 });
    await both(2);
    B.use();
    const mark = localMark();
    const quiet = uploads;
    await both(5);
    expect(uploads).toBe(quiet);
    B.use();
    expect(localMark()).toBe(mark);
  });

  it('as chaves só deste aparelho não marcam envio; apagar e mudar em bloco marcam', async () => {
    A.use();
    await task('um');
    let before = localMark();
    const marked = () => {
      const now = localMark();
      const yes = now !== before;
      before = now;
      return yes;
    };
    await setAppPin('1234');
    await getDb().kv.put({ key: 'focus.active', value: 1, updatedAt: '' });
    await getDb().kv.delete('focus.active');
    await getDb().changelog.add({ at: '', entityType: 'x', entityId: 'y', action: 'update' });
    expect(marked()).toBe(false);
    await getDb().kv.put({ key: 'year.2026', value: 1, updatedAt: '' });
    expect(marked()).toBe(true);
    await getDb().tasks.toCollection().modify({ title: 'outro' });
    expect(marked()).toBe(true);
    await getDb().tasks.clear();
    expect(marked()).toBe(true);
  });

  it('quem vem da versão anterior envia uma vez e volta a ficar quieto', async () => {
    A.use();
    await task('um');
    await A.sync();
    localStorage.removeItem(`routig.mark.${A.db.name}`);
    A.s = { ...A.s, sentSeq: 523, seenAt: undefined, sentAt: undefined };
    const n = uploads;
    await A.sync();
    await A.sync();
    expect(uploads).toBe(n + 1);
  });
});

describe('dois aparelhos: apagar e renomear chegam no outro', () => {
  it('lista, caderno, coleção, modelo e professor apagados não voltam', async () => {
    A.use();
    const ids = [(await createList('Casa', '#112233')).id, (await createNotebook('Física', '#112233')).id, (await createCollection('Provas')).id, (await saveAsTemplate('Modelo', 't', emptyNoteInput().blocks)).id, (await createTeacher('Ana')).id];
    await both();
    A.use();
    await deleteList(ids[0]!);
    await deleteNotebook(ids[1]!);
    await deleteCollection(ids[2]!);
    await deleteTemplate(ids[3]!);
    await deleteTeacher(ids[4]!);
    await both();
    B.use();
    await task('qualquer coisa');
    await both(2);
    for (const d of [A, B]) expect(await Promise.all([d.db.taskLists.count(), d.db.notebooks.count(), d.db.noteCollections.count(), d.db.noteTemplates.count(), d.db.teachers.count()])).toEqual([0, 0, 0, 0, 0]);
  });

  it('o nome e a cor novos da lista e do caderno chegam no outro', async () => {
    A.use();
    const l = await createList('Escola', '#112233');
    const nb = await createNotebook('Velho', '#112233');
    await both();
    A.use();
    await updateList(l.id, { name: 'Colégio' });
    await renameNotebook(nb.id, 'Novo');
    await updateNotebook(nb.id, { color: '#445566' });
    await both();
    for (const d of [A, B]) {
      expect((await d.db.taskLists.get(l.id))!.name).toBe('Colégio');
      expect(await d.db.notebooks.get(nb.id)).toMatchObject({ name: 'Novo', color: '#445566' });
    }
  });
});

describe('dois aparelhos: a mesma folha do caderno', () => {
  it('as linhas, a frase e a foto dos dois ficam, mesmo com mais edições de um lado', async () => {
    A.use();
    await saveJournalDay(DAY, { phrase: 'base' });
    await both();
    A.use();
    for (const x of ['a', 'b', 'c']) await addLine(DAY, line(x, x));
    B.use();
    await tick();
    await addLine(DAY, line('ipad', 'texto escrito depois no iPad'));
    await saveJournalDay(DAY, { photoId: 'file_ipad' });
    await both(2);
    const [x, y] = [(await A.db.journalDays.get(`jday-${DAY}`))!, (await B.db.journalDays.get(`jday-${DAY}`))!];
    expect(x).toEqual(y);
    expect(x.lines!.map((l) => l.id).sort()).toEqual(['a', 'b', 'c', 'ipad']);
    expect([x.phrase, x.photoId]).toEqual(['base', 'file_ipad']);
  });

  it('o que foi apagado ou esvaziado de propósito não volta; desfazer volta nos dois', async () => {
    A.use();
    await saveJournalDay(DAY, { phrase: 'sai', photoId: 'file_x' });
    await addLine(DAY, line('a', 'fica'));
    await addLine(DAY, line('b', 'sai'));
    await both();
    A.use();
    await removeLine(DAY, 'b');
    await saveJournalDay(DAY, { phrase: '', photoId: null });
    B.use();
    await addLine(DAY, line('c', 'do iPad'));
    await both(2);
    for (const d of [A, B]) {
      d.use();
      const j = (await loadJournalDay(DAY))!;
      expect([j.lines!.map((l) => l.id).sort(), j.phrase, j.photoId]).toEqual([['a', 'c'], '', null]);
    }
    A.use();
    const undo = await eraseThing(DAY, { line: (await loadJournalDay(DAY))!.lines!.find((l) => l.id === 'a')! });
    await both();
    expect((await B.db.journalDays.get(`jday-${DAY}`))!.lines!.map((l) => l.id)).toEqual(['c']);
    A.use();
    await undo();
    await both(2);
    for (const d of [A, B]) expect((await d.db.journalDays.get(`jday-${DAY}`))!.lines!.map((l) => l.id).sort()).toEqual(['a', 'c']);
  });
});

describe('dois aparelhos: desfazer, lixeira e listas apagadas', () => {
  it('desfazer um apagar traz só o que saiu: a linha que chegou do outro aparelho continua', async () => {
    A.use();
    for (const id of ['a', 'b', 'c']) await addLine(DAY, line(id, id));
    await both(2);
    B.use();
    await addLine(DAY, line('ipad', 'do iPad'));
    await B.sync();
    A.use();
    const undo = await eraseThing(DAY, { line: (await loadJournalDay(DAY))!.lines![1]! });
    await A.sync();
    A.use();
    await undo();
    await both(2);
    for (const d of [A, B]) expect((d.use(), (await loadJournalDay(DAY))!.lines!.map((l) => l.id))).toEqual(['a', 'b', 'c', 'ipad']);
  });

  const ink = (color: string) => [{ points: [[1, 1, 1]], color, size: 1 }] as never;
  it.each([0, 7_200_000])('folha da caneta apagada de vez e refeita não some, com o outro aparelho %i ms adiantado', async (skew) => {
    const T0 = Date.parse('2026-12-10T12:00:00Z');
    let now = T0;
    vi.useFakeTimers({ toFake: ['Date'], now });
    localStorage.setItem('routig.google.token', JSON.stringify({ value: 'acc', until: 4e12, clientId: CLIENT }));
    const on = (d: Device) => (vi.setSystemTime((now += 1000) + (d === B ? skew : 0)), d.use());
    const sync = async (d: Device) => (on(d), d.sync());
    try {
      const id = `note-day-${DAY}`;
      for (const c of ['red', 'black', 'red']) await (on(B), saveDaySheet(DAY, 'f', ink(c)));
      await sync(B);
      await sync(A);
      on(A);
      await softDeleteNote(id);
      await purgeForever([{ table: 'notes', id }]);
      await saveDaySheet(DAY, 'f', ink('blue'));
      await saveDaySheet(DAY, 'f', ink('green'));
      // O outro, só atrasado, manda a cópia dele com a folha velha.
      on(B);
      await task('outra coisa');
      for (const d of [B, A, B, A, B]) await sync(d);
      for (const d of [A, B]) expect((on(d), (await loadDaySheet(DAY)).map((s) => s.color))).toEqual(['green']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('restaurar em todos antes de receber o que o outro escreveu sem internet: nada dele some', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-10T12:00:00Z') });
    localStorage.setItem('routig.google.token', JSON.stringify({ value: 'acc', until: 4e12, clientId: CLIENT }));
    let now = Date.now();
    const on = (d: Device) => (vi.setSystemTime((now += 1000)), d.use());
    const sync = async (d: Device) => (on(d), d.sync());
    const decide = (title: string) => changeMyYear(2027, (y) => ({ ...y, decisions: [...y.decisions, { title, steps: [] }] }));
    try {
      on(A);
      await decide('base');
      await putPlan('2026-12-11', { at: { a: 60 }, treat: null });
      await sync(A);
      await sync(B);
      on(A);
      const copy = await readBackup((await buildBackupText()).text);
      if (!copy.ok) throw new Error(copy.problem);
      on(A);
      await decide('do iPhone');
      await putPlan('2026-12-11', { at: { a: 90 }, treat: null });
      await sync(A);
      await sync(B);
      on(B);
      await decide('do iPad');
      await putPlan('2026-12-20', { at: { b: 60 }, treat: null });
      on(A);
      await restoreEverywhere(copy.backup);
      for (const d of [A, B, A, B]) await sync(d);
      for (const d of [A, B]) {
        on(d);
        expect((await loadMyYear(2027)).decisions.map((x) => x.title)).toEqual(['base', 'do iPhone', 'do iPad']);
        expect([(await loadPlan('2026-12-11'))!.at, (await loadPlan('2026-12-20'))!.at]).toEqual([{ a: 60 }, { b: 60 }]);
      }
      const sent = JSON.stringify([...store]);
      for (const d of [A, B, A, B]) await sync(d);
      expect(JSON.stringify([...store])).toBe(sent);
    } finally {
      vi.useRealTimers();
    }
  });

  it('restaurar só neste aparelho: o que é mais novo no outro volta ao sincronizar, e o que ele apagou não', async () => {
    B.use();
    const [edited, trashed, purged] = [await task('antes'), await task('lixeira'), await task('de vez')];
    await both(2);
    B.use();
    const copy = await readBackup((await buildBackupText()).text);
    if (!copy.ok) throw new Error(copy.problem);
    await tick();
    A.use();
    await updateTask(edited.id, { title: 'novo' });
    await task('criada depois');
    await softDeleteTask(trashed.id);
    await softDeleteTask(purged.id);
    await purgeForever([{ table: 'tasks', id: purged.id }]);
    await addLine(DAY, line('l1', 'linha nova'));
    await both(2);
    B.use();
    await task('só aqui, nunca enviada');
    await restoreBackup(copy.backup);
    expect(await titles(B)).toEqual(['antes', 'de vez', 'lixeira']);
    B.s = loadSyncState();

    // Sem ninguém escrever no outro, a primeira sincronização já traz tudo.
    await B.sync();
    const rows = async (d: Device) => (await d.db.tasks.toArray()).map((t) => [t.title, !!t.deletedAt]).sort();
    const all = [['criada depois', false], ['lixeira', true], ['novo', false]];
    expect(await rows(B)).toEqual(all);
    B.use();
    expect((await loadJournalDay(DAY))!.lines!.map((l) => l.id)).toEqual(['l1']);
    await both(2);
    expect(await rows(A)).toEqual(all);
    expect(await rows(B)).toEqual(all);
    // E param: ninguém envia nem baixa de novo.
    const sent = JSON.stringify([...store]);
    await both(2);
    expect(JSON.stringify([...store])).toBe(sent);
    expect(Object.keys(B.s.seen)).toEqual(['routig-device-iphone.json']);
  });

  it('restaurar só neste aparelho no meio de uma sincronização também lê tudo de novo', async () => {
    B.use();
    const t = await task('antes');
    await both(2);
    B.use();
    const copy = await readBackup((await buildBackupText()).text);
    if (!copy.ok) throw new Error(copy.problem);
    await tick();
    A.use();
    await updateTask(t.id, { title: 'novo' });
    await A.sync();
    B.use();
    await task('para enviar');
    let once = true;
    onUpload = async () => {
      if (!once) return;
      once = false;
      await restoreBackup(copy.backup);
    };
    await B.sync();
    expect(await titles(B)).toEqual(['antes']);
    await B.sync();
    expect(await titles(B)).toContain('novo');
  });

  it('tarefa e nota postas no que o outro apagou aparecem como "sem lista" e "sem caderno", sem regravar', async () => {
    A.use();
    const [l, nb] = [await createList('Casa', '#112233'), await createNotebook('Diário', '#112233')];
    await both(2);
    B.use();
    const t = await createTask({ ...emptyTaskInput(), title: 'do iPad', listId: l.id });
    const n = await createNote(emptyNoteInput({ title: 'nota', notebookId: nb.id }));
    A.use();
    await deleteList(l.id);
    await deleteNotebook(nb.id);
    await both(3);
    A.use();
    const row = (await getDb().tasks.get(t.id))!;
    expect(row.listId).toBe(l.id);
    const wrapper = ({ children }: { children: ReactNode }) => createElement(SettingsProvider, null, children);
    const tasks = renderHook(() => useTasksData(), { wrapper });
    await waitFor(() => expect(tasks.result.current.loading).toBe(false));
    const d = tasks.result.current;
    expect(d.all.filter((x) => matchesFilter(x, { ...EMPTY_FILTER, listId: 'none' }, d.config)).map((x) => x.id)).toEqual([t.id]);
    const notes = renderHook(() => useNotesData(), { wrapper });
    await waitFor(() => expect(notes.result.current.loading).toBe(false));
    expect(notes.result.current.notes.map((x) => [x.id, x.notebookId])).toEqual([[n.id, null]]);
    expect([(await getDb().tasks.get(t.id))!.rev, (await getDb().notes.get(n.id))!.notebookId]).toEqual([row.rev, nb.id]);
  });
});

describe('versão nova do banco', () => {
  it('abre o que a versão 26 gravou sem mexer em nada', async () => {
    const name = `test-v26-${Math.random().toString(36).slice(2)}`;
    const old = new Dexie(name);
    old.version(26).stores({ tasks: 'id, statusId, listId, dueDate, parentId, projectId, goalId, updatedAt, *tags', journalDays: 'id, date', kv: 'key' });
    const rows = { tasks: { id: 't', title: 'antiga', recurrence: { freq: 'weekly', interval: 2 }, tags: [] }, journalDays: { id: 'jday-x', date: DAY, lines: [line('a', 'a')] }, kv: { key: 'k', value: 1 } };
    for (const [t, r] of Object.entries(rows)) await old.table(t).add(r);
    old.close();
    const db = new RoutigDB(name);
    await db.open();
    expect(db.verno).toBe(DB_SCHEMA_VERSION);
    for (const [t, r] of Object.entries(rows)) expect(await db.table(t).toArray()).toEqual([r]);
    db.close();
  });

  it('a cópia de um app mais novo espera; depois de atualizar, junta', async () => {
    await A.sync();
    const key = await importKey(A.s.key);
    const copy = async (schema: number, rev: number) => store.set('routig-device-novo.json', { rev, text: await encryptText(JSON.stringify({ deviceId: 'novo', deviceName: 'n', at: '2026-12-10T12:00:00.000Z', schema, tables: { taskLists: [{ id: 'l', name: 'Nova', color: '#112233', order: 0, createdAt: '' }] } }), key) });
    await copy(DB_SCHEMA_VERSION + 1, 1);
    await A.sync();
    expect(await A.db.taskLists.count()).toBe(0);
    expect(Object.keys(A.s.seen)).not.toContain('routig-device-novo.json');
    await copy(DB_SCHEMA_VERSION, 1);
    await A.sync();
    expect(await A.db.taskLists.count()).toBe(1);
  });
});

describe('dois aparelhos: a mesma nota', () => {
  it('a edição que perde fica no histórico da nota, nos dois, uma vez só', async () => {
    A.use();
    const n = await createNote(emptyNoteInput({ title: 'base' }));
    await both();
    A.use();
    for (let i = 0; i < 4; i++) await saveNote(n.id, emptyNoteInput({ title: `iphone ${i}` }));
    await tick();
    B.use();
    await saveNote(n.id, emptyNoteInput({ title: 'ipad, mais nova' }));
    await both(3);
    for (const d of [A, B]) {
      d.use();
      expect((await getDb().notes.get(n.id))!.title).toBe('iphone 3');
      expect((await noteVersions(n.id)).filter((v) => v.title === 'ipad, mais nova')).toHaveLength(1);
    }
  });

  it('também quando quem perde é o primeiro a enviar', async () => {
    A.use();
    const n = await createNote(emptyNoteInput({ title: 'base' }));
    await both();
    B.use();
    for (let i = 0; i < 4; i++) await saveNote(n.id, emptyNoteInput({ title: `ipad ${i}` }));
    A.use();
    await saveNote(n.id, emptyNoteInput({ title: 'iphone perde' }));
    await both(2);
    for (const d of [A, B]) {
      d.use();
      expect((await noteVersions(n.id)).filter((v) => v.title === 'iphone perde')).toHaveLength(1);
    }
  });

  it('editar em um só não enche o histórico do outro', async () => {
    A.use();
    const n = await createNote(emptyNoteInput({ title: 'base' }));
    await both();
    for (let i = 0; i < 5; i++) {
      A.use();
      await tick();
      await saveNote(n.id, emptyNoteInput({ title: `v${i}` }));
      await both();
    }
    B.use();
    expect((await getDb().notes.get(n.id))!.title).toBe('v4');
    // Só a versão que o próprio iPhone guardou.
    expect(await noteVersions(n.id)).toHaveLength(1);
  });
});

describe('quando a sincronização falha', () => {
  it('fica anotado o que falhou, e some na próxima que der certo', async () => {
    A.use();
    await task('um');
    await A.sync();
    expect(await loadSyncProblem()).toBeNull();
    await task('dois');
    onUpload = async () => {
      throw new Error('envio 500');
    };
    await expect(A.sync()).rejects.toThrow('envio 500');
    expect(await loadSyncProblem()).toMatchObject({ code: 'envio 500', files: 0 });
    onUpload = null;
    await both();
    expect(await titles(B)).toEqual(['dois', 'um']);
    A.use();
    expect(await loadSyncProblem()).toBeNull();
  });

  it('arquivo que não subiu é contado, e os dados vão do mesmo jeito', async () => {
    A.use();
    await task('um');
    await getDb().files.put({ id: 'file_foto', name: 'f', mime: 'text/plain', size: 1, hash: 'h', createdAt: 'x', origin: 'notes', blob: new Blob(['a']) });
    onUpload = async (n) => {
      if (n.startsWith('routig-file-')) throw new Error('413');
    };
    await A.sync();
    expect(await loadSyncProblem()).toMatchObject({ code: '', files: 1 });
    onUpload = null;
    await B.sync();
    expect(await titles(B)).toEqual(['um']);
    await A.sync();
    expect(await loadSyncProblem()).toBeNull();
  });
});

it('"apagar em todos" vale mesmo com o relógio deste aparelho atrasado', async () => {
  const ahead = Date.now() + 600_000;
  store.set(resetFileName(ahead), { text: '{}', rev: 1 });
  A.s = { ...A.s, resetSeen: ahead };
  B.s = { ...B.s, resetSeen: ahead };
  B.use();
  await task('some');
  await B.sync();
  A.use();
  A.s = await eraseEverywhere(A.s);
  expect(A.s.resetSeen).toBe(ahead + 1);
  expect((await B.sync()).reset).toBe(true);
  expect(await B.db.tasks.count()).toBe(0);
});
