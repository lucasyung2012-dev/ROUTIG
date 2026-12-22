import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Moon, Trophy } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { countedDays } from '@/data/routeRepo';
import { addDays, capitalizeFirst, formatDateKey, startOfWeek, type DateKey } from '@/domain/dates';
import { bestStreak, computeStreak, MARKS, nextMark, type Streak } from '@/domain/route';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { WeekDots } from './Celebrate';
import { FlameArt } from './FlameArt';

/** A sequência de perto: a chama, o próximo marco e o mês com os dias acesos. */
export function StreakSheet({ streak, today, onClose }: { streak: Streak; today: DateKey; onClose: () => void }) {
  const { t, settings } = useSettings();
  const days = useLiveQuery(() => countedDays(today), [today]);
  const best = useMemo(() => (days ? Math.max(streak.days, bestStreak(days, settings.weekStartsOn)) : streak.days), [days, streak.days, settings.weekStartsOn]);
  const mark = nextMark(streak.days);
  const from = [...MARKS].reverse().find((m) => m <= streak.days) ?? 0;
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('today.streak.title')} size="sm" brand>
      <div className="flex flex-col gap-4 pb-4">
        <section className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(165deg,#2A1A80,#7B3FF6_55%,#EE4B7A)] px-5 pb-5 pt-4 text-white">
          <span aria-hidden className="absolute left-24 top-20 h-[60rem] w-[60rem] -translate-x-1/2 -translate-y-1/2">
            <span className="block h-full w-full animate-spinslow bg-[repeating-conic-gradient(rgb(255_255_255/0.06)_0_12deg,transparent_12deg_24deg)]" />
          </span>
          <div className="relative flex items-center gap-4">
            <FlameArt days={streak.days} awake={streak.todayCounts} className="h-32 w-28 shrink-0 animate-pop" />
            <div className="min-w-0">
              <p className="text-6xl font-extrabold leading-none tracking-tight tabular">{streak.days}</p>
              <p className="mt-1 text-lg font-bold leading-tight">{t('today.streak.inRow', { count: streak.days })}</p>
              <p className="mt-1.5 text-sm leading-snug text-white/90">{t(streak.todayCounts ? 'today.streak.lit' : 'today.streak.sleepy')}</p>
            </div>
          </div>
          <div className="relative mt-5">
            <WeekDots streak={streak} light />
          </div>
        </section>

        <section className="rounded-3xl bg-surface-2 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-bold text-fg">{t('today.streak.next', { n: mark })}</h3>
            <span className="shrink-0 text-sm font-semibold text-muted">{t('today.streak.left', { count: mark - streak.days })}</span>
          </div>
          <div className="mt-2.5 h-3.5 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full rounded-full bg-gradient-to-r from-[#FFC24B] to-[#EE4B7A] transition-[width] duration-700" style={{ width: `${Math.max(5, ((streak.days - from) / (mark - from)) * 100)}%` }} />
          </div>
          <ul className="mt-4 grid grid-cols-4 gap-2" aria-label={t('today.streak.marks')}>
            {MARKS.map((m) => {
              const on = best >= m;
              return (
                <li key={m} className="flex flex-col items-center gap-1" aria-label={t(on ? 'today.streak.markOn' : 'today.streak.markOff', { n: m })}>
                  <span aria-hidden className={cn('flex h-14 w-14 items-center justify-center rounded-full text-lg font-extrabold tabular', on ? 'bg-[linear-gradient(145deg,#FFD36B,#F0700F)] text-[#3B1500] ring-4 ring-[#FFC24B]/30' : 'border-2 border-dashed border-line bg-surface text-muted')}>
                    {m}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="grid grid-cols-2 gap-3">
          <Stat icon={<Trophy className="h-6 w-6" aria-hidden />} value={best} label={t('today.streak.best')} />
          <section className="flex flex-col justify-center rounded-3xl bg-surface-2 p-4">
            <span className="flex gap-1.5" aria-hidden>
              {[0, 1].map((i) => (
                <span key={i} className={cn('flex h-9 w-9 items-center justify-center rounded-full', i < streak.rests ? 'bg-accent text-white' : 'border-2 border-dashed border-line text-muted')}>
                  <Moon className={cn('h-4 w-4', i < streak.rests && 'fill-current')} />
                </span>
              ))}
            </span>
            <span className="mt-2 text-sm font-semibold leading-tight text-fg">{t('today.streak.off', { count: streak.rests })}</span>
          </section>
        </div>

        {days && <Month days={days} today={today} />}
        <p className="text-sm leading-relaxed text-muted">
          {t('today.streak.body')} {streak.rests > 0 ? t('today.streak.rests', { count: streak.rests }) : t('today.streak.noRests')}
        </p>
      </div>
    </Dialog>
  );
}

function Stat({ icon, value, label }: { icon: JSX.Element; value: number; label: string }) {
  return (
    <section className="rounded-3xl bg-surface-2 p-4">
      <span className="flex items-center gap-2 text-3xl font-extrabold tabular text-fg">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(145deg,#FFD36B,#F0700F)] text-[#3B1500] [&>svg]:h-5 [&>svg]:w-5">{icon}</span>
        {value}
      </span>
      <span className="mt-2 block text-sm font-semibold leading-tight text-fg">{label}</span>
    </section>
  );
}

/** O mês: dias feitos acesos e ligados uns aos outros, folgas com a lua. */
function Month({ days, today }: { days: ReadonlySet<DateKey>; today: DateKey }) {
  const { t, settings } = useSettings();
  const [month, setMonth] = useState(today.slice(0, 7));
  const rested = useMemo(() => new Set(computeStreak(days, today, settings.weekStartsOn).rested), [days, today, settings.weekStartsOn]);
  const first = `${month}-01`;
  const start = startOfWeek(first, settings.weekStartsOn);
  const last = addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter((d) => d <= addDays(startOfWeek(last, settings.weekStartsOn), 6));
  const count = [...days].filter((d) => d.startsWith(month)).length;
  const arrow = 'flex h-11 w-11 items-center justify-center rounded-full bg-surface text-fg transition active:scale-90 disabled:opacity-35';
  const lit = (d: DateKey) => d.startsWith(month) && (days.has(d) || rested.has(d));
  return (
    <section className="rounded-3xl bg-surface-2 p-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label={t('today.streak.prev')} className={arrow} onClick={() => setMonth(addDays(first, -1).slice(0, 7))}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <div className="text-center" role="status">
          <h3 className="font-bold text-fg">{capitalizeFirst(formatDateKey(first, settings.locale, { month: 'long', year: 'numeric' }))}</h3>
          <p className="text-sm text-muted">{t('today.streak.inMonth', { count })}</p>
        </div>
        <button type="button" aria-label={t('today.streak.following')} className={arrow} disabled={month >= today.slice(0, 7)} onClick={() => setMonth(addDays(last, 1).slice(0, 7))}>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-7 text-center text-xs font-semibold text-muted" aria-hidden>
        {cells.slice(0, 7).map((d) => (
          <span key={d}>{formatDateKey(d, settings.locale, { weekday: 'narrow' })}</span>
        ))}
      </div>
      <ul className="mt-1.5 grid grid-cols-7 gap-y-1.5">
        {cells.map((d, i) => {
          if (!d.startsWith(month)) return <li key={d} aria-hidden />;
          const on = days.has(d);
          const rest = !on && rested.has(d);
          const left = lit(d) && i % 7 > 0 && lit(addDays(d, -1));
          const right = lit(d) && i % 7 < 6 && lit(addDays(d, 1));
          return (
            <li key={d} className="relative flex h-10 items-center justify-center" aria-label={`${formatDateKey(d, settings.locale, { day: 'numeric', month: 'long' })}: ${t(`today.streak.state.${on ? 'done' : rest ? 'rest' : d === today ? 'today' : d > today ? 'future' : 'none'}`)}`}>
              {(left || right) && <span aria-hidden className={cn('absolute inset-y-1 bg-[#F0700F]/25', left ? 'left-0' : 'left-1/2', right ? 'right-0' : 'right-1/2')} />}
              <span aria-hidden className={cn('relative flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold tabular', on ? 'bg-[linear-gradient(145deg,#FFC24B,#F0700F)] text-[#3B1500]' : rest ? 'bg-accent text-white' : d > today ? 'text-subtle' : 'text-muted', d === today && 'ring-2 ring-[#EE4B7A] ring-offset-2 ring-offset-surface-2')}>
                {rest ? <Moon className="h-4 w-4 fill-current" /> : Number(d.slice(8))}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex items-center justify-center gap-4 text-xs font-medium text-muted" aria-hidden>
        <span className="flex items-center gap-1.5">
          <Flame className="h-4 w-4 fill-[#FFC24B] text-[#F0700F]" />
          {t('today.streak.state.done')}
        </span>
        <span className="flex items-center gap-1.5">
          <Moon className="h-4 w-4 fill-accent text-accent" />
          {t('today.streak.state.rest')}
        </span>
      </p>
    </section>
  );
}
