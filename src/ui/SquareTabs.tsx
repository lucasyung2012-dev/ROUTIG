import { useId, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';

export interface SquareTab<T extends string = string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  /** Já tem algo preenchido ali. */
  filled?: boolean;
  body: ReactNode;
}

/** Partes de uma tela ou de um formulário em quadradinhos: uma sempre aberta, as outras a um toque. */
export function SquareTabs<T extends string>({ label, tabs, initial, className }: { label: string; tabs: Array<SquareTab<T> | false | null | undefined>; initial?: T; className?: string }) {
  const id = useId();
  const list = tabs.filter((x): x is SquareTab<T> => !!x);
  const [picked, setPicked] = useState<T | undefined>(initial);
  const value = list.some((x) => x.id === picked) ? picked : list[0]?.id;
  const move = (d: number) => {
    const next = list[(list.findIndex((x) => x.id === value) + d + list.length) % list.length]!;
    setPicked(next.id);
    document.getElementById(`${id}-${next.id}`)?.focus();
  };
  return (
    <div className={cn('flex min-w-0 flex-col gap-5', className)}>
      <div role="tablist" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${list.length === 5 ? 3 : Math.min(list.length, 4)}, minmax(0, 1fr))` }} onKeyDown={(e) => (e.key === 'ArrowRight' ? move(1) : e.key === 'ArrowLeft' ? move(-1) : undefined)}>
        {list.map(({ id: x, label: name, icon: Icon, filled }) => {
          const on = x === value;
          return (
            <button key={x} id={`${id}-${x}`} type="button" role="tab" aria-selected={on} aria-controls={`${id}-${x}-panel`} tabIndex={on ? 0 : -1} onClick={() => setPicked(x)} className={cn('relative flex min-h-[4.25rem] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-2 text-center text-[0.8125rem] font-semibold leading-tight transition active:scale-95', on ? 'bg-accent text-white' : 'bg-surface-2 text-fg hover:bg-surface-3')}>
              {Icon && <Icon key={String(on)} className={cn('h-5 w-5', on ? 'animate-hop' : 'text-accent')} aria-hidden />}
              <span className="max-w-full break-words">{name}</span>
              {filled && !on && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent" aria-hidden />}
            </button>
          );
        })}
      </div>
      {list.map((x) => (
        <div key={x.id} id={`${id}-${x.id}-panel`} role="tabpanel" aria-labelledby={`${id}-${x.id}`} hidden={x.id !== value} className={cn('min-w-0 flex-col gap-5', x.id === value && 'flex animate-fade-up')}>
          {x.body}
        </div>
      ))}
    </div>
  );
}
