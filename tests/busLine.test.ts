import { describe, expect, it } from 'vitest';
import { busLine, facadeOf, kindOf, landOf, placeOf } from '@/domain/busLine';
import { dayKind } from '@/domain/dayKind';
import type { Stop, StopSource } from '@/domain/route';
import { iconFor } from '@/domain/routeIcons';

const h = (n: number) => Math.round(n * 60);
const stop = (title: string, at: number | null, source: StopSource = 'event', p: Partial<Stop> = {}): Stop => ({ key: title, source, refId: title, title, from: '', icon: iconFor(title, source === 'task' ? 'task' : 'star'), minutes: 30, at: at === null ? null : h(at), approx: false, done: false, short: false, ...p });
const done = (title: string, at: number | null, source: StopSource = 'event') => stop(title, null, source, { done: true, ...(at === null ? {} : { when: { at: h(at), minutes: 30, approx: false } }) });
const names = (l: ReturnType<typeof busLine>) => l.stops.map((x) => x.stop.title);

/** Um dia de aula cheio. */
const school = [
  done('Revisar história', 6.5, 'task'),
  done('Escola', 7),
  stop('Lição de matemática', 13.5, 'task'),
  stop('Kumon', 16),
  stop('Aula de violão', 17, 'event', { minutes: 50 }),
  stop('Jogo de futebol', 18.25, 'event', { minutes: 60 }),
  stop('Jantar em família', 19.75),
  stop('Treinar violão', null, 'goal', { icon: 'music' }),
  stop('Ler um livro', null, 'goal', { icon: 'book' }),
  stop('Arrumar a mochila', null, 'task', { minutes: 10 }),
  stop('Tomar banho', null, 'task'),
  stop('Dormir', 22.5, 'task'),
];

describe('a bordo ou parada de verdade', () => {
  it.each([
    ['Kumon', 'event'], ['Estudar para a prova de física', 'event'], ['Lição de matemática', 'task'], ['Ler um livro', 'goal'],
    ['Treinar violão', 'goal'], ['Tocar violão', 'event'], ['Prova de história', 'study'], ['Aula de inglês online', 'event'],
    ['Assistir ao jogo de futebol', 'event'], ['Fazer um resumo de prova', 'task'], ['Arrumar o quarto', 'task'], ['Dormir', 'event'], ['Rotina da manhã', 'habit'],
  ] as const)('%s (%s) é a bordo', (title, source) => expect(kindOf({ title, source })).toBe('aboard'));
  it.each([
    ['Escola', 'event'], ['Aula de violão', 'event'], ['Ir ao cinema', 'event'], ['Cinema com amigos', 'task'], ['Dentista', 'task'],
    ['Jantar em família', 'event'], ['Jogo de futebol', 'event'], ['Comprar pão', 'task'], ['Reunião do grupo', 'event'], ['Aula de natação', 'event'], ['Fazer exame de sangue', 'event'],
  ] as const)('%s (%s) é parada de verdade', (title, source) => expect(kindOf({ title, source })).toBe('place'));
  it('o lugar escrito no compromisso manda mais que o nome', () => {
    expect(kindOf({ title: 'Kumon', source: 'event' }, 'Unidade do centro')).toBe('place');
    expect(kindOf({ title: 'Aula de violão', source: 'event' }, 'Em casa')).toBe('aboard');
    expect(kindOf({ title: 'Reunião do grupo', source: 'event' }, 'Google Meet')).toBe('aboard');
  });
  it('reconhece o lugar pelo nome, e pelo que está escrito no lugar', () => {
    expect(['Escola', 'Aula de violão', 'Cinema com amigos', 'Jantar em família', 'Jogo de futebol', 'Dentista', 'Aniversário', 'Comprar pão', 'Almoço na casa da avó', 'Reunião do grupo'].map((x) => placeOf(x)))
      .toEqual(['school', 'music', 'cinema', 'food', 'sport', 'health', 'party', 'shop', 'home', 'other']);
    expect(placeOf('Encontro', 'Shopping do bairro')).toBe('shop');
  });
});

describe('a paisagem de cada área e a cena de cada chegada', () => {
  it.each([
    ['Revisar para a prova', 'serra'], ['Leitura', 'neve'], ['Praticar alemão', 'vale'], ['Praticar instrumento', 'costa'], ['Corrida leve', 'arena'], ['Criar um projeto', 'blocos'],
    ['Ver um filme', 'estudios'], ['Minha meta da semana', 'herois'], ['Planejar amanhã', 'relogio'], ['Dormir', 'porto'], ['Outra coisa', 'serra'], ['Read a book', 'neve'], ['Tidy my room', 'relogio'],
  ] as const)('a bordo, "%s" é %s', (title, land) => expect(landOf(stop(title, null, 'goal'))).toBe(land));
  it.each([
    ['Jogo de futebol', 'quadra'], ['Jantar fora', 'restaurante'], ['Aniversário', 'familia'], ['Almoço na casa da avó', 'familia'], ['Ir ao shopping', 'shopping'], ['Cinema', 'cinema'], ['Dentista', 'clinica'],
    ['Aula de natação', 'piscina'], ['Passeio no parque', 'parque'], ['Escola', 'escola'], ['Aula de violão', 'musica'], ['Reunião do grupo', 'generico'], ['Soccer match', 'quadra'],
  ] as const)('a chegada de "%s" é %s', (title, facade) => expect(facadeOf(title)).toBe(facade));
  it('só a parada de verdade tem cena de chegada, e vai pela cidade', () => {
    expect(busLine([stop('Jogo de futebol', 18)], h(9)).next).toMatchObject({ land: 'sp', facade: 'quadra' });
    expect(busLine([stop('Ler um livro', null, 'goal')], h(9)).next).toMatchObject({ land: 'neve', facade: null });
  });
});

