import { useEffect, useRef, useState } from 'react';
import { Lightbulb, X } from 'lucide-react';
import { MODULES, type ModuleId } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { Button } from '@/ui/Button';
import { ModuleGuide } from './ModuleGuide';

const IDS = Object.keys(MODULES) as ModuleId[];

/** O módulo cuja tela inicial é este caminho (as telas internas não mostram dica). */
export function tipModuleFor(pathname: string): ModuleId | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  return IDS.find((id) => MODULES[id].path === path) ?? null;
}

/**
 * A dica no topo da tela: grande na primeira visita, uma linha nas próximas, e some se a pessoa esconder.
 * Todas voltam em Ajuda.
 */
export function ModuleTip({ pathname }: { pathname: string }) {
  const { t, settings, update } = useSettings();
  const id = tipModuleFor(pathname);
  const seen = !!id && settings.tips.seen.includes(id);
  // A visita em que ela aparece grande continua grande até "Entendi", mesmo já marcada como vista.
  const [open, setOpen] = useState(!seen);
  const marked = useRef(false);
  const on = !!id && settings.tips.enabled && !settings.tips.dismissed.includes(id);
  useEffect(() => {
    if (!on || seen || marked.current) return;
    marked.current = true;
    void update((s) => ({ ...s, tips: { ...s.tips, seen: [...new Set([...s.tips.seen, id])] } }));
  }, [on, seen, id, update]);
  if (!on) return null;
  const hide = () => void update((s) => ({ ...s, tips: { ...s.tips, dismissed: [...new Set([...s.tips.dismissed, id])] } }));
  if (!open)
    return (
      <aside aria-label={t('tips.label')} className="mb-4 flex min-h-12 animate-fade-up items-center gap-2.5 rounded-2xl bg-accent/10 pl-3.5">
        <Lightbulb className="h-5 w-5 shrink-0 text-accent" aria-hidden />
        <button type="button" onClick={() => setOpen(true)} className="min-h-12 min-w-0 flex-1 py-2 text-left text-sm font-semibold leading-tight text-fg">
          {t(`tips.modules.${id}.title`)} <span className="text-accent">{t('tips.see')}</span>
        </button>
        <button type="button" onClick={hide} aria-label={t('tips.hide')} className="flex h-12 w-12 shrink-0 items-center justify-center text-muted transition active:scale-90">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </aside>
    );
  return (
    <aside aria-label={t('tips.label')} className="mb-6 animate-pop rounded-[2rem] bg-surface p-4 shadow-lift ring-2 ring-accent/40">
      <ModuleGuide id={id} wide />
      <div className="mt-4 flex gap-2 md:mt-3 md:justify-end">
        <Button variant="primary" size="lg" className="flex-1 md:order-last md:flex-none md:px-10" onClick={() => setOpen(false)}>
          {t('tips.gotIt')}
        </Button>
        <Button variant="ghost" size="lg" onClick={hide}>
          {t('tips.hide')}
        </Button>
      </div>
    </aside>
  );
}
