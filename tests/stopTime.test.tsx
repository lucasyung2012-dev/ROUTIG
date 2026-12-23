import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createQuick, loadRouteDay } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { setStopTime, takesTime } from '@/data/stopTimeRepo';
import { addDays, todayKey } from '@/domain/dates';
import { fromMinutes, occurrencesInRange } from '@/domain/events';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';
import { App } from '@/App';

const T = () => todayKey();
const add = (s: string) => createQuick(parseQuick(s, T())!);
const route = async () => (await loadRouteDay(T(), T(), 1)).stops.filter((s) => !s.done);
const find = async (title: string) => (await route()).filter((s) => s.title === title);
const at = async (title: string) => (await find(title)).map((s) => (s.at === null ? null : fromMinutes(s.at)));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 13, 0) });
  setDbForTests(new RoutigDB(`test-stoptime-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  window.location.hash = '#/';
  const set = defaultSettings();
  set.onboarding.completed = true;
  await saveSettings(set);
});
afterEach(() => vi.useRealTimers());

it('tarefa: muda a hora e o desfazer volta', async () => {
  await add('comprar pão hoje');
  const undo = await setStopTime((await find('Comprar pão'))[0]!, T(), '16:10');
  expect(await at('Comprar pão')).toEqual(['16:10']);
  await undo();
  expect(await at('Comprar pão')).toEqual([null]);
});

it('compromisso que se repete: só o de hoje muda', async () => {
  await add('Kumon toda quarta das 14h às 15h');
  await setStopTime((await find('Kumon'))[0]!, T(), '16:00');
  expect(await at('Kumon')).toEqual(['16:00']);
  const e = (await getDb().events.toArray())[0]!;
  expect(occurrencesInRange(e, addDays(T(), 7), addDays(T(), 7))[0]!.startTime).toBe('14:00');
});

it('objetivo: ganha hora hoje, sem parada repetida, e continua ligado', async () => {
  await add('objetivo tocar violão todo dia');
  const g = (await route()).find((s) => s.source === 'goal')!;
  expect(await takesTime(g)).toBe(true);
  const undo = await setStopTime(g, T(), '17:00');
  const now = (await route()).filter((s) => /viol/i.test(s.title));
  expect(now.map((s) => [s.source, s.at, s.goal?.id])).toEqual([['task', 1020, g.refId]]);
  await undo();
  expect((await route()).filter((s) => /viol/i.test(s.title)).map((s) => s.source)).toEqual(['goal']);
});

it('na tela: avisa que bate e deixa escolher', async () => {
  await add('Kumon hoje das 14h às 15h');
  await add('comprar pão hoje');
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Opções de Comprar pão' }, { timeout: 5000 }))[0]!);
  fireEvent.change(await screen.findByLabelText('Hora de Comprar pão'), { target: { value: '14:10' } });
  expect(await screen.findByText('Bate com Kumon, às 14:00')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Deixar às 14:10' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Pôr às 15:00' }));
  await waitFor(async () => expect(await at('Comprar pão')).toEqual(['15:00']));
});
