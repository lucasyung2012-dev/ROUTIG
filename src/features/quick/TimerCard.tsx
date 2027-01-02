import { Check, Hourglass, Pause, Play } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { setStopMinutes } from '@/data/stopTimeRepo';
import { formatClock, phaseRemaining } from '@/domain/focus';
import type { Act } from '@/domain/talkAct';
import { readActive, writeActive } from '@/features/focus/activeStop';
import { endFocus } from '@/features/focus/FocusEnd';
import { useFocus, useFocusNow } from '@/features/focus/FocusProvider';
import { short } from '@/features/today/LengthPills';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';

/** "Pausa o foco", "mais 20 minutos de foco": mexe no foco que está correndo. */
export function TimerCard({ act, before, onClose }: { act: Extract<Act, { type: 'timer' }>; before: () => Promise<boolean>; onClose: () => void }) {
  const { t } = useSettings();
  const focus = useFocus();
  // Mantém o "faltam" andando.
  useFocusNow();
  const { timer } = focus;
  if (!timer) return <li className="rounded-3xl bg-surface-2 p-4 font-semibold text-fg">{t('acts.timerNone')}</li>;
  const order = act.order;
  const planned = timer.plannedMin ?? 0;
  const to = order.do === 'more' ? planned + order.minutes : order.do === 'set' ? order.minutes : planned;
  const Icon = order.do === 'pause' ? Pause : order.do === 'resume' ? Play : order.do === 'finish' ? Check : Hourglass;
  const stop = readActive();
  const left = phaseRemaining(timer, Date.now());
  const run = async () => {
    if (!(await before())) return;
    onClose();
    playSfx(order.do === 'pause' ? 'pause' : 'start');
    if (order.do === 'pause') return focus.pause();
    if (order.do === 'resume') return focus.resume();
    if (order.do === 'finish') return endFocus();
    focus.resize(to);
    if (!stop) return;
    writeActive({ ...stop, stop: { ...stop.stop, minutes: to } });
    await setStopMinutes(stop.stop, to).catch(() => undefined);
  };
  return (
    <li className="flex flex-col gap-3 rounded-3xl bg-surface-2 p-3">
      <span className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 animate-pop items-center justify-center rounded-2xl bg-accent text-white">
          <Icon className="h-6 w-6" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-lg font-bold leading-tight text-fg">{stop?.stop.title ?? t('acts.focusFree')}</span>
          <span className="block text-sm text-muted">{left === null ? '' : t('acts.timerLeft', { time: formatClock(left) })}</span>
        </span>
      </span>
      <Button variant="primary" size="lg" icon={<Icon className="h-5 w-5" aria-hidden />} onClick={() => void run()}>
        {order.do === 'more' || order.do === 'set' ? t('acts.timerSet', { time: short(to) }) : t(`acts.timerDo.${order.do}`)}
      </Button>
    </li>
  );
}
