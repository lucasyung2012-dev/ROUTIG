import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import type { JournalMonth } from '@/data/journalRepo';
import { MOOD, moodTotals } from '@/domain/moods';
import { cn } from '@/ui/cn';
import { Face } from './ink';
import { Label } from './Label';
import './journal.css';

/** No mês ou no ano do caderno: uma barra por humor, do que mais apareceu para o que menos. */
export function MoodBars({ data, title }: { data: Pick<JournalMonth, 'days'>; title?: string }) {
  const { t } = useSettings();
  const rows = moodTotals(data.days.map((d) => d.entry));
  if (!rows.length) return null;
  const max = rows[0]!.days;
  return (
    <>
      <Label>{title ?? t('journal.moodMonth')}</Label>
      <ul className="flex flex-col gap-1.5 px-4 pt-1.5">
        {rows.map(({ mood, days }) => (
          <li key={mood} className="flex items-center gap-2.5 text-lg leading-tight">
            <Face moods={[mood]} className="h-8 w-8 shrink-0" />
            <span className="w-[5.2rem] shrink-0">{t(`journal.moods.${mood}`)}</span>
            <span className="min-w-0 flex-1">
              <span className="block h-4 rounded-r-[4px]" style={{ width: `${(days / max) * 100}%`, background: MOOD[mood].color }} />
            </span>
            <span className="w-[4.4rem] shrink-0 whitespace-nowrap text-right">{t('journal.daysOf', { count: days })}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** No mês do calendário: os humores que mais apareceram, numa fileira. Tocar abre o caderno. */
export function MoodStrip({ month, row = false }: { month: string; row?: boolean }) {
  const { t } = useSettings();
  const navigate = useNavigate();
  const days = useLiveQuery(() => getDb().journalDays.where('date').startsWith(month).filter((d) => !d.deletedAt).toArray(), [month]);
  const rows = moodTotals(days ?? []).slice(0, 5);
  if (!rows.length) return null;
  return (
    <section aria-label={t('journal.moodMonth')} className={cn(row && 'min-w-0 flex-1')}>
      <h2 className={cn('font-display text-xl font-bold tracking-tight text-fg', row && 'min-[1080px]:sr-only')}>{t('journal.moodMonth')}</h2>
      <button type="button" onClick={() => navigate('/journal')} className={cn('mt-2 grid w-full grid-cols-5 gap-1 rounded-3xl bg-surface-2 px-2 py-3 text-center transition active:scale-[0.99] sm:max-w-xl', row && 'min-[1080px]:mt-0 min-[1080px]:h-24 min-[1080px]:max-w-none min-[1080px]:items-center min-[1080px]:rounded-2xl min-[1080px]:py-1')}>
        {rows.map(({ mood, days }) => (
          <span key={mood} className="flex min-w-0 flex-col items-center">
            <Face moods={[mood]} className={cn('h-10 w-10', row && 'min-[1080px]:h-8 min-[1080px]:w-8')} />
            <span className="mt-1 w-full truncate text-sm font-semibold text-fg">{t(`journal.moods.${mood}`)}</span>
            <span className="text-sm tabular text-muted">{t('journal.daysOf', { count: days })}</span>
          </span>
        ))}
      </button>
    </section>
  );
}
