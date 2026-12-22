import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { DB_SCHEMA_VERSION, getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createTask } from '@/data/tasksRepo';
import { emptyTaskInput } from '@/domain/tasks';
import { autoJoin, eraseEverywhere, listDevices, loadSyncState, removeDevice, syncNow, type SyncState } from '@/data/syncRepo';
import { latestReset, mustReset, resetFileName } from '@/domain/sync';
import { encryptText, exportKey, newDataKey } from '@/services/syncCrypto';

if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });

/** Google Drive de mentira, com a mesma cara: arquivos por id, nome e data de alteração. */
function fakeGoogle() {
  const store = new Map<string, { text: string; rev: number }>();
  const count = { download: 0, upload: 0 };
  const idOf = (path: string) => `id${path.replace(/\W/g, '_')}`;
  const byId = (id: string) => [...store.keys()].find((k) => idOf(k) === id)!;
  const fetchMock = vi.fn(async (url: string, init: { method?: string; headers?: Record<string, string>; body?: unknown }) => {
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 });
    if (init.headers?.Authorization !== 'Bearer acc') return new Response('', { status: 401 });
    if (url.includes('/userinfo')) return json({ email: 'a@b.c', name: 'A' });
    if (url.includes('/upload/drive/')) {
      count.upload++;
      const parts = String(init.body).split('\r\n\r\n');
      const meta = JSON.parse(parts[1]!.split('\r\n--')[0]!) as { name?: string };
      const text = parts.slice(2).join('\r\n\r\n').replace(/\r\n--routig\w+--$/, '');
      const path = init.method === 'PATCH' ? byId(url.split('/files/')[1]!.split('?')[0]!) : `/${meta.name}`;
      store.set(path, { text, rev: (store.get(path)?.rev ?? 0) + 1 });
      return json({ id: idOf(path) });
    }
    if (init.method === 'DELETE') {
      store.delete(byId(url.split('/files/')[1]!));
      return new Response(null, { status: 204 });
    }
    if (url.includes('alt=media')) {
      count.download++;
      return new Response(store.get(byId(url.split('/files/')[1]!.split('?')[0]!))!.text, { status: 200 });
    }
    return json({ files: [...store].map(([path, f]) => ({ id: idOf(path), name: path.slice(1), modifiedTime: `r${f.rev}` })) });
  });
  return { store, count, fetchMock };
}

/** Dropbox de mentira: guarda os arquivos na memória e conta downloads e envios. */
function fakeDropbox() {
  const store = new Map<string, { text: string; rev: number }>();
  const count = { download: 0, upload: 0 };
  const fetchMock = vi.fn(async (url: string, init: { headers?: Record<string, string>; body?: unknown }) => {
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 });
    if (url.endsWith('/oauth2/token')) return json({ access_token: 'acc', expires_in: 14400 });
    if (url.endsWith('/files/delete_v2')) {
      store.delete((JSON.parse(String(init.body)) as { path: string }).path);
      return json({});
    }
    if (url.endsWith('/files/list_folder')) return json({ entries: [...store].map(([name, f]) => ({ '.tag': 'file', name: name.slice(1), rev: `r${f.rev}` })), cursor: '', has_more: false });
    const arg = JSON.parse(init.headers?.['Dropbox-API-Arg'] ?? '{}') as { path: string };
    if (url.endsWith('/files/download')) {
      count.download++;
      return new Response(store.get(arg.path)!.text, { status: 200 });
    }
    if (url.endsWith('/files/upload')) {
      count.upload++;
      store.set(arg.path, { text: String(init.body), rev: (store.get(arg.path)?.rev ?? 0) + 1 });
      return json({});
    }
    return new Response('', { status: 404 });
  });
  return { store, count, fetchMock };
}

const CLIENT = 'x.apps.googleusercontent.com';

