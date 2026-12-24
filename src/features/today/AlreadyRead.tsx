import { BookOpenCheck } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { Stop } from '@/domain/route';

/** Uma parada pede um capítulo que já foi lido: o app mostra e pergunta, sem mudar nada sozinho. */
export function AlreadyRead({ stop, when, onSwap, onSkip }: { stop: Stop; when: string; onSwap: (title: string) => void; onSkip: () => void }) {
  const { t } = useSettings();
  const o = stop.old!;
  return (
    <section aria-label={t('already.title', { n: o.n })} className="mt-4 animate-fade-up rounded-3xl bg-surface p-4 shadow-soft ring-1 ring-line/70">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#B9540F] text-white">
          <BookOpenCheck className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-tight text-fg">{t('already.title', { n: o.n })}</h2>
          <p className="text-sm text-muted">{t('already.body', { title: stop.title, when })}</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        {o.title && (
          <button type="button" onClick={() => onSwap(o.title!)} className="h-12 flex-1 rounded-2xl bg-brand px-3 font-bold text-white transition active:scale-95">
            {t('already.swap', { n: o.next! })}
          </button>
        )}
        <button type="button" onClick={onSkip} className="h-12 flex-1 rounded-2xl bg-surface-2 px-3 font-semibold text-fg transition active:scale-95">
          {t('already.skip')}
        </button>
      </div>
    </section>
  );
}
