import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/data/db';
import { completeStop, createQuick, loadRouteDay, setDayMode, skipStop } from '@/data/routeRepo';
import { comingHere, putToday, stopOf, stopsHere } from '@/data/onTodayRepo';
import { createInstrument, createSong, savePractice } from '@/data/musicRepo';
import { emptyPracticeInput, emptySongInput, GUITAR_PRESET } from '@/domain/music';
import { addDays, todayKey } from '@/domain/dates';
import type { QuickItem } from '@/domain/quickParse';

const T = todayKey();
const quick = (o: Partial<QuickItem>) => createQuick({ kind: 'task', title: 'X', icon: 'task', date: T, endDate: T, time: null, durationMin: 25, approx: false, repeat: [], hasDate: true, perWeek: null, chapters: null, steps: false, ...o });
const stops = async () => (await loadRouteDay(T, T, 1)).stops;

describe('Pôr no Hoje', () => {
  beforeEach(async () => {
    await Promise.all(getDb().tables.map((t) => t.clear()));
    await setDayMode(T, 'free');
  });
  it('objetivo com "hoje não" volta para a rota, e desfazer tira de novo', async () => {
    const { id } = await quick({ kind: 'goal', title: 'Tocar violão', icon: 'music', perWeek: 7 });
    const thing = { goalId: id, title: 'Tocar violão' };
    await skipStop(stopOf(thing, await stops())!, T);
    expect(stopOf(thing, await stops())).toBeUndefined();
    const undo = await putToday(thing);
    expect(stopOf(thing, await stops())).toMatchObject({ refId: id, done: false });
    await undo();
    expect(stopOf(thing, await stops())).toBeUndefined();
  });
  it('tarefa sem dia ou de outro dia entra hoje, e desfazer devolve o dia', async () => {
    const far = addDays(T, 5);
    const { id } = await quick({ title: 'Comprar caderno', date: far, endDate: far });
    const undo = await putToday({ taskId: id, title: 'Comprar caderno' });
    expect(stopOf({ taskId: id, title: '' }, await stops())).toBeTruthy();
    await undo();
    expect((await getDb().tasks.get(id))!.dueDate).toBe(far);
  });
  it('música vai para o Hoje, aparece em Música e fica feita quando o treino é marcado lá', async () => {
    const ins = await createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' });
    const song = await createSong({ ...emptySongInput(ins.id), name: 'Wonderwall', status: 'learning' });
    const thing = { title: 'Tocar Wonderwall', module: 'music' as const };
    await putToday(thing);
    expect(await stopsHere('music', await stops())).toMatchObject([{ title: 'Tocar Wonderwall' }]);
    expect(await stopsHere('sports', await stops())).toEqual([]);
    await savePractice(null, { ...emptyPracticeInput(ins.id, T), durationMin: 20, songIds: [song.id] });
    expect(stopOf(thing, await stops())!.done).toBe(true);
  });
  it('feito diz que foi feito', async () => {
    const { id } = await quick({ kind: 'goal', title: 'Tocar violão', icon: 'music', perWeek: 7 });
    const thing = { goalId: id, title: 'Tocar violão' };
    await completeStop(stopOf(thing, await stops())!, T, 10);
    expect(stopOf(thing, await stops())!.done).toBe(true);
  });
  it('os próximos dias mostram só o que é do módulo, em ordem', async () => {
    const [a, b] = [addDays(T, 3), addDays(T, 1)];
    await quick({ kind: 'event', title: 'Aula de violão', date: a, endDate: a, time: '15:00' });
    await quick({ title: 'Tocar violão com o Léo', date: b, endDate: b });
    await quick({ title: 'Comprar pão', date: b, endDate: b });
    expect((await comingHere('music', T)).map((x) => [x.title, x.date])).toEqual([['Tocar violão com o Léo', b], ['Aula de violão', a]]);
  });
});
