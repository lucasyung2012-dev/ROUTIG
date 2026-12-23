import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createQuick } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { todayKey } from '@/domain/dates';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';
import { App } from '@/App';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 13, 58) });
  setDbForTests(new RoutigDB(`test-clash-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  window.location.hash = '#/';
  const set = defaultSettings();
  set.onboarding.completed = true;
  await saveSettings(set);
  await createQuick(parseQuick('Kumon hoje das 14h às 15h', todayKey())!);
});
afterEach(() => vi.useRealTimers());

const say = async (value: string) => {
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: /^Adicionar/ }, { timeout: 5000 }))[0]!);
  const box = await waitFor(() => {
    const el = document.querySelector<HTMLTextAreaElement>('[role=dialog] textarea');
    if (!el) throw new Error('sem campo');
    return el;
  });
  fireEvent.change(box, { target: { value } });
};
const times = async () => (await getDb().tasks.toArray()).map((x) => [x.title, x.dueTime]).sort((a, b) => a[1]!.localeCompare(b[1]!));
const PHRASE = 'agora eu vou escovar o dente tocar violão e depois ler Hunger Games';

it('avisa uma vez e, no toque, põe a sequência depois do compromisso', async () => {
  await say(PHRASE);
  expect(await screen.findAllByText('Bate com Kumon, às 14:00')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Pôr às 15:00 e o resto depois' }));
  await waitFor(() => expect(screen.queryByText('Bate com Kumon, às 14:00')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Colocar na rota' }));
  await waitFor(async () => expect(await times()).toEqual([['Escovar o dente', '13:58'], ['Tocar violão', '15:00'], ['Ler Hunger Games', '15:25']]));
});

it('sem tocar no aviso, as horas ficam como estavam', async () => {
  await say(PHRASE);
  await screen.findByText('Bate com Kumon, às 14:00');
  fireEvent.click(screen.getByRole('button', { name: 'Colocar na rota' }));
  await waitFor(async () => expect((await times()).slice(0, 2)).toEqual([['Escovar o dente', '13:58'], ['Tocar violão', '14:03']]));
});
