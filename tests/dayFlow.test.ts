import { describe, expect, it } from 'vitest';
import { blockHeight, flowMarks, flowOrder } from '@/domain/dayFlow';
import type { Stop } from '@/domain/route';

const stop = (key: string, at: number | null, p: Partial<Stop> = {}): Stop => ({ key, source: 'event', refId: key, title: key, from: '', icon: 'star', minutes: 60, at, approx: false, done: false, short: false, ...p });
const h = (n: number) => n * 60;

describe('o desenho da rota', () => {
  const day = [stop('mochila', null, { source: 'task' }), stop('Dormir', h(23)), stop('cinema', h(19.5)), stop('treino', h(10.5)), stop('aula', h(8), { done: true }), stop('kumon', h(8.5)), stop('ler', null, { source: 'goal' })];
  it('o agora vem em cima, depois a hora marcada, o que é quando quiser e dormir', () => {
    expect(flowOrder(day, 'ler', h(10)).map((s) => s.key)).toEqual(['aula', 'kumon', 'ler', 'treino', 'cinema', 'mochila', 'Dormir']);
  });
  it('escreve a parte do dia e o tempo livre, sem título no que já passou', () => {
    const list = flowOrder(day, 'ler', h(10));
    expect(flowMarks(list, 'ler', h(10))).toEqual([{}, {}, {}, { part: 'morning' }, { part: 'evening', free: h(8) }, { part: 'any' }, {}]);
  });
  it('não inventa tempo livre quando duas coisas se cruzam', () => {
    const list = [stop('a', h(14), { minutes: 180 }), stop('b', h(15), { minutes: 30 }), stop('c', h(17.5))];
    expect(flowMarks(list, 'a', h(14)).map((m) => m.free)).toEqual([undefined, undefined, undefined]);
  });
  it('uma hora e meia é maior que 15 min, e um dia inteiro não estoura a tela', () => {
    expect(blockHeight(stop('a', null, { minutes: 15 }))).toBe(44);
    expect(blockHeight(stop('a', null, { minutes: 90 }))).toBeGreaterThan(80);
    expect(blockHeight(stop('a', null, { minutes: 600 }))).toBe(125);
  });
});
