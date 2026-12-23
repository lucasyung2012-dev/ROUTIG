import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createQuick, loadRouteDay } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { setStopTime, takesTime } from '@/data/stopTimeRepo';
import { addDays, todayKey } from '@/domain/dates';
import { toggleDone } from '@/data/tasksRepo';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';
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
  expect(await screen.findByRole('button', { name: 'Deixar às 14:10' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Pôr às 15:00' }));
  await waitFor(async () => expect(await at('Comprar pão')).toEqual(['15:00']));
});

const eventTimes = async (day: string) => (await getDb().events.toArray()).filter((e) => !e.deletedAt).flatMap((e) => occurrencesInRange(e, day, day)).map((o) => o.startTime);

it('compromisso, sempre: muda hoje e os próximos, não o que passou, e desfaz', async () => {
  await add('Kumon toda quarta das 14h às 15h');
  const e = (await getDb().events.toArray())[0]!;
  await getDb().events.put({ ...e, start: addDays(T(), -14), endDate: addDays(T(), -14) });
  const undo = await setStopTime((await find('Kumon'))[0]!, T(), '16:00', true);
  expect(await at('Kumon')).toEqual(['16:00']);
  expect([await eventTimes(addDays(T(), -7)), await eventTimes(addDays(T(), 7))]).toEqual([['14:00'], ['16:00']]);
  await undo();
  expect([await eventTimes(T()), await eventTimes(addDays(T(), 7))]).toEqual([['14:00'], ['14:00']]);
});

it('compromisso: "só hoje" e depois "sempre" vale a de sempre hoje também', async () => {
  await add('Kumon toda quarta das 14h às 15h');
  await setStopTime((await find('Kumon'))[0]!, T(), '16:00');
  await setStopTime((await find('Kumon'))[0]!, T(), '17:00', true);
  expect([await eventTimes(T()), await eventTimes(addDays(T(), 7))]).toEqual([['17:00'], ['17:00']]);
});

const daily = async () => (await getDb().tasks.toArray()).find((x) => x.recurrence)!;
const addDaily = async () => {
  await add('regar as plantas hoje');
  const x = (await getDb().tasks.toArray())[0]!;
  await getDb().tasks.put({ ...x, dueTime: '14:00', recurrence: { freq: 'daily', interval: 1, weekdays: [], pauses: [], exceptions: [], until: null } });
};

it('tarefa: só hoje volta para a hora de sempre na próxima vez', async () => {
  await addDaily();
  await setStopTime((await find('Regar as plantas'))[0]!, T(), '16:00');
  await setStopTime((await find('Regar as plantas'))[0]!, T(), '18:00');
  expect(await at('Regar as plantas')).toEqual(['18:00']);
  await toggleDone((await daily()).id);
  const x = await daily();
  expect([x.dueDate, x.dueTime, x.once]).toEqual([addDays(T(), 1), '14:00', null]);
});

it('tarefa: sempre fica com a hora nova, e desfazer volta', async () => {
  await addDaily();
  const undo = await setStopTime((await find('Regar as plantas'))[0]!, T(), '16:00', true);
  await undo();
  expect((await daily()).dueTime).toBe('14:00');
  await setStopTime((await find('Regar as plantas'))[0]!, T(), '16:00', true);
  await toggleDone((await daily()).id);
  expect((await daily()).dueTime).toBe('16:00');
});

it('na tela: o que se repete pergunta se é só hoje ou sempre', async () => {
  await add('Kumon toda quarta das 14h às 15h');
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Opções de Kumon' }, { timeout: 5000 }))[0]!);
  fireEvent.change(await screen.findByLabelText('Hora de Kumon'), { target: { value: '16:00' } });
  expect(await screen.findByRole('button', { name: /Só hoje.*Depois volta para 14:00/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Guardar 16:00' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Sempre/ }));
  await waitFor(async () => expect(await eventTimes(addDays(T(), 7))).toEqual(['16:00']));
});

it('no "+": entende "sempre" e "só hoje"', () => {
  const act = (s: string) => takeActs(spokenFix(s).text, T()).acts;
  expect(act('muda a hora do Kumon pra 5 sempre')).toMatchObject([{ type: 'move', q: 'Kumon', time: '17:00', always: true }]);
  expect(act('muda o Kumon de toda quarta pra 5 da tarde')).toMatchObject([{ type: 'move', always: true }]);
  const only = act('muda o Kumon pra 5 só hoje');
  expect(only).toMatchObject([{ type: 'move', q: 'Kumon', date: T(), time: '17:00' }]);
  expect(only[0]).not.toHaveProperty('always');
});

it('no "+": o cartão deixa escolher sempre', async () => {
  await add('Kumon toda quarta das 14h às 15h');
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: /Adicionar/ }, { timeout: 5000 }))[0]!);
  const box = (await screen.findByRole('dialog')).querySelector('textarea')!;
  fireEvent.change(box, { target: { value: 'muda a hora do Kumon pra 5' } });
  expect(await screen.findByRole('radio', { name: 'Só hoje' })).toBeChecked();
  fireEvent.click(screen.getByRole('radio', { name: 'Sempre' }));
  expect(screen.getByRole('radio', { name: 'Sempre' })).toBeChecked();
});
