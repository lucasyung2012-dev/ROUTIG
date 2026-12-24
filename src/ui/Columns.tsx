import { cn } from './cn';

export interface Column {
  key: string;
  value: number;
  /** Embaixo da coluna; vazio não escreve nada. */
  label: string;
  /** O que o leitor de tela diz. */
  full: string;
  now?: boolean;
}

/** Colunas numa cor só. O número aparece onde cabe: em todas quando são poucas, e só na maior quando são muitas. */
export function Columns({ items, color, format = String, className, white }: { items: readonly Column[]; color: string; format?: (n: number) => string; className?: string; /** Sobre um cartão colorido. */ white?: boolean }) {
  const top = Math.max(1, ...items.map((x) => x.value));
  const few = items.length <= 14;
  const peak = items.findIndex((x) => x.value === top);
  return (
    <div className={cn('flex h-36 items-end', few ? 'gap-1.5' : 'gap-0.5', className)} role="img" aria-label={items.map((x) => `${x.full}: ${format(x.value)}`).join('; ')}>
      {items.map((x, n) => (
        <span key={x.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          {x.value > 0 && (few || n === peak) && <span className={cn('whitespace-nowrap text-xs font-bold tabular', white ? 'text-white' : 'text-fg')}>{format(x.value)}</span>}
          <span className={cn('w-full max-w-10 rounded-t', x.value ? !white && 'ring-1 ring-inset ring-muted/50' : white ? 'bg-white/25' : 'bg-surface-3')} style={{ height: x.value ? `${Math.max(4, (x.value / top) * 68)}%` : 3, ...(x.value ? { backgroundColor: color } : {}) }} />
          <span className={cn('h-4 whitespace-nowrap text-xs leading-4', white ? (x.now ? 'font-bold text-white' : 'text-white/90') : x.now ? 'font-bold text-fg' : 'text-muted')}>{x.label}</span>
        </span>
      ))}
    </div>
  );
}
