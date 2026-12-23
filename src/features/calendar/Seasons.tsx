import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarHeart, GraduationCap, PencilLine, Plane, Plus, Sun, Trash2, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { createEvent, inputOf, restoreEvent, softDeleteEvent, updateEvent } from '@/data/eventsRepo';
import { addDays, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { emptyEventInput, type CalendarEvent } from '@/domain/events';
import { DAY_MODES, type DayMode } from '@/domain/route';
import { openSeasons, SEASON_KINDS, SEASON_LOAD, seasonKind, seasonProgress, yearlySuggestions, type SeasonKind } from '@/domain/seasons';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input } from '@/ui/Field';
import { Switch } from '@/ui/Switch';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';

export const SEASON_LOOK: Record<SeasonKind, { icon: LucideIcon; from: string; to: string }> = {
  vacation: { icon: Sun, from: '#F08A24', to: '#D8436F' },
  class: { icon: GraduationCap, from: '#8A5CF6', to: '#5B34C9' },
  exam: { icon: PencilLine, from: '#DB4A86', to: '#96285A' },
  travel: { icon: Plane, from: '#2F8FDB', to: '#2457A8' },
};
const bg = (k: SeasonKind) => ({ backgroundImage: `linear-gradient(135deg, ${SEASON_LOOK[k].from}, ${SEASON_LOOK[k].to})` });

type Draft = { event?: CalendarEvent; kind: SeasonKind; title: string; start: DateKey; endDate: DateKey; load: DayMode; yearly: boolean };

