import { useState, useRef, type PointerEvent as RPointerEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Clock, CalendarCheck, CalendarOff, Hourglass, ListEnd, Pencil, Repeat, Trash2, Undo2, type LucideIcon } from 'lucide-react';
import { MODULES } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { updateTask } from '@/data/tasksRepo';
import { takesTime, usualOf } from '@/data/stopTimeRepo';
import { clashOf, taskMinutes, type Busy } from '@/domain/clash';
import { fromMinutes, toMinutes } from '@/domain/events';
import { shifted } from '@/domain/shift';
import { isSleep } from '@/domain/night';
import type { Stop } from '@/domain/route';
import { Clash } from '@/features/quick/Ask';
import { TimeBox } from '@/features/quick/DayFacts';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { LengthPills, short } from './LengthPills';
import { lookFor, paint } from './routeLook';
import { longOf, ShiftList, useShift, type Later } from './ShiftList';

/** Onde cada parada fica guardada de verdade: a rota só mostra. */
export const HOME_OF = (s: Stop) => {
  if (s.source === 'goal') return 'goals' as const;
  if (s.source === 'habit') return 'habits' as const;
  if (s.source === 'event') return 'calendar' as const;
  if (s.source === 'study') return s.refId.startsWith('task:') ? ('tasks' as const) : s.refId.startsWith('event:') ? ('calendar' as const) : ('academy' as const);
  return 'tasks' as const;
};

type OnTime = (time: string, always?: boolean, also?: Array<{ stop: Stop; time: string }>) => void;

