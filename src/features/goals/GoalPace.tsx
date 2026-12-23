import { CalendarClock } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { addDays, formatDateKey, startOfWeek, todayKey } from '@/domain/dates';
import { goalPace, goalTime, type Pace } from '@/domain/goalPace';
import { isGoalOverdue, isOpenGoal, type Goal, type GoalCheckin } from '@/domain/goals';
import { hoursText } from '@/domain/journal';
import { familyLogs } from '@/domain/goalFamily';
import { currentBook, routeOf, shortName, type RouteLog } from '@/domain/route';
import { lookFor, paint } from '@/features/today/routeLook';
import { cn } from '@/ui/cn';
import { Columns } from '@/ui/Columns';
import { StatusBadge } from './goalsUi';

export const useGoalLogs = () => useLiveQuery(() => getDb().routeLogs.filter((l) => !l.deletedAt && l.kind === 'done' && l.source === 'goal').toArray(), []);

/** O que conta para este objetivo. No de ritmo entram também os que estão dentro dele; capítulos e etapas são só dele. */
export const countLogs = (g: Goal, goals: readonly Goal[], logs: readonly RouteLog[]) => (routeOf(g).kind === 'rhythm' ? familyLogs(g, goals, logs) : logs.filter((l) => l.refId === g.id));

/** "Faltam 14 capítulos: 2 por dia até 27 de dezembro." */
export function usePaceText() {
  const { t, settings } = useSettings();
  const num = (n: number) => n.toLocaleString(settings.locale, { maximumFractionDigits: 1 });
  return (p: Pace, deadline: string | null): { left: string; need: string; end: string } => {
    const day = (d: string) => formatDateKey(d, settings.locale, { day: 'numeric', month: 'long' });
    const left = p.left === 0 ? t('goals.pace.none') : t(p.unit === 'number' ? 'goals.pace.leftNumber' : `goals.pace.left.${p.unit}`, { count: p.left, n: num(p.left), unit: p.name });
    const need = !p.need || !deadline ? '' : p.need >= 1 ? t('goals.pace.perDay', { n: num(p.unit === 'number' ? p.need : Math.ceil(p.need)), date: day(deadline) }) : p.unit === 'number' ? t('goals.pace.perWeek', { n: num(p.need * 7), date: day(deadline) }) : t('goals.pace.every', { count: Math.floor(1 / p.need), date: day(deadline) });
    return { left, need, end: p.end ? t(p.fits === null ? 'goals.pace.end' : p.fits ? 'goals.pace.endIn' : 'goals.pace.endLate', { date: day(p.end) }) : '' };
  };
}

/** Uma faixa de progresso na cor do cartão: cheia do que já foi, com o número embaixo. */
export function PaceBar({ pace }: { pace: Pace }) {
  const pct = pace.total ? (pace.done / pace.total) * 100 : 0;
  // Poucas partes viram pedaços que dá para contar.
  const parts = pace.unit !== 'number' && pace.total <= 30 ? pace.total : 0;
  return (
    <span className={cn('flex h-4 overflow-hidden rounded-md', parts ? 'gap-0.5' : 'bg-black/30')} aria-hidden>
      {parts ? Array.from({ length: parts }, (_, i) => <span key={i} className={cn('flex-1 first:rounded-l-md last:rounded-r-md', i < pace.done ? 'bg-current' : 'bg-black/30')} />) : <span className="rounded-md bg-current transition-[width] duration-700" style={{ width: `${pct}%` }} />}
    </span>
  );
}

/** Os dias desta semana: feito, vazio ou ainda por vir. */
export function WeekDots({ days, target }: { days: ReadonlySet<string>; target?: number }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  const from = startOfWeek(today, settings.weekStartsOn);
  const list = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const n = list.filter((d) => days.has(d)).length;
  return (
    <span className="flex items-end gap-1.5" role="img" aria-label={target ? t('goals.pace.week', { done: n, target }) : t('weekStrip', { count: n })}>
      {list.map((d) => (
        <span key={d} className="flex flex-1 flex-col items-center gap-1 text-xs font-semibold">
          <span className={cn('h-4 w-full overflow-hidden rounded-md', d === today && 'ring-2 ring-current')}>
            <span className={cn('block h-full bg-current', !days.has(d) && 'opacity-25')} />
          </span>
          {formatDateKey(d, settings.locale, { weekday: 'narrow' })}
        </span>
      ))}
    </span>
  );
}

