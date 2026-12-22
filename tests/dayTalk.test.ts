import { describe, expect, it } from 'vitest';
import { fillSleep, parseAll, parseTalk } from '@/domain/dayTalk';

// Terça-feira.
const T = '2026-12-22';
const facts = (s: string, date = T) => (parseTalk(s, T, date)?.facts ?? []).map((f) => (f.type === 'did' ? [f.title, f.at, f.approx, f.minutes] : f.type === 'sleep' ? ['sono', f.bed, f.wake, f.hours] : f.type === 'screen' ? ['tela', f.hours] : f.type === 'mood' ? ['humor', ...f.moods] : ['dinheiro', f.money.amount]));
const plans = (s: string) => parseAll(s, T).plans.map((p) => [p.kind, p.title]);

describe('o dia contado de uma vez', () => {
  it('o que passou vai para o caderno e o que falta para a rota, na ordem', () => {
    const s = 'Hoje acordei meio-dia, aí eu fiquei fazendo com o Claude os jogos e os aplicativos, depois eu almocei mais ou menos 2h30, aí depois continuei trabalhando no jogo. Agora eu quero terminar meus aplicativos e começar a ler o livro, depois tocar violão, depois fazer Kumon, depois ir na academia, depois estudar alemão';
    expect(facts(s)).toEqual([
      ['sono', null, 720, null],
      ['Fiquei fazendo com o Claude os jogos e os aplicativos', null, false, 0],
      ['Almoço', 870, true, 0],
      ['Continuei trabalhando no jogo', null, false, 0],
    ]);
    expect(plans(s)).toEqual([
      ['task', 'Terminar meus aplicativos'],
      ['task', 'Começar a ler o livro'],
      ['task', 'Tocar violão'],
      ['task', 'Fazer Kumon'],
      ['task', 'Ir na academia'],
      ['task', 'Estudar alemão'],
    ]);
  });
  it('sono: hora de dormir, de acordar, os dois e só quantas horas', () => {
    expect(facts('fui dormir às 3 e acordei 11h')).toEqual([['sono', 180, 660, null]]);
    expect(facts('dormi das 23h às 7h30')).toEqual([['sono', 1380, 450, null]]);
    expect(facts('dormi 8 horas')).toEqual([['sono', null, null, 8]]);
    expect(facts('dormi às 11 da noite')).toEqual([['sono', 1380, null, null]]);
    expect(facts('acordei às 6 e meia')).toEqual([['sono', null, 390, null]]);
    expect(fillSleep({ bed: null, wake: 720, hours: null }, [1380, 420])).toEqual([240, 720]);
    expect(fillSleep({ bed: null, wake: 420, hours: null }, [1380, 420])).toEqual([1380, 420]);
    expect(fillSleep({ bed: null, wake: null, hours: 8 }, [1380, 420])).toEqual([1380, 420]);
  });
  it('tempo de tela, humor e dinheiro', () => {
    expect(facts('fiquei 7h20 no celular')).toEqual([['tela', 7 + 1 / 3]]);
    expect(facts('gastei 25 no lanche')).toEqual([['dinheiro', 25]]);
    expect(facts('hoje foi ótimo')).toEqual([['humor', 'great']]);
  });
  it('quanto tempo não é que horas; ontem e domingo são os que passaram', () => {
    expect(facts('toquei violão 1 hora')).toEqual([['Toquei violão', null, false, 60]]);
    expect(facts('fui na academia às 18h por 1h')).toEqual([['Fui na academia', 1080, false, 60]]);
    expect(facts('almocei, umas 2 horas')).toEqual([['Almoço', 840, true, 0]]);
    expect(parseTalk('ontem joguei futebol e jantei às 8', T)!.facts).toMatchObject([{ date: '2026-12-21', title: 'Joguei futebol' }, { date: '2026-12-21', title: 'Jantar', at: 1200 }]);
    expect(parseTalk('no domingo fui ao cinema', T)!.facts).toMatchObject([{ date: '2026-12-20', title: 'Fui ao cinema' }]);
  });
  it('refeição ganha o desenho de comida', () => expect(parseTalk('almocei às 14h', T)!.facts[0]).toMatchObject({ icon: 'food' }));
  it('capítulos lidos', () => {
    expect(parseTalk('li 3 capítulos de Hunger Games', T)!.facts[0]).toMatchObject({ chapters: 3, upTo: null });
    expect(parseTalk('li até o capítulo 5 de Hunger Games', T)!.facts[0]).toMatchObject({ title: 'Li até o capítulo 5 de Hunger Games', chapters: null, upTo: 5 });
  });
  it('num dia que já passou, tudo é passado, mesmo sem verbo', () => {
    expect(parseTalk('academia às 18h, cinema', T, '2026-12-19')!.facts).toMatchObject([{ date: '2026-12-19', title: 'Academia', at: 1080 }, { date: '2026-12-19', title: 'Cinema' }]);
  });
  it('o que não é dia contado segue como antes', () => {
    for (const s of ['almoço de família sábado, umas 12h10 até 14h', 'Dentista amanhã 15h', 'Ler um livro de 27 capítulos', 'prova de história dia 12', 'fazer Kumon todo dia', 'Férias de 20/12 a 31/1']) expect(parseTalk(s, T)).toBeNull();
    expect(parseAll('Dentista amanhã 15h; comprar pão', T).plans).toHaveLength(2);
  });
});
