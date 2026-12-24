import { useRef, type ReactNode, type TouchEvent } from 'react';
import { Check, ChevronRight, Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addDays, capitalizeFirst, formatDateKey, startOfWeek, todayKey, type DateKey } from '@/domain/dates';
import { fromMinutes, type CalendarEvent } from '@/domain/events';
import { feastOf } from '@/domain/route';
import { iconFor, plain, type RouteIcon } from '@/domain/routeIcons';
import { isSeason } from '@/domain/seasons';
import { dye, lookFor, paint, type Look } from '@/features/today/routeLook';
import { cn } from '@/ui/cn';
import { DayTimeline } from './DayTimeline';
import type { CalendarItem } from './useCalendarData';

const KIND_ICON: Partial<Record<CalendarItem['kind'], RouteIcon>> = { task: 'task', assessment: 'study', study: 'study', habit: 'habit', sport: 'sport', language: 'language', music: 'music', milestone: 'code', goal: 'star', focus: 'star' };
/** Sinais que o calendário grande põe na frente do nome ("↻ Kumon"): aqui o desenho já diz o que é. */
export const nameOf = (i: CalendarItem) => i.title.replace(/^[↻✎◎◇◆]\s*/, '');

/** O mesmo desenho e a mesma cor da rota. Categoria, disciplina e esporte com cor própria mantêm a deles. */
export function itemLook(i: CalendarItem): Look {
  const name = nameOf(i);
  const look = lookFor(name, i.kind === 'event' ? iconFor(name, 'star') : (KIND_ICON[i.kind] ?? 'star'));
  return i.kind === 'habit' ? look : dye(look, i.color);
}

/** Itens do dia, sem as temporadas: elas já são a faixa colorida. */
export function itemsOn(items: CalendarItem[], events: CalendarEvent[], d: DateKey): CalendarItem[] {
  const seasons = new Set(events.filter(isSeason).map((s) => s.id));
  return items.filter((i) => d >= i.date && d <= i.endDate && (!i.occurrence || !seasons.has(i.occurrence.event.id)));
}

/** Arrastar para o lado muda o período. */
export function useSwipe(onMove: (dir: 1 | -1) => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      from.current = e.touches.length === 1 ? { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY } : null;
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = from.current;
      from.current = null;
      const p = e.changedTouches[0];
      if (!s || !p) return;
      const dx = p.clientX - s.x;
      // Perto da borda, o gesto é o "voltar" do iPhone.
      if (s.x > 28 && s.x < window.innerWidth - 28 && Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(p.clientY - s.y)) onMove(dx < 0 ? 1 : -1);
    },
  };
}

