import { describe, expect, it } from 'vitest';
import { addDays, type DateKey } from '@/domain/dates';
import { discoveries, idleGoal, timeBy } from '@/domain/discoveries';
import { insightLines } from '@/domain/insightLines';
import type { JournalSheet, JournalThing } from '@/domain/journal';
import type { Done } from '@/domain/history';

const D0: DateKey = '2026-11-30'; // segunda
const thing = (title: string, o: Partial<JournalThing> = {}): JournalThing => ({ key: title, title, icon: 'star', done: true, time: null, minutes: 0, ...o });
const sheet = (i: number, o: { bed?: number; wake?: number; mood?: number; things?: JournalThing[]; count?: number }): JournalSheet => ({
  date: addDays(D0, i),
  entry: { id: `${i}`, date: addDays(D0, i), mood: o.mood ?? null, bed: o.bed ?? null, wake: o.wake ?? null, screen: null, phrase: '', photoId: null, createdAt: '', updatedAt: '', deletedAt: null, rev: 1 },
  habits: [],
  things: o.things ?? [],
  count: o.count ?? o.things?.length ?? 0,
});
const name = (x: JournalThing) => (/ler|li /i.test(x.title) ? 'Leitura' : null);

describe('descobertas do Insights', () => {
  it('sem dias dos dois lados, não diz nada', () => {
    expect(discoveries([sheet(0, { bed: 1380, wake: 480, mood: 4 }), sheet(1, { bed: 60, wake: 400, mood: 1 })], name)).toEqual([]);
  });
  it('dormir 8 horas: mais coisas e melhor humor', () => {
    const days = Array.from({ length: 8 }, (_, i) => (i % 2 ? sheet(i, { bed: 1380, wake: 480, mood: 4, count: 9 }) : sheet(i, { bed: 60, wake: 400, mood: 1, count: 4 })));
    expect(discoveries(days, name).map((d) => d.kind)).toEqual(['sleep', 'sleepMood']);
  });
  it('a hora de costume junta frases diferentes do mesmo assunto, uma vez por dia', () => {
    const days = Array.from({ length: 6 }, (_, i) => sheet(i, { things: [thing(i % 2 ? 'Li Secret Wars' : 'Ler Hunger Games', { time: i === 5 ? '09:00' : '21:30' }), thing('Ler mais', { time: '22:10' }), thing('Almocei', { time: '12:00' })] }));
    expect(discoveries(days, name).find((d) => d.kind === 'time')).toEqual({ kind: 'time', thing: 'Leitura', part: 'night', count: 5, of: 6 });
  });
  it('o dia mais cheio só com três semanas', () => {
    const days = (n: number) => Array.from({ length: n }, (_, i) => sheet(i, { count: i % 7 === 5 ? 10 : 3 }));
    expect(discoveries(days(14), name)).toEqual([]);
    expect(discoveries(days(21), name)).toMatchObject([{ kind: 'weekday', day: 6, more: 10 }]);
  });
  it('o tempo soma por assunto e junta o resto em outros', () => {
    const days = [sheet(0, { things: [thing('a', { minutes: 60 }), thing('b', { minutes: 30 }), thing('c', { minutes: 20 }), thing('a', { minutes: 5 }), thing('plano', { minutes: 99, done: false })] })];
    expect(timeBy(days, (x) => x.title, 2)).toEqual([{ key: 'a', minutes: 65 }, { key: '', minutes: 50 }]);
  });
  it('sugere o objetivo parado há mais tempo, e nunca o que não começou', () => {
    const last: Record<string, DateKey | undefined> = { a: '2026-12-20', b: '2026-12-10', c: undefined };
    const goals = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(idleGoal(goals, (g) => last[g.id], '2026-12-23')).toEqual({ goal: { id: 'b' }, days: 13 });
    expect(idleGoal([{ id: 'c' }], (g) => last[g.id], '2026-12-23')).toBeNull();
  });
  it('hoje, sem nada feito ainda, não conta como dia perdido', () => {
    const done = (date: DateKey): Done => ({ date, title: `x${date}`, icon: 'star', minutes: 0, source: 'task', refId: date });
    const days = [0, 1, 2].map((i) => done(addDays(D0, i)));
    const range = { from: D0, to: addDays(D0, 6) };
    expect(insightLines(days, null, range, addDays(D0, 3)).at(-1)).toEqual({ k: 'every', count: 3 });
    expect(insightLines(days, null, range, addDays(D0, 4)).at(-1)).toEqual({ k: 'days', count: 3, of: 4 });
  });
});
