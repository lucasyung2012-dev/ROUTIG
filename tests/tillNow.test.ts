import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { spokenFix } from '@/domain/quickTitle';

/** Dito à 1:03 da manhã do dia 25. */
const T = '2026-12-25';
const run = (s: string, page = T, today = T) => parseAll(spokenFix(s).text, today, page, 63);

describe('"até agora" e "de Natal"', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 25, 1, 3)); });
  afterEach(() => { vi.useRealTimers(); });
  const said = 'Festa de véspera de Natal com os primos das 19:07 até agora';

  it('na folha de ontem: o nome fica inteiro e a festa acaba agora', () => {
    expect(run(said, '2026-12-24').facts).toMatchObject([{ title: 'Festa de véspera de Natal com os primos', date: '2026-12-24', at: 1147, minutes: 356 }]);
  });
  it('de madrugada, o que começou às 19h foi ontem', () => {
    expect(run(said).plans).toMatchObject([{ title: 'Festa de véspera de Natal com os primos', date: '2026-12-24', time: '19:07', durationMin: 356 }]);
    expect(run('joguei videogame das 21h até agora').facts).toMatchObject([{ title: 'Joguei videogame', date: '2026-12-24', at: 1260, minutes: 243 }]);
  });
  it('Natal no meio do nome fica no lugar, e o presente é para antes', () => {
    const q = (s: string) => run(s, '2026-12-20', '2026-12-20').plans[0]!;
    expect([q('almoço de Natal na casa da vó'), q('Natal na casa da vó')].map((x) => [x.title, x.date])).toEqual([['Almoço de Natal na casa da vó', T], ['Natal na casa da vó', T]]);
    expect(q('comprar presente de Natal')).toMatchObject({ title: 'Comprar presente de Natal', kind: 'task', date: '2026-12-24' });
  });
});
