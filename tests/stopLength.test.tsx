import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RoutigDB, getDb, setDbForTests } from '@/data/db';
import { createQuick, loadRouteDay } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { setStopTime } from '@/data/stopTimeRepo';
import { todayKey } from '@/domain/dates';
import { DEFAULT_FOCUS_CONFIG, nextPhase, phaseRemaining, resizeTimer, startTimer } from '@/domain/focus';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';
import { App } from '@/App';

const T = () => todayKey();
const add = (s: string) => createQuick(parseQuick(s, T())!);
const route = async () => (await loadRouteDay(T(), T(), 1)).stops.filter((s) => !s.done);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 13, 0) });
  setDbForTests(new RoutigDB(`test-len-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  window.location.hash = '#/';
  const set = defaultSettings();
  set.onboarding.completed = true;
  await saveSettings(set);
});
afterEach(() => vi.useRealTimers());

it('o cronômetro muda de tamanho sem perder o que correu, mesmo depois de acabar', () => {
  const m = 60_000;
  const t = startTimer({ mode: 'custom', kind: 'free', taskId: null, ref: null, environment: 'nature', sound: 'none', customMin: 15 }, DEFAULT_FOCUS_CONFIG, 0, T());
  const long = resizeTimer(t, 90, 10 * m);
  expect([long.plannedMin, phaseRemaining(long, 10 * m)]).toEqual([90, 80 * m]);
  // Nunca fica menor que o tempo que já passou.
  expect(resizeTimer(t, 5, 10 * m).plannedMin).toBe(11);
  const over = nextPhase(t, DEFAULT_FOCUS_CONFIG, 15 * m).timer;
  const back = resizeTimer(over, 90, 20 * m);
  expect([back.waiting, phaseRemaining(back, 20 * m), back.doneFocusMs]).toEqual([false, 75 * m, 0]);
});

it('o tempo dito no "+" fica na tarefa, e adiantar um objetivo não perde o tempo dele', async () => {
  await createQuick({ ...parseQuick('programar 90 minutos hoje', T())!, kind: 'task' });
  expect((await route()).find((s) => /programar/i.test(s.title))!.minutes).toBe(90);
  await add('tocar violão 7 vezes por semana');
  const g = (await route()).find((s) => s.source === 'goal')!;
  await setStopTime({ ...g, minutes: 75 }, T(), '14:00');
  expect((await route()).find((s) => s.at === 14 * 60)!.minutes).toBe(75);
});

it('no foco dá para trocar para 1h30, e a parada guarda', async () => {
  const { id } = await createQuick({ ...parseQuick('programar hoje', T())!, kind: 'task' });
  render(<App />);
  const row = await waitFor(() => {
    const li = screen.getAllByText('Programar').map((x) => x.closest('li[data-stop]')).find(Boolean);
    expect(li).toBeTruthy();
    return li as HTMLElement;
  }, { timeout: 3000 });
  if (!within(row).queryByRole('button', { name: /^Começar/ })) fireEvent.click(within(row).getByText('Programar'));
  fireEvent.click(await within(row).findByRole('button', { name: /^Começar/ }));
  const box = within(await screen.findByRole('dialog', { name: 'Programar' }));
  expect(box.getByRole('timer')).toHaveTextContent('1:00:00');
  fireEvent.click(box.getByRole('button', { name: '1h30' }));
  await waitFor(() => expect(box.getByRole('timer')).toHaveTextContent('1:30:00'));
  await waitFor(async () => expect((await getDb().tasks.get(id))!.minutes).toBe(90));
});

it('acabou o tempo: pergunta se quer mais e volta a correr; a rota mostra a hora do fim', async () => {
  await add('programar hoje das 13h às 13h30');
  render(<App />);
  expect(await screen.findByText(/13:00 até 13:30/, {}, { timeout: 4000 })).toBeInTheDocument();
  const li = (await screen.findByText(/13:00 até 13:30/)).closest('li[data-stop]') as HTMLElement;
  if (!within(li).queryByRole('button', { name: /^Começar/ })) fireEvent.click(within(li).getByText('Programar'));
  fireEvent.click(await within(li).findByRole('button', { name: /^Começar/ }));
  await screen.findByRole('dialog', { name: 'Programar' });
  vi.setSystemTime(new Date(2026, 11, 23, 13, 31));
  const end = within(await screen.findByRole('dialog', { name: 'Foco concluído' }, { timeout: 3000 }));
  expect(await getDb().focusSessions.filter((x) => !x.deletedAt).count()).toBe(1);
  fireEvent.click(end.getByRole('button', { name: '+15 min' }));
  await waitFor(async () => expect(await getDb().focusSessions.filter((x) => !x.deletedAt).count()).toBe(0));
  await waitFor(() => expect(within(screen.getByRole('dialog', { name: 'Programar' })).getByRole('timer')).toHaveTextContent(/^(?:1:00:|59:|1[45]:)/));
});
