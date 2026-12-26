import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { RoutigDB, setDbForTests, getDb } from '@/data/db';
import { applyPlan, loadPlanInput, undoPlan, weekFacts } from '@/data/planRepo';
import { loadPlan, putPlan } from '@/data/planStore';
import { createQuick, loadRouteDay } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { updateTask } from '@/data/tasksRepo';
import { addDays, todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { fromMinutes } from '@/domain/events';
import { halfDone, isGuitar, partAt, songNamed, songToday } from '@/domain/guitarPath';
import { freeTime, roughDates } from '@/domain/looseTalk';
import { behind, fitsNow, planDay, spreadWeek, type PlanThing } from '@/domain/planDay';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';
import { chooseTry } from '@/domain/weekTry';

const T = () => todayKey();
const thing = (key: string, minutes: number, weight: number, more: Partial<PlanThing> = {}): PlanThing => ({ key, source: 'task', title: key, minutes, weight, at: null, ...more });
const clean = (b: Array<{ key: string; at: number; minutes: number }>) => b.every((x, i) => !i || x.at >= b[i - 1]!.at + b[i - 1]!.minutes);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 14, 13, 0) });
  setDbForTests(new RoutigDB(`test-plan-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  window.location.hash = '#/';
  const set = defaultSettings();
  set.onboarding.completed = true;
  await saveSettings(set);
});
afterEach(() => vi.useRealTimers());

it('monta o dia: nada se sobrepõe, o mais importante escolhe primeiro, e sobra folga', () => {
  const p = planDay([thing('a', 60, 3), thing('b', 90, 9), thing('dentista', 60, 3, { at: 15 * 60 }), thing('c', 30, 5)], { from: 13 * 60, until: 22 * 60 });
  expect(p.blocks[0]!.key).toBe('b');
  expect(p.left).toEqual([]);
  expect(clean([...p.blocks, { key: 'd', at: 900, minutes: 60 }].sort((x, y) => x.at - y.at))).toBe(true);
  expect(p.slack).toBeGreaterThan(60);
});
it('não cabe tudo: o que pesa menos fica de fora, e nunca enche o dia inteiro', () => {
  const p = planDay([thing('a', 90, 9), thing('b', 60, 5), thing('c', 60, 1)], { from: 14 * 60, until: 18 * 60 });
  expect(p.left).toEqual(['c']);
});
it('dormir fecha o dia, o jantar fica na hora do jantar e a tela só vem depois do importante', () => {
  const p = planDay([thing('a', 60, 9), thing('b', 30, 8), thing('jantar', 40, 3, { within: [18 * 60 + 45, 21 * 60] }), thing('dormir', 0, 3, { at: 22 * 60, sleep: true })], { from: 14 * 60, until: 23 * 60 + 30, treat: 30 });
  expect(p.blocks.find((x) => x.key === 'jantar')!.at).toBeGreaterThanOrEqual(18 * 60 + 45);
  expect(p.blocks.every((x) => x.at + x.minutes <= 22 * 60)).toBe(true);
  expect(p.treat!.at).toBeGreaterThanOrEqual(p.blocks.find((x) => x.key === 'b')!.at + 30);
  expect(planDay([thing('a', 60, 9)], { from: 23 * 60, until: 22 * 60 }).left).toEqual(['a']);
});
it('tempo livre: o que cabe inteiro ganha, e só objetivo se divide', () => {
  expect(fitsNow(40, [{ id: 'x', minutes: 60, weight: 9 }, { id: 'y', minutes: 30, weight: 2 }])).toMatchObject({ id: 'y' });
  expect(fitsNow(40, [{ id: 'x', minutes: 60, weight: 9, split: true }])).toMatchObject({ id: 'x', minutes: 35 });
  expect(fitsNow(40, [{ id: 'x', minutes: 60, weight: 9 }])).toBeNull();
  expect(behind([{ at: 780, minutes: 30, done: false, planned: true }], 800)).toBe(true);
  expect(behind([{ at: 780, minutes: 30, done: false }], 900)).toBe(false);
});
it('a semana espalha as escolhas e pula dia sem tempo', () => {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: `2026-10-${19 + i}`, free: i === 1 ? 0 : 120 }));
  const s = spreadWeek([{ id: 'v', perWeek: 3, minutes: 60 }, { id: 'l', perWeek: 2, minutes: 90 }], days);
  expect(s.v).toHaveLength(3);
  expect([...s.v!, ...s.l!]).not.toContain('2026-10-20');
});
it('guarda o plano, tira o que não coube e desfaz tudo', async () => {
  for (const s of ['arrumar o quarto', 'lavar o carro', 'dentista hoje às 16h']) await createQuick(parseQuick(s, T())!);
  const input = await loadPlanInput(T(), 1);
  const [a, b] = input.things.filter((x) => x.at === null);
  const undo = await applyPlan(T(), { at: { [a!.key]: 14 * 60 }, treat: null }, [b!.stop]);
  const day = await loadRouteDay(T(), T(), 1);
  expect(day.stops.find((s) => s.key === a!.key)).toMatchObject({ at: 840, planned: true });
  expect(day.stops.some((s) => s.key === b!.key)).toBe(false);
  expect((await getDb().tasks.get(b!.stop.refId))!.dueDate).toBe(addDays(T(), 1));
  await undo();
  expect((await loadRouteDay(T(), T(), 1)).stops.filter((s) => s.planned)).toEqual([]);
  expect(await getDb().tasks.get(b!.stop.refId)).toMatchObject({ dueDate: T(), moved: 0 });
  expect(await loadPlan(T())).toBeNull();
});
// "Eu montei o dia sem querer, só que eu não consigo voltar."
it('desfaz o plano depois, mesmo montado duas vezes ou antes de o app anotar o que saiu', async () => {
  await createQuick({ ...parseQuick('tocar violão', T())!, kind: 'goal' });
  for (const s of ['arrumar o quarto', 'lavar o carro']) await createQuick(parseQuick(s, T())!);
  const day = async () => (await loadRouteDay(T(), T(), 1)).stops.map((s) => [s.title, s.at]).sort();
  const was = await day();
  const open = async (name: RegExp) => (await loadPlanInput(T(), 1)).things.find((x) => name.test(x.title))!;
  const [car, guitar, room] = [await open(/carro/), await open(/viol/i), await open(/quarto/)];
  const twice = async () => {
    await applyPlan(T(), { at: { [room.key]: 840, [guitar.key]: 900 }, treat: null }, [car.stop]);
    await applyPlan(T(), { at: { [room.key]: 840 }, treat: null }, [guitar.stop]);
  };
  await twice();
  expect(await day()).toHaveLength(1);
  const redo = await undoPlan(T());
  expect(await day()).toEqual(was);
  expect(await loadPlan(T())).toBeNull();
  await redo();
  expect(await day()).toHaveLength(1);
  await undoPlan(T());
  // Plano guardado pela versão antiga: sem a lista do que saiu.
  await applyPlan(T(), { at: { [room.key]: 840 }, treat: null }, [car.stop, guitar.stop]);
  const { out: _, ...old } = (await loadPlan(T()))!;
  await putPlan(T(), old);
  await undoPlan(T());
  expect(await day()).toEqual(was);
});
it('na tela: monta, confirma e as horas aparecem na rota', async () => {
  for (const s of ['arrumar o quarto', 'lavar o carro']) await createQuick(parseQuick(s, T())!);
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /Montar meu dia/ }, { timeout: 5000 }));
  // Antes de montar, pergunta os compromissos. O que ficou escrito também entra.
  const ask = await screen.findByRole('dialog', { name: /O que você já sabe/ });
  fireEvent.change(await within(ask).findByRole('textbox'), { target: { value: 'cinema com meu pai às 19h' } });
  fireEvent.click(within(ask).getByRole('button', { name: 'Montar o dia' }));
  const box = await screen.findByRole('dialog', { name: /Seu dia montado/ });
  expect(await within(box).findByText('Cinema com meu pai')).toBeInTheDocument();
  expect(within(box).getByLabelText(/Hora de Arrumar o quarto/)).toBeInTheDocument();
  fireEvent.click(within(box).getByRole('button', { name: 'Fechar meu dia' }));
  await waitFor(async () => expect((await loadRouteDay(T(), T(), 1)).stops.filter((s) => s.planned)).toHaveLength(2));
  const made = await screen.findByRole('region', { name: 'Seu dia está montado' });
  fireEvent.click(within(made).getByRole('button', { name: 'Desfazer' }));
  await waitFor(async () => expect((await loadRouteDay(T(), T(), 1)).stops.filter((s) => s.planned)).toHaveLength(0));
  expect(await screen.findByRole('button', { name: /Montar meu dia/ })).toBeInTheDocument();
}, 15000);
it('adiada três vezes: o app pergunta o que fazer', async () => {
  await createQuick(parseQuick('arrumar o armário', T())!);
  const t = (await getDb().tasks.toArray())[0]!;
  for (let i = 1; i <= 3; i++) {
    await updateTask(t.id, { dueDate: addDays(T(), 1) });
    vi.setSystemTime(new Date(2026, 9, 14 + i, 13, 0));
  }
  expect((await getDb().tasks.get(t.id))!.moved).toBe(3);
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Desistir dela' }, { timeout: 5000 }));
  await waitFor(async () => expect((await getDb().tasks.get(t.id))!).toMatchObject({ dueDate: null, moved: 0 }));
}, 15000);

const plans = (s: string) => parseAll(s, '2026-10-14').plans.map((p) => [p.title, p.time && `${p.time}-${fromMinutes(parseInt(p.time) * 60 + Number(p.time.slice(3)) + p.durationMin)}`, p.repeat.join('')]);
it('"+": horário da escola e hora de acordar ditos de uma vez', () => {
  expect(plans('segunda e terça fico na escola até 5h10, quarta até 2h20, quinta e sexta saio meio-dia e 10')).toEqual([['Escola', '07:00-17:10', '12'], ['Escola', '07:00-14:20', '3'], ['Escola', '07:00-12:10', '45']]);
  expect(parseAll('eu acordo 7 da manhã e durmo às 11', '2026-10-14').plans.map((p) => [p.title, p.time, p.repeat.join('')])).toEqual([['Acordar', '07:00', '12345'], ['Dormir', '23:00', '01234']]);
  expect(plans('aula de violão toda quarta às 5 até as 6')[0]![0]).toBe('Aula de violão');
});
it('"+": duas datas, meses por alto e tempo livre', () => {
  expect(parseAll('essa semana tenho prova de matemática quarta e dentista quinta às 3', '2026-10-12').plans.map((p) => [p.title, p.date, p.time])).toEqual([['Prova de matemática', '2026-10-14', null], ['Dentista', '2026-10-15', '15:00']]);
  expect(roughDates('no começo de maio vou viajar até metade de maio')).toBe('vou viajar de 1 a 15 de maio');
  expect([freeTime('tenho 40 minutos livres'), freeTime('Tenho uma hora e meia livre'), freeTime('meia hora sobrando'), freeTime('tenho 40 minutos de reunião')]).toEqual([40, 90, 30, null]);
  expect(parseAll('quero assistir youtube 30 minutos depois do violão', '2026-10-14').plans[0]).toMatchObject({ title: 'Assistir youtube', durationMin: 30 });
});
it('violão: a música da aula vem primeiro, o treino começa onde travou, e as outras ficam na lista', () => {
  const song = (o: object) => ({ id: 'a', name: 'A', status: 'learning' as const, updatedAt: '2026-10-01T10:00:00Z', progress: null, ...o });
  const list = [song({}), song({ id: 'b', name: 'Asa Branca', askedOn: '2026-10-13' }), song({ id: 'c', status: 'mastered' }), song({ id: 'd', stuck: { part: 'Refrão', date: '2026-10-12' } })];
  expect(songToday(list)?.id).toBe('b');
  expect(songToday([...list, song({ id: 'e', pickedOn: '2026-10-14' })])?.id).toBe('e');
  expect(halfDone(list, 'b').map((s) => s.id)).toEqual(['a', 'd']);
  expect(songNamed(list, 'asa branca')?.id).toBe('b');
  expect([partAt(0, 30), partAt(6, 30), partAt(25, 30)]).toEqual(['warm', 'spot', 'song']);
  expect([isGuitar('Tocar violão'), isGuitar('Ler')]).toEqual([true, false]);
});
it('uma mudança por semana, e não a mesma duas vezes seguidas', async () => {
  const f = { goals: [{ id: 'v', name: 'Violão', perWeek: 4, days: 1 }], early: 1, planned: 0, active: 5 };
  expect(chooseTry(f, '2026-10-19', [], null)).toMatchObject({ kind: 'small', was: 1, aim: 3 });
  expect(chooseTry(f, '2026-10-19', [], 'small')).toMatchObject({ kind: 'early' });
  expect(chooseTry({ ...f, active: 0 }, '2026-10-19', [], null)).toBeNull();
  expect((await weekFacts('2026-10-12')).active).toBe(0);
});
