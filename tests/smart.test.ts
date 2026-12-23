import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { addDays } from '@/domain/dates';
import { buildFilm, type Done } from '@/domain/history';
import { allIdeas, dealOne, dealThree, drawIdea, fitIdeas, learnTaste, type IdeaInput } from '@/domain/ideas';
import { buildMissions, type MissionInput } from '@/domain/missions';
import { parseQuick } from '@/domain/quickParse';
import type { RouteGoal } from '@/domain/route';
import { isExamTitle, studyDays, studyFor, uniqueExams } from '@/domain/study';
import { createQuick, completeStop, loadRouteDay, removeStop, skipStop, uncheckStop } from '@/data/routeRepo';
import { loadFilm, loadHistory, loadMissions, loadWeekPlan, saveWeekPlan } from '@/data/historyRepo';
import { getDb } from '@/data/db';

const T = '2026-12-22';
const did = (title: string, icon: Done['icon'], back = 0, refId = title, minutes = 20): Done => ({ date: addDays(T, -back), title, icon, minutes, source: 'goal', refId });

describe('prova dividida', () => {
  const e = { key: 'task:1', title: 'Prova de história', date: '2027-01-01', since: T };
  it('espalha até 5 partes antes da prova e termina na véspera', () => {
    expect(studyDays(e)).toEqual(['2026-12-23', '2026-12-26', '2026-12-28', '2026-12-30', '2026-12-31']);
    expect(studyDays({ ...e, date: '2026-12-24' })).toEqual(['2026-12-22', '2026-12-23']);
    expect(studyDays({ ...e, date: T })).toEqual([]);
  });
  it('um dia perdido passa para o seguinte; em dia, descansa', () => {
    expect(studyFor(e, T, [])).toBeNull();
    expect(studyFor(e, '2026-12-23', [])).toBe('read');
    expect(studyFor(e, '2026-12-24', [])).toBe('read');
    expect(studyFor(e, '2026-12-24', ['2026-12-23'])).toBeNull();
    expect(studyFor(e, '2026-12-26', ['2026-12-23'])).toBe('practice');
    expect(studyFor(e, '2026-12-31', ['2026-12-23'])).toBe('final');
    expect(studyFor(e, e.date, [])).toBeNull();
  });
  it('reconhece provas e não conta a mesma duas vezes', () => {
    expect(isExamTitle('Prova de História')).toBe(true);
    expect(isExamTitle('Provar o bolo')).toBe(false);
    expect(uniqueExams([e, { ...e, key: 'assess:9', title: 'P2 · História' }])).toHaveLength(1);
    expect(uniqueExams([e, { ...e, key: 'assess:9', title: 'Prova · Física' }])).toHaveLength(2);
  });
});

describe('Sorteia para mim', () => {
  const input = (over: Partial<IdeaInput> = {}): IdeaInput => ({ today: T, locale: 'pt-BR', history: [], books: [], songs: [], goals: [], ...over });
  const names = (o: Partial<IdeaInput>, kind: string) => allIdeas(input(o)).filter((i) => i.kind === kind).map((i) => i.name);
  it('livro puxa a continuação e outro do mesmo gênero, nunca um já lido', () => {
    const books = [{ title: 'Jogos Vorazes', finished: true }];
    expect(names({ books }, 'nextBook')).toEqual(['Em Chamas']);
    expect(names({ books }, 'likeBook')).toContain('Divergente');
    expect(names({ books }, 'film')).toEqual(['Jogos Vorazes']);
    expect(names({ books: [...books, { title: 'Em Chamas', finished: false }] }, 'nextBook')).toEqual(['A Esperança']);
  });
  it('futebol puxa tênis, violão puxa música nova, filme puxa filme', () => {
    expect(names({ history: [did('Futebol', 'sport', 200)] }, 'sport')).toContain('Tênis');
    expect(names({ history: [did('Futebol', 'sport'), did('Tênis', 'sport')] }, 'sport')).not.toContain('Tênis');
    const songs = names({ history: [did('Tocar violão', 'music')], songs: ['Asa Branca'] }, 'song');
    expect(songs.length).toBeGreaterThan(2);
    expect(songs).not.toContain('Asa Branca');
    expect(names({ history: [did('Cinema: Divertida Mente', 'party')] }, 'nextFilm')).toContain('Divertida Mente 2');
  });
  it('usa o histórico inteiro e lembra do que está parado', () => {
    const l = allIdeas(input({ history: [did('Estudar alemão', 'language', 300, 'g1')], goals: [{ id: 'g1', name: 'Estudar alemão', icon: 'language', minutes: 25 }] }));
    expect(l.find((i) => i.kind === 'resume')).toMatchObject({ goalId: 'g1', why: { kind: 'gap', count: 300 } });
    expect(l.some((i) => i.kind === 'speak')).toBe(true);
  });
  it('sempre tem ideia, e não repete a última', () => {
    const l = allIdeas(input());
    const first = drawIdea(l, [], () => 0)!;
    for (let r = 0; r < 1; r += 0.05) expect(drawIdea(l, [first.id], () => r)!.id).not.toBe(first.id);
    expect(drawIdea(l, l.map((i) => i.id), () => 0.99)).not.toBeNull();
  });
});

