import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createHabit } from '@/data/habitsRepo';
import { loadRouteDay } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { createTask } from '@/data/tasksRepo';
import { todayKey } from '@/domain/dates';
import { emptyHabitInput } from '@/domain/habits';
import { defaultSettings } from '@/domain/settings';
import { emptyTaskInput } from '@/domain/tasks';

vi.setConfig({ testTimeout: 20000 });
const T = todayKey();

beforeEach(async () => {
  setDbForTests(new RoutigDB(`test-painel-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  sessionStorage.clear();
  const s = defaultSettings();
  s.onboarding.completed = true;
  await saveSettings(s);
  window.location.hash = '#/painel';
});

// Aqui não há desenho: a página tem de funcionar igual sem a paisagem.
describe('o Painel usa os dados de verdade', () => {
  it('a bordo: começar, chegar antes e carimbar concluem a tarefa e guardam o foco', async () => {
    const task = await createTask(emptyTaskInput({ title: 'Revisar história', dueDate: T, minutes: 20 }));
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Começar' }, { timeout: 8000 }));
    expect(await screen.findByText('Pode largar o celular. O ônibus segue sozinho.')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Cheguei antes' }));
    await user.type(await screen.findByRole('textbox'), 'Li dois capítulos');
    await user.click(screen.getByRole('button', { name: 'Carimbar' }));
    await waitFor(async () => expect((await getDb().tasks.get(task.id))?.completedAt).toBeTruthy());
    expect((await getDb().focusSessions.toArray()).map((s) => s.notes)).toEqual(['Li dois capítulos']);
    expect(await screen.findByText('Linha completa', {}, { timeout: 5000 })).toBeInTheDocument();
  });
  it('parada de verdade: o ônibus espera, e "Voltei" marca', async () => {
    const task = await createTask(emptyTaskInput({ title: 'Ir ao cinema', dueDate: T }));
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Ir para a parada' }, { timeout: 8000 }));
    await user.click(await screen.findByRole('button', { name: 'Usar o app' }));
    expect(await screen.findByText('Você está na parada')).toBeInTheDocument();
    expect((await getDb().tasks.get(task.id))?.completedAt).toBeFalsy();
    await user.click(screen.getByRole('button', { name: 'Voltei' }));
    await waitFor(async () => expect((await getDb().tasks.get(task.id))?.completedAt).toBeTruthy());
    expect(await getDb().focusSessions.count()).toBe(0);
  });
  it('o hábito do dia marca e desmarca com um toque', async () => {
    await createHabit(emptyHabitInput(T, { name: 'Beber água' }));
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /Beber água/ }, { timeout: 8000 }));
    await waitFor(async () => expect((await loadRouteDay(T, T, 1)).habits[0]!.done).toBe(true));
    await user.click(await screen.findByRole('button', { name: /Beber água/, pressed: true }));
    await waitFor(async () => expect((await loadRouteDay(T, T, 1)).habits[0]!.done).toBe(false));
  });
});
