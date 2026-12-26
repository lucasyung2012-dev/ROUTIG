import type { NavModuleId } from '@/app/modules';
import { addDays, diffDays, type DateKey } from '@/domain/dates';
import { occurrencesInRange, toMinutes } from '@/domain/events';
import { isOpenGoal } from '@/domain/goals';
import { songToday } from '@/domain/guitarPath';
import { currentBook, routeOf } from '@/domain/route';
import { isDue } from '@/domain/srs';
import { isClosedKind, statusKind } from '@/domain/tasks';
import { getDb } from './db';
import { loadExams, loadRouteDay } from './routeRepo';
import { loadTasksConfig } from './tasksRepo';

/** O que está vivo em cada área agora. A tela escreve no idioma da pessoa; sem nada, fica a frase de sempre. */
export type AreaFact =
  | { k: 'next'; title: string; time: string; day: 'today' | 'tomorrow' }
  | { k: 'due' | 'habits' | 'goals' | 'focus' | 'cards' | 'inbox' | 'projects'; n: number; of?: number }
  | { k: 'clear' }
  | { k: 'exam'; title: string; n: number }
  | { k: 'song' | 'read' | 'note'; title: string }
  | { k: 'sport'; title: string; n: number };

export async function loadAreaFacts(today: DateKey, weekStartsOn: 0 | 1, now = new Date()): Promise<Partial<Record<NavModuleId, AreaFact>>> {
  const db = getDb();
  const [events, tasks, cfg, exams, songs, goals, notes, sports, acts, focus, vocab, inbox, projects, day] = await Promise.all([
    db.events.filter((e) => !e.deletedAt && !e.allDay).toArray(),
    db.tasks.filter((t) => !t.deletedAt && !!t.dueDate && t.dueDate <= today).toArray(),
    loadTasksConfig(),
    loadExams(today),
    db.songs.filter((s) => !s.deletedAt).toArray(),
    db.goals.filter((g) => !g.deletedAt && isOpenGoal(g)).toArray(),
    db.notes.filter((n) => !n.deletedAt && !!n.title.trim()).toArray(),
    db.sports.toArray(),
    db.sportActivities.filter((a) => !a.deletedAt && a.date <= today).toArray(),
    db.focusSessions.filter((f) => !f.deletedAt && f.date === today).toArray(),
    db.vocab.filter((v) => !v.deletedAt).toArray(),
    db.inbox.filter((i) => !i.deletedAt && i.status === 'open').count(),
    db.projects.filter((p) => !p.deletedAt && p.status === 'active').count(),
    loadRouteDay(today, today, weekStartsOn),
  ]);
  const out: Partial<Record<NavModuleId, AreaFact>> = {};
  const clock = now.getHours() * 60 + now.getMinutes();
  const next = events
    .flatMap((e) => occurrencesInRange(e, today, addDays(today, 1)))
    .filter((o) => o.startTime && (o.date > today || toMinutes(o.startTime) > clock))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime!.localeCompare(b.startTime!))[0];
  if (next) out.calendar = { k: 'next', title: next.title, time: next.startTime!, day: next.date === today ? 'today' : 'tomorrow' };
  const open = tasks.filter((t) => !isClosedKind(statusKind(cfg, t.statusId))).length;
  out.tasks = open ? { k: 'due', n: open } : { k: 'clear' };
  const exam = [...exams].sort((a, b) => a.date.localeCompare(b.date))[0];
  if (exam && diffDays(exam.date, today) <= 30) out.academy = { k: 'exam', title: exam.title, n: diffDays(exam.date, today) };
  const song = songToday(songs.filter((s) => s.status === 'learning' || s.status === 'reviewing'));
  if (song) out.music = { k: 'song', title: song.name };
  if (goals.length) out.goals = { k: 'goals', n: goals.length };
  const book = goals.map((g) => (routeOf(g).kind === 'book' ? currentBook(routeOf(g)) : undefined)).find(Boolean);
  const shelf = await db.libraryItems.filter((i) => !i.deletedAt && i.readStatus === 'reading').first();
  if (book) out.library = { k: 'read', title: book.title };
  else if (shelf) out.library = { k: 'read', title: shelf.title };
  const note = notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (note) out.notes = { k: 'note', title: note.title };
  const act = acts.sort((a, b) => b.date.localeCompare(a.date))[0];
  const sport = act && sports.find((s) => s.id === act.sportId);
  if (act && sport) out.sports = { k: 'sport', title: sport.name, n: diffDays(today, act.date) };
  const min = focus.reduce((n, f) => n + f.actualMin, 0);
  if (min) out.focus = { k: 'focus', n: min };
  if (day.habits.length) out.habits = { k: 'habits', n: day.habits.filter((h) => h.done).length, of: day.habits.length };
  const cards = vocab.filter((v) => v.srs && isDue(v.srs, today)).length;
  if (cards) out.languages = { k: 'cards', n: cards };
  if (inbox) out.inbox = { k: 'inbox', n: inbox };
  if (projects) out.projects = { k: 'projects', n: projects };
  return out;
}
