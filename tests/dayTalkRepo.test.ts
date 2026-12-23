import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { openGoals, saveFact, saveOrder, savePlan } from '@/data/dayTalkRepo';
import { loadJournalDay, loadJournalMonth } from '@/data/journalRepo';
import { bookTitleOf } from '@/data/libraryRepo';
import { createQuick, loadRouteDay } from '@/data/routeRepo';
import { parseAll } from '@/domain/dayTalk';
import { todayKey } from '@/domain/dates';
import { routeOf } from '@/domain/route';

const T = todayKey();
const o = { sleep: [180, 660] as [number, number], category: 'Comida', today: T };
const goal = async (s: string) => createQuick(parseAll(s, T).plans[0]!);
beforeEach(() => setDbForTests(new RoutigDB(`t-talk-${Math.random()}`)));

describe('o "+" liga tudo', () => {
  it('objetivo de leitura cria o livro na Library, ligado; desfazer tira os dois', async () => {
    const r = await goal('ler Hunger Games, 27 capítulos');
    const [b] = await getDb().libraryItems.toArray();
    expect(b).toMatchObject({ kind: 'book', title: 'Hunger Games', readStatus: 'reading', refs: [{ type: 'goal', id: r.id }] });
    await r.undo();
    expect((await getDb().libraryItems.toArray())[0]!.deletedAt).not.toBeNull();
    expect((await openGoals()).length).toBe(0);
  });
  it('título do livro', () => {
    expect(bookTitleOf('Ler Hunger Games até o final das férias')).toBe('Hunger Games');
    expect(bookTitleOf('Terminar de ler O Hobbit')).toBe('O Hobbit');
    expect(bookTitleOf('Ler um livro')).toBe('');
    expect(bookTitleOf('Tocar violão')).toBe('');
  });
  it('o que passou vai para o caderno na ordem da hora, marca o objetivo uma vez e desfaz tudo', async () => {
    await goal('ler Hunger Games, 27 capítulos');
    const { facts } = parseAll('acordei 11h, li 3 capítulos de Hunger Games às 16h, almocei às 14h, gastei 25 no lanche', T);
    const undo = [];
    for (const f of facts) undo.push(await saveFact(f, o));
    const d = (await loadJournalDay(T))!;
    expect([d.bed, d.wake]).toEqual([180, 660]);
    expect(d.lines!.map((l) => l.text)).toEqual(['Almocei', 'Li 3 capítulos de Hunger Games']);
    expect(routeOf((await openGoals())[0]!).books[0]!.read).toBe(3);
    expect(await getDb().budgetEntries.count()).toBe(1);
    const sheet = (await loadJournalMonth(T.slice(0, 7), T)).days.find((s) => s.date === T)!;
    expect(sheet.things.filter((x) => x.done).map((x) => [x.time, x.title])).toEqual([['14:00', 'Almocei'], ['16:00', 'Li 3 capítulos de Hunger Games']]);
    for (const u of undo.reverse()) await u();
    expect((await loadJournalDay(T))!.lines).toEqual([]);
    expect((await loadJournalDay(T))!.wake).toBeNull();
    expect(routeOf((await openGoals())[0]!).books[0]!.read).toBe(0);
  });
  it('o que falta usa o objetivo que já existe e fica na ordem dita', async () => {
    await goal('tocar violão 4 vezes por semana');
    await goal('ler Hunger Games, 27 capítulos');
    const { plans } = parseAll('agora quero ler o livro, depois arrumar o quarto, depois tocar violão', T);
    const keys: string[] = [];
    for (const i of plans) keys.push((await savePlan(i, T)).key!);
    await saveOrder(T, keys);
    expect(await getDb().tasks.count()).toBe(1);
    const day = await loadRouteDay(T, T, 0, 'free', 15);
    expect(day.stops.map((s) => s.source)).toEqual(['goal', 'task', 'goal']);
    expect(day.stops[2]!.title).toContain('violão');
  });
});
