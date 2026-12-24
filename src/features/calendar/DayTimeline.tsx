import { Fragment } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from '@/data/db';
import { routeOf } from '@/domain/route';
import { Check, Plus, Sparkles } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { todayKey, type DateKey } from '@/domain/dates';
import { dayRows } from '@/domain/dayGaps';
import { fromMinutes } from '@/domain/events';
import { hoursText } from '@/domain/journal';
import { paint } from '@/features/today/routeLook';
import { cn } from '@/ui/cn';
import { itemLook, nameOf } from './PhoneViews';
import type { CalendarItem } from './useCalendarData';

/** O dia do começo ao fim: cada coisa do tamanho que dura, a hora de agora e os espaços livres para tocar. */
export function DayTimeline({ date, items, onOpen, onFree }: { date: DateKey; items: CalendarItem[]; onOpen: (i: CalendarItem) => void; onFree: (start: number, title?: string, minutes?: number) => void }) {
  const { t } = useSettings();
  const today = todayKey();
  // Ideias para o tempo livre: os objetivos de ritmo que ainda não estão neste dia. Só entra se a pessoa tocar.
  const ideas = (useLiveQuery(async () => (await getDb().goals.filter((g) => !g.deletedAt && g.status === 'active' && !routeOf(g).off && routeOf(g).kind !== 'steps').toArray()).sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)), []) ?? []).filter((g) => !items.some((i) => i.goalId === g.id || nameOf(i) === g.name));
  const clock = new Date();
  const now = clock.getHours() * 60 + clock.getMinutes();
  const whole = items.filter((i) => i.allDay || i.start === null);
  const rows = dayRows(items.filter((i) => !i.allDay), date < today ? { day: [0, 0] } : date === today ? { from: Math.ceil(now / 15) * 15 } : {});
  const gaps = rows.filter((r) => r.type === 'free');
  const idea = (r: (typeof rows)[number]) => ideas[gaps.findIndex((g) => g === r)];
  const nowAt = date !== today ? -1 : rows.findIndex((r) => (r.type === 'free' ? r.end : r.item.end!) > now);
  const time = 'w-12 shrink-0 pt-3 text-right text-sm font-semibold tabular text-muted';
  const line = (
    <li className="flex items-center gap-3 py-0.5" aria-label={t('calendar.now', { time: fromMinutes(now) })}>
      <span className="w-12 shrink-0 text-right text-sm font-bold tabular text-danger">{fromMinutes(now)}</span>
      <span className="h-0.5 flex-1 rounded-full bg-danger" />
    </li>
  );
  return (
    <div className="flex flex-col gap-4">
      {whole.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={t('calendar.allDay')}>
          {whole.map((i) => {
            const look = itemLook(i);
            const Icon = look.icon;
            return (
              <li key={i.key} className="max-w-full">
                <button type="button" onClick={() => onOpen(i)} className={cn('flex min-h-11 max-w-full items-center gap-2 rounded-2xl px-3 py-1.5 text-left text-white transition active:scale-95', i.done && 'opacity-70')} style={paint(look)}>
                  {i.done ? <Check className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden /> : <Icon className="h-4 w-4 shrink-0" aria-hidden />}
                  <span className={cn('line-clamp-2 text-sm font-semibold leading-tight', i.done && 'line-through')}>{nameOf(i)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <ol className="flex flex-col gap-1.5">
        {rows.map((r, n) => (
          <Fragment key={r.type === 'free' ? `free${r.start}` : r.item.key}>
            {n === nowAt && line}
            {r.type === 'free' ? (
              <li className="flex gap-3">
                <span className={time}>{fromMinutes(r.start)}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <button type="button" onClick={() => onFree(r.start)} style={{ minHeight: Math.min(112, 48 + (r.end - r.start) / 6) }} className="flex flex-1 items-center gap-2 rounded-2xl border-2 border-dashed border-line px-4 text-left text-muted transition active:scale-[0.98] active:bg-surface-2">
                  <Plus className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="text-sm font-medium">{t('calendar.free', { time: hoursText((r.end - r.start) / 60) })}</span>
                </button>
                {date >= today && idea(r) && (
                  <button type="button" onClick={() => onFree(r.start, idea(r)!.name, Math.min(routeOf(idea(r)!).minutes, r.end - r.start))} className="flex min-h-11 items-center gap-2 px-4 text-left text-sm font-bold text-accent active:scale-[0.98]">
                    <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="line-clamp-2">{t('calendar.idea', { title: idea(r)!.name, count: Math.min(routeOf(idea(r)!).minutes, r.end - r.start) })}</span>
                  </button>
                )}
                </span>
              </li>
            ) : (
              (() => {
                const i = r.item;
                const look = itemLook(i);
                const Icon = look.icon;
                const long = i.end! - i.start!;
                return (
                  <li className="flex gap-3">
                    <span className={time}>
                      {i.occurrence?.event.approx ? '≈' : ''}
                      {fromMinutes(i.start!)}
                    </span>
                    <button type="button" onClick={() => onOpen(i)} style={{ ...paint(look), minHeight: Math.min(200, 44 + long * 0.55) }} className={cn('flex min-w-0 flex-1 items-start gap-3 rounded-2xl px-4 py-2.5 text-left text-white transition active:scale-[0.98]', r.clash && 'ml-6', (i.done || (date === today && i.end! <= now)) && 'opacity-75 saturate-[.8]')}>
                      {i.done ? <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={3} aria-hidden /> : <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />}
                      <span className="min-w-0 flex-1">
                        <span className={cn('line-clamp-2 font-bold leading-snug', i.done && 'line-through')}>{nameOf(i)}</span>
                        {(i.kind === 'event' || i.location) && <span className="block text-sm">{[i.kind === 'event' ? t('calendar.until', { time: fromMinutes(i.end!) }) : '', i.location].filter(Boolean).join(' · ')}</span>}
                        {i.conflictWith.length > 0 && <span className="block text-sm font-semibold">{t('calendar.conflictWith', { titles: i.conflictWith.join(', ') })}</span>}
                      </span>
                    </button>
                  </li>
                );
              })()
            )}
          </Fragment>
        ))}
        {date === today && nowAt < 0 && line}
      </ol>
      {!rows.length && !whole.length && <p className="text-muted">{t('calendar.noEvents')}</p>}
    </div>
  );
}
