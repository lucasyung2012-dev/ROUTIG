import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { isFuture, regularPast, theirPast } from '@/domain/pastVerbs';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';

const TODAY = '2026-11-18';
/** Frases que o dicionário e frases reais de gente mostraram que davam errado. */
const read = (said: string) => {
  const { acts, rest } = takeActs(spokenFix(said).text, TODAY);
  const r = parseAll(rest, TODAY, TODAY, 21 * 60, []);
  return [...acts.map((a) => `pedido ${a.type}`), ...r.facts.map((f) => (f.type === 'did' ? `fiz ${f.title}` : f.type)), ...r.plans.map((p) => `plano ${p.title}${/^depois de amanhã/.test(said) ? ` ${p.date}` : ''}`)];
};

describe('verbos do dicionário', () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date(`${TODAY}T21:00:00`), toFake: ['Date'] }));
  afterEach(() => void vi.useRealTimers());
  it('reconhece o passado e não confunde com futuro nem com nome', () => {
    for (const v of ['procurei', 'virei', 'proibi', 'transmiti', 'sussurrei', 'usei', 'amei', 'esmurrei', 'consegui', 'segui', 'dormi']) expect([v, regularPast(v)]).toEqual([v, true]);
    for (const n of ['hoquei', 'ponei', 'joquei', 'volei', 'sushi', 'taxi', 'comprarei', 'procurarei']) expect([n, regularPast(n)]).toEqual([n, false]);
    expect(['comprarei', 'arrumarei'].every(isFuture) && !['procurei', 'zerei', 'virei'].some(isFuture)).toBe(true);
    for (const v of ['gostou', 'comeu', 'saiu', 'gostaram', 'comeram']) expect([v, theirPast(v)]).toEqual([v, true]);
    for (const n of ['show', 'museu', 'pneu', 'vou', 'pode']) expect([n, theirPast(n)]).toEqual([n, false]);
  });

  it.each([
    ['procurei meu caderno das 2 às 3 da tarde', ['fiz Procurei meu caderno']],
    ['comprar hóquei amanhã às 15h', ['plano Comprar hóquei']],
    ['amanhã tenho protótipo às 3 da tarde', ['plano Protótipo']],
    ['meu pai gostou do presente', ['fiz Meu pai gostou do presente']],
    ['Natália ligou ontem', ['fiz Natália ligou']],
    ['o Tom não gostou do que viu', ['fiz O Tom não gostou do que viu']],
    ['desde então ele nunca voltou', ['fiz Ele nunca voltou']],
    ['graças à ajuda dele, eu terminei a lição', ['fiz Terminei a lição graças à ajuda dele']],
    ['comprei os sapatos, mas ficaram apertados', ['fiz Comprei os sapatos', 'fiz Ficaram apertados']],
    ['caí da bicicleta às 3', ['fiz Caí da bicicleta']],
    ['dormi no carro das 2 às 3', ['fiz Cochilei no carro']],
    ['a professora marcou prova de matemática pra sexta', ['plano Prova de matemática']],
    ['esqueci de fazer a lição de inglês', ['plano Fazer a lição de inglês']],
    ['ontem esqueci de levar o livro', ['fiz Esqueci de levar o livro']],
    ['por favor, estudar matemática amanhã', ['plano Estudar matemática']],
    ['você gosta de jogar bola?', ['pedido dunno']],
    ['você pode marcar dentista amanhã às 3?', ['plano Dentista']],
    ['posso estudar amanhã às 3?', ['plano Estudar']],
    ['comprar o jogo que ele falou', ['plano Comprar o jogo que ele falou']],
    ['depois de amanhã às 14h30 vou cortar o cabelo', ['plano Cortar o cabelo 2026-11-20']],
    ['depois de amanhã às 3 tenho dentista', ['plano Dentista 2026-11-20']],
    ['depois de amanhã de manhã vou correr', ['plano Correr 2026-11-20']],
    ['depois de amanhã eu acordo às 7 e vou no parque', ['plano Acordar 2026-11-20', 'plano Parque 2026-11-20']],
    ['amanhã tenho acordo às 3 da tarde', ['plano Acordo']],
    ['errei a conta e curei o corte', ['fiz Errei a conta', 'fiz Curei o corte']],
    ['eu dormi bem', ['fiz Dormi bem']],
    ['acordei com sede', ['fiz Acordei com sede']],
    ['cheguei atrasado na escola', ['fiz Cheguei atrasado na escola']],
    ['vou pedir uma pizza, e você?', ['plano Pedir uma pizza, e você?']],
    ['vamos dormir', ['plano Vamos dormir']],
  ])('%s', (said, want) => expect(read(said)).toEqual(want));
});

