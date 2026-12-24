import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { inRoute, loadKnown, saveFact, savePlan } from '@/data/dayTalkRepo';
import { addLine, loadJournalDay } from '@/data/journalRepo';
import { createQuick, loadRouteDay } from '@/data/routeRepo';
import { createGoal } from '@/data/goalsRepo';
import { createHabit, setHabitLog } from '@/data/habitsRepo';
import { emptyHabitInput } from '@/domain/habits';
import { todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { emptyGoalInput } from '@/domain/goals';
import { sameSubject, type Known } from '@/domain/known';
import { parseQuick } from '@/domain/quickParse';

const T = '2026-12-23';
const k = (title: string, at: number | null, minutes = 0, place: Known['place'] = 'journal'): Known => ({ key: title, date: T, title, at, minutes, place });
const read = (s: string, known: Known[] = [], now = 615) => parseAll(s, T, T, now, known);
const did = (s: string, known: Known[] = [], now = 615) => read(s, known, now).facts.flatMap((f) => (f.type === 'did' ? [[f.title, f.at, f.minutes, !!f.known]] : []));

describe('"depois de…" se apoia no que já está no dia', () => {
  const PHRASE = 'Depois de ficar com meu pai Eu tomei café com ele aí eu acho que Fiquei na TV até umas 9h10 da manhã Aí das 9h10 até 10h10 eu fiquei programado aí agora eu quero fazer kumon Sete minutos Eu vou Me trocar Aí eu vou tocar Violao E vou ver o que faço depois';

  it('a frase do print, com o pai já no caderno', () => {
    const r = read(PHRASE, [k('Fiquei com meu pai', 480, 30)]);
    expect(did(PHRASE, [k('Fiquei com meu pai', 480, 30)])).toEqual([
      ['Tomei café com meu pai', 510, 0, false],
      ['Fiquei na TV', 540, 10, false],
      ['Fiquei programando', 550, 60, false],
    ]);
    expect(r.plans.map((p) => p.title)).toEqual(['Fazer kumon', 'Me trocar', 'Tocar Violão']);
    expect(r.plans[0]).toMatchObject({ durationMin: 7, ends: true });
  });
  it('sem nada no caderno, a primeira coisa entra', () => {
    expect(did(PHRASE)[0]).toEqual(['Fiquei com meu pai', null, 0, false]);
  });
  it('o almoço diz quando foi, e não entra de novo', () => {
    expect(did('depois do almoço eu joguei videogame por 1 hora', [k('Almocei', 720, 40)], 900)).toEqual([['Joguei videogame', 760, 60, false]]);
    expect(did('depois do almoço, joguei bola')).toEqual([['Joguei bola', null, 0, false]]);
  });
  it('o plano vem depois do que está na rota', () => {
    const r = read('depois do kumon eu quero ler', [k('Kumon', 900, 30, 'route')]);
    expect(r.plans).toMatchObject([{ title: 'Ler', time: '15:30', approx: true, after: { title: 'Kumon' } }]);
    expect(read('quero ler depois do kumon', [k('Kumon', null, 0, 'route')]).plans).toMatchObject([{ title: 'Ler', after: { title: 'Kumon' } }]);
    expect(read('depois do kumon eu quero ler').plans).toMatchObject([{ title: 'Ler depois do kumon' }]);
  });
  it('com hora bem diferente, é outra vez', () => {
    expect(did('toquei violão às 20h', [k('Toquei violão', 540, 25)], 1260)).toEqual([['Toquei violão', 1200, 0, false]]);
    expect(did('toquei violão', [k('Toquei violão', 540, 25)])[0]![3]).toBe(true);
  });
  it('compara assuntos sem confundir', () => {
    expect(sameSubject('Toquei violão', 'Tocar violão')).toBe(true);
    expect(sameSubject('Almoço', 'Almocei com minha mãe')).toBe(true);
    expect(sameSubject('Li o capítulo 5', 'Li o capítulo 6')).toBe(false);
    expect(sameSubject('Tomei café com meu pai', 'Fiquei com meu pai')).toBe(false);
  });
});

describe('caderno em primeira pessoa', () => {
  it.each([
    ['almocei com minha mãe', 'Almocei com minha mãe'],
    ['tomei café', 'Tomei café'],
    ['eu acho que fiquei na TV', 'Fiquei na TV'],
    ['fiquei estudado alemao', 'Fiquei estudando alemão'],
  ])('%s', (s, title) => expect(did(s)[0]![0]).toBe(title));
  it('o ditado de quem está contando a manhã', () => {
    const r = read('bom dia então ontem eu fui dormir umas onze e meia e acordei sete da manhã aí tomei café e depois fiquei mexido no celular até umas nove');
    expect(r.plans).toEqual([]);
    expect(r.facts).toMatchObject([{ type: 'sleep', date: T, bed: 1410, wake: 420 }, { title: 'Tomei café', date: T, at: 420 }, { title: 'Fiquei mexendo no celular', at: 450, minutes: 90 }]);
    expect(did('acabei de almoçar agora vou estudar alemão 30 minutos')).toEqual([['Almocei', 585, 30, false]]);
    expect(did('eu tava programado o jogo até agora')).toEqual([['Fiquei programando o jogo', null, 0, false]]);
    expect(read('antes do almoço quero ler 2 capítulos').plans).toMatchObject([{ title: 'Ler antes do almoço', chapters: 2 }]);
    expect(read('depois quero lavar o carro').plans[0]!.title).toBe('Lavar o carro');
    expect(read('depois do jantar eu vou ver o que eu vou fazer')).toEqual({ facts: [], plans: [] });
  });
  it('"depois vejo o que eu faço" não vira tarefa', () => {
    expect(read('depois vejo o que eu faço')).toEqual({ facts: [], plans: [] });
    expect(read('vou ver o que tem no cinema').plans).toHaveLength(1);
  });
});

describe('"depois de tomar café" só diz quando foi', () => {
  const F = 'Depois de tomar café da manhã eu arrumei os papéis antigos das 10:35 até 11:17';
  const titles = (s: string, known: Known[] = []) => read(s, known, 677).facts.map((f) => (f.type === 'did' ? f.title : f.type));
  const cafe = (title: string, o: Partial<Known>): Known => ({ key: 'c', date: T, title, at: null, minutes: 0, place: 'journal', ...o });
  it('o café já contado ou já marcado não entra de novo', () => {
    for (const k of [cafe('Tomei café', {}), cafe('Tomei café da manhã com meu pai', { at: 600 }), cafe('Café da manhã', { place: 'route', done: true }), cafe('Tomar café', { place: 'route', done: true, at: 540 })])
      expect(titles(F, [k])).toEqual(['Arrumei os papéis antigos']);
    expect(read(F, [cafe('Tomei café', {})], 677).facts[0]).toMatchObject({ at: 635, minutes: 42 });
  });
  it('a hora que faltava ainda entra', () => {
    expect(read('depois de tomar café às 10h eu arrumei os papéis das 10:35 até 11:17', [cafe('Tomei café', {})], 677).facts[0]).toMatchObject({ title: 'Tomei café', at: 600, known: { key: 'c' } });
  });
  it('sem ter contado antes, o café entra', () => {
    expect(titles(F)).toEqual(['Tomei café da manhã', 'Arrumei os papéis antigos']);
    expect(titles(F, [cafe('Tomar café', { place: 'route', done: false })])).toHaveLength(2);
    expect(titles(F, [cafe('Almocei', {})])).toHaveLength(2);
  });
  it('vale para outras coisas e para o que ainda vai fazer', () => {
    expect(titles('depois de tomar banho eu li 20 minutos', [cafe('Tomei banho', {})])).toEqual(['Li']);
    expect(read('depois de tomar café vou tocar violão', [cafe('Tomei café', {})], 677).plans.map((p) => p.title)).toEqual(['Tocar violão']);
  });
});

describe('guardar', () => {
  const D = todayKey();
  beforeEach(() => setDbForTests(new RoutigDB(`known-${Math.random()}`)));

  it('não repete a linha, só completa a hora que faltava', async () => {
    await addLine(D, { id: 'a', text: 'Almocei', icon: 'food', at: null, approx: false, minutes: 0 });
    const f = parseAll('almocei 12h30', D, D, 900, await loadKnown([D], D)).facts[0]!;
    const undo = await saveFact(f, { sleep: [0, 0], category: '', today: D });
    expect((await loadJournalDay(D))!.lines).toMatchObject([{ id: 'a', at: 750 }]);
    await undo();
    expect((await loadJournalDay(D))!.lines).toMatchObject([{ id: 'a', at: null }]);
  });
  it('a tarefa que já está na rota é reconhecida', async () => {
    await createQuick({ ...parseQuick('lavar o carro hoje', D)!, kind: 'task' });
    const known = await loadKnown([D], D);
    const [plan] = parseAll('depois quero lavar o carro', D, D, 600, known).plans;
    expect(inRoute({ ...plan!, kind: 'task' }, known, D)?.title).toBe('Lavar o carro');
    expect(await getDb().tasks.count()).toBe(1);
  });
  it('hábito e etapa marcados contam como já feitos', async () => {
    const h = await createHabit({ ...emptyHabitInput(D), name: 'Tomar café da manhã' });
    await setHabitLog(h.id, D, 1, '');
    expect(parseAll('depois de tomar café da manhã eu arrumei o quarto', D, D, 677, await loadKnown([D], D)).facts).toMatchObject([{ title: 'Arrumei o quarto' }]);
  });
  it('os minutos ditos valem para o objetivo de hoje', async () => {
    const g = await createGoal({ ...emptyGoalInput(), name: 'Kumon' });
    const [p] = parseAll('agora quero fazer kumon sete minutos', D, D, 600).plans;
    await savePlan(p!, D);
    expect((await loadRouteDay(D, D, 0)).stops.find((s) => s.refId === g.id)?.minutes).toBe(7);
  });
});
