import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import type { Pin, RideState, Stage } from './stage';

let loading: Promise<Stage | null> | null = null;
let ready: Stage | null = null;
/** O 3D só é baixado depois que a tela já apareceu. */
export const loadStage = (): Promise<Stage | null> => (loading ??= import('./stage').then((m) => (ready = m.getStage())).catch(() => null));
export const rideStage = () => ready;
/** Aparelho sem 3D (ou o ambiente de teste): fica o desenho de antes. */
export const canRide = (): boolean => typeof WebGL2RenderingContext !== 'undefined' && typeof IntersectionObserver !== 'undefined';

const hosts: HTMLElement[] = [];
const nowMinutes = () => new Date().getHours() * 60 + new Date().getMinutes();

/** Um lugar da tela por onde se vê o mundo. O último que abriu fica com a imagem; ao fechar, ela volta para o de antes. */
export function RideSlot({ className, onPins, ...want }: { className?: string; onPins?: (pins: Pin[]) => void } & Omit<Partial<RideState>, 'minutes' | 'still'>) {
  const { settings } = useSettings();
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(!!ready);
  const latest = useRef(want);
  latest.current = want;
  const still = settings.reduceMotion || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useLayoutEffect(() => {
    const host = ref.current!;
    let gone = false;
    const mine = () => hosts.at(-1) === host;
    const take = (s: Stage) => {
      s.attach(host);
      s.set({ ...latest.current, minutes: nowMinutes(), still });
    };
    hosts.push(host);
    void loadStage().then((s) => {
      if (gone || !s) return;
      setOn(true);
      if (mine()) take(s);
    });
    const size = new ResizeObserver(() => {
      if (!mine() || !ready) return;
      ready.fit();
      ready.wake();
    });
    size.observe(host);
    const back = () => mine() && ready && take(ready);
    host.addEventListener('ride:back', back);
    const clock = setInterval(back, 60_000);
    return () => {
      gone = true;
      clearInterval(clock);
      size.disconnect();
      host.removeEventListener('ride:back', back);
      const was = mine();
      hosts.splice(hosts.indexOf(host), 1);
      if (was) hosts.at(-1)?.dispatchEvent(new Event('ride:back'));
    };
  }, [still]);
  const { p, view, mapP, driving } = want;
  useEffect(() => {
    if (ready && hosts.at(-1) === ref.current) ready.set({ ...latest.current, minutes: nowMinutes(), still });
  }, [p, view, mapP, driving, still, on]);
  useEffect(() => {
    if (!on || !ready || !onPins) return;
    const s = ready;
    s.onPins = onPins;
    return () => {
      if (s.onPins === onPins) s.onPins = null;
    };
  }, [on, onPins]);
  return <div ref={ref} className={className} style={{ opacity: on ? 1 : 0, transition: 'opacity .8s' }} />;
}
