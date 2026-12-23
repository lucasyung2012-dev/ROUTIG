import { useState } from 'react';
import { beforeEach, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { Input } from '@/ui/Field';

beforeEach(() => setDbForTests(new RoutigDB(`t-num-${Math.random()}`)));

function Box() {
  const [v, setV] = useState(1);
  return (
    <>
      <Input aria-label="n" type="number" value={v} onChange={(e) => setV(Math.max(1, Number(e.target.value) || 1))} />
      <output>{v}</output>
    </>
  );
}
it('dá para apagar o número e pôr outro; vazio volta ao que estava guardado', () => {
  render(<Box />);
  const n = screen.getByLabelText<HTMLInputElement>('n');
  n.focus();
  fireEvent.change(n, { target: { value: '' } });
  expect(n.value).toBe('');
  fireEvent.change(n, { target: { value: '5' } });
  expect([n.value, screen.getByRole('status').textContent]).toEqual(['5', '5']);
  fireEvent.change(n, { target: { value: '' } });
  fireEvent.blur(n);
  expect(n.value).toBe('1');
});

it('hábito por semana: escolhe de 1 a 7 com um toque e guarda', async () => {
  localStorage.clear();
  const s = await loadSettings();
  await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
  location.hash = '#/habits';
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: /Novo hábito/ }, { timeout: 6000 }))[0]!);
  fireEvent.change(await screen.findByLabelText('Nome'), { target: { value: 'Correr' } });
  fireEvent.click(screen.getByRole('radio', { name: 'Vezes por semana' }));
  const four = screen.getByRole('button', { name: '4' });
  fireEvent.click(four);
  expect(four.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Criar hábito' }));
  await screen.findByText('Hábito criado.').catch(() => undefined);
  const [h] = await getDb().habits.toArray();
  expect(JSON.stringify(h)).toMatch(/"period":"week","times":4/);
}, 20000);
