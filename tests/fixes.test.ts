import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/data/db';
import { createEvent } from '@/data/eventsRepo';
import { gatherAlertInput } from '@/data/notificationsRepo';
import { loadJournalDay, setDayPhoto } from '@/data/journalRepo';
import { loadRouteDay, oncePerDay } from '@/data/routeRepo';
import { addDays, todayKey } from '@/domain/dates';
import { emptyEventInput } from '@/domain/events';
import { buildMissions } from '@/domain/missions';
import { nightAt } from '@/domain/night';
import { takeActs } from '@/domain/talkAct';

const act = (s: string) => takeActs(s, '2026-12-22').acts[0];
beforeEach(async () => {
  await Promise.all(getDb().tables.map((x) => x.clear()));
});

describe('consertos do uso', () => {
  it('muda o horário sem precisar do "para"', () => {
    expect(act('Arrumar horário do objetivo ler o Hunger Games 23h05 Até 23h35')).toMatchObject({ type: 'move', q: 'Ler o Hunger Games', time: '23:05', minutes: 30 });
    expect(act('arrumar a mochila às 18h')).toBeUndefined();
  });
  it('foco até uma hora não vira 180 minutos', () => {
    expect(act('Foco até 23h35 no objetivo de ler Hunger games')).toMatchObject({ type: 'focus', until: 1415, minutes: null, about: 'Ler Hunger games' });
    expect(act('foco de 2 horas em alemão')).toMatchObject({ minutes: 120, about: 'Alemão' });
  });
  it('dormir à meia-noite fica no fim de hoje, e o aviso toca na virada', async () => {
    expect(nightAt('Dormir', 0)).toBe(1440);
    expect(nightAt('Voo', 0)).toBe(0);
    const day = todayKey();
    await createEvent(emptyEventInput({ title: 'Dormir', start: day, endDate: day, startTime: '00:00', durationMin: 60 }));
    await createEvent(emptyEventInput({ title: 'Cinema', start: day, endDate: day, startTime: '23:00', durationMin: 60 }));
    const r = await loadRouteDay(day, day, 0, undefined, 21);
    expect(r.stops.map((s) => s.title)).toEqual(['Cinema', 'Dormir']);
    // Já passou da meia-noite: o Dormir de ontem continua na rota, no começo.
    const next = addDays(day, 1);
    expect((await loadRouteDay(next, next, 0, undefined, 0)).stops.map((s) => [s.title, s.at])).toEqual([['Dormir', 0]]);
    expect((await loadRouteDay(next, next, 0, undefined, 8)).stops).toEqual([]);
    expect((await gatherAlertInput(0)).events.find((e) => e.title === 'Dormir')?.date).toBe(next);
  });
  it('objetivo de ritmo conta uma vez por dia; livro conta cada capítulo', () => {
    const goal = (id: string, route: object) => ({ id, name: id, type: 'habit', milestones: [], route }) as never;
    const log = (refId: string, date: string) => ({ kind: 'done', source: 'goal', refId, date });
    const goals = [goal('violao', { kind: 'rhythm' }), goal('livro', { kind: 'book', books: [{ title: 'x', chapters: 9, read: 2 }] })];
    const out = oncePerDay([log('violao', '2026-12-21'), log('violao', '2026-12-22'), log('violao', '2026-12-22'), log('livro', '2026-12-22'), log('livro', '2026-12-22')], goals);
    expect(out.filter((l) => l.refId === 'violao')).toHaveLength(2);
    expect(out.filter((l) => l.refId === 'livro')).toHaveLength(2);
    const base = { week: '2026-12-20', picks: [], weekCount: new Map([['violao', 1]]), exams: [], tasks: { total: 0, done: 0 }, days: 0, lastWeekDays: 0 };
    const g = { id: 'violao', name: 'Tocar violão', type: 'habit', status: 'active', milestones: [], deletedAt: null, createdAt: '2026-12-01', route: { kind: 'rhythm', perWeek: 5 } };
    expect(buildMissions({ ...base, goals: [g] as never, doneToday: new Set(['violao']) }).find((m) => m.id === 'goal:violao')?.today).toBe(true);
    expect(buildMissions({ ...base, goals: [g] as never }).find((m) => m.id === 'goal:violao')?.today).toBeUndefined();
  });
  it('a foto tirada sem querer volta', async () => {
    const day = todayKey();
    await setDayPhoto(day, new Blob(['a'], { type: 'image/jpeg' }));
    const id = (await loadJournalDay(day))!.photoId!;
    const undo = await setDayPhoto(day, null);
    expect((await loadJournalDay(day))?.photoId ?? null).toBeNull();
    await undo();
    expect((await loadJournalDay(day))!.photoId).toBe(id);
    expect(await getDb().files.get(id)).toBeTruthy();
  });
});
