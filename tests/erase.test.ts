import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { eraseDay, eraseThing } from '@/data/eraseRepo';
import { addLine, loadJournalMonth } from '@/data/journalRepo';
import { completeStop, createQuick } from '@/data/routeRepo';
import { createTask, toggleDone } from '@/data/tasksRepo';
import { addDays, todayKey } from '@/domain/dates';
import { parseQuick } from '@/domain/quickParse';
import { routeOf, type Stop } from '@/domain/route';
import { emptyTaskInput } from '@/domain/tasks';

const today = todayKey();
const past = addDays(today, -2);
const day = async (d: string) => (await loadJournalMonth(d.slice(0, 7), today)).days.find((x) => x.date === d)!;
const stop = (o: Partial<Stop>): Stop => ({ key: '', source: 'goal', refId: '', title: '', from: '', icon: 'music', minutes: 60, at: null, approx: false, done: false, short: true, ...o });
beforeEach(() => setDbForTests(new RoutigDB(`t-erase-${Math.random()}`)));

describe('apagar o que foi feito num dia', () => {
  it('uma parada de objetivo some do dia, e desfazer traz de volta', async () => {
    const g = await createQuick(parseQuick('tocar violão', today)!);
    await completeStop(stop({ key: `goal:${g.id}`, refId: g.id, title: 'Tocar violão' }), past);
    const x = (await day(past)).things[0]!;
    expect(x).toMatchObject({ title: 'Tocar violão', done: true });
    const undo = await eraseThing(past, x);
    expect((await day(past)).count).toBe(0);
    await undo();
    expect((await day(past)).things.map((y) => y.title)).toEqual(['Tocar violão']);
  });
  it('apagar a linha contada leva junto a parada que ela marcou', async () => {
    const g = await createQuick(parseQuick('tocar violão', today)!);
    await completeStop(stop({ key: `goal:${g.id}`, refId: g.id, title: 'Tocar violão' }), past);
    await addLine(past, { id: 'jl_1', text: 'Toquei violão', icon: 'music', at: null, approx: false, minutes: 60, ref: `goal:${g.id}` });
    const d = await day(past);
    expect(d.things).toHaveLength(1);
    await eraseThing(past, d.things[0]!);
    expect(await day(past)).toMatchObject({ things: [], count: 0 });
  });
  it('capítulo apagado volta no livro', async () => {
    const g = await createQuick(parseQuick('ler um livro de 27 capítulos', today)!);
    const b = routeOf((await getDb().goals.get(g.id))!).books[0]!;
    await completeStop(stop({ key: `goal:${g.id}`, refId: g.id, title: `${b.title}, 1`, short: false, icon: 'book' }), past);
    expect(routeOf((await getDb().goals.get(g.id))!).books[0]!.read).toBe(1);
    await eraseThing(past, (await day(past)).things[0]!);
    expect(routeOf((await getDb().goals.get(g.id))!).books[0]!.read).toBe(0);
  });
  it('limpar o dia tira tudo, guarda o sono e não mexe nos outros dias', async () => {
    const g = await createQuick(parseQuick('tocar violão', today)!);
    const h = await createQuick({ ...parseQuick('alongar', today)!, kind: 'habit' });
    for (const d of [past, addDays(past, -1)]) await completeStop(stop({ key: `goal:${g.id}`, refId: g.id, title: 'Tocar violão' }), d);
    await completeStop(stop({ source: 'habit', key: `habit:${h.id}`, refId: h.id, title: 'Alongar' }), past);
    await addLine(past, { id: 'jl_2', text: 'Almocei', icon: 'food', at: 800, approx: false, minutes: 30 });
    await getDb().journalDays.toCollection().modify({ bed: 1380, wake: 420 });
    const undo = await eraseDay(past);
    expect(await day(past)).toMatchObject({ things: [], count: 0, habits: [], entry: { bed: 1380, wake: 420 } });
    expect((await day(addDays(past, -1))).count).toBe(1);
    await undo();
    expect((await day(past)).things.map((x) => x.title).sort()).toEqual(['Alongar', 'Almocei', 'Tocar violão'].filter((x) => x !== 'Alongar'));
    expect((await day(past)).habits).toEqual([h.id]);
  });
  it('tarefa concluída volta a ficar por fazer', async () => {
    const t = await createTask(emptyTaskInput({ title: 'Lavar a louça', dueDate: today }));
    await toggleDone(t.id);
    await eraseThing(today, (await day(today)).things[0]!);
    expect((await getDb().tasks.get(t.id))?.completedAt).toBeNull();
    expect((await day(today)).count).toBe(0);
  });
});
