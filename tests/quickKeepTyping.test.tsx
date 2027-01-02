import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '@/App';
import { RoutigDB, setDbForTests } from '@/data/db';
import * as inboxRepo from '@/data/inboxRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';

beforeEach(async () => {
  localStorage.clear();
  Element.prototype.scrollIntoView = () => undefined;
  setDbForTests(new RoutigDB(`t-keep-${Math.random()}`));
  const s = await loadSettings();
  await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
});
afterEach(() => vi.restoreAllMocks());

const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));
const plus = async () => {
  fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 20_000 }))[0]!);
  return (await screen.findByRole('dialog')).querySelector('textarea')!;
};

it('"Guardar para depois" lento: o que já foi guardado sai do campo e o que foi escrito enquanto isso fica', async () => {
  location.hash = '#/tasks';
  render(<App />);
  const box = await plus();
  fireEvent.change(box, { target: { value: 'ideia para o trabalho de história' } });
  const real = inboxRepo.captureText;
  let go!: () => void;
  const gate = new Promise<void>((ok) => (go = ok));
  const spy = vi.spyOn(inboxRepo, 'captureText').mockImplementation(async (text) => {
    await gate;
    return real(text);
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Guardar para depois' }));
  await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
  // A pessoa continua escrevendo enquanto a primeira coisa ainda está sendo guardada.
  fireEvent.change(box, { target: { value: 'ideia para o trabalho de história\nlevar a régua' } });
  go();
  await wait(300);
  expect(spy.mock.calls[0]![0]).toBe('ideia para o trabalho de história');
  // De volta ao campo: só o que ainda não foi guardado.
  fireEvent.click(await screen.findByRole('button', { name: 'Adicionar outro' }));
  await waitFor(() => expect(screen.getByRole('dialog').querySelector('textarea')!.value).toBe('levar a régua'));
}, 60_000);

it('"Guardar para depois" sem escrever mais nada: o campo fica vazio', async () => {
  location.hash = '#/tasks';
  render(<App />);
  fireEvent.change(await plus(), { target: { value: 'ver o horário do ônibus' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Guardar para depois' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Adicionar outro' }, { timeout: 20_000 }));
  await waitFor(() => expect(screen.getByRole('dialog').querySelector('textarea')!.value).toBe(''));
}, 60_000);