/** O dia dito no começo vale para a frase toda, e não só para a primeira coisa. */
describe('o dia vale para a frase toda', () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date(`${TODAY}T10:00:00`), toFake: ['Date'] }));
  afterEach(() => void vi.useRealTimers());
  const when = (said: string) => {
    const r = parseAll(takeActs(spokenFix(said).text, TODAY).rest, TODAY, TODAY, 600, []);
    return [...r.facts.map((f) => `${f.type === 'did' ? f.title : f.type} ${f.date.slice(5)}`), ...r.plans.map((p) => `${p.title} ${p.date.slice(5)}${p.time ? ` ${p.time}` : ''}`)];
  };
  const DAYS: [string, string][] = [['amanhã', '11-19'], ['depois de amanhã', '11-20'], ['na sexta', '11-20'], ['sábado', '11-21'], ['segunda que vem', '11-23'], ['dia 25', '11-25'], ['no dia 5 de dezembro', '12-05'], ['dia 25/11', '11-25'], ['daqui a uma semana', '11-25'], ['daqui a 3 dias', '11-21']];
  it.each(DAYS)('plano: %s', (d, x) => {
    expect(when(`${d} às 14h30 vou cortar o cabelo e às 4 tenho inglês`)).toEqual([`Cortar o cabelo ${x} 14:30`, `Inglês ${x} 16:00`]);
    expect(when(`${d} eu preciso correr e estudar matemática`)).toEqual([`Correr ${x}`, `Estudar matemática ${x}`]);
    expect(when(`${d} vou correr, estudar matemática e ler`)).toEqual([`Correr ${x}`, `Estudar matemática ${x}`, `Ler ${x}`]);
    expect(when(`${d} eu acordo às 7 e vou no parque`)).toEqual([`Acordar ${x} 07:00`, `Parque ${x} 07:10`]);
  });
  const PAST: [string, string][] = [['ontem', '11-17'], ['anteontem', '11-16'], ['segunda', '11-16'], ['no domingo', '11-15'], ['sábado passado', '11-14']];
  it.each(PAST)('já passou: %s', (d, x) => {
    expect(when(`${d} joguei bola e estudei matemática`)).toEqual([`Joguei bola ${x}`, `Estudei matemática ${x}`]);
    expect(when(`${d} joguei bola e meu amigo quebrou o braço`)).toEqual([`Joguei bola ${x}`, `Meu amigo quebrou o braço ${x}`]);
    expect(when(`${d} meu amigo veio aqui`)).toEqual([`Meu amigo veio aqui ${x}`]);
    expect(when(`eu joguei bola ${d}`)).toEqual([`Joguei bola ${x}`]);
  });
  it('não confunde "segunda parte" com o dia', () => {
    expect(when('na segunda parte do livro eu chorei')).toEqual(['Chorei na 2ª parte do livro 11-18']);
    expect(when('anteontem nasceu minha prima').join()).not.toMatch(/ontem/i);
  });
  it('separa o que outra pessoa fez e guarda o dia inteiro', () => {
    expect(when('dormi bem, procurei meu caderno das 2 às 3 e meu pai gostou do presente')).toEqual(['Dormi bem 11-18', 'Procurei meu caderno 11-18', 'Meu pai gostou do presente 11-18']);
    const [q] = parseAll('sábado o dia inteiro campeonato de xadrez', TODAY, TODAY, 600, []).plans;
    expect([q!.date, q!.endDate]).toEqual(['2026-11-21', '2026-11-21']);
  });
});
