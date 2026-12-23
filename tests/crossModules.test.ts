import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { focusMinutes, saveFocusSession, softDeleteFocusSession } from '@/data/focusRepo';
import { createGoal } from '@/data/goalsRepo';
import { loadHistory } from '@/data/historyRepo';
import { createInstrument } from '@/data/musicRepo';
import { parseQuick } from '@/domain/quickParse';
import { completeStop, createQuick, loadRouteDay, setGoalRoute, uncheckStop } from '@/data/routeRepo';
import { createSport, saveActivity } from '@/data/sportsRepo';
import { createTask, toggleDone } from '@/data/tasksRepo';
import { defaultGradingModel, neededGrade, periodGrade, rescale } from '@/domain/academy';
import { todayKey } from '@/domain/dates';
import { emptyGoalInput } from '@/domain/goals';
import { quickWord } from '@/domain/languages';
import { GUITAR_PRESET } from '@/domain/music';
import { emptyActivityInput } from '@/domain/sports';
import { emptyTaskInput } from '@/domain/tasks';

const T = todayKey();
beforeEach(() => setDbForTests(new RoutigDB(`test-cross-${Math.random().toString(36).slice(2)}`)));
const rhythm = async (name: string, icon: 'music' | 'sport') => {
  const g = await createGoal(emptyGoalInput({ name, status: 'active' }));
  await setGoalRoute(g.id, { icon, kind: 'rhythm', minutes: 30, perWeek: 7, books: [] });
  return g;
};

describe('um módulo conta para o outro', () => {
  it('25 minutos de Foco no violão contam em Música e no objetivo, uma vez só', async () => {
    const g = await rhythm('Tocar violão', 'music');
    const i = await createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' });
    const at = new Date().toISOString();
    const s = await saveFocusSession({ date: T, startedAt: at, endedAt: at, kind: 'music', mode: 'custom', plannedMin: 25, actualMin: 25, breakMin: 0, cycles: 1, completed: true, taskId: null, ref: { type: 'instrument', id: i.id }, environment: 'nature', notes: '', manual: false });
    expect(await focusMinutes('instrument', null, T)).toBe(25);
    expect((await loadRouteDay(T, T, 1)).stops.filter((x) => x.done).map((x) => x.refId)).toEqual([g.id]);
    expect((await loadHistory()).map((d) => d.minutes)).toEqual([25]);
    await softDeleteFocusSession(s.id);
    expect(await loadHistory()).toEqual([]);
  });
  it('"Já fiz" e depois os detalhes em Esportes: um treino só', async () => {
    const g = await rhythm('Academia', 'sport');
    await completeStop({ key: `goal:${g.id}`, source: 'goal', refId: g.id, title: 'Academia', from: '', icon: 'sport', minutes: 30, at: null, approx: false, done: false, short: false }, T);
    const sp = await createSport({ name: 'Academia', kind: 'other', color: '#30A46C', notes: '' });
    await saveActivity(null, { ...emptyActivityInput(sp.id, 'training', T), durationMin: 60 }, T);
    expect(await loadHistory()).toHaveLength(1);
  });
  it('concluída em Tarefas, continua no Hoje como feita, e dá para desmarcar', async () => {
    const task = await createTask(emptyTaskInput({ title: 'Lavar a louça', dueDate: T }));
    await toggleDone(task.id);
    const [s] = (await loadRouteDay(T, T, 1)).stops;
    expect(s).toMatchObject({ title: 'Lavar a louça', done: true });
    await uncheckStop(s!, T);
    expect((await getDb().tasks.get(task.id))!.completedAt).toBeNull();
    expect((await loadRouteDay(T, T, 1)).stops.map((x) => x.done)).toEqual([false]);
  });
});

it('livro com capítulos adicionado sem "ler" também vai para a estante', async () => {
  const q = parseQuick('Mockingjay 27 capítulos', T)!;
  await createQuick({ ...q, kind: 'goal', icon: 'book' });
  expect((await getDb().libraryItems.toArray()).map((i) => i.title)).toEqual(['Mockingjay']);
});

describe('notas e palavras', () => {
  it('nota máxima nova leva junto a recuperação, o bônus e as partes', () => {
    const m = { ...defaultGradingModel(), scale: 10 };
    const r = rescale(m, 100);
    expect([r.scale, r.passing, r.recovery.cap, r.bonus.max]).toEqual([100, m.passing * 10, m.recovery.cap * 10, m.bonus.max * 10]);
    expect(rescale(r, 10).components).toEqual(m.components);
  });
  it('diz quanto falta tirar', () => {
    const m = defaultGradingModel();
    const [a] = m.components;
    const g = periodGrade(m, [{ name: a!.code, componentId: a!.id, maxScore: a!.max, score: a!.max, weight: 1 }]);
    const n = neededGrade(m, g)!;
    expect(n.points).toBeCloseTo(m.passing - a!.max);
    expect(n.max).toBeCloseTo(m.scale - a!.max);
  });
  it('artigo alemão e caracteres chineses vão para o lugar certo', () => {
    expect(quickWord('l', 'german', 'der Tisch', 'mesa')).toMatchObject({ term: 'Tisch', partOfSpeech: 'noun', german: { article: 'der' } });
    expect(quickWord('l', 'mandarin', '你好', 'olá').mandarin!.characters).toBe('你好');
  });
});
