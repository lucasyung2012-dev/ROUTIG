import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RoutigDB, setDbForTests } from '@/data/db';
import { createQuick, loadRouteDay } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { setStopTimes } from '@/data/stopTimeRepo';
import { todayKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';
import { laterThan, shifted, stays } from '@/domain/shift';
import { App } from '@/App';

const T = () => todayKey();
const add = (s: string) => createQuick(parseQuick(s, T())!);
const route = async () => (await loadRouteDay(T(), T(), 1)).stops.filter((s) => !s.done);
const times = async () => Object.fromEntries((await route()).filter((s) => s.at !== null).map((s) => [s.title, fromMinutes(s.at!)]));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 13, 0) });
  setDbForTests(new RoutigDB(`test-shift-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  window.location.hash = '#/';
  const set = defaultSettings();
  set.onboarding.completed = true;
  await saveSettings(set);
  await add('tocar violão hoje às 15h');
  await add('ler Secret Wars hoje às 16h');
  await add('Kumon hoje às 17h');
  await add('programar hoje às 18h');
});
afterEach(() => vi.useRealTimers());

const open = async (name: string) => fireEvent.click((await screen.findAllByRole('button', { name: `Opções de ${name}` }, { timeout: 5000 }))[0]!);

it('regras: o que é com outra pessoa fica, e nada passa da meia-noite', async () => {
  expect([stays('Kumon'), stays('Dentista'), stays('Dormir'), stays('Tocar violão'), stays('Ler Secret Wars')]).toEqual([true, true, true, false, false]);
  expect([stays('Jantar na vó'), stays('Ver filme com meu pai'), stays('Jantar')]).toEqual([true, true, false]);
  expect([shifted(900, 50), shifted(1420, 30), shifted(5, -10)]).toEqual(['15:50', null, null]);
  const all = await route();
  expect(laterThan(all.find((s) => /Secret/.test(s.title))!, all).map((s) => s.title)).toEqual(['Kumon', 'Programar']);
});

it('leva as próximas junto e o desfazer volta tudo', async () => {
  const all = await route();
  const of = (re: RegExp) => all.find((s) => re.test(s.title))!;
  const before = await times();
  const undo = await setStopTimes([{ stop: of(/viol/i), time: '15:50' }, { stop: of(/Secret/), time: '16:50' }], T());
  expect(await times()).toMatchObject({ 'Tocar violão': '15:50', 'Ler Secret Wars': '16:50', Kumon: '17:00' });
  await undo();
  expect(await times()).toEqual(before);
});

it('na tela: adiar 50 minutos pergunta das próximas', async () => {
  render(<App />);
  await open('Tocar violão');
  fireEvent.click(await screen.findByRole('button', { name: '+30 min' }));
  fireEvent.click(screen.getByRole('button', { name: '+10 min' }));
  fireEvent.click(screen.getByRole('button', { name: '+10 min' }));
  expect(await screen.findByText('50 min mais tarde')).toBeInTheDocument();
  expect(screen.getByRole('switch', { name: /Secret Wars.*16:50/ })).toBeChecked();
  expect(screen.getByRole('switch', { name: /Kumon.*fica às 17:00/ })).not.toBeChecked();
  fireEvent.click(await screen.findByRole('button', { name: /Levar junto.*Mais 2 paradas/ }));
  await waitFor(async () => expect(await times()).toMatchObject({ 'Tocar violão': '15:50', 'Ler Secret Wars': '16:50', Kumon: '17:00', Programar: '18:50' }));
});

it('na tela: "Agora" adianta, e "Só esta" deixa as outras', async () => {
  render(<App />);
  await open('Tocar violão');
  fireEvent.click(await screen.findByRole('button', { name: 'Agora' }));
  expect(await screen.findByText('2h mais cedo')).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: /Só esta/ }));
  await waitFor(async () => expect(await times()).toMatchObject({ 'Tocar violão': '13:00', 'Ler Secret Wars': '16:00' }));
});
