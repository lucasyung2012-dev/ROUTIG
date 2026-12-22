import { Check, PenLine, Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { SpareGoal } from '@/data/routeRepo';
import { shortName } from '@/domain/route';
import { Dialog } from '@/ui/Dialog';
import { ROUTE_LOOK, lookStyle } from './routeLook';

/** "+ Parada": os objetivos que ficaram de fora hoje, a um toque, ou qualquer outra coisa escrita. */
export function AddStop({ goals, onGoal, onWrite, onClose }: { goals: SpareGoal[]; onGoal: (g: SpareGoal) => void; onWrite: () => void; onClose: () => void }) {
  const { t } = useSettings();
  return (
    <Dialog open brand onClose={onClose} closeLabel={t('common.close')} title={t('today.addTitle')} description={goals.length ? t('today.addHint') : undefined}>
      <div className="flex flex-col gap-2.5 pb-4">
        {goals.map((g, i) => {
          const Icon = (ROUTE_LOOK[g.icon] ?? ROUTE_LOOK.star).icon;
          return (
            <button key={g.id} type="button" onClick={() => onGoal(g)} style={{ animationDelay: `${i * 45}ms` }} className="flex min-h-[4.25rem] animate-fade-up items-center gap-3.5 rounded-3xl bg-surface-2 p-3 text-left transition active:scale-[0.98]">
              <span style={lookStyle(g.icon)} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white">
                <Icon className="h-6 w-6" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug text-fg">{shortName(g.name)}</span>
                <span className="flex items-center gap-1 text-sm text-muted">
                  {g.doneToday && <Check className="h-4 w-4 text-success" aria-hidden />}
                  {g.doneToday ? t('today.addAgain') : t('today.minutes', { count: g.minutes })}
                </span>
              </span>
              <Plus className="h-6 w-6 shrink-0 text-accent" aria-hidden />
            </button>
          );
        })}
        <button type="button" onClick={onWrite} className="flex min-h-[4.25rem] items-center gap-3.5 rounded-3xl p-3 text-left ring-2 ring-inset ring-accent/40 transition active:scale-[0.98]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-white">
            <PenLine className="h-6 w-6" aria-hidden />
          </span>
          <span>
            <span className="block font-semibold text-fg">{t('today.addWrite')}</span>
            <span className="block text-sm text-muted">{t('today.addWriteHint')}</span>
          </span>
        </button>
      </div>
    </Dialog>
  );
}
