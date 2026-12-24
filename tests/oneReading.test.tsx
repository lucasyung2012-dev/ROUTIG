import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/data/db';
import { completeStop, createQuick, loadRouteDay, setDayMode } from '@/data/routeRepo';
import { loadHistory } from '@/data/historyRepo';
import { loadJournalMonth } from '@/data/journalRepo';
import { toggleDone } from '@/data/tasksRepo';
import { createHabit, setHabitLog } from '@/data/habitsRepo';
import { emptyHabitInput } from '@/domain/habits';
import { todayKey } from '@/domain/dates';
import type { QuickItem } from '@/domain/quickParse';

const T = todayKey();
const quick = (o: Partial<QuickItem>) => createQuick({ kind: 'task', title: 'Ler Hunger Games', icon: 'book', date: T, endDate: T, time: null, durationMin: 25, approx: false, repeat: [], hasDate: true, perWeek: null, chapters: null, steps: false, ...o });
const sheet = async () => {
  const d = (await loadJournalMonth(T.slice(0, 7), T)).days.find((x) => x.date === T)!;
  return { things: d.things.filter((x) => x.done).map((x) => [x.title, x.minutes]), count: d.count };
};

describe('o violão contou duas vezes', () => {
  beforeEach(async () => {
    await Promise.all(getDb().tables.map((t) => t.clear()));
    await setDayMode(T, 'free');
  });
  const play = (id: string) => completeStop({ key: `goal:${id}`, source: 'goal', refId: id, title: 'Tocar violão', from: '', icon: 'music', minutes: 30, at: null, approx: false, done: false, short: false }, T, 30);
  it('hábito marcado à mão e depois o objetivo do mesmo assunto é uma coisa só', async () => {
    const goal = await quick({ kind: 'goal', title: 'Tocar violão', icon: 'music', perWeek: 4 });
    const h = await createHabit({ ...emptyHabitInput(T), name: 'Tocar violão' });
    await setHabitLog(h.id, T, 1, '');
    await play(goal.id);
    expect(await loadHistory()).toMatchObject([{ source: 'goal', title: 'Tocar violão', minutes: 30 }]);
    expect(await sheet()).toEqual({ things: [['Tocar violão', 30]], count: 1 });
  });
  it('outro hábito do dia continua contando', async () => {
    const goal = await quick({ kind: 'goal', title: 'Tocar violão', icon: 'music', perWeek: 4 });
    const h = await createHabit({ ...emptyHabitInput(T), name: 'Beber água' });
    await setHabitLog(h.id, T, 1, '');
    await play(goal.id);
    expect((await sheet()).count).toBe(2);
  });
});

describe('"Ler Hunger Games" saiu duas vezes na folha, com um capítulo lido', () => {
  beforeEach(async () => {
    await Promise.all(getDb().tables.map((t) => t.clear()));
    await setDayMode(T, 'free');
  });
  const setup = async () => {
    const goal = await quick({ kind: 'goal', perWeek: 7 });
    const task = await quick({});
    return { goal: goal.id, task: task.id };
  };
  it('a tarefa que cumpre o objetivo aparece e conta uma vez', async () => {
    const { goal, task } = await setup();
    const stop = (await loadRouteDay(T, T, 1)).stops.find((s) => s.refId === task)!;
    await completeStop({ ...stop, goal: { id: goal, name: 'Ler Hunger Games' } as never }, T, 22);
    expect((await getDb().routeLogs.toArray()).find((l) => l.kind === 'done')).toMatchObject({ source: 'goal', of: `task:${task}` });
    expect(await sheet()).toEqual({ things: [['Ler Hunger Games', 22]], count: 1 });
    expect(await loadHistory()).toHaveLength(1);
  });
  it('feito pelo objetivo e depois marcado na lista de tarefas também é um só', async () => {
    const { goal, task } = await setup();
    await completeStop({ key: `goal:${goal}`, source: 'goal', refId: goal, title: 'Ler Hunger Games', from: '', icon: 'book', minutes: 25, at: null, approx: false, done: false, short: false }, T, 22);
    await toggleDone(task);
    expect((await sheet()).things).toEqual([['Ler Hunger Games', 22]]);
  });
  it('outra tarefa, ou a tarefa sem o objetivo feito, continua aparecendo', async () => {
    const { task } = await setup();
    const other = await quick({ title: 'Devolver o livro' });
    await toggleDone(task);
    await toggleDone(other.id);
    expect((await sheet()).things.map((x) => x[0]).sort()).toEqual(['Devolver o livro', 'Ler Hunger Games']);
  });
});
