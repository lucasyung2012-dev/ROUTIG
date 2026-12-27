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
