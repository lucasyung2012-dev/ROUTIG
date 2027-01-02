import { useEffect, useRef, useState } from 'react';

/** Gravação de áudio com MediaRecorder, quando o navegador permite. */
export function useAudioRecorder(onDone: (blob: Blob, name: string) => Promise<void>, o: { bits?: number; max?: number } = {}) {
  const supported = typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number>();
  const alive = useRef(true);
  const asking = useRef(false);

  // Fechou a tela gravando: o microfone desliga e o áudio pela metade não vai a lugar nenhum.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearInterval(timer.current);
      const r = rec.current;
      if (r && r.state !== 'inactive') {
        r.onstop = null;
        r.stop();
        r.stream.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  const start = async () => {
    if (asking.current || rec.current?.state === 'recording') return;
    asking.current = true;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).finally(() => (asking.current = false));
    // Fechou a tela enquanto o aparelho pedia a permissão: o microfone não fica ligado.
    if (!alive.current) return stream.getTracks().forEach((tr) => tr.stop());
    const chunks: Blob[] = [];
    const off = () => stream.getTracks().forEach((tr) => tr.stop());
    let r: MediaRecorder;
    try {
      r = new MediaRecorder(stream, o.bits ? { audioBitsPerSecond: o.bits } : undefined);
    } catch (e) {
      // O gravador não abriu: o microfone não fica ligado.
      off();
      throw e;
    }
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      off();
      window.clearInterval(timer.current);
      setRecording(false);
      const type = r.mimeType || 'audio/webm';
      const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      void onDone(new Blob(chunks, { type }), `audio-${stamp}.${ext}`);
    };
    try {
      r.start();
    } catch (e) {
      off();
      throw e;
    }
    rec.current = r;
    setSeconds(0);
    setRecording(true);
    const since = Date.now();
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - since) / 1000);
      setSeconds(s);
      if (o.max && s >= o.max && r.state === 'recording') r.stop();
    }, 1000);
  };

  return { supported, recording, seconds, start, stop: () => rec.current?.stop() };
}
