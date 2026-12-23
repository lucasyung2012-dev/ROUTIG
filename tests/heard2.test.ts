import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { matchTask } from '@/domain/habitLink';
import { blocksToText, textToBlocks } from '@/domain/notes';
import { parseQuick } from '@/domain/quickParse';
import { saidDay } from '@/domain/saidDay';
import { takeActs } from '@/domain/talkAct';
import { movedTo } from '@/data/talkActRepo';

const T = '2026-12-23'; // quarta-feira
const act = (s: string) => takeActs(s, T).acts[0];
const all = (s: string) => {
  const a = takeActs(s, T);
  return { acts: a.acts, ...parseAll(a.rest, T, T, 980) };
};

describe('segunda rodada de frases ditadas', () => {
  it('"às 5 e 40" é 5:40', () => {
    expect(all('acordar às 5 e 40 amanhã pra viajar').plans[0]).toMatchObject({ title: 'Acordar pra viajar', date: '2026-12-24', time: '05:40' });
  });
  it('terça e sexta: aula repete, reunião são duas', () => {
    expect(all('marca futsal terça e sexta às 6 da tarde').plans[0]).toMatchObject({ title: 'Futsal', repeat: [2, 5], time: '18:00' });
    expect(all('reunião terça e sexta às 3').plans.map((p) => p.date)).toEqual(['2026-12-29', '2026-12-25']);
  });
  it('mudar a hora sem dizer manhã nem noite mantém o período', () => {
    const a = act('passa o jantar de hoje para as 9');
    expect(a).toMatchObject({ type: 'move', time: '09:00', half: true });
    expect(movedTo({ date: T, time: '20:00' }, a as never)).toEqual([T, '21:00']);
    expect(movedTo({ date: T, time: '08:00' }, a as never)).toEqual([T, '09:00']);
    expect(act('passa o jantar de hoje pras 9 da noite')).toMatchObject({ type: 'move', time: '21:00' });
  });
  it('mudou, empurra e puxa', () => {
    expect(act('o dentista mudou de horário agora é às 4 e meia')).toMatchObject({ type: 'move', q: 'Dentista', time: '16:30' });
    expect(act('empurra a academia uma hora pra frente')).toMatchObject({ type: 'move', shift: 60 });
    expect(act('puxa o dentista pra mais cedo uma hora')).toMatchObject({ type: 'move', shift: -60 });
  });
  it('primeira segunda de fevereiro, última sexta do mês', () => {
    expect(all('prova bimestral na primeira segunda de fevereiro').plans[0]).toMatchObject({ title: 'Prova bimestral', date: '2027-02-01' });
    expect(all('entrega na última sexta de janeiro').plans[0]?.date).toBe('2027-01-29');
    expect(all('volta às aulas dia primeiro de fevereiro').plans[0]?.date).toBe('2027-02-01');
  });
  it('o que já foi e o que ainda vem, na mesma frase', () => {
    const r = all('hoje de manhã fui na academia e à tarde tenho kumon às 5');
    expect(r.facts).toHaveLength(1);
    expect(r.plans[0]).toMatchObject({ title: 'Kumon', time: '17:00' });
    expect(all('perdemos o jogo de 2 a 1').facts[0]).toMatchObject({ type: 'did' });
    expect(all('dormi tarde fui deitar às 2 e acordei 11 e meia').facts).toEqual([expect.objectContaining({ type: 'sleep', bed: 120, wake: 690 })]);
  });
  it('nervoso com a prova é ansioso; com o irmão é irritado', () => {
    expect(all('tô nervoso com a apresentação').facts[0]).toMatchObject({ moods: ['anxious'] });
    expect(all('estou nervoso com meu irmão').facts[0]).toMatchObject({ moods: ['angry'] });
  });
  it('foco e listas', () => {
    expect(act('foco de meia hora em matemática')).toMatchObject({ type: 'focus', minutes: 30, about: 'Matemática' });
    expect(act('quero focar até às 5 e meia em alemão')).toMatchObject({ type: 'focus', about: 'Alemão', until: 330 });
    expect(act('põe na lista de compras shampoo e pasta de dente')).toMatchObject({ type: 'list', items: ['Shampoo', 'Pasta de dente'] });
    expect(act('adiciona arroz feijão e papel higiênico na lista de compras')).toMatchObject({ items: ['Arroz', 'Feijão', 'Papel higiênico'] });
  });
  it.each([
    ['que horas é a academia sexta', { type: 'when', q: 'Academia', date: '2026-12-25' }],
    ['que horas começa o cinema', { type: 'when', q: 'cinema' }],
    ['a que horas eu dormi ontem', { type: 'night' }],
    ['qual é a próxima prova', { type: 'exam' }],
    ['o que eu preciso entregar essa semana', { type: 'go', to: '/tasks' }],
    ['quero ver meus gastos', { type: 'go', to: '/finance' }],
    ['quanto eu recebi esse mês', { type: 'go', to: '/finance' }],
    ['quanto eu já li do hunger games', { type: 'chapters', q: 'hunger games' }],
    ['quantas horas eu fiquei no celular essa semana', { type: 'screen' }],
    ['quando acaba as férias', { type: 'until', q: 'Férias' }],
  ])('pergunta: %s', (s, want) => expect(act(s)).toMatchObject(want));
});

it('acha a tarefa que a pessoa disse que terminou, e só ela', () => {
  const tasks = [{ title: 'Devolver o livro' }, { title: 'Comprar presente da mãe' }, { title: 'Entregar redação' }, { title: 'Estudar' }];
  expect(matchTask(tasks, 'Terminei a tarefa de devolver o livro')?.title).toBe('Devolver o livro');
  expect(matchTask(tasks, 'Comprei o presente da mãe')?.title).toBe('Comprar presente da mãe');
  expect(matchTask(tasks, 'Entreguei a redação')?.title).toBe('Entregar redação');
  expect(matchTask(tasks, 'Li um livro')).toBeUndefined();
  expect(matchTask(tasks, 'Estudei alemão')).toBeUndefined();
});

it('escrevendo uma nota, o espaço e a linha nova não somem', () => {
  let text = '';
  for (const c of 'uma ideia nova\naqui\n- pão\n---\n# título') text = blocksToText(textToBlocks(text + c, true)).text;
  expect(text).toBe('uma ideia nova\naqui\n- pão\n---\n# título');
});

it('o dia dito no que já aconteceu', () => {
  expect(saidDay('açaí 15 na segunda', T)).toEqual({ text: 'açaí 15', date: '2026-12-21' });
  expect(saidDay('segunda camisa 40', T)).toEqual({ text: 'segunda camisa 40', date: T });
  expect(saidDay('uber 18 ontem', T).date).toBe('2026-12-22');
});

it('a nota não vira data, e toda semana quinta repete', () => {
  expect(parseQuick('passar na prova de matemática com 9 até 20 de março', T)).not.toMatchObject({ kind: 'span' });
  expect(parseQuick('regar plantas toda semana quinta', T)).toMatchObject({ title: 'Regar plantas', repeat: [4] });
});
