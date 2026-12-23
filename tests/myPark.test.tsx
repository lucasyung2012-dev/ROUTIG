import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { RoutigDB, setDbForTests } from '@/data/db';
import { createGoal, setGoalStatus } from '@/data/goalsRepo';
import { loadPlan } from '@/data/myParkRepo';
import { completeStop, setGoalRoute } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { loadTown } from '@/data/townRepo';
import { addDays, todayKey } from '@/domain/dates';
import { emptyGoalInput } from '@/domain/goals';
import { CELLS, freeCells, moveCell, pickUp, plant, readPlan, seedsLeft, settle, stored, waiting } from '@/domain/myPark';
import { iconFor } from '@/domain/routeIcons';
import { defaultSettings } from '@/domain/settings';
import { nearest, partsAt, prizesFor, seedsEarned, STEPS, themeFor } from '@/domain/town';

const today = todayKey();
beforeEach(() => setDbForTests(new RoutigDB(`test-mypark-${Math.random().toString(36).slice(2)}`)));
const goal = (name: string) => createGoal({ ...emptyGoalInput(), name });
const did = (id: string, title: string, date = today) => completeStop({ key: `goal:${id}`, source: 'goal', refId: id, title, from: '', icon: iconFor(title), minutes: 10, at: null, approx: false, done: false, short: false }, date);
const book = (id: string, read: number, chapters: number) => setGoalRoute(id, { icon: 'book', kind: 'book', minutes: 20, perWeek: 7, books: [{ title: 'Hunger Games', chapters, read }] });

