import { beforeEach, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createEvent } from '@/data/eventsRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { createTask } from '@/data/tasksRepo';
import { addDays, formatDateKey, parseDateKey, todayKey } from '@/domain/dates';
import { emptyEventInput, type EventInput } from '@/domain/events';
import { emptyTaskInput } from '@/domain/tasks';

const LONG = 60_000;
const today = todayKey();
const on = (n: number) => addDays(today, n);
beforeEach(async () => {
  localStorage.clear();
  Element.prototype.scrollIntoView = () => undefined;
  setDbForTests(new RoutigDB(`t-acts-${Math.random()}`));
  const s = await loadSettings();
  await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
});

const event = (title: string, n: number, more: Partial<EventInput> = {}) => createEvent(emptyEventInput({ title, start: on(n), endDate: on(n), startTime: '10:00', allDay: false, ...more }));
const weekly = (title: string, n: number) => event(title, n, { recurrence: { freq: 'weekly', interval: 1, weekdays: [parseDateKey(on(n)).getDay()], until: null, exceptions: [], pauses: [] } });
const say = async (text: string) => {
  location.hash = '#/tasks';
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 20_000 }))[0]!);
  const box = (await screen.findByRole('dialog')).querySelector('textarea')!;
  fireEvent.change(box, { target: { value: text } });
  await act(() => new Promise((r) => setTimeout(r, 300)));
  return box;
};
const button = (name: string | RegExp) => within(screen.getByRole('dialog')).queryByRole('button', { name });
const SAVES = /^(?:Guardar|Apagar|Mudar|Guardar e apagar|Guardar e mudar|Guardar, mudar e apagar|Mudar e apagar|Colocar na rota)$/;
const which = () => screen.findByRole('group', { name: 'Qual deles?' });
const marked = (box: HTMLElement) => within(box).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true');
const alive = async () => (await getDb().events.toArray()).filter((e) => !e.deletedAt).map((e) => e.title).sort();

