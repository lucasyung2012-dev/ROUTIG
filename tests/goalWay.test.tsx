import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createGoal } from '@/data/goalsRepo';
import { createHabit } from '@/data/habitsRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { bookTitle, guessWay, readTarget, wayOf } from '@/domain/goalWay';
import { emptyGoalInput } from '@/domain/goals';
import { emptyHabitInput } from '@/domain/habits';

describe('como você avança: adivinhado pelo nome', () => {
  it.each([
    ['Tocar violão', 'week'],
    ['Fazer Kumon todo dia', 'week'],
    ['Terminar de ler Hunger Games', 'book'],
    ['Ler Catching Fire até o fim das férias', 'book'],
    ['Terminar o jogo Colisão', 'end'],
    ['Juntar R$ 1.500', 'number'],
    ['Ler 12 livros', 'number'],
  ])('%s → %s', (name, way) => expect(guessWay(name)).toBe(way));

  it('lê o número e o nome do livro', () => {
    expect(readTarget('Juntar R$ 1.500 até março')).toEqual({ target: 1500, unit: 'R$' });
    expect(readTarget('Ler 12 livros')).toEqual({ target: 12, unit: 'livros' });
    expect(readTarget('Tocar violão')).toBeNull();
    expect(bookTitle('Terminar de ler Hunger Games até o fim das férias')).toBe('Hunger Games');
  });
});

describe('Goals sem termos confusos', () => {
  beforeEach(async () => {
    localStorage.clear();
    setDbForTests(new RoutigDB(`test-goalway-${Math.random().toString(36).slice(2)}`));
    const s = await loadSettings();
    await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
  });
  afterEach(() => {
    cleanup();
    location.hash = '';
  });

  it('criar com etapas: o app escolhe o jeito e a rota acompanha', async () => {
    location.hash = '#/goals';
    const user = userEvent.setup();
    render(<App />);
    await user.click((await screen.findAllByRole('button', { name: 'Novo objetivo' }, { timeout: 5000 }))[0]!);
    const d = await screen.findByRole('dialog');
    await user.type(within(d).getByLabelText(/^Nome/), 'Terminar o jogo');
    expect(within(d).getByRole('radio', { name: 'Tem fim' })).toBeChecked();
    await user.type(within(d).getByLabelText('Nova etapa'), 'Fase 1{Enter}');
    await user.type(within(d).getByLabelText('Nova etapa'), 'Fase 2');
    await user.click(within(d).getByRole('button', { name: 'Salvar' }));
    await waitFor(async () => {
      const g = (await getDb().goals.toArray())[0];
      expect(g?.route?.kind).toBe('steps');
      expect(g?.type).toBe('stages');
      expect(g?.milestones.map((m) => m.title)).toEqual(['Fase 1', 'Fase 2']);
      expect(wayOf(g!)).toBe('end');
    });
  });

  it('a tela tem só três partes: anota como está indo e mostra o hábito ligado sozinho', async () => {
    const g = await createGoal(emptyGoalInput({ name: 'Tocar violão', status: 'active' }));
    await createHabit({ ...emptyHabitInput('2026-12-01'), name: 'Violão' });
    location.hash = `#/goals/${g.id}`;
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Ligado a' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText('ligado sozinho')).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((x) => x.textContent)).toEqual(['Agora', 'Ligações', 'Rota']);
    expect(screen.queryByText(/qualitativ|marcos/i)).toBeNull();
    await user.type(screen.getByRole('textbox', { name: 'Como está indo' }), 'Aprendi Blackbird');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(async () => expect((await getDb().goalCheckins.toArray())[0]?.note).toBe('Aprendi Blackbird'));
  });

  it('objetivo antigo por nível continua com o nível ao editar', async () => {
    const g = await createGoal(emptyGoalInput({ name: 'Desenhar melhor', status: 'active', type: 'skill', levelTarget: 4 }));
    location.hash = `#/goals/${g.id}`;
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Editar objetivo' }, { timeout: 5000 }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Salvar' }));
    await waitFor(async () => expect((await getDb().goals.get(g.id))?.route?.kind).toBe('rhythm'));
    expect(await getDb().goals.get(g.id)).toMatchObject({ type: 'skill', levelTarget: 4 });
  });
});
