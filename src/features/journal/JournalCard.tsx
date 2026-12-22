import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import type { DayHabit } from '@/data/routeRepo';
import { addDays, type DateKey } from '@/domain/dates';
import { hoursText, sleepHours } from '@/domain/journal';
import { dayMoods } from '@/domain/moods';
import { habitColor } from '@/features/today/routeLook';
import { Face } from './ink';
import './journal.css';

/** A folha de hoje em miniatura, com a semana em carinhas. Tocar abre o caderno. */
export function JournalCard({ today, evening, habits }: { today: DateKey; evening: boolean; habits: DayHabit[] }) {
  const { t } = useSettings();
  const from = addDays(today, -6);
  const week = useLiveQuery(() => getDb().journalDays.filter((d) => !d.deletedAt && d.date >= from && d.date <= today).toArray(), [from, today]);
  if (!week) return null;
  const now = week.find((d) => d.date === today) ?? null;
  const moods = dayMoods(now);
  const slept = sleepHours(now);
  const text = now?.phrase || now?.feels?.at(-1)?.text || '';
  const close = evening && !moods.length && !now?.phrase;
  return (
    <Link to="/journal" className="jn jn-card relative mt-6 block animate-fade-up rounded-l-lg rounded-r-3xl py-3.5 pl-9 pr-4 transition active:scale-[0.98]">
      <span className="absolute -left-1.5 bottom-3 top-3 w-6 overflow-hidden" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} className="mb-[15px] block h-[7px] rounded-full shadow" style={{ background: 'linear-gradient(#fff, #8c8ca5)' }} />
        ))}
      </span>
      <span className="flex items-center gap-2">
        <span className="flex-1 text-2xl leading-tight">{t(close ? 'journal.closeDay' : 'journal.title')}</span>
        {moods.length ? <Face moods={moods} className="h-10 w-10" /> : <ChevronRight className="h-6 w-6 text-[var(--jsoft)]" aria-hidden />}
      </span>
      <span className={text ? 'mt-1 line-clamp-3 text-lg leading-snug' : 'mt-1 block text-lg leading-snug text-[var(--jpen)]'}>{text || t(close ? 'journal.closeHint' : 'journal.cardAsk')}</span>
      {(habits.length > 0 || slept !== null) && (
        <span className="mt-2.5 flex flex-wrap items-center gap-1.5 text-base text-[var(--jsoft)]">
          {habits.map((h) => (
            <i key={h.id} className="h-[22px] w-[22px] rounded-[5px] border-2" style={{ borderColor: habitColor(h), background: h.done ? habitColor(h) : 'var(--paper)' }} aria-hidden />
          ))}
          <span className="ml-1">{[habits.length ? `${t('journal.ofTotal', { done: habits.filter((h) => h.done).length, total: habits.length })}` : '', slept === null ? '' : t('journal.slept', { time: hoursText(slept) })].filter(Boolean).join(' · ')}</span>
        </span>
      )}
      <span className="mt-3 grid grid-cols-7" aria-label={t('journal.week')} role="img">
        {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
          const m = dayMoods(week.find((x) => x.date === d));
          return (
            <span key={d} className="flex flex-col items-center gap-0.5 text-base leading-none text-[var(--jsoft)]">
              {m.length ? <Face moods={m} className="h-7 w-7" /> : <i className="m-[3px] h-[22px] w-[22px] rounded-md border-[1.6px] border-dashed border-[var(--jline)]" />}
              {+d.slice(8)}
            </span>
          );
        })}
      </span>
    </Link>
  );
}