describe.each(['dropbox', 'google'] as const)('sincronização pelo %s: só baixa e envia o que mudou', (provider) => {
  const fakeCloud = () => (provider === 'google' ? fakeGoogle() : fakeDropbox());
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('routig.google.token', JSON.stringify({ value: 'acc', until: Date.now() + 3_600_000, clientId: CLIENT }));
    setDbForTests(new RoutigDB(`test-syncflow-${Math.random().toString(36).slice(2)}`));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('junta o outro aparelho uma vez; sem mudança não baixa nem envia de novo; mudança local envia', async () => {
    const dbx = fakeCloud();
    vi.stubGlobal('fetch', dbx.fetchMock);
    const key = await newDataKey();
    const mine = await createTask({ ...emptyTaskInput(), title: 'Tarefa A' });
    // Outro aparelho já enviou uma tarefa.
    const other = { ...mine, id: 'task_outro', title: 'Tarefa B' };
    const payload = JSON.stringify({ deviceId: 'devB', deviceName: 'iPad', at: new Date().toISOString(), schema: DB_SCHEMA_VERSION, tables: { tasks: [other] } });
    dbx.store.set('/routig-device-devB.json', { text: await encryptText(payload, key), rev: 1 });

    let s: SyncState = { ...loadSyncState(), provider, clientId: CLIENT, email: provider === 'google' ? 'a@b.c' : '', dbxKey: 'appkey', dbxRefresh: 'refresh-flow', deviceId: 'devA', key: await exportKey(key) };

    s = (await syncNow(s)).state;
    expect((await getDb().tasks.get('task_outro'))?.title).toBe('Tarefa B');
    // No Google, a primeira vez também guarda a chave na pasta.
    const more = provider === 'google' ? 1 : 0;
    expect(dbx.count).toEqual({ download: 1, upload: 1 + more });

    expect(dbx.store.has('/routig-open-key.json')).toBe(provider === 'google');
    // Nada mudou em lugar nenhum: não baixa nem envia.
    s = (await syncNow(s)).state;
    expect(dbx.count).toEqual({ download: 1, upload: 1 + more });

    // Mudança neste aparelho: envia, sem baixar de novo o que não mudou.
    await createTask({ ...emptyTaskInput(), title: 'Tarefa C' });
    s = (await syncNow(s)).state;
    expect(dbx.count).toEqual({ download: 1, upload: 2 + more });

    // O outro aparelho mudou o arquivo: baixa só ele.
    dbx.store.set('/routig-device-devB.json', { text: await encryptText(payload, key), rev: 2 });
    await syncNow(s);
    expect(dbx.count.download).toBe(2);
  });

  it('arquivos viajam criptografados: envia o que falta na nuvem e baixa só o que algum registro usa', async () => {
    const dbx = fakeCloud();
    vi.stubGlobal('fetch', dbx.fetchMock);
    const key = await newDataKey();
    const db = getDb();
    const base = { mime: 'text/plain', size: 3, hash: 'h', createdAt: new Date().toISOString(), origin: 'library' };
    await db.files.put({ ...base, id: 'file_local', name: 'aqui.txt', blob: new Blob(['abc'], { type: 'text/plain' }) });

    // Na nuvem: um arquivo usado por uma tarefa do outro aparelho e um que ninguém usa.
    const t = await createTask({ ...emptyTaskInput(), title: 'Base' });
    const other = { ...t, id: 'task_outro', title: 'Ver anexo file_usado' };
    const payload = JSON.stringify({ deviceId: 'devB', deviceName: 'iPad', at: new Date().toISOString(), schema: DB_SCHEMA_VERSION, tables: { tasks: [other] } });
    dbx.store.set('/routig-device-devB.json', { text: await encryptText(payload, key), rev: 1 });
    const fileText = (id: string) => JSON.stringify({ ...base, id, name: `${id}.txt`, data: btoa('xyz') });
    dbx.store.set('/routig-file-file_usado.bin', { text: await encryptText(fileText('file_usado'), key), rev: 1 });
    dbx.store.set('/routig-file-file_solto.bin', { text: await encryptText(fileText('file_solto'), key), rev: 1 });

    const s: SyncState = { ...loadSyncState(), provider, clientId: CLIENT, email: provider === 'google' ? 'a@b.c' : '', dbxKey: 'appkey', dbxRefresh: 'refresh-files', deviceId: 'devA', key: await exportKey(key) };
    await syncNow(s);

    expect(dbx.store.has('/routig-file-file_local.bin')).toBe(true);
    expect(dbx.store.get('/routig-file-file_local.bin')!.text).not.toContain('abc');
    const got = await db.files.get('file_usado');
    expect(got?.name).toBe('file_usado.txt');
    expect(got?.mime).toBe('text/plain');
    // (O banco de teste em memória não guarda o conteúdo do Blob; no aparelho, o IndexedDB guarda.)
    expect(await db.files.get('file_solto')).toBeUndefined();
  });

  it('lista os aparelhos da conta e remove a cópia de um aparelho que não existe mais', async () => {
    const dbx = fakeCloud();
    vi.stubGlobal('fetch', dbx.fetchMock);
    const key = await newDataKey();
    const copy = (id: string, name: string, at: string) => encryptText(JSON.stringify({ deviceId: id, deviceName: name, at, schema: DB_SCHEMA_VERSION, tables: {} }), key);
    dbx.store.set('/routig-device-velho.json', { text: await copy('velho', 'iPhone', '2026-11-10T10:00:00.000Z'), rev: 1 });
    dbx.store.set('/routig-device-ipad.json', { text: await copy('ipad', 'iPad', '2026-11-13T10:00:00.000Z'), rev: 1 });
    let s: SyncState = { ...loadSyncState(), provider, clientId: CLIENT, email: provider === 'google' ? 'a@b.c' : '', dbxKey: 'appkey', dbxRefresh: 'refresh-dev', deviceId: 'novo', deviceName: 'iPhone', key: await exportKey(key) };
    s = (await syncNow(s)).state;

    const list = await listDevices(s);
    expect(list.map((d) => `${d.id}:${d.name}:${d.current}`)).toEqual(['novo:iPhone:true', 'ipad:iPad:false', 'velho:iPhone:false']);

    s = await removeDevice(s, 'velho');
    expect(dbx.store.has('/routig-device-velho.json')).toBe(false);
    expect((await listDevices(s)).map((d) => d.id)).toEqual(['novo', 'ipad']);
    await expect(removeDevice(s, 'novo')).rejects.toThrow('is-current');
  });
  it('apagar em todos os aparelhos: limpa a nuvem e este aparelho; o outro aparelho apaga ao sincronizar', async () => {
    const dbx = fakeCloud();
    vi.stubGlobal('fetch', dbx.fetchMock);
    const key = await newDataKey();
    // Aparelho A com dados, já sincronizado.
    await createTask({ ...emptyTaskInput(), title: 'Teste do A' });
    let a: SyncState = { ...loadSyncState(), provider, clientId: CLIENT, email: provider === 'google' ? 'a@b.c' : '', dbxKey: 'appkey', dbxRefresh: 'refresh-erase', deviceId: 'devA', key: await exportKey(key) };
    a = (await syncNow(a)).state;
    dbx.store.set('/routig-file-anexo.bin', { text: 'x', rev: 1 });
    dbx.store.set('/routig-key.json', { text: 'chave', rev: 1 });

    a = await eraseEverywhere(a);
    expect(await getDb().tasks.count()).toBe(0);
    const names = [...dbx.store.keys()].map((n) => n.slice(1));
    // Fica só a chave (todos seguem conectados) e a marca de apagamento.
    expect(names.filter((n) => !n.startsWith('routig-reset-')).sort()).toEqual(['routig-key.json', ...(provider === 'google' ? ['routig-open-key.json'] : [])]);
    expect(latestReset(names)).toBe(a.resetSeen);

    // Aparelho B, que ainda tinha dados: na próxima sincronização apaga os dele e não traz nada de volta.
    setDbForTests(new RoutigDB(`test-syncflow-b-${Math.random().toString(36).slice(2)}`));
    await createTask({ ...emptyTaskInput(), title: 'Teste do B' });
    const b: SyncState = { ...a, deviceId: 'devB', resetSeen: 0, seen: {}, sentSeq: 0 };
    const r = await syncNow(b);
    expect(r.reset).toBe(true);
    expect(await getDb().tasks.count()).toBe(0);
    expect(r.state.resetSeen).toBe(a.resetSeen);
    // Já cumprida: a mesma marca não apaga de novo.
    await createTask({ ...emptyTaskInput(), title: 'Novo depois' });
    expect((await syncNow(r.state)).reset).toBe(false);
    expect(await getDb().tasks.count()).toBe(1);
  });

  it('marca de apagamento: só vale a mais nova, e só se este aparelho ainda não cumpriu', () => {
    expect(latestReset(['routig-key.json', resetFileName(100), resetFileName(250), 'routig-device-a.json'])).toBe(250);
    expect(latestReset(['routig-key.json'])).toBe(0);
    expect(mustReset(250, 100)).toBe(true);
    expect(mustReset(250, 250)).toBe(false);
    expect(mustReset(0, 0)).toBe(false);
  });
});

