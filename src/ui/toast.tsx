import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { playSuccess } from '@/services/sfx';
import { cn } from './cn';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  action?: { label: string; run: () => void };
  persistent?: boolean;
}

interface ToastApi {
  /** `persistent`: fica até o usuário tocar (só para decisões, como "Há uma nova versão"). */
  show: (message: string, kind?: ToastKind, action?: ToastItem['action'], options?: { persistent?: boolean }) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children, closeLabel }: { children: ReactNode; closeLabel: string }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback<ToastApi['show']>(
    (message, kind = 'success', action, options) => {
      if (kind === 'success') playSuccess();
      const id = ++seq.current;
      setItems((list) => {
        const other = list.filter((x) => x.message !== message);
        return [...other.filter((x) => x.persistent), ...other.filter((x) => x.kind === 'error' && !x.persistent).slice(-1), { id, kind, message, action, persistent: options?.persistent }];
      });
      // Simples: 3,5 s. Com "Desfazer": 5 s. Erros: 8 s. Decisões (persistent): até o toque.
      if (!options?.persistent) window.setTimeout(() => dismiss(id), kind === 'error' ? 8000 : action ? 5000 : 3500);
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex flex-col items-center gap-2 p-4 [body:has([aria-modal=true])_&]:bottom-auto [body:has([aria-modal=true])_&]:top-0 [body:has([aria-modal=true])_&]:pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] sm:items-end sm:p-6 sm:pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:pb-6"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-center gap-3 rounded-2xl bg-surface py-1.5 pl-4 pr-1.5 shadow-lift ring-1 ring-line"
          >
            <span
              className={cn(
                t.kind === 'success' && 'text-success',
                t.kind === 'error' && 'text-danger',
                t.kind === 'info' && 'text-blue',
              )}
            >
              {t.kind === 'success' && <CircleCheck className="h-5 w-5" aria-hidden />}
              {t.kind === 'error' && <TriangleAlert className="h-5 w-5" aria-hidden />}
              {t.kind === 'info' && <Info className="h-5 w-5" aria-hidden />}
            </span>
            <p className="min-w-0 flex-1 text-sm leading-relaxed text-fg">{t.message}</p>
            {t.action && (
              <button
                type="button"
                className="-my-0.5 h-11 shrink-0 rounded-xl bg-accent/10 px-4 text-sm font-bold text-accent active:scale-95"
                onClick={() => {
                  t.action?.run();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            <button type="button" aria-label={closeLabel} className="flex h-11 w-10 shrink-0 items-center justify-center text-subtle hover:text-fg" onClick={() => dismiss(t.id)}>
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast precisa estar dentro de ToastProvider');
  return ctx;
}
