import { useId, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Backpack, CalendarOff, PartyPopper, Plane, Plus, Sofa, Sun, TreePalm, X, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadKnownDays, type KnownDay } from '@/data/knownDayRepo';
import { skipStop } from '@/data/routeRepo';
import { addDays, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import type { DayKind, DayKindId } from '@/domain/dayKind';
import { fromMinutes, toMinutes } from '@/domain/events';
import { fromIdea, readKnown } from '@/domain/knownSaid';
import type { Stop } from '@/domain/route';
import type { QuickItem } from '@/domain/quickParse';
import { TimeBox } from '@/features/quick/DayFacts';
import { lookFor, paint } from '@/features/today/routeLook';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Textarea } from '@/ui/Field';
import { useToast } from '@/ui/toast';

const LOOK: Record<DayKindId, { icon: LucideIcon; color: string }> = {
  travel: { icon: Plane, color: '#2457A8' },
  holiday: { icon: PartyPopper, color: '#B4234F' },
  vacation: { icon: TreePalm, color: '#C2316B' },
  weekend: { icon: Sofa, color: '#13805B' },
  schoolLong: { icon: Backpack, color: '#5B34C9' },
  school: { icon: Backpack, color: '#5B34C9' },
  free: { icon: Sun, color: '#A85B00' },
};
type T = ReturnType<typeof useSettings>['t'];
/** "Natal", "Férias", "Escola até 17:10". */
export function kindName(k: DayKind, t: T): string {
  if (k.id === 'holiday') return k.holiday ? t(`dayKind.holidays.${k.holiday}`) : k.name!;
  if (k.id === 'travel') return k.name ?? t('dayKind.travel');
  if (k.schoolEnd !== null && (k.id === 'school' || k.id === 'schoolLong')) return t('dayKind.school', { time: fromMinutes(k.schoolEnd) });
  return t(`dayKind.${k.id as 'vacation' | 'weekend' | 'free'}`);
}
function kindSub(k: DayKind, t: T): string {
  if (k.id === 'holiday' && k.vacation) return t('dayKind.inVacation');
  if (k.id === 'vacation' && k.weekend) return t('dayKind.onWeekend');
  return t(`dayKind.sub.${k.id}`);
}

/** O que a pessoa contou e ainda não guardou, por ordem de hora. */
export type Draft = QuickItem & { id: string };
let made = 0;
const draftOf = (q: QuickItem): Draft => ({ ...q, id: `d${++made}` });

