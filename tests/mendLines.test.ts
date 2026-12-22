import { expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { addLine, loadJournalDay, mendJournal } from '@/data/journalRepo';
import { completeStop, createQuick } from '@/data/routeRepo';
import { mendLines, mendTitle } from '@/domain/mendLines';
import { parseAll } from '@/domain/dayTalk';
import { todayKey } from '@/domain/dates';
import type { JournalLine } from '@/domain/journal';

const line = (id: string, text: string, at: number | null, minutes: number, approx = true): JournalLine => ({ id, text, icon: 'code', at, minutes, approx });

it('conserta os nomes e a hora do fim, e só o que tem restos', () => {
  const day = [
    line('a', 'Programei o ROUTIG de até da tarde', 720, 120),
    line('b', 'Almoço', 840, 30, false),
    line('c', 'Toquei violão Até da tarde', 960, 330),
    line('d', 'Continuei programando', 1290, 0),
    line('e', 'Voltei da aula da tarde', 1300, 0),
  ];
  const r = mendLines(day);
  expect(r.lines.map((l) => [l.text, l.at, l.minutes])).toEqual([
    ['Programei o ROUTIG', 720, 120],
    ['Almoço', 840, 30],
    ['Toquei violão', 960, 90],
    ['Continuei programando', 1050, 0],
    ['Voltei da aula da tarde', 1300, 0],
  ]);
  expect(mendLines(r.lines).fixed).toEqual([]);
});

it('no aparelho: acerta também o tempo do objetivo, e a segunda vez não faz nada', async () => {
  setDbForTests(new RoutigDB(`t-mend-${Math.random()}`));
  // Data fixa: o conserto só olha de 20/12/2026 em diante.
  const T = todayKey() >= '2026-12-20' ? todayKey() : '2026-12-22';
  const g = await createQuick(parseAll('tocar violão 4 vezes por semana', todayKey()).plans[0]!);
  await completeStop({ key: '', source: 'goal', refId: g.id, title: 'Tocar violão', from: '', icon: 'music', minutes: 330, at: null, approx: false, done: false, short: true }, T);
  await addLine(T, { ...line('c', 'Toquei violão Até da tarde', 960, 330), ref: `goal:${g.id}` });
  expect(await mendJournal()).toBe(1);
  expect((await loadJournalDay(T))!.lines!.map((l) => [l.text, l.minutes])).toEqual([['Toquei violão', 90]]);
  expect((await getDb().routeLogs.toArray()).find((l) => l.refId === g.id)!.minutes).toBe(90);
  expect(await mendJournal()).toBe(0);
});

it('os nomes do segundo print e o violão que passava por cima do seguinte', () => {
  expect(['Arrumar para ir na academia Sete', 'Quando voltar da academia irei tomar banho,Das nove', 'Me arrumarei para dormir', 'Ler o livro Hunger games', 'Academia', 'Ler capítulo sete'].map(mendTitle)).toEqual(['Arrumar para ir na academia', 'Tomar banho', 'Me arrumar para dormir', 'Ler o livro Hunger games', 'Academia', 'Ler capítulo sete']);
  const day = [line('v', 'Toquei violão', 960, 330), line('p', 'Programei os apps', 1050, 90), line('j', 'Fui jantar', 1140, 30, false)];
  expect(mendLines(day).fixed).toEqual([]);
  const r = mendLines(day, true);
  expect(r.lines.map((l) => l.minutes)).toEqual([90, 90, 30]);
  expect(mendLines(r.lines, true).fixed).toEqual([]);
});
