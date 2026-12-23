import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { SettingsProvider } from '@/app/SettingsProvider';
import { ClockStep } from '@/ui/ClockStep';

it('toques rápidos não se perdem quando o banco demora a responder', async () => {
  function Slow() {
    const [v, set] = useState(1380);
    return <ClockStep label="Fui dormir" value={v} onChange={(x) => window.setTimeout(() => set(x), 60)} />;
  }
  render(
    <SettingsProvider>
      <Slow />
    </SettingsProvider>,
  );
  const more = await screen.findByRole('button', { name: /depois|later/i });
  for (let i = 0; i < 6; i++) {
    fireEvent.click(more);
    await new Promise((r) => setTimeout(r, 25));
  }
  expect(screen.getByText('23:30')).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 200));
  expect(screen.getByText('23:30')).toBeInTheDocument();
});
