import { useSettings } from '@/app/SettingsProvider';
import { LEVELS } from '@/domain/history';
import { cn } from '@/ui/cn';

/** Quanto falta para o próximo tamanho. */
export function Growth({ count, level, next, light }: { count: number; level: number; next: number | null; light?: boolean }) {
  const { t } = useSettings();
  const from = level ? LEVELS[level - 1]! : 0;
  const pct = next === null ? 100 : Math.round(((count - from) / (next - from)) * 100);
  return (
    <div className="flex items-center gap-3">
      <span className={cn('h-3 min-w-0 flex-1 overflow-hidden rounded-full', light ? 'bg-white/30' : 'bg-surface-3')}>
        <span className={cn('block h-full rounded-full transition-[width] duration-700', light ? 'bg-white' : 'bg-success')} style={{ width: `${Math.max(4, pct)}%` }} />
      </span>
      <span className={cn('shrink-0 text-sm font-bold tabular', light ? 'text-white' : 'text-fg')}>{next === null ? t('park2d.size', { n: level }) : t('park2d.of', { n: count, total: next })}</span>
    </div>
  );
}
