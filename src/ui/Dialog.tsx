import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X } from 'lucide-react';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES, type NavModuleId } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { cn } from './cn';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  closeLabel: string;
  size?: 'sm' | 'md' | 'lg';
  /** De que módulo é a janela: dá a cor e o desenho do topo. Sem isso, vale a tela de onde ela abriu. */
  module?: NavModuleId;
  /** Topo simples, sem cor (confirmações). */
  plain?: boolean;
  /** Topo nas cores do ROUTIG (o "+"). */
  brand?: boolean;
  /** Quem chama já cuida de perguntar antes de perder o que foi escrito. */
  ownGuard?: boolean;
  /** É um formulário, mesmo com um botão só: pergunta antes de perder o que foi escrito. */
  form?: boolean;
}

/** O módulo da tela aberta agora (o app usa o endereço depois do #). */
function moduleHere(): NavModuleId | undefined {
  if (typeof window === 'undefined') return undefined;
  const first = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  return (Object.keys(MODULE_COLORS) as NavModuleId[]).find((m) => MODULES[m].path === `/${first}`);
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Janela modal acessível: foco preso, Esc fecha, foco volta ao elemento de origem. */
export function Dialog({ open, onClose, title, description, children, footer, closeLabel, size = 'md', module, plain, brand, ownGuard, form: isForm }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  const { t } = useSettings();
  const typed = useRef(new Set<HTMLInputElement | HTMLTextAreaElement>());
  const [asking, setAsking] = useState(false);
  // X, fundo e Esc: se é um formulário (Cancelar + Salvar) com algo escrito, pergunta antes de jogar fora.
  const leave = () => {
    const form = !ownGuard && !brand && (isForm || (panel.current?.querySelectorAll('.dialog-footer button').length ?? 0) > 1);
    if (form && !asking && [...typed.current].some((el) => el.isConnected && el.value.trim())) setAsking(true);
    else onClose();
  };
  onCloseRef.current = leave;
  useEffect(() => {
    if (open) return;
    typed.current.clear();
    setAsking(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const node = panel.current;
    const first = node?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? node)?.focus();
    const onKey = (e: KeyboardEvent) => {
      // Com duas janelas abertas (ex.: confirmação sobre o editor), só a de cima responde.
      const open = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (open[open.length - 1] !== node) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab' && node) {
        const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled'));
        if (items.length === 0) return;
        const firstItem = items[0]!;
        const lastItem = items[items.length - 1]!;
        if (e.shiftKey && document.activeElement === firstItem) {
          e.preventDefault();
          lastItem.focus();
        } else if (!e.shiftKey && document.activeElement === lastItem) {
          e.preventDefault();
          firstItem.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open]);

  const [look] = useState(moduleHere);
  if (!open) return null;
  // Janela de preencher (tem botões embaixo) ganha o topo colorido do módulo.
  const id = plain || brand ? undefined : (module ?? (footer ? look : undefined));
  const Icon = brand ? Sparkles : id && MODULES[id].icon;
  const color = brand || !!id;

  return createPortal(
    <div className="screen-fill fixed inset-x-0 top-0 z-50 flex items-end justify-center p-0 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-[fade_200ms_ease-out_both] bg-bg/70 backdrop-blur-sm" onClick={leave} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onInput={(e) => {
          const el = e.target;
          if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text')) typed.current.add(el);
        }}
        className={cn(
          'relative flex max-h-full w-full animate-sheet flex-col overflow-hidden rounded-t-3xl bg-surface shadow-lift ring-1 ring-line sm:rounded-3xl',
          size === 'sm' && 'sm:max-w-md',
          size === 'md' && 'sm:max-w-lg',
          size === 'lg' && 'sm:max-w-3xl',
        )}
      >
        <div className={cn('relative flex shrink-0 items-center gap-3 overflow-hidden px-5 sm:px-6', color ? 'py-4 text-white' : 'items-start pb-2 pt-6')} style={brand ? { backgroundImage: 'var(--grad-brand)' } : id ? { backgroundImage: `linear-gradient(130deg, ${MODULE_COLORS[id][0]}, ${MODULE_COLORS[id][1]})` } : undefined}>
          {Icon && (
            <>
              <Icon className="absolute -right-3 -top-4 h-28 w-28 rotate-12 opacity-15" strokeWidth={1.5} aria-hidden />
              <span className="relative flex h-12 w-12 shrink-0 animate-pop items-center justify-center rounded-2xl bg-white/20">
                <Icon className="h-6 w-6" aria-hidden />
              </span>
            </>
          )}
          <div className="relative min-w-0 flex-1">
            <h2 id={titleId} className={cn('tracking-tight', color ? 'text-xl font-bold leading-tight' : 'text-lg font-semibold text-fg')}>
              {title}
            </h2>
            {description && <div className={cn('mt-1 text-sm leading-relaxed', color ? 'text-white' : 'text-muted')}>{description}</div>}
          </div>
          <IconButton label={closeLabel} icon={<X className="h-5 w-5" />} onClick={leave} className={cn('relative', color && 'bg-black/20 text-white hover:bg-black/30 hover:text-white')} />
        </div>
        {children && <div className="dialog-body overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>}
        {asking && (
          <div role="alert" className="flex shrink-0 animate-fade-up flex-wrap items-center justify-end gap-2 border-t border-line/70 bg-surface-2 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
            <p className="w-full font-semibold text-fg">{t('common.unsaved')}</p>
            <Button variant="ghost" onClick={onClose}>
              {t('common.leaveAnyway')}
            </Button>
            <Button variant="primary" onClick={() => setAsking(false)}>
              {t('common.keepWriting')}
            </Button>
          </div>
        )}
        {footer && <div hidden={asking} className={cn('dialog-footer shrink-0 flex-wrap justify-end gap-2 border-t border-line/70 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6', asking ? 'hidden' : 'flex')}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