describe('parque: regras', () => {
  it('cada objetivo ganha a construção do assunto dele', () => {
    const t = (n: string) => themeFor(n, iconFor(n));
    expect(['Tocar violão', 'Ir na academia', 'Fazer Kumon', 'Estudar alemão', 'Estudar chinês', 'Desenvolver o jogo Colisão das IAs', 'Terminar meus aplicativos', 'Jogar futebol', 'Juntar 500 reais', 'Beber água', 'Aprender a desenhar'].map(t)).toEqual(['stage', 'gym', 'school', 'german', 'pagoda', 'lab', 'lab', 'field', 'bank', 'greenhouse', 'studio']);
    expect(themeFor('Ler Hunger Games', 'book', true)).toBe('tower');
  });
  it('torre: um andar por capítulo; sem fim marcado, as partes chegam aos poucos', () => {
    expect([0, 1, 8, 27].map((n) => partsAt(n, 27, 'tower'))).toEqual([0, 1, 8, 27]);
    expect(STEPS.map((n) => partsAt(n, null, 'stage'))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([1, 2, 3].map((n) => partsAt(n, 3, 'lab'))).toEqual([2, 5, 8]);
  });
  it('conserta o que veio estragado e nunca põe duas coisas no mesmo espaço', () => {
    const p = readPlan({ spots: { a: 5, b: 5, c: 999 }, looks: { a: 'stage', b: 'nave' }, gifts: ['wheel', 'nada'], decor: [{ cell: 5, kind: 'tree' }, { cell: 30, kind: 'wheel' }, { cell: 31, kind: 'wheel' }, { cell: 32, kind: 'pond' }] });
    expect(p).toMatchObject({ spots: { a: 5 }, looks: { a: 'stage' }, gifts: ['wheel'], decor: [{ cell: 30, kind: 'wheel' }, { cell: 32, kind: 'pond' }] });
    const q = settle(p, ['a', 'b', 'c']);
    const all = [...Object.values(q.spots), ...q.decor.map((d) => d.cell)];
    expect(new Set(all).size).toBe(5);
    expect(q.spots.a).toBe(5);
    expect(settle(q, ['b']).spots).toEqual({ b: q.spots.b });
    expect(freeCells(readPlan(null))).toHaveLength(CELLS);
  });
  it('plantar gasta muda, guardar devolve, prêmio não gasta e mover troca', () => {
    let p = plant(settle(readPlan({ gifts: ['wheel'] }), ['a']), 0, 'tree');
    expect(seedsLeft(2, p)).toBe(1);
    expect(plant(p, 0, 'pond')).toBe(p);
    const a = p.spots.a!;
    p = moveCell(p, 0, a);
    expect([p.spots.a, p.decor[0]!.cell]).toEqual([0, a]);
    expect(seedsLeft(2, pickUp(p, a))).toBe(2);
    expect(stored(p)).toEqual(['wheel']);
    p = plant(p, 1, 'wheel');
    expect([stored(p), seedsLeft(2, p)]).toEqual([[], 1]);
    expect(plant(p, 2, 'wheel')).toBe(p);
  });
  it('voltar rende: duas mudas por dia a partir do 7º, presente na volta e prêmio em cada marco', () => {
    const run = (n: number, from = '2026-03-02') => Array.from({ length: n }, (_, i) => addDays(from, i));
    expect(seedsEarned(run(6))).toBe(6);
    expect(seedsEarned(run(8))).toBe(6 + 2 * 2);
    // Uma folga não quebra; dez dias fora quebram, e a volta ganha 2 a mais.
    expect(seedsEarned([...run(6), '2026-03-09'])).toBe(6 + 2);
    expect(seedsEarned([...run(8), '2026-03-20'])).toBe(10 + 1 + 2);
    expect(prizesFor(14)).toEqual(['lanterns', 'campfire', 'carousel']);
    expect(waiting(prizesFor(7), readPlan({ gifts: ['lanterns'] }))).toEqual(['campfire']);
  });
});

describe('parque: com os dados de verdade', () => {
  it('conta por objetivo, vira monumento quando termina e sai quando é apagado', async () => {
    const v = await goal('Tocar violão');
    const b = await goal('Ler Hunger Games até o final das férias');
    await book(b.id, 8, 27);
    await did(v.id, 'Tocar violão', addDays(today, -1));
    const undo = await did(b.id, 'Hunger Games');
    let { town } = await loadTown(today, 0);
    expect(town).toMatchObject([{ theme: 'stage', n: 1, parts: 1, next: 2 }, { name: 'Ler Hunger Games', theme: 'tower', n: 9, parts: 9, full: 27, next: 1, unit: 'chapters' }]);
    expect(nearest(town)!.id).toBe(b.id);
    await undo();
    await setGoalStatus(v.id, 'done');
    ({ town } = await loadTown(today, 0));
    expect(town).toMatchObject([{ parts: 8, next: null, doneAt: today }, { n: 8 }]);
  });
  it('tela: mostra o que cresceu, abre o presente, coloca no parque e troca a construção', async () => {
    const s = defaultSettings();
    s.onboarding.completed = true;
    await saveSettings(s);
    const v = await goal('Tocar violão');
    for (const i of [2, 1, 0]) await did(v.id, 'Tocar violão', addDays(today, -i));
    window.location.hash = '#/my-park';
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Tocar violão abriu!' })).toBeInTheDocument();
    await waitFor(async () => expect((await loadPlan()).built[v.id]).toBe(3));
    await user.click(screen.getByRole('button', { name: /3 dias seguidos!/ }));
    expect(await screen.findByRole('heading', { name: 'Varal de lanternas para o seu parque!' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Colocar no parque' }));
    await user.click(screen.getByRole('button', { name: 'Lugar vazio 1' }));
    await waitFor(async () => expect(await loadPlan()).toMatchObject({ gifts: ['lanterns'], decor: [{ cell: 0, kind: 'lanterns' }] }));
    await user.click(await screen.findByRole('button', { name: 'Tocar violão. Palco, 2 de 8 partes' }));
    expect(screen.getByRole('link', { name: 'Começar agora' })).toHaveAttribute('href', `#/?begin=${v.id}`);
    await user.click(screen.getByRole('button', { name: 'Trocar' }));
    await user.click(screen.getByRole('radio', { name: 'Ateliê' }));
    await waitFor(async () => expect((await loadPlan()).looks[v.id]).toBe('studio'));
    expect(await screen.findByRole('button', { name: 'Tocar violão. Ateliê, 2 de 8 partes' })).toBeInTheDocument();
  });
});
