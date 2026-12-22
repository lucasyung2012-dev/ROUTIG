import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { saveBudgetCategory, saveBudgetEntry } from '@/data/financePlanRepo';
import { saveReportCard } from '@/data/reportCardRepo';
import { saveSettings } from '@/data/settingsRepo';
import { parseReportCard } from '@/domain/reportCard';
import { todayKey } from '@/domain/dates';
import { defaultSettings } from '@/domain/settings';

vi.setConfig({ testTimeout: 15000 });
const T = todayKey();

beforeEach(async () => {
  setDbForTests(new RoutigDB(`test-views-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  sessionStorage.clear();
  const s = defaultSettings();
  s.onboarding.completed = true;
  await saveSettings(s);
});

describe('cada parte do módulo abre sozinha', () => {
  it('Finanças: o mês primeiro; Categorias sem o cartão do módulo, e volta', async () => {
    const user = userEvent.setup();
    await saveBudgetCategory(null, 'Comida', 'expense', 100);
    const cat = (await getDb().budgetCategories.toArray())[0]!;
    await saveBudgetEntry(null, T, cat.id, 25, 'Lanche', T);
    window.location.hash = '#/finance';
    render(<App />);
    expect(await screen.findByText('Lanche')).toBeInTheDocument();
    expect(screen.queryByText('Moeda')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Categorias' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Categorias' })).toBeInTheDocument();
    expect(screen.queryByText('Gastou ou ganhou?')).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /^Comida/ })).toBeInTheDocument();
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Finanças' }));
    expect(await screen.findByText('Lanche')).toBeInTheDocument();
  });

  it('Academy: a matéria mostra um período de cada vez, e nenhuma parte antiga sumiu', async () => {
    const user = userEvent.setup();
    await saveReportCard(parseReportCard('Matéria;1º tri;2º tri\nMatemática;8,5;7'), null, { mean: 'Média', period: 'período', label: '2026' });
    window.location.hash = '#/academy';
    render(<App />);
    await user.click(await screen.findByRole('link', { name: /Matemática/ }));
    await user.click(await screen.findByRole('button', { name: /7,0.*2º tri/ }));
    expect(screen.getByRole('heading', { name: /2º tri/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /1º tri/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Histórico' }));
    expect(await screen.findByRole('dialog', { name: 'Histórico' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('tab', { name: 'Matéria' }));
    await user.click(screen.getByRole('button', { name: 'Aulas' }));
    expect(screen.getByRole('button', { name: 'Aulas' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('tab', { name: 'Revisar' }));
    expect(screen.getByRole('button', { name: 'Dúvidas' })).toBeInTheDocument();
  });
});
