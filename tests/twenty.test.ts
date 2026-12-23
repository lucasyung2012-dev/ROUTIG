import { beforeEach, describe, expect, it, vi } from 'vitest';
import { takeActs } from '@/domain/talkAct';
import { parseAll } from '@/domain/dayTalk';
import { spokenFix } from '@/domain/quickTitle';
import { usualMinutes } from '@/domain/route';

const T = '2026-12-23';
const say = (x: string) => {
  const a = takeActs(spokenFix(x).text, T);
  return { acts: a.acts, ...parseAll(a.rest, T, T, 980) };
};

describe('passo pelo app inteiro: o "+"', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 16, 20) });
    return () => vi.useRealTimers();
  });

  it('trocar por um dia muda o dia; por outra coisa, muda o nome', () => {
    expect(say('troca o jantar na vó por sexta').acts).toMatchObject([{ type: 'move', q: 'Jantar na vó', date: '2026-12-25' }]);
    expect(say('troca o Kumon de hoje por amanhã').acts).toMatchObject([{ type: 'move', q: 'Kumon', from: T, date: '2026-12-24' }]);
    expect(say('troca o Kumon por natação').acts).toMatchObject([{ type: 'rename', title: 'Natação' }]);
  });

  it('"já devolvi" é passado', () => {
    expect(say('já devolvi o livro').facts).toMatchObject([{ type: 'did', title: 'Devolvi o livro' }]);
  });

  it('chuva e espera não viram tarefa', () => {
    for (const x of ['me avisa se chover', 'tô esperando as férias']) expect(say(x).plans).toEqual([]);
    expect(say('avisar minha mãe se chover').plans).toHaveLength(1);
  });

  it('parar de fazer algo é hábito, com os dias que foram ditos', () => {
    expect(say('parar de roer unha').acts).toMatchObject([{ type: 'habit', title: 'Parar de roer unha' }]);
    expect(say('não comer doce durante a semana').acts).toMatchObject([{ type: 'habit', title: 'Não comer doce', weekdays: [1, 2, 3, 4, 5] }]);
    expect(say('não comer doce hoje').acts.some((a) => a.type === 'habit')).toBe(false);
  });

  it('prova ocupa o dia; "pra entregar" não é do nome', () => {
    expect(say('prova de química dia 5 de fevereiro').plans).toMatchObject([{ kind: 'span', date: '2027-02-05', endDate: '2027-02-05' }]);
    expect(say('trabalho de geografia pra entregar sexta').plans).toMatchObject([{ kind: 'task', title: 'Trabalho de geografia' }]);
  });
});

it('tarefa sem duração usa o costume de cada tipo', () => {
  expect([usualMinutes('study'), usualMinutes('task')]).toEqual([45, 20]);
});
