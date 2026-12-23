import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';

const T = '2026-12-23';
const run = (s: string) => {
  const a = takeActs(spokenFix(s).text, T);
  const p = parseAll(a.rest, T, T, 980);
  return { acts: a.acts, plans: p.plans, facts: p.facts };
};
const names = (s: string) => run(s).plans.map((p) => p.title);

describe('o jeito de falar do dia a dia', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 23, 16, 20)); });
  afterEach(() => { vi.useRealTimers(); });

  it('separa o que falta do que já fez', () => {
    const r = run('já fiz o Kumon hoje falta só estudar alemão');
    expect(r.facts).toMatchObject([{ type: 'did', title: 'Fiz o Kumon' }]);
    expect(r.plans.map((p) => p.title)).toEqual(['Estudar alemão']);
  });

  it('põe cada parte do dia na sua hora', () => {
    const r = run('de manhã eu estudei à tarde eu joguei e à noite eu vou ler');
    expect(r.facts).toMatchObject([{ title: 'Estudei', at: 540 }, { title: 'Joguei', at: 900 }]);
    expect(r.plans).toMatchObject([{ title: 'Ler', time: '20:00' }]);
    expect(run('amanhã de manhã eu quero estudar alemão e à tarde ir na academia').plans).toMatchObject([
      { title: 'Estudar alemão', date: '2026-12-24', time: '09:00' }, { title: 'Ir na academia', date: '2026-12-24', time: '15:00' },
    ]);
    expect(run('amanhã à noite eu quero ver filme e jogar').plans.map((p) => [p.title, p.date])).toEqual([['Ver filme', '2026-12-24'], ['Jogar', '2026-12-24']]);
  });

  it('entende "até" como a hora que acaba', () => {
    expect(run('vou ficar jogando até as 6').plans).toMatchObject([{ title: 'Jogar', time: '16:20', durationMin: 100 }]);
    expect(run('estudar até as 10 da noite').plans).toMatchObject([{ title: 'Estudar', time: '16:20', durationMin: 340 }]);
    expect(run('quinta eu tenho aula até as 5').plans).toMatchObject([{ title: 'Aula', time: '16:00', durationMin: 60 }]);
  });

  it('não deixa sobra no nome', () => {
    expect(names('se der tempo eu vou tocar violão')).toEqual(['Tocar violão']);
    expect(names('quando eu chegar em casa vou tomar banho')).toEqual(['Tomar banho']);
    expect(names('assim que acabar o jogo eu vou dormir')).toEqual(['Dormir']);
    expect(names('talvez eu vá no parque amanhã')).toEqual(['Ir no parque']);
    expect(names('aniversário do meu pai é 3 de maio')).toEqual(['Aniversário do meu pai']);
    expect(names('a viagem pra praia é do dia 2 ao dia 9 de janeiro')).toEqual(['Viagem pra praia']);
    expect(names('falta comprar o presente da minha mãe')).toEqual(['Comprar o presente da minha mãe']);
    expect(run('de manhã eu fui na escola das 7 às 12').facts).toMatchObject([{ title: 'Fui na escola', at: 420, minutes: 300 }]);
    expect(names('vou no come ao às 7')).toEqual(['Ir no Kumon']);
  });

  it('separa duas horas e dois tempos', () => {
    expect(run('às 5 eu vou sair e às 7 eu volto').plans).toMatchObject([{ title: 'Sair', time: '17:00' }, { title: 'Voltar', time: '19:00' }]);
    expect(run('estudar 1 hora de alemão 30 minutos de mandarim e ler 20 páginas').plans).toMatchObject([
      { title: 'Estudar alemão', durationMin: 60 }, { title: 'Estudar mandarim', durationMin: 30 }, { title: 'Ler 20 páginas' }]);
    expect(run('estudei alemão por meia hora e depois mandarim por 20 minutos').facts).toMatchObject([
      { title: 'Estudei alemão', minutes: 30 }, { title: 'Estudei mandarim', minutes: 20 }]);
  });

  it('nas férias são objetivos, um por um', () => {
    const p = run('nas férias eu quero ler 3 livros aprender uma música nova e ir na academia').plans;
    expect(p.map((x) => [x.kind, x.title])).toEqual([['goal', 'Ler 3 livros'], ['goal', 'Aprender uma música nova'], ['goal', 'Ir na academia']]);
  });

  it('acordar 3 vezes não é hora, nem 8 horas de sono', () => {
    expect(run('dormi mal essa noite acordei umas 3 vezes').facts.map((f) => f.type)).toEqual(['mood']);
    expect(run('quero dormir 8 horas por dia').acts).toMatchObject([{ type: 'habit', title: 'Dormir 8 horas', time: null }]);
    expect(run('almocei às 13h e dormi até as 3').facts.map((f) => f.type)).toEqual(['did', 'did']);
  });

  it('não cria nada quando não é nada', () => {
    const r = run('vou fazer nada hoje');
    expect([r.acts.length, r.plans.length, r.facts.length]).toEqual([0, 0, 0]);
    expect(run('não sei o que fazer').acts).toMatchObject([{ type: 'next' }]);
  });

  it('o que quer mudar em si vira hábito, e o peso de cada exercício vale', () => {
    expect(run('quero parar de roer unha').acts).toMatchObject([{ type: 'habit' }]);
    expect(run('fiz supino 3 de 10 com 30 kg e agachamento 4 de 8 com 40').acts).toMatchObject([{ type: 'lift', list: [{ kg: 30 }, { kg: 40 }] }]);
    expect(run('comprei um livro de 50 reais na livraria').facts).toMatchObject([{ money: { title: 'Livro', amount: 50 } }]);
  });

  it('esperar alguém é agora; esperar as férias não', () => {
    expect(run('tô esperando minha mãe no carro').plans).toMatchObject([{ title: 'Esperar minha mãe no carro', time: '16:20', live: true }]);
    expect(run('tô esperando as férias').plans[0]!.live).toBeFalsy();
  });

  it('o que achou do que já passou vai para o caderno', () => {
    expect(run('o jantar foi bom').facts).toMatchObject([{ type: 'did', title: 'O jantar foi bom' }]);
    const r = run('o jantar foi bom e depois eu vou ler');
    expect([r.facts.length, r.plans.map((p) => p.title)]).toEqual([1, ['Ler']]);
    expect(run('o show ontem foi incrível').facts).toMatchObject([{ date: '2026-12-22' }]);
    expect(run('o dia foi bom').facts).toMatchObject([{ type: 'mood' }]);
  });

  it('entende a condição', () => {
    const no = run('se chover eu não vou na academia');
    expect(no.acts).toMatchObject([{ type: 'note', title: 'Se chover, não vou na academia' }]);
    expect(no.plans).toEqual([]);
    expect(run('não vou na academia se chover').acts).toMatchObject([{ type: 'note' }]);
    expect(run('se chover eu vou ver filme').plans).toMatchObject([{ title: 'Ver filme', note: 'Se chover' }]);
    expect(run('se eu acordar cedo amanhã vou correr').plans).toMatchObject([{ title: 'Correr', date: '2026-12-24', note: 'Se eu acordar cedo' }]);
    const two = run('se chover eu não vou na academia vou estudar em casa');
    expect([two.acts.length, two.plans.map((p) => p.title)]).toEqual([1, ['Estudar em casa']]);
  });

  it('foco: o assunto e o tempo, em qualquer ordem', () => {
    const f = (x: string) => run(x).acts.map((a) => (a.type === 'focus' ? [a.about, a.minutes] : a.type));
    for (const x of ['Foco, violão 1 h e 30', 'foco violão 1h30', 'foco violão 1 hora e 30 minutos', 'foco no violão por 1 hora e meia', 'foco de 1h e meia no violão', 'foco 90 minutos violão', 'violão foco uma hora e meia']) expect(f(x), x).toEqual([['Violão', 90]]);
    expect(f('foco. violão. 40 minutos')).toEqual([['Violão', 40]]);
    expect(f('foco duas horas e meia programar')).toEqual([['Programar', 150]]);
    expect(f('foco alemão meia hora')).toEqual([['Alemão', 30]]);
    expect(f('foco violão')).toEqual([['Violão', null]]);
    expect(f('foco livre 25 minutos')).toEqual([['', 25]]);
    expect(f('foco 50')).toEqual([['', 50]]);
    expect(run('foco violão até as 5 e meia').acts).toMatchObject([{ about: 'Violão', until: 330 }]);
  });

  it('foco que já começou, e quanto a coisa vai demorar', () => {
    for (const x of ['Foco tocar violão, começou 16:00 e vai acabar 17:30', 'foco tocar violão começou às 16h e acaba às 17h30', 'foco no violão, comecei às 16h e vou terminar às 17h30']) expect(run(x).acts, x).toMatchObject([{ type: 'focus', since: 960, until: 1050 }]);
    expect(run('foco violão vai acabar 17:30').acts).toMatchObject([{ about: 'Violão', until: 1050 }]);
    for (const x of ['fazer o trabalho de história, vai demorar 1h30', 'fazer o trabalho de história leva uma hora e meia', 'fazer o trabalho de história 1 h e 30']) expect(run(x).plans, x).toMatchObject([{ title: 'Fazer o trabalho de história', time: null, durationMin: 90, ends: true }]);
    expect(run('terminar o app, leva 2 horas').plans).toMatchObject([{ title: 'Terminar o app', durationMin: 120 }]);
    expect(run('levar o cachorro pra passear às 5').plans).toMatchObject([{ time: '17:00' }]);
  });
});