describe('a linha do dia', () => {
  it('num dia de aula: o que passou, o ônibus, a próxima, o que tem hora, o que é quando quiser e dormir', () => {
    const l = busLine(school, h(15.3));
    expect(names(l)).toEqual(['Revisar história', 'Escola', 'Lição de matemática', 'Treinar violão', 'Kumon', 'Aula de violão', 'Jogo de futebol', 'Jantar em família', 'Ler um livro', 'Arrumar a mochila', 'Dormir']);
    expect(l.stops.map((x) => x.state)).toEqual(['done', 'done', 'late', 'now', ...Array(7).fill('later')]);
    expect(l.bus).toBe(3);
    expect(l.ticks.map((s) => s.title)).toEqual(['Tomar banho']);
  });
  it('escreve a parte do dia só quando ela muda', () => {
    expect(busLine(school, h(15.9)).stops.map((x) => x.part)).toEqual(['morning', undefined, 'afternoon', undefined, undefined, 'evening', undefined, 'any', undefined, undefined, undefined]);
  });
  it('o que não tem hora só passa na frente se couber antes do horário marcado', () => {
    expect(busLine(school, h(15.3)).next?.stop.title).toBe('Treinar violão');
    expect(busLine(school, h(15.7)).next?.stop.title).toBe('Arrumar a mochila');
    expect(busLine(school, h(15.95)).next?.stop.title).toBe('Kumon');
  });
  it('o compromisso em andamento ainda é o da vez', () => {
    expect(busLine([stop('Aula de violão', 17, 'event', { minutes: 50 })], h(17.5)).next).toMatchObject({ state: 'now', kind: 'place', place: 'music' });
  });
  it('a parada em viagem continua na vez, mesmo depois da hora', () => {
    const l = busLine(school, h(15.3), { current: 'Lição de matemática' });
    expect(l.next?.stop.title).toBe('Lição de matemática');
    expect(l.stops.filter((x) => x.stop.title === 'Lição de matemática')).toHaveLength(1);
    expect(l.bus).toBe(2);
  });
  it('se só sobrou o que ficou para trás, oferece o que ainda dá para fazer', () => {
    const l = busLine([stop('Lição de matemática', 13, 'task'), stop('Dentista', 14), stop('Dormir', 22.5, 'task')], h(20));
    expect(l.next?.stop.title).toBe('Lição de matemática');
    expect(l.stops.map((x) => x.state)).toEqual(['late', 'now', 'later']);
    expect(busLine([stop('Dentista', 14), stop('Dormir', 22.5, 'task')], h(20)).next).toMatchObject({ sleep: true });
  });
  it('dia fechado e dia vazio não têm próxima parada', () => {
    const l = busLine([done('Escola', 7), done('Ler um livro', null, 'goal')], h(20));
    expect(l).toMatchObject({ next: null, bus: 2 });
    expect(busLine([], h(9))).toEqual({ stops: [], next: null, bus: 0, ticks: [] });
  });
  it('a paisagem segue a área a bordo, e é a cidade até um lugar', () => {
    const land = Object.fromEntries(busLine(school, h(5)).stops.map((x) => [x.stop.title, x.land]));
    expect(land).toMatchObject({ 'Lição de matemática': 'serra', 'Ler um livro': 'neve', 'Aula de violão': 'sp', 'Treinar violão': 'costa', 'Arrumar a mochila': 'relogio', Dormir: 'porto', Escola: 'sp' });
  });
  it('jantar com lugar marcado é parada; sozinho, é toque rápido', () => {
    const list = [stop('Jantar', 20)];
    expect(busLine(list, h(18)).ticks).toHaveLength(1);
    expect(busLine(list, h(18), { where: { Jantar: 'Restaurante' } }).next).toMatchObject({ kind: 'place', place: 'food' });
  });
  it('dormir depois da meia-noite fica no fim, sem título', () => {
    const l = busLine([stop('Dormir', 24.5, 'task'), stop('Cinema', 21)], h(20));
    expect(names(l)).toEqual(['Cinema', 'Dormir']);
    expect(l.stops[1]!.part).toBeUndefined();
  });
});

describe('a linha em cada tipo de dia', () => {
  const kind = (date: string, tags: Array<{ title: string; categoryId: string }>, l: ReturnType<typeof busLine>) => dayKind(date, { tags, school: l.stops.filter((x) => x.place === 'school' && x.at !== null).map((x) => ({ at: x.at!, minutes: x.stop.minutes })) }).id;
  it('fim de semana, feriado, férias e dia de aula', () => {
    const free = busLine([stop('Ler um livro', null, 'goal'), stop('Cinema', 16)], h(9));
    expect(kind('2027-03-13', [], free)).toBe('weekend');
    expect(kind('2027-04-21', [], free)).toBe('holiday');
    expect(kind('2027-07-06', [{ title: 'Férias', categoryId: 'vacation' }], free)).toBe('vacation');
    expect(kind('2027-03-09', [], busLine([stop('Escola', 7, 'event', { minutes: 300 })], h(6)))).toBe('school');
    expect(free.next?.stop.title).toBe('Ler um livro');
  });
});
