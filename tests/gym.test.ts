import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { addLifts, finishWorkout, gymActs, loadLive, saveLive, savePlans, startWorkout } from '@/data/gymRepo';
import { createHabit } from '@/data/habitsRepo';
import { loadHistory } from '@/data/historyRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { saveActivity } from '@/data/sportsRepo';
import { todayKey } from '@/domain/dates';
import { exerciseStats, nextPlan, parseLift, parsePlan, templatePlans } from '@/domain/gym';
import { emptyHabitInput } from '@/domain/habits';
import { parseSport } from '@/domain/quickSport';
import { activityInputOf } from '@/domain/sports';

const T = todayKey();
beforeEach(() => setDbForTests(new RoutigDB(`test-gym-${Math.random().toString(36).slice(2)}`)));

it.each([['pt-BR', 'até falhar'], ['en', 'to failure']] as const)('o treino começa na língua do app (%s)', async (locale, aim) => {
  await saveSettings({ ...(await loadSettings()), locale });
  await savePlans([{ id: 'p', name: 'A', exercises: [{ name: 'Flexão', sets: 2, reps: 10, kg: null, fail: true }] }]);
  expect((await startWorkout('p'))!.items[0]!.aim).toBe(aim);
});

describe('frases de treino', () => {
  it('lê séries, repetições e carga', () => {
    expect(parseLift('fiz supino 3 de 10 com 20 quilos')).toEqual([{ name: 'Supino', sets: 3, reps: 10, kg: 20 }]);
    expect(parseLift('supino reto 4x12 22,5 kg, rosca 3x12 e agachamento 4x8 60kg')!.map((e) => [e.name, e.kg])).toEqual([['Supino reto', 22.5], ['Rosca', null], ['Agachamento', 60]]);
    expect(['futebol 3x1', 'tênis 6x4', 'academia 40min', 'ler 3 de 10 capítulos', 'tomar 2 de 5 quilos'].map((x) => parseLift(x))).toEqual([null, null, null, null, null]);
    expect(parsePlan('- Supino\n2. Rosca 3x12\n\nVoador 3x10 25kg')).toEqual([{ name: 'Supino', sets: 3, reps: 10, kg: null }, { name: 'Rosca', sets: 3, reps: 12, kg: null }, { name: 'Voador', sets: 3, reps: 10, kg: 25 }]);
  });
  it('"treino de peito" é academia', () => {
    expect(parseSport('treino de peito 1h', T)).toMatchObject({ name: 'Academia', title: 'Peito', minutes: 60 });
    expect(parseSport('futebol 1h', T)).toMatchObject({ name: 'Futebol', title: '' });
  });
});

describe('modo treino', () => {
  it('A, depois B; a carga da última vez volta preenchida; recorde e hábito marcados', async () => {
    let n = 0;
    const plans = templatePlans(() => `p${n++}`);
    await savePlans(plans);
    const h = await createHabit(emptyHabitInput(T, { name: 'Academia' }));
    const w = (await startWorkout())!;
    expect(w.planId).toBe('p0');
    const items = w.items.map((e, i) => (i ? e : { ...e, sets: e.sets.map((s) => ({ ...s, kg: 20, done: true })) }));
    const f = (await finishWorkout({ ...w, items }))!;
    expect([f.activity.sets!.length, f.records.length]).toEqual([3, 0]);
    expect(await loadLive()).toBeNull();
    expect(await getDb().habitLogs.filter((l) => l.habitId === h.id && !l.deletedAt).count()).toBe(1);
    expect(await loadHistory()).toHaveLength(1);
    expect(nextPlan(plans, await gymActs())!.id).toBe('p1');
    const again = (await startWorkout('p0'))!;
    expect(again.items[0]!.sets[0]).toMatchObject({ kg: 20, done: false });
    const up = (await finishWorkout({ ...again, items: again.items.map((e, i) => (i ? e : { ...e, sets: e.sets.map((s) => ({ ...s, kg: 22.5, done: true })) })) }))!;
    expect(up.records).toEqual([{ ex: 'Supino reto', reps: 10, kg: 22.5 }]);
  });
  it('trocar de ficha no meio guarda o que já foi feito', async () => {
    let n = 0;
    await savePlans(templatePlans(() => `p${n++}`));
    const w = (await startWorkout())!;
    await saveLive({ ...w, items: w.items.map((e) => ({ ...e, sets: e.sets.map((s, i) => ({ ...s, done: i === 0 })) })) });
    expect((await startWorkout('p2'))!.planId).toBe('p2');
    expect((await gymActs())[0]!.sets).toHaveLength(5);
  });
  it('a frase soma no treino do dia, desfazer tira, e editar o treino não perde as séries', async () => {
    await addLifts(parseLift('supino 3x10 20kg')!, T, T);
    const { undo } = await addLifts(parseLift('rosca 3x12 8kg')!, T, T);
    const [a] = await gymActs();
    expect(a!.sets).toHaveLength(6);
    await saveActivity(a!.id, { ...activityInputOf(a!), notes: 'bom' }, T);
    expect(exerciseStats(await gymActs()).map((e) => e.name)).toEqual(['Rosca', 'Supino']);
    await undo();
    expect((await gymActs())[0]!.sets).toHaveLength(3);
  });
});
