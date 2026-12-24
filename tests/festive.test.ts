import { describe, expect, it } from 'vitest';
import { easterOf, festiveOf } from '@/domain/festive';
import { migrateSettings } from '@/domain/settings';

describe('tema das datas', () => {
  it('entra e sai pelo dia', () => {
    expect(['2026-11-30', '2026-12-01', '2026-12-24', '2026-12-27', '2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'].map((d) => festiveOf(d))).toEqual([null, 'xmas', 'xmas', 'xmas', null, 'newYear', 'newYear', 'newYear', null]);
  });
  it('Páscoa e Carnaval mudam com o ano, e o aniversário ganha de todos', () => {
    expect([2024, 2025, 2026, 2027].map(easterOf)).toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28']);
    // Terça de Carnaval de 2027: 9 de fevereiro.
    expect(['2027-02-04', '2027-02-05', '2027-02-09', '2027-02-10', '2027-02-11', '2027-03-20', '2027-03-21', '2027-03-28', '2027-03-29'].map((d) => festiveOf(d))).toEqual([null, 'carnival', 'carnival', 'carnival', null, null, 'easter', 'easter', null]);
    expect([festiveOf('2027-12-24', '12-24'), festiveOf('2027-05-02', '05-02')]).toEqual(['birthday', 'birthday']);
  });
  it('quem já usava o app começa com ele ligado, e desligar fica guardado', () => {
    expect(migrateSettings({ theme: 'dark' }).festive).toBe(true);
    expect(migrateSettings({ festive: false }).festive).toBe(false);
  });
});
