import { addDays, todayKey } from '@/domain/dates';
import { paceFrom, type Pace } from '@/domain/pace';
import { usualMinutes } from '@/domain/route';
import { usualMinutes as normal } from '@/domain/shelf';
import { iconFor } from '@/domain/routeIcons';
import { getDb } from './db';

/** Quanto cada coisa levou nos últimos 90 dias: a rota (com o tempo do foco) e o caderno. */
export async function loadPace(today = todayKey()): Promise<Pace> {
  const db = getDb();
  const from = addDays(today, -90);
  const [logs, pages, goals] = await Promise.all([
    db.routeLogs.where('date').between(from, today, true, true).filter((l) => l.kind === 'done' && !l.deletedAt && l.minutes > 0).toArray(),
    db.journalDays.where('date').between(from, today, true, true).filter((d) => !d.deletedAt).toArray(),
    db.goals.toArray(),
  ]);
  const names = new Map(goals.map((g) => [g.id, g.name]));
  // Tempo que o app chutou não ensina nada: só conta o que foi dito, escolhido ou cronometrado.
  const guessed = (l: (typeof logs)[number]) => (l.source !== 'goal' && l.minutes === normal(l.title, 0)) || (l.source === 'event' && (l.minutes === 60 || l.minutes === 120)) || (l.source === 'task' && l.minutes === usualMinutes(iconFor(l.title, 'task')));
  const past = [
    ...logs.filter((l) => !guessed(l)).flatMap((l) => {
      const at = `${l.date}${l.createdAt}`;
      const goal = l.source === 'goal' && l.refId ? names.get(l.refId) : undefined;
      return [{ title: goal ?? l.title, minutes: l.minutes, at }];
    }),
    // As que marcaram um objetivo ou hábito já estão na rota.
    ...pages.flatMap((d) => (d.lines ?? []).filter((l) => l.minutes > 0 && !l.ref).map((l) => ({ title: l.text, minutes: l.minutes, at: `${d.date}` }))),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return paceFrom(past);
}
