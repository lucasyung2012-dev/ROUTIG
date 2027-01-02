import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { webcrypto } from 'node:crypto';
import { SettingsProvider } from '@/app/SettingsProvider';
import { BackupDB, buildBackupText, setBackupDbForTests } from '@/data/backupRepo';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { loadSyncState, saveSyncState } from '@/data/syncRepo';
import { createTask, updateTask } from '@/data/tasksRepo';
import { emptyTaskInput } from '@/domain/tasks';
import { BackupSection } from '@/features/backup/BackupSection';
import { SyncSection } from '@/features/settings/SyncSection';
import { exportKey, newDataKey } from '@/services/syncCrypto';
import { translate, type MessageKey } from '@/i18n';
import { ToastProvider } from '@/ui/toast';

if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
const tr = (k: string, v?: Record<string, string | number>) => translate('pt-BR', k as MessageKey, v);
const wrap = (ui: ReactNode) =>
  render(
    <SettingsProvider>
      <ToastProvider closeLabel="Fechar">
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </SettingsProvider>,
  );
const connect = () => saveSyncState({ ...loadSyncState(), clientId: 'x.apps.googleusercontent.com', email: 'a@b.c', key: 'chave', auto: false });
const pick = async (text: () => Promise<string>) => {
  await screen.findByText(tr('backup.restoreFromFile'));
  const file = new File(['x'], 'copia.json', { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: text });
  await userEvent.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, file);
};

beforeEach(() => {
  const id = Math.random().toString(36).slice(2);
  localStorage.clear();
  setDbForTests(new RoutigDB(`test-tela-copia-${id}`));
  setBackupDbForTests(new BackupDB(`test-tela-copia-b-${id}`));
});

afterEach(() => vi.unstubAllGlobals());

describe('tela de backup', () => {
  it('arquivo que não dá para ler termina com uma mensagem', async () => {
    wrap(<BackupSection />);
    await pick(async () => Promise.reject(new Error('sem memória')));
    expect(await screen.findByText(tr('backup.problems.unreadable'))).toBeInTheDocument();
  });

  it('com a sincronização ligada, pergunta se vale em todos os aparelhos', async () => {
    connect();
    const t = await createTask({ ...emptyTaskInput(), title: 'certo' });
    const { text } = await buildBackupText();
    await updateTask(t.id, { title: 'estragado' });
    wrap(<BackupSection />);
    await pick(async () => text);
    await userEvent.click(await screen.findByText(tr('backup.modeReplace')));
    expect(await screen.findByText(tr('backup.syncAsk'))).toBeInTheDocument();
    expect(screen.queryByText(tr('backup.consequenceReplace'))).toBeNull();
    expect(screen.getByRole('button', { name: tr('backup.restoreHere') })).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: tr('backup.agree') }));
    await userEvent.click(screen.getByRole('button', { name: tr('backup.restoreAll') }));
    // Sem internet, a pessoa decide: cancelar não muda nada.
    expect(await screen.findByText(tr('backup.syncFailed'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tr('backup.restoreHere') })).toBeNull();
    expect(await getDb().tasks.get(t.id)).toMatchObject({ title: 'estragado', rev: 2 });
    await userEvent.click(screen.getAllByRole('button', { name: tr('common.cancel') }).at(-1)!);
    await waitFor(() => expect(screen.queryByText(tr('backup.syncFailed'))).toBeNull());
    expect(await getDb().tasks.get(t.id)).toMatchObject({ title: 'estragado', rev: 2 });

    await pick(async () => text);
    await userEvent.click(await screen.findByText(tr('backup.modeReplace')));
    await userEvent.click(screen.getByRole('checkbox', { name: tr('backup.agree') }));
    await userEvent.click(screen.getByRole('button', { name: tr('backup.restoreAll') }));
    await userEvent.click(await screen.findByRole('button', { name: tr('backup.restoreAnyway') }));
    await waitFor(async () => expect(await getDb().tasks.get(t.id)).toMatchObject({ title: 'certo', rev: 3 }));
  });

  it('em todos os aparelhos, com internet: sincroniza antes, sem perguntar', async () => {
    const key = await exportKey(await newDataKey());
    saveSyncState({ ...loadSyncState(), clientId: 'x.apps.googleusercontent.com', email: 'a@b.c', key, auto: false });
    localStorage.setItem('routig.google.token', JSON.stringify({ value: 'acc', until: 4e12, clientId: 'x.apps.googleusercontent.com' }));
    const t = await createTask({ ...emptyTaskInput(), title: 'certo' });
    const { text } = await buildBackupText();
    await updateTask(t.id, { title: 'estragado' });
    const sent: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/upload/')) sent.push((await getDb().tasks.get(t.id))!.title);
      return new Response(JSON.stringify(url.includes('/userinfo') ? { email: 'a@b.c' } : url.includes('/upload/') ? { id: 'x' } : { files: [] }));
    });
    wrap(<BackupSection />);
    await pick(async () => text);
    await userEvent.click(await screen.findByText(tr('backup.modeReplace')));
    await userEvent.click(screen.getByRole('checkbox', { name: tr('backup.agree') }));
    await userEvent.click(screen.getByRole('button', { name: tr('backup.restoreAll') }));
    await waitFor(async () => expect(await getDb().tasks.get(t.id)).toMatchObject({ title: 'certo' }));
    expect(sent.length).toBeGreaterThan(0);
    expect(new Set(sent)).toEqual(new Set(['estragado']));
    expect(screen.queryByText(tr('backup.syncFailed'))).toBeNull();
  });

  it('sem sincronização, continua um botão só', async () => {
    await createTask({ ...emptyTaskInput(), title: 'x' });
    const { text } = await buildBackupText();
    wrap(<BackupSection />);
    await pick(async () => text);
    await userEvent.click(await screen.findByText(tr('backup.modeReplace')));
    expect(await screen.findByText(tr('backup.consequenceReplace'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tr('backup.restoreHere') })).toBeNull();
    expect(screen.getByRole('button', { name: tr('backup.restoreConfirm') })).toBeInTheDocument();
  });
});

describe('tela de sincronização', () => {
  it('diz quando a última tentativa falhou e quantos arquivos faltaram; sem problema, não diz nada', async () => {
    connect();
    wrap(<SyncSection />);
    await screen.findByText(tr('settings.sync.auto'));
    expect(screen.queryByText(/não deu certo|não passaram/)).toBeNull();
    const put = (code: string, files: number) => getDb().kv.put({ key: 'sync.local', value: { at: '2026-12-10T12:00:00.000Z', code, files }, updatedAt: '' });
    await put('generic', 0);
    await waitFor(() => expect(screen.getByText(new RegExp('não deu certo.*Confira a internet'))).toBeInTheDocument());
    await put('', 2);
    await waitFor(() => expect(screen.getByText(/2 arquivos \(fotos, PDFs\) não passaram/)).toBeInTheDocument());
    await getDb().kv.delete('sync.local');
    await waitFor(() => expect(screen.queryByText(/não passaram/)).toBeNull());
  });
});
