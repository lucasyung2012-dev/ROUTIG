import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { dictate } from '@/domain/dictate';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';

const T = '2026-12-23'; // quarta-feira
const at = (h: number, m = 0) => new Date(2026, 11, 23, h, m);
const read = (s: string) => {
  const a = takeActs(spokenFix(s).text, T);
  return { acts: a.acts, ...parseAll(a.rest, T, T, 16 * 60) };
};
const titles = (s: string) => read(s).plans.map((p) => p.title);

describe('o que o ditado do celular escreve errado', () => {
  it('pausa para respirar não corta a ideia', () => expect(titles('Hoje eu quero. Estudar alemão. Fazer Kumon. E ir na academia')).toEqual(['Estudar alemão', 'Fazer Kumon', 'Ir na academia']));
  it('várias coisas sem vírgula nenhuma', () => {
    expect(titles('hoje eu quero estudar alemão fazer kumon ir na academia e tocar violão')).toEqual(['Estudar alemão', 'Fazer Kumon', 'Ir na academia', 'Tocar violão']);
    expect(titles('amanhã eu vou arrumar meu quarto lavar a louça e depois jogar bola')).toEqual(['Arrumar meu quarto', 'Lavar a louça', 'Jogar bola']);
  });
  it('Kumon no meio da fila', () => expect(titles('hoje eu quero estudar alemão fazer com mão ir na academia e tocar violão')).toEqual(['Estudar alemão', 'Fazer Kumon', 'Ir na academia', 'Tocar violão']));
  it('não separa o que é uma coisa só', () => {
    expect(dictate('quero terminar de ler o livro')).toBe('quero terminar de ler o livro');
    expect(titles('quero sair pra comprar um presente')).toEqual(['Sair pra comprar um presente']);
  });
  it.each(['fiz com mão hoje', 'fiz comum hoje', 'fiz com um hoje'])('%s é Kumon', (s) => expect(read(s).facts[0]).toMatchObject({ type: 'did', title: 'Fiz Kumon' }));
  it('"em comum" e "com um amigo" ficam como estão', () => {
    expect(dictate('temos muito em comum')).toBe('temos muito em comum');
    expect(dictate('jogar com um amigo')).toBe('jogar com um amigo');
  });
  it('hora por extenso, sem o "às"', () => {
    expect(read('amanhã eu tenho dentista três e meia da tarde').plans[0]).toMatchObject({ title: 'Dentista', date: '2026-12-24', time: '15:30' });
    expect(read('então amanhã tem almoço de família meio-dia e dez até duas').plans[0]).toMatchObject({ title: 'Almoço de família', time: '12:10', durationMin: 110 });
    expect(read('hoje à noite tem jantar na casa da minha tia às oito').plans[0]).toMatchObject({ title: 'Jantar na casa da minha tia', time: '20:00' });
  });
  it('"uma hora de alemão" é quanto tempo, e não à uma', () => expect(read('amanhã uma hora de alemão').plans[0]).toMatchObject({ title: 'Alemão', time: null, durationMin: 60 }));
  it('todos os gastos da frase', () => expect(read('gastei vinte e cinco reais no lanche e quinze no uber').facts.map((f) => f.type === 'money' && [f.money.title, f.money.amount])).toEqual([['Lanche', 25], ['Uber', 15]]));
  it('mil e duzentos é um número só', () => expect(read('gastei mil e duzentos no celular').facts).toMatchObject([{ money: { amount: 1200 } }]));
  it('acordei agora vale a hora de agora', () => {
    expect(dictate('eu acordei agora', at(9, 16))).toBe('eu acordei às 9:16');
    expect(dictate('acabei de acordar são nove e quinze', at(9, 16))).toBe('acordei às 9:15');
  });
  it('vou dormir agora só é sono de noite', () => {
    expect(dictate('vou dormir agora', at(23, 5))).toBe('fui dormir às 23:05');
    expect(dictate('vou dormir agora', at(14))).toBe('vou dormir agora');
  });
  it('uma anotação fica como foi dita', () => expect(dictate('anota que três da tarde. É cedo')).toBe('anota que três da tarde. É cedo'));
  it('arrumar duas vezes não muda mais nada', () => {
    for (const s of ['Hoje eu quero. Estudar alemão. Fazer Kumon', 'dentista três e meia da tarde', 'amanhã uma hora de alemão', 'fiz supino três de dez com quarenta quilos']) expect(dictate(dictate(s))).toBe(dictate(s));
  });
  it('urgente dito no começo vira prioridade', () => expect(read('urgente entregar o trabalho de ciências até sexta').plans[0]).toMatchObject({ title: 'Entregar o trabalho de ciências', priority: 'urgent' }));
});
