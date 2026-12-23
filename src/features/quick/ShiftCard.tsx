import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ListEnd } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadRouteDay } from '@/data/routeRepo';
import { setStopTimes } from '@/data/stopTimeRepo';
import { addDays, type DateKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import { shortName } from '@/domain/route';
import { laterThan, shifted } from '@/domain/shift';
import { findThings, type Act } from '@/domain/talkAct';
import { readActive } from '@/features/focus/activeStop';
import { lookFor, paint } from '@/features/today/routeLook';
import { longOf, named, ShiftList, useShift } from '@/features/today/ShiftList';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { useToast } from '@/ui/toast';

const NUDGES = [-30, -10, 10, 30];

/** "Adia tudo em 50 minutos": mostra a hora nova de cada parada antes de mudar. */
export function ShiftCard({ act, today, before, onClose }: { act: Extract<Act, { type: 'shift' }>; today: DateKey; /** Guarda o resto do que foi dito. */ before: () => Promise<boolean>; onClose: () => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(0);
  const date = act.tomorrow ? addDays(today, 1) : today;
  const day = useLiveQuery(() => loadRouteDay(date, today, settings.weekStartsOn), [date, today, settings.weekStartsOn]);
  const d = new Date();
  const now = act.tomorrow ? 0 : d.getHours() * 60 + d.getMinutes();
  const running = readActive()?.stop.key;
  const open = (day?.stops ?? []).filter((s) => !s.done && s.key !== running && (s.source === 'event' || s.source === 'task'));
  const main = act.q ? findThings(open.map((s) => ({ title: s.title, date, s })), act.q, null)[0]?.s : undefined;
  const by = (act.by ?? (main?.at == null ? 0 : now - main.at)) + more;
  // A parada escolhida pode não ter hora: "daqui a 50 minutos".
  const mainTo = main ? shifted(main.at ?? now, by) : null;
  const timed = laterThan({ key: main?.key ?? '', at: main ? (main.at ?? now) : 0 }, open);
  // Atrasado: o que já passou da hora e não foi feito também anda.
  const later = named(timed.filter((s) => s.at! >= now || (by > 0 && s.at! + by >= now)));
  const shift = useShift(later, by, now, act.alone);
  const all = [...(main && mainTo && by + (main.at === null ? 1 : 0) !== 0 ? [{ stop: main, time: mainTo }] : []), ...shift.moving.map((x) => ({ stop: x.stop, time: x.to! }))];
  if (!day) return null;
  if (act.q ? !main : !timed.length) return <li className="rounded-3xl bg-surface-2 p-4 font-semibold text-fg">{act.q ? t('shift.lost', { name: act.q }) : t('shift.none')}</li>;
  const run = async () => {
    setBusy(true);
    try {
      if (!(await before())) return setBusy(false);
      const undo = await setStopTimes(all, date);
      playSfx('added');
      onClose();
      toast.show(t('shift.done', { count: all.length }), 'success', { label: t('today.undo'), run: () => void undo().catch(() => toast.show(t('today.failed'), 'error')) });
    } catch {
      setBusy(false);
      toast.show(t('today.failed'), 'error');
    }
  };
  const look = main ? lookFor(main.title, main.icon) : null;
  const Icon = look?.icon ?? ListEnd;
  return (
    <li className="flex flex-col gap-3 rounded-3xl bg-surface-2 p-3">
      <span className="flex items-center gap-3">
        <span style={look ? paint(look) : undefined} className="flex h-12 w-12 shrink-0 animate-pop items-center justify-center rounded-2xl bg-accent text-white">
          <Icon className="h-6 w-6" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-lg font-bold leading-tight text-fg">{main ? shortName(main.title) : t(act.tomorrow ? 'shift.tomorrow' : 'shift.rest')}</span>
          <span className="block text-sm text-muted">
            {by !== 0 && t(by > 0 ? 'stop.laterBy' : 'stop.soonerBy', { time: longOf(Math.abs(by)) })}
            {main && mainTo && <> · {main.at !== null && <s>{fromMinutes(main.at)}</s>} <b className="text-fg">{mainTo}</b></>}
          </span>
        </span>
      </span>
      <div role="group" aria-label={t('stop.nudge')} className="flex gap-2">
        {NUDGES.map((n) => (
          <button key={n} type="button" onClick={() => setMore((x) => x + n)} className="min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-xl bg-surface px-1 text-sm font-bold text-fg transition active:scale-95">
            {`${n > 0 ? '+' : '−'}${Math.abs(n)}`}
          </button>
        ))}
      </div>
      {main && shift.next.length > 0 && <p className="px-1 text-sm font-semibold text-fg">{t('stop.thenNext')}</p>}
      <ShiftList shift={shift} />
      <Button variant="primary" size="lg" loading={busy} disabled={!all.length} icon={<ListEnd className="h-5 w-5" aria-hidden />} onClick={() => void run()}>
        {t(by < 0 ? 'shift.doEarly' : 'shift.doLate', { count: all.length })}
      </Button>
    </li>
  );
}
