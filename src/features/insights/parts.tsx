import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Ellipsis, Lock } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { capitalizeFirst, diffDays, formatDateKey, todayKey, addDays, toDateKey, type DateKey } from '@/domain/dates';
import type { Discovery } from '@/domain/discoveries';
import { goalPace } from '@/domain/goalPace';
import type { Goal, GoalCheckin } from '@/domain/goals';
import { scheduleAt, type Habit, type HabitLog } from '@/domain/habits';
import { series, type Range } from '@/domain/insights';
import { hoursText, sleepHours, type JournalSheet } from '@/domain/journal';
import { dayMoods, MOOD, moodTotals } from '@/domain/moods';
import { longTime, routeOf, shortName, type RouteLog } from '@/domain/route';
import { usePaceText } from '@/features/goals/GoalPace';
import { Face } from '@/features/journal/ink';
import '@/features/journal/journal.css';
import { habitColor, paint, type Look } from '@/features/today/routeLook';
import { cn } from '@/ui/cn';
import { Columns } from '@/ui/Columns';

export function Section({ title, to, children, note }: { title: string; to?: string; children: ReactNode; note?: string }) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        {to ? (
          <Link to={to} className="flex min-h-11 items-center gap-1 text-xl font-bold tracking-tight text-fg">
            <h2>{title}</h2>
            <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
          </Link>
        ) : (
          <h2 className="text-xl font-bold tracking-tight text-fg">{title}</h2>
        )}
        {note && (
          <p className="mt-1 flex items-start gap-1.5 text-sm text-muted">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {note}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

const daysOf = (r: Range) => Array.from({ length: diffDays(r.to, r.from) + 1 }, (_, i) => addDays(r.from, i));

/** O nome embaixo de cada coluna, conforme o tamanho do período. */
export function useDayLabel(range: Range) {
  const { settings } = useSettings();
  const days = diffDays(range.to, range.from) + 1;
  return (d: DateKey, i: number) => {
    if (days <= 7) return capitalizeFirst(formatDateKey(d, settings.locale, { weekday: 'short' }).replace('.', ''));
    // No mês, um número a cada cinco dias: todos juntos viram um borrão.
    if (days <= 31) return Number(d.slice(8)) === 1 || Number(d.slice(8)) % 5 === 0 ? String(Number(d.slice(8))) : '';
    if (days <= 120) return i % 3 ? '' : `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
    return formatDateKey(d, settings.locale, { month: 'narrow' });
  };
}

/* ---------- Descobertas ---------- */

export function Discoveries({ list, days }: { list: Discovery[]; days: number }) {
  const { t, settings } = useSettings();
  const n = (v: number) => v.toLocaleString(settings.locale, { maximumFractionDigits: 1 });
  const say = (d: Discovery): ReactNode => {
    const p: Record<string, string | number> =
      d.kind === 'time'
        ? { thing: d.thing, part: t(`insights.part.${d.part}`), count: d.count, of: d.of }
        : d.kind === 'weekday'
          ? { day: capitalizeFirst(formatDateKey(addDays('2026-11-01', d.day), settings.locale, { weekday: 'long' })), more: n(d.more), usual: n(d.usual) }
          : d.kind === 'mood'
            ? { thing: d.thing }
            : d.kind === 'pair'
              ? { thing: d.thing, other: d.other }
              : d.kind === 'sleepMood'
                ? {}
                : { more: n(d.more), less: n(d.less) };
    const [a, b = '', c = ''] = t(`insights.found.${d.kind}`, p).split('*');
    return (
      <>
        {a}
        <strong className="font-bold text-accent">{b}</strong>
        {c}
      </>
    );
  };
  return (
    <Section title={t('insights.foundTitle')}>
      {list.length ? (
        <>
          <ul className="flex flex-col gap-4">
            {list.map((d) => (
              <li key={d.kind} className="text-pretty text-lg leading-snug text-fg">
                {say(d)}
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">{t('insights.foundFrom', { count: days })}</p>
        </>
      ) : (
        <p className="text-muted">
          {t('insights.noFound')}{' '}
          <Link to="/journal" className="font-semibold text-accent">
            {t('insights.openJournal')}
          </Link>
        </p>
      )}
    </Section>
  );
}

/* ---------- Tempo ---------- */

export function TimeBars({ rows }: { rows: Array<{ key: string; name: string; look: Look | null; minutes: number }> }) {
  const { t } = useSettings();
  if (!rows.length) return null;
  const top = Math.max(...rows.map((r) => r.minutes));
  return (
    <Section title={t('insights.timeTitle')}>
      <ul className="flex flex-col gap-3.5">
        {rows.map(({ key, name, look, minutes }) => {
          const Icon = look?.icon ?? Ellipsis;
          return (
            <li key={key || 'other'} className="flex items-center gap-3">
              <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', look ? 'text-white' : 'bg-surface-3 text-muted')} style={look ? paint(look) : undefined}>
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-semibold text-fg">{name}</span>
                  <span className="shrink-0 tabular text-muted">{longTime(minutes)}</span>
                </span>
                <span className={cn('mt-1 block h-2.5 min-w-1 rounded-r', !look && 'bg-surface-3')} style={{ width: `${(minutes / top) * 100}%`, ...(look ? { backgroundColor: paint(look).backgroundColor } : {}) }} />
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/* ---------- Objetivos ---------- */

const ROAD = 'M4 14C40 2 70 26 106 14S172 2 208 14S274 26 316 14';
/** O caminho do objetivo: pintado até onde a pessoa chegou. */
function Road({ share, color }: { share: number; color: string }) {
  const at = Math.round(Math.max(0, Math.min(1, share)) * 100);
  return (
    <svg viewBox="0 0 320 28" className="mt-1.5 block w-full text-fg" aria-hidden>
      <path d={ROAD} fill="none" className="stroke-surface-3" strokeWidth="9" strokeLinecap="round" />
      {at > 0 && <path d={ROAD} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" pathLength={100} strokeDasharray={`${at} 200`} />}
      <path d={ROAD} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="1 7" strokeLinecap="round" />
    </svg>
  );
}

export function GoalRoads({ goals, logsOf, checkins, lookOf, range }: { goals: Goal[]; logsOf: (g: Goal) => readonly RouteLog[]; checkins: GoalCheckin[]; lookOf: (g: Goal) => Look; range: Range }) {
  const { t, settings } = useSettings();
  const say = usePaceText();
  const today = todayKey();
  if (!goals.length) return null;
  const long = diffDays(range.to, range.from) > 31;
  const rows = goals
    .map((g) => {
      const logs = logsOf(g);
      const inside = logs.filter((l) => l.date >= range.from && l.date <= range.to);
      // No ano, a meta conta só as semanas em que o objetivo já existia.
      const born = [toDateKey(new Date(g.createdAt)), ...logs.map((l) => l.date)].sort()[0]!;
      const from = long && born > range.from ? born : range.from;
      const to = long && today < range.to ? today : range.to;
      const weeks = Math.max(1, Math.round((diffDays(to, from) + 1) / 7));
      return { g, logs, weeks, days: new Set(inside.map((l) => l.date)).size, minutes: inside.reduce((n, l) => n + l.minutes, 0) };
    })
    .sort((a, b) => b.days - a.days);
  return (
    <Section title={t('insights.goalsTitle')} to="/insights?view=goals">
      <ul className="flex flex-col gap-6">
        {rows.map(({ g, logs, weeks, days, minutes }) => {
          const look = lookOf(g);
          const Icon = look.icon;
          const pace = goalPace(g, checkins.filter((c) => c.goalId === g.id), logs, today);
          const target = routeOf(g).perWeek * weeks;
          const text = pace && say(pace, g.deadline);
          const share = pace ? pace.done / Math.max(1, pace.total) : days / Math.max(1, target);
          return (
            <li key={g.id}>
              <Link to={`/goals/${g.id}`} className="block transition active:scale-[0.99]">
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={paint(look)}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-fg">{shortName(g.name)}</span>
                    <span className="block text-sm text-muted">{days ? [t('insights.movedDays', { count: days }), minutes ? longTime(minutes) : ''].filter(Boolean).join(' · ') : t('insights.notMoved')}</span>
                  </span>
                  <span className="shrink-0 text-lg font-bold tabular text-fg">{pace ? `${Math.round(share * 100)}%` : t('insights.ofTarget', { done: days, target: target.toLocaleString(settings.locale) })}</span>
                </span>
                <Road share={share} color={paint(look).backgroundColor} />
                {text && <span className={cn('block text-sm', pace?.fits === false ? 'font-semibold text-warning' : 'text-muted')}>{text.end || [text.left, text.need].filter(Boolean).join(': ')}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/* ---------- Hábitos ---------- */

export function HabitGrid({ rows, logs, range }: { rows: Array<{ habit: Habit; consistency: { met: number; total: number } }>; logs: HabitLog[]; range: Range }) {
  const { t } = useSettings();
  const today = todayKey();
  const days = daysOf(range);
  const label = useDayLabel(range);
  if (!rows.length) return null;
  const small = days.length <= 31;
  return (
    <Section title={t('modules.habits')} to="/insights?view=habits">
      <ul className="flex flex-col gap-4">
        {rows.map(({ habit: h, consistency: c }) => {
          const on = new Set(logs.filter((l) => l.habitId === h.id && !l.deletedAt && l.value > 0).map((l) => l.date));
          const color = habitColor(h);
          return (
            <li key={h.id}>
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-semibold text-fg">{h.name}</span>
                {c.total > 0 && <span className="shrink-0 tabular text-muted">{t(scheduleAt(h, today)?.period === 'week' ? 'insights.weeksRatio' : 'habits.ratio', { met: c.met, total: c.total, count: c.total })}</span>}
              </span>
              {small ? (
                <span className={cn('mt-1.5 grid', days.length <= 7 ? 'gap-1.5' : 'gap-[3px]')} style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} aria-hidden>
                  {days.map((d) => (
                    <span key={d} className={cn(days.length <= 7 ? 'h-7 rounded-lg' : 'aspect-square rounded-[3px]', !on.has(d) && (d > today ? 'ring-1 ring-inset ring-line' : 'bg-surface-3'))} style={on.has(d) ? { backgroundColor: color } : undefined} />
                  ))}
                </span>
              ) : (
                <span className="mt-1.5 block h-3 overflow-hidden rounded bg-surface-3" aria-hidden>
                  <span className="block h-full" style={{ width: `${(c.met / Math.max(1, c.total)) * 100}%`, backgroundColor: color }} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {small && (
        <span className={cn('-mt-2 grid text-center text-xs text-muted', days.length <= 7 ? 'gap-1.5' : 'gap-[3px]')} style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} aria-hidden>
          {days.map((d, i) => (
            <span key={d} className={cn('flex justify-center whitespace-nowrap', d === today && 'font-bold text-fg')}>
              {label(d, i)}
            </span>
          ))}
        </span>
      )}
    </Section>
  );
}

/* ---------- Sono, humor e tela ---------- */

/** Um número por dia; em período longo, a média de cada semana ou mês. */
function Daily({ title, line, points, range, color }: { title: string; line: string; points: Array<{ date: DateKey; value: number }>; range: Range; color: string }) {
  const { settings } = useSettings();
  const label = useDayLabel(range);
  const today = todayKey();
  const sums = series(points, range, settings.weekStartsOn);
  const counts = series(points.map((p) => ({ ...p, value: 1 })), range, settings.weekStartsOn);
  return (
    <div>
      <h3 className="font-semibold text-fg">{title}</h3>
      <p className="text-muted">{line}</p>
      <Columns className="mt-2 h-32" color={color} format={(v) => hoursText(Math.round(v * 60) / 60)} items={sums.map((x, i) => ({ key: x.start, value: counts[i]!.value ? x.value / counts[i]!.value : 0, label: label(x.start, i), full: formatDateKey(x.start, settings.locale), now: x.start === today }))} />
    </div>
  );
}

export function Self({ days, range }: { days: JournalSheet[]; range: Range }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  const points = (of: (d: JournalSheet) => number | null | undefined) => days.flatMap((d) => (of(d) == null ? [] : [{ date: d.date, value: of(d)! }]));
  const slept = points((d) => sleepHours(d.entry));
  const screen = points((d) => d.entry?.screen);
  const moods = moodTotals(days.map((d) => d.entry));
  if (!slept.length && !screen.length && !moods.length) return null;
  const mean = (l: Array<{ value: number }>) => hoursText(Math.round((l.reduce((n, x) => n + x.value, 0) / l.length) * 60) / 60);
  const all = daysOf(range);
  const byDay = new Map(days.map((d) => [d.date, dayMoods(d.entry)]));
  // O mês como no calendário: a primeira carinha cai embaixo do dia da semana dela.
  const lead = (new Date(`${range.from}T12:00`).getDay() - settings.weekStartsOn + 7) % 7;
  return (
    <Section title={t('insights.selfTitle')} note={t('insights.selfNote')}>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {slept.length > 0 && <Daily title={t('insights.sleep')} line={t('insights.sleepLine', { mean: mean(slept), count: slept.filter((x) => x.value >= 8).length, of: slept.length })} points={slept} range={range} color="#6a7cf0" />}
        {moods.length > 0 && (
          <div>
            <h3 className="font-semibold text-fg">{t('insights.mood')}</h3>
            {moods[0]!.days > 1 && <p className="text-muted">{t('insights.moodLine', { mood: t(`journal.moods.${moods[0]!.mood}`), count: moods[0]!.days })}</p>}
            {all.length <= 31 ? (
              <div className="mt-2 grid grid-cols-7 gap-x-1.5 gap-y-2" role="img" aria-label={moods.map((m) => `${t(`journal.moods.${m.mood}`)}: ${t('journal.daysOf', { count: m.days })}`).join('; ')}>
                {all.length > 7 && Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
                {all.map((d) => {
                  const m = byDay.get(d) ?? [];
                  return (
                    <span key={d} className={cn('flex flex-col items-center gap-0.5 text-xs', d === today ? 'font-bold text-fg' : 'text-muted')}>
                      {m.length ? <Face moods={m} className="h-9 w-9" /> : <span className={cn('m-1 h-7 w-7 rounded-lg', d > today ? 'ring-1 ring-inset ring-line' : 'bg-surface-3')} />}
                      {Number(d.slice(8))}
                    </span>
                  );
                })}
              </div>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {moods.map((m) => (
                  <li key={m.mood} className="flex items-center gap-3">
                    <Face moods={[m.mood]} className="h-8 w-8 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block h-3 min-w-1 rounded-r" style={{ width: `${(m.days / moods[0]!.days) * 100}%`, backgroundColor: MOOD[m.mood].color }} />
                    </span>
                    <span className="shrink-0 tabular text-muted">{t('journal.daysOf', { count: m.days })}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {screen.length > 0 && <Daily title={t('insights.screen')} line={t('insights.screenLine', { mean: mean(screen) })} points={screen} range={range} color="#e8609a" />}
      </div>
    </Section>
  );
}
