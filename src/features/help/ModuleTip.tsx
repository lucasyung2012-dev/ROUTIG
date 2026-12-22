import { useEffect, useState } from 'react';
import { Lightbulb, X } from 'lucide-react';
import { MODULES, type ModuleId } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { ModuleGuide } from './ModuleGuide';

const IDS = Object.keys(MODULES) as ModuleId[];

/** O módulo cuja tela inicial é este caminho (as telas internas não mostram dica). */
export function tipModuleFor(pathname: string): ModuleId | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  return IDS.find((id) => MODULES[id].path === path) ?? null;
}

/**
 * Tutorial contextual (Parte 29.4): três passos e um exemplo na tela inicial de cada módulo.
 * "Entendi" esconde aquela; "Não mostrar dicas" desliga todas (dá para ligar de novo na Ajuda).
 */
export function ModuleTip({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const { t, settings, update } = useSettings();
  const id = tipModuleFor(pathname);
  if (!id || !settings.tips.enabled || settings.tips.dismissed.includes(id)) return null;
  const dismiss = () => void update((s) => ({ ...s, tips: { ...s.tips, dismissed: [...new Set([...s.tips.dismissed, id])] } }));
  // Fechada, é só um botão pequeno: a tela abre no que dá para fazer, não na explicação.
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mb-3 ml-auto flex h-9 items-center gap-1.5 rounded-full bg-accent/10 px-3 text-sm font-medium text-accent transition active:scale-95">
        <Lightbulb className="h-4 w-4" aria-hidden />
        {t('hub.how')}
      </button>
    );
  return (
    <aside aria-label={t('tips.label')} className="relative mb-6 animate-sheet rounded-3xl bg-surface p-4 shadow-soft ring-1 ring-line/70 sm:max-w-xl">
      <IconButton size="sm" label={t('common.close')} icon={<X className="h-4 w-4 text-white" />} onClick={() => setOpen(false)} className="absolute right-6 top-6 z-10 bg-black/20 hover:bg-black/30" />
      <ModuleGuide id={id} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" onClick={dismiss}>
          {t('tips.gotIt')}
        </Button>
        <Button variant="ghost" onClick={() => void update((s) => ({ ...s, tips: { ...s.tips, enabled: false } }))}>
          {t('tips.turnOff')}
        </Button>
      </div>
    </aside>
  );
}
