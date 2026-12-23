import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/data/db';
import { focusResult, loadFocusPicks } from '@/data/focusPicksRepo';
import { restoreFocusSession, saveFocusSession, softDeleteFocusSession } from '@/data/focusRepo';
import { createGoal } from '@/data/goalsRepo';
import { createInstrument } from '@/data/musicRepo';
import { addDays, todayKey } from '@/domain/dates';
import type { FocusSessionInput } from '@/domain/focus';
import { bestPart, minutesByThing } from '@/domain/focusFacts';
import { emptyGoalInput } from '@/domain/goals';
import { insightLines, lifeGrid } from '@/domain/insightLines';
import { bigMoments, buildTimeline, suggestInterests } from '@/domain/interests';
import type { Done } from '@/domain/history';
import { GUITAR_PRESET } from '@/domain/music';

const T = todayKey();
const session = (over: Partial<FocusSessionInput> = {}): FocusSessionInput => ({ date: T, startedAt: `${T}T12:00:00.000Z`, endedAt: `${T}T12:30:00.000Z`, kind: 'free', mode: 'custom', plannedMin: 25, actualMin: 25, breakMin: 0, cycles: 1, completed: true, taskId: null, ref: null, environment: 'minimal', notes: '', manual: false, ...over });
const done = (title: string, date: string, over: Partial<Done> = {}): Done => ({ title, date, icon: 'music', minutes: 0, source: 'practice', refId: title, ...over });

beforeEach(async () => {
  for (const x of getDb().tables) await x.clear();
});

describe('foco: em quê?', () => {
  it('cumpre o objetivo escolhido uma vez, some e volta com a sessão', async () => {
    const g = await createGoal({ ...emptyGoalInput(), name: 'Desenvolver o jogo' });
    const ref = { type: 'goal', id: g.id };
    const logs = () => getDb().routeLogs.filter((l) => l.source === 'goal' && !l.deletedAt).count();
    // Pelo Hoje, quem conclui é a parada: salvar a sessão não cumpre nada.
    await saveFocusSession(session({ ref }));
    expect(await logs()).toBe(0);
    const s = await saveFocusSession(session({ ref }), true);
    await saveFocusSession(session({ ref }), true);
    expect(await logs()).toBe(1);
    expect(await focusResult(s, 1)).toMatchObject({ name: 'Desenvolver o jogo', min: 25, today: 75, goal: { done: 1, per: 3 } });
    await softDeleteFocusSession(s.id);
    expect(await logs()).toBe(0);
    await restoreFocusSession(s.id);
    expect(await logs()).toBe(1);
  });
  it('a escolha não repete o mesmo assunto e põe a última usada na frente', async () => {
    const i = await createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' });
    await createGoal({ ...emptyGoalInput(), name: 'Tocar violão' });
    const g = await createGoal({ ...emptyGoalInput(), name: 'Estudar chinês' });
    await saveFocusSession(session({ ref: { type: 'goal', id: g.id } }));
    expect((await loadFocusPicks()).map((p) => p.name)).toEqual(['Estudar chinês', i.name]);
  });
  it('soma por coisa e só diz a melhor hora com sessões suficientes', () => {
    const l = Array.from({ length: 5 }, () => ({ ...session(), startedAt: new Date(`${T}T09:00`).toISOString() }));
    expect(bestPart(l.slice(1))).toBeNull();
    expect(bestPart(l)).toBe('morning');
    expect(minutesByThing(l, () => 'Violão')).toEqual([{ name: 'Violão', min: 125 }]);
  });
});

describe('insights em frases', () => {
  const r = { from: '2026-12-07', to: '2026-12-13' };
  const old = ['2026-11-30', '2026-12-01', '2026-12-02'].map((d) => done('Alemão', d));
  it('compara, diz o que mais apareceu e o que ficou de fora', () => {
    const now = ['2026-12-07', '2026-12-08', '2026-12-08', '2026-12-10'].map((d) => done('Violão', d));
    expect(insightLines(now, old, r, '2026-12-20')).toEqual([{ k: 'more', count: 4, diff: 1 }, { k: 'top', title: 'Violão', count: 4 }, { k: 'left', title: 'Alemão', count: 3 }]);
    // No começo da semana ainda dá tempo: nada "ficou de fora".
    expect(insightLines(now.slice(0, 3), old, r, '2026-12-08').at(-1)).toEqual({ k: 'every', count: 2 });
    expect(insightLines([], old, r, '2026-12-20')).toEqual([]);
  });
});

describe('perfil com a história de verdade', () => {
  it('conta os momentos: primeiro dia, a 10ª vez, sequência e objetivo cumprido', () => {
    const history = Array.from({ length: 10 }, (_, i) => done('Violão', addDays('2026-11-01', i), { refId: 'i1' }));
    const m = bigMoments({ history, goals: [{ id: 'g', name: 'Ler', doneAt: '2026-11-20T12:00:00.000Z' }], books: [], songs: [], runs: history.map((d, i) => ({ date: d.date, days: i + 1 })) });
    expect(m.map((x) => [x.kind, x.date, x.n])).toEqual([['first', '2026-11-01', undefined], ['count', '2026-11-10', 10], ['run', '2026-11-07', 7], ['goalDone', '2026-11-20', undefined]]);
    const line = buildTimeline({ manual: [], interests: [], projects: [] }, { 'run:7': { hidden: true } }, m);
    expect(line[0]!.kind).toBe('goalDone');
    expect(line.find((x) => x.kind === 'run')!.hidden).toBe(true);
  });
  it('sugere o que a pessoa já faz, sem repetir nem sugerir tarefa', () => {
    const h = [done('Violão', '2026-11-02'), done('Tocar violão', '2026-11-01', { source: 'goal' }), done('Comprar presente', '2026-11-01', { source: 'task', icon: 'task' }), done('Comprar presente', '2026-11-02', { source: 'task', icon: 'task' })];
    expect(suggestInterests(h, [])).toMatchObject([{ name: 'Violão', categoryId: 'music', startDate: '2026-11-01' }]);
    expect(suggestInterests(h, [{ name: 'Violão' }])).toEqual([]);
  });
  it('os quadradinhos acabam hoje', () => {
    const g = lifeGrid(new Map([['2026-12-09', 2]]), '2026-12-07', '2026-12-09', 2);
    expect(g).toHaveLength(2);
    expect(g[1]!.slice(2)).toEqual([{ date: '2026-12-09', n: 2 }, null, null, null, null]);
  });
});
