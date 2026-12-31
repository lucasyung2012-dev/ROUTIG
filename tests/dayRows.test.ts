import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { eraseThing } from '@/data/eraseRepo';
import { addLine, fixThing, loadJournalMonth } from '@/data/journalRepo';
import { completeStop, createQuick } from '@/data/routeRepo';
import { addDays, todayKey } from '@/domain/dates';
import { dayRows, didTitle } from '@/domain/dayRows';
import type { JournalSheet, JournalThing } from '@/domain/journal';
import { dayThings, rowTime } from '@/features/insights/weeklyReport';
import { parseQuick } from '@/domain/quickParse';
import type { Stop } from '@/domain/route';

let n = 0;
const thing = (title: string, time: string | null, minutes = 0, o: Partial<JournalThing> = {}): JournalThing => ({ key: `task:${n++}:0`, title, icon: 'star', done: true, time, minutes, ...o });
const told = (title: string, time: string | null, minutes = 0, o: Partial<JournalThing> = {}) => thing(title, time, minutes, { line: { id: `l${n}`, text: title, icon: 'star', at: null, approx: false, minutes }, ...o });

describe('a lista do dia', () => {
  it.each([
    ['Tomar banho', 'Tomei banho'],
    ['Ler o Hunger Games', 'Li o Hunger Games'],
    ['Me arrumar para dormir', 'Me arrumei para dormir'],
    ['Levar meu cachorro para passear agora', 'Levei meu cachorro para passear'],
    ['Arrumar para ir na academia', 'Me arrumei para ir na academia'],
    ['Almoçar', 'Almocei'],
    ['Li o capítulos 6 de Hunger Games', 'Li o capítulo 6 de Hunger Games'],
    ['Li os capítulos 6 e 7', 'Li os capítulos 6 e 7'],
    ['Almoço', 'Almoço'],
    ['Academia', 'Academia'],
    ['Celular', 'Celular'],
    ['Super Mario com o meu primo', 'Super Mario com o meu primo'],
    ['Fui jantar', 'Fui jantar'],
    ['Passar no mercado', 'Passei no mercado'],
  ])('%s → %s', (a, b) => expect(didTitle(a)).toBe(b));

  it('a mesma leitura anotada três vezes vira uma linha', () => {
    const { timed, loose } = dayRows([
      told('Li o capítulos 6 de Hunger Games', null, 0, { icon: 'book' }),
      thing('Tomar banho', '21:20', 15),
      thing('Ler o Hunger Games', '23:05', 30, { icon: 'book' }),
      told('Li o capítulo 6 de Thunder games', '23:15', 0, { icon: 'book' }),
    ]);
    expect(loose).toEqual([]);
    expect(timed.map((x) => [x.time, x.title, x.also.length])).toEqual([['21:20', 'Tomei banho', 0], ['23:05', 'Li o capítulo 6 de Hunger Games', 2]]);
  });
  it('coisas diferentes, capítulos diferentes e horas diferentes não se juntam', () => {
    const { timed } = dayRows([
      told('Li o capítulo 6 de Hunger Games', '10:00', 20, { icon: 'book' }),
      told('Li o capítulo 7 de Hunger Games', '10:10', 20, { icon: 'book' }),
      told('Programei', '12:00', 120),
      told('Programei os apps', '17:30', 90),
      thing('Tocar violão', '08:00', 30),
      told('Toquei violão', '16:00', 90),
      thing('Arrumar a mochila', '20:00', 10),
      thing('Arrumar o quarto', '20:05', 10),
    ]);
    expect(timed).toHaveLength(8);
  });
  it('voltou da festa à 0h48, antes de dormir: é a última coisa do dia, e não a primeira', () => {
    const list = [told('Voltei pra casa', '00:48', 31), thing('Tomar café da manhã', '10:11', 23), told('Festa de véspera de Natal', '19:07', 330)];
    const order = (o: Parameters<typeof dayRows>[1]) => dayRows(list, o).timed.map((x) => [x.title, !!x.next]);
    const right = [['Tomei café da manhã', false], ['Festa de véspera de Natal', false], ['Voltei pra casa', true]];
    expect(order({ wake: 601 })).toEqual(right);
    expect(order({ wake: null, bed: 144 })).toEqual(right);
    const sheet = { date: '2026-12-24', things: list, habits: [], nextBed: 144, count: 3, entry: { wake: 601, bed: 1 } } as unknown as JournalSheet;
    expect(dayThings(sheet).map((x) => x.title)).toEqual(right.map((x) => x[0]));
    expect(rowTime(dayThings(sheet)[2]!, sheet.date, (k, v) => `${k} ${v?.time} ${v?.day}`)).toBe('weeklyReport.day.after 00:48 25');
  });
  it('contado em ordem e sem hora: fica na ordem, sem repetir a mesma hora em tudo', () => {
    const { timed, loose } = dayRows([
      told('Almocei', '12:30', 0),
      told('Kumon', '13:05', 10),
      told('Joguei xadrez', null, 0),
      told('Joguei brawl stars', null, 60),
      told('Fiquei tocando violão', null, 0),
      told('Fiquei trabalhando nos vídeos do YouTube', null, 0),
      told('Jantei', null, 0),
      told('Me preparei para dormir', null, 0),
      // Marcado à tarde: entra antes do jantar.
      thing('Regar as plantas', null, 10, { stamp: 1020 }),
    ]);
    expect(loose).toEqual([]);
    expect(timed.map((x) => [x.title, x.time])).toEqual([
      ['Almocei', '12:30'],
      ['Kumon', '13:05'],
      ['Joguei xadrez', '13:15'],
      ['Joguei brawl stars', null],
      ['Fiquei tocando violão', null],
      ['Fiquei trabalhando nos vídeos do YouTube', null],
      ['Reguei as plantas', '16:50'],
      ['Jantei', null],
      ['Me preparei para dormir', null],
    ]);
  });
  it('sem hora fica separado', () => {
    const { timed, loose } = dayRows([thing('Kumon', null, 7), told('Almocei', '14:00', 30)]);
    expect([timed.length, loose.map((x) => x.title)]).toEqual([1, ['Kumon']]);
  });
  it('quem se arrumou para uma coisa se arrumou antes dela', () => {
    const { timed, loose } = dayRows([thing('Arrumar para ir na academia', null, 15, { stamp: 1300 }), told('Academia', '20:10', 60), thing('Me arrumar para dormir', null, 10), thing('Levar o cachorro para passear', null, 9, { stamp: 1100 })], { wake: 720, bed: 44 });
    expect(loose).toEqual([]);
    expect(timed.map((x) => [x.time, x.title, !!x.approx])).toEqual([['18:11', 'Levei o cachorro para passear', true], ['19:55', 'Me arrumei para ir na academia', true], ['20:10', 'Academia', false], ['00:34', 'Me arrumei para dormir', true]]);
  });
  it('contado sem hora vem depois do que foi contado antes; muitas marcadas juntas ficam sem hora', () => {
    const { timed, loose } = dayRows([told('Almocei', '14:00', 30), told('Vi um filme', null, 60), told('Fui jantar', '19:00', 30), ...['Kumon', 'Alemão', 'Chinês'].map((x) => thing(x, null, 20, { stamp: 1350 }))]);
    expect(timed.map((x) => [x.time, x.title])).toEqual([['14:00', 'Almocei'], ['14:30', 'Vi um filme'], ['19:00', 'Fui jantar']]);
    expect(loose).toHaveLength(3);
  });
});

