import { familyLogs } from '@/domain/goalFamily';
import { getDb } from './db';
import { oncePerDay } from './routeRepo';
import { addDays, startOfWeek, todayKey } from '@/domain/dates';
import type { FocusSession } from '@/domain/focus';
import { rankPicks, type FocusPick, type FocusResult } from '@/domain/focusFacts';
import { isOpenGoal } from '@/domain/goals';
import { isRouteOver, routeOf, shortName } from '@/domain/route';
import { iconFor } from '@/domain/routeIcons';

const live = <T extends { deletedAt: string | null }>(l: T[]) => l.filter((x) => !x.deletedAt);

/** O que dá para escolher em "Em quê?": instrumentos, idiomas, objetivos, projetos e matérias já usadas. Esporte tem o treino dele. */
export async function loadFocusPicks(): Promise<FocusPick[]> {
  const db = getDb();
  const [instruments, languages, goals, projects, subjects, sessions] = await Promise.all([db.instruments.toArray().then(live), db.languages.toArray().then(live), db.goals.toArray().then(live), db.projects.toArray().then(live), db.subjects.toArray().then(live), db.focusSessions.toArray().then(live)]);
  const used = new Set(sessions.filter((s) => s.ref?.type === 'subject').map((s) => s.ref!.id));
  return rankPicks(
    [
      ...instruments.map((i): FocusPick => ({ ref: { type: 'instrument', id: i.id }, name: i.name, icon: 'music' })),
      ...languages.filter((l) => !l.native).map((l): FocusPick => ({ ref: { type: 'language', id: l.id }, name: l.name, icon: 'language' })),
      ...subjects.filter((s) => used.has(s.id)).map((s): FocusPick => ({ ref: { type: 'subject', id: s.id }, name: s.name, icon: 'study' })),
      ...goals.filter((g) => isOpenGoal(g) && g.status !== 'paused' && !g.route?.off && !isRouteOver(g) && routeOf(g).icon !== 'sport').map((g): FocusPick => ({ ref: { type: 'goal', id: g.id }, name: shortName(g.name), icon: routeOf(g).icon })),
      ...projects.filter((p) => p.status === 'active').map((p): FocusPick => ({ ref: { type: 'project', id: p.id }, name: p.name, icon: iconFor(p.name, 'code') })),
    ],
    sessions,
  );
}

/** O que esta sessão rendeu, para a tela do fim. */
export async function focusResult(s: FocusSession, weekStartsOn: 0 | 1): Promise<FocusResult> {
  const db = getDb();
  const [day, logs, goals, picks] = await Promise.all([db.focusSessions.where('date').equals(s.date).toArray().then(live), db.routeLogs.filter((l) => l.kind === 'done' && !l.deletedAt).toArray(), db.goals.toArray().then(live), s.ref ? nameOfRef(s.ref) : null]);
  const goalId = logs.find((l) => l.session === s.id && l.source === 'goal')?.refId ?? (s.ref?.type === 'goal' ? s.ref.id : null);
  const g = goals.find((x) => x.id === goalId);
  const week = startOfWeek(s.date, weekStartsOn);
  const done = g ? new Set(familyLogs(g, goals, oncePerDay(logs, goals)).filter((l) => l.date >= week && l.date <= addDays(week, 6)).map((l) => l.date)).size : 0;
  const task = !picks && s.taskId ? (await db.tasks.get(s.taskId))?.title : undefined;
  return { name: picks ?? task ?? '', min: s.actualMin, today: day.reduce((n, x) => n + x.actualMin, 0), goal: g && routeOf(g).kind === 'rhythm' && s.date <= todayKey() ? { name: shortName(g.name), done, per: routeOf(g).perWeek } : null, date: s.date };
}
async function nameOfRef(ref: { type: string; id: string }): Promise<string | null> {
  const db = getDb();
  const table = { instrument: db.instruments, language: db.languages, subject: db.subjects, goal: db.goals, project: db.projects, habit: db.habits }[ref.type];
  const row = table && ((await table.get(ref.id)) as { name: string } | undefined);
  return row ? shortName(row.name) : null;
}
