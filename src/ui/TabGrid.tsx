import { cn } from './cn';

/** Todas as abas à vista, em quadradinhos que ocupam a linha inteira. */
export function TabGrid<T extends string>({ label, tabs, value, onChange, name }: { label: string; tabs: readonly T[]; value: T; onChange: (t: T) => void; name: (t: T) => string }) {
  return (
    <div role="tablist" aria-label={label} className={cn('grid gap-2', tabs.length === 5 ? 'grid-cols-5 gap-1.5 [&>button]:px-0.5 [&>button]:text-xs sm:[&>button]:text-sm' : tabs.length === 4 ? 'grid-cols-4 gap-1.5 [&>button]:px-1' : 'grid-cols-[repeat(auto-fit,minmax(6.25rem,1fr))]')}>
      {tabs.map((id) => (
        <button key={id} role="tab" type="button" aria-selected={value === id} onClick={() => onChange(id)} className={cn('min-h-12 min-w-0 rounded-2xl px-2 py-1 text-sm font-semibold leading-tight transition active:scale-95', value === id ? 'bg-accent text-white' : 'bg-surface shadow-soft text-fg hover:bg-surface-3')}>
          {name(id)}
        </button>
      ))}
    </div>
  );
}
