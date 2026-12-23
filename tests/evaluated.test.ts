import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { exerciseLine, parsePlan, planMissed, prepare, volume } from '@/domain/gym';
import { financeInsights } from '@/domain/insights';
import { parseHabit } from '@/domain/quickHabit';
import { parseMonies } from '@/domain/quickMoney';

const T = '2026-12-23';
describe('o que os avaliadores acharam', () => {
  it('a ficha não perde linha: tempo, faixa, até falhar, carga entre parênteses', () => {
    const text = 'Leg press 45 4x10 80kg\nAgachamento 3x10-12\nStiff 3x12 (15kg)\nBike 10 min\nPrancha 3x40s\nFlexão 3x até falhar\n12345';
    const l = parsePlan(text);
    expect(l.map((e) => exerciseLine(e, 'pt-BR'))).toEqual(['Leg press 45 4x10 80kg', 'Agachamento 3x10–12', 'Stiff 3x12 15kg', 'Bike 1x10 min', 'Prancha 3x40s', 'Flexão 3x até falhar']);
    expect(parsePlan(l.map((e) => exerciseLine(e, 'pt-BR')).join('\n'))).toEqual(l);
    expect(planMissed(text)).toEqual(['12345']);
    expect(prepare(l, [])[4]).toMatchObject({ unit: 's', sets: [{ reps: 40 }, {}, {}] });
    expect(volume([{ ex: 'Prancha', reps: 40, kg: 10, unit: 's' }, { ex: 'Supino', reps: 10, kg: 20 }])).toBe(200);
  });
  it('"amanhã cedo" é amanhã, e o remédio é duas vezes', () => {
    const p = (s: string) => parseAll(s, T, T, 980).plans.map((x) => [x.title, x.date, x.time]);
    expect(p('Não esquecer de comprar pão amanhã cedo')[0]!.slice(0, 2)).toEqual(['Comprar pão cedo', '2026-12-24']);
    expect(p('tomar remédio às 8 da manhã e às 8 da noite').map((x) => x[2])).toEqual(['08:00', '20:00']);
  });
  it('dias abreviados e dois gastos juntos', () => {
    expect(parseHabit('estudar inglês seg e qua', T)).toMatchObject({ title: 'Estudar inglês', weekdays: [1, 3] });
    expect(parseHabit('ter paciência', T)!.title).toBe('Ter paciência');
    expect(parseMonies('açai 12 e coca 6').map((m) => m.amount)).toEqual([12, 6]);
  });
  it('Insights soma o que gastou e o que entrou', () => {
    const e = (categoryId: string, amount: number, date = T) => ({ deletedAt: null, date, categoryId, amount });
    expect(financeInsights([], [], [], { from: '2026-12-01', to: '2026-12-31' } as Parameters<typeof financeInsights>[3], [e('a', 18), e('a', 300), e('b', 500), e('a', 9, '2026-11-02')], [{ id: 'a', kind: 'expense' }, { id: 'b', kind: 'income' }])).toMatchObject({ spent: 318, earned: 500 });
  });
});
