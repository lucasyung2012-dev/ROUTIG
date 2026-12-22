import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { NotebookText } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadJournalDay } from '@/data/journalRepo';
import type { DateKey } from '@/domain/dates';

/** A porta do caderno no Hoje. À noite, ela convida a fechar o dia. */
export function JournalCard({ today, evening }: { today: DateKey; evening: boolean }) {
  const { t } = useSettings();
  const day = useLiveQuery(() => loadJournalDay(today), [today]);
  const written = !!day && (day.mood !== null || !!day.phrase);
  const close = evening && !written;
  return (
    <Link to="/journal" className="mt-5 flex w-full animate-fade-up items-center gap-4 rounded-3xl p-4 text-left text-white transition active:scale-[0.98]" style={{ backgroundImage: close ? 'linear-gradient(140deg, #2B2370, #6A3FC9)' : 'linear-gradient(140deg, #5B3FE0, #3466C8)' }}>
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20">
        <NotebookText className="h-8 w-8" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-lg font-bold leading-tight">{t(close ? 'journal.closeDay' : 'journal.title')}</span>
        <span className="mt-0.5 block text-sm leading-snug">{t(close ? 'journal.closeHint' : written ? 'journal.written' : 'journal.cardHint')}</span>
      </span>
    </Link>
  );
}
