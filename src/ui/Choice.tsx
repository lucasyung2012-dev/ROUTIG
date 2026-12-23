import { Children, Fragment, isValidElement, useState, type ReactNode } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { cn } from './cn';

interface Option {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
}

const textOf = (n: ReactNode): string => (Array.isArray(n) ? n.map(textOf).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : isValidElement<{ children?: ReactNode }>(n) ? textOf(n.props.children) : '');

/** Lê os <option> e <optgroup> escritos como num select comum. */
function readOptions(children: ReactNode, group?: string): Option[] {
  return Children.toArray(children).flatMap((c): Option[] => {
    if (!isValidElement<{ value?: string | number; label?: string; disabled?: boolean; children?: ReactNode }>(c)) return [];
    if (c.type === Fragment) return readOptions(c.props.children, group);
    if (c.type === 'optgroup') return readOptions(c.props.children, c.props.label);
    const label = textOf(c.props.children).trim();
    return [{ value: String(c.props.value ?? label), label, group, disabled: c.props.disabled }];
  });
}

type Picked = { target: { value: string } };
export interface SelectProps {
  id?: string;
  value?: string | number | null;
  defaultValue?: string | number;
  onChange?: (e: Picked) => void;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
  /** Botões menores, para listas com um seletor em cada linha. */
  compact?: boolean;
  /** Uma linha só, que corre para o lado. */
  line?: boolean;
  'aria-label'?: string;
  'aria-describedby'?: string;
}

const FEW = 9;

/**
 * Escolher uma opção sem abrir lista: todas aparecem como botões. Escreve-se como um select.
 * Com value="" fixo, vira uma fila de "adicionar" (cada toque adiciona um item).
 */
export function Select({ id, value, defaultValue, onChange, children, disabled, compact, line, ...aria }: SelectProps) {
  const { t } = useSettings();
  const [own, setOwn] = useState(String(defaultValue ?? ''));
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const current = value === undefined ? own : String(value ?? '');
  const read = readOptions(children);
  // "Adicionar tarefa…": a opção vazia é só o convite, não uma escolha.
  const adding = current === '' && read[0]?.value === '' && !!aria['aria-label'] && read[0].label.replace(/…$/, '') === aria['aria-label'].replace(/…$/, '');
  const options = adding ? read.slice(1) : read;
  const picked = options.find((o) => o.value === current);
  const long = options.length > FEW + 1;
  const near = long && !all ? options.slice(0, FEW) : options;
  const q = query.trim().toLowerCase();
  const shown = (long && !all && picked && !near.includes(picked) ? [picked, ...near.slice(0, FEW - 1)] : near).filter((o) => !q || o.label.toLowerCase().includes(q));
  const choose = (v: string) => {
    if (value === undefined) setOwn(v);
    onChange?.({ target: { value: v } });
  };
  const chip = cn('inline-flex max-w-full items-center gap-1.5 rounded-2xl text-left font-semibold leading-tight transition duration-150 active:scale-95 disabled:opacity-45', compact ? 'min-h-9 px-3 py-1 text-[0.8125rem]' : 'min-h-11 px-4 py-2 text-[0.9375rem]');
  const tabStop = picked && shown.includes(picked) ? picked.value : shown[0]?.value;
  let group: string | undefined;
  return (
    <div
      id={id}
      role={adding ? 'group' : 'radiogroup'}
      aria-labelledby={!aria['aria-label'] && id ? `${id}-label` : undefined}
      {...aria}
      className={cn('flex w-full min-w-0', line ? 'overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0 [&>*]:whitespace-nowrap' : 'flex-wrap', compact ? 'gap-1.5' : 'gap-2')}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!d || adding || !(e.target instanceof HTMLButtonElement)) return;
        e.preventDefault();
        const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]:not(:disabled)')];
        const next = items[(items.indexOf(e.target) + d + items.length) % items.length];
        next?.focus();
        next?.click();
      }}
    >
      {adding && <span className="w-full text-sm font-medium text-muted">{aria['aria-label']}</span>}
      {all && options.length > 16 && (
        <span className="flex h-11 w-full items-center gap-2 rounded-2xl bg-surface-2 px-4 text-muted">
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          <input aria-label={t('choice.search')} placeholder={t('choice.search')} value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-0 flex-1 bg-transparent text-base text-fg outline-none" />
        </span>
      )}
      {shown.map((o) => {
        const on = !adding && o.value === current;
        const head = o.group !== group && o.group;
        group = o.group;
        return (
          <Fragment key={o.value}>
            {head && <span className="mt-1 w-full text-xs font-semibold text-muted">{head}</span>}
            <button
              type="button"
              role={adding ? undefined : 'radio'}
              aria-checked={adding ? undefined : on}
              tabIndex={adding || o.value === tabStop ? 0 : -1}
              disabled={disabled || o.disabled}
              onClick={() => choose(o.value)}
              className={cn(chip, on ? 'animate-pop bg-accent text-white' : 'bg-surface-2 text-fg ring-1 ring-inset ring-line hover:bg-surface-3')}
            >
              {on && !compact && <Check className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden />}
              {adding && <Plus className="h-4 w-4 shrink-0 text-accent" aria-hidden />}
              <span className="line-clamp-2 min-w-0">{o.label}</span>
            </button>
          </Fragment>
        );
      })}
      {long && (
        <button type="button" aria-expanded={all} onClick={() => (setAll(!all), setQuery(''))} className={cn(chip, 'text-accent')}>
          {all ? t('choice.less') : t('choice.all', { count: options.length })}
        </button>
      )}
    </div>
  );
}