/** "O que você já sabe?": antes de montar o dia ou a semana, pergunta os compromissos. Nada é gravado aqui. */
export function KnownAsk({ dates, drafts, onDrafts, text, onText }: { dates: readonly DateKey[]; drafts: Draft[]; onDrafts: (d: Draft[]) => void; text: string; onText: (s: string) => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const box = useId();
  const today = todayKey();
  const [picked, setPicked] = useState(dates[0]!);
  const [missed, setMissed] = useState(false);
  const days = useLiveQuery(() => loadKnownDays(dates, settings.weekStartsOn), [dates.join(), settings.weekStartsOn]);
  const day = days?.find((d) => d.date === picked);
  if (!days || !day) return null;
  const look = LOOK[day.kind.id];
  const Icon = look.icon;
  const count = (d: KnownDay) => d.stops.length + drafts.filter((x) => x.date === d.date).length;
  const mine = drafts.filter((x) => x.date === picked || (x.date < picked && x.endDate >= picked)).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
  const add = () => {
    const now = new Date();
    const items = readKnown(text, picked, today, now.getHours() * 60 + now.getMinutes());
    setMissed(!items.length);
    if (!items.length) return;
    onDrafts([...drafts, ...items.map(draftOf)]);
    onText('');
  };
  const change = (id: string, p: Partial<QuickItem>) => onDrafts(drafts.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const cancel = (d: KnownDay) =>
    void Promise.all(d.doubt.map((s) => skipStop(s, d.date))).then(
      (undos) => toast.show(t('knownDay.noSchoolDone'), 'success', { label: t('today.undo'), run: () => void Promise.all(undos.map((u) => u())) }),
      () => toast.show(t('today.failed'), 'error'),
    );
  // Contado sem querer: sai só deste dia, e dá para voltar.
  const drop = (s: Stop, date: DateKey) =>
    void skipStop(s, date).then(
      (undo) => toast.show(t('knownDay.dropped', { title: s.title }), 'success', { label: t('today.undo'), run: () => void undo() }),
      () => toast.show(t('today.failed'), 'error'),
    );
  const dayName = (d: DateKey) => (d === today ? t('tasks.due.today') : d === addDays(today, 1) ? t('knownDay.tomorrow') : formatDateKey(d, settings.locale, { weekday: 'long' }));

  return (
    <div className="flex flex-col gap-4">
      {dates.length > 1 && (
        <div role="group" aria-label={t('knownDay.days')} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${dates.length}, minmax(0, 1fr))` }}>
          {days.map((d) => {
            const on = d.date === picked;
            const DayIcon = LOOK[d.kind.id].icon;
            return (
              <button key={d.date} type="button" aria-pressed={on} onClick={() => setPicked(d.date)} aria-label={`${formatDateKey(d.date, settings.locale, { weekday: 'long', day: 'numeric' })}: ${kindName(d.kind, t)}`} className={cn('relative flex min-h-[4.75rem] flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold transition active:scale-95', on ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
                {formatDateKey(d.date, settings.locale, { weekday: 'narrow' })}
                <DayIcon className="h-5 w-5" aria-hidden />
                <span className="tabular">{Number(d.date.slice(8))}</span>
                {count(d) > 0 && <span className={cn('absolute -right-1 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold tabular ring-2 ring-bg', on ? 'bg-white text-[#4A22C4]' : 'bg-accent text-white')}>{count(d)}</span>}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-3 rounded-3xl p-4 text-white" style={{ backgroundColor: look.color }}>
        <Icon className="h-9 w-9 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="text-lg font-bold leading-tight">
            <span className="inline-block first-letter:uppercase">{dayName(picked)}</span>: {kindName(day.kind, t)}
          </p>
          <p className="text-sm">{kindSub(day.kind, t)}</p>
        </div>
      </div>

      {day.doubt.length > 0 && (
        <div className="rounded-3xl bg-surface-2 p-4">
          <p className="font-semibold text-fg">{t('knownDay.schoolAsk')}</p>
          <Button className="mt-3 w-full" icon={<CalendarOff className="h-4 w-4" aria-hidden />} onClick={() => cancel(day)}>
            {t('knownDay.noSchool')}
          </Button>
        </div>
      )}

      {day.stops.length + mine.length > 0 && (
        <ul aria-label={t('knownDay.already')} className="flex flex-col divide-y divide-line/60 overflow-hidden rounded-3xl bg-surface-2">
          {day.stops.map((s) => {
            const l = lookFor(s.title, s.icon);
            const I = l.icon;
            return (
              <li key={s.key} className="flex min-h-14 items-center gap-3 px-3 py-2">
                <span style={paint(l)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white">
                  <I className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1 font-semibold leading-snug text-fg">
                  {s.title}
                  <span className="block text-sm font-normal tabular text-muted">{s.minutes ? t('today.span', { from: fromMinutes(s.at! % 1440), to: fromMinutes((s.at! + s.minutes) % 1440) }) : fromMinutes(s.at! % 1440)}</span>
                </span>
                <button type="button" onClick={() => drop(s, day.date)} aria-label={t('plan.remove', { title: s.title })} className="flex h-11 w-9 shrink-0 items-center justify-center text-muted transition active:scale-90">
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </li>
            );
          })}
          {mine.map((x) => {
            const l = lookFor(x.title, x.icon);
            const I = l.icon;
            return (
              <li key={x.id} className="flex animate-fade-up items-center gap-3 py-2 pl-3 pr-1">
                <span style={paint(l)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white">
                  <I className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug text-fg">{x.title}</p>
                  {x.kind !== 'span' && (
                    <p className="mt-1 flex items-center gap-1 text-sm text-muted">
                      <TimeBox label={t('dayTalk.startOf', { title: x.title })} value={x.time ?? ''} empty={t('dayTalk.addTime')} onChange={(time) => change(x.id, { time, kind: 'event', approx: false })} />
                      {x.time && (
                        <>
                          –<TimeBox label={t('dayTalk.endOf', { title: x.title })} value={fromMinutes((toMinutes(x.time) + x.durationMin) % 1440)} onChange={(end) => change(x.id, { durationMin: (toMinutes(end) - toMinutes(x.time!) + 1440) % 1440 || x.durationMin, ends: true })} />
                        </>
                      )}
                      {x.repeat.length > 0 && <span className="pl-1">{t('knownDay.weekly')}</span>}
                    </p>
                  )}
                </div>
                <button type="button" onClick={() => onDrafts(drafts.filter((y) => y.id !== x.id))} aria-label={t('plan.remove', { title: x.title })} className="flex h-11 w-11 shrink-0 items-center justify-center text-muted transition active:scale-90">
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div>
        <label htmlFor={box} className="font-semibold text-fg">
          {t(day.stops.length + mine.length ? 'knownDay.askMore' : 'knownDay.ask')}
        </label>
        <Textarea id={box} rows={2} className="mt-2" value={text} onChange={(e) => (onText(e.target.value), setMissed(false))} placeholder={t(dates.length > 1 ? 'knownDay.phWeek' : 'knownDay.ph')} />
        {missed && <p className="mt-1 text-sm text-muted">{t('knownDay.missed')}</p>}
        {text.trim() && (
          <Button className="mt-2 w-full" icon={<Plus className="h-4 w-4" aria-hidden />} onClick={add}>
            {t('knownDay.add')}
          </Button>
        )}
        <ul aria-label={t('knownDay.ideas')} className="mt-3 flex flex-wrap gap-2">
          {day.ideas.filter((x) => ![...mine, ...day.stops].some((m) => m.title.toLowerCase().includes(x.title.toLowerCase()))).map((x) => {
            const I = lookFor(x.title, 'star').icon;
            return (
              <li key={x.title}>
                <button type="button" onClick={() => onDrafts([...drafts, draftOf(fromIdea(x, picked, today))])} className="flex min-h-11 items-center gap-2 rounded-full bg-surface-2 px-4 font-semibold text-fg transition active:scale-95">
                  <I className="h-4 w-4 text-accent" aria-hidden />
                  {x.title}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** O que ficou escrito e não foi somado também entra: ninguém perde o que digitou. */
export function withText(drafts: readonly Draft[], text: string, date: DateKey): QuickItem[] {
  const now = new Date();
  return [...drafts.map(({ id: _, ...q }) => q), ...(text.trim() ? readKnown(text, date, todayKey(), now.getHours() * 60 + now.getMinutes()) : [])];
}
