import { useEffect, useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { openGoals } from '@/data/dayTalkRepo';
import { getDb } from '@/data/db';
import { shortName } from '@/domain/route';
import { useAudioRecorder } from '@/features/inbox/useAudioRecorder';
import { DICTATION_MAX_SECONDS, dictationReady, transcribe } from '@/services/dictation';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';

/** Falar em vez de escrever. Só aparece quando o robô sabe ouvir. */
export function Dictate({ onText }: { onText: (text: string) => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    void dictationReady().then((v) => on && setReady(v));
    return () => {
      on = false;
    };
  }, []);
  const recorder = useAudioRecorder(
    async (blob) => {
      setBusy(true);
      try {
        const habits = await getDb().habits.filter((h) => !h.deletedAt && !h.archived).toArray();
        const text = await transcribe(blob, [...(await openGoals()).map((g) => shortName(g.name)), ...habits.map((h) => h.name)], settings.locale);
        if (text) onText(text);
        else toast.show(t('dictation.empty'), 'error');
      } catch {
        toast.show(t('dictation.failed'), 'error');
      } finally {
        setBusy(false);
      }
    },
    { bits: 32_000, max: DICTATION_MAX_SECONDS },
  );
  if (!ready || !recorder.supported) return null;
  const on = recorder.recording;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => (on ? recorder.stop() : void recorder.start().catch(() => toast.show(t('inbox.micDenied'), 'error')))}
      className={cn('flex min-h-14 items-center justify-center gap-3 rounded-2xl px-4 text-lg font-semibold transition active:scale-[0.98]', on ? 'bg-danger/10 text-danger' : 'bg-accent/10 text-accent')}
    >
      {busy ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : on ? <Square className="h-5 w-5 animate-pulse fill-current" aria-hidden /> : <Mic className="h-6 w-6" aria-hidden />}
      <span role="status">{busy ? t('dictation.busy') : on ? t('dictation.stop', { time: `${Math.floor(recorder.seconds / 60)}:${String(recorder.seconds % 60).padStart(2, '0')}` }) : t('dictation.start')}</span>
    </button>
  );
}
