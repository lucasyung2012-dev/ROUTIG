import { beforeEach, describe, expect, it } from 'vitest';
import { addExit, loadExits } from '@/data/exitsRepo';
import { RoutigDB, setDbForTests } from '@/data/db';
import { episodes } from '@/domain/episodes';
import { gymCard, movesOf } from '@/domain/gymCard';
import { buildDay, stepIsDue } from '@/domain/route';
import { spread, stepMinutes, turnOf } from '@/domain/routineRun';
import { trophies } from '@/domain/trophies';
import { readArea } from '@/domain/areaTalk';

describe('áreas novas', () => {
  beforeEach(() => setDbForTests(new RoutigDB(`test-areas-${Math.random().toString(36).slice(2)}`)));
  it('rotina: um passo por vez, e o pulado volta no fim', () => {
    const s = (done: string[]) => ['a', 'b', 'c'].map((id) => ({ id, done: done.includes(id) }));
    expect(turnOf(s([]), [])?.id).toBe('a');
    expect(turnOf(s([]), ['a'])?.id).toBe('b');
    expect(turnOf(s(['b', 'c']), ['a'])?.id).toBe('a');
    expect(turnOf(s([]), ['c', 'a', 'b'])?.id).toBe('c');
    expect(turnOf(s(['a', 'b', 'c']), ['a'])).toBeUndefined();
    expect([stepMinutes('Ler 20 min'), stepMinutes('Escovar os dentes'), stepMinutes('Tomar banho')]).toEqual([20, 5, 15]);
  });
  it('objetivo dividido: os passos se espalham até o prazo e só entram no dia', () => {
    expect(spread(3, '2026-12-24', '2027-01-23')).toEqual(['2027-01-03', '2027-01-13', '2027-01-23']);
    expect(spread(2, '2026-12-24', '2026-12-24')).toEqual(['2026-12-24', '2026-12-24']);
    const g = { name: 'Jogo', route: { icon: 'star', kind: 'steps', minutes: 45, perWeek: 1, books: [], byDate: true } as const, milestones: [{ id: '1', title: 'x', done: true, date: '2027-01-01' }, { id: '2', title: 'y', done: false, date: '2027-01-10' }] };
    expect([stepIsDue({ ...g, route: { ...g.route, books: [] } }, '2027-01-09'), stepIsDue({ ...g, route: { ...g.route, books: [] } }, '2027-01-10')]).toEqual([false, true]);
    // Em dia corrido a rota encurta, mas o passo com data continua com o nome dele.
    const [stop] = buildDay({ date: '2027-01-10', mode: 'away', goals: [{ ...g, id: 'g', route: { ...g.route, books: [] } }], weekCount: new Map(), fixed: [], logs: [], extra: ['g'] });
    expect(stop).toMatchObject({ title: 'y', from: 'Jogo', minutes: 5 });
    expect(stepIsDue({ name: 'Comum', milestones: [] }, '2027-01-09')).toBeNull();
  });
  it('carta da academia: semanas seguidas e o que mais treinou', () => {
    const a = (date: string, title: string) => ({ date, title, sets: title.includes('Esteira') ? [{ ex: 'Esteira', reps: 20, unit: 'min' as const }] : [] });
    const acts = [a('2026-12-08', 'Esteira, Perna'), a('2026-12-15', 'Esteira'), a('2026-12-22', 'Perna, Esteira'), a('2026-11-24', 'Braço')];
    const c = gymCard(acts, '2026-12-24');
    expect(c.weeks).toBe(3);
    expect(c.top[0]).toEqual({ name: 'Esteira', count: 3 });
    // A semana que começou agora ainda não quebra a sequência.
    expect(gymCard(acts, '2026-12-28').weeks).toBe(3);
    expect(movesOf([acts[0]!])).toEqual([{ name: 'Esteira', minutes: 20 }, { name: 'Perna', minutes: null }]);
  });
  it('episódios: o nome sai do que marcou a semana, e não do que se repete sempre', () => {
    const h = [...['2026-12-15', '2026-12-16', '2026-12-22', '2026-12-23'].flatMap((date) => [{ date, title: 'Almoçar' }, { date, title: 'Ler' }]), { date: '2026-12-22', title: 'Tocar violão' }, { date: '2026-12-23', title: 'Tocar violão' }];
    const e = episodes(h, '2026-12-24');
    expect(e.map((x) => [x.season, x.number, x.star])).toEqual([[1, 2, 'Tocar violão'], [1, 1, 'Ler']]);
    expect(episodes([], '2026-12-24')).toEqual([]);
  });
  it('troféus e saídas do foco contam só o que aconteceu', async () => {
    const t = trophies({ streak: 30, books: 0, lessons: 5, songs: 0, gym: 0, focus: 200, goals: 0, tasks: 0, words: 0 });
    expect(t.filter((x) => x.level).map((x) => [x.kind, x.level, x.next])).toEqual([['streak', 2, 100], ['lessons', 1, 25], ['focus', 3, null]]);
    await addExit('2026-12-24');
    await addExit('2026-12-24');
    expect([await loadExits('2026-12-24'), await loadExits('2026-12-23')]).toEqual([2, 0]);
  });
  it('hora não vira nome de livro', () => {
    for (const x of ['comecei a ler ontem às 16h', 'comecei a ler às 4', 'comecei a ler agora']) expect(readArea(x, '2026-12-24'), x).toBeNull();
  });
});
