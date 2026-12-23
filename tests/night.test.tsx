import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createGoal } from '@/data/goalsRepo';
import { createHabit, softDeleteHabit } from '@/data/habitsRepo';
import { addLine, loadJournalDay, loadJournalMonth, saveJournalDay, toggleHabitOn } from '@/data/journalRepo';
import { chapterIn, saveBed } from '@/data/nightRepo';
import { completeStop, countedDays, loadRouteDay, setGoalRoute } from '@/data/routeRepo';
import { createTask } from '@/data/tasksRepo';
import { emptyTaskInput } from '@/domain/tasks';
import { addDays, todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { emptyGoalInput } from '@/domain/goals';
import { emptyHabitInput } from '@/domain/habits';
import { isBedtime, isSleep, justWoke, nightOf } from '@/domain/night';
import { visible } from '@/features/today/routeLook';

const T = todayKey();
beforeEach(() => setDbForTests(new RoutigDB(`test-night-${Math.random().toString(36).slice(2)}`)));

describe('dormir e acordar', () => {
  it('só "dormir" é dormir, e a noite fica na folha de quando acorda', () => {
    expect(['Dormir', 'Ir dormir', 'dormir cedo', 'Me arrumar para dormir', 'Dormir na casa do João'].map(isSleep)).toEqual([true, true, true, false, false]);
    expect([14 * 60, 23 * 60, 40].map(isBedtime)).toEqual([false, true, true]);
    expect([nightOf('2026-12-22', 1385), nightOf('2026-12-23', 40)]).toEqual(['2026-12-23', '2026-12-23']);
    expect([justWoke({ bed: 1380, wake: null }, 480), justWoke({ bed: 1380, wake: 470 }, 480), justWoke({ bed: 1380, wake: null }, 1200), justWoke(null, 480)]).toEqual([true, false, false, false]);
  });
  it('boa noite guarda a hora e desfazer tira', async () => {
    const undo = await saveBed(T, 1385);
    expect(await loadJournalDay(addDays(T, 1))).toMatchObject({ bed: 1385, wake: null });
    await undo();
    expect(await loadJournalDay(addDays(T, 1))).toMatchObject({ bed: null, wake: null });
  });
});

describe('boa noite depois da meia-noite', () => {
  it('não conta como o dia novo, e o Dormir de hoje espera a noite que vem', async () => {
    await createTask(emptyTaskInput({ title: 'Dormir', dueDate: T }));
    await createTask(emptyTaskInput({ title: 'Lavar a louça', dueDate: T }));
    const titles = async (h: number) => (await loadRouteDay(T, T, 1, undefined, h)).stops.map((s) => s.title);
    expect(await titles(0)).toEqual(['Dormir', 'Lavar a louça']);
    expect(await titles(16)).toEqual(['Lavar a louça', 'Dormir']);
    await saveBed(T, 28);
    expect(await titles(0)).toEqual(['Lavar a louça', 'Dormir']);
    const [first, bed] = (await loadRouteDay(T, T, 1, undefined, 0)).stops;
    await completeStop(bed!, T, 0);
    const at = new Date();
    at.setHours(0, 28);
    await getDb().routeLogs.toCollection().modify({ createdAt: at.toISOString() });
    await getDb().tasks.filter((t) => t.title === 'Dormir').modify({ completedAt: at.toISOString() });
    expect((await countedDays(T)).has(T)).toBe(false);
    await completeStop(first!, T, 0);
    expect((await countedDays(T)).has(T)).toBe(true);
  });
});

describe('caderno', () => {
  it('"Dormir" abre a folha quando foi a noite que passou, e fecha quando é a que vem', async () => {
    const D = addDays(T, -2);
    await createTask(emptyTaskInput({ title: 'Dormir', dueDate: D }));
    await completeStop((await loadRouteDay(D, T, 1)).stops.find((s) => s.title === 'Dormir')!, D);
    const marked = (h: number) => getDb().routeLogs.toCollection().modify({ createdAt: new Date(new Date().setHours(h, 28)).toISOString() });
    await marked(0);
    await addLine(D, { id: 'jl_9', text: 'Falei com meu pai', icon: 'star', at: 406, approx: false, minutes: 30 });
    await saveJournalDay(D, { bed: 28, wake: 390 });
    const rows = async () => (await loadJournalMonth(D.slice(0, 7), T)).days.find((d) => d.date === D)!.things.map((x) => [x.title, x.time]);
    expect(await rows()).toEqual([['Dormir', '00:28'], ['Falei com meu pai', '06:46']]);
    await marked(23);
    await saveJournalDay(addDays(D, 1), { bed: 1390 });
    expect(await rows()).toEqual([['Falei com meu pai', '06:46'], ['Dormir', '23:10']]);
  });
  it('hábito apagado não conta: nunca "4 de 3"', async () => {
    const hs = [];
    for (const name of ['Violão', 'Correr', 'Meditar']) hs.push(await createHabit(emptyHabitInput(T, { name })));
    for (const h of hs) await toggleHabitOn({ id: h.id, name: h.name }, T, false);
    await softDeleteHabit(hs[0]!.id);
    await softDeleteHabit(hs[1]!.id);
    const m = await loadJournalMonth(T.slice(0, 7), T);
    expect([m.days.find((d) => d.date === T)!.habits, m.habits.map((h) => h.id)]).toEqual([[hs[2]!.id], [hs[2]!.id]]);
  });
  it('vários capítulos separados por vírgula são uma leitura só', () => {
    for (const s of ['li capítulo 5, 6 e 7 de Hunger Games', 'li o capítulos 5,6,7 de Hunger Games']) {
      const r = parseAll(s, T, T, 1320);
      expect([r.facts.length, r.plans.length, r.facts[0]]).toMatchObject([1, 0, { upTo: 7 }]);
    }
    expect(parseAll('li o capítulo 5, 14h fui na academia', T, T, 1320).facts).toHaveLength(2);
  });
  it('a frase do dia oferece marcar o capítulo, e só uma vez', async () => {
    const g = await createGoal({ ...emptyGoalInput(), name: 'Ler Hunger Games até o final das férias' });
    await setGoalRoute(g.id, { icon: 'book', kind: 'book', minutes: 20, perWeek: 7, books: [{ title: 'Hunger Games', chapters: 27, read: 4 }] });
    const phrase = 'Dia curto mas produtivo, li o capítulos 6 e 7 de Hunger Games e fiz braço na academia hoje.';
    const tip = (await chapterIn(phrase, T))!;
    expect(tip).toMatchObject({ n: 7, name: g.name });
    const undo = await tip.save();
    expect((await getDb().goals.get(g.id))!.route!.books[0]!.read).toBe(7);
    expect(await chapterIn(phrase, T)).toBeNull();
    await undo();
    expect((await getDb().goals.get(g.id))!.route!.books[0]!.read).toBe(4);
  });
  it('cor preta vira um cinza que aparece; as outras ficam', () => {
    expect([visible('#000000'), visible('#2F8FE0')]).toEqual(['#686b80', '#2F8FE0']);
  });
});
