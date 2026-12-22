import { describe, expect, it } from 'vitest';
import { addDays } from '@/domain/dates';
import { bestStreak, buildDay, computeStreak, dayMode, nextMark, shortName, usualPart, type DayInput, type RouteGoal, type RouteLog, type Stop } from '@/domain/route';

const D = '2026-12-22';
const goal = (id: string, over: Partial<RouteGoal> = {}): RouteGoal => ({ id, name: `Objetivo ${id}`, milestones: [], ...over });
const log = (date: string, refId: string): RouteLog => ({ id: `r${date}${refId}`, kind: 'done', date, title: refId, icon: 'star', minutes: 10, source: 'goal', refId, mode: null, createdAt: date, updatedAt: date, deletedAt: null, rev: 1 });
const fixed = (id: string, at: number | null): Stop => ({ key: id, source: 'event', refId: id, title: id, from: '', icon: 'food', minutes: 60, at, approx: false, done: false, short: false });
const day = (over: Partial<DayInput> = {}) => buildDay({ date: D, mode: 'free', goals: ['a', 'b', 'c', 'd', 'e', 'f'].map((i) => goal(i)), weekCount: new Map(), fixed: [], logs: [], ...over });

describe('rota do dia', () => {
  it('dia livre traz até 8 objetivos, corrido 3 de 10 min, fora 1 de 5 min', () => {
    expect(day()).toHaveLength(6);
    expect(day({ goals: Array.from({ length: 12 }, (_, i) => goal(`g${i}`)) })).toHaveLength(8);
    expect(day({ mode: 'busy' }).map((s) => s.minutes)).toEqual([10, 10, 10]);
    expect(day({ mode: 'away' }).map((s) => s.minutes)).toEqual([5]);
  });
  it('parada a mais entra fora do limite, mesmo com a semana cumprida ou já feita hoje', () => {
    const o = { mode: 'away' as const, extra: ['c'], weekCount: new Map([['c', 9]]), logs: [log(D, 'c')] };
    expect(day(o).filter((s) => !s.done).map((s) => s.refId)).toContain('c');
    expect(day({ mode: 'away', extra: ['a', 'b', 'c'] })).toHaveLength(4);
  });
  it('aprende a parte do dia só quando há um padrão claro', () => {
    expect(usualPart([8, 9])).toBeUndefined();
    expect(usualPart([8, 9, 20])).toBe('morning');
    expect(usualPart([8, 15, 20, 21])).toBeUndefined();
  });
  it('o prazo escrito no nome não aparece na tela', () => {
    expect(shortName('Ler Hunger Games até o final das ferias')).toBe('Ler Hunger Games');
    expect(shortName('Até o fim das férias')).toBe('Até o fim das férias');
  });
  it('concluir uma parada não troca as outras', () => {
    const before = day();
    const after = day({ logs: [log(D, before[0]!.refId)], weekCount: new Map([[before[0]!.refId, 1]]) });
    expect(after[0]!.done).toBe(true);
    expect(after.slice(1).map((s) => s.refId)).toEqual(before.slice(1).map((s) => s.refId));
  });
  it('o rodízio passa por todos os objetivos, e quem cumpriu a semana dá a vez', () => {
    const seen = new Set([0, 1, 2].flatMap((i) => day({ date: addDays(D, i) }).map((s) => s.refId)));
    expect(seen.size).toBe(6);
    expect(day({ weekCount: new Map([['a', 3]]) }).some((s) => s.refId === 'a')).toBe(false);
  });
  it('compromissos com hora ficam no lugar certo; dia vazio não quebra', () => {
    const s = day({ fixed: [fixed('almoco', 12 * 60), fixed('cedo', 8 * 60)] });
    expect(s[0]!.refId).toBe('cedo');
    expect(s.findIndex((x) => x.refId === 'almoco')).toBe(3);
    expect(day({ goals: [] })).toEqual([]);
  });
  it('livro mostra o capítulo da vez e passa para o próximo livro', () => {
    const route = { icon: 'book' as const, kind: 'book' as const, minutes: 25, perWeek: 5, books: [{ title: 'Um', chapters: 2, read: 2 }, { title: 'Dois', chapters: 9, read: 0 }] };
    expect(day({ goals: [goal('l', { route })] })[0]).toMatchObject({ title: 'Dois', from: 'chapter:1' });
    expect(day({ goals: [goal('l', { route: { ...route, books: [route.books[0]!] } })] })).toEqual([]);
  });
  it('tipo do dia: escolha da pessoa, viagem ou data festiva, compromissos longos', () => {
    const o = { override: null, away: false, busyMin: 0 };
    expect(dayMode(D, o)).toBe('free');
    expect(dayMode(D, { ...o, busyMin: 120 })).toBe('busy');
    expect(dayMode('2026-12-25', o)).toBe('away');
    expect(dayMode('2026-12-25', { ...o, override: 'free' })).toBe('free');
  });
});

describe('sequência', () => {
  const set = (...back: number[]) => new Set(back.map((n) => addDays(D, -n)));
  it('hoje em aberto não quebra; ao concluir, soma', () => {
    expect(computeStreak(set(1, 2, 3), D, 1)).toMatchObject({ days: 3, todayCounts: false });
    expect(computeStreak(set(0, 1, 2, 3), D, 1).days).toBe(4);
    expect(computeStreak(new Set(), D, 1)).toMatchObject({ days: 0, rests: 2 });
  });
  it('duas falhas na mesma semana viram folga; a terceira quebra', () => {
    // 22/12 é terça: 14 a 20/12 é a semana anterior (dias 2 a 8 atrás).
    expect(computeStreak(set(0, 1, 2, 5, 6), D, 1).days).toBe(5);
    expect(computeStreak(set(0, 1, 2, 6, 7), D, 1).days).toBe(3);
    expect(computeStreak(set(0, 2), D, 1)).toMatchObject({ days: 2, rests: 1 });
  });
  it('maior sequência, próximo marco e as folgas que ligam os dias', () => {
    expect(bestStreak(set(0, 20, 21, 22, 23, 24), 1)).toBe(5);
    expect(bestStreak(new Set(), 1)).toBe(0);
    expect([0, 7, 364, 365, 412].map(nextMark)).toEqual([3, 14, 365, 400, 500]);
    expect(computeStreak(set(0, 2), D, 1).rested).toEqual(['2026-12-21']);
    expect(computeStreak(set(0, 1), D, 1).rested).toEqual([]);
  });
});
