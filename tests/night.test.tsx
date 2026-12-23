import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createGoal } from '@/data/goalsRepo';
import { createHabit, softDeleteHabit } from '@/data/habitsRepo';
import { addLine, loadJournalDay, loadJournalMonth, saveJournalDay, toggleHabitOn } from '@/data/journalRepo';
import { chapterIn, saveBed, saveWake } from '@/data/nightRepo';
import { completeStop, countedDays, loadRouteDay, setGoalRoute } from '@/data/routeRepo';
import { createTask } from '@/data/tasksRepo';
import { emptyTaskInput } from '@/domain/tasks';
import { addDays, todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { emptyGoalInput } from '@/domain/goals';
import { emptyHabitInput } from '@/domain/habits';
import { isBedtime, isSleep, isWake, nightOf, wakeOf } from '@/domain/night';
import { visible } from '@/features/today/routeLook';

const T = todayKey();
beforeEach(() => setDbForTests(new RoutigDB(`test-night-${Math.random().toString(36).slice(2)}`)));

describe('dormir e acordar', () => {
  it('só "dormir" é dormir, e a noite fica na folha de quando acorda', () => {
    expect(['Dormir', 'Ir dormir', 'dormir cedo', 'Me arrumar para dormir', 'Dormir na casa do João'].map(isSleep)).toEqual([true, true, true, false, false]);
    expect([14 * 60, 23 * 60, 40].map(isBedtime)).toEqual([false, true, true]);
    expect([nightOf('2026-12-22', 1385), nightOf('2026-12-23', 40)]).toEqual(['2026-12-23', '2026-12-23']);
const h = 60;
    // Falta marcar; já marcou; tarde demais para perguntar; não acompanha o sono; acabou de deitar.
    expect([wakeOf({ bed: 28, wake: null }, true, 8 * h), wakeOf({ bed: 28, wake: 470 }, true, 20 * h), wakeOf({ bed: 28, wake: null }, true, 20 * h), wakeOf(null, false, 8 * h), wakeOf({ bed: 270, wake: null }, true, 5 * h)]).toEqual([null, 470, undefined, undefined, undefined]);
    expect(['Acordar', 'acordar cedo', 'Acordar às 6h', 'Acordar o João'].map(isWake)).toEqual([true, true, true, false]);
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

describe('o dia começa em acordar', () => {
  it('"Dormir" marcado de madrugada sai de hoje, e entra "Acordar" com a hora', async () => {
    await createTask(emptyTaskInput({ title: 'Dormir', dueDate: addDays(T, -1) }));
    const at = new Date();
    at.setHours(0, 28, 0, 0);
    await completeStop((await loadRouteDay(T, T, 1)).stops.find((s) => s.title === 'Dormir')!, T, 0);
    await getDb().routeLogs.toCollection().modify({ createdAt: at.toISOString() });
    await getDb().tasks.toCollection().modify({ completedAt: at.toISOString() });
    await saveBed(T, 28);
    const day = (h: number) => loadRouteDay(T, T, 1, undefined, h);
    expect(await day(8)).toMatchObject({ stops: [], wake: null, bed: 28 });
    const { undo } = await saveWake(T, 526);
    expect((await day(20)).wake).toBe(526);
    await undo();
    expect((await day(8)).wake).toBeNull();
  });
  it('"Dormir" feito à noite continua no fim, e quem não marca sono não vê nada', async () => {
    expect((await loadRouteDay(T, T, 1, undefined, 8)).wake).toBeUndefined();
    await createTask(emptyTaskInput({ title: 'Dormir', dueDate: T }));
    await completeStop((await loadRouteDay(T, T, 1, undefined, 8)).stops[0]!, T, 0);
    const at = new Date();
    at.setHours(22, 40, 0, 0);
    await getDb().routeLogs.toCollection().modify({ createdAt: at.toISOString() });
    expect((await loadRouteDay(T, T, 1, undefined, 23)).stops.map((s) => [s.title, s.done])).toEqual([['Dormir', true]]);
  });
});

describe('caderno', () => {
  it('a folha abre com acordar e fecha com dormir: "Dormir" da rota não aparece solto', async () => {
    const D = addDays(T, -2);
    await createTask(emptyTaskInput({ title: 'Dormir', dueDate: D }));
    await completeStop((await loadRouteDay(D, T, 1)).stops.find((s) => s.title === 'Dormir')!, D);
    const sheet = async (d: string) => (await loadJournalMonth(d.slice(0, 7), T)).days.find((x) => x.date === d)!;
    expect((await sheet(D)).things.map((x) => x.title)).toEqual(['Dormir']);
    await addLine(D, { id: 'jl_9', text: 'Falei com meu pai', icon: 'star', at: 406, approx: false, minutes: 30 });
    await saveJournalDay(D, { bed: 28, wake: 390 });
    // Dormiu à 0h28: é o fim da folha de antes, e a de hoje começa ao acordar.
    expect(await sheet(D)).toMatchObject({ entry: { wake: 390 }, nextBed: null });
    expect((await sheet(D)).things.map((x) => x.title)).toEqual(['Falei com meu pai']);
    expect((await sheet(addDays(D, -1))).nextBed).toBe(28);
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
