import { cn } from './cn';
import { TabGrid } from './TabGrid';

export interface TabGroup<T extends string> {
  id: string;
  name: string;
  tabs: readonly T[];
}

/** Poucas partes grandes; dentro de cada uma, só o que é dela. Nada de nove abas de uma vez. */
export function GroupTabs<T extends string>({ label, groups, value, onChange, name }: { label: string; groups: ReadonlyArray<TabGroup<T>>; value: T; onChange: (t: T) => void; name: (t: T) => string }) {
  const all = groups.filter((g) => g.tabs.length > 0);
  const group = all.find((g) => g.tabs.includes(value)) ?? all[0]!;
  return (
    <div className="flex flex-col gap-3">
      <TabGrid label={label} tabs={all.map((g) => g.id)} value={group.id} onChange={(id) => id !== group.id && onChange(all.find((g) => g.id === id)!.tabs[0]!)} name={(id) => all.find((g) => g.id === id)!.name} />
      {group.tabs.length > 1 && (
        <div role="tablist" aria-label={group.name} className="flex flex-wrap gap-x-5 gap-y-1 px-1">
          {group.tabs.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)} className={cn('min-h-11 border-b-[3px] text-[0.9375rem] font-semibold transition', value === id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg')}>
              {name(id)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
