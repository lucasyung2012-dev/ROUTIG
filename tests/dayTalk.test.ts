import { spokenFix } from '@/domain/quickTitle';
import { isFuture, spokenHours } from '@/domain/spoken';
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
      // Do acordar até o almoço.
      ['Fiquei fazendo com o Claude os jogos e os aplicativos', 720, true, 150],
      ['Almocei', 870, true, 0],
      ['Continuei trabalhando no jogo', null, false, 0],
    ]);
    expect(plans(s)).toEqual([
      ['task', 'Terminar meus aplicativos'],
      ['task', 'Ler o livro'],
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
    expect(facts('almocei, umas 2 horas')).toEqual([['Almocei', 840, true, 0]]);
    expect(parseTalk('ontem joguei futebol e jantei às 8', T)!.facts).toMatchObject([{ date: '2026-12-21', title: 'Joguei futebol' }, { date: '2026-12-21', title: 'Jantei', at: 1200 }]);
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

describe('ditado sem vírgula nem ponto', () => {
  const D = 'Eu dormi das 2h30 da manhã até as até meio-dia acordei e fiquei programando no ROUTIG aí eu almocei 2h00 da Tarde aí fiquei programando até as 4h00 da tarde Depois toquei violão por uma hora e meia Depois continuei programando os meus aplicativos agora 18h30 eu vou continuar a fazer os apps . Às 19 eu vou jantar depois às 19h30 eu vou ir na academia aí às 20h30 eu vou voltar de tomar banho Após isso irei ler as das 21 até 21h40 Por fim eu irei me arrumar para dormir';
  it('o dia inteiro, cada coisa no seu lugar e na sua hora', () => {
    expect(facts(D)).toEqual([
      ['sono', 150, 720, null],
      ['Fiquei programando no ROUTIG', 720, true, 120],
      ['Almocei', 840, false, 0],
      ['Fiquei programando', 870, true, 90],
      ['Toquei violão', 960, true, 90],
      ['Continuei programando os meus aplicativos', 1050, true, 60],
    ]);
    expect(parseAll(D, T).plans.map((p) => [p.kind, p.title, p.time, p.durationMin])).toEqual([
      ['event', 'Fazer os apps', '18:30', 30],
      ['event', 'Jantar', '19:00', 30],
      ['event', 'Ir na academia', '19:30', 60],
      ['event', 'Tomar banho', '20:30', 30],
      ['event', 'Ler', '21:00', 40],
      ['task', 'Me arrumar para dormir', '21:40', 60],
    ]);
  });
  it('a hora fica com o verbo certo', () => {
    expect(facts('acordei às 7 tomei café às 8 fui para a escola às 9 voltei meio-dia')).toEqual([
      ['sono', null, 420, null],
      ['Tomei café', 480, false, 0],
      ['Fui para a escola', 540, false, 0],
      ['Voltei', 720, false, 0],
    ]);
    expect(facts('acordei às 7 eu fiz Kumon às 9 eu almocei meio-dia e meia')).toEqual([
      ['sono', null, 420, null],
      ['Fiz Kumon', 540, false, 0],
      ['Almocei', 750, false, 0],
    ]);
    expect(facts('fiz Kumon às 19h eu vou jantar')[0]).toEqual(['Fiz Kumon', null, false, 0]);
    expect(facts('acordei 10h eu joguei videogame por 2 horas eu almocei 1h da tarde')).toEqual([
      ['sono', null, 600, null],
      ['Joguei videogame', 600, true, 120],
      ['Almocei', 780, false, 0],
    ]);
    expect(parseAll('às 15h eu vou ao dentista às 17h eu vou tocar violão às 20h eu vou jantar', T).plans.map((p) => [p.title, p.time])).toEqual([
      ['Ao dentista', '15:00'],
      ['Tocar violão', '17:00'],
      ['Jantar', '20:00'],
    ]);
    expect(parseAll('vou estudar alemão às 16h vou correr às 18h', T).plans.map((p) => [p.title, p.time])).toEqual([
      ['Estudar alemão', '16:00'],
      ['Correr', '18:00'],
    ]);
  });
  it('sono dito de vários jeitos', () => {
    expect(facts('dormi 2h30 da manhã e acordei meio-dia')).toEqual([['sono', 150, 720, null]]);
    expect(facts('dormi às 2 e meia da manhã acordei meio-dia')).toEqual([['sono', 150, 720, null]]);
    expect(facts('fui dormir meia-noite e acordei às 8')).toEqual([['sono', 0, 480, null]]);
    expect(facts('eu dormi de 1h da manhã até 10h')).toEqual([['sono', 60, 600, null]]);
    expect(facts('acordei meio-dia fui dormir 2h30 da manhã')).toEqual([['sono', 150, 720, null]]);
  });
  it('o verbo que continua a frase não corta', () => {
    expect(facts('terminei o jogo que comecei ontem')).toHaveLength(1);
    expect(facts('tô feliz porque terminei o jogo')).toEqual([['humor', expect.anything()]]);
  });
});

describe('intervalos de hora não deixam restos no nome', () => {
  it('a frase do print', () => {
    expect(facts('Eu dormi às 2h30 da manhã até Meio-dia depois eu Programei o ROUTIG de 12:00 até mais ou menos 2h00 da tarde')).toEqual([
      ['sono', 150, 720, null],
      ['Programei o ROUTIG', 720, true, 120],
    ]);
  });
  it.each([
    'programei o ROUTIG do meio-dia até as 2 da tarde',
    'programei o ROUTIG do meio-dia até umas 2 da tarde',
    'programei o ROUTIG de meio-dia às 14h',
    'programei o ROUTIG de meio-dia a 2h da tarde',
    'programei o ROUTIG das 12h até por volta das 14h',
    'programei o ROUTIG das 12 às 14',
    'programei o ROUTIG das 12:00 até as 14:00',
    'programei o ROUTIG entre meio-dia e 2 da tarde',
    'programei o ROUTIG mais ou menos do meio-dia até as 2h da tarde',
    'do meio-dia até as 2 da tarde eu programei o ROUTIG',
    'das 12h às 14h programei o ROUTIG',
    'programei o ROUTIG a partir do meio-dia até as 14h',
    'programei o ROUTIG desde meio-dia até 2h00 da tarde',
  ])('%s', (x) => {
    const [title, at, , minutes] = facts(x)[0]!;
    expect([title, at, minutes]).toEqual(['Programei o ROUTIG', 720, 120]);
  });
  it.each(['vou estudar alemão das 16h até mais ou menos 17h', 'vou estudar alemão de 4h até umas 5h da tarde', 'das 16h às 17h vou estudar alemão', 'vou estudar alemão entre 16h e 17h'])('%s', (x) => {
    const p = parseAll(x, T).plans[0]!;
    expect([p.title, p.time, p.durationMin]).toEqual(['Estudar alemão', '16:00', 60]);
  });
});

it('a sequência do print: "até mais ou menos 5h30" é a hora do fim, não a duração', () => {
  expect(facts('Eu dormi às 2h30 da manhã até Meio-dia depois eu Programei o ROUTIG de 12:00 até mais ou menos 2h00 da tarde depois almocei das 2h00 às 2h30 depois continuei programando até as 4h00 da tarde depois toquei violão Até mais ou menos 5h30 da tarde')).toEqual([
    ['sono', 150, 720, null],
    ['Programei o ROUTIG', 720, true, 120],
    ['Almocei', 840, false, 30],
    ['Continuei programando', 870, true, 90],
    ['Toquei violão', 960, true, 90],
  ]);
});

it('o fim de uma coisa e o começo da outra, lado a lado', () => {
  const plan = (x: string) => parseAll(x, T).plans.map((p) => [p.title, p.time, p.durationMin]);
  const a = 'toquei violão até mais ou menos 5h30 da tarde às 19h eu vou jantar das 21 até 21h40 vou ler';
  expect(plan(a)).toEqual([['Jantar', '19:00', 120], ['Ler', '21:00', 40]]);
  expect(plan('vou estudar das 16h às 17h às 19h vou jantar')).toEqual([['Estudar', '16:00', 60], ['Jantar', '19:00', 120]]);
  expect(plan('vou estudar às 16h das 17h às 18h vou correr')).toEqual([['Estudar', '16:00', 60], ['Correr', '17:00', 60]]);
  expect(facts('programei até as 4h da tarde às 5h da tarde eu fui correr')).toEqual([
    ['Programei', null, false, 0],
    ['Fui correr', 1020, false, 0],
  ]);
});

describe('hora por extenso, como o ditador escreve', () => {
  const plan = (x: string) => parseAll(x, T).plans.map((p) => [p.title, p.time, p.durationMin]);
  it('a noite do segundo print', () => {
    const x = 'Programei os apps até as 19h depois fui jantar às 19h por 30 minutos depois vou me arrumar para ir na academia às 19h30 das Sete e quarenta até as oito e quarenta vou na academia,Quando voltar da academia irei tomar banho,Das nove até as nove e quarenta vou ler o livro Hunger games depois me arrumarei para dormir';
    expect(plan(x)).toEqual([
      ['Me arrumar para ir na academia', '19:30', 10],
      ['Academia', '19:40', 60],
      ['Tomar banho', '20:40', expect.any(Number)],
      ['Ler Hunger games', '21:00', 40],
      ['Me arrumar para dormir', '21:40', expect.any(Number)],
    ]);
  });
  it('depois das 19h, "às oito" é da noite', () => {
    expect(plan('às 19h vou jantar às oito vou tocar violão às nove e meia vou ler')).toEqual([['Jantar', '19:00', 60], ['Tocar violão', '20:00', 60], ['Ler', '21:30', 60]]);
    expect(plan('às 19h vou jantar e amanhã às oito da manhã vou correr').at(-1)!.slice(0, 2)).toEqual(['Correr', '08:00']);
  });
  it('número que não é hora fica como está', () => {
    expect(spokenHours('ler três livros')).toBe('ler três livros');
    expect(spokenHours('falar das duas provas')).toBe('falar das duas provas');
    expect(spokenHours('ler das nove às dez')).toBe('ler das 9h às 10h');
    expect(spokenHours('às sete e quarenta e cinco')).toBe('às 7:45');
    expect(spokenHours('estudei duas horas')).toBe('estudei duas horas');
    expect(spokenHours('gastei 12,50 no lanche')).toBe('gastei 12,50 no lanche');
  });
  it('"tirei" e "parei" continuam no passado', () => {
    expect(facts('acordei às 7h depois tirei foto')).toHaveLength(2);
    expect(isFuture('arrumarei')).toBe(true);
    expect(['comprei', 'tirei', 'parei', 'esperei', 'virei'].some(isFuture)).toBe(false);
  });
});

describe('acabei de… e faz 20 minutos já dizem a hora', () => {
  const T = '2026-12-23';
  const did = (s: string) => parseAll(spokenFix(s).text, T, T, 11 * 60 + 37).facts.map((f) => (f.type === 'did' ? [f.title, f.at, f.minutes] : f));
  it('termina agora, com meia hora ou a duração dita', () => {
    expect(did('Acabei de levar meu cachorro para passear')).toEqual([['Levei meu cachorro para passear', 667, 30]]);
    expect(did('Acabei de tocar violão por 40 minutos')).toEqual([['Toquei violão', 657, 40]]);
    expect(did('terminei agora de estudar alemão')).toEqual([['Estudei alemão', 667, 30]]);
    expect(did('almocei agora e vou dormir')[0]).toEqual(['Almocei', 667, 30]);
    expect(did('acabei de chegar da escola')).toEqual([['Cheguei da escola', 697, 0]]);
    expect(did('tô programando há 2 horas')).toEqual([['Programei', 577, 120]]);
  });
  it('faz um tempo: termina antes', () => {
    expect(did('levei o cachorro para passear faz 20 minutos')).toEqual([['Levei o cachorro para passear', 647, 30]]);
    expect(did('Agora há pouco levei o cachorro para passear')).toEqual([['Levei o cachorro para passear', 657, 30]]);
    expect(did('levei o cachorro para passear faz 20 minutos e acabei de tomar banho')).toEqual([['Levei o cachorro para passear', 647, 30], ['Tomei banho', 677, 20]]);
    expect(did('passeei com o cachorro meia hora atrás')).toEqual([['Passeei com o cachorro', 637, 30]]);
  });
  it('uma lista depois de "acabei de" já foi feita inteira, e a hora dita manda', () => {
    expect(did('acabei de lavar a louça, arrumar a cama e levar o lixo').map((x) => (x as unknown[])[0])).toEqual(['Lavei a louça', 'Arrumei a cama', 'Levei o lixo']);
    expect(did('acabei de passear com o cachorro das 9 às 10')).toEqual([['Passeei com o cachorro', 540, 60]]);
    expect(did('ontem acabei de ler o livro')).toEqual([['Li o livro', null, 0]]);
    expect(parseAll('fui dormir há 1 hora', T, T, 697).facts).toMatchObject([{ type: 'sleep', bed: 637 }]);
  });
});
