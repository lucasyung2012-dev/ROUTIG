import type { DateKey } from './dates';
import type { EntityRef } from './entity';
import type { FocusKind, FocusSession } from './focus';
import { sameThing } from './habitLink';
import { dayPart, DAY_PARTS, type DayPart } from './route';
import type { RouteIcon } from './routeIcons';

/* "Em quê?": as coisas em que a pessoa se concentra, e o que o tempo dela conta. */

export interface FocusPick {
  ref: EntityRef;
  name: string;
  icon: RouteIcon;
}

/** Que tipo de sessão combina com cada desenho. */
export const ICON_KIND: Partial<Record<RouteIcon, FocusKind>> = { music: 'music', language: 'languages', study: 'study', book: 'reading', code: 'project' };

/** As usadas por último vêm primeiro; "Violão" e "Tocar violão" são uma coisa só. */
export function rankPicks(all: readonly FocusPick[], sessions: ReadonlyArray<Pick<FocusSession, 'ref' | 'startedAt'>>, limit = 6): FocusPick[] {
  const last = new Map<string, string>();
  for (const s of sessions) if (s.ref) { const k = `${s.ref.type}:${s.ref.id}`; if ((last.get(k) ?? '') < s.startedAt) last.set(k, s.startedAt); }
  const at = (p: FocusPick) => last.get(`${p.ref.type}:${p.ref.id}`) ?? '';
  const out: FocusPick[] = [];
  for (const p of [...all].sort((a, b) => at(b).localeCompare(at(a)))) if (!out.some((o) => o.name === p.name || sameThing(o.name, p.name, p.icon) || sameThing(p.name, o.name, o.icon))) out.push(p);
  return out.slice(0, limit);
}

/** Para onde foi o tempo, pelo nome da coisa (sem ligação: pela atividade). */
export function minutesByThing(sessions: ReadonlyArray<Pick<FocusSession, 'actualMin' | 'ref' | 'taskId' | 'kind'>>, nameOf: (s: Pick<FocusSession, 'ref' | 'taskId' | 'kind'>) => string): Array<{ name: string; min: number }> {
  const by = new Map<string, number>();
  for (const s of sessions) if (s.actualMin > 0) by.set(nameOf(s), (by.get(nameOf(s)) ?? 0) + s.actualMin);
  return [...by].map(([name, min]) => ({ name, min })).sort((a, b) => b.min - a.min);
}

/** A parte do dia com mais da metade do foco, a partir de 5 sessões no timer. */
export function bestPart(sessions: ReadonlyArray<Pick<FocusSession, 'actualMin' | 'startedAt' | 'manual'>>): DayPart | null {
  const list = sessions.filter((s) => !s.manual && s.actualMin > 0);
  if (list.length < 5) return null;
  const min = (p: DayPart) => list.filter((s) => dayPart(new Date(s.startedAt).getHours()) === p).reduce((n, s) => n + s.actualMin, 0);
  const total = list.reduce((n, s) => n + s.actualMin, 0);
  return DAY_PARTS.find((p) => min(p) > total / 2) ?? null;
}

export interface FocusResult {
  name: string;
  min: number;
  /** Foco de hoje, somando esta sessão. */
  today: number;
  /** Objetivo de ritmo que esta sessão cumpriu. */
  goal: { name: string; done: number; per: number } | null;
  date: DateKey;
}
