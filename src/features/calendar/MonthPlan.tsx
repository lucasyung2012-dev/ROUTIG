import { useRef } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { capitalizeFirst, formatDateKey, monthGrid, todayKey, type DateKey } from '@/domain/dates';
import { fromMinutes, type CalendarEvent } from '@/domain/events';
import { iconFor, type RouteIcon } from '@/domain/routeIcons';
import { feastOf } from '@/domain/route';
import { isSeason, seasonKind } from '@/domain/seasons';
import { lookFor, paint } from '@/features/today/routeLook';
import { cn } from '@/ui/cn';
import { SEASON_LOOK } from './Seasons';
import { toneLook, type CalendarItem } from './useCalendarData';

const KIND_ICON: Partial<Record<CalendarItem['kind'], RouteIcon>> = { task: 'task', assessment: 'study', study: 'study', habit: 'habit', sport: 'sport', language: 'language', milestone: 'code', goal: 'star', focus: 'star' };

/** O mês no celular: pontinhos no lugar de textos cortados, e o dia escolhido aberto logo abaixo. */
export function MonthPlan({ anchor, selected, items, events, onSelect, onMonth, onOpen, onAdd }: { anchor: DateKey; selected: DateKey; items: CalendarItem[]; events: CalendarEvent[]; onSelect: (d: DateKey) => void; onMonth: (dir: 1 | -1) => void; onOpen: (i: CalendarItem) => void; onAdd: (d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  // Sem as semanas do fim que já são todas do mês seguinte.
  const grid = monthGrid(anchor, settings.weekStartsOn);
  const days = grid.slice(0, 7 * Math.ceil((grid.map((d) => d.slice(0, 7)).lastIndexOf(anchor.slice(0, 7)) + 1) / 7));
  const seasons = events.filter(isSeason);
  const seasonIds = new Set(seasons.map((s) => s.id));
  // A temporada já é a faixa colorida: não vira ponto nem linha.
  const plain = items.filter((i) => !i.occurrence || !seasonIds.has(i.occurrence.event.id));
  const on = (d: DateKey) => plain.filter((i) => d >= i.date && d <= i.endDate);
  const list = on(selected);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const feast = feastOf(selected);

  return (
    <div className="flex flex-col gap-5">
      <div
        className="rounded-3xl bg-surface p-3 ring-1 ring-line/60"
        onTouchStart={(e) => (touch.current = e.touches.length === 1 ? { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY } : null)}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          const p = e.changedTouches[0];
          if (!s || !p) return;
          const dx = p.clientX - s.x;
          if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(p.clientY - s.y)) onMonth(dx < 0 ? 1 : -1);
        }}
      >
        <div className="grid grid-cols-7 pb-1 text-center text-xs font-semibold text-muted" aria-hidden>
          {days.slice(0, 7).map((d) => (
            <span key={d}>{formatDateKey(d, settings.locale, { weekday: 'narrow' })}</span>
          ))}
        </div>
        <div key={anchor.slice(0, 7)} className="grid animate-fade-up grid-cols-7 gap-y-1">
          {days.map((d) => {
            const inMonth = d.slice(0, 7) === anchor.slice(0, 7);
            const season = seasons.find((s) => d >= s.start && d <= s.endDate);
            const mine = on(d);
            const dots = [...new Map(mine.map((i) => [i.color ?? i.tone, i])).values()].slice(0, 3);
            const isSel = d === selected;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onSelect(d)}
                aria-pressed={isSel}
                aria-label={[formatDateKey(d, settings.locale, { dateStyle: 'full' }), season?.title, mine.length ? t('calendar.itemCount', { count: mine.length }) : ''].filter(Boolean).join(', ')}
                className={cn('relative flex h-12 flex-col items-center justify-center', !inMonth && 'opacity-40')}
              >
                {season && <span className={cn('absolute inset-x-0 inset-y-1 opacity-20', (d === season.start || d === days[0]) && 'left-0.5 rounded-l-full', (d === season.endDate || d === days.at(-1)) && 'right-0.5 rounded-r-full')} style={{ background: SEASON_LOOK[seasonKind(season)].from }} aria-hidden />}
                <span className={cn('relative flex h-9 w-9 flex-col items-center justify-center rounded-full text-[0.95rem] tabular transition', isSel ? 'animate-pop bg-brand font-bold text-white' : d === today ? 'font-bold text-accent ring-2 ring-accent' : 'font-medium text-fg')}>
                  {Number(d.slice(8))}
                </span>
                <span className="absolute bottom-0 flex h-1.5 gap-0.5" aria-hidden>
                  {dots.map((i) => {
                    const look = toneLook(i.tone, i.color).dot;
                    return <span key={i.key} className={cn('h-1.5 w-1.5 rounded-full', look.className)} style={look.style} />;
                  })}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <section aria-label={t('calendar.dayOpen')}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-bold tracking-tight text-fg">{selected === today ? t('calendar.today') : capitalizeFirst(formatDateKey(selected, settings.locale, { weekday: 'long' }))}</h2>
            <p className="text-sm text-muted">{[formatDateKey(selected, settings.locale, { day: 'numeric', month: 'long' }), feast ? t(`today.feasts.${feast}`) : ''].filter(Boolean).join(' · ')}</p>
          </div>
          <button type="button" onClick={() => onAdd(selected)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent/10 px-4 font-semibold text-accent transition active:scale-95">
            <Plus className="h-4 w-4" aria-hidden />
            {t('calendar.add')}
          </button>
        </div>
        {list.length === 0 ? (
          <p className="rounded-3xl bg-surface-2 px-4 py-6 text-center text-muted">{t('calendar.noEvents')}</p>
        ) : (
          <ul key={selected} className="flex flex-col gap-2">
            {list.map((i, n) => {
              const icon = i.kind === 'event' ? iconFor(i.title, 'star') : (KIND_ICON[i.kind] ?? 'star');
              const look = lookFor(i.title, icon);
              const Icon = look.icon;
              const when = i.allDay ? t('calendar.allDay') : `${i.occurrence?.event.approx ? '≈ ' : ''}${fromMinutes(i.start!)}${i.kind === 'event' ? ` – ${fromMinutes(i.end!)}` : ''}`;
              return (
                <li key={i.key} className="animate-fade-up" style={{ animationDelay: `${Math.min(n, 6) * 45}ms` }}>
                  <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-3 rounded-3xl bg-surface p-3 text-left ring-1 ring-line/60 transition active:scale-[0.98]">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white" style={paint(look)}>
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('line-clamp-2 font-semibold leading-snug text-fg', i.done && 'text-muted line-through')}>{i.title}</span>
                      <span className="block truncate text-sm text-muted">{[when, i.location].filter(Boolean).join(' · ')}</span>
                      {i.conflictWith.length > 0 && <span className="block text-sm text-warning">{t('calendar.conflictWith', { titles: i.conflictWith.join(', ') })}</span>}
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-subtle" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
