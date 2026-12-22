import { useLiveQuery } from 'dexie-react-hooks';
import { Car, Check, Sun, Timer, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadRouteDay } from '@/data/routeRepo';
import type { DateKey } from '@/domain/dates';
import { DAY_MODES, longTime, type DayMode, type Stop } from '@/domain/route';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { lookFor, paint } from './routeLook';

const LOOK: Record<DayMode, [LucideIcon, string]> = {
  free: [Sun, 'linear-gradient(145deg,#FFC24B,#F0702F)'],
  busy: [Timer, 'linear-gradient(145deg,#8B7BFF,#5B3FE0)'],
  away: [Car, 'linear-gradient(145deg,#38BDF8,#2F6FCC)'],
};

/** "Quanto tempo você tem hoje?" Cada resposta mostra a rota que ela monta, com o nome das paradas. */
export function ModeSheet({ today, mode, chosen, titleOf, onPick, onClose }: { today: DateKey; mode: DayMode; chosen: boolean; titleOf: (s: Stop) => string; onPick: (m: DayMode | null) => void; onClose: () => void }) {
  const { t, settings } = useSettings();
  const routes = useLiveQuery(async () => Promise.all(DAY_MODES.map(async (m) => (await loadRouteDay(today, today, settings.weekStartsOn, m)).stops.filter((s) => !s.done))), [today, settings.weekStartsOn]);
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('today.modeAsk')} description={t('today.modeWhat')} brand>
      <div className="flex flex-col gap-3 pb-4">
        {DAY_MODES.map((m, i) => {
          const [Icon, bg] = LOOK[m];
          const on = mode === m;
          const stops = routes?.[i] ?? [];
          return (
            <button key={m} type="button" aria-pressed={on} onClick={() => onPick(m)} style={{ animationDelay: `${i * 60}ms` }} className={cn('flex animate-fade-up flex-col gap-3 rounded-3xl p-4 text-left ring-2 ring-inset transition active:scale-[0.98]', on ? 'bg-accent/10 ring-accent' : 'bg-surface-2 ring-transparent')}>
              <span className="flex items-center gap-3">
                <span style={{ backgroundImage: bg }} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold leading-tight text-fg">{t(`today.modePick.${m}`)}</span>
                  <span className="block text-sm text-muted">{t(`today.modeHints.${m}`)}</span>
                  {stops.length > 0 && <span className="mt-0.5 block text-sm font-semibold text-accent">{t('today.modeTotal', { count: stops.length, time: longTime(stops.reduce((n, s) => n + s.minutes, 0)) })}</span>}
                </span>
                {on && (
                  <span className="flex h-8 w-8 shrink-0 animate-pop items-center justify-center rounded-full bg-accent text-white">
                    <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </span>
              {stops.length > 0 && (
                <span className="flex flex-col gap-1.5">
                  {stops.slice(0, 5).map((s) => {
                    const look = lookFor(s.title, s.icon);
                    const S = look.icon;
                    return (
                      <span key={s.key} className="flex items-center gap-2.5 text-sm">
                        <span style={paint(look)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white">
                          <S className="h-3.5 w-3.5" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium text-fg">{titleOf(s)}</span>
                        <span className="shrink-0 tabular text-muted">{t('today.minutes', { count: s.minutes })}</span>
                      </span>
                    );
                  })}
                  {stops.length > 5 && <span className="pl-[2.375rem] text-sm text-muted">{t('today.modeMore', { count: stops.length - 5 })}</span>}
                </span>
              )}
            </button>
          );
        })}
        {chosen && (
          <Button variant="ghost" onClick={() => onPick(null)}>
            {t('today.modeAuto')}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