it('"cancela a prova" com duas provas: nada vem marcado, não dá para apagar antes de escolher, e sai só a escolhida', async () => {
  await event('Prova de matemática', 3);
  await event('Prova de história', 5);
  await say('cancela a prova');
  const box = await which();
  expect(marked(box)).toHaveLength(0);
  expect(button(SAVES)).toBeNull();
  // O atalho do teclado também não apaga.
  fireEvent.keyDown(screen.getByRole('dialog').querySelector('textarea')!, { key: 'Enter', ctrlKey: true });
  await act(() => new Promise((r) => setTimeout(r, 200)));
  expect(await alive()).toHaveLength(2);
  fireEvent.click(within(await which()).getByRole('button', { name: /história/ }));
  await screen.findByRole('button', { name: 'Apagar' });
  // Apagou a frase e disse de novo: a escolha antiga não volta marcada. Continuar a frase mantém.
  const field = screen.getByRole('dialog').querySelector('textarea')!;
  fireEvent.change(field, { target: { value: 'marca teatro' } });
  fireEvent.change(field, { target: { value: 'cancela a prova' } });
  expect(marked(await which())).toHaveLength(0);
  fireEvent.click(within(await which()).getByRole('button', { name: /história/ }));
  fireEvent.change(field, { target: { value: 'cancela a prova\n' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Apagar' }));
  await waitFor(async () => expect(await alive()).toEqual(['Prova de matemática']));
}, LONG);

it('dois dentistas em dias diferentes, para apagar, mudar, renomear ou lembrar: pergunta qual', async () => {
  await event('Dentista', 3);
  await event('Dentista', 9);
  const box = await say('desmarca o dentista');
  for (const text of ['desmarca o dentista', 'muda o dentista para as 15h', 'muda o nome do dentista para ortodontista', 'me avisa do dentista 1 hora antes']) {
    fireEvent.change(box, { target: { value: text } });
    await act(() => new Promise((r) => setTimeout(r, 200)));
    expect(marked(await which()), text).toHaveLength(0);
    expect(button(SAVES), text).toBeNull();
  }
}, LONG);

it('o Kumon que se repete, em dois dias da semana: a próxima vez continua marcada', async () => {
  await weekly('Kumon', 2);
  await weekly('Kumon', 4);
  await say('cancela o Kumon');
  const box = await which();
  const all = within(box).getAllByRole('button');
  expect(marked(box)).toEqual([all[0]]);
  expect(button('Apagar')).not.toBeNull();
}, LONG);

it('com algo novo na mesma frase, guardar sem escolher leva à pergunta e não guarda nem apaga nada', async () => {
  await event('Cinema', 3);
  await event('Cinema', 6);
  await say('cancela o cinema e marca teatro');
  fireEvent.click(await screen.findByRole('button', { name: 'Colocar na rota' }));
  await act(() => new Promise((r) => setTimeout(r, 300)));
  expect(await alive()).toEqual(['Cinema', 'Cinema']);
  expect(await getDb().tasks.count()).toBe(0);
  fireEvent.click(within(await which()).getAllByRole('button')[1]!);
  fireEvent.click(await screen.findByRole('button', { name: 'Guardar e apagar' }));
  await waitFor(async () => expect(await alive()).toEqual(['Cinema']));
  expect((await getDb().events.toArray()).find((e) => !e.deletedAt)!.start).toBe(on(3));
  await waitFor(async () => expect((await getDb().tasks.toArray()).map((x) => x.title)).toEqual(['Teatro']));
}, LONG);

it('o botão diz quando vai mudar e quando vai apagar', async () => {
  await event('Cinema', 3);
  await event('Dentista', 4);
  const box = await say('cancela o cinema');
  for (const [text, label] of [
    ['cancela o cinema', 'Apagar'],
    ['cancela o cinema e marca teatro', 'Guardar e apagar'],
    ['muda o dentista para as 15h\nmarca teatro', 'Guardar e mudar'],
    ['muda o dentista para as 15h\ncancela o cinema', 'Mudar e apagar'],
    ['muda o dentista para as 15h\ncancela o cinema\nmarca teatro', 'Guardar, mudar e apagar'],
    ['marca teatro', 'Colocar na rota'],
  ] as const) {
    fireEvent.change(box, { target: { value: text } });
    expect(await screen.findByRole('button', { name: label }), text).toBeTruthy();
  }
}, LONG);

it('"minha prova vai ser sexta" com uma prova marcada: "É outra" cria a nova e não mexe na que existe', async () => {
  const old = await event('Prova de matemática', 12);
  await say('minha prova vai ser amanhã');
  expect(button('Mudar')).not.toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: 'É outra, adicionar' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Colocar na rota' }));
  await waitFor(async () => {
    const all = [...(await getDb().events.toArray()).map((e) => [e.title, e.start]), ...(await getDb().tasks.toArray()).map((x) => [x.title, x.dueDate])];
    expect(all).toContainEqual(['Prova', on(1)]);
  });
  expect((await getDb().events.get(old.id))!.start).toBe(on(12));
}, LONG);

it('"adia o dentista": pergunta para quando, e só muda depois do toque e do botão', async () => {
  const e = await event('Dentista', 0);
  await say('adia o dentista');
  const box = await screen.findByRole('group', { name: 'Pra quando?' });
  expect(button(SAVES)).toBeNull();
  expect(within(box).getByRole('button', { name: 'Amanhã' })).toBeTruthy();
  fireEvent.click(within(box).getByRole('button', { name: 'Depois de amanhã' }));
  await screen.findByRole('button', { name: 'Mudar' });
  // Mudou de ideia: outro dia qualquer.
  fireEvent.change(screen.getByLabelText('Outro dia'), { target: { value: on(20) } });
  expect((await getDb().events.get(e.id))!.start).toBe(today);
  fireEvent.click(await screen.findByRole('button', { name: 'Mudar' }));
  await waitFor(async () => expect((await getDb().events.get(e.id))!.start).toBe(on(20)));
}, LONG);

it('"adia o dentista" com dois: primeiro qual, depois para quando; "quando é o dentista?" só responde', async () => {
  await event('Dentista', 3);
  await event('Dentista', 9);
  const box = await say('adia o dentista');
  expect(screen.queryByRole('group', { name: 'Pra quando?' })).toBeNull();
  fireEvent.click(within(await which()).getAllByRole('button')[1]!);
  const ask = await screen.findByRole('group', { name: 'Pra quando?' });
  // Os dias oferecidos vêm depois do que foi escolhido.
  const ten = formatDateKey(on(10), 'pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  expect(within(ask).getAllByRole('button')[0]!.textContent!.toLowerCase()).toBe(ten.toLowerCase());
  fireEvent.change(box, { target: { value: 'quando é o dentista?' } });
  await waitFor(() => expect(screen.queryByRole('group', { name: 'Pra quando?' })).toBeNull());
  expect(button(SAVES)).toBeNull();
}, LONG);

it('"apaga minhas tarefas de hoje" lista só tarefas', async () => {
  await event('Dentista', 0);
  const box = await say('apaga minhas tarefas de hoje');
  await screen.findByText('Nenhuma tarefa marcada neste dia.');
  expect(button(SAVES)).toBeNull();
  await act(async () => void (await createTask(emptyTaskInput({ title: 'Arrumar a mochila', dueDate: today }))));
  const list = screen.getByRole('list', { name: 'O que eu entendi' });
  await within(list).findByText('Arrumar a mochila');
  expect(within(list).queryByText('Dentista')).toBeNull();
  fireEvent.change(box, { target: { value: 'apaga tudo de hoje' } });
  await waitFor(() => expect(within(screen.getByRole('list', { name: 'O que eu entendi' })).getByText('Dentista')).toBeTruthy());
}, LONG);

it('"não", "hmm", "espera", "???": uma linha curta, e nada para guardar', async () => {
  const box = await say('não');
  for (const text of ['não', 'hmm', 'espera', '???']) {
    fireEvent.change(box, { target: { value: text } });
    expect(await screen.findByText('Pode falar. Estou ouvindo.'), text).toBeTruthy();
    expect(button(SAVES), text).toBeNull();
  }
  fireEvent.change(box, { target: { value: '' } });
  await waitFor(() => expect(screen.queryByText('Pode falar. Estou ouvindo.')).toBeNull());
}, LONG);
