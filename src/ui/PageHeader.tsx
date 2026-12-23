import { createContext, useContext, type ReactNode } from 'react';
import { cn } from './cn';

interface PageHeaderProps {
  eyebrow?: ReactNode;
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** Ligado pelo AppShell na tela inicial de um módulo, no celular: o título encolhe e os botões ficam à vista, numa fila. */
export const HeaderCompact = createContext(false);

export function PageHeader({ eyebrow, title, description, icon, actions, className }: PageHeaderProps) {
  const compact = useContext(HeaderCompact);
  if (compact) return <CompactHeader title={title} actions={actions} className={className} />;
  return (
    <header className={cn('flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between', className)}>
      <div className="flex min-w-0 flex-1 items-start gap-4">
        {icon && <span className="shrink-0 animate-pop [&>svg]:h-14 [&>svg]:w-14 [&>svg]:rounded-2xl [&>svg]:bg-accent [&>svg]:p-3.5 [&>svg]:text-white">{icon}</span>}
        <div className="min-w-0">
          {eyebrow && eyebrow !== title && <div className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-subtle">{eyebrow}</div>}
          <h1 className="text-balance text-2xl font-semibold tracking-tight text-fg sm:text-[1.75rem]">{title}</h1>
          {description && <p className="mt-1.5 hidden max-w-2xl text-[0.9375rem] leading-relaxed text-muted sm:block">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

function CompactHeader({ title, actions, className }: Pick<PageHeaderProps, 'title' | 'actions' | 'className'>) {
  return (
    <header className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-2', className)}>
      <h1 className="min-w-0 truncate text-xl font-bold tracking-tight text-fg">{title}</h1>
      {actions && <div className="flex flex-wrap gap-1.5 [&>a]:h-11 [&>button]:h-11 [&>button]:min-w-11">{actions}</div>}
    </header>
  );
}
