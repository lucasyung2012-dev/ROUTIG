import { describe, expect, it } from 'vitest';
import { emptyEventInput, eventInputSchema, type CalendarEvent } from '@/domain/events';
import { dayMode } from '@/domain/route';
import { isSeason, lightest, openSeasons, seasonLoad, seasonProgress, yearlySuggestions } from '@/domain/seasons';

const ev = (id: string, o: Partial<CalendarEvent>): CalendarEvent => ({ ...emptyEventInput({ allDay: true, startTime: null, categoryId: 'vacation', ...(o as object) }), ...o, id, createdAt: '', updatedAt: '', deletedAt: null, rev: 1 }) as CalendarEvent;
const ferias = ev('a', { title: 'Férias', start: '2026-12-20', endDate: '2027-01-31', load: 'free', yearly: true });

describe('temporadas', () => {
  it('só períodos de vários dias contam', () => {
    expect(isSeason(ferias)).toBe(true);
    expect(isSeason({ ...ferias, endDate: ferias.start })).toBe(false);
    expect(isSeason({ ...ferias, categoryId: 'holiday' })).toBe(false);
  });

  it('conta o dia e o que falta', () => {
    expect(seasonProgress(ferias, '2026-12-22')).toEqual({ state: 'now', day: 3, total: 43, left: 40 });
    expect(seasonProgress(ferias, '2026-12-19')).toMatchObject({ state: 'next', left: 1 });
    expect(openSeasons([ferias], '2027-02-01')).toEqual([]);
  });

  it('muda o ritmo: a viagem no meio das férias pesa menos; aulas soltam o fim de semana', () => {
    expect(lightest(['free', 'away', null])).toBe('away');
    const aulas = { categoryId: 'class', load: 'busy' as const };
    expect(seasonLoad(aulas, '2027-02-05')).toBe('busy');
    expect(seasonLoad(aulas, '2027-02-06')).toBeNull();
    const base = { override: null, away: false, busyMin: 0 };
    expect(dayMode('2027-02-05', { ...base, season: 'busy' })).toBe('busy');
    expect(dayMode('2027-02-05', { ...base, season: 'free', busyMin: 180 })).toBe('busy');
    expect(dayMode('2027-02-05', { ...base, season: 'away' })).toBe('away');
    expect(dayMode('2027-02-05', { ...base, override: 'free', season: 'away' })).toBe('free');
  });

  it('sugere de novo no ano seguinte, sem repetir se já existe', () => {
    expect(yearlySuggestions([ferias], '2027-06-01')).toEqual([]);
    expect(yearlySuggestions([ferias], '2027-11-10')).toMatchObject([{ start: '2027-12-20', endDate: '2028-01-31' }]);
    expect(yearlySuggestions([ferias, ev('b', { start: '2027-12-15', endDate: '2028-01-20' })], '2027-11-10')).toEqual([]);
    expect(yearlySuggestions([{ ...ferias, yearly: false }], '2027-11-10')).toEqual([]);
  });

  it('o ritmo e a repetição passam pela validação do evento', () => {
    const r = eventInputSchema.parse(emptyEventInput({ title: 'x', allDay: true, startTime: null, load: 'busy', yearly: true }));
    expect(r).toMatchObject({ load: 'busy', yearly: true });
  });
});
