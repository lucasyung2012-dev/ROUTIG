import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';

/* Frases ditadas de verdade: o que cada uma vira, em uma linha. Quarta, 18 de novembro de 2026, às 21h. */
const D = '2026-11-18';
const NOW = 21 * 60;
const hm = (m: number | null) => (m === null ? '' : ` ${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`);
const day = (x: string | null) => (!x || x === D ? '' : ` ${x.slice(8)}/${x.slice(5, 7)}`);

function read(said: string): string[] {
  const { acts, rest } = takeActs(spokenFix(said).text, D);
  const r = parseAll(rest, D, D, NOW, []);
  return [
    ...acts.map((a) => (a.type === 'remove' ? `tira ${a.q}${day(a.date)}` : a.type === 'move' ? `muda ${a.q}${a.time ? ` ${a.time}` : ''}${day(a.date)}` : a.type)),
    ...r.facts.map((f) => {
      if (f.type === 'did') return `${f.inner ? '> ' : ''}${f.title}${day(f.date)}${hm(f.at)}${f.minutes ? ` +${f.minutes}` : ''}`;
      if (f.type === 'sleep') return `sono${hm(f.bed)}${hm(f.wake)}${f.hours ? ` ${f.hours}h` : ''}`;
      return f.type === 'money' ? `${f.money.title} R$${f.money.amount}` : f.type;
    }),
    ...r.plans.map((p) => `plano ${p.title}${day(p.date)}${p.time ? ` ${p.time}` : ''}${p.ends ? ` +${p.durationMin}` : ''}${p.repeat.length ? ` rep${p.repeat.join('')}` : ''}${p.monthly ? ' mensal' : ''}`),
  ];
}

