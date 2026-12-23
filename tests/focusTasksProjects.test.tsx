import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { loadActiveTimer, saveActiveTimer } from '@/data/focusRepo';
import { createProject, markStep } from '@/data/projectsRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { createTask } from '@/data/tasksRepo';
import { addDays, todayKey } from '@/domain/dates';
import { glyphOf } from '@/domain/glyphs';
import { emptyProjectInput, nextStepOf, progressWords } from '@/domain/projects';
import { emptyTaskInput } from '@/domain/tasks';
import { translate } from '@/i18n';

const step = (id: string, title: string, date: string | null = null) => ({ id, title, date, done: false, doneAt: null });

describe('Foco, Tarefas e Projetos', () => {
  beforeEach(async () => {
    localStorage.clear();
    setDbForTests(new RoutigDB(`test-ftp-${Math.random().toString(36).slice(2)}`));
    const s = await loadSettings();
    await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
  });
  afterEach(() => {
    cleanup();
    window.location.hash = '';
  });

  it('o passo com dia vem antes, e o que não existe não aparece na conta', () => {
    expect(nextStepOf([step('a', 'A'), step('b', 'B', '2026-12-25')])?.id).toBe('b');
    const t = (k: 'projects.stepsOf' | 'projects.tasksOf', v: { done: number; count: number }) => translate('pt-BR', k, v);
    const p = { tasksDone: 0, tasksTotal: 0, milestonesDone: 1, milestonesTotal: 4, phasesDone: 0, phasesTotal: 0, percent: 25 };
    expect(progressWords(t, p)).toBe('1 de 4 passos');
    expect(progressWords(t, { ...p, tasksDone: 1, tasksTotal: 1 })).toBe('1 de 4 passos · 1 de 1 tarefa');
  });

  it('feira de ciências não é mercado', () => {
    expect(glyphOf('Feira de ciências', 'task')?.name).toBe('flask-conical');
    expect(glyphOf('Ir na feira', 'task')?.name).toBe('shopping-cart');
  });

  it('o primeiro passo feito põe o projeto em andamento; pausado continua pausado', async () => {
    const a = await createProject(emptyProjectInput({ name: 'Site', milestones: [step('a', 'Tela')] }));
    const b = await createProject(emptyProjectInput({ name: 'Jogo', status: 'paused', milestones: [step('b', 'Som')] }));
    await markStep(a.id, 'a', true);
    await markStep(b.id, 'b', true);
    expect(await getDb().projects.get(a.id)).toMatchObject({ status: 'active', milestones: [{ done: true }] });
    expect((await getDb().projects.get(b.id))!.status).toBe('paused');
  });

  it('focar no projeto pergunta do passo e marca', async () => {
    const user = userEvent.setup();
    const p = await createProject(emptyProjectInput({ name: 'Site da banda', milestones: [step('a', 'Fazer a tela'), step('b', 'Publicar')] }));
    window.location.hash = `#/projects/${p.id}`;
    const first = render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Focar 25 min' }, { timeout: 5000 }));
    await waitFor(async () => expect((await loadActiveTimer())?.ref).toEqual({ type: 'project', id: p.id }));
    const timer = (await loadActiveTimer())!;
    first.unmount();
    await saveActiveTimer({ ...timer, startedAt: new Date(Date.now() - 600_000).toISOString(), runningSince: timer.runningSince! - 600_000 });
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /Encerrar/ }, { timeout: 5000 }));
    expect(await screen.findByText('Terminou “Fazer a tela”?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Terminei' }));
    await waitFor(async () => expect((await getDb().projects.get(p.id))!.milestones.map((m) => m.done)).toEqual([true, false]));
  }, 20_000);

  it('atrasadas passam para hoje e voltam ao desfazer', async () => {
    const user = userEvent.setup();
    const today = todayKey();
    const x = await createTask(emptyTaskInput({ title: 'Devolver o livro', dueDate: addDays(today, -2) }));
    window.location.hash = '#/tasks';
    render(<App />);
    expect(await screen.findByText('Atrasada há 2 dias', undefined, { timeout: 5000 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Passar para hoje' }));
    await waitFor(async () => expect((await getDb().tasks.get(x.id))!.dueDate).toBe(today));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(async () => expect((await getDb().tasks.get(x.id))!.dueDate).toBe(addDays(today, -2)));
  }, 20_000);
});
