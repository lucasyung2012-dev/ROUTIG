import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createHabit } from '@/data/habitsRepo';
import { loadHistory } from '@/data/historyRepo';
import { loadJournalMonth, toggleHabitOn } from '@/data/journalRepo';
import { completeStop, createQuick, loadRouteDay, setDayMode, uncheckStop } from '@/data/routeRepo';
import { createInstrument, restorePractice, savePractice, softDeletePractice } from '@/data/musicRepo';
import { createSport, saveActivity } from '@/data/sportsRepo';
import { emptyPracticeInput, GUITAR_PRESET } from '@/domain/music';
import { emptyActivityInput, SPORT_PRESETS } from '@/domain/sports';
import { todayKey } from '@/domain/dates';
import { sameThing } from '@/domain/habitLink';
import { emptyHabitInput } from '@/domain/habits';
import { parseQuick } from '@/domain/quickParse';

const T = todayKey();
const add = (s: string) => createQuick(parseQuick(s, T)!);
const day = () => loadRouteDay(T, T, 1);
const habit = (name: string, over: Parameters<typeof emptyHabitInput>[1] = {}) => createHabit(emptyHabitInput(T, { name, ...over }));
const logs = () => getDb().habitLogs.filter((l) => !l.deletedAt).toArray();
const goalStop = async () => (await day()).stops.find((s) => s.source === 'goal')!;

beforeEach(() => setDbForTests(new RoutigDB(`test-link-${Math.random().toString(36).slice(2)}`)));

describe('hábito e objetivo andam juntos', () => {
  it('reconhece o mesmo assunto pelo nome', () => {
    expect(sameThing('violão', 'Tocar violão', 'music')).toBe(true);
    expect(sameThing('Ler', 'Hunger Games', 'book')).toBe(true);
    expect(sameThing('Ler 20 páginas', 'Hunger Games', 'book')).toBe(true);
    expect(sameThing('Treino', 'Academia', 'sport')).toBe(true);
    expect(sameThing('Alemão', 'Estudar chinês', 'language')).toBe(false);
    expect(sameThing('Dormir cedo', 'Sair cedo', 'star')).toBe(false);
    expect(sameThing('Menos celular', 'Comprar celular', 'task')).toBe(false);
    // Tarefa: só quando o assunto é exatamente esse.
    expect(sameThing('Violão', 'Praticar violão', 'music', true)).toBe(true);
    expect(sameThing('Violão', 'Comprar corda de violão', 'music', true)).toBe(false);
  });

  it('terminar o objetivo marca o hábito; desfazer e desmarcar devolvem', async () => {
    await add('tocar violão 7 vezes por semana');
    await habit('Violão');
    expect((await day()).habits[0]).toMatchObject({ done: false, goalIcon: 'music' });
    const undo = await completeStop(await goalStop(), T, 20);
    expect((await day()).habits[0]!.done).toBe(true);
    // Uma coisa feita conta uma vez só.
    expect(await loadHistory()).toHaveLength(1);
    expect((await loadJournalMonth(T.slice(0, 7), T)).days.find((d) => d.date === T)).toMatchObject({ count: 1 });
    await undo();
    expect(await logs()).toHaveLength(0);
    await completeStop(await goalStop(), T, 20);
    await uncheckStop((await day()).stops.find((s) => s.done)!, T);
    expect(await logs()).toHaveLength(0);
  });

  it('marcar o hábito faz o objetivo do dia; desmarcar volta os dois', async () => {
    await add('tocar violão 7 vezes por semana');
    const h = await habit('Violão');
    await toggleHabitOn(h, T, false);
    let d = await day();
    expect(d.habits[0]!.done).toBe(true);
    expect(d.stops.map((s) => [s.source, s.done])).toEqual([['goal', true]]);
    await toggleHabitOn(h, T, true);
    d = await day();
    expect(d.habits[0]!.done).toBe(false);
    expect(d.stops.map((s) => [s.source, s.done])).toEqual([['goal', false]]);
  });

  it('"à tarde 27 capítulos" não corta a palavra', () => {
    expect(parseQuick('ler Hunger Games à tarde 27 capítulos', T)).toMatchObject({ title: 'Ler Hunger Games', chapters: 27, when: 'afternoon' });
  });

  it('livro: ler o capítulo marca "Ler", mas marcar "Ler" não inventa capítulo', async () => {
    await setDayMode(T, 'free');
    await add('ler Hunger Games 27 capítulos');
    const h = await habit('Ler');
    await toggleHabitOn(h, T, false);
    const read = async () => (await getDb().goals.toArray())[0]!.route!.books[0]!.read;
    expect(await read()).toBe(0);
    await toggleHabitOn(h, T, true);
    await completeStop(await goalStop(), T, 30);
    expect(await read()).toBe(1);
    expect((await day()).habits[0]!.done).toBe(true);
  });

  it('o que a pessoa já marcou fica; hábito de minutos soma o tempo', async () => {
    await add('tocar violão 7 vezes por semana');
    const h = await habit('Violão', { method: 'duration', frequency: { ...emptyHabitInput(T).frequency, target: 60 } });
    const undo = await completeStop(await goalStop(), T, 20);
    expect((await logs())[0]).toMatchObject({ habitId: h.id, value: 20 });
    expect((await day()).habits[0]!.done).toBe(false);
    await undo();
    expect(await logs()).toHaveLength(0);
  });

  it('registrado no módulo: faz o objetivo e o hábito, conta uma vez; apagar volta e restaurar refaz', async () => {
    await add('tocar violão 7 vezes por semana');
    await habit('Violão');
    const inst = await createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' });
    const p = await savePractice(null, { ...emptyPracticeInput(inst.id, T), durationMin: 25 });
    let d = await day();
    expect(d.habits[0]!.done).toBe(true);
    expect(d.stops.map((s) => [s.source, s.done])).toEqual([['goal', true]]);
    expect((await loadHistory()).map((x) => [x.source, x.minutes])).toEqual([['goal', 25]]);
    await softDeletePractice(p.id);
    d = await day();
    expect(d.habits[0]!.done).toBe(false);
    expect(d.stops.map((s) => s.done)).toEqual([false]);
    await restorePractice(p.id);
    expect((await day()).habits[0]!.done).toBe(true);
  });

  it('sem objetivo, o esporte marca só o hábito "Treino" e conta uma vez', async () => {
    await habit('Treino');
    const sport = await createSport({ ...SPORT_PRESETS[0]!, notes: '' } as Parameters<typeof createSport>[0]);
    await saveActivity(null, { ...emptyActivityInput(sport.id, 'training', T), durationMin: 40 }, T);
    expect((await day()).habits[0]!.done).toBe(true);
    expect((await loadHistory()).map((x) => x.source)).toEqual(['sport']);
  });

  it('"todo dia" continua todo dia quando a pessoa troca para objetivo', async () => {
    const i = parseQuick('fazer Kumon todos os dias da semana', T)!;
    expect([i.title, i.repeat.length]).toEqual(['Fazer Kumon', 7]);
    await createQuick({ ...i, kind: 'goal' });
    expect((await getDb().goals.toArray())[0]!.route?.perWeek).toBe(7);
    expect(parseQuick('objetivo: fazer Kumon 5 dias da semana', T)).toMatchObject({ kind: 'goal', title: 'Fazer Kumon', perWeek: 5 });
  });
});