describe('missões da semana', () => {
  const g = (id: string, over: Partial<RouteGoal> = {}): RouteGoal => ({ id, name: id, milestones: [], ...over });
  const base: MissionInput = { week: '2026-12-21', goals: [], picks: [], weekCount: new Map(), exams: [], tasks: { done: 0, total: 0 }, days: 0, lastWeekDays: 0 };
  const book = g('l', { route: { icon: 'book', kind: 'book', minutes: 25, perWeek: 5, books: [{ title: 'Um', chapters: 10, read: 7 }] } });
  it('nada no app: só a missão de aparecer', () => expect(buildMissions(base).map((m) => m.id)).toEqual(['days']));
  it('livro acabando pede só o que falta; a meta não muda enquanto lê', () => {
    expect(buildMissions({ ...base, goals: [book] })[0]).toMatchObject({ kind: 'chapters', name: 'Um', done: 0, target: 3 });
    const after = { ...book, route: { ...book.route!, books: [{ title: 'Um', chapters: 10, read: 9 }] } };
    expect(buildMissions({ ...base, goals: [after], weekCount: new Map([['l', 2]]) })[0]).toMatchObject({ done: 2, target: 3 });
  });
  it('as escolhas do domingo vêm primeiro; provas e tarefas entram', () => {
    const goals = ['a', 'b', 'c', 'd'].map((x) => g(x));
    expect(buildMissions({ ...base, goals, picks: ['d', 'b'] }).map((m) => m.id)).toEqual(['goal:d', 'goal:b', 'days']);
    const all = buildMissions({ ...base, goals, exams: [{ exam: { key: 'task:1', title: 'Prova', date: '2026-12-26', since: T }, done: [T] }], tasks: { done: 1, total: 2 } });
    expect(all[0]).toMatchObject({ kind: 'study', done: 1, target: 3 });
    expect(all.some((m) => m.kind === 'tasks')).toBe(true);
  });
});

describe('parque e filme', () => {
  it('junta capítulos do mesmo livro e acha o maior embalo', () => {
    const f = buildFilm([did('Um: capítulo 1', 'book', 5), did('Um: capítulo 2', 'book', 4), did('Correr', 'sport', 3), did('Correr', 'sport', 0)]);
    expect(f).toMatchObject({ total: 4, days: 4, minutes: 80, run: 3 });
    expect(f.top[0]).toMatchObject({ title: 'Um', count: 2 });
  });
});

describe('férias até uma data', () => {
  it('começam hoje e vão até o dia dito', () => {
    expect(parseQuick('férias até 28/1', T)).toMatchObject({ kind: 'span', title: 'Férias', date: T, endDate: '2027-01-28' });
    expect(parseQuick('as férias vão até dia 28/1', T)).toMatchObject({ kind: 'span', title: 'Férias', endDate: '2027-01-28' });
    expect(parseQuick('férias de 20/12 até 31/1', T)).toMatchObject({ kind: 'span', date: '2026-12-20', endDate: '2027-01-31' });
  });
});

