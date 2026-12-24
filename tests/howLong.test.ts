import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { savePlan } from '@/data/dayTalkRepo';
import { createGoal } from '@/data/goalsRepo';
import { emptyGoalInput } from '@/domain/goals';
import { loadPace } from '@/data/paceRepo';
import { completeStop, createQuick, loadRouteDay, setDayMode, setExtraStop, setGoalRoute } from '@/data/routeRepo';
import { addDays, todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { noPace, paceFrom, type Pace } from '@/domain/pace';
import { spokenFix } from '@/domain/quickTitle';
import type { Stop } from '@/domain/route';

const D = '2026-12-23';
const plans = (s: string, pace: Pace = noPace) => parseAll(spokenFix(s).text, D, D, 21 * 60 + 28, [], pace).plans.map((q) => [q.title, q.time, q.durationMin, ...(q.inside ? [q.inside] : [])]);
const REAL = 'Vou jantar 9h30 da noite Até por volta de 10h00 da noite depois vou tomar banho escovar dente preparar pra dormir tudo De 10h00 da noite até 10h30 e depois vou ler Hunger games';

describe('"tudo das X às Y"', () => {
  it('a frase real: banho e dente ficam dentro de preparar pra dormir', () => {
    expect(plans(REAL)).toEqual([
      ['Jantar', '21:30', 30],
      ['Preparar pra dormir', '22:00', 30, ['Tomar banho', 'Escovar dente']],
      ['Ler Hunger games', '22:30', 60],
    ]);
  });
  it('sem um nome que junte, o tempo se divide sem uma pisar na outra', () => {
    const p = plans('tomar banho, escovar o dente e arrumar a mochila tudo das 21h30 às 22h');
    expect(p.map((x) => x[0])).toEqual(['Tomar banho', 'Escovar o dente', 'Arrumar a mochila']);
    const at = p.map((x) => Number(String(x[1]).slice(0, 2)) * 60 + Number(String(x[1]).slice(3)));
    expect(at[0]).toBe(1290);
    p.forEach((x, i) => expect(at[i]! + Number(x[2])).toBe(i < 2 ? at[i + 1] : 1320));
  });
  it('sem "tudo", só entram as coisas da noite; o resto fica à parte', () => {
    expect(plans('estudar alemão, escovar o dente e preparar pra dormir das 22h às 22h30').map((x) => x[0])).toEqual(['Estudar alemão', 'Preparar pra dormir']);
    expect(plans('comprar pão e estudar das 22h às 23h').map((x) => x[0])).toEqual(['Comprar pão', 'Estudar']);
  });
});

describe('quanto tempo leva', () => {
  it('jantar em casa é meia hora, e o que vem depois começa ali; almoço de Natal é longo', () => {
    expect(plans('vou jantar às 9h30 da noite e depois ler Hunger games')).toMatchObject([['Jantar', '21:30', 30], ['Ler Hunger games', '22:00', 60]]);
    expect(plans('almoço de natal dia 25 meio-dia')[0]![2]).toBe(120);
  });
  it('vale o costume: o meio das últimas vezes, e uma vez só não conta', () => {
    const pace = paceFrom([20, 25, 180, 22].map((minutes) => ({ title: 'Hunger Games', minutes })));
    expect(plans(REAL, pace)[2]).toEqual(['Ler Hunger games', '22:30', 25]);
    expect(paceFrom([{ title: 'Jantar', minutes: 45 }])('Jantar')).toBeNull();
  });
  it('dito na hora vale mais do que o costume', () => {
    const pace = paceFrom([{ title: 'Jantar', minutes: 50 }, { title: 'Jantar', minutes: 50 }]);
    expect(plans('jantar das 21h30 às 22h', pace)[0]).toEqual(['Jantar', '21:30', 30]);
  });
});

describe('no aparelho', () => {
  const T = todayKey();
  beforeEach(async () => {
    setDbForTests(new RoutigDB(`test-pace-${Math.random().toString(36).slice(2)}`));
    await setDayMode(T, 'free');
  });
  it('a parada leva a lista dentro e o tempo certo', async () => {
    const q = parseAll(spokenFix(REAL).text, T, T, 21 * 60 + 28).plans.find((x) => x.inside)!;
    const { id } = await createQuick(q);
    expect((await getDb().tasks.get(id))!.checklist.map((c) => c.text)).toEqual(['Tomar banho', 'Escovar dente']);
    expect((await loadRouteDay(T, T, 1)).stops.find((s) => s.refId === id)).toMatchObject({ title: 'Preparar pra dormir', minutes: 30, at: 1320 });
  });
  it('"depois vou ler" o livro do objetivo fica depois, na hora mostrada, e não no começo do dia', async () => {
    const g = await createGoal(emptyGoalInput({ name: 'Ler Hunger Games', status: 'active' }));
    await setGoalRoute(g.id, { icon: 'book', kind: 'rhythm', minutes: 20, perWeek: 7, books: [] });
    for (const q of parseAll(spokenFix(REAL).text, T, T, 21 * 60 + 28).plans) await savePlan(q, T);
    const stops = (await loadRouteDay(T, T, 1)).stops;
    expect(stops.map((s) => [s.title, s.at])).toEqual([['Jantar', 1290], ['Preparar pra dormir', 1320], ['Ler Hunger Games', 1350]]);
    await setExtraStop(g.id, T, true);
    expect((await loadRouteDay(T, T, 1)).stops.find((s) => s.refId === g.id)!.at).toBeNull();
  });
  it('aprende com a rota e com o caderno, e ignora o que o app chutou', async () => {
    const stop = (minutes: number): Stop => ({ key: 'x', source: 'event', refId: `e${minutes}:${T}`, title: 'Jantar', from: '', icon: 'food', minutes, at: 1290, approx: false, done: false, short: false });
    for (const [i, m] of [120, 60, 45, 40].entries()) await completeStop(stop(m), addDays(T, -i), m);
    expect((await loadPace(T))('Jantar')).toBe(45);
  });
});
