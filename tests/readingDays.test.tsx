import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { markDay, moveDay, readTo, redate, setChapters } from '@/data/bookRepo';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createGoal } from '@/data/goalsRepo';
import { loadHistory } from '@/data/historyRepo';
import { createItem } from '@/data/libraryRepo';
import { loadRouteDay, setDayMode, setGoalRoute } from '@/data/routeRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { bookState, datesOf, guessUnit, logOf, movedLog, redated } from '@/domain/books';
import { addDays, todayKey } from '@/domain/dates';
import { emptyGoalInput } from '@/domain/goals';
import { readMark } from '@/domain/route';
import { clampCenter, cropRect } from '@/ui/photo';

const T = todayKey();
const Y = addDays(T, -1);
const Z = addDays(T, -2);
const name = (b: string, n: number) => `${b}: capítulo ${n}`;
const book = (title: string) => createItem({ kind: 'book', title, author: '', url: '', folder: '', category: '', tags: [], collectionIds: [], favorite: false, readStatus: 'reading', notes: '' });
const item = async (id: string) => (await getDb().libraryItems.get(id))!;
const state = async (id: string) => bookState(await item(id), await getDb().goals.toArray());
const done = async (d: string) => (await loadRouteDay(d, d, 1)).stops.filter((x) => x.done).map((x) => x.title);

beforeEach(async () => {
  localStorage.clear();
  setDbForTests(new RoutigDB(`test-rd-${Math.random().toString(36).slice(2)}`));
  const s = await loadSettings();
  await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
});
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('dias de leitura', () => {
  it('sabe o dia de cada capítulo, e a ordem nunca se inverte', () => {
    expect(datesOf({ [Y]: 1, [T]: 2 }, 5)).toEqual([null, null, Y, T, T]);
    expect(datesOf({ [T]: 3 }, 0)).toEqual([]);
    expect(datesOf({ [Y]: 2, [T]: 1 }, 2)).toEqual([Y, T]);
    expect(redated([null, Y, T], 3, Z)).toEqual([null, Z, Z]);
    expect(redated([Z, Z, T], 1, Y)).toEqual([Y, Y, T]);
    expect(redated([Z, Y, T], 2, null)).toEqual([null, null, T]);
    expect(logOf([null, Y, Y, T])).toEqual({ [Y]: 2, [T]: 1 });
  });
  it('voltar tira do dia em que foi lido, não inventa outro', () => {
    expect(movedLog({ [Y]: 1 }, -1, T)).toEqual({});
    expect(movedLog({ [Y]: 2, [T]: 1 }, -2, T)).toEqual({ [Y]: 1 });
    expect(movedLog({}, -1, T)).toEqual({});
  });
  it('sem objetivo: muda o dia, a rota acompanha, e desfaz', async () => {
    const id = (await book('O Hobbit')).id;
    await setChapters(id, 10);
    await readTo(id, 2, name);
    const undo = await redate(id, 2, Y, name);
    expect((await item(id)).readLog).toEqual({ [Y]: 2 });
    expect((await loadHistory()).map((h) => h.date)).toEqual([Y]);
    await undo();
    expect((await item(id)).readLog).toEqual({ [T]: 2 });
    expect((await loadHistory()).map((h) => h.date)).toEqual([T]);
  });
  it('com objetivo: a parada muda de dia sem mexer nos capítulos', async () => {
    const g = await createGoal(emptyGoalInput({ name: 'Ler O Hobbit', status: 'active' }));
    await setGoalRoute(g.id, { icon: 'book', kind: 'rhythm', minutes: 20, perWeek: 7, books: [] });
    const id = (await book('O Hobbit')).id;
    await setChapters(id, 10);
    await readTo(id, 1, name);
    expect(await done(T)).toEqual(['O Hobbit: capítulo 1']);
    const undo = await redate(id, 1, Y, name);
    expect(await done(T)).toEqual([]);
    expect(await done(Y)).toEqual(['O Hobbit: capítulo 1']);
    expect(await state(id)).toMatchObject({ read: 1, log: { [Y]: 1 } });
    await undo();
    expect(await done(T)).toEqual(['O Hobbit: capítulo 1']);
    expect(await done(Y)).toEqual([]);
    // Desmarcar tira a parada; desfazer devolve o dia certo, não hoje.
    await redate(id, 1, Y, name);
    const back = await readTo(id, 0, name);
    expect(await state(id)).toMatchObject({ read: 0, log: {} });
    expect(await done(Y)).toEqual([]);
    await back();
    expect(await state(id)).toMatchObject({ read: 1, log: { [Y]: 1 } });
    expect(await done(Y)).toEqual(['O Hobbit: capítulo 1']);
    expect(await done(T)).toEqual([]);
  });
});