const SAID: Array<[string, string[]]> = [
  // O dia que passou.
  ['a gente nadou', ['A gente nadou']],
  ['chegamos em casa às 7', ['Chegamos em casa 19:00']],
  ['meu amigo veio aqui das 3 às 6', ['Meu amigo veio aqui 15:00 +180']],
  ['teve festa na escola', ['Teve festa na escola']],
  ['almocei umas 2', ['Almocei 14:00']],
  ['jantei 7 e meia', ['Jantei 19:30']],
  ['tomei café 8 e 10', ['Tomei café 8:10']],
  ['almocei 10 pra 1', ['Almocei 12:50']],
  ['estudei das 15 pras 3 às 4', ['Estudei 14:45 +75']],
  ['dormi super bem, umas 9 horas', ['sono 9h']],
  ['acordei tarde, às 11', ['sono 11:00']],
  ['dormi das 3 às 4', ['Cochilei 15:00 +60']],
  ['dormi das 11 às 7', ['sono 23:00 7:00']],
  ['estudei das 2 às 3 e das 4 às 5', ['Estudei 14:00 +60', 'Estudei 16:00 +60']],
  ['estudei matemática das 2 às 3 e física das 3 às 4', ['Estudei matemática 14:00 +60', 'Estudei física 15:00 +60']],
  ['joguei das 3 às 5, quer dizer, das 4 às 6', ['Joguei 16:00 +120']],
  ['estudei português, não, matemática', ['Estudei matemática']],
  ['sexta eu fui numa festa', ['Fui numa festa 13/11']],
  ['de tarde eu estudei e de noite eu vi um filme', ['Estudei 15:00', 'Vi um filme 20:00']],
  ['fui no clube e lá eu nadei e joguei tênis', ['Fui no clube', '> Nadei', '> Joguei tênis']],
  ['Tomei banho às 7 por 30 minutos', ['Tomei banho 7:00 +30']],
  ['o treino foi das 5 às 6', ['O treino 17:00 +60']],
  ['hoje fui na escola das 7 às 12 e no inglês das 3 às 4', ['Fui na escola 7:00 +300', 'Fui no inglês 15:00 +60']],
  ['eu e meu amigo jogamos bola das 3 às 5', ['Jogamos bola com meu amigo 15:00 +120']],
  ['dormi até as dez', ['sono 10:00']],
  ['vi vídeos no YouTube das sete e meia até oito e aí eu nadei até as dez', ['Vi vídeos no YouTube 7:30 +30', 'Nadei 8:00 +120']],
  ['vi um filme às 8:50, depois li um livro às 11:05', ['Vi um filme 8:50', 'Li um livro 11:05']],
  ['das oito e meia até as nove e meia eu estudei', ['Estudei 8:30 +60']],
  ['passeei com o cachorro até as 7 e 35, às 7 e 35 eu toquei violão', ['Passeei com o cachorro', 'Toquei violão 7:35']],
  // O que fez, o que gastou e o que ainda vem, na mesma frase.
  ['estudei e à noite vou ver filme', ['Estudei', 'plano Ver filme 20:00']],
  ['gastei 10 reais no lanche e amanhã tenho prova de química', ['Lanche R$10', 'plano Prova de química 19/11']],
  ['ganhei 50 reais e fui no cinema', ['Ganhei R$50', 'Fui no cinema']],
  ['tô feliz tirei 10 na prova de inglês', ['mood', 'Tirei 10 na prova de inglês']],
  // Pedidos.
  ['apaga o inglês, vou no dentista às 4', ['tira Inglês', 'plano Ir no dentista 16:00']],
  ['cancela o treino por causa da chuva', ['tira Treino']],
  ['não tenho dentista', ['tira Dentista']],
  ['empurra o jantar pra 21h', ['muda Jantar 21:00']],
  ['adia o treino e o inglês pra amanhã', ['muda Treino 19/11', 'muda Inglês 19/11']],
  ['dá pra mudar o treino pras 7', ['muda Treino 07:00']],
  ['treino cancelado', ['tira Treino']],
  ['mudaram o inglês pra quinta', ['muda Inglês 19/11']],
  ['tenho inglês às 5 mas não vou', ['tira Inglês']],
  ['o inglês é às 5 não às 4', ['muda Inglês 17:00']],
  ['se chover não vou na academia', ['note']],
  ['amanhã tenho médico então não vou pra escola', ['tira Escola 19/11', 'plano Médico 19/11 09:00']],
  ['amanhã apaga o inglês e o treino', ['tira Inglês 19/11', 'tira Treino 19/11']],
  ['o treino foi cancelado', ['tira Treino']],
  ['cancela o inglês que eu tô doente', ['tira Inglês', 'mood']],
  ['não vou mais no treino às 6 vou às 7', ['muda Treino 07:00']],
  ['preciso remarcar o dentista', ['plano Remarcar o dentista']],
  // Planos.
  ['amanhã vou tomar café e vou pra escola', ['plano Tomar café 19/11', 'plano Ir pra escola 19/11']],
  ['amanhã às 7 acordo e às 8 vou pra escola', ['plano Acordar 19/11 07:00', 'plano Ir pra escola 19/11 08:00']],
  ['amanhã eu acordo às 7 tomo café e vou no parque', ['plano Acordar 19/11 07:00', 'plano Tomar café 19/11 07:10', 'plano Parque 19/11 07:25']],
  ['viagem de segunda a quinta', ['plano Viagem 23/11']],
  ['acordar às 7 de segunda a sexta e às 9 no sábado', ['plano Acordar 19/11 07:00 rep12345', 'plano Acordar 21/11 09:00 rep6']],
  ['amanhã tenho vôlei', ['plano Vôlei 19/11']],
  ['todo dia 5 pagar a academia', ['plano Pagar a academia 05/12 mensal']],
  ['aula aos sábados às 10', ['plano Aula 21/11 10:00 rep6']],
  ['estudar uma hora por dia', ['plano Estudar +60 rep0123456']],
  ['dentista dia 20 e 27 às 15h', ['plano Dentista 20/11 15:00', 'plano Dentista 27/11 15:00']],
  ['amanhã escola das 7 às 12 e dentista às 3', ['plano Escola 19/11 07:00 +300', 'plano Dentista 19/11 15:00']],
  ['prova de matemática dia 21 português dia 22', ['plano Prova de matemática 21/11', 'plano Prova de português 22/11']],
  ['fazer os exercícios 3 a 8 de física', ['plano Fazer os exercícios do 3 ao 8 de física']],
  ['tenho até sexta pra terminar o relatório', ['plano Terminar o relatório 20/11']],
  // O dia contado hora por hora.
  ['tomei café desde as oito até as oito e meia e às nove fui na casa da minha avó', ['Tomei café 8:00 +30', 'Fui na casa da minha avó 9:00']],
  ['amanhã às 7h10 eu vou ver vídeos. às 8h40 tenho que programar o meu site, às 9h10 eu vou estudar matemática', ['plano Ver vídeos 19/11 07:10', 'plano Programar o meu site 19/11 08:40', 'plano Estudar matemática 19/11 09:10']],
];

describe('frases ditadas de verdade', () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date(`${D}T21:00:00`), toFake: ['Date'] }));
  afterEach(() => void vi.useRealTimers());
  it.each(SAID)('%s', (said, want) => expect(read(said)).toEqual(want));
});
