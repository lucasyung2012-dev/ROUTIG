import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { completeStop, createQuick, loadRouteDay, setExtraStop, skipStop, uncheckStop } from '@/data/routeRepo';
import { loadJournalDay } from '@/data/journalRepo';
import { createTask } from '@/data/tasksRepo';
import { createGoal } from '@/data/goalsRepo';
import { emptyGoalInput } from '@/domain/goals';
import { emptyTaskInput } from '@/domain/tasks';
import { todayKey } from '@/domain/dates';
import { chaptersOf, goalFor } from '@/domain/habitLink';
import { parseAll } from '@/domain/dayTalk';
import { routeOf } from '@/domain/route';

const T = todayKey();
const make = async (s: string) => createQuick(parseAll(s, T).plans[0]!);
const day = () => loadRouteDay(T, T, 0, 'free', 15);
const goals = () => getDb().goals.toArray();
beforeEach(() => setDbForTests(new RoutigDB(`t-evgoal-${Math.random()}`)));

describe('compromisso que já é o objetivo', () => {
  it('"ler às 21h" entra no lugar do livro, avança um capítulo e desmarcar devolve', async () => {
    const g = await make('ler Hunger Games, 27 capítulos');
    await make('ler às 21h');
    const d = await day();
    expect(d.stops.map((s) => [s.source, s.goal?.id, s.from])).toEqual([['event', g.id, 'chapter:1']]);
    expect(d.spare).toEqual([]);
    await completeStop(d.stops[0]!, T);
    const after = await day();
    expect(after.stops.map((s) => [s.source, s.refId, s.done])).toEqual([['goal', g.id, true]]);
    expect(routeOf((await goals())[0]!).books[0]!.read).toBe(1);
    await uncheckStop(after.stops[0]!, T);
    expect((await day()).stops.map((s) => [s.source, s.done])).toEqual([['event', false]]);
    expect(routeOf((await goals())[0]!).books[0]!.read).toBe(0);
  });
  it('desfazer logo depois também devolve o capítulo', async () => {
    await make('ler Hunger Games, 27 capítulos');
    await make('ler às 21h');
    const undo = await completeStop((await day()).stops[0]!, T);
    await undo();
    expect(routeOf((await goals())[0]!).books[0]!.read).toBe(0);
    expect((await day()).stops.map((s) => s.source)).toEqual(['event']);
  });
  it('objetivo já feito hoje não conta duas vezes; "hoje não" devolve a parada do objetivo', async () => {
    const g = await make('tocar violão 4 vezes por semana');
    await make('tocar violão às 17h');
    const d = await day();
    expect(d.stops).toHaveLength(1);
    const undo = await skipStop(d.stops[0]!, T);
    expect((await day()).stops.map((s) => s.source)).toEqual(['goal']);
    await completeStop((await day()).stops[0]!, T);
    await undo();
    const event = (await day()).stops.find((s) => !s.done)!;
    expect(event.goal).toBeUndefined();
    await completeStop({ ...event, goal: { id: g.id, name: 'x' } }, T);
    expect(await getDb().routeLogs.filter((l) => l.source === 'goal' && l.kind === 'done' && !l.deletedAt).count()).toBe(1);
  });
  it('tarefa do mesmo assunto: conclui a tarefa e o objetivo, e desmarcar reabre', async () => {
    await make('tocar violão 4 vezes por semana');
    await createTask(emptyTaskInput({ title: 'Tocar violão', dueDate: T }));
    const stop = (await day()).stops.find((s) => s.source === 'task')!;
    expect(stop.goal).toBeDefined();
    await completeStop(stop, T);
    const d = await day();
    expect(d.stops.map((s) => [s.source, s.done])).toEqual([['goal', true]]);
    await uncheckStop(d.stops[0]!, T);
    expect((await day()).stops.map((s) => [s.source, s.done])).toEqual([['task', false]]);
  });
  it('objetivo com o prazo no nome, já posto a mais no dia: aparece uma vez só', async () => {
    const g = await createGoal(emptyGoalInput({ name: 'Ler Hunger Games até o final das férias', area: 'learning', type: 'qualitative', status: 'active' }));
    await setExtraStop(g.id, T, true);
    await make('ler o livro Hunger games das 21h10 às 21h50');
    expect((await day()).stops.map((s) => [s.source, s.goal?.id, s.minutes])).toEqual([['event', g.id, 40]]);
  });
  it('só liga o que é mesmo a mesma coisa', async () => {
    await make('fazer Kumon todo dia');
    await make('estudar alemão 3 vezes por semana');
    await make('ler Hunger Games, 27 capítulos');
    const all = await goals();
    const of = (x: string, icon: Parameters<typeof goalFor>[2]) => goalFor(all, x, icon)?.name;
    expect(of('Kumon', 'study')).toMatch(/Kumon/);
    expect(of('Prova de alemão', 'study')).toBeUndefined();
    expect(of('Comprar livro de alemão', 'shop' as never)).toBeUndefined();
    expect(of('Dentista', 'health' as never)).toBeUndefined();
    const book = all.find((g) => /Hunger/.test(g.name))!;
    expect([chaptersOf(book, 'Ler')!.count, chaptersOf(book, 'Ler 3 capítulos')!.count, chaptersOf(book, 'Ler até o capítulo 5')!.count, chaptersOf(book, 'Ler 99 capítulos')!.count]).toEqual([1, 3, 5, 27]);
  });
});

it('no "+", o que já aconteceu deixa corrigir o nome e a hora', async () => {
  localStorage.clear();
  const s = await loadSettings();
  await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
  location.hash = '#/';
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 5000 }))[0]!);
  const box = within(await screen.findByRole('dialog'));
  fireEvent.change(box.getAllByRole('textbox')[0]!, { target: { value: 'acordei meio-dia, almocei às 14h, toquei violão' } });
  const name = await box.findByLabelText('Nome de Toquei violão');
  fireEvent.change(box.getByLabelText('Começo de Almocei'), { target: { value: '13:20' } });
  fireEvent.change(name, { target: { value: 'Toquei teclado' } });
  fireEvent.blur(name);
  fireEvent.change(await box.findByLabelText('Começo de Toquei teclado'), { target: { value: '16:10' } });
  fireEvent.click(box.getByRole('button', { name: 'Guardar no caderno' }));
  await screen.findByText('Está no caderno!');
  expect((await loadJournalDay(T))!.lines!.map((l) => [l.text, l.at])).toEqual([['Almocei', 800], ['Toquei teclado', 970]]);
}, 15000);
