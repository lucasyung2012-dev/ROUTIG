import { createContext, useContext, useState, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { cn } from './cn';

interface PageHeaderProps {
  eyebrow?: ReactNode;
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** Ligado pelo AppShell na tela inicial de um módulo, no celular: os botões ficam guardados atrás de um só. */
export const HeaderCompact = createContext(false);

export function PageHeader({ eyebrow, title, description, icon, actions, className }: PageHeaderProps) {
  const compact = useContext(HeaderCompact);
  if (compact) return <CompactHeader title={title} actions={actions} className={className} />;
  return (
    <header className={cn('flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between', className)}>
      <div className="flex min-w-0 flex-1 items-start gap-4">
        {icon && <span className="shrink-0 animate-pop [&>svg]:h-14 [&>svg]:w-14 [&>svg]:rounded-2xl [&>svg]:bg-accent [&>svg]:p-3.5 [&>svg]:text-white">{icon}</span>}
        <div className="min-w-0">
          {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-subtle">{eyebrow}</div>}
          <h1 className="text-balance text-2xl font-semibold tracking-tight text-fg sm:text-[1.75rem]">{title}</h1>
          {description && <p className="mt-1.5 hidden max-w-2xl text-[0.9375rem] leading-relaxed text-muted sm:block">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

function CompactHeader({ title, actions, className }: Pick<PageHeaderProps, 'title' | 'actions' | 'className'>) {
  const { t } = useSettings();
  const [open, setOpen] = useState(false);
  return (
    <header className={className}>
      <div className="flex min-h-11 items-center gap-3">
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold tracking-tight text-fg">{title}</h1>
        {actions && (
          <button type="button" aria-expanded={open} aria-label={t('now.more')} onClick={() => setOpen((o) => !o)} className={cn('flex h-11 w-11 items-center justify-center rounded-full transition active:scale-90', open ? 'bg-accent/15 text-accent' : 'bg-surface-2 text-muted')}>
            <MoreHorizontal className="h-5 w-5" aria-hidden />
          </button>
        )}
      </div>
      {actions && open && <div className="mt-3 flex animate-fade-up flex-wrap gap-2 rounded-3xl bg-surface-2 p-3">{actions}</div>}
    </header>
  );
}
