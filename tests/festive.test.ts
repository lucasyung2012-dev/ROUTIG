import { describe, expect, it } from 'vitest';
import { festiveOf } from '@/domain/festive';
import { migrateSettings } from '@/domain/settings';

describe('tema das datas', () => {
  it('entra e sai pelo dia', () => {
    expect(['2026-11-30', '2026-12-01', '2026-12-24', '2026-12-27', '2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'].map((d) => festiveOf(d))).toEqual([null, 'xmas', 'xmas', 'xmas', null, 'newYear', 'newYear', 'newYear', null]);
  });
  it('quem já usava o app começa com ele ligado, e desligar fica guardado', () => {
    expect(migrateSettings({ theme: 'dark' }).festive).toBe(true);
    expect(migrateSettings({ festive: false }).festive).toBe(false);
  });
});
