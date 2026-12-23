import { ListEnd } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { laterThan, stays } from '@/domain/shift';
import type { Stop } from '@/domain/route';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { longOf, ShiftList, useShift, type Later } from './ShiftList';

/** Quanto antes ou depois da hora a parada começou, se isso mexe com as próximas. Atraso que cabe no intervalo não pergunta nada. */
export function startGap(stop: Pick<Stop, 'key' | 'at' | 'minutes'>, stops: readonly Stop[], now: number): number {
  if (stop.at === null || stop.at >= 1440) return 0;
  const by = now - stop.at;
  if (Math.abs(by) < 10 || Math.abs(by) > 360) return 0;
  const next = laterThan(stop, stops).filter((s) => s.at! > now && !stays(s.title));
  if (!next.length) return 0;
  return by < 0 || now + stop.minutes > next[0]!.at! ? by : 0;
}

export function StartShift({ title, by, later, onTake, onClose }: { title: string; by: number; later: readonly Later[]; onTake: (also: Array<{ stop: Stop; time: string }>) => void; onClose: () => void }) {
  const { t } = useSettings();
  const shift = useShift(later, by);
  return (
    <Dialog open above onClose={onClose} closeLabel={t('common.close')} title={t(by < 0 ? 'shift.early' : 'shift.late', { time: longOf(Math.abs(by)) })} description={title} size="sm" brand>
      <div className="flex flex-col gap-4 pb-4">
        <div className="rounded-3xl bg-surface-2 p-3">
          <p className="mb-2 px-1 font-semibold text-fg">{t(by < 0 ? 'shift.askEarly' : 'shift.askLate')}</p>
          <ShiftList shift={shift} />
        </div>
        <Button variant="primary" size="lg" className="w-full" disabled={!shift.moving.length} icon={<ListEnd className="h-5 w-5" aria-hidden />} onClick={() => onTake(shift.moving.map((x) => ({ stop: x.stop, time: x.to! })))}>
          {t(by < 0 ? 'shift.doEarly' : 'shift.doLate', { count: shift.moving.length })}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {t('shift.leave')}
        </Button>
      </div>
    </Dialog>
  );
}
