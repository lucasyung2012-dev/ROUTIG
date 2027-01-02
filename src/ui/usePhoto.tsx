import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointer, type ReactNode } from 'react';
import { RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { Button } from './Button';
import { cn } from './cn';
import { Dialog } from './Dialog';
import { clampCenter, cropRect, exportCrop, loadPhoto, MAX_ZOOM, turned } from './photo';
import { useToast } from './toast';

const SHAPES = ['whole', 'square', 'tall', 'wide'] as const;
type Shape = (typeof SHAPES)[number];
const RATIO: Record<Exclude<Shape, 'whole'>, number> = { square: 1, tall: 3 / 4, wide: 4 / 3 };

/**
 * Escolher uma foto e ajustar antes de guardar: recortar, aproximar e girar.
 * Com `aspect`, o corte tem sempre essa forma; sem ele, a pessoa escolhe. `element` vai na tela; `pick` abre as
 * fotos e `adjust` mexe numa foto já guardada.
 */
export function usePhoto({ aspect, label, onPhoto }: { aspect?: number; label: string; onPhoto: (photo: File) => unknown }): { element: ReactNode; pick: () => void; adjust: (photo: Blob) => void } {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ blob: Blob; name: string } | null>(null);
  const element = (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label={label}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setFile({ blob: f, name: f.name });
        }}
      />
      {file && <PhotoEditor photo={file.blob} name={file.name} aspect={aspect} onClose={() => setFile(null)} onDone={(f) => (setFile(null), void onPhoto(f))} />}
    </>
  );
  return { element, pick: () => input.current?.click(), adjust: (blob) => setFile({ blob, name: 'foto.jpg' }) };
}

function PhotoEditor({ photo, name, aspect, onClose, onDone }: { photo: Blob; name: string; aspect?: number; onClose: () => void; onDone: (f: File) => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const view = useRef<HTMLCanvasElement>(null);
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null);
  const [shape, setShape] = useState<Shape>('whole');
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState({ x: 0.5, y: 0.5 });
  const [busy, setBusy] = useState(false);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const failed = useCallback(() => {
    toast.show(t('journal.photoFailed'), 'error');
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    loadPhoto(photo).then((c) => alive && setSrc(c), () => alive && failed());
    return () => {
      alive = false;
    };
  }, [photo, failed]);

  const ratio = aspect ?? (shape === 'whole' ? (src ? src.width / src.height : 1) : RATIO[shape]);
  const rect = src ? cropRect(src.width, src.height, ratio, zoom, center) : null;
  useEffect(() => {
    const c = view.current;
    if (!c || !src || !rect) return;
    c.width = 900;
    c.height = Math.round(900 / ratio);
    c.getContext('2d')?.drawImage(src, rect.x, rect.y, rect.w, rect.h, 0, 0, c.width, c.height);
  });

  const zoomTo = (z: number) => {
    const next = Math.min(MAX_ZOOM, Math.max(1, z));
    setZoom(next);
    if (src) setCenter((c) => clampCenter(src.width, src.height, ratio, next, c));
  };
  const reset = () => {
    setZoom(1);
    setCenter({ x: 0.5, y: 0.5 });
  };
  const slide = (dx: number, dy: number) => {
    if (!src || !rect || !view.current) return;
    const k = rect.w / view.current.clientWidth;
    setCenter((c) => clampCenter(src.width, src.height, ratio, zoom, { x: c.x - (dx * k) / src.width, y: c.y - (dy * k) / src.height }));
  };
  const move = (e: RPointer) => {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    const now = { x: e.clientX, y: e.clientY };
    if (other) {
      const before = Math.hypot(was.x - other.x, was.y - other.y);
      if (before > 10) zoomTo((zoom * Math.hypot(now.x - other.x, now.y - other.y)) / before);
    } else slide(now.x - was.x, now.y - was.y);
    fingers.current.set(e.pointerId, now);
  };
  const lift = (e: RPointer) => void fingers.current.delete(e.pointerId);

  const save = async () => {
    if (!src || !rect) return;
    setBusy(true);
    try {
      onDone(new File([await exportCrop(src, rect)], name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }));
    } catch {
      failed();
    }
  };

  return (
    <Dialog above
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('photo.title')}
      plain
      footer={
        <>
          <Button variant="secondary" size="lg" disabled={!src} icon={<RotateCw className="h-5 w-5" aria-hidden />} onClick={() => (reset(), setSrc((c) => c && turned(c)))}>
            {t('photo.turn')}
          </Button>
          <Button variant="primary" size="lg" className="flex-1" disabled={!src} loading={busy} onClick={() => void save()}>
            {t('photo.use')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4 pb-2">
        <div className="flex h-[min(46vh,24rem)] w-full items-center justify-center overflow-hidden rounded-2xl bg-black">
          {src ? (
            <canvas
              ref={view}
              tabIndex={0}
              role="img"
              aria-label={t('photo.move')}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
              }}
              onPointerMove={move}
              onPointerUp={lift}
              onPointerCancel={lift}
              onKeyDown={(e) => {
                const d = { ArrowLeft: [20, 0], ArrowRight: [-20, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[e.key];
                if (!d) return;
                e.preventDefault();
                slide(d[0]!, d[1]!);
              }}
              className="max-h-full max-w-full cursor-grab touch-none active:cursor-grabbing"
              style={{ aspectRatio: String(ratio), ...(ratio < 1 ? { height: '100%' } : { width: '100%' }) }}
            />
          ) : (
            <p role="status" className="animate-pulse font-medium text-white">
              {t('photo.opening')}
            </p>
          )}
        </div>
        <label className="flex w-full items-center gap-3 text-muted">
          <ZoomOut className="h-5 w-5 shrink-0" aria-hidden />
          <input type="range" min={1} max={MAX_ZOOM} step={0.02} value={zoom} disabled={!src} aria-label={t('photo.zoom')} onChange={(e) => zoomTo(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-[rgb(var(--accent))]" />
          <ZoomIn className="h-5 w-5 shrink-0" aria-hidden />
        </label>
        {!aspect && (
          <div role="group" aria-label={t('photo.shape')} className="grid w-full grid-cols-4 gap-2">
            {SHAPES.map((s) => (
              <button key={s} type="button" aria-pressed={shape === s} onClick={() => (reset(), setShape(s))} className={cn('min-h-11 rounded-xl px-1 text-sm font-semibold transition active:scale-95', shape === s ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
                {t(`photo.shapes.${s}`)}
              </button>
            ))}
          </div>
        )}
        <p className="text-sm text-muted">{t('photo.hint')}</p>
      </div>
    </Dialog>
  );
}
