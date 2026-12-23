import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import type { JournalMonth } from '@/data/journalRepo';
import { MOOD, moodTotals } from '@/domain/moods';
import { Face } from './ink';
import { Label } from './Label';
import './journal.css';

/** No mês do caderno: uma barra por humor, do que mais apareceu para o que menos. */
export function MoodBars({ data }: { data: JournalMonth }) {
  const { t } = useSettings();
  const rows = moodTotals(data.days.map((d) => d.entry));
  if (!rows.length) return null;
  const max = rows[0]!.days;
  return (
    <>
      <Label>{t('journal.moodMonth')}</Label>
      <ul className="flex flex-col gap-1.5 px-4 pt-1.5">
        {rows.map(({ mood, days }) => (
          <li key={mood} className="flex items-center gap-2.5 text-lg leading-tight">
            <Face moods={[mood]} className="h-8 w-8 shrink-0" />
            <span className="w-[5.2rem] shrink-0">{t(`journal.moods.${mood}`)}</span>
            <span className="min-w-0 flex-1">
              <span className="block h-4 rounded-r-[4px]" style={{ width: `${(days / max) * 100}%`, background: MOOD[mood].color }} />
            </span>
            <span className="w-[4rem] shrink-0 text-right">{t('journal.daysOf', { count: days })}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** No mês do calendário: os humores que mais apareceram, numa fileira. Tocar abre o caderno. */
export function MoodStrip({ month }: { month: string }) {
  const { t } = useSettings();
  const navigate = useNavigate();
  const days = useLiveQuery(() => getDb().journalDays.where('date').startsWith(month).filter((d) => !d.deletedAt).toArray(), [month]);
  const rows = moodTotals(days ?? []).slice(0, 5);
  if (!rows.length) return null;
  return (
    <section aria-label={t('journal.moodMonth')}>
      <h2 className="font-display text-xl font-bold tracking-tight text-fg">{t('journal.moodMonth')}</h2>
      <button type="button" onClick={() => navigate('/journal')} className="mt-2 grid w-full grid-cols-5 gap-1 rounded-3xl bg-surface-2 px-2 py-3 text-center transition active:scale-[0.99] sm:max-w-xl">
        {rows.map(({ mood, days }) => (
          <span key={mood} className="flex min-w-0 flex-col items-center">
            <Face moods={[mood]} className="h-10 w-10" />
            <span className="mt-1 w-full truncate text-sm font-semibold text-fg">{t(`journal.moods.${mood}`)}</span>
            <span className="text-sm tabular text-muted">{t('journal.daysOf', { count: days })}</span>
          </span>
        ))}
      </button>
    </section>
  );
}
