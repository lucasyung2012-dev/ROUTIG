import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StartOver } from '@/features/settings/StartOver';

const mocks = vi.hoisted(() => ({ local: vi.fn(), cloud: vi.fn(), key: '' }));
vi.mock('@/data/securityRepo', () => ({ eraseAllData: mocks.local }));
vi.mock('@/data/syncRepo', () => ({ eraseEverywhere: mocks.cloud, loadSyncState: () => ({ key: mocks.key }) }));
vi.mock('@/features/backup/BackupPasswordDialogs', () => ({ ExportBackupDialog: () => null }));
vi.mock('@/app/SettingsProvider', () => ({ useSettings: () => ({ t: (k: string) => k }) }));

beforeEach(() => {
  vi.useFakeTimers();
  mocks.local.mockReset().mockRejectedValue(new Error('x'));
  mocks.cloud.mockReset().mockRejectedValue(new Error('offline'));
  mocks.key = '';
});
afterEach(() => vi.useRealTimers());

const hold = async (name: string, ms: number) => {
  const b = screen.getByRole('button', { name });
  fireEvent.pointerDown(b);
  await act(() => vi.advanceTimersByTimeAsync(ms));
  fireEvent.pointerUp(b);
  await act(() => vi.advanceTimersByTimeAsync(4000));
};

it('soltar antes não apaga; segurar até o fim apaga uma vez', async () => {
  render(<StartOver />);
  fireEvent.click(screen.getByRole('button', { name: /startOver.title/ }));
  await hold('startOver.hold', 1500);
  expect(mocks.local).not.toHaveBeenCalled();
  await hold('startOver.hold', 3100);
  expect(mocks.local).toHaveBeenCalledTimes(1);
});

it('sincronizado e sem nuvem: nada some daqui sem outra confirmação', async () => {
  mocks.key = 'k';
  render(<StartOver />);
  fireEvent.click(screen.getByRole('button', { name: /startOver.title/ }));
  await hold('startOver.hold', 3100);
  expect(mocks.cloud).toHaveBeenCalledTimes(1);
  expect(mocks.local).not.toHaveBeenCalled();
  await hold('startOver.onlyHere', 3100);
  expect(mocks.local).toHaveBeenCalledTimes(1);
});
