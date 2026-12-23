import { expect, it } from 'vitest';
import { saidDay } from '@/domain/saidDay';

it('tira o dia da frase e devolve a data', () => {
  expect(saidDay('lanche 25 ontem', '2026-12-23')).toEqual({ text: 'lanche 25', date: '2026-12-22' });
  expect(saidDay('anteontem corrida 5 km', '2026-12-23')).toEqual({ text: 'corrida 5 km', date: '2026-12-21' });
  expect(saidDay('uber 18', '2026-12-23')).toEqual({ text: 'uber 18', date: '2026-12-23' });
});
