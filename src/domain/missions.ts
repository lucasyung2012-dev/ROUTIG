import { addDays, diffDays, type DateKey } from './dates';
import type { RouteIcon } from './routeIcons';
import { currentBook, routeOf, shortName, type RouteGoal } from './route';
import { studyDays, type Exam } from './study';

/* Missões da semana: nascem do que a pessoa já colocou no app (objetivos, provas, tarefas), nunca de uma lista pronta. */

export interface Mission {
  id: string;
  kind: 'chapters' | 'steps' | 'times' | 'study' | 'tasks' | 'days';
  icon: RouteIcon;
  /** Nome do objetivo ou da prova. */
  name: string;
  done: number;
  target: number;
  /** Já contou hoje: só amanhã conta de novo. */
  today?: boolean;
}

export interface MissionInput {
  /** Primeiro dia da semana. */
  week: DateKey;
  goals: RouteGoal[];
  /** Escolhidos na revisão de domingo: vêm primeiro. */
  picks: string[];
  /** Paradas de cada objetivo feitas nesta semana. */
  weekCount: ReadonlyMap<string, number>;
  /** Objetivos com alguma parada feita hoje. */
  doneToday?: ReadonlySet<string>;
  /** Prova → dias já estudados. */
  exams: Array<{ exam: Exam; done: DateKey[] }>;
  /** Tarefas com prazo nesta semana. */
  tasks: { done: number; total: number };
  days: number;
  lastWeekDays: number;
}

export function buildMissions(o: MissionInput): Mission[] {
  const end = addDays(o.week, 6);
  const out: Mission[] = [];
  for (const { exam, done } of o.exams) {
    const target = studyDays(exam).filter((d) => d >= o.week && d <= end).length;
    if (target && exam.date >= o.week) out.push({ id: `study:${exam.key}`, kind: 'study', icon: 'study', name: exam.title.split(' · ')[0]!, done: done.filter((d) => d >= o.week && d <= end).length, target });
  }

  const count = (g: RouteGoal) => o.weekCount.get(g.id) ?? 0;
  const mission = (g: RouteGoal): Mission | null => {
    const r = routeOf(g);
    const done = count(g);
    const book = r.kind === 'book' ? (currentBook(r) ?? r.books.at(-1)) : undefined;
    const left = book ? r.books.reduce((n, b) => n + b.chapters - b.read, 0) : r.kind === 'steps' && g.milestones.length ? g.milestones.filter((m) => !m.done).length : Infinity;
    // Faltando menos que o ritmo da semana, a missão é terminar.
    const target = Math.min(r.perWeek, left + done);
    if (r.off || target < 1) return null;
    return { id: `goal:${g.id}`, kind: book && !book.unit ? 'chapters' : book ? 'steps' : left !== Infinity ? 'steps' : 'times', icon: r.icon, name: book ? shortName(book.title).replace(/^(?:ler|read)\s+/i, '') : shortName(g.name), done, target, ...(!book && left === Infinity && o.doneToday?.has(g.id) ? { today: true } : {}) };
  };
  const sorted = [...o.goals].sort((a, b) => a.id.localeCompare(b.id));
  const n = sorted.length;
  const shift = n ? ((((diffDays(o.week, '2026-01-05') / 7) | 0) * 2) % n + n) % n : 0;
  const picked = o.picks.map((id) => sorted.find((g) => g.id === id)).filter((g): g is RouteGoal => !!g);
  // Sem escolha no domingo, dois objetivos em rodízio, para todos terem vez.
  const chosen = picked.length ? picked : sorted.map((_, i) => sorted[(i + shift) % n]!);
  out.push(...chosen.map(mission).filter((m): m is Mission => !!m).slice(0, picked.length ? 3 : 2));

  // Até três: anotar mais uma tarefa não deixa a missão mais longe.
  if (o.tasks.total) out.push({ id: 'tasks', kind: 'tasks', icon: 'task', name: '', done: o.tasks.done, target: Math.min(3, o.tasks.total) });
  // Um dia a mais que na semana passada, entre 3 e 6: dá para cumprir e sobra folga.
  out.push({ id: 'days', kind: 'days', icon: 'star', name: '', done: o.days, target: Math.min(6, Math.max(3, o.lastWeekDays + 1)) });
  return out.slice(0, 5).map((m) => ({ ...m, done: Math.min(m.done, m.target) }));
}

/** Dá para completar nos dias que restam? O que conta um por dia não cabe duas vezes no mesmo dia. */
export function canFinish(m: Mission, days: number): boolean {
  if (m.kind !== 'days' && m.kind !== 'times' && m.kind !== 'study') return true;
  return m.target - m.done <= days - (m.today ? 1 : 0);
}
