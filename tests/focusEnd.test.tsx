import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { loadActiveTimer, saveActiveTimer } from '@/data/focusRepo';
import { createGoal } from '@/data/goalsRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { emptyGoalInput } from '@/domain/goals';

describe('o foco se guarda sozinho', () => {
  beforeEach(async () => {
    localStorage.clear();
    setDbForTests(new RoutigDB(`test-fend-${Math.random().toString(36).slice(2)}`));
    const s = await loadSettings();
    await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
  });
  afterEach(() => {
    cleanup();
    window.location.hash = '';
  });

  it('do objetivo ao fim, sem botão de salvar', async () => {
    const user = userEvent.setup();
    const g = await createGoal({ ...emptyGoalInput(), name: 'Tocar violão' });
    window.location.hash = `#/goals/${g.id}`;
    const first = render(<App />);
    await user.click(await screen.findByRole('button', { name: /^Focar \d+ min$/ }, { timeout: 5000 }));
    await waitFor(async () => expect((await loadActiveTimer())?.ref).toEqual({ type: 'goal', id: g.id }));
    // Dez minutos depois.
    const timer = (await loadActiveTimer())!;
    first.unmount();
    await saveActiveTimer({ ...timer, startedAt: new Date(Date.now() - 600_000).toISOString(), runningSince: timer.runningSince! - 600_000 });
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /Encerrar/ }, { timeout: 5000 }));
    await waitFor(async () => expect(await getDb().focusSessions.toArray()).toMatchObject([{ actualMin: 10, ref: { type: 'goal', id: g.id } }]));
    expect(screen.queryByRole('button', { name: 'Salvar sessão' })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Não contar este foco' }));
    await waitFor(async () => expect((await getDb().focusSessions.toArray()).filter((x) => !x.deletedAt)).toHaveLength(0));
  }, 20_000);
});
