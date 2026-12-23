import { beforeEach, describe, expect, it } from 'vitest';
import { closingDay, guessLeft, leftovers, settle } from '@/data/closeDayRepo';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createEvent } from '@/data/eventsRepo';
import { createGoal } from '@/data/goalsRepo';
import { completeStop, loadRouteDay, loadSchoolWeek, setGoalRoute } from '@/data/routeRepo';
import { createTask } from '@/data/tasksRepo';
import { addDays, todayKey } from '@/domain/dates';
import { emptyEventInput } from '@/domain/events';
import { emptyGoalInput } from '@/domain/goals';
import { schoolWeek } from '@/domain/schoolWeek';
import { emptyTaskInput } from '@/domain/tasks';

const T = todayKey();
const N = addDays(T, 1);
beforeEach(() => setDbForTests(new RoutigDB(`test-close-${Math.random().toString(36).slice(2)}`)));
const titles = async (d: string) => (await loadRouteDay(d, d, 1, undefined, 12)).stops.map((s) => [s.title, s.done]);
const left = async () => leftovers((await loadRouteDay(T, T, 1, undefined, 21)).stops);

describe('fechar o dia', () => {
  it('a tarefa vai para amanhã, conta como feita ou fica sem dia', async () => {
    for (const title of ['Lavar a louça', 'Regar a planta', 'Trocar a lâmpada', 'Dormir']) await createTask(emptyTaskInput({ title, dueDate: T }));
    const all = await left();
    expect(all.map((s) => [s.title, guessLeft(s)])).toEqual(expect.arrayContaining([['Lavar a louça', 'next'], ['Regar a planta', 'next'], ['Trocar a lâmpada', 'next']]));
    expect(all).toHaveLength(3);
    const by = (x: string) => all.find((s) => s.title === x)!;
    await settle(by('Lavar a louça'), 'next', T, N);
    await settle(by('Regar a planta'), 'done', T, N);
    await settle(by('Trocar a lâmpada'), 'drop', T, N);
    expect(await left()).toEqual([]);
    expect((await getDb().tasks.toArray()).find((t) => t.title === 'Trocar a lâmpada')!.dueDate).toBeNull();
    expect(await titles(N)).toContainEqual(['Lavar a louça', false]);
    expect((await titles(T)).find(([x]) => x === 'Regar a planta')).toEqual(['Regar a planta', true]);
  });
  it('o compromisso só muda se a pessoa disser', async () => {
    await createEvent({ ...emptyEventInput({ start: T, endDate: T }), title: 'Dentista', allDay: false, startTime: '10:00' });
    const [s] = await left();
    expect(guessLeft(s!)).toBeNull();
    await settle(s!, 'next', T, N);
    expect(await getDb().events.toArray()).toMatchObject([{ start: N, endDate: N, startTime: '10:00' }]);
  });
  it('o objetivo que ficou entra amanhã, sem mexer na rota de hoje, e sai depois de feito', async () => {
    const g = await createGoal({ ...emptyGoalInput(), name: 'Violão' });
    await setGoalRoute(g.id, { icon: 'music', kind: 'rhythm', minutes: 20, perWeek: 7, books: [] });
    const s = (await left()).find((x) => x.refId === g.id)!;
    await settle(s, 'next', T, N);
    expect(await getDb().kv.get('routeExtra')).toBeUndefined();
    expect((await getDb().kv.get('routeNext'))!.value).toEqual({ date: N, ids: [g.id] });
    const [next] = (await loadRouteDay(N, N, 1)).stops;
    expect(next).toMatchObject({ refId: g.id, done: false });
    await completeStop(next!, N);
    expect((await getDb().kv.get('routeNext'))!.value).toEqual({ date: N, ids: [] });
    expect((await loadRouteDay(N, N, 1)).stops.map((x) => x.done)).toEqual([true]);
  });
  it('depois da meia-noite ainda é o dia de ontem', () => {
    expect([closingDay('2026-12-23', 22), closingDay('2026-12-24', 1)]).toEqual(['2026-12-23', '2026-12-23']);
  });
});

describe('semana da escola', () => {
  it('põe prova, trabalho e o estudo no dia certo', () => {
    const d = (n: number) => addDays('2026-03-02', n);
    const w = schoolWeek([{ key: 'event:1', title: 'Prova de história', date: d(4), since: d(-3) }], [{ key: 'task:1', title: 'Trabalho de geografia', date: d(2) }], [], d(0));
    expect(w.map((x) => x.things.map((y) => y.step ?? y.kind))).toEqual([['read'], ['practice'], ['work', 'summary'], ['final'], ['exam'], [], []]);
  });
  it('lê das tarefas e do calendário, e sem escola fica vazia', async () => {
    await createTask(emptyTaskInput({ title: 'Lavar a louça', dueDate: N }));
    expect((await loadSchoolWeek(T)).every((x) => !x.things.length)).toBe(true);
    await createTask(emptyTaskInput({ title: 'Trabalho de geografia', dueDate: N }));
    await createEvent({ ...emptyEventInput({ start: addDays(T, 3), endDate: addDays(T, 3) }), title: 'Prova de história' });
    const w = await loadSchoolWeek(T);
    expect(w[1]!.things.map((x) => x.title)).toContain('Trabalho de geografia');
    expect(w[3]!.things).toMatchObject([{ kind: 'exam', title: 'Prova de história' }]);
  });
});
