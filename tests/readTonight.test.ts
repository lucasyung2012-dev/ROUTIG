import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/data/db';
import { createGoal } from '@/data/goalsRepo';
import { createHabit, updateHabit } from '@/data/habitsRepo';
import { completeStop, createQuick, loadRouteDay, renameStop, setDayMode, setGoalRoute, uncheckStop } from '@/data/routeRepo';
import { loadSteps, makeRoutine, toggleStep } from '@/data/routineRepo';
import { sameThing } from '@/domain/habitLink';
import { addDays, todayKey } from '@/domain/dates';
import { emptyGoalInput } from '@/domain/goals';
import { emptyHabitInput, habitInputOf } from '@/domain/habits';
import { routeOf } from '@/domain/route';

const T = todayKey();
const M = addDays(T, 1);
const quick = (over: object) => createQuick({ kind: 'task', title: 'Ler Hunger Games', icon: 'book', date: T, endDate: T, time: null, durationMin: 40, approx: false, repeat: [], hasDate: true, perWeek: null, chapters: null, steps: false, ...over } as never);

describe('ler o capítulo 7 à noite', () => {
  beforeEach(async () => {
    await Promise.all(getDb().tables.map((t) => t.clear()));
    await setDayMode(T, 'free');
    await setDayMode(M, 'free');
  });
  const book = async () => {
    const g = await createGoal(emptyGoalInput({ name: 'Ler Hunger Games até o final das férias', status: 'active' }));
    await setGoalRoute(g.id, { icon: 'book', kind: 'book', minutes: 40, perWeek: 7, books: [{ title: 'Hunger Games', chapters: 27, read: 6 }] });
    return g.id;
  };
  for (const name of ['Ler “The Hunger Games”', 'Ler "The Hunger Games" 1 capítulo por dia', 'Ler “The Hunger Games” antes de dormir', 'Ler Hunger Games antes de dormir', 'Ler Hunger Games 1 capítulo por dia'])
    for (const src of ['goal', 'task', 'event'] as const)
      it(`${src}: ${name}`, async () => {
        const id = await book();
        await createHabit(emptyHabitInput(T, { name }));
        if (src !== 'goal') await quick(src === 'event' ? { kind: 'event', time: '23:00' } : {});
        const s = (await loadRouteDay(T, T, 1)).stops.filter((x) => !x.done);
        await completeStop(s[0]!, T, 12);
        expect(routeOf((await getDb().goals.get(id))!).books[0]!.read).toBe(7);
        expect((await loadRouteDay(T, T, 1)).habits[0]!.done).toBe(true);
      });
  it('a parada feita diz qual capítulo foi', async () => {
    await book();
    await quick({});
    await completeStop((await loadRouteDay(T, T, 1)).stops[0]!, T, 12);
    expect((await loadRouteDay(T, T, 1)).stops.find((s) => s.done)).toMatchObject({ title: 'Ler Hunger Games', from: 'chapter:7' });
  });
  it.each(['task', 'event'])('"capítulo 7" de amanhã (%s), com o 7 já lido, pergunta e troca para o 8', async (kind) => {
    const id = await book();
    await quick({ kind, title: 'Ler Hunger games capítulo 7', date: M, endDate: M, time: kind === 'event' ? '21:00' : null });
    expect((await loadRouteDay(M, T, 1)).stops[0]!.old).toBeUndefined();
    const g = (await getDb().goals.get(id))!;
    await setGoalRoute(id, { ...routeOf(g), books: [{ title: 'Hunger Games', chapters: 27, read: 7 }] });
    const s = (await loadRouteDay(M, T, 1)).stops[0]!;
    expect(s.old).toEqual({ n: 7, next: 8, title: 'Ler Hunger games capítulo 8' });
    const undo = await renameStop(s, s.old!.title!);
    expect((await loadRouteDay(M, T, 1)).stops[0]).toMatchObject({ title: 'Ler Hunger games capítulo 8' });
    expect((await loadRouteDay(M, T, 1)).stops[0]!.old).toBeUndefined();
    await undo();
    expect((await loadRouteDay(M, T, 1)).stops[0]!.title).toBe('Ler Hunger games capítulo 7');
  });
  it('outro livro, ou não fazer, não marca o hábito', () => {
    expect(sameThing('Ler “The Hunger Games” antes de dormir', 'Ler Secret Wars', 'book')).toBe(false);
    expect(sameThing('Dormir antes das 23h', 'Ler Hunger Games', 'book')).toBe(false);
    expect(sameThing('Tocar violão de manhã', 'Tocar violão', 'music')).toBe(true);
  });
});

describe('rotina', () => {
  beforeEach(async () => {
    await Promise.all(getDb().tables.map((t) => t.clear()));
    await setDayMode(T, 'free');
  });
  const night = () => quick({ title: 'Preparar para dormir', icon: 'habit', time: '22:00', durationMin: 30, inside: ['Tomar banho', 'Escovar o dente'] });
  it('a tarefa com passos vira rotina, aparece na rota, e os passos valem só para o dia', async () => {
    const { id } = await night();
    const { habit } = await makeRoutine(id);
    const s = (await loadRouteDay(T, T, 1)).stops;
    expect(s).toMatchObject([{ source: 'habit', title: 'Preparar para dormir', at: 1320, inside: [{ text: 'Tomar banho', done: false }, { text: 'Escovar o dente', done: false }] }]);
    expect(await toggleStep(s[0]!, s[0]!.inside![0]!.id, T)).toBe(false);
    expect(await loadSteps(M)).toEqual({});
    expect(await toggleStep(s[0]!, s[0]!.inside![1]!.id, T)).toBe(true);
    await completeStop(s[0]!, T, 0);
    const after = await loadRouteDay(T, T, 1);
    expect(after.stops).toMatchObject([{ done: true, inside: [{ done: true }, { done: true }] }]);
    expect(after.habits.find((h) => h.id === habit.id)).toMatchObject({ done: true, routine: true });
    await uncheckStop(after.stops[0]!, T);
    expect((await loadRouteDay(T, T, 1)).stops).toMatchObject([{ done: false }]);
  });
  it('já feita hoje, a rotina começa amanhã e a tarefa continua feita', async () => {
    const { id } = await night();
    await completeStop((await loadRouteDay(T, T, 1)).stops[0]!, T, 0);
    const { habit, undo } = await makeRoutine(id);
    expect(habit.startDate).toBe(M);
    expect((await loadRouteDay(T, T, 1)).stops).toMatchObject([{ source: 'task', done: true, inside: [{ text: 'Tomar banho' }, {}] }]);
    await undo();
    expect((await getDb().tasks.get(id))!.deletedAt).toBeNull();
  });
  it('mudar o hábito não perde os passos', async () => {
    const { habit } = await makeRoutine((await night()).id);
    await updateHabit(habit.id, { ...habitInputOf(habit), color: '#112233' });
    expect((await getDb().habits.get(habit.id))!.steps).toHaveLength(2);
  });
});
