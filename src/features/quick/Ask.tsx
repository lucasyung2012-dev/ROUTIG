import { useEffect, useRef, type ReactNode } from 'react';
import { CalendarClock, CopyX, TriangleAlert } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addDays, capitalizeFirst, formatDateKey, type DateKey } from '@/domain/dates';
import { likelyTimes, type Busy } from '@/domain/clash';
import { shortName } from '@/domain/route';
import { cn } from '@/ui/cn';

export const Chip = ({ children, onClick, label, on }: { children: ReactNode; onClick: () => void; label?: string; /** Quando fica marcado depois do toque. */ on?: boolean }) => (
  <button type="button" onClick={onClick} aria-label={label} aria-pressed={on} className={cn('min-h-11 min-w-0 rounded-xl text-sm font-bold tabular transition active:scale-95', on === undefined ? 'px-1' : 'px-3', on ? 'bg-accent text-white' : 'bg-surface text-fg')}>
    {children}
  </button>
);

/** A frase não disse a hora: um toque responde. Sem resposta, fica aproximado. */
export function AskTime({ title, guess, onPick }: { title: string; guess: string; onPick: (time: string) => void }) {
  const { t } = useSettings();
  return (
    <div role="group" aria-label={t('quickAsk.timeOf', { title })} className="w-full animate-fade-up pr-2">
      <p className="mb-1.5 font-semibold text-fg">{t('quickAsk.time')}</p>
      <div className="grid grid-cols-4 gap-1.5">
        {likelyTimes(guess).map((x) => (
          <Chip key={x} onClick={() => onPick(x)}>
            {x}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** Falta o dia, ou a hora dita já passou hoje. */
export function AskDay({ title, today, past, later, nudge, onPick }: { title: string; today: DateKey; past: string | null; /** A mesma hora, à noite: "às 9" dito à tarde. */ later: string | null; nudge: number; onPick: (date: DateKey, time?: string) => void }) {
  const { t, settings } = useSettings();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (nudge) box.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [nudge]);
  const days = Array.from({ length: past ? 2 : 8 }, (_, i) => addDays(today, i));
  return (
    <div key={nudge} ref={box} role="group" aria-label={t('quickAsk.dayOf', { title })} className={cn('mr-2 w-full rounded-2xl', nudge ? 'animate-shake bg-accent/15 p-3' : 'animate-fade-up')}>
      <p className="mb-1.5 font-semibold text-fg">{past ? t('quickAsk.past', { time: past }) : t('quickAsk.day')}</p>
      <div className={cn('grid gap-1.5', past ? 'grid-cols-2' : 'grid-cols-4')}>
        {days.map((d, i) => (
          <Chip key={d} onClick={() => (past && i === 0 && later ? onPick(d, later) : onPick(d))} label={formatDateKey(d, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' })}>
            {past ? `${t(i ? 'quickAdd.tomorrow' : 'quickAdd.today').replace(/^./, (c) => c.toLocaleUpperCase())}, ${i === 0 && later ? later : past}` : capitalizeFirst(i === 0 ? t('quickAdd.today') : i === 1 ? t('quickAdd.tomorrow') : formatDateKey(d, settings.locale, { weekday: 'short', day: 'numeric' }).replace('.', ''))}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** Dois compromissos na mesma hora, ou o mesmo já marcado. */
export function Clash({ twin, busy, free, more, onFree, onDrop }: { twin?: Busy; busy?: Busy; free?: string | null; more?: boolean; onFree?: (time: string) => void; onDrop?: () => void }) {
  const { t } = useSettings();
  const Icon = twin ? CopyX : TriangleAlert;
  return (
    <div role="status" className="mr-2 flex w-full animate-fade-up flex-wrap items-center gap-x-2.5 gap-y-2 rounded-2xl bg-warning/15 p-3">
      <Icon className="h-5 w-5 shrink-0 text-warning" aria-hidden />
      <p className={cn('min-w-0 flex-1 text-sm font-semibold leading-snug text-fg', more && 'basis-[70%]')}>{twin ? t('quickAsk.twin', { time: twin.time }) : t('quickAsk.clash', { name: shortName(busy!.title), time: busy!.time })}</p>
      {twin && onDrop && (
        <button type="button" onClick={onDrop} className="min-h-11 rounded-xl bg-surface px-3.5 text-sm font-bold text-fg transition active:scale-95">
          {t('quickAsk.drop')}
        </button>
      )}
      {!twin && free && onFree && (
        <button type="button" onClick={() => onFree(free)} className={cn('flex min-h-11 items-center gap-1.5 rounded-xl bg-surface px-3.5 text-sm font-bold text-fg transition active:scale-95', more && 'w-full justify-center')}>
          <CalendarClock className="h-4 w-4 text-accent" aria-hidden />
          {t(more ? 'quickAsk.freeAll' : 'quickAsk.free', { time: free })}
        </button>
      )}
    </div>
  );
}
