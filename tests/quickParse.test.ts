import { describe, expect, it } from 'vitest';
import { parseMany, parseQuick } from '@/domain/quickParse';

// Terça-feira.
const T = '2026-12-22';
const p = (s: string) => parseQuick(s, T)!;
const short = (s: string) => {
  const r = p(s);
  return [r.kind, r.title, r.date, r.time, r.durationMin, r.approx];
};

describe('frase solta vira compromisso', () => {
  it('o pedido original: almoço de família, sábado, aproximadamente meio-dia e 10 até 2', () => {
    expect(short('Almoço de família, de sábado, aproximadamente meio-dia e 10 até 2')).toEqual(['event', 'Almoço de família', '2026-12-26', '12:10', 110, true]);
    expect(short('almoço de família sábado mais ou menos 12:10 até as 14h')).toEqual(['event', 'Almoço de família', '2026-12-26', '12:10', 110, true]);
    expect(short('Almoço de família no sábado, por volta das 12h10 às 14h.')).toEqual(['event', 'Almoço de família', '2026-12-26', '12:10', 110, true]);
  });
  it('horas faladas de vários jeitos', () => {
    expect(short('dentista amanhã 15h')).toEqual(['event', 'Dentista', '2026-12-23', '15:00', 60, false]);
    expect(short('dentista amanhã às 3 da tarde por 40 minutos')).toEqual(['event', 'Dentista', '2026-12-23', '15:00', 40, false]);
    expect(short('médico quinta às 9 e meia')).toEqual(['event', 'Médico', '2026-12-24', '09:30', 60, false]);
    expect(short('reunião depois de amanhã das 9 às 11 da manhã')).toEqual(['event', 'Reunião', '2026-12-24', '09:00', 120, false]);
    expect(short('jantar com a vovó sexta às 8')).toEqual(['event', 'Jantar com a vovó', '2026-12-25', '20:00', 120, false]);
    expect(short('treinar hoje às 17h30 por 1h30')).toEqual(['event', 'Treinar', T, '17:30', 90, false]);
    expect(short('cinema sábado lá pelas 7 da noite')).toEqual(['event', 'Cinema', '2026-12-26', '19:00', 120, true]);
    expect(short('festa dia 31 às 22h até 2')).toEqual(['event', 'Festa', '2026-12-31', '22:00', 240, false]);
    expect(short('aula de violão às 16 horas')).toEqual(['event', 'Aula de violão', T, '16:00', 60, false]);
  });
  it('datas: dia, mês escrito, virada de ano e o próprio dia da semana', () => {
    expect(p('dentista 5 de janeiro às 10h').date).toBe('2027-01-05');
    expect(p('dentista dia 5 às 10h').date).toBe('2027-01-05');
    expect(p('dentista 28/12 10h').date).toBe('2026-12-28');
    expect(p('dentista terça 10h').date).toBe('2026-12-29');
    expect(p('dentista sábado que vem 10h')).toMatchObject({ date: '2026-12-26', title: 'Dentista' });
  });
  it('repete toda semana', () => {
    expect(p('academia toda segunda e quarta às 18h')).toMatchObject({ kind: 'event', title: 'Academia', repeat: [1, 3], date: '2026-12-23', time: '18:00' });
    expect(p('tomar remédio todos os dias às 8h').repeat).toHaveLength(7);
  });
  it('férias e viagens viram um período', () => {
    expect(p('férias de 20/12 a 31/1')).toMatchObject({ kind: 'span', title: 'Férias', endDate: '2027-01-31' });
    expect(p('viagem para a praia de 3 a 8 de janeiro')).toMatchObject({ kind: 'span', title: 'Viagem para a praia', date: '2027-01-03', endDate: '2027-01-08' });
    expect(p('viagem de 30/12 a 2/1')).toMatchObject({ date: '2026-12-30', endDate: '2027-01-02' });
  });
});

describe('tarefas e objetivos', () => {
  it('sem hora é tarefa; número solto não vira horário', () => {
    expect(p('comprar 2 cadernos')).toMatchObject({ kind: 'task', title: 'Comprar 2 cadernos', time: null, hasDate: false });
    expect(p('entregar redação sexta')).toMatchObject({ kind: 'task', title: 'Entregar redação', date: '2026-12-25' });
  });
  it('objetivo com ritmo, capítulos ou passos', () => {
    expect(p('tocar violão 4 vezes por semana 30 min')).toMatchObject({ kind: 'goal', title: 'Tocar violão', perWeek: 4, durationMin: 30, icon: 'music', steps: false });
    expect(p('ler Hunger Games, 27 capítulos')).toMatchObject({ kind: 'goal', title: 'Ler Hunger Games', chapters: 27, icon: 'book' });
    expect(p('quero terminar meu jogo')).toMatchObject({ kind: 'goal', title: 'Terminar meu jogo', steps: true });
    expect(p('estudar alemão três vezes por semana')).toMatchObject({ kind: 'goal', perWeek: 3, icon: 'language' });
  });
  it('Kumon todo dia é objetivo de 7 vezes por semana', () => expect(p('fazer Kumon todo dia')).toMatchObject({ kind: 'goal', title: 'Fazer Kumon', perWeek: 7 }));
  it('várias linhas de uma vez; linha vazia não conta', () => {
    expect(parseMany('dentista amanhã 9h\n\naprender chinês; comprar pão', T).map((i) => [i.kind, i.title])).toEqual([
      ['event', 'Dentista'],
      ['goal', 'Aprender chinês'],
      ['task', 'Comprar pão'],
    ]);
    expect(parseQuick('   ', T)).toBeNull();
  });
});
