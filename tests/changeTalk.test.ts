import { describe, expect, it } from 'vitest';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';

const T = '2026-12-23';
const acts = (s: string) => takeActs(spokenFix(s).text, T).acts;

describe('mudar a hora do jeito que se fala', () => {
  it.each([
    'muda o jantar das oito pras nove', 'muda o jantar das 8 pras 9', 'muda o jantar pras nove', 'passa o jantar das oito para as nove', 'o jantar mudou pras nove',
    'o jantar vai ser às nove', 'muda a hora do jantar pra nove', 'coloca o jantar pras nove', 'deixa o jantar pras nove', 'jantar das oito pras nove', 'o jantar não é às oito, é às nove', 'não é às oito o jantar, é às nove',
  ])('%s', (said) => {
    expect(acts(said)).toMatchObject([{ type: 'move', q: 'Jantar', time: '09:00', half: true }]);
  });
  it('a hora de antes escolhe qual', () => {
    expect(acts('muda o treino das sete pras oito e meia')).toMatchObject([{ q: 'Treino', was: '07:00', time: '08:30' }]);
  });
  it('dois pedidos na mesma frase', () => {
    expect(acts('muda o jantar das oito pras nove e o treino pra amanhã')).toMatchObject([{ q: 'Jantar', time: '09:00' }, { q: 'Treino', date: '2026-12-24', time: null }]);
  });
  it('o que não é mudança continua sendo coisa para fazer', () => {
    for (const s of ['passar roupa para a mãe', 'colocar a mesa para duas pessoas', 'passa o capítulo de cinco para seis', 'troca a lâmpada da sala', 'jogar bola das oito às nove', 'muda o jantar pro restaurante']) expect(acts(s), s).toEqual([]);
  });
});
