import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/data/db';
import { createGoal, setGoalParent, refuseHabit } from '@/data/goalsRepo';
import { completeStop, createQuick, loadRouteDay, setGoalRoute } from '@/data/routeRepo';
import { createHabit } from '@/data/habitsRepo';
import { loadMissions } from '@/data/historyRepo';
import { addDays, startOfWeek, todayKey } from '@/domain/dates';
import { familyLogs, guessParent, shareDays, waiting } from '@/domain/goalFamily';
import { emptyGoalInput, type Goal } from '@/domain/goals';
import { goalFor, matchGoal } from '@/domain/habitLink';
import { emptyHabitInput } from '@/domain/habits';
import { parseQuick } from '@/domain/quickParse';
import { routeOf } from '@/domain/route';

const T = todayKey();
const make = async (name: string, perWeek: number, parentId?: string) => {
  const g = await createGoal(emptyGoalInput({ name, status: 'active' }));
  await setGoalRoute(g.id, { ...routeOf(g), perWeek });
  if (parentId) await setGoalParent(g.id, parentId);
  return (await getDb().goals.get(g.id))!;
};
const clear = () => Promise.all(getDb().tables.map((t) => t.clear()));
beforeEach(clear);
afterEach(clear);

describe('um objetivo dentro de outro', () => {
  const g = (id: string, name: string, perWeek: number, parentId?: string) => ({ id, name, parentId, milestones: [], status: 'active', refs: [], route: { icon: 'music', kind: 'rhythm', minutes: 25, perWeek, books: [] } }) as unknown as Goal;
  const [big, slap] = [g('a', 'Tocar violão', 3), g('b', 'Saber slap pick no violão', 2, 'a')];

  it('dividem os dias: três dias na semana, dois de slap, nunca os dois no mesmo dia', () => {
    const logs: Array<{ refId: string; date: string }> = [];
    const turns: string[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays('2026-01-05', d);
      const wait = waiting([big, slap], logs, date, new Set());
      const on = [big, slap].filter((x) => !wait.has(x.id));
      expect(on.length).toBeLessThanOrEqual(1);
      if (on[0]) (turns.push(on[0].id), logs.push({ refId: on[0].id, date }));
    }
    expect(turns).toEqual(['b', 'a', 'b']);
    expect(familyLogs(big, [big, slap], logs)).toHaveLength(3);
  });
  it('quem já tem hora marcada fica com a vez; o maior pausado solta o de dentro', () => {
    expect([...waiting([big, slap], [], T, new Set(['a']))]).toEqual(['b']);
    expect(waiting([slap], [], T, new Set()).size).toBe(0);
    expect([shareDays(3), shareDays(7), shareDays(1)]).toEqual([2, 4, 1]);
  });
  it('percebe de qual ele faz parte', () => {
    expect(guessParent('Saber slap pick no violão', 'music', [big])?.id).toBe('a');
    expect(guessParent('Tocar violão', 'music', [big])).toBeUndefined();
    expect(guessParent('Estudar alemão', 'language', [big])).toBeUndefined();
  });
  it('"toquei violão" é do maior; "treinei slap" é do de dentro', () => {
    expect(matchGoal([big, slap], 'Toquei violão', 'music', true)?.id).toBe('a');
    expect(matchGoal([big, slap], 'Treinei slap', 'music', true)?.id).toBe('b');
    expect(matchGoal([big, slap], 'Toquei slap no violão', 'music', true)?.id).toBe('b');
    expect(goalFor([big, slap], 'Violão', 'music')?.id).toBe('a');
    expect(matchGoal([big, slap], 'Estudei alemão', 'language', true)).toBeUndefined();
  });

  it('na rota: um por dia, e o hábito do maior é marcado também', async () => {
    const h = await createHabit(emptyHabitInput(T, { name: 'Violão' }));
    const up = await make('Tocar violão', 3);
    const kid = await make('Saber slap pick no violão', 3, up.id);
    expect(routeOf(kid).perWeek).toBe(2);
    const stops = (await loadRouteDay(T, T, 1, 'free', 12)).stops.filter((s) => s.source === 'goal');
    expect(stops.map((s) => [s.refId, s.from])).toEqual([[kid.id, 'Tocar violão']]);
    const undo = await completeStop(stops[0]!, T);
    expect((await loadRouteDay(T, T, 1, 'free', 12)).stops.filter((s) => s.source === 'goal' && !s.done)).toEqual([]);
    const marked = () => getDb().habitLogs.filter((l) => l.habitId === h.id && !l.deletedAt && l.value > 0).count();
    expect(await marked()).toBe(1);
    const times = (await loadMissions(T, 1)).filter((m) => m.id.startsWith('goal:'));
    expect(times).toMatchObject([{ id: `goal:${up.id}`, done: 1, target: 3, today: true }]);
    await undo();
    expect(await marked()).toBe(0);
    expect(startOfWeek(T, 1) <= T).toBe(true);
  });
  it('só um nível, e o hábito desligado não volta pelo nome', async () => {
    const up = await make('Tocar violão', 3);
    const kid = await make('Slap no violão', 2, up.id);
    const other = await make('Dedilhado', 2);
    await expect(setGoalParent(other.id, kid.id)).rejects.toThrow();
    await expect(setGoalParent(up.id, other.id)).rejects.toThrow();
    const h = await createHabit(emptyHabitInput(T, { name: 'Violão' }));
    await refuseHabit(kid.id, h.id);
    await completeStop({ key: `goal:${kid.id}`, source: 'goal', refId: kid.id, title: kid.name, from: '', icon: 'music', minutes: 10, at: null, approx: false, done: false, short: false }, T);
    expect(await getDb().habitLogs.count()).toBe(0);
  });
  it('pelo "+": entra dentro do maior com os dias do cartão', async () => {
    const up = await make('Tocar violão', 3);
    const q = parseQuick('Saber slap pick no violão até o final das férias', T);
    const r = await createQuick({ ...q!, kind: 'goal', parentId: up.id, perWeek: 1, durationMin: 15 });
    expect(await getDb().goals.get(r.id)).toMatchObject({ parentId: up.id, route: { perWeek: 1, minutes: 15 } });
  });
});
