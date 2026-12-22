import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { loadPlan } from '@/data/myParkRepo';
import { saveSettings } from '@/data/settingsRepo';
import { completeStop } from '@/data/routeRepo';
import { addDays, todayKey } from '@/domain/dates';
import { parkOf, type Done } from '@/domain/history';
import { CELLS, freeCells, grown, moveCell, nearest, pickUp, plant, readPlan, seedsLeft } from '@/domain/myPark';
import { defaultSettings } from '@/domain/settings';

const did = (icon: Done['icon'], date: string): Done => ({ date, title: 'x', icon, minutes: 5, source: 'task', refId: date });
beforeEach(() => setDbForTests(new RoutigDB(`test-mypark-${Math.random().toString(36).slice(2)}`)));

describe('meu parque: regras', () => {
  it('conserta o que veio estragado e nunca põe duas coisas no mesmo espaço', () => {
    const p = readPlan({ places: { library: 5, court: 5, stage: 999 }, decor: [{ cell: 5, kind: 'tree' }, { cell: 30, kind: 'tree' }, { cell: 30, kind: 'pond' }, { cell: 31, kind: 'dragão' }] });
    const all = [...Object.values(p.places), ...p.decor.map((d) => d.cell)];
    expect(new Set(all).size).toBe(all.length);
    expect(p.decor).toEqual([{ cell: 30, kind: 'tree' }]);
    expect(freeCells(readPlan(null))).toHaveLength(CELLS - 7);
  });
  it('uma muda por dia; plantar gasta, guardar devolve, mover troca', () => {
    const park = parkOf([did('book', '2026-12-01'), did('book', '2026-12-01'), did('task', '2026-12-02')]);
    let p = readPlan(null);
    expect(seedsLeft(park, p)).toBe(2);
    p = plant(p, 0, 'tree');
    expect(seedsLeft(park, p)).toBe(1);
    expect(plant(p, 0, 'pond')).toBe(p);
    const lib = p.places.library;
    p = moveCell(p, 0, lib);
    expect(p.places.library).toBe(0);
    expect(p.decor[0]!.cell).toBe(lib);
    expect(seedsLeft(park, pickUp(p, lib))).toBe(2);
    expect(grown(park, p)).toEqual(['library']);
    expect(nearest(park)!.id).not.toBe('library');
  });
});

describe('meu parque: tela', () => {
  it('mostra o que abriu, planta num lugar vazio e fica guardado', async () => {
    const s = defaultSettings();
    s.onboarding.completed = true;
    await saveSettings(s);
    const today = todayKey();
    const stop = { key: 'x', source: 'goal' as const, refId: 'g', title: 'Ler', from: '', icon: 'book' as const, minutes: 10, at: null, approx: false, done: false, short: true };
    const at = new Date().toISOString();
    await getDb().routeLogs.add({ id: 'r1', kind: 'done', date: addDays(today, -1), title: 'Ler', icon: 'book', minutes: 10, source: 'task', refId: 't', mode: null, createdAt: at, updatedAt: at, deletedAt: null, rev: 1 });
    await completeStop(stop, today).catch(() => undefined);
    window.location.hash = '#/my-park';
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Biblioteca abriu!' })).toBeInTheDocument();
    await waitFor(async () => expect((await loadPlan()).seen.library).toBe(1));
    await user.click(screen.getAllByRole('button', { name: 'Fechar' }).at(-1)!);
    await user.click(screen.getByRole('button', { name: /^Plantar/ }));
    await user.click(screen.getByRole('radio', { name: 'Fonte' }));
    await user.click(screen.getByRole('button', { name: 'Lugar vazio 1' }));
    await waitFor(async () => expect((await loadPlan()).decor).toEqual([{ cell: 0, kind: 'fountain' }]));
    expect(await screen.findByRole('button', { name: 'Fonte' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Laboratório. Trabalhe num jogo ou app para abrir' }));
    expect(await screen.findByRole('link', { name: 'Ver projetos' })).toBeInTheDocument();
  });
});
