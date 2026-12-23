import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { tidyHeard } from '@/domain/heard';
import { takeActs } from '@/domain/talkAct';

const T = '2026-12-23';
/** Quarta-feira, 16h20: do jeito que o ditador escreve, sem vírgula. */
const read = (s: string): string[] => {
  const { acts, rest } = takeActs(s, T);
  const r = parseAll(rest, T, T, 980);
  return [
    ...acts.map((a) => `${a.type}${'q' in a && a.q ? ` ${a.q}` : ''}${'date' in a && a.date ? ` ${a.date}` : ''}${'title' in a && a.title ? ` ${a.title}` : ''}`),
    ...r.facts.map((f) => (f.type === 'money' ? `R$ ${f.money.title} ${f.money.kind === 'income' ? '+' : '-'}${f.money.amount} ${f.date}` : f.type === 'did' ? `fez ${f.title} ${f.date} ${f.at ?? '-'}${f.chapters ? ` ${f.chapters}cap` : ''}` : f.type === 'sleep' ? `sono ${f.bed ?? '-'} ${f.wake ?? '-'}` : f.type === 'mood' ? `humor ${f.moods.join()}` : f.type)),
    ...r.plans.map((p) => `${p.kind} ${p.title} ${p.date}${p.endDate > p.date ? `>${p.endDate}` : ''} ${p.time ?? '-'}${p.repeat.length ? ` r${p.repeat.join('')}` : ''}${p.last ? ` até ${p.last}` : ''}`),
  ];
};

describe('ditado sem vírgula', () => {
  it.each([
    // Correção no meio da frase: vale a última.
    ['amanhã tenho dentista às 3 não às 5', ['event Dentista 2026-12-24 17:00']],
    ['amanhã tenho dentista às 3, não, às 5', ['event Dentista 2026-12-24 17:00']],
    ['dentista amanhã às 3 quer dizer às 4', ['event Dentista 2026-12-24 16:00']],
    ['amanhã às 5 não pera às 6 tem treino', ['event Treino 2026-12-24 18:00']],
    ['futebol sábado às 3 aliás domingo', ['event Futebol 2026-12-27 15:00']],
    ['reunião às 2 opa às 3 da tarde amanhã', ['event Reunião 2026-12-24 15:00']],
    ['prova quinta não sexta às 8', ['event Prova 2026-12-25 08:00']],
    // Acordar é de manhã, dormir é de noite.
    ['acordar amanhã às 6 e meia', ['event Acordar 2026-12-24 06:30']],
    ['quero acordar às 6 todos os dias', ['event Acordar 2026-12-24 06:00 r0123456']],
    ['vou dormir às 10 e meia hoje', ['event Dormir 2026-12-23 22:30']],
    // Vários dias.
    ['academia segunda quarta e sexta às 19h', ['event Academia 2026-12-23 19:00 r135']],
    ['violão terça e quinta às 5 da tarde', ['event Violão 2026-12-24 17:00 r24']],
    ['inglês às segundas e quartas às 3 e meia', ['event Inglês 2026-12-23 15:30 r13']],
    ['escola das 7 ao meio-dia e meia de segunda a sexta', ['event Escola 2026-12-24 07:00 r12345']],
    ['aula de violão toda quarta às 18h30 até março', ['event Aula de violão 2026-12-23 18:30 r3 até 2027-03-31']],
    // Datas.
    ['viagem pra praia do dia 2 ao dia 10 de janeiro', ['span Viagem pra praia 2027-01-02>2027-01-10 -']],
    ['mês que vem dia 10 consulta com ortodontista às 14h30', ['event Consulta com ortodontista 2027-01-10 14:30']],
    ['semana que vem tenho prova de química na terça', ['task Prova de química 2026-12-29 -']],
    ['prova de matemática dia vinte e oito às oito', ['event Prova de matemática 2026-12-28 08:00']],
    ['tenho três provas semana que vem matemática segunda português terça e ciências quinta', ['task Prova de matemática 2026-12-28 -', 'task Prova de português 2026-12-29 -', 'task Prova de ciências 2026-12-31 -']],
    ['levar o cachorro pra passear às 5 e às 9 da noite', ['event Levar o cachorro pra passear 2026-12-23 17:00', 'event Levar o cachorro pra passear 2026-12-23 21:00']],
    // Hora que já passou.
    ['ligar pra minha avó às 7', ['event Ligar pra minha avó 2026-12-23 19:00']],
    ['fiz academia das 6 às 7 e meia', ['fez Fiz academia 2026-12-23 360']],
    // Passado e futuro juntos.
    ['joguei bola com os amigos das 3 às 5 e amanhã tenho prova de inglês às 8', ['fez Joguei bola com os amigos 2026-12-23 900', 'event Prova de inglês 2026-12-24 08:00']],
    // Dinheiro.
    ['ganhei o jogo de 3 a 1', ['fez Ganhei o jogo 3×1 2026-12-23 -']],
    ['comprei um caderno de 20 e uma caneta de 5', ['R$ Caderno -20 2026-12-23', 'R$ Caneta -5 2026-12-23']],
    ['gastei mil e duzentos no celular', ['R$ Celular -1200 2026-12-23']],
    ['gastei 32 e 50 no ifood ontem', ['R$ Ifood -32.5 2026-12-22']],
    // Sobras do ditado.
    ['tipo amanhã eu tenho que entregar o trabalho de geografia né', ['task Entregar o trabalho de geografia 2026-12-24 -']],
    ['então amanhã tipo eu vou ter que ir no médico às 9 da manhã sabe', ['event Ir no médico 2026-12-24 09:00']],
    ['domingo que vem churrasco na casa do João ao meio dia', ['event Churrasco na casa do João 2026-12-27 12:00']],
    ['li dois capítulos do Hunger Games', ['fez Li 2 capítulos do Hunger Games 2026-12-23 - 2cap']],
    ['quero ler os capítulos 5 a 10 essa semana', ['goal Ler capítulos 5 a 10 2026-12-23 -']],
    ['não dormi nada', ['humor tired']],
  ])('%s', (s, want) => {
    expect(read(s)).toEqual(want);
  });

  it.each([
    ['que horas é o dentista', 'when dentista'],
    ['que horas é minha próxima aula', 'next'],
    ['quanto eu gastei ontem', 'spent'],
    ['tenho alguma coisa sábado', 'day 2026-12-26'],
    ['to livre amanhã à tarde', 'day 2026-12-24'],
    ['apagar a tarefa de arrumar o quarto', 'remove Arrumar o quarto'],
    ['o jogo foi cancelado', 'remove Jogo'],
    ['adianta o jogo pra sexta', 'move Jogo 2026-12-25'],
    ['renomeia a reunião para reunião de pais', 'rename Reunião Reunião de pais'],
    ['bora focar 1 hora em química', 'focus'],
    ['a cada dois dias regar as plantas', 'habit Regar as plantas'],
    ['hoje choveu', 'phrase'],
    ['desfaz', 'dunno'],
  ])('entende o pedido: %s', (s, want) => {
    expect(read(s)).toEqual([want]);
  });

  it('arrumar duas vezes dá no mesmo, e anotação fica como foi dita', () => {
    for (const s of ['acordar às 6 e meia ir pra escola às 7', 'vou dormir às 10 e meia hoje', 'violão terça e quinta às 5']) expect(tidyHeard(tidyHeard(s, T), T)).toBe(tidyHeard(s, T));
    expect(tidyHeard('anota que tipo a prova é às 3 não às 5', T)).toBe('anota que tipo a prova é às 3 não às 5');
  });
});