describe('no banco', () => {
  it('prova escrita no + vira estudo na rota, conta na missão e entra no filme', async () => {
    const { todayKey } = await import('@/domain/dates');
    const today = todayKey();
    const exam = addDays(today, 2);
    await createQuick(parseQuick(`prova de história ${Number(exam.slice(8))}/${Number(exam.slice(5, 7))}`, today)!);
    const db = getDb();
    await db.routeLogs.put({ id: `rday-${today}`, kind: 'day', date: today, title: '', icon: 'star', minutes: 0, source: null, refId: null, mode: 'free', createdAt: '', updatedAt: '', deletedAt: null, rev: 1 });
    const stop = (await loadRouteDay(today, today, 1)).stops.find((s) => s.source === 'study')!;
    expect(stop).toMatchObject({ title: 'Prova de história', from: 'study:read' });
    await completeStop(stop, today);
    expect((await loadRouteDay(today, today, 1)).stops.filter((s) => s.source === 'study' && !s.done)).toHaveLength(0);
    expect((await loadMissions(today, 1)).find((m) => m.kind === 'study')?.done).toBe(1);
    expect((await loadHistory()).map((d) => d.title)).toContain('Prova de história');
    expect((await loadFilm('range', `${today}_${today}`, today))?.film.total).toBe(1);
    expect(await loadFilm('goal', 'nao-existe', today)).toBeNull();
  });
  it('as escolhas da semana ficam guardadas', async () => {
    expect(await loadWeekPlan()).toMatchObject({ goalIds: [], closed: null });
    await saveWeekPlan({ week: '2026-12-21', goalIds: ['a'], closed: '2026-12-18', moods: { '2026-12-18': 3 } });
    expect(await loadWeekPlan()).toEqual({ week: '2026-12-21', goalIds: ['a'], closed: '2026-12-18', moods: { '2026-12-18': 3 } });
  });
  it('tirar da rota: só hoje, apagar de vez e desmarcar, sempre com volta', async () => {
    const { todayKey } = await import('@/domain/dates');
    const today = todayKey();
    const db = getDb();
    const goal = await createQuick(parseQuick('ler Um 10 capítulos', today)!);
    const find = async () => (await loadRouteDay(today, today, 1)).stops.find((s) => s.source === 'goal' && !s.done);
    const stop = (await find())!;
    const back = await skipStop(stop, today);
    expect(await find()).toBeUndefined();
    expect((await db.goals.get(stop.refId))!.deletedAt).toBeNull();
    expect((await loadHistory()).some((d) => d.refId === stop.refId)).toBe(false);
    await back();
    const restore = await removeStop((await find())!);
    expect(await find()).toBeUndefined();
    expect((await db.goals.get(stop.refId))!.deletedAt).not.toBeNull();
    await restore();
    await completeStop({ ...(await find())!, title: 'Um: capítulo 1' }, today);
    expect((await db.goals.get(stop.refId))!.route!.books[0]!.read).toBe(1);
    const done = (await loadRouteDay(today, today, 1)).stops.find((s) => s.done && s.refId === stop.refId)!;
    await uncheckStop(done, today);
    expect((await db.goals.get(stop.refId))!.route!.books[0]!.read).toBe(0);
    expect(await find()).toBeDefined();
    await goal.undo();
  });
});

describe('as três cartas do sorteio', () => {
  const pool = allIdeas({ today: '2026-12-23', locale: 'pt-BR', history: [{ date: '2026-12-22', title: 'Tocar violão', icon: 'music', minutes: 30, source: 'goal', refId: 'g1' }], books: [], songs: [], goals: [{ id: 'g1', name: 'Tocar violão', icon: 'music', minutes: 30 }, { id: 'g2', name: 'Ler', icon: 'book', minutes: 40, book: 'Em Chamas' }] });
  const now = { now: 15 * 60, free: 120, low: false };
  it('uma rápida, uma do objetivo e uma surpresa, sem repetir', () => {
    for (let r = 0; r < 1; r += 0.09) {
      const [q, g, s] = dealThree(fitIdeas(pool, {}, now), [], () => r);
      expect(q!.minutes).toBeLessThanOrEqual(15);
      expect(g!.goalId).toBeTruthy();
      expect(s!.goalId).toBeUndefined();
      expect(new Set([q!.id, g!.id, s!.id]).size).toBe(3);
    }
  });
  it('cabe no tempo e na hora: de noite não tem barulho nem esporte', () => {
    expect(fitIdeas(pool, {}, { ...now, free: 20 }).every((i) => i.minutes <= 20)).toBe(true);
    expect(fitIdeas(pool, {}, { ...now, now: 22.5 * 60 }).some((i) => i.icon === 'music' || i.kind === 'walk')).toBe(false);
  });
  it('o que é jogado fora aparece menos, e o que é feito, mais', () => {
    const i = pool.find((x) => x.kind === 'tidy')!;
    const weight = (t: Record<string, number>) => fitIdeas(pool, t, now).find((x) => x.id === i.id)!.weight;
    expect(weight(learnTaste({}, i, -1))).toBeLessThan(weight({}));
    expect(weight(learnTaste({}, i, 1))).toBeGreaterThan(weight({}));
    expect(dealOne('quick', [i], [i.id], [])).toBeNull();
  });
});
