import { beforeEach, describe, expect, it } from 'vitest';
import { guessLeft, loadClosePrefs, saveClosePrefs, settle } from '@/data/closeDayRepo';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createGoal } from '@/data/goalsRepo';
import { createItem } from '@/data/libraryRepo';
import { completeStop, loadRouteDay, setGoalRoute, uncheckStop } from '@/data/routeRepo';
import { createTask } from '@/data/tasksRepo';
import { addDays, todayKey } from '@/domain/dates';
import { emptyGoalInput } from '@/domain/goals';
import { matchGoal } from '@/domain/habitLink';
import { moodTotals } from '@/domain/moods';
import { linksOf, shelfBook } from '@/domain/shelf';
import { emptyTaskInput } from '@/domain/tasks';

const T = todayKey();
beforeEach(() => setDbForTests(new RoutigDB(`test-shelf-${Math.random().toString(36).slice(2)}`)));
const book = (title: string) => createItem({ kind: 'book', title, author: '', url: '', folder: '', category: '', tags: [], collectionIds: [], favorite: false, readStatus: 'reading', notes: '' });
const stop = async (title: string) => (await loadRouteDay(T, T, 1, undefined, 12)).stops.find((s) => s.title === title)!;
const reads = async (id: string) => (await getDb().libraryItems.get(id))!.readLog;

describe('o que cada coisa marca', () => {
  it('"Ler Secret Wars" marca o livro sem capítulos, e desmarcar devolve', async () => {
    const b = await book('Secret Wars');
    await createTask(emptyTaskInput({ title: 'Ler Secret Wars', dueDate: T }));
    const before = await reads(b.id);
    await completeStop(await stop('Ler Secret Wars'), T);
    expect(Object.keys((await reads(b.id)) ?? {})).toHaveLength(1);
    await uncheckStop(await stop('Ler Secret Wars'), T);
    expect(Object.keys((await reads(b.id)) ?? {})).toHaveLength(Object.keys(before ?? {}).length);
    const undo = await completeStop(await stop('Ler Secret Wars'), T);
    await undo();
    expect(Object.keys((await reads(b.id)) ?? {})).toHaveLength(0);
  });
  it('acha o objetivo, o hábito e o livro ao mesmo tempo', async () => {
    const b = await book('The Hunger Games');
    const g = await createGoal({ ...emptyGoalInput(), name: 'Ler Hunger Games' });
    await setGoalRoute(g.id, { icon: 'book', kind: 'rhythm', minutes: 20, perWeek: 7, books: [] });
    const goals = await getDb().goals.toArray();
    const habits = [{ id: 'h1', name: 'Ler' }, { id: 'h2', name: 'Correr' }];
    const l = linksOf({ title: 'Ler Hunger Games', icon: 'book', source: 'task' }, { goals, habits, items: [(await getDb().libraryItems.get(b.id))!] });
    expect([l.goal?.id, l.habits.map((h) => h.id), l.book?.id]).toEqual([g.id, ['h1'], b.id]);
    expect(shelfBook([(await getDb().libraryItems.get(b.id))!], 'Comprar pão', 'book')).toBeUndefined();
  });
  it('"Estudar alemão" conta para "Chegar no A1 de alemão"', async () => {
    const g = await createGoal({ ...emptyGoalInput(), name: 'Chegar no A1 de alemão' });
    await setGoalRoute(g.id, { icon: 'language', kind: 'rhythm', minutes: 20, perWeek: 5, books: [] });
    expect(matchGoal(await getDb().goals.toArray(), 'Estudar alemão', 'language')?.id).toBe(g.id);
  });
});

describe('fechar o dia do jeito da pessoa', () => {
  it('guarda a escolha, e "ainda hoje" não mexe em nada', async () => {
    expect(await loadClosePrefs()).toEqual({ rest: 'next', hour: 20 });
    await saveClosePrefs({ rest: 'stay', hour: 0 });
    expect(await loadClosePrefs()).toEqual({ rest: 'stay', hour: 0 });
    await createTask(emptyTaskInput({ title: 'Lavar a louça', dueDate: T }));
    const s = await stop('Lavar a louça');
    expect([guessLeft(s, 'stay'), guessLeft(s, 'ask'), guessLeft(s)]).toEqual(['stay', null, 'next']);
    await settle(s, 'stay', T, addDays(T, 1));
    expect(await stop('Lavar a louça')).toMatchObject({ done: false });
  });
});

it('o humor do mês conta cada humor uma vez por dia', () => {
  const feel = (...moods: string[]) => ({ mood: null, feels: [{ id: moods.join(), moods }] }) as never;
  const twice = { mood: null, feels: [{ id: 'a', moods: ['happy'] }, { id: 'b', moods: ['happy', 'tired'] }] } as never;
  const n = moodTotals([twice, feel('happy'), null]);
  expect(n[0]).toEqual({ mood: 'happy', days: 2 });
  expect(n[1]).toEqual({ mood: 'tired', days: 1 });
});