describe('Google sem código: entrar na conta já liga o aparelho', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('routig.google.token', JSON.stringify({ value: 'acc', until: Date.now() + 3_600_000, clientId: CLIENT }));
    setDbForTests(new RoutigDB(`test-autojoin-${Math.random().toString(36).slice(2)}`));
  });
  afterEach(() => vi.unstubAllGlobals());
  const fresh = (deviceId: string): SyncState => ({ ...loadSyncState(), provider: 'google', clientId: CLIENT, email: 'a@b.c', deviceId, key: '', resetSeen: 0, seen: {}, sentSeq: 0 });

  it('o primeiro cria a chave, o segundo encontra e recebe os dados', async () => {
    const g = fakeGoogle();
    vi.stubGlobal('fetch', g.fetchMock);
    await createTask({ ...emptyTaskInput(), title: 'Do iPhone' });
    const a = (await autoJoin(fresh('devA')))!;
    await syncNow(a);
    expect(g.store.get('/routig-device-devA.json')!.text).not.toContain('Do iPhone');

    setDbForTests(new RoutigDB(`test-autojoin-b-${Math.random().toString(36).slice(2)}`));
    const b = (await autoJoin(fresh('devB')))!;
    expect(b.key).toBe(a.key);
    await syncNow(b);
    expect((await getDb().tasks.toArray()).map((x) => x.title)).toEqual(['Do iPhone']);
  });

  it('chave antiga com código: espera o outro aparelho; quem já está ligado guarda a chave na pasta', async () => {
    const g = fakeGoogle();
    vi.stubGlobal('fetch', g.fetchMock);
    g.store.set('/routig-key.json', { text: 'embrulhada', rev: 1 });
    expect(await autoJoin(fresh('devB'))).toBeNull();
    const key = await exportKey(await newDataKey());
    await syncNow({ ...fresh('devA'), key });
    expect((await autoJoin(fresh('devB')))?.key).toBe(key);
  });

  it('entrar depois de um "apagar tudo" não apaga o aparelho novo', async () => {
    const g = fakeGoogle();
    vi.stubGlobal('fetch', g.fetchMock);
    g.store.set(`/${resetFileName(500)}`, { text: '{}', rev: 1 });
    await createTask({ ...emptyTaskInput(), title: 'Fica' });
    const s = (await autoJoin(fresh('devA')))!;
    expect((await syncNow(s)).reset).toBe(false);
    expect(await getDb().tasks.count()).toBe(1);
  });
});
