import { useSettings } from '@/app/SettingsProvider';
import type { Built } from '@/domain/town';
import { cn } from '@/ui/cn';

/** O quanto da construção já está de pé. */
export function Growth({ b, light }: { b: Built; light?: boolean }) {
  const { t } = useSettings();
  // Com fim marcado, vale o caminho inteiro; sem fim, quantas partes já subiram.
  const [n, total] = b.total ? [b.n, b.total] : [b.parts, b.full];
  return (
    <div className="flex items-center gap-3">
      <span className={cn('h-3 min-w-0 flex-1 overflow-hidden rounded-full', light ? 'bg-white/30' : 'bg-surface-3')}>
        <span className={cn('block h-full rounded-full transition-[width] duration-700', light ? 'bg-white' : 'bg-success')} style={{ width: `${Math.max(4, Math.min(100, (n / total) * 100))}%` }} />
      </span>
      <span className={cn('shrink-0 text-sm font-bold tabular', light ? 'text-white' : 'text-fg')}>{t('park2d.of', { n, total })}</span>
    </div>
  );
}
