import { useLiveQuery } from 'dexie-react-hooks';
import { FlaskConical, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { loadWeekPlan } from '@/data/historyRepo';
import { weekFacts } from '@/data/planRepo';
import { dueReviews } from '@/data/reviewsRepo';
import { startOfWeek, type DateKey } from '@/domain/dates';
import { factOf, type WeekTry } from '@/domain/weekTry';

/** A mudança que a pessoa topou testar nesta semana, e como está indo. */
export function WeekTryCard({ today }: { today: DateKey }) {
  const { t, settings } = useSettings();
  const week = startOfWeek(today, settings.weekStartsOn);
  const now = useLiveQuery(async () => {
    const x = (await loadWeekPlan()).try;
    return x && x.week === week ? { x, n: factOf(x, await weekFacts(week)) } : null;
  }, [week]);
  if (!now) return null;
  return (
    <section aria-label={t('weekTry.now')} className="mt-4 flex items-center gap-4 rounded-3xl bg-surface p-4 shadow-soft">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-white">
        <FlaskConical className="h-6 w-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-muted">{t('weekTry.now')}</p>
        <p className="font-bold leading-tight text-fg">
          <TryText x={now.x} />
        </p>
        <p className="text-sm tabular text-muted">{t('weekTry.count', { n: now.n, aim: now.x.aim })}</p>
      </div>
    </section>
  );
}

export function TryText({ x }: { x: WeekTry }) {
  const { t } = useSettings();
  return <>{t(`weekTry.kinds.${x.kind}`, { name: x.name ?? '' })}</>;
}

/** Dez minutos do que está quase sendo esquecido. */
export function ReviewCard({ today }: { today: DateKey }) {
  const { t } = useSettings();
  const due = useLiveQuery(() => dueReviews(today), [today]);
  if (!due) return null;
  return (
    <Link to={due.path} className="mt-4 flex items-center gap-4 rounded-3xl bg-surface p-4 shadow-soft text-fg transition active:scale-[0.98]">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1F6FD6] text-white">
        <Layers className="h-6 w-6" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold leading-tight">{t('weekTry.review', { n: Math.min(10, Math.max(3, Math.ceil(due.count / 3))) })}</span>
        <span className="block text-sm text-muted">{t('weekTry.reviewSub', { count: due.count })}</span>
      </span>
    </Link>
  );
}
