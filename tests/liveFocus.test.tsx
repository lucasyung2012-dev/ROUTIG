import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { readActive } from '@/features/focus/activeStop';
import { App } from '@/App';
import { saveSettings } from '@/data/settingsRepo';
import { defaultSettings } from '@/domain/settings';

beforeEach(() => {
  setDbForTests(new RoutigDB(`test-live-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  window.location.hash = '#/';
});
afterEach(() => localStorage.clear());

it('"tô estudando alemão" entra na rota e já começa o foco', async () => {
  const set = defaultSettings();
  set.onboarding.completed = true;
  await saveSettings(set);
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: /^Adicionar/ }, { timeout: 5000 }))[0]!);
  const box = await waitFor(() => {
    const el = document.querySelector<HTMLTextAreaElement>('[role=dialog] textarea');
    if (!el) throw new Error('sem campo');
    return el;
  });
  fireEvent.change(box, { target: { value: 'tô estudando alemão' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Colocar e focar 25 min' }));
  await waitFor(() => expect(readActive()?.stop.title).toBe('Estudar alemão'));
  expect((await getDb().tasks.toArray()).map((x) => x.title)).toEqual(['Estudar alemão']);
});