const today = todayKey();
const past = addDays(today, -2);
const day = async () => (await loadJournalMonth(past.slice(0, 7), today)).days.find((x) => x.date === past)!;
const stop = (o: Partial<Stop>): Stop => ({ key: '', source: 'goal', refId: '', title: '', from: '', icon: 'music', minutes: 60, at: null, approx: false, done: false, short: true, ...o });

describe('ajustar qualquer linha', () => {
  beforeEach(() => setDbForTests(new RoutigDB(`t-rows-${Math.random()}`)));
  it('o que veio da rota ganha hora e nome, sem contar duas vezes, e apagar leva o que ele marcou', async () => {
    const g = await createQuick(parseQuick('tocar violão', today)!);
    await completeStop(stop({ key: `goal:${g.id}`, refId: g.id, title: 'Tocar violão' }), past);
    const before = (await day()).count;
    await fixThing(past, [...dayRows((await day()).things).timed, ...dayRows((await day()).things).loose][0]!, { text: 'Toquei violão com a banda', at: 960, minutes: 45, approx: false });
    const d = await day();
    expect(d.count).toBe(before);
    expect(d.things).toMatchObject([{ title: 'Toquei violão com a banda', time: '16:00', minutes: 45 }]);
    expect((await getDb().routeLogs.toArray()).find((l) => !l.deletedAt)?.minutes).toBe(45);
    await eraseThing(past, d.things[0]!);
    expect((await day()).things).toEqual([]);
  });
  it('salvar uma linha que juntou repetidos deixa uma só', async () => {
    const g = await createQuick(parseQuick('ler um livro de 27 capítulos', today)!);
    await completeStop(stop({ key: `goal:${g.id}`, refId: g.id, title: 'Ler o Hunger Games', icon: 'book', minutes: 30 }), past);
    await addLine(past, { id: 'a', text: 'Li o capítulo 6 de Hunger Games', icon: 'book', at: null, approx: false, minutes: 0 });
    await addLine(past, { id: 'b', text: 'Li o capítulo 6 de Thunder games', icon: 'book', at: 1395, approx: false, minutes: 0 });
    const row = dayRows((await day()).things).timed[0]!;
    expect(row.also).toHaveLength(2);
    await fixThing(past, row, { text: row.title, at: 1390, minutes: 30, approx: false });
    const d = await day();
    expect(d.things).toMatchObject([{ title: 'Li o capítulo 6 de Hunger Games', time: '23:10', minutes: 30 }]);
    await eraseThing(past, d.things[0]!);
    expect((await day()).things).toEqual([]);
  });
});
