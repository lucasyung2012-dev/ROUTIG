import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cloud, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { placeAt, PLACES, type PlaceId } from '@/domain/ride';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { RideSlot } from './Ride';
import type { Pin } from './stage';

const FIRST = 14;
/** O mapa: a câmera sai de dentro do ônibus e sobe. É a mesma imagem do Hoje, agora na tela inteira. */
export function RideMap({ p, from, onClose }: { p: number; /** De onde a imagem cresce. */ from: DOMRect | null; onClose: () => void }) {
  const { t } = useSettings();
  const here = placeAt(p);
  const [mapP, setMapP] = useState(Math.max(FIRST, p + 8));
  const [picked, setPicked] = useState<PlaceId>(here.id);
  const [up, setUp] = useState(false);
  const labels = useRef(new Map<string, HTMLElement>());
  const close = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ y: number; at: number } | null>(null);
  const leave = useRef(onClose);
  leave.current = onClose;
  useEffect(() => {
    close.current?.focus();
    const id = setTimeout(() => setUp(true), 1900);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && leave.current();
    document.addEventListener('keydown', key);
    return () => {
      clearTimeout(id);
      document.removeEventListener('keydown', key);
    };
  }, []);
  // As plaquinhas acompanham a câmera sem redesenhar a tela inteira.
  const onPins = useCallback((pins: Pin[]) => {
    for (const { id, x, y } of pins) {
      const el = labels.current.get(id);
      if (!el) continue;
      const box = el.parentElement!;
      const half = el.offsetWidth / 2 + 8;
      const cx = Math.max(half, Math.min(box.clientWidth - half, x * box.clientWidth));
      el.style.transform = `translate(${cx}px, ${y * box.clientHeight}px) translate(-50%, -100%)`;
      el.style.visibility = y < 0.1 || y > 0.8 ? 'hidden' : 'visible';
    }
  }, []);
  const ref = (id: string) => (el: HTMLElement | null) => void (el ? labels.current.set(id, el) : labels.current.delete(id));
  const place = PLACES.find((x) => x.id === picked)!;
  const covered = p < place.from;
  const go = (n: number) => setMapP(Math.max(FIRST, Math.min(PLACES.at(-1)!.at, n)));
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('ride.map')}
      className="fixed inset-0 z-[60] overflow-hidden bg-[#120c26] text-white [animation:ride-open_.7s_cubic-bezier(.3,.8,.3,1)]"
      style={from ? ({ '--t': `${from.top}px`, '--r': `${innerWidth - from.right}px`, '--b': `${Math.max(0, innerHeight - from.bottom)}px`, '--l': `${from.left}px` } as React.CSSProperties) : undefined}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        drag.current = { y: e.clientY, at: mapP };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => drag.current && go(drag.current.at + (e.clientY - drag.current.y) * 0.16)}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <RideSlot p={p} view="map" mapP={mapP} onPins={onPins} className="absolute inset-0 touch-none" />
      <div className={cn('pointer-events-none absolute inset-0 transition-opacity duration-500', up ? 'opacity-100' : 'opacity-0')}>
        {PLACES.map((x) => {
          const hidden = p < x.from;
          return (
            <button key={x.id} ref={ref(x.id)} type="button" aria-pressed={picked === x.id} onClick={() => {
                playSfx('tap');
                setPicked(x.id);
              }} className={cn('pointer-events-auto invisible absolute left-0 top-0 flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3 text-base font-bold', picked === x.id ? 'border-[#e0ac48] bg-[#120c26] text-[#ffd98a]' : 'border-transparent bg-[#120c26]/80')}>
              {hidden && <Cloud className="h-4 w-4 fill-current opacity-80" aria-hidden />}
              {t(`ride.places.${x.id}.name`)}
            </button>
          );
        })}
      </div>
      <button ref={close} type="button" onClick={onClose} aria-label={t('ride.close')} className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] flex h-12 w-12 items-center justify-center rounded-full bg-[#120c26]/85 transition active:scale-90">
        <X className="h-6 w-6" aria-hidden />
      </button>
      <div style={{ opacity: up ? 1 : 0 }} className="absolute inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] mx-auto max-w-md rounded-2xl border-2 border-[#e0ac48] bg-[#120c26]/95 p-4 transition-opacity duration-500" aria-live="polite">
        <p className="text-sm font-semibold text-[#ffd98a]">{t(covered ? 'ride.covered' : place.id === here.id ? 'ride.here' : 'ride.map')}</p>
        <p className="mt-0.5 text-xl font-bold leading-tight">{t(`ride.places.${place.id}.name`)}</p>
        <p className="mt-1 text-base leading-snug text-white/90">{t(`ride.places.${place.id}.trains`)}</p>
        <p className="mt-2 text-sm text-white/70">{t('ride.drag')}</p>
      </div>
    </div>,
    document.body,
  );
}
