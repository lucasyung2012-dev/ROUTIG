import { describe, expect, it } from 'vitest';
import { readArea, workSteps } from '@/domain/areaTalk';

const T = '2026-03-11';
const r = (s: string) => readArea(s, T);
describe('o "+" entende o assunto', () => {
  it('matéria da escola', () => {
    expect(r('hoje na aula de matemática eu aprendi função do segundo grau')).toMatchObject({ k: 'lesson', subject: 'Matemática', topic: 'Função do segundo grau', date: T });
    expect(r('na aula de biologia vimos fotossíntese')).toMatchObject({ k: 'lesson', subject: 'Biologia', topic: 'Fotossíntese' });
    expect(r('ontem aprendi os casos em alemão')).toMatchObject({ k: 'lesson', subject: 'Alemão', topic: 'Os casos', date: '2026-03-10' });
    expect(r('a matéria de física foi leis de Newton')).toMatchObject({ subject: 'Física', topic: 'Leis de Newton' });
    expect(r('não entendi a matéria de química')).toMatchObject({ k: 'lesson', subject: 'Química', topic: '', hard: true });
    expect(r('não entendi mol em química')).toMatchObject({ subject: 'Química', topic: 'Mol', hard: true });
    expect(r('na aula de violão aprendi campo harmônico')).toMatchObject({ k: 'lesson', subject: 'Violão', topic: 'Campo harmônico' });
  });
  it('música', () => {
    expect(r('travei no refrão de Here Comes the Sun')).toMatchObject({ k: 'song', is: 'stuck', name: 'Here Comes the Sun', part: 'Refrão' });
    expect(r('travei no compasso 9 a 12 de Sons de Carrilhões')).toMatchObject({ is: 'stuck', name: 'Sons de Carrilhões', part: 'Compasso 9 a 12' });
    expect(r('travei no ritmo')).toMatchObject({ is: 'stuck', name: '', part: 'Ritmo' });
    expect(r('o professor de violão passou pra eu tocar Shallow de novo')).toMatchObject({ is: 'again', name: 'Shallow' });
    expect(r('o professor de violão passou uma música nova, Asa Branca')).toMatchObject({ is: 'new', name: 'Asa Branca' });
    expect(r('aprendi a tocar Asa Branca')).toMatchObject({ is: 'learned', name: 'Asa Branca' });
    expect(r('comecei a tocar Shallow no violão')).toMatchObject({ is: 'started', name: 'Shallow' });
  });
  it('academia e partida', () => {
    expect(r('fiz academia hoje, 20 minutos de esteira, escada e perna')).toMatchObject({ k: 'gym', moves: [{ name: 'Esteira', minutes: 20 }, { name: 'Escada', minutes: null }, { name: 'Perna', minutes: null }] });
    expect(r('fui pra academia e fiz braço')).toMatchObject({ k: 'gym', moves: [{ name: 'Braço' }] });
    expect(r('fiz esteira por 15 minutos e perna')).toMatchObject({ k: 'gym', moves: [{ name: 'Esteira', minutes: 15 }, { name: 'Perna' }] });
    expect(r('joguei futebol e ganhei de 3 a 2')).toMatchObject({ k: 'match', sport: 'Futebol', score: '3 × 2', outcome: 'win' });
    expect(r('perdi de 2 a 1 no futebol ontem')).toMatchObject({ k: 'match', outcome: 'loss', score: '2 × 1', date: '2026-03-10' });
  });
  it('livro, palavra, rotina e trabalho com passos', () => {
    expect(r('comecei a ler O Hobbit')).toMatchObject({ k: 'book', title: 'O Hobbit', status: 'reading' });
    expect(r('aprendi uma palavra nova em alemão, Schmetterling, borboleta')).toEqual({ k: 'word', lang: 'Alemão', word: 'Schmetterling', meaning: 'borboleta' });
    expect(r('borboleta em alemão é Schmetterling')).toEqual({ k: 'word', lang: 'Alemão', word: 'Schmetterling', meaning: 'borboleta' });
    expect(r('minha rotina de dormir é tomar banho, escovar os dentes, arrumar a mochila e ler')).toEqual({ k: 'routine', title: 'Me preparar para dormir', steps: ['Tomar banho', 'Escovar os dentes', 'Arrumar a mochila', 'Ler'] });
    expect(workSteps('tenho trabalho de história pra entregar dia 20, com pesquisa, slides e ensaio')).toEqual({ said: 'trabalho de história pra entregar dia 20', steps: ['Pesquisa', 'Slides', 'Ensaio'] });
    expect(workSteps('trabalho de história com o Pedro e a Ana')).toBeNull();
  });
  it('não rouba o que é de outro lugar', () => {
    for (const s of ['estudei matemática', 'aprendi a cozinhar arroz', 'travei na prova de matemática', 'travei no final do trabalho', 'fui na academia e depois estudei alemão', 'fui na academia', 'joguei fifa e ganhei de 3 a 2', 'ganhei 50 reais', 'comecei a ler o capítulo 5', 'aprendi a tocar violão', 'a prova em alemão é amanhã', 'prova de alemão quarta', 'a aula de alemão foi legal', 'fiz lição de matemática', 'o professor passou trabalho de história', 'subi a escada', 'vi um filme em inglês', 'fiz 20 minutos de alemão', 'amanhã aula de violão']) expect([s, r(s)]).toEqual([s, null]);
  });
});
