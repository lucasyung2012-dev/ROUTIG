import { useCallback, useEffect, useRef, useState } from 'react';
import { rms } from '@/domain/listen';
import { sound } from '@/features/focus/sound';

/** O microfone aberto só enquanto a tela precisa. O som vira conta na hora e some: nada é gravado nem enviado. */
export interface Frame {
  /** Os últimos décimos de segundo, para achar a nota. */
  view: Float32Array;
  /** Só o que chegou desde a última vez, para achar as batidas. */
  fresh: Float32Array;
  /** Segundo em que `fresh` começa, no relógio do som. */
  t0: number;
  now: number;
  level: number;
  rate: number;
}
export const canListen = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && sound.available;
type AudioSession = { type: string };
const session = () => (navigator as unknown as { audioSession?: AudioSession }).audioSession;

export async function openMic(onFrame: (f: Frame) => void): Promise<() => void> {
  sound.unlock();
  const s = session();
  // No iPhone, sem isto o som do app fica baixinho enquanto o microfone está aberto.
  if (s) s.type = 'play-and-record';
  let stream: MediaStream;
  try {
    // Os filtros de voz apagam o violão: por isso ficam desligados.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    if (s) s.type = 'auto';
    throw e;
  }
  const ctx = sound.context;
  if (!ctx) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('audio');
  }
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 8192;
  src.connect(an);
  const all = new Float32Array(an.fftSize);
  let last = ctx.currentTime;
  const timer = window.setInterval(() => {
    const now = ctx.currentTime;
    if (now <= last) return;
    an.getFloatTimeDomainData(all);
    const n = Math.min(all.length, Math.round((now - last) * ctx.sampleRate));
    last = now;
    const view = all.slice(-4096);
    onFrame({ view, fresh: all.slice(-n), t0: now - n / ctx.sampleRate, now, level: rms(view), rate: ctx.sampleRate });
  }, 30);
  return () => {
    window.clearInterval(timer);
    src.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    if (s) s.type = 'auto';
  };
}

/** Liga e desliga o microfone junto com a tela. */
export function useMic(onFrame: (f: Frame) => void) {
  const [state, setState] = useState<'off' | 'asking' | 'on' | 'denied'>(canListen() ? 'off' : 'denied');
  const close = useRef<(() => void) | null>(null);
  const alive = useRef(true);
  const cb = useRef(onFrame);
  cb.current = onFrame;
  const stop = useCallback(() => {
    close.current?.();
    close.current = null;
    if (alive.current) setState((s) => (s === 'denied' ? s : 'off'));
  }, []);
  const start = useCallback(async (): Promise<boolean> => {
    if (close.current) return true;
    setState('asking');
    try {
      const end = await openMic((f) => cb.current(f));
      if (!alive.current) {
        end();
        return false;
      }
      close.current = end;
      setState('on');
      return true;
    } catch {
      if (alive.current) setState('denied');
      return false;
    }
  }, []);
  useEffect(() => {
    alive.current = true;
    // Saiu do app: o microfone não fica aberto escondido.
    const hide = () => document.hidden && stop();
    document.addEventListener('visibilitychange', hide);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', hide);
      close.current?.();
      close.current = null;
    };
  }, [stop]);
  return { state, start, stop };
}
