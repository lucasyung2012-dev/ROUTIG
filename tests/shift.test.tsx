import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RoutigDB, setDbForTests } from '@/data/db';
import { createQuick, loadRouteDay } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { setStopTimes } from '@/data/stopTimeRepo';
import { todayKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';
import { laterThan, shifted, startable, stays } from '@/domain/shift';
import { App } from '@/App';
import { readShift } from '@/domain/shiftTalk';
import { everyday as dictate } from '@/domain/dictateDay';
import { takeActs } from '@/domain/talkAct';
import { startGap } from '@/features/today/StartShift';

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
  expect(['Jantar na vó', 'Ver filme com meu pai', 'Almoçar na casa da tia', 'Jantar', 'Comprar presente da mãe'].map(stays)).toEqual([true, true, true, false, false]);
  expect(['Tocar violão', 'Ler Secret Wars', 'Kumon', 'Ir na academia', 'Jantar na vó', 'Estudar com meu pai'].map(startable)).toEqual([true, true, false, false, false, false]);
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

it('"+": entende o atraso dito de vários jeitos', () => {
  for (const [x, by] of [['adia tudo em 50 minutos', 50], ['adia o resto do dia em meia hora', 30], ['tô atrasado meia hora', 30], ['estou 30 minutos atrasada', 30], ['me atrasei 40 minutos', 40], ['empurra tudo 1h30', 90], ['atrasa tudo em uma hora e meia', 90], ['adianta as próximas 30 minutos', -30], ['meu dia atrasou 1 hora', 60]] as const) expect(readShift(x), x).toEqual({ q: '', by });
  expect(readShift('adia tudo de amanhã em 1 hora')).toEqual({ q: '', by: 60, tomorrow: true });
  expect(readShift('adia o violão em 50 minutos e as próximas também')).toEqual({ q: 'violão', by: 50 });
  expect(readShift('adianta o violão pra agora')).toEqual({ q: 'violão', by: null, alone: true });
  for (const x of ['tô atrasado com a lição de casa', 'adia o violão em 50 minutos', 'adiantar a lição de casa', 'passa a roupa pra amanhã']) expect(readShift(x), x).toBeNull();
  expect(readShift('tô atrasado pro Kumon')).toEqual({ q: 'Kumon', by: 10 });
  expect(readShift('tô 20 minutos atrasado pra aula de violão')).toEqual({ q: 'aula de violão', by: 20 });
  expect(readShift('adia tudo pra amanhã')).toEqual({ q: '', by: null, to: 'amanhã' });
  expect(readShift('joga o que sobrou pra sábado')).toEqual({ q: '', by: null, to: 'sábado' });
  const f = takeActs(dictate('foco de 25 minutos no Kumon e depois ler', new Date()), T());
  expect([f.acts, f.rest]).toMatchObject([[{ type: 'focus', about: 'Kumon', minutes: 25 }], 'ler']);
});

const say = async (x: string) => {
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 5000 }))[0]!);
  fireEvent.change(await screen.findByRole('textbox', { name: 'O que vem aí?' }), { target: { value: x } });
};

it('"+": "adia tudo em 50 minutos" mostra as horas novas, deixa o Kumon e desfaz', async () => {
  await say('adia tudo em 50 minutos');
  expect(await screen.findByRole('switch', { name: /Kumon/ })).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Adiar 3 paradas' }));
  await waitFor(async () => expect(await times()).toMatchObject({ 'Tocar violão': '15:50', 'Ler Secret Wars': '16:50', Kumon: '17:00', Programar: '18:50' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
  await waitFor(async () => expect(await times()).toMatchObject({ 'Tocar violão': '15:00', Programar: '18:00' }));
});

it('"+": "adianta o violão pra agora" mexe só nele, e guarda o resto do que foi dito', async () => {
  await say('adianta o violão pra agora');
  fireEvent.click(await screen.findByRole('button', { name: 'Adiantar 1 parada' }));
  await waitFor(async () => expect(await times()).toMatchObject({ 'Tocar violão': '13:00', 'Ler Secret Wars': '16:00' }));
});

it('começar fora da hora: adiantado sempre pergunta; atrasado, só se atropela a próxima', async () => {
  const all = await route();
  const v = { ...all.find((s) => s.title === 'Tocar violão')!, minutes: 30 };
  expect([startGap(v, all, 780), startGap(v, all, 895), startGap(v, all, 915), startGap(v, all, 940)]).toEqual([-120, 0, 0, 40]);
  render(<App />);
  const row = await waitFor(() => {
    const li = screen.getAllByText('Tocar violão').map((x) => x.closest('li[data-stop]')).find(Boolean);
    expect(li).toBeTruthy();
    return li as HTMLElement;
  }, { timeout: 3000 });
  if (!within(row).queryByRole('button', { name: /^Começar/ })) fireEvent.click(within(row).getByText('Tocar violão'));
  fireEvent.click(await within(row).findByRole('button', { name: /^Começar/ }));
  expect(await screen.findByText('Você começou 2h antes')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Adiantar 2 paradas' }));
  await waitFor(async () => expect(await times()).toMatchObject({ 'Ler Secret Wars': '14:00', Kumon: '17:00', Programar: '16:00' }));
});

it('"+": "adia tudo pra amanhã" leva o que falta na mesma hora, deixa o Kumon e desfaz', async () => {
  await say('adia tudo pra amanhã');
  expect(await screen.findByRole('switch', { name: /Kumon/ })).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Passar 3 paradas' }));
  await waitFor(async () => expect(Object.keys(await times())).toEqual(['Kumon']));
  const next = (await loadRouteDay('2026-12-24', T(), 1)).stops.filter((s) => s.at !== null).map((s) => [s.title, fromMinutes(s.at!)]);
  expect(next).toEqual(expect.arrayContaining([['Tocar violão', '15:00'], ['Programar', '18:00']]));
  fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
  await waitFor(async () => expect(await times()).toMatchObject({ 'Tocar violão': '15:00', Programar: '18:00' }));
});
