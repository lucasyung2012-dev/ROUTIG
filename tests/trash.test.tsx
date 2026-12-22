import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createHabit, setHabitLog, softDeleteHabit } from '@/data/habitsRepo';
import { convertTask, createQuick, loadRouteDay } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { createTask, softDeleteTask, updateTask } from '@/data/tasksRepo';
import { loadTrash, purgeForever, restoreFromTrash } from '@/data/trashRepo';
import { softDeleteGoal } from '@/data/goalsRepo';
import { addDays, todayKey } from '@/domain/dates';
import { emptyHabitInput } from '@/domain/habits';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';
import { mergeRemote } from '@/domain/sync';
import { emptyTaskInput } from '@/domain/tasks';
import { TRASH_HOME } from '@/domain/trash';

const T = todayKey();
const dump = async () => {
  const out: Record<string, unknown[]> = {};
  for (const t of getDb().tables) out[t.name] = await t.toArray();
  return out;
};

beforeEach(() => {
  setDbForTests(new RoutigDB(`test-trash-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  window.location.hash = '#/';
});

describe('Lixeira de tudo', () => {
  it('toda tabela mapeada existe', () => {
    const names = getDb().tables.map((t) => t.name);
    for (const t of Object.keys(TRASH_HOME)) expect(names).toContain(t);
  });

  it('junta os módulos, restaura e apaga de vez com o que estava dentro', async () => {
    const h = await createHabit(emptyHabitInput(T, { name: 'Beber água' }));
    await setHabitLog(h.id, T, 1, '');
    const task = await createTask(emptyTaskInput({ title: 'Teste' }));
    await softDeleteHabit(h.id);
    await softDeleteTask(task.id);
    expect((await loadTrash()).map((e) => [e.module, e.label]).sort()).toEqual([['habits', 'Beber água'], ['tasks', 'Teste']]);
    await restoreFromTrash({ table: 'tasks', id: task.id });
    expect((await getDb().tasks.get(task.id))!.deletedAt).toBeNull();
    await purgeForever([{ table: 'habits', id: h.id }]);
    expect(await getDb().habits.count()).toBe(0);
    expect(await getDb().habitLogs.count()).toBe(0);
    expect(await loadTrash()).toEqual([]);
  });

  it('o que foi apagado de vez não volta do outro aparelho, e some de lá também', async () => {
    const { undo } = await createQuick(parseQuick('objetivo: tocar violão', T)!);
    await undo();
    const other = await dump(); // o outro aparelho ainda tem na lixeira
    const id = (await loadTrash())[0]!.id;
    await purgeForever([{ table: 'goals', id }]);
    const here = await dump();
    expect(mergeRemote(here, [other]).incoming.goals).toBeUndefined();
    const there = mergeRemote(other, [here]);
    expect(there.purged.goals).toEqual([id]);
    // Recuperado depois (updatedAt novo): fica.
    const revived = { ...other, goals: other.goals!.map((g) => ({ ...(g as object), updatedAt: '2999-01-01T00:00:00.000Z' })) };
    expect(mergeRemote(revived, [here]).purged.goals).toBeUndefined();
  });

  it('na tela: escolher, confirmar e esvaziar', async () => {
    await saveSettings({ ...defaultSettings(), onboarding: { completed: true, step: 0 } });
    const { undo } = await createQuick(parseQuick('objetivo: ler 12 livros', T)!);
    await undo();
    window.location.hash = '#/settings/trash';
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /ler 12 livros/i }));
    await user.click(screen.getByRole('button', { name: 'Apagar de vez' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Apagar de vez' }));
    expect(await screen.findByText('Lixeira vazia')).toBeInTheDocument();
    expect(await getDb().goals.count()).toBe(0);
  });
});

describe('tarefa, compromisso ou objetivo', () => {
  it('troca de tipo e desfaz', async () => {
    const task = await createTask(emptyTaskInput({ title: 'Tocar violão', dueDate: T, recurrence: { freq: 'daily', interval: 1, weekdays: [], pauses: [], exceptions: [], until: null } }));
    const r = await convertTask(task.id, 'goal');
    const g = (await getDb().goals.toArray())[0]!;
    expect([g.name, g.route!.perWeek, g.route!.icon]).toEqual(['Tocar violão', 7, 'music']);
    expect((await getDb().tasks.get(task.id))!.deletedAt).toBeTruthy();
    await r.undo();
    expect((await getDb().tasks.get(task.id))!.deletedAt).toBeNull();
    await updateTask(task.id, { dueTime: '18:30' });
    await convertTask(task.id, 'event');
    const e = (await getDb().events.toArray())[0]!;
    expect([e.title, e.startTime, e.recurrence?.freq]).toEqual(['Tocar violão', '18:30', 'daily']);
  });

  it('"+" entende prática sem data como objetivo', () => {
    expect(parseQuick('tocar violão', T)).toMatchObject({ kind: 'goal', title: 'Tocar violão', perWeek: null });
    expect(parseQuick('academia todo dia', T)).toMatchObject({ kind: 'goal', perWeek: 7 });
    expect(parseQuick('tocar violão amanhã', T)!.kind).toBe('task');
    expect(parseQuick('treinar às 18h', T)!.kind).toBe('event');
    expect(parseQuick('comprar cordas do violão', T)!.kind).toBe('task');
  });

  it('"até o final das férias" vira prazo do objetivo, e o ritmo cabe nele', async () => {
    await createQuick(parseQuick(`férias de ${+T.slice(8)}/${+T.slice(5, 7)} a ${+addDays(T, 27).slice(8)}/${+addDays(T, 27).slice(5, 7)}`, T)!);
    const i = parseQuick('Ler Hunger Games com 27 capítulos até o final das férias', T)!;
    expect(i).toMatchObject({ kind: 'goal', title: 'Ler Hunger Games', chapters: 27, untilSeason: true });
    await createQuick(i);
    const g = (await getDb().goals.toArray())[0]!;
    expect(g.deadline).toBe(addDays(T, 27));
    expect(g.route!.perWeek).toBe(7);
  });

  it('no editor: o horário é em botões e "Sem dia" tira o prazo', async () => {
    await saveSettings({ ...defaultSettings(), onboarding: { completed: true, step: 0 } });
    const task = await createTask(emptyTaskInput({ title: 'Lavar o tênis', dueDate: T }));
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Opções de Lavar o tênis' }));
    await user.click(await screen.findByRole('button', { name: /^Editar/ }));
    await user.click(await screen.findByRole('button', { name: '18 horas' }));
    await user.click(screen.getByRole('button', { name: '18:30' }));
    await waitFor(async () => expect((await getDb().tasks.get(task.id))!.dueTime).toBe('18:30'));
    await user.click(screen.getByRole('button', { name: 'Sem dia' }));
    await waitFor(async () => expect(await getDb().tasks.get(task.id)).toMatchObject({ dueDate: null, dueTime: null }));
  });
});

it('a prévia do tipo de dia não muda o dia', async () => {
  await createQuick(parseQuick('objetivo: tocar violão', T)!);
  expect((await loadRouteDay(T, T, 1, 'away')).stops.map((s) => s.minutes)).toEqual([5]);
  expect((await loadRouteDay(T, T, 1, 'busy')).stops.map((s) => s.minutes)).toEqual([10]);
  expect(await getDb().routeLogs.count()).toBe(0);
  await softDeleteGoal((await getDb().goals.toArray())[0]!.id);
});
