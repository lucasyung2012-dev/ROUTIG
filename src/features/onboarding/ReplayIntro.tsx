import { Clapperboard } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';

/** Mostra a abertura de novo. Não apaga nada: é só rever (e, se quiser, contar mais objetivos). */
export function ReplayIntro() {
  const { t, update } = useSettings();
  return (
    <button type="button" onClick={() => void update((s) => ({ ...s, onboarding: { completed: false, step: 0 } }))} className="flex min-h-[4.5rem] w-full items-center gap-4 rounded-2xl bg-surface-2 p-4 text-left text-fg transition active:scale-[0.98]">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
        <Clapperboard className="h-6 w-6" aria-hidden />
      </span>
      <span>
        <span className="block font-semibold">{t('onboarding.replay')}</span>
        <span className="block text-sm text-muted">{t('onboarding.replayHint')}</span>
      </span>
    </button>
  );
}
