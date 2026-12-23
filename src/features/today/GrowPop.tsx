import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import type { Built } from '@/domain/town';
import { BuildingArt } from '@/features/mypark/Buildings';
import { Growth } from '@/features/mypark/Growth';
import { Confetti } from './Celebrate';

export interface Grew {
  /** A frase de "feito". */
  title: string;
  b: Built;
  from: number;
  undo: () => void;
}

/** Marcou que fez: a construção do objetivo aparece e a parte nova sobe na frente da pessoa. */
export function GrowPop({ grew, onClose }: { grew: Grew; onClose: () => void }) {
  const { t } = useSettings();
  const { b, from } = grew;
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const id = window.setTimeout(() => close.current(), 7000);
    return () => window.clearTimeout(id);
  }, []);
  const up = b.parts > from;
  return createPortal(
    <div role="status" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-[60] mx-auto max-w-md animate-fade-up rounded-[1.75rem] bg-[linear-gradient(130deg,#0E7F6B,#2F6FCC)] p-3 text-white shadow-2xl">
      <div className="flex items-center gap-3">
        <span className="relative shrink-0">
          <BuildingArt b={b} from={from} className="h-24 w-24" />
          {up && <Confetti count={22} reach={110} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-1 text-sm font-semibold">{grew.title}</p>
          <p className="text-lg font-bold leading-tight">{up ? t(from ? 'park2d.popGrew' : 'park2d.popOpened', { name: t(`park2d.themes.${b.theme}`) }) : t(`park2d.next.${b.unit}`, { count: b.next ?? 1 })}</p>
          <div className="mt-1.5">
            <Growth b={b} light />
          </div>
        </div>
      </div>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            grew.undo();
          }}
          className="h-11 flex-1 rounded-2xl bg-white/20 font-bold transition active:scale-95"
        >
          {t('today.undo')}
        </button>
        <Link to="/my-park" onClick={onClose} className="flex h-11 flex-1 items-center justify-center rounded-2xl bg-white font-bold text-[#0B4F66] transition active:scale-95">
          {t('park2d.see')}
        </Link>
      </div>
    </div>,
    document.body,
  );
}
