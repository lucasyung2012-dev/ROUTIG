import { spokenFix } from '@/domain/quickTitle';
import { usualMinutes } from '@/domain/shelf';
import { describe, expect, it } from 'vitest';
import { todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { iconFor } from '@/domain/routeIcons';

const T = todayKey();
const now = (s: string) => parseAll(s, T, T, 838).plans.map((p) => [p.kind, p.title, p.time]);

describe('o que está acontecendo agora', () => {
  it.each([
    ['Estou almoçando agora', 'Almoçar'],
    ['almoçando', 'Almoçar'],
    ['Comecei a almoçar agora', 'Almoçar'],
    ['tô lendo Hunger Games', 'Ler Hunger Games'],
    ['tô indo pra academia', 'Ir pra academia'],
    ['Tô na academia', 'Ir na academia'],
    ['estou indo dormir', 'Dormir'],
    ['estou me arrumando pra escola', 'Me arrumar pra escola'],
  ])('%s', (said, title) => expect(now(said)).toEqual([['task', title, '13:58']]));
  it('o que vem depois segue dali', () => expect(now('estou almoçando e depois vou tocar violão')).toEqual([['task', 'Almoçar', '13:58'], ['task', 'Tocar violão', '14:58']]));
  it('o que não é ação não ganha hora', () => {
    expect(now('estou precisando comprar um caderno')).toEqual([['task', 'Comprar um caderno', null]]);
    expect(now('Estou gostando do livro')[0]![2]).toBeNull();
    expect(parseAll('tô me sentindo cansado', T, T, 838).facts[0]).toMatchObject({ type: 'mood', moods: ['tired'] });
  });
  it('almoçar tem o desenho de comida', () => expect(iconFor('Almoçar', 'task')).toBe('food'));
});

describe('ditado em fila, sem vírgula', () => {
  const names = (s: string) => parseAll(spokenFix(s).text, T, T, 838).plans.map((i) => i.title);
  it.each([
    ['Agora eu vou escovar dente tocar violão depois eu vou ler Secret Wars depois eu vou ler Hunger games hoje eu ainda quero também estudar alemão fazer algum tipo de exercício', ['Escovar dente', 'Tocar violão', 'Ler Secret Wars', 'Ler Hunger games', 'Estudar alemão', 'Fazer algum tipo de exercício']],
    ['vou preparar a mochila escovar os dentes dormir', ['Preparar a mochila', 'Escovar os dentes', 'Dormir']],
    ['vou almoçar eu também quero lavar a louça', ['Almoçar', 'Lavar a louça']],
    ['eu preciso pedir pra minha mãe levar eu na escola', ['Pedir pra minha mãe levar eu na escola']],
    ['vou ajudar meu pai a montar a estante e varrer o quintal', ['Ajudar meu pai a montar a estante', 'Varrer o quintal']],
  ])('%s', (said, out) => expect(names(said)).toEqual(out));
  it('coisa curta ocupa pouco tempo', () => expect([usualMinutes('Escovar dente', 60), usualMinutes('Almoçar', 60), usualMinutes('Estudar', 60)]).toEqual([5, 40, 60]));
});

describe('"agora eu vou" já começa agora', () => {
  const row = (s: string) => parseAll(spokenFix(s).text, T, T, 860).plans.map((p) => [p.title, p.time, !!p.approx]);
  it('a primeira entra com a hora de agora e o resto segue', () => expect(row('Agora eu vou escovar dente tocar violão depois eu vou ler Secret Wars')).toEqual([['Escovar dente', '14:20', false], ['Tocar violão', '14:25', true], ['Ler Secret Wars', expect.any(String), true]]));
  it('sozinha também', () => expect(row('vou agora tomar banho')).toEqual([['Tomar banho', '14:20', false]]));
  it('depois do que acabou de fazer', () => expect(row('acabei de almoçar agora vou estudar matemática')).toEqual([['Estudar matemática', '14:20', false]]));
  it('hora, dia ou costume ditos valem mais', () => {
    expect(row('agora eu vou jantar às 19h')[0]![1]).toBe('19:00');
    expect(row('agora eu vou ler todo dia')[0]![1]).toBeNull();
    expect(row('a partir de agora eu vou estudar mais')[0]![1]).toBeNull();
    expect(row('agora eu vou viajar amanhã')[0]![1]).toBeNull();
  });
});
