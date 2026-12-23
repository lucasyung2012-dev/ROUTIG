import { describe, expect, it } from 'vitest';
import { bandLanes } from '@/features/calendar/CalendarViews';
import type { CalendarItem } from '@/features/calendar/useCalendarData';
import { dayRows } from '@/domain/dayGaps';
import { goalPace, goalTime } from '@/domain/goalPace';
import { emptyGoalInput, type Goal } from '@/domain/goals';
import { habitFacts } from '@/domain/habitFacts';
import { emptyHabitInput, type Habit, type HabitLog } from '@/domain/habits';
import { ROUTE_LOOK, forWhite } from '@/features/today/routeLook';

const T = '2026-12-23';
const goal = (o: Partial<Goal>) => ({ ...emptyGoalInput(), id: 'g', createdAt: new Date(2026, 11, 3).getTime(), ...o }) as unknown as Goal;
const route = (books: Array<[number, number]>) => ({ kind: 'book', icon: 'book', perWeek: 7, minutes: 20, books: books.map(([read, chapters]) => ({ title: 'L', read, chapters })) }) as unknown as Goal['route'];

describe('ritmo do objetivo', () => {
  it('livro com prazo: quantos por dia e quando termina', () => {
    const logs = [{ date: '2026-12-20', minutes: 30, read: { book: 0, count: 10 } }] as never;
    const p = goalPace(goal({ route: route([[13, 27]]), deadline: '2026-12-29' }), [], logs, T)!;
    expect(p).toMatchObject({ unit: 'chapters', done: 13, total: 27, left: 14, daysLeft: 7, need: 2 });
    expect(p.end).toBe('2027-01-22');
    expect(p.fits).toBe(false);
  });
  it('sem movimento não inventa previsão', () => expect(goalPace(goal({ route: route([[0, 10]]) }), [], [], T)).toMatchObject({ end: null, fits: null, need: null }));
  it('etapas', () => expect(goalPace(goal({ milestones: [{ id: 'a', title: 'a', done: true, doneAt: null }, { id: 'b', title: 'b', done: false, doneAt: null }] as never }), [], [], T)).toMatchObject({ unit: 'stages', done: 1, left: 1 }));
  it('objetivo de vezes por semana não tem fim', () => expect(goalPace(goal({ type: 'qualitative' }), [], [], T)).toBeNull());
  it('soma dias, minutos e semanas seguidas', () => {
    const logs = ['2026-12-08', '2026-12-15', '2026-12-15', '2026-12-22'].map((date) => ({ date, minutes: 20 }));
    expect(goalTime(logs, T, 1)).toMatchObject({ days: 3, minutes: 80, week: 1, run: 3 });
    expect(goalTime(logs, T, 1).weeks.at(-1)).toMatchObject({ start: '2026-12-21', minutes: 20 });
    // Semana nova ainda vazia não quebra a sequência.
    expect(goalTime(logs, '2026-12-28', 1).run).toBe(3);
  });
});

describe('hábito em números', () => {
  const h = { ...emptyHabitInput('2026-12-14'), id: 'h', name: 'Ler', startDate: '2026-12-14', schedule: [{ from: '2026-12-14', period: 'day', target: 1, times: 1, weekdays: [], every: 1 }], pauses: [] } as unknown as Habit;
  const logs = new Map(['14', '15', '16', '18', '21', '22'].map((d) => [`2026-12-${d}`, { date: `2026-12-${d}`, value: 1 } as unknown as HabitLog]));
  it('sequência, recorde e dias da semana', () => {
    const f = habitFacts(h, logs, T, 1);
    expect(f).toMatchObject({ times: 6, run: 2, best: 3, unit: 'day' });
    expect(f.weekdays).toEqual([0, 2, 2, 1, 0, 1, 0]);
  });
});

describe('calendário', () => {
  it('o dia mostra os espaços livres e o que bate', () => {
    const rows = dayRows([{ start: 600, end: 660 }, { start: 630, end: 700 }, { start: null, end: null }, { start: 720, end: 780 }], { day: [540, 900] });
    expect(rows.map((r) => (r.type === 'free' ? [r.start, r.end] : r.clash))).toEqual([[540, 600], false, true, false, [780, 900]]);
  });
  it('faixas que se cruzam ficam em linhas diferentes', () => {
    const i = (key: string, date: string, endDate: string) => ({ key, date, endDate }) as unknown as CalendarItem;
    expect(bandLanes([i('a', '2026-12-20', '2026-12-25'), i('b', '2026-12-24', '2026-12-26'), i('c', '2026-12-21', '2026-12-21')], '2026-12-21', '2026-12-27').map((x) => [x.item.key, x.lane])).toEqual([['a', 0], ['b', 1]]);
  });
});

it('letra branca sempre dá para ler sobre a cor', () => {
  const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  for (const l of Object.values(ROUTE_LOOK)) expect(1.05 / (lum(forWhite(l.to)) + 0.05)).toBeGreaterThanOrEqual(4.45);
});
