import { useEffect, useLayoutEffect, useRef } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import { loadCine, type Cine, type CineSet } from './index';

/** A pessoa pediu menos movimento, no app ou no aparelho. */
export function useCalm(): boolean {
  const { settings } = useSettings();
  return settings.reduceMotion || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** A paisagem em pixel dentro da página. Para sozinha quando sai da tela, e só baixa o motor depois que a página já apareceu. */
export function CineView({ scene, onReady, className }: { scene: CineSet; /** A tela chegou aqui (ou voltou para cá); `null` quando o aparelho não desenha. */ onReady?: (c: Cine | null) => void; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const calmo = useCalm();
  const latest = useRef({ scene, onReady, calmo });
  latest.current = { scene, onReady, calmo };
  const cine = useRef<Cine | null>(null);
  useLayoutEffect(() => {
    const el = host.current!;
    let gone = false;
    let off: (() => void) | undefined;
    let size: ResizeObserver | undefined;
    void loadCine().then((c) => {
      if (gone) return;
      if (c) {
        const take = () => c.set({ ...latest.current.scene, calmo: latest.current.calmo, plano: 'lado', corte: true });
        cine.current = c;
        off = c.attach(el, take);
        take();
        size = new ResizeObserver(() => c.shows(el) && c.fit());
        size.observe(el);
      }
      latest.current.onReady?.(c);
    });
    return () => {
      gone = true;
      size?.disconnect();
      off?.();
      cine.current = null;
    };
  }, []);
  const { terra, hora, velocidade } = scene;
  useEffect(() => {
    const c = cine.current;
    if (c?.shows(host.current!)) c.set({ terra, hora, calmo });
  }, [terra, hora, calmo]);
  // Separado da hora: a velocidade só muda quando a tela pede, e não a cada minuto.
  useEffect(() => {
    const c = cine.current;
    if (c?.shows(host.current!)) c.set({ velocidade });
  }, [velocidade]);
  return <div ref={host} className={className} />;
}
