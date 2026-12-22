import { Clapperboard } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';

/** Mostra a abertura de novo. Não apaga nada: é só rever (e, se quiser, contar mais objetivos). */
export function ReplayIntro() {
  const { t, update } = useSettings();
  return (
    <button type="button" onClick={() => void update((s) => ({ ...s, onboarding: { completed: false, step: 0 } }))} className="flex min-h-[4.5rem] w-full items-center gap-4 rounded-3xl bg-brand px-4 py-3 text-left text-white transition active:scale-[0.98]">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">
        <Clapperboard className="h-6 w-6" aria-hidden />
      </span>
      <span>
        <span className="block text-lg font-bold leading-tight">{t('onboarding.replay')}</span>
        <span className="block text-sm">{t('onboarding.replayHint')}</span>
      </span>
    </button>
  );
}
