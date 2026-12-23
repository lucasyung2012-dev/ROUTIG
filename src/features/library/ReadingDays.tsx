import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { moveDay, redate, readTo } from '@/data/bookRepo';
import { datesOf, type BookState } from '@/domain/books';
import { addDays, capitalizeFirst, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import type { LibraryItem } from '@/domain/library';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { chapterName, unitWords } from './units';

/** Em que dia foi: hoje, ontem, outro ou não lembro. Um toque já guarda. */
function DayChoice({ value, none, onPick }: { value: DateKey | null; none: string; onPick: (d: DateKey | null) => void }) {
  const { t } = useSettings();
  const today = todayKey();
  const yesterday = addDays(today, -1);
  const pill = (on: boolean) => cn('min-h-12 rounded-xl px-3 font-semibold transition active:scale-95', on ? 'bg-accent text-white' : 'bg-surface-2 text-fg');
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t('bookPage.whenAsk')} className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={value === today} onClick={() => onPick(today)} className={pill(value === today)}>
          {t('bookPage.today')}
        </button>
        <button type="button" aria-pressed={value === yesterday} onClick={() => onPick(yesterday)} className={pill(value === yesterday)}>
          {t('bookPage.yesterday')}
        </button>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-fg">
        {t('bookPage.otherDay')}
        <Input type="date" max={today} value={value && value < yesterday ? value : ''} onChange={(e) => e.target.value && e.target.value <= today && onPick(e.target.value)} />
      </label>
      <button type="button" aria-pressed={value === null} onClick={() => onPick(null)} className={pill(value === null)}>
        {none}
      </button>
    </div>
  );
}

function useMove(onClose: () => void) {
  const { t } = useSettings();
  const toast = useToast();
  return async (run: () => Promise<() => Promise<unknown>>, said: string) => {
    onClose();
    try {
      const undo = await run();
      playSfx('tap');
      toast.show(said, 'success', { label: t('today.undo'), run: () => void undo() });
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  };
}

/** Um capítulo já lido: o dia dele, e o caminho de volta para quem marcou sem querer. */
export function ChapterDialog({ item, s, n, onClose }: { item: LibraryItem; s: BookState; n: number; onClose: () => void }) {
  const { t, settings } = useSettings();
  const move = useMove(onClose);
  const words = unitWords(t, s.unit);
  const today = todayKey();
  const date = datesOf(s.log, s.read)[n - 1] ?? null;
  const nameOf = (b: string, c: number) => chapterName(t, b, c, s.unit);
  const when = date === null ? t('bookPage.readBefore') : t('bookPage.readOn', { date: date === today ? t('bookPage.onToday') : date === addDays(today, -1) ? t('bookPage.onYesterday') : t('bookPage.onDay', { date: formatDateKey(date, settings.locale, { day: 'numeric', month: 'long' }) }) });
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} plain size="sm" title={t('bookPage.chapter', { ...words, n })} description={when}>
      <div className="flex flex-col gap-3 pb-4">
        <h3 className="font-bold text-fg">{t('bookPage.whenAsk')}</h3>
        <DayChoice value={date} none={t('bookPage.noDay')} onPick={(d) => (d === date ? onClose() : void move(() => redate(item.id, n, d, nameOf), t('bookPage.moved')))} />
        <Button variant="danger" size="lg" className="mt-2 w-full" onClick={() => void move(() => readTo(item.id, n - 1, nameOf), n > 1 ? t('bookPage.backTo', { ...words, n: n - 1 }) : t('bookPage.backToZero'))}>
          {n < s.read ? t('bookPage.notReadFrom', { from: n, to: s.read }) : t('bookPage.notRead')}
        </Button>
      </div>
    </Dialog>
  );
}

/** Livro por página ou sem divisão: os dias em que a pessoa leu. Tocar muda o dia. */
export function DayList({ item, s }: { item: LibraryItem; s: BookState }) {
  const { t, settings } = useSettings();
  const [day, setDay] = useState<DateKey | null>(null);
  const move = useMove(() => setDay(null));
  const today = todayKey();
  const days = Object.keys(s.log).sort().reverse().slice(0, 14);
  if (!days.length) return null;
  const say = (d: DateKey) => (d === today ? t('bookPage.today') : d === addDays(today, -1) ? t('bookPage.yesterday') : capitalizeFirst(formatDateKey(d, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' })));
  const nameOf = (b: string, c: number) => chapterName(t, b, c, s.unit);
  return (
    <section className="flex flex-col gap-2" aria-labelledby="book-days">
      <h2 id="book-days" className="text-xl font-bold tracking-tight text-fg">
        {t('bookPage.days')}
      </h2>
      <ul className="divide-y divide-line">
        {days.map((d) => (
          <li key={d}>
            <button type="button" onClick={() => setDay(d)} aria-label={t('bookPage.dayMove', { date: say(d) })} className="flex min-h-12 w-full items-center gap-3 text-left">
              <CalendarDays className="h-5 w-5 shrink-0 text-accent" aria-hidden />
              <span className="flex-1 font-medium text-fg">{say(d)}</span>
              {s.unit === 'pages' && <span className="tabular text-muted">{t('bookPage.dayPages', { count: s.log[d]! })}</span>}
            </button>
          </li>
        ))}
      </ul>
      {day && (
        <Dialog open onClose={() => setDay(null)} closeLabel={t('common.close')} plain size="sm" title={t('bookPage.whenAsk')} description={say(day)}>
          <div className="pb-4">
            <DayChoice value={day} none={t(s.unit === 'pages' ? 'bookPage.noDay' : 'bookPage.dayGone')} onPick={(d) => (d === day ? setDay(null) : void move(() => moveDay(item.id, day, d, nameOf), t('bookPage.moved')))} />
          </div>
        </Dialog>
      )}
    </section>
  );
}