/** O objetivo na lista: a cor dele inteira, quanto falta e quanto por dia. */
export function GoalCard({ goal, logs, checkins, parent, inside = 0 }: { goal: Goal; logs: readonly RouteLog[]; checkins: GoalCheckin[]; parent?: Goal; inside?: number }) {
  const { t, settings } = useSettings();
  const say = usePaceText();
  const today = todayKey();
  const r = routeOf(goal);
  const look = lookFor(goal.name, r.icon);
  const Icon = look.icon;
  const pace = goalPace(goal, checkins, logs, today);
  const open = isOpenGoal(goal);
  const book = r.kind === 'book' ? currentBook(r) : undefined;
  const text = pace && say(pace, goal.deadline);
  const late = isGoalOverdue(goal, today);
  return (
    <Link to={`/goals/${goal.id}`} style={paint(look)} className={cn('on-grid flex h-full flex-col gap-4 rounded-3xl p-5 text-white transition active:scale-[0.98]', !open && 'opacity-75')}>
      <span className="flex items-start gap-3">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-display text-xl font-bold leading-tight">{goal.name}</span>
          {(parent || inside > 0) && <span className="mt-0.5 block truncate text-sm font-medium">{parent ? t('goals.family.of', { name: shortName(parent.name) }) : t('goals.family.count', { count: inside })}</span>}
          {book && r.books.length > 1 && <span className="mt-0.5 block truncate text-sm">{t('goals.pace.now', { title: book.title })}</span>}
        </span>
        {(goal.status === 'paused' || !open) && (
          <span className="rounded-full bg-surface">
            <StatusBadge status={goal.status} />
          </span>
        )}
        <Icon className="h-9 w-9 shrink-0" aria-hidden />
      </span>
      <span className="mt-auto flex flex-col gap-2.5">
        {pace ? (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{text!.left}</span>
              <span className="shrink-0 text-2xl font-bold tabular">{Math.round((pace.done / Math.max(1, pace.total)) * 100)}%</span>
            </span>
            <PaceBar pace={pace} />
          </>
        ) : (
          <WeekDots days={new Set(logs.map((l) => l.date))} target={r.perWeek} />
        )}
        {(goal.deadline || !pace) && (
          <span className="flex items-center gap-1.5 text-sm font-medium">
            {goal.deadline && <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />}
            {late ? t('goals.overdue', { date: formatDateKey(goal.deadline!, settings.locale) }) : open && text?.need ? text.need : goal.deadline ? t('goals.until', { date: formatDateKey(goal.deadline, settings.locale, { day: 'numeric', month: 'long' }) }) : t('goals.pace.target', { count: r.perWeek })}
          </span>
        )}
      </span>
    </Link>
  );
}

/** No objetivo aberto: as frases do ritmo, as semanas em colunas e os números do que já foi. */
export function GoalRhythm({ goal, logs, checkins }: { goal: Goal; logs: readonly RouteLog[]; checkins: GoalCheckin[] }) {
  const { t, settings } = useSettings();
  const say = usePaceText();
  const today = todayKey();
  const r = routeOf(goal);
  const look = lookFor(goal.name, r.icon);
  const pace = goalPace(goal, checkins, logs, today);
  const time = goalTime(logs, today, settings.weekStartsOn);
  const text = pace && say(pace, goal.deadline);
  const now = startOfWeek(today, settings.weekStartsOn);
  if (!logs.length && !text?.need && !text?.end) return null;
  const facts: Array<[string, string]> = [
    [String(time.days), t('goals.pace.days', { count: time.days })],
    [hoursText(time.minutes / 60), t('goals.pace.time')],
    [String(time.run), t('goals.pace.run', { count: time.run })],
  ];
  const own = { backgroundColor: look.to } satisfies CSSProperties;
  return (
    <section className="flex flex-col gap-5">
      <h2 className="text-xl font-bold text-fg">{t('goals.pace.title')}</h2>
      {text && (text.need || text.end) && (
        <p className="text-balance font-display text-2xl font-bold leading-snug text-fg">
          {[text.need && `${text.left}: ${text.need}`, text.end].filter(Boolean).join('. ')}.
        </p>
      )}
      {logs.length > 0 && (
        <>
          <dl className="grid grid-cols-3 divide-x divide-line">
            {facts.map(([v, l]) => (
              <div key={l} className="flex flex-col-reverse justify-end px-3 first:pl-0">
                <dt className="text-sm leading-tight text-muted">{l}</dt>
                <dd className="whitespace-nowrap text-2xl font-bold tabular text-fg">{v}</dd>
              </div>
            ))}
          </dl>
          <div>
            <p className="mb-2 text-sm text-muted">{t('goals.pace.chart')}</p>
            <Columns color={own.backgroundColor} items={time.weeks.map((w) => ({ key: w.start, value: w.minutes, label: w.start === now ? t('goals.pace.thisWeek') : `${Number(w.start.slice(8))}/${Number(w.start.slice(5, 7))}`, full: formatDateKey(w.start, settings.locale, { day: 'numeric', month: 'long' }), now: w.start === now }))} />
          </div>
        </>
      )}
    </section>
  );
}
