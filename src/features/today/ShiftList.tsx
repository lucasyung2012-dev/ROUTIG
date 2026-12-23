import { useState } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import { fromMinutes } from '@/domain/events';
import { shortName, type Stop } from '@/domain/route';
import { shifted, stays } from '@/domain/shift';
import { cn } from '@/ui/cn';
import { lookFor, paint } from './routeLook';

/** Uma parada que vem depois, com o nome que a rota mostra. */
export interface Later {
  stop: Stop;
  title: string;
}
export const named = (stops: readonly Stop[]): Later[] => stops.map((stop) => ({ stop, title: shortName(stop.title) }));
export interface Moving extends Later {
  to: string | null;
}
export const longOf = (n: number) => (n >= 60 ? `${Math.floor(n / 60)}h${n % 60 ? String(n % 60).padStart(2, '0') : ''}` : `${n} min`);

/** Quais das próximas vão junto. Sem tocar em nada, só fica parado o que é marcado com outra pessoa. Nada vai para antes de `floor`. */
export function useShift(later: readonly Later[], by: number, floor = 0, allStay = false) {
  const [flipped, setFlipped] = useState<string[]>([]);
  const next: Moving[] = by ? later.map((x) => ({ ...x, to: x.stop.at! + by >= floor ? shifted(x.stop.at!, by) : null })) : [];
  const goes = (x: Moving) => x.to !== null && (allStay || stays(x.title)) === flipped.includes(x.stop.key);
  return { next, goes, moving: next.filter(goes), flip: (key: string) => setFlipped((f) => (f.includes(key) ? f.filter((k) => k !== key) : [...f, key])) };
}

/** A hora de antes e a de depois, uma por linha. Um toque leva ou deixa. */
export function ShiftList({ shift }: { shift: ReturnType<typeof useShift> }) {
  const { t } = useSettings();
  return (
    <ul className="flex flex-col gap-1.5">
      {shift.next.map((x) => {
        const on = shift.goes(x);
        const look = lookFor(x.stop.title, x.stop.icon);
        const Icon = look.icon;
        return (
          <li key={x.stop.key}>
            <button type="button" role="switch" aria-checked={on} disabled={x.to === null} onClick={() => shift.flip(x.stop.key)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface px-3 py-2 text-left transition active:scale-[0.98]">
              <span style={paint(look)} className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white', !on && 'opacity-50')}>
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-tight text-fg">{x.title}</span>
              <span className="shrink-0 text-sm tabular-nums">
                {on ? <><s className="text-muted">{fromMinutes(x.stop.at!)}</s> <b className="text-fg">{x.to}</b></> : <span className="text-muted">{t('stop.staysAt', { time: fromMinutes(x.stop.at!) })}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
