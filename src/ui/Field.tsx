import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import { cn } from './cn';

const control =
  'w-full min-w-0 rounded-2xl bg-surface-2 px-4 text-base text-fg ring-1 ring-inset ring-line placeholder:text-subtle ' +
  'transition focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/60 disabled:opacity-50';

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string;
  optionalLabel?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}

/** Rótulo, ajuda e erro ligados ao controle por id (acessível). */
export function Field({ label, hint, error, optionalLabel, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label id={`${id}-label`} htmlFor={id} className="text-sm font-semibold text-fg">
        {label}
        {optionalLabel && <span className="ml-1.5 font-normal text-subtle">({optionalLabel})</span>}
      </label>
      {children(id, describedBy)}
      {hint && (
        <p id={hintId} className="text-xs leading-relaxed text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  // No iPhone, data e hora vazias viram uma caixa em branco. O convite fica por cima até a pessoa tocar.
  if (rest.type === 'date' || rest.type === 'time') return <WhenInput ref={ref} className={className} {...rest} />;
  if (rest.type === 'number' && rest.value !== undefined) return <NumberInput ref={ref} className={className} {...rest} />;
  return <input ref={ref} className={cn(control, 'h-12', className)} {...rest} />;
});

/** Enquanto a pessoa digita, vale o que ela escreveu: dá para apagar tudo e pôr outro número. Ao sair, mostra o que ficou guardado. */
const NumberInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function NumberInput({ className, value, onChange, onFocus, onBlur, ...rest }, ref) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      ref={ref}
      {...rest}
      className={cn(control, 'h-12', className)}
      value={typed ?? value}
      onFocus={(e) => {
        e.target.select();
        onFocus?.(e);
      }}
      onChange={(e) => {
        setTyped(e.target === document.activeElement ? e.target.value : null);
        onChange?.(e);
      }}
      onBlur={(e) => {
        setTyped(null);
        onBlur?.(e);
      }}
    />
  );
});

const WhenInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function WhenInput({ className, ...rest }, ref) {
  const { t } = useSettings();
  return (
    <span className={cn('relative block min-w-0', /\bw-/.test(className ?? '') ? className : 'w-full')}>
      <input ref={ref} {...rest} className={cn(control, 'peer h-12', !rest.value && '[&:not(:focus)]:text-transparent [&:not(:focus)::-webkit-datetime-edit]:opacity-0')} />
      {!rest.value && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base text-muted peer-focus:hidden peer-disabled:opacity-50">
        {t(rest.type === 'date' ? 'forms.pickDate' : 'forms.pickTime')}
      </span>}
    </span>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, rows = 3, ...rest },
  ref,
) {
  return <textarea ref={ref} rows={rows} className={cn(control, 'resize-y py-2.5 leading-relaxed', className)} {...rest} />;
});

export { Select } from './Choice';
