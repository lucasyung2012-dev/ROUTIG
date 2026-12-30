import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { loadSheets } from '@/data/journalRepo';
import { capitalizeFirst, formatDateKey, type DateKey } from '@/domain/dates';
import { monthDays, type JournalSheet } from '@/domain/journal';
import { dayMoods, MOOD, type MoodId } from '@/domain/moods';
import { LoadingState } from '@/ui/States';
import { cn } from '@/ui/cn';
import { Face } from './ink';
import { Label } from './Label';
import { MoodBars } from './MoodTotals';
import { Found, PageHead } from './pages';

/** A cor do dia: com mais de um humor, um pedaço de cada. */
const fill = (moods: readonly MoodId[]) => (moods.length < 2 ? MOOD[moods[0]!].color : `linear-gradient(135deg, ${moods.map((m, i) => `${MOOD[m].color} ${(i / moods.length) * 100}% ${((i + 1) / moods.length) * 100}%`).join(', ')})`);

/** O ano numa folha: cada dia é um quadradinho, pintado sozinho com o humor que já foi marcado. */
export function YearPage({ year, today, onYear, onDay }: { year: number; today: DateKey; onYear: (y: number) => void; onDay: (d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`), [year]);
  const data = useLiveQuery(() => loadSheets(months.flatMap(monthDays).filter((d) => d <= today), today), [months, today]);
  const [picked, setPicked] = useState<DateKey | null>(null);
  const byDate = useMemo(() => new Map<DateKey, JournalSheet>((data?.days ?? []).map((d) => [d.date, d])), [data]);
  if (!data) return <LoadingState label={t('common.loading')} lines={8} />;
  // Sem escolha, mostra o último dia com humor.
  const day = (picked && byDate.get(picked)) || [...data.days].reverse().find((d) => dayMoods(d.entry).length) || data.days.at(-1);
  const moods = dayMoods(day?.entry);
  const name = (d: DateKey) => capitalizeFirst(formatDateKey(d, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' }));
  const names = (l: readonly MoodId[]) => l.map((m) => t(`journal.moods.${m}`)).join(' + ');
  return (
    <div className="jn-grid min-h-[60dvh]">
      <PageHead title={String(year)} prev={t('journal.prevYear')} next={t('journal.nextYear')} onPrev={year > +data.first.slice(0, 4) ? () => onYear(year - 1) : undefined} onNext={year < +today.slice(0, 4) ? () => onYear(year + 1) : undefined} />
      <div>
        <div>
          {day && (
            <div className="mx-3 flex items-center gap-3 rounded-2xl bg-[var(--jbtn)] p-3" aria-live="polite">
              {moods.length > 0 && <Face moods={moods} className="h-12 w-12 shrink-0" />}
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-lg">{name(day.date)}</span>
                <span className="line-clamp-2 text-[var(--jsoft)]">{[names(moods), day.entry?.phrase].filter(Boolean).join(' · ') || t('journal.yearBlank')}</span>
              </span>
              <button type="button" onClick={() => onDay(day.date)} className="h-11 shrink-0 rounded-full bg-[var(--jpen)] px-4 text-lg text-[var(--paper)] transition active:scale-95">
                {t('journal.yearOpen')}
              </button>
            </div>
          )}
          <div className="mt-3 grid grid-cols-[1.3rem_repeat(12,minmax(0,1fr))] px-3 pb-2">
            <span />
            {months.map((m) => (
              <span key={m} className="pb-1 text-center text-[var(--jsoft)]" aria-hidden>
                {formatDateKey(`${m}-01`, settings.locale, { month: 'narrow' })}
              </span>
            ))}
            {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => [
              <span key={n} className="flex items-center justify-center text-sm leading-none text-[var(--jsoft)]" aria-hidden>
                {n}
              </span>,
              ...months.map((m) => {
                const d = `${m}-${String(n).padStart(2, '0')}`;
                const s = byDate.get(d);
                if (!s) return <span key={d} className="p-[1.5px]">{n <= monthDays(m).length && <i className="block h-[17px] rounded-[5px] border border-dashed border-[var(--jline)] opacity-60" />}</span>;
                const l = dayMoods(s.entry);
                return (
                  <button key={d} type="button" onClick={() => setPicked(d)} aria-label={[name(d), names(l)].filter(Boolean).join('. ')} aria-pressed={d === day?.date} className="p-[1.5px]">
                    <i className={cn('flex h-[17px] items-center justify-center rounded-[5px]', !l.length && 'bg-[var(--jline)]/40', d === day?.date && 'outline outline-2 outline-[var(--jink)]')} style={{ background: l.length ? fill(l) : 'color-mix(in srgb, var(--jline) 45%, var(--paper))' }}>
                      {!l.length && s.count > 0 && <b className="h-1.5 w-1.5 rounded-full bg-[var(--jpen)]" />}
                    </i>
                  </button>
                );
              }),
            ])}
          </div>
          <p className="flex items-center gap-2 px-4 text-[var(--jsoft)]">
            <b className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--jpen)]" />
            {t('journal.yearDot')}
          </p>
        </div>
        <div>
          <MoodBars data={data} title={t('journal.moodYear')} />
          <Label>{t('journal.foundTitle')}</Label>
          <Found days={data.days} />
        </div>
      </div>
    </div>
  );
}
