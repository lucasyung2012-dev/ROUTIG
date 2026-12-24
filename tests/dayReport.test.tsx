import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '@/App';
import { RoutigDB, getDb, setDbForTests } from '@/data/db';
import { saveSettings } from '@/data/settingsRepo';
import { lastClosedDay } from '@/data/dayReportSeen';
import { addLine, saveJournalDay } from '@/data/journalRepo';
import { loadDayGoals } from '@/data/dayGoalsRepo';
import { createGoal } from '@/data/goalsRepo';
import { emptyGoalInput } from '@/domain/goals';
import { completeStop, createQuick, loadRouteDay, setExtraStop, setGoalRoute } from '@/data/routeRepo';
import { aboutTime } from '@/domain/aboutTime';
import { addDays, todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';
import { canGoNext, reportRange } from '@/domain/weeklyReport';

const T = todayKey();
beforeEach(async () => {
  setDbForTests(new RoutigDB(`dr-${Math.random()}`));
  const s = defaultSettings();
  s.onboarding.completed = true;
  await saveSettings(s);
});

describe('hora em dúvida no "+"', () => {
  const say = (x: string) => parseAll(x, '2026-12-23', '2026-12-23', 20 * 60 + 43);
  it.each([
    'por volta das 3h30, volta das 3h30, 4 horas, eu tomei o açaí que estava na geladeira',
    'umas 3h30, 4h00 eu tomei o açaí que estava na geladeira',
    'umas 3h30 ou 4h00 eu tomei o açaí que estava na geladeira',
    'eu tomei o açaí que estava na geladeira por volta das 3h30, 4 horas',
  ])('%s', (x) => {
    const r = say(x);
    expect(r.plans).toEqual([]);
    expect(r.facts).toMatchObject([{ type: 'did', title: 'Tomei o açaí que estava na geladeira', at: 930, approx: true }]);
  });
  it('"por volta das 4" é hora, e "às 4h00" não é dinheiro', () => {
    expect(say('por volta das 4 eu tomei açaí').facts).toMatchObject([{ title: 'Tomei açaí', at: 960, approx: true }]);
    expect(say('eu tomei açaí às 4h00').facts).toMatchObject([{ type: 'did', title: 'Tomei açaí', at: 960 }]);
  });
  it('duas coisas com hora continuam duas, e duração continua duração', () => {
    for (const x of ['3h30 dentista, 4h30 kumon', 'toquei violão às 3h30, 4h00 tomei açaí']) expect(aboutTime(x)).toBe(x);
    expect(say('estudei umas 3, 4 horas').facts).toMatchObject([{ title: 'Estudei', minutes: 180 }]);
  });
});

it('marcado bem depois da hora, volta para o lugar dele no dia', async () => {
  const at = (h: number, m = 0) => new Date(`${T}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).toISOString();
  const quick = async (title: string, time: string, durationMin: number) => createQuick({ ...parseQuick('dentista 10h', T)!, title, date: T, endDate: T, time, durationMin });
  await quick('Kumon', '14:00', 60);
  await quick('Tomar açaí', '15:30', 20);
  await quick('Tocar violão', '16:00', 90);
  const mark = async (title: string, iso: string) => {
    await completeStop((await loadRouteDay(T, T, 1)).stops.find((s) => s.title === title && !s.done)!, T);
    const row = (await getDb().routeLogs.toArray()).find((l) => l.title === title)!;
    await getDb().routeLogs.put({ ...row, createdAt: iso });
  };
  await mark('Kumon', at(15, 10));
  await mark('Tocar violão', at(17, 30));
  await mark('Tomar açaí', at(20, 45));
  expect((await loadRouteDay(T, T, 1)).stops.filter((s) => s.done).map((s) => s.title)).toEqual(['Kumon', 'Tomar açaí', 'Tocar violão']);
});

describe('relatório do dia', () => {
  it('um dia por vez, sem passar de hoje', () => {
    expect(reportRange('day', '2026-12-23')).toEqual({ from: '2026-12-23', to: '2026-12-23' });
    expect(reportRange('day', '2026-12-23', -1)).toEqual({ from: '2026-12-22', to: '2026-12-22' });
    expect(canGoNext('day', '2026-12-23', 0)).toBe(false);
  });

  it('fecha quando a pessoa vai dormir, e não antes', async () => {
    const at = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, '0')}:30:00`);
    const [sun, mon] = ['2026-11-15', '2026-11-16'];
    expect(await lastClosedDay(sun, at(sun, 15))).toBe('2026-11-14');
    expect(await lastClosedDay(sun, at(sun, 22))).toBe('2026-11-14');
    // Passou da meia-noite acordado: domingo continua aberto.
    expect(await lastClosedDay(mon, at(mon, 1))).toBe('2026-11-14');
    await saveJournalDay(mon, { bed: 23 * 60 });
    expect(await lastClosedDay(sun, at(sun, 23))).toBe(sun);
    expect(await lastClosedDay(mon, at(mon, 1))).toBe(sun);
  });
  it('esqueceu de marcar: fecha sozinho de manhã', async () => {
    expect(await lastClosedDay('2026-11-16', new Date('2026-11-16T07:00:00'))).toBe('2026-11-15');
  });

  it('mostra o que foi feito com a hora, e o humor e a frase ficam de fora', async () => {
    const day = addDays(T, -1);
    await saveJournalDay(day, { bed: 23 * 60, wake: 7 * 60, phrase: 'segredo do caderno', mood: 1, screen: 5 });
    await addLine(day, { id: 'l1', text: 'Tomei o açaí', icon: 'food', at: 930, approx: true, minutes: 0 });
    window.location.hash = `#/insights/weekly?dia=${day}`;
    render(<App />);
    expect(await screen.findByText('Tomei o açaí')).toBeInTheDocument();
    expect(screen.getByText('≈ 15:30')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Dia' })).toBeChecked();
    expect(screen.getByText(/Acordei às 7:00, dormi 8h/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/segredo do caderno|Nenhuma seção/);
    expect(screen.getByRole('button', { name: 'Mandar a folha' })).toBeInTheDocument();
  });

  it('a folha mostra o objetivo que andou no dia, com o tempo e a semana', async () => {
    const g = await createGoal(emptyGoalInput({ name: 'Tocar violão', status: 'active' }));
    await setGoalRoute(g.id, { icon: 'music', kind: 'rhythm', minutes: 25, perWeek: 4, books: [] });
    await setExtraStop(g.id, T, true);
    await completeStop((await loadRouteDay(T, T, 1)).stops.find((s) => s.refId === g.id)!, T, 40);
    expect(await loadDayGoals(T)).toMatchObject([{ name: 'Tocar violão', minutes: 40, days: 1, perWeek: 4 }]);
    expect(await loadDayGoals(addDays(T, -1))).toEqual([]);
  });
});
