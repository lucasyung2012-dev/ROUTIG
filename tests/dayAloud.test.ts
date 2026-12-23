import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { glyphFor } from '@/domain/glyphs';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';

const T = '2026-12-23';
const hear = (s: string) => {
  const { acts, rest } = takeActs(spokenFix(s).text, T);
  const { facts, plans } = parseAll(rest, T, T, 980);
  return { acts, facts, plans };
};

/** Um dia inteiro ditado, sem vírgula nenhuma. */
describe('o dia falado', () => {
  it('não vira tarefa o que não aconteceu', () => {
    expect(hear('eu ia na academia mas não fui').acts).toMatchObject([{ type: 'not', title: 'Não fui na academia' }]);
  });
  it('separa as coisas sem vírgula', () => {
    expect(hear('comprar pão leite e ovo').acts).toMatchObject([{ type: 'list', items: ['Pão', 'Leite', 'Ovo'] }]);
    expect(hear('depois da academia tomar banho e jantar').plans.map((p) => p.title)).toEqual(['Tomar banho depois da academia', 'Jantar']);
    expect(hear('antes de dormir ler hunger games').plans.map((p) => p.title)).toEqual(['Ler hunger games antes de dormir']);
  });
  it('entende hora e duração com minutos', () => {
    expect(hear('estudei matemática uma hora e quinze').facts).toMatchObject([{ title: 'Estudei matemática', minutes: 75 }]);
    expect(hear('dentista às duas horas e quinze').plans).toMatchObject([{ title: 'Dentista', time: '14:15' }]);
    expect(hear('jantei pizza oito horas').facts).toMatchObject([{ at: 1200 }]);
    expect(hear('vou dormir às dez e acordar às seis e meia').plans).toMatchObject([{ date: T, time: '22:00' }, { date: '2026-12-24', time: '06:30' }]);
  });
  it('"o dia inteiro" ocupa o dia', () => {
    expect(hear('sábado o dia inteiro na casa da vó').plans).toMatchObject([{ kind: 'span', title: 'Casa da vó', date: '2026-12-26', endDate: '2026-12-26' }]);
  });
  it('dá nome ao gasto', () => {
    expect(hear('fui na padaria com meu pai e comprei pão gastei doze reais').facts.at(-1)).toMatchObject({ type: 'money', money: { title: 'Pão', amount: 12 } });
    expect(hear('fui no cinema gastei trinta reais').facts.at(-1)).toMatchObject({ type: 'money', money: { title: 'Cinema', amount: 30 } });
  });
  it('entende recado, humor e onde parou no livro', () => {
    expect(hear('minha mãe pediu pra eu lavar a louça').plans).toMatchObject([{ title: 'Lavar a louça' }]);
    expect(hear('tô de mal humor').facts).toMatchObject([{ type: 'mood', moods: ['angry'] }]);
    expect(hear('estou no capítulo oito de hunger games').facts).toMatchObject([{ type: 'did', upTo: 7 }]);
    expect(hear('ontem eu esqueci de marcar que eu li').facts).toMatchObject([{ title: 'Li', date: '2026-12-22' }]);
  });
  it('a mochila tem desenho de mochila', () => {
    expect(glyphFor('Arrumar a mochila')?.name).toBe('backpack');
    expect(glyphFor('Arrumar o armário')?.name).not.toBe('backpack');
  });
});