/** Temporadas em andamento e próximas, com a de cada ano esperando confirmação. */
export function Seasons({ events }: { events: CalendarEvent[] }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  const [draft, setDraft] = useState<Draft | null>(null);
  const seasons = openSeasons(events, today).slice(0, 6);
  const suggestions = yearlySuggestions(events, today);
  const done = useLiveQuery(() => getDb().routeLogs.filter((l) => l.kind === 'done' && !l.deletedAt).toArray(), []);
  const short = (d: DateKey) => formatDateKey(d, settings.locale, { day: 'numeric', month: 'short' });
  const blank = (): Draft => ({ kind: 'vacation', title: '', start: today, endDate: addDays(today, 30), load: SEASON_LOAD.vacation, yearly: true });

  return (
    <section aria-label={t('seasons.title')}>
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {suggestions.map((s) => {
          const kind = seasonKind(s.from);
          return (
            <li key={`y-${s.from.id}`} className="w-72 shrink-0 snap-start rounded-3xl bg-accent/10 p-4">
              <p className="font-semibold text-fg">{t('seasons.again', { name: s.from.title })}</p>
              <p className="mt-1 text-sm text-muted">{t('seasons.range', { from: short(s.start), to: short(s.endDate) })}</p>
              <Button size="sm" variant="primary" className="mt-3" onClick={() => setDraft({ kind, title: s.from.title, start: s.start, endDate: s.endDate, load: s.from.load ?? SEASON_LOAD[kind], yearly: true })}>
                {t('seasons.confirm')}
              </Button>
            </li>
          );
        })}
        {seasons.map((e) => {
          const kind = seasonKind(e);
          const p = seasonProgress(e, today);
          const Icon = SEASON_LOOK[kind].icon;
          const stops = (done ?? []).filter((l) => l.date >= e.start && l.date <= e.endDate).length;
          return (
            <li key={e.id} className="shrink-0 snap-start">
              <button
                type="button"
                onClick={() => setDraft({ event: e, kind, title: e.title, start: e.start, endDate: e.endDate, load: e.load ?? SEASON_LOAD[kind], yearly: !!e.yearly })}
                className="relative flex h-24 w-[calc(100vw-6.75rem)] max-w-sm flex-col sm:w-72 justify-between overflow-hidden rounded-2xl px-4 py-3 text-left text-white transition active:scale-[0.97]"
                style={bg(kind)}
              >
                <Icon className={cn('absolute -right-3 -top-3 h-24 w-24 opacity-25', p.state === 'now' && 'animate-float')} aria-hidden />
                <span>
                  <span className="block truncate pr-14 text-lg font-bold leading-tight">{e.title}</span>
                  <span className="block text-sm text-white/90">{t('seasons.range', { from: short(e.start), to: short(e.endDate) })}</span>
                </span>
                <span>
                  <span className="block text-sm font-semibold">
                    {p.state === 'next' ? t('seasons.startsIn', { count: p.left }) : [t('seasons.day', { n: p.day, total: p.total }), stops ? t('seasons.stops', { count: stops }) : ''].filter(Boolean).join(' · ')}
                  </span>
                  <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-black/25">
                    <span className="block h-full rounded-full bg-white transition-[width] duration-700" style={{ width: `${(p.day / p.total) * 100}%` }} />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        <li className="shrink-0 snap-start">
          <button type="button" aria-label={seasons.length || suggestions.length ? t('seasons.new') : undefined} onClick={() => setDraft(blank())} className={cn('flex items-center gap-3 rounded-3xl bg-surface-2 p-4 text-left font-semibold text-fg transition active:scale-[0.97]', seasons.length || suggestions.length ? 'h-24 w-16 justify-center !p-2' : 'w-[calc(100vw-2rem)] sm:w-96')}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent">{seasons.length || suggestions.length ? <Plus className="h-5 w-5" aria-hidden /> : <CalendarHeart className="h-6 w-6" aria-hidden />}</span>
            {!seasons.length && !suggestions.length && (
              <span>
                {t('seasons.emptyTitle')}
                <span className="block text-sm font-normal text-muted">{t('seasons.emptyBody')}</span>
              </span>
            )}
          </button>
        </li>
      </ul>
      {draft && <SeasonDialog initial={draft} onClose={() => setDraft(null)} />}
    </section>
  );
}

function SeasonDialog({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [d, setD] = useState(initial);
  const [error, setError] = useState(false);
  const set = (c: Partial<Draft>) => setD((x) => ({ ...x, ...c }));

  const save = async () => {
    if (!d.start || !d.endDate || d.endDate <= d.start) return setError(true);
    const patch = { title: d.title.trim() || t(`seasons.kinds.${d.kind}`), categoryId: d.kind, allDay: true, start: d.start, endDate: d.endDate, startTime: null, load: d.load, yearly: d.yearly };
    try {
      if (d.event) await updateEvent(d.event.id, { ...inputOf(d.event), ...patch });
      else await createEvent(emptyEventInput({ ...patch, reminders: [] }));
      playSfx('added');
      toast.show(t('seasons.saved', { name: patch.title }));
      onClose();
    } catch (e) {
      toast.show(t(failKey(e)), 'error');
    }
  };
  const remove = async () => {
    const id = d.event!.id;
    await softDeleteEvent(id);
    onClose();
    toast.show(t('seasons.removed', { name: d.event!.title }), 'success', { label: t('today.undo'), run: () => void restoreEvent(id) });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t(d.event ? 'seasons.edit' : 'seasons.create')}
      footer={
        <>
          {d.event && (
            <Button variant="ghost" className="mr-auto" icon={<Trash2 className="h-4 w-4" aria-hidden />} onClick={() => void remove()}>
              {t('seasons.remove')}
            </Button>
          )}
          <Button variant="primary" onClick={() => void save()}>
            {t('seasons.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div role="radiogroup" aria-label={t('seasons.kind')} className="grid grid-cols-4 gap-2">
          {SEASON_KINDS.map((k) => {
            const Icon = SEASON_LOOK[k].icon;
            const on = d.kind === k;
            return (
              <button key={k} type="button" role="radio" aria-checked={on} onClick={() => set({ kind: k, load: SEASON_LOAD[k], yearly: k !== 'travel' })} className={cn('flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold transition active:scale-95', on ? 'text-white' : 'bg-surface-2 text-muted')} style={on ? bg(k) : undefined}>
                <Icon className="h-6 w-6" aria-hidden />
                {t(`seasons.kinds.${k}`)}
              </button>
            );
          })}
        </div>
        <Field label={t('seasons.name')}>{(id) => <Input id={id} value={d.title} maxLength={80} placeholder={t(`seasons.kinds.${d.kind}`)} onChange={(e) => set({ title: e.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('seasons.from')}>{(id) => <Input id={id} type="date" value={d.start} onChange={(e) => (setError(false), set({ start: e.target.value }))} />}</Field>
          <Field label={t('seasons.to')} error={error ? t('seasons.badDates') : undefined}>
            {(id) => <Input id={id} type="date" value={d.endDate} min={d.start} onChange={(e) => (setError(false), set({ endDate: e.target.value }))} />}
          </Field>
        </div>
        <div role="radiogroup" aria-label={t('seasons.rhythm')}>
          <p className="mb-2 text-sm font-medium text-fg">{t('seasons.rhythm')}</p>
          <div className="flex flex-col gap-2">
            {DAY_MODES.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={d.load === m} onClick={() => set({ load: m })} className={cn('rounded-2xl px-4 py-2.5 text-left ring-2 ring-inset transition active:scale-[0.98]', d.load === m ? 'bg-accent/10 ring-accent' : 'bg-surface-2 ring-transparent')}>
                <span className="block font-semibold text-fg">{t(`today.modes.${m}`)}</span>
                <span className="text-sm text-muted">{t(`today.modeHints.${m}`)}</span>
              </button>
            ))}
          </div>
          {d.kind === 'class' && <p className="mt-2 text-sm text-muted">{t('seasons.weekend')}</p>}
        </div>
        <Switch label={t('seasons.yearly')} hint={t('seasons.yearlyHint')} checked={d.yearly} onChange={(yearly) => set({ yearly })} />
      </div>
    </Dialog>
  );
}