/** A hora, ali mesmo, e três quadradinhos: hoje não, editar e apagar. Feita, só dá para desmarcar. */
export function StopSheet({ stop, title, busy, later, onTime, onLength, onClose, onSkip, onEdit, onRemove, onUncheck }: { stop: Stop; title: string; busy: readonly Busy[]; later: readonly Later[]; onTime?: OnTime; onLength: (minutes: number) => void; onClose: () => void; onSkip: () => void; onEdit: () => void; onRemove: () => void; onUncheck: () => void }) {
  const { t } = useSettings();
  const look = lookFor(stop.title, stop.icon);
  const Icon = look.icon;
  const home = HOME_OF(stop);
  const Home = MODULES[home].icon;
  const timed = useLiveQuery(() => takesTime(stop), [stop.key]);
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('stop.title')} size="sm" brand>
      <div className="flex flex-col gap-5 pb-4">
        <div style={paint(look)} className="flex items-center gap-4 rounded-3xl p-4 text-white">
          <span className="flex h-16 w-16 shrink-0 animate-pop items-center justify-center rounded-2xl bg-white/20">
            <Icon className="h-8 w-8" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="line-clamp-3 text-xl font-bold leading-tight">{title}</span>
            <span className="mt-1.5 flex items-center gap-1.5 text-sm font-medium">
              <Home className="h-4 w-4 shrink-0" aria-hidden />
              {t('stop.home', { name: t(`modules.${home}`) })}
            </span>
          </span>
        </div>
        {stop.done ? (
          <Square icon={Undo2} label={t('stop.uncheck')} hint={t('stop.uncheckHint')} onClick={onUncheck} />
        ) : (
          <>
            {stop.inside && <Inside stop={stop} />}
            {timed && onTime && <StopTime stop={stop} title={title} busy={busy} later={later} onTime={onTime} />}
            {onTime && (stop.source === 'event' || stop.source === 'task') && !isSleep(stop.title) && <StopLength stop={stop} onLength={onLength} />}
          <div className="grid grid-cols-3 gap-2.5">
            <Square icon={CalendarOff} label={t('stop.skip')} hint={t('stop.skipHint')} onClick={onSkip} />
            <Square icon={Pencil} label={t('stop.edit')} hint={t('stop.editHint')} onClick={onEdit} />
            <Square icon={Trash2} label={t('stop.remove')} hint={t(stop.source === 'study' ? 'stop.removeExam' : 'stop.removeHint')} onClick={onRemove} danger />
          </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** Banho, dente, pijama: dá para marcar um por um, ou concluir a parada de uma vez. */
function Inside({ stop }: { stop: Stop }) {
  const { t } = useSettings();
  const task = useLiveQuery(() => getDb().tasks.get(stop.refId), [stop.refId]);
  const list = task?.checklist ?? stop.inside!;
  return (
    <ul aria-label={t('stop.inside')} className="flex flex-col rounded-3xl bg-surface-2 p-1.5">
      {list.map((c) => (
        <li key={c.id}>
          <button type="button" aria-pressed={c.done} onClick={() => void updateTask(stop.refId, { checklist: list.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)) })} className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-2.5 text-left font-semibold text-fg transition active:scale-[0.98]">
            <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2', c.done ? 'border-transparent bg-brand text-white' : 'border-muted')}>{c.done && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}</span>
            <span className={cn(c.done && 'text-muted line-through')}>{c.text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Quanto a parada leva: é o tempo que o foco vai usar. */
function StopLength({ stop, onLength }: { stop: Stop; onLength: (minutes: number) => void }) {
  const { t } = useSettings();
  const [n, setN] = useState(stop.minutes);
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-surface-2 p-3">
      <div className="flex min-h-8 items-center gap-3 px-1">
        <Hourglass className="h-5 w-5 shrink-0 text-accent" aria-hidden />
        <span className="flex-1 font-semibold text-fg">{t('stop.howLong')}</span>
        <span className="font-bold tabular-nums text-fg">{short(n)}</span>
      </div>
      <LengthPills value={n} onChange={setN} />
      {n !== stop.minutes && (
        <Button variant="primary" size="lg" icon={<Check className="h-5 w-5" />} onClick={() => onLength(n)} className="w-full">
          {t('stop.saveLength', { time: short(n) })}
        </Button>
      )}
    </div>
  );
}

const NUDGES = [-10, 10, 30];

/**
 * A hora da parada: escolhida no relógio ou adiantada e adiada em poucos toques.
 * Se há outras com hora depois dela, o app mostra como ficariam e pergunta se vão junto.
 */
function StopTime({ stop, title, busy, later, onTime }: { stop: Stop; title: string; busy: readonly Busy[]; later: readonly Later[]; onTime: OnTime }) {
  const { t } = useSettings();
  const was = stop.at === null ? '' : fromMinutes(((stop.at % 1440) + 1440) % 1440);
  const [time, setTime] = useState(was);
  const usual = useLiveQuery(() => usualOf(stop), [stop.key]);
  const d = new Date();
  const now = d.getHours() * 60 + d.getMinutes();
  const changed = !!time && time !== was;
  const by = changed && was ? toMinutes(time) - toMinutes(was) : 0;
  const shift = useShift(later, by);
  const { next, moving } = shift;
  const still = busy.filter((b) => !moving.some((m) => m.title === b.title && fromMinutes(m.stop.at!) === b.time));
  const clash = changed && busy[0] ? clashOf({ title: stop.title, date: busy[0].date, time, minutes: stop.source === 'event' ? stop.minutes : taskMinutes(stop.title, stop.source === 'goal' ? stop.minutes : 60) }, still) : null;
  const nudge = (n: number) => {
    const to = shifted(toMinutes(time), n);
    if (to) setTime(to);
  };
  const also = moving.map((x) => ({ stop: x.stop, time: x.to! }));
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-surface-2 p-3 pl-4">
      <div className="flex min-h-11 items-center gap-3">
        <Clock className="h-5 w-5 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block font-semibold text-fg">{t(was ? 'stop.nudge' : 'stop.time')}</span>
          {!!by && <span className="block text-sm text-muted">{t(by > 0 ? 'stop.laterBy' : 'stop.soonerBy', { time: longOf(Math.abs(by)) })}</span>}
        </span>
        <TimeBox label={t('stop.timeOf', { title })} value={time} empty={t('stop.noTime')} onChange={setTime} />
      </div>
      <div role="group" aria-label={t('stop.nudge')} className="flex gap-2 pr-1">
        <Nudge label={t('stop.now')} onClick={() => setTime(fromMinutes(now))} />
        {time && NUDGES.map((n) => <Nudge key={n} label={`${n > 0 ? '+' : '−'}${Math.abs(n)} min`} onClick={() => nudge(n)} />)}
      </div>
      {clash && <Clash busy={clash.with} free={clash.free} onFree={usual || next.length ? setTime : onTime} />}
      {next.length > 0 && (
        <div className="pr-1">
          <p className="mb-1.5 text-sm font-semibold text-fg">{t('stop.thenNext')}</p>
          <ShiftList shift={shift} />
        </div>
      )}
      {changed && usual !== undefined && (also.length > 0 || usual ? (
        <div className="grid grid-cols-2 gap-2.5 pr-1">
          {also.length > 0 && <Pick icon={ListEnd} label={t('stop.withNext')} hint={t('stop.withCount', { count: also.length })} onClick={() => onTime(time, false, also)} />}
          <Pick icon={CalendarCheck} label={also.length ? t('stop.onlyThis') : t('stop.onlyToday')} hint={!usual ? t('stop.restStays') : usual.time ? t('stop.backTo', { time: usual.time }) : t('stop.backNone')} onClick={() => onTime(time)} quiet={also.length > 0} />
          {usual && <Pick icon={Repeat} label={t('stop.always')} hint={t('stop.fromNow')} onClick={() => onTime(time, true)} quiet={also.length > 0} wide={also.length > 0} />}
        </div>
      ) : (
        <Button variant="primary" size="lg" icon={<Check className="h-5 w-5" />} onClick={() => onTime(time)} className="w-full">
          {t(clash ? 'stop.keepTime' : 'stop.saveTime', { time })}
        </Button>
      ))}
    </div>
  );
}

function Nudge({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-xl bg-surface px-1 text-sm font-bold text-fg transition active:scale-95">
      {label}
    </button>
  );
}

function Pick({ icon: Icon, label, hint, onClick, quiet, wide }: { icon: LucideIcon; label: string; hint: string; onClick: () => void; quiet?: boolean; wide?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-3 text-center transition active:scale-95', quiet ? 'bg-surface text-fg' : 'bg-accent text-white', wide ? 'col-span-2 min-h-16' : 'min-h-24')}>
      <Icon className="h-6 w-6" aria-hidden />
      <span className="font-bold leading-tight">{label}</span>
      <span className="text-xs leading-tight">{hint}</span>
    </button>
  );
}

function Square({ icon: Icon, label, hint, onClick, danger }: { icon: LucideIcon; label: string; hint: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex min-h-32 min-w-0 flex-col items-center justify-center gap-2 rounded-3xl px-2 py-3 text-center transition active:scale-95', danger ? 'bg-danger/10 text-danger' : 'bg-surface-2 text-fg')}>
      <span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl text-white', danger ? 'bg-[#D6365A]' : 'bg-accent')}>
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <span className="font-bold leading-tight">{label}</span>
      <span className="text-xs leading-tight text-muted">{hint}</span>
    </button>
  );
}

/** Segurar o dedo numa parada abre as opções; rolar a tela ou soltar antes, não. */
export function useHold(run: (id: string) => void) {
  const timer = useRef(0);
  const from = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const stop = () => window.clearTimeout(timer.current);
  return (id: string) => ({
    onPointerDown: (e: RPointerEvent) => {
      held.current = false;
      from.current = { x: e.clientX, y: e.clientY };
      stop();
      timer.current = window.setTimeout(() => {
        held.current = true;
        navigator.vibrate?.(25);
        run(id);
      }, 480);
    },
    onPointerMove: (e: RPointerEvent) => {
      if (Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 10) stop();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    // O toque que abriu as opções não conta também como "fazer".
    onClickCapture: (e: { preventDefault: () => void; stopPropagation: () => void }) => {
      if (!held.current) return;
      held.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  });
}
