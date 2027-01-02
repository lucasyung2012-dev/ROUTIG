import { PenLine } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { cn } from './cn';
import { choosePenOnly, usePenOnly } from './penSeen';

/** O dedo não está riscando: diz isso e libera com um toque. */
export function PenChip({ className, room }: { className?: string; /** Guarda o lugar antes de aparecer: nada pula embaixo da caneta. */ room?: boolean }) {
  const { t } = useSettings();
  const on = usePenOnly();
  if (!on && !room) return null;
  return (
    <button key={String(on)} type="button" aria-hidden={!on || undefined} tabIndex={on ? undefined : -1} onClick={() => choosePenOnly(false)} className={cn('flex h-11 shrink-0 animate-pop items-center gap-2 rounded-2xl bg-accent/10 px-3 text-left transition active:scale-95', !on && 'invisible', className)}>
      <PenLine className="h-4 w-4 text-accent" aria-hidden />
      <span className="flex flex-col whitespace-nowrap leading-tight">
        <span className="text-xs text-muted">{t('penRule.on')}</span>{' '}
        <span className="text-sm font-bold text-accent">{t('penRule.finger')}</span>
      </span>
    </button>
  );
}
