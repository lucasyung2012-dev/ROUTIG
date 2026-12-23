import { addDays, addYears, diffDays, weekday, type DateKey } from './dates';
import type { CalendarEvent } from './events';
import type { DayMode } from './route';

/* Temporadas (V3): períodos do Calendar que mudam o ritmo dos dias. São eventos de vários dias, sem cópia. */

export type SeasonKind = 'vacation' | 'class' | 'exam' | 'travel';
export const SEASON_KINDS: readonly SeasonKind[] = ['vacation', 'class', 'exam', 'travel'];
/** A mesma cor no cartão, no mês e na semana. */
export const SEASON_COLOR: Record<SeasonKind, string> = { vacation: '#D8436F', class: '#5B34C9', exam: '#96285A', travel: '#2457A8' };
/** Ritmo sugerido para cada tipo (a pessoa pode trocar). */
export const SEASON_LOAD: Record<SeasonKind, DayMode> = { vacation: 'free', class: 'busy', exam: 'busy', travel: 'away' };

export const isSeason = (e: Pick<CalendarEvent, 'allDay' | 'start' | 'endDate' | 'recurrence' | 'categoryId' | 'deletedAt'>): boolean =>
  e.allDay && !e.recurrence && !e.deletedAt && e.endDate > e.start && (SEASON_KINDS as readonly string[]).includes(e.categoryId);

export const seasonKind = (e: Pick<CalendarEvent, 'categoryId'>): SeasonKind => ((SEASON_KINDS as readonly string[]).includes(e.categoryId) ? (e.categoryId as SeasonKind) : 'vacation');

/** Ritmo que a temporada pede neste dia. Em época de aulas, o fim de semana continua livre. */
export function seasonLoad(e: Pick<CalendarEvent, 'categoryId' | 'load'>, date: DateKey): DayMode | null {
  if (!e.load) return null;
  if (e.categoryId === 'class' && [0, 6].includes(weekday(date))) return null;
  return e.load;
}

const RANK: Record<DayMode, number> = { free: 0, busy: 1, away: 2 };
/** Com mais de uma temporada no mesmo dia, vale a mais leve (uma viagem no meio das férias). */
export const lightest = (modes: Array<DayMode | null>): DayMode | null => modes.reduce<DayMode | null>((a, b) => (b && (!a || RANK[b] > RANK[a]) ? b : a), null);

export interface SeasonProgress {
  state: 'now' | 'next' | 'past';
  day: number;
  total: number;
  /** Dias que faltam para começar ou para acabar. */
  left: number;
}
export function seasonProgress(e: Pick<CalendarEvent, 'start' | 'endDate'>, today: DateKey): SeasonProgress {
  const total = diffDays(e.endDate, e.start) + 1;
  if (today < e.start) return { state: 'next', day: 0, total, left: diffDays(e.start, today) };
  if (today > e.endDate) return { state: 'past', day: total, total, left: 0 };
  return { state: 'now', day: diffDays(today, e.start) + 1, total, left: diffDays(e.endDate, today) };
}

/** Em andamento primeiro, depois as próximas. As que já passaram ficam só no calendário. */
export const openSeasons = (events: CalendarEvent[], today: DateKey): CalendarEvent[] =>
  events.filter((e) => isSeason(e) && e.endDate >= today).sort((a, b) => a.start.localeCompare(b.start) || a.endDate.localeCompare(b.endDate));

export interface YearlySuggestion {
  from: CalendarEvent;
  start: DateKey;
  endDate: DateKey;
}
/**
 * Temporada que volta todo ano: 60 dias antes, sugere as mesmas datas para a pessoa confirmar.
 * Nada é criado sozinho, porque as datas costumam mudar.
 */
export function yearlySuggestions(events: CalendarEvent[], today: DateKey): YearlySuggestion[] {
  const seasons = events.filter(isSeason);
  const out: YearlySuggestion[] = [];
  for (const e of seasons) {
    if (!e.yearly || e.endDate >= today) continue;
    let k = 1;
    while (addYears(e.endDate, k) < today) k++;
    const start = addYears(e.start, k);
    const endDate = addYears(e.endDate, k);
    if (start > addDays(today, 60)) continue;
    // Já existe uma do mesmo tipo por perto (a pessoa já marcou, com outras datas).
    if (seasons.some((s) => s.id !== e.id && s.categoryId === e.categoryId && Math.abs(diffDays(s.start, start)) < 60)) continue;
    if (!out.some((o) => o.from.categoryId === e.categoryId && Math.abs(diffDays(o.start, start)) < 60)) out.push({ from: e, start, endDate });
  }
  return out;
}
