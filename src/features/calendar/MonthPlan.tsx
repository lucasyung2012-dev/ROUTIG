import { useSettings } from '@/app/SettingsProvider';
import { formatDateKey, monthGrid, todayKey, type DateKey } from '@/domain/dates';
import type { CalendarEvent } from '@/domain/events';
import { isSeason, seasonKind } from '@/domain/seasons';
import { cn } from '@/ui/cn';
import { DayHead, DayRows, itemLook, itemsOn, useSwipe } from './PhoneViews';
import { SEASON_LOOK } from './Seasons';
import type { CalendarItem } from './useCalendarData';

/** O mês no celular: pontinhos no lugar de textos cortados, e o dia escolhido aberto logo abaixo. */
export function MonthPlan({ anchor, selected, items, events, onSelect, onMonth, onOpen, onAdd }: { anchor: DateKey; selected: DateKey; items: CalendarItem[]; events: CalendarEvent[]; onSelect: (d: DateKey) => void; onMonth: (dir: 1 | -1) => void; onOpen: (i: CalendarItem) => void; onAdd: (d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  // Sem as semanas do fim que já são todas do mês seguinte.
  const grid = monthGrid(anchor, settings.weekStartsOn);
  const days = grid.slice(0, 7 * Math.ceil((grid.map((d) => d.slice(0, 7)).lastIndexOf(anchor.slice(0, 7)) + 1) / 7));
  const seasons = events.filter(isSeason);
  const on = (d: DateKey) => itemsOn(items, events, d);
  const swipe = useSwipe(onMonth);

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-3xl bg-surface px-3 pb-2 pt-3 ring-1 ring-line/60" {...swipe}>
        <div className="grid grid-cols-7 pb-1 text-center text-xs font-semibold text-muted" aria-hidden>
          {days.slice(0, 7).map((d) => (
            <span key={d}>{formatDateKey(d, settings.locale, { weekday: 'narrow' })}</span>
          ))}
        </div>
        <div key={anchor.slice(0, 7)} className="grid animate-fade-up grid-cols-7">
          {days.map((d) => {
            const inMonth = d.slice(0, 7) === anchor.slice(0, 7);
            const season = seasons.find((s) => d >= s.start && d <= s.endDate);
            const mine = on(d);
            const dots = [...new Set(mine.map((i) => itemLook(i).from))].slice(0, 4);
            const isSel = d === selected;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onSelect(d)}
                aria-pressed={isSel}
                aria-label={[formatDateKey(d, settings.locale, { dateStyle: 'full' }), season?.title, mine.length ? t('calendar.itemCount', { count: mine.length }) : ''].filter(Boolean).join(', ')}
                className={cn('relative flex h-11 flex-col items-center justify-center', !inMonth && 'opacity-40')}
              >
                {season && <span className={cn('absolute inset-x-0 inset-y-[3px] opacity-20', (d === season.start || d === days[0]) && 'left-0.5 rounded-l-full', (d === season.endDate || d === days.at(-1)) && 'right-0.5 rounded-r-full')} style={{ background: SEASON_LOOK[seasonKind(season)].from }} aria-hidden />}
                <span className={cn('relative -mt-1 flex h-8 w-8 flex-col items-center justify-center rounded-full text-[0.95rem] tabular transition', isSel ? 'animate-pop bg-brand font-bold text-white' : d === today ? 'font-bold text-accent ring-2 ring-accent' : 'font-medium text-fg')}>
                  {Number(d.slice(8))}
                </span>
                <span className="absolute bottom-[5px] flex h-1.5 gap-0.5" aria-hidden>
                  {dots.map((c) => (
                    <i key={c} className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <section key={selected} aria-label={t('calendar.dayOpen')} className="animate-fade-up">
        <DayHead date={selected} onAdd={onAdd} />
        <DayRows items={on(selected)} onOpen={onOpen} />
      </section>
    </div>
  );
}