describe('nem todo livro tem capítulos', () => {
  it('quadrinhos começam em edições', () => {
    expect(guessUnit({ title: 'Secret Wars', author: '', tags: [] })).toBe('issues');
    expect(guessUnit({ title: 'Dom Casmurro', author: 'Machado de Assis', tags: [] })).toBe('chapters');
  });
  it('edições entram na rota com o nome certo', async () => {
    const g = await createGoal(emptyGoalInput({ name: 'Ler Secret Wars', status: 'active' }));
    await setGoalRoute(g.id, { icon: 'book', kind: 'rhythm', minutes: 20, perWeek: 7, books: [] });
    const id = (await book('Secret Wars')).id;
    await setDayMode(T, 'free');
    await setChapters(id, 9, 'issues');
    expect(await state(id)).toMatchObject({ unit: 'issues', chapters: 9 });
    const stop = (await loadRouteDay(T, T, 1)).stops.find((x) => x.refId === g.id)!;
    expect(readMark(stop.from)).toEqual({ n: '1', unit: 'issues' });
    // Trocar para páginas recomeça a conta e devolve o objetivo ao ritmo; desfazer traz tudo de volta.
    await readTo(id, 3, name);
    const undo = await setChapters(id, 320, 'pages');
    expect(await state(id)).toMatchObject({ unit: 'pages', chapters: 320, read: 0, goal: { id: g.id } });
    expect((await getDb().goals.get(g.id))!.route).toMatchObject({ kind: 'rhythm', books: [] });
    await undo();
    expect(await state(id)).toMatchObject({ unit: 'issues', chapters: 9, read: 3, log: { [T]: 3 } });
  });
  it('sem divisão: marca o dia e muda o dia', async () => {
    const id = (await book('O Pequeno Príncipe')).id;
    await setChapters(id, 0, 'none');
    await markDay(id, T, name);
    expect((await item(id)).readLog).toEqual({ [T]: 1 });
    await moveDay(id, T, Y, name);
    expect((await item(id)).readLog).toEqual({ [Y]: 1 });
    await moveDay(id, Y, null, name);
    expect((await item(id)).readLog).toEqual({});
  });
  it('na tela: escolher edições, marcar e dizer que foi ontem', async () => {
    const user = userEvent.setup();
    const id = (await book('Secret Wars')).id;
    window.location.hash = `#/library/${id}`;
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Edições', pressed: true }, { timeout: 5000 })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Salvar' })[0]!);
    await user.click(await screen.findByRole('button', { name: 'Li a edição 1' }));
    await waitFor(async () => expect((await item(id)).readLog).toEqual({ [T]: 1 }));
    await user.click(await screen.findByRole('button', { name: 'Edição 1', pressed: true }));
    await user.click(await screen.findByRole('button', { name: 'Ontem' }));
    await waitFor(async () => expect((await item(id)).readLog).toEqual({ [Y]: 1 }));
    expect((await item(id)).read).toBe(1);
  }, 20_000);
});

describe('corte da foto', () => {
  it('cabe na foto e nunca sai dela', () => {
    expect(cropRect(400, 300, 3 / 4, 1, { x: 0.5, y: 0.5 })).toEqual({ x: 87.5, y: 0, w: 225, h: 300 });
    const r = cropRect(400, 300, 1, 2, { x: 0, y: 1 });
    expect(r).toEqual({ x: 0, y: 150, w: 150, h: 150 });
    expect(clampCenter(400, 300, 4 / 3, 1, { x: 0.9, y: 0.1 })).toEqual({ x: 0.5, y: 0.5 });
  });
});
