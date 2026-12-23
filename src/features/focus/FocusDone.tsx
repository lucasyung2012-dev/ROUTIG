import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { MODULE_COLORS } from '@/app/moduleColors';
import type { FocusResult } from '@/domain/focusFacts';
import { longTime } from '@/domain/route';
import { Confetti } from '@/features/today/Celebrate';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';

/** O fim do foco: quanto foi, em quê, e quanto falta para a semana. Já está guardado; aqui só se completa. */
export function FocusDone({ result: r, ask, onMore, onClose }: { onMore: (minutes: number) => void; result: FocusResult; ask: string | null; onClose: (o: { finished?: boolean; note: string; drop?: boolean }) => void }) {
  const { t } = useSettings();
  const button = useRef<HTMLButtonElement>(null);
  const [note, setNote] = useState('');
  const close = useRef(() => onClose({ note }));
  close.current = () => onClose({ note });
  useEffect(() => {
    playSfx('finish');
    button.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const g = r.goal;
  const left = g ? g.per - g.done : 0;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('focusMore.done')} className="on-grid fixed inset-0 z-[60] flex animate-reveal flex-col overflow-y-auto px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-white" style={{ backgroundColor: MODULE_COLORS.focus[1] }}>
      <div className="m-auto flex w-full max-w-md flex-col items-center gap-2 py-8 text-center">
        <span className="relative block w-0">
          <Confetti count={36} reach={200} />
        </span>
        <p className="text-lg font-semibold">{t('focusMore.done')}</p>
        <p className="font-display text-6xl font-bold leading-tight">{longTime(r.min)}</p>
        {r.name && <p className="text-balance font-display text-2xl font-bold">{r.name}</p>}
        {r.today > r.min && <p className="text-lg">{t('focusMore.today', { time: longTime(r.today) })}</p>}
        {g && (
          <div className="mt-8 w-full">
            <div className="flex justify-center gap-2" aria-hidden>
              {Array.from({ length: Math.max(g.per, g.done) }, (_, i) => (
                <span key={i} className={cn('flex h-11 max-w-11 flex-1 items-center justify-center rounded-lg border-2 border-white', i < g.done && 'bg-white text-[#33208F]')}>
                  {i < g.done && <Check className="h-6 w-6" strokeWidth={3.5} />}
                </span>
              ))}
            </div>
            <p className="mt-4 text-lg font-semibold">{t('focusMore.goalWeek', { done: g.done, per: g.per })}</p>
            <p className="text-lg">{left > 0 ? t('focusMore.left', { count: left }) : t('focusMore.full')}</p>
          </div>
        )}
      </div>
      <div className="mx-auto flex w-full max-w-md shrink-0 flex-col gap-3">
        <input aria-label={t('focusMore.note')} value={note} maxLength={4000} placeholder={t('focusMore.note')} onChange={(e) => setNote(e.target.value)} className="h-12 w-full rounded-2xl bg-black/25 px-4 text-base text-white outline-none placeholder:text-white/75 focus:bg-black/40" />
        {ask ? (
          <>
            <p className="line-clamp-2 text-center text-lg font-semibold">{t('focusMore.ask', { title: ask })}</p>
            <div className="flex gap-3">
              <button type="button" onClick={() => onClose({ note, finished: false })} className="h-14 flex-1 rounded-2xl bg-black/25 text-lg font-bold transition active:scale-95">
                {t('focusMore.notYet')}
              </button>
              <button ref={button} type="button" onClick={() => onClose({ note, finished: true })} className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-bold text-[#33208F] transition active:scale-95">
                <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
                {t('focusMore.finished')}
              </button>
            </div>
          </>
        ) : (
          <button ref={button} type="button" onClick={() => onClose({ note })} className="h-14 w-full rounded-2xl bg-white text-lg font-bold text-[#33208F] transition active:scale-95">
            {t('common.done')}
          </button>
        )}
        <div role="group" aria-label={t('focusMore.more')} className="grid grid-cols-3 gap-2 pt-1">
          <span className="col-span-3 text-center font-semibold">{t('focusMore.more')}</span>
          {[5, 15, 30].map((n) => (
            <button key={n} type="button" onClick={() => onMore(n)} className="h-11 whitespace-nowrap rounded-xl bg-black/25 font-bold transition active:scale-95">
              {t('focusMore.plus', { count: n })}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => onClose({ note, drop: true })} className="h-11 text-sm font-semibold text-white/85 transition active:scale-95">
          {t('focusMore.drop')}
        </button>
      </div>
    </div>,
    document.body,
  );
}
