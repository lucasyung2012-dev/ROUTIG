import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from './cn';

/** "Mais…": o que não é do dia a dia fica guardado aqui, a um toque. */
export function More({ title, hint, children, className }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <details className={cn('group/more', className)}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-2xl bg-surface-2 px-4 py-2 font-semibold text-fg transition active:scale-[0.99] [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          {title}
          {hint && <span className="block text-sm font-normal text-muted">{hint}</span>}
        </span>
        <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform duration-300 group-open/more:rotate-180" aria-hidden />
      </summary>
      <div className="mt-4 flex flex-col gap-5">{children}</div>
    </details>
  );
}
