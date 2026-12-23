import { describe, expect, it } from 'vitest';
import { clashOf, likelyTimes, twinOf } from '@/domain/clash';
import { parseQuick } from '@/domain/quickParse';

const b = (title: string, time: string, minutes: number, date = '2026-12-23') => ({ title, date, time, minutes });
describe('o "+" pergunta e avisa', () => {
  it('acha o que bate e a próxima hora livre', () => {
    const busy = [b('Kumon', '15:00', 60), b('Jantar', '16:00', 30), b('Outro dia', '15:00', 60, '2026-12-24')];
    expect(clashOf(b('Dentista', '15:30', 45), busy)).toMatchObject({ with: { title: 'Kumon' }, free: '16:30' });
    // Encostar não é bater.
    expect(clashOf(b('Dentista', '14:00', 60), busy)).toBeNull();
    expect(clashOf(b('Filme', '22:30', 60), [b('Aula', '22:00', 60)])?.free).toBeNull();
  });
  it('percebe o repetido', () => {
    expect(twinOf({ title: 'dentista', date: '2026-12-23' }, [b('Dentista', '15:00', 60)])?.time).toBe('15:00');
  });
  it('pergunta só o que falta', () => {
    expect(parseQuick('dentista amanhã', '2026-12-22')).toMatchObject({ guess: '09:00', approx: true });
    expect(parseQuick('dentista amanhã às 15h', '2026-12-22')?.guess).toBeUndefined();
    expect(parseQuick('dentista', '2026-12-22')?.noDay).toBe(true);
    expect(parseQuick('ler um livro', '2026-12-22')?.noDay).toBeUndefined();
    expect(likelyTimes('20:00')).toContain('19:30');
  });
});
