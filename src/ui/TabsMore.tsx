import { cn } from './cn';

/** Abas com poucas à vista; o resto fica num seletor no fim, em vez de uma fila que some da tela. */
export function TabsMore<T extends string>({ label, moreLabel, tabs, main, value, onChange, name }: { label: string; moreLabel: string; tabs: readonly T[]; main: readonly T[]; value: T; onChange: (t: T) => void; name: (t: T) => string }) {
  const rest = tabs.filter((x) => !main.includes(x));
  const inRest = rest.includes(value);
  return (
    <div className="flex items-center gap-1 rounded-2xl bg-surface-2 p-1">
      <div role="tablist" aria-label={label} className="flex min-w-0 flex-1 gap-1">
        {main.map((id) => (
          <button key={id} role="tab" type="button" aria-selected={value === id} onClick={() => onChange(id)} className={cn('h-11 min-w-0 flex-1 truncate rounded-xl px-1 text-sm font-semibold transition', value === id ? 'bg-surface text-fg shadow-soft' : 'text-muted hover:text-fg')}>
            {name(id)}
          </button>
        ))}
      </div>
      <select
        aria-label={moreLabel}
        value={inRest ? value : ''}
        onChange={(e) => e.target.value && onChange(e.target.value as T)}
        className={cn('h-11 w-[4.75rem] shrink-0 rounded-xl px-1 text-sm font-semibold sm:w-36', inRest ? 'bg-surface text-fg shadow-soft' : 'bg-transparent text-muted')}
      >
        <option value="" disabled>
          {moreLabel}
        </option>
        {rest.map((id) => (
          <option key={id} value={id}>
            {name(id)}
          </option>
        ))}
      </select>
    </div>
  );
}