/** As coisas de um dia, uma por linha: hora, desenho e nome. */
export function DayRows({ items, onOpen }: { items: CalendarItem[]; onOpen: (i: CalendarItem) => void }) {
  const { t } = useSettings();
  if (!items.length) return <p className="rounded-2xl bg-surface-2 px-4 py-4 text-center text-muted">{t('calendar.noEvents')}</p>;
  const timed = items.some((i) => !i.allDay);
  return (
    <ul className="divide-y divide-line/50 overflow-hidden rounded-2xl bg-surface ring-1 ring-line/60">
      {items.map((i) => {
        const look = itemLook(i);
        const Icon = look.icon;
        const under = [i.kind === 'event' && !i.allDay ? t('calendar.until', { time: fromMinutes(i.end!) }) : '', i.location].filter(Boolean).join(' · ');
        return (
          <li key={i.key}>
            <button type="button" onClick={() => onOpen(i)} className="flex min-h-[3.25rem] w-full items-center gap-3 px-3 py-1.5 text-left transition active:bg-surface-2">
              {timed && <span className="w-[3.4rem] shrink-0 text-right text-sm font-semibold tabular text-muted">{i.allDay ? <span className="text-xs font-medium">{t('calendar.dayShort')}</span> : `${i.occurrence?.event.approx ? '≈' : ''}${fromMinutes(i.start!)}`}</span>}
              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white', i.done && 'opacity-60')} style={paint(look)}>
                {i.done ? <Check className="h-[18px] w-[18px]" strokeWidth={3} aria-hidden /> : <Icon className="h-[18px] w-[18px]" aria-hidden />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('line-clamp-2 font-semibold leading-snug text-fg', i.done && 'text-muted line-through')}>{nameOf(i)}</span>
                {under && <span className="block truncate text-xs text-muted">{under}</span>}
                {i.conflictWith.length > 0 && <span className="block text-xs leading-snug text-warning">{t('calendar.conflictWith', { titles: i.conflictWith.join(', ') })}</span>}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** O nome do dia, a data comemorativa e o botão de pôr algo nele. */
export function DayHead({ date, onAdd }: { date: DateKey; onAdd: (d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const feast = feastOf(date);
  return (
    <div className="mb-2.5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg font-bold leading-tight tracking-tight text-fg">{date === todayKey() ? t('calendar.today') : capitalizeFirst(formatDateKey(date, settings.locale, { weekday: 'long' }))}</h2>
        <p className="text-sm text-muted">{[formatDateKey(date, settings.locale, { day: 'numeric', month: 'long' }), feast ? t(`today.feasts.${feast}`) : ''].filter(Boolean).join(' · ')}</p>
      </div>
      <button type="button" onClick={() => onAdd(date)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent/10 px-4 font-semibold text-accent transition active:scale-95">
        <Plus className="h-4 w-4" aria-hidden />
        {t('calendar.add')}
      </button>
    </div>
  );
}

interface Props {
  date: DateKey;
  items: CalendarItem[];
  events: CalendarEvent[];
  onOpen: (i: CalendarItem) => void;
  onDay: (d: DateKey) => void;
  onAdd: (d: DateKey) => void;
  onMove: (dir: 1 | -1) => void;
}

/** Um dia: a semana em cima para pular de um para o outro, e a lista curta embaixo. */
export function PhoneDay({ date, items, events, onOpen, onDay, onAdd, onMove, onFree, week }: Props & { onFree: (start: number, title?: string, minutes?: number) => void; /** As coisas da semana inteira, para mostrar quão cheio está cada dia. */ week: CalendarItem[] }) {
  const { t, settings } = useSettings();
  const from = startOfWeek(date, settings.weekStartsOn);
  const today = todayKey();
  /** 10 horas marcadas enchem a barrinha. O que é do dia todo conta meia hora. */
  const load = (d: DateKey) => Math.min(1, itemsOn(week, events, d).reduce((n, i) => n + (i.allDay || i.start === null ? 30 : Math.max(15, i.end! - i.start)), 0) / 600);
  return (
    <div className="flex flex-col gap-4" {...useSwipe(onMove)}>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, n) => addDays(from, n)).map((d) => (
          <button key={d} type="button" onClick={() => onDay(d)} aria-pressed={d === date} aria-label={formatDateKey(d, settings.locale, { dateStyle: 'full' })} className={cn('flex h-16 flex-col items-center justify-center rounded-2xl transition active:scale-95', d === date ? 'bg-brand text-white' : 'bg-surface-2 text-fg', d === today && d !== date && 'ring-2 ring-inset ring-accent')}>
            <span className={cn('text-xs font-medium', d === date ? 'text-white' : 'text-muted')}>{formatDateKey(d, settings.locale, { weekday: 'narrow' })}</span>
            <span className="text-base font-bold leading-tight tabular">{Number(d.slice(8))}</span>
            <span className={cn('mt-1 h-1.5 w-7 overflow-hidden rounded-full', d === date ? 'bg-white/30' : 'bg-surface-3')} aria-hidden>
              <span className={cn('block h-full rounded-full', d === date ? 'bg-white' : 'bg-accent')} style={{ width: `${load(d) * 100}%` }} />
            </span>
          </button>
        ))}
      </div>
      <p className="-mt-2 text-sm text-muted">{t('calendar.load')}</p>
      <section key={date} className="animate-fade-up">
        <DayHead date={date} onAdd={onAdd} />
        <DayTimeline date={date} items={itemsOn(items, events, date)} onOpen={onOpen} onFree={onFree} />
      </section>
    </div>
  );
}

/** A semana inteira numa tela: uma linha por dia. Tocar nela abre o dia. */
export function PhoneWeek({ date, items, events, onDay, onMove }: Omit<Props, 'onOpen' | 'onAdd'>) {
  const { t, settings } = useSettings();
  const from = startOfWeek(date, settings.weekStartsOn);
  const today = todayKey();
  return (
    <ul key={from} className="animate-fade-up divide-y divide-line/50 overflow-hidden rounded-2xl bg-surface ring-1 ring-line/60" {...useSwipe(onMove)}>
      {Array.from({ length: 7 }, (_, n) => addDays(from, n)).map((d) => {
        const list = itemsOn(items, events, d);
        // Quem já anotou "Natal" não precisa ver o nome da data de novo.
        const f = feastOf(d);
        const feast = f && !list.some((i) => plain(nameOf(i)).replace(/-/g, ' ') === plain(t(`today.feasts.${f}`)).replace(/-/g, ' ')) ? f : null;
        const pill = (key: string, body: ReactNode, muted = false) => (
          <span key={key} className={cn('flex max-w-full items-center gap-1.5 rounded-lg bg-surface-2 px-2 py-1 text-[0.8rem] font-medium leading-tight', muted ? 'text-muted' : 'text-fg')}>
            {body}
          </span>
        );
        return (
          <li key={d}>
            <button type="button" onClick={() => onDay(d)} className={cn('flex min-h-[3.75rem] w-full items-center gap-3 px-3 py-2 text-left transition active:bg-surface-2', d === today && 'bg-accent/10')}>
              <span className="flex w-10 shrink-0 flex-col items-center">
                <span className={cn('text-xs font-semibold', d === today ? 'text-accent' : 'text-muted')}>{formatDateKey(d, settings.locale, { weekday: 'short' }).replace('.', '')}</span>
                <span className={cn('text-lg font-bold leading-tight tabular', d === today ? 'text-accent' : 'text-fg')}>{Number(d.slice(8))}</span>
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                {feast && pill('feast', t(`today.feasts.${feast}`), true)}
                {list.slice(0, 3).map((i) =>
                  pill(
                    i.key,
                    <>
                      <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: itemLook(i).from }} aria-hidden />
                      {!i.allDay && <span className="shrink-0 tabular text-muted">{fromMinutes(i.start!)}</span>}
                      <span className={cn('truncate', i.done && 'text-muted line-through')}>{nameOf(i)}</span>
                    </>,
                  ),
                )}
                {list.length > 3 && <span className="px-1 text-[0.8rem] font-semibold text-accent">+{list.length - 3}</span>}
                {!list.length && !feast && <span className="text-sm text-muted">{t('calendar.freeDay')}</span>}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
