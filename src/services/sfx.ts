/**
 * Efeitos sonoros do app: harpa, piano e xilofone gravados de verdade, com um teclado digital feito
 * por nós, todos em ré maior (como foram feitos: docs/SONS.md). Um som por vez, no volume escolhido
 * neste aparelho. No iPhone, respeitam a chave de silencioso.
 */
import { sound } from '@/features/focus/sound';
import tap from '@/assets/sounds/toque.mp3';
import added from '@/assets/sounds/novo.mp3';
import start from '@/assets/sounds/comecar.mp3';
import pause from '@/assets/sounds/pausar.mp3';
import done from '@/assets/sounds/feito.mp3';
import finish from '@/assets/sounds/fim.mp3';
import streak from '@/assets/sounds/chama.mp3';

const FILES = { tap, added, start, pause, done, finish, streak };
export type Sfx = keyof typeof FILES;
export const SFX = Object.keys(FILES) as Sfx[];

export interface SfxPrefs {
  on: boolean;
  /** O toque baixinho em cada botão. */
  taps: boolean;
  /** 0 a 1. */
  volume: number;
}

/** Preferência de cada aparelho: dá para deixar mudo no iPhone e com som no iPad. */
const KEY = 'routig.sfx';
export function loadSfxPrefs(): SfxPrefs {
  const base = { on: true, taps: true, volume: 0.7 };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SfxPrefs>;
    return { on: v.on !== false, taps: v.taps !== false, volume: typeof v.volume === 'number' ? Math.min(1, Math.max(0, v.volume)) : base.volume };
  } catch {
    return base;
  }
}
export function saveSfxPrefs(p: SfxPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* sem armazenamento: vale só até fechar */
  }
}

interface Ready {
  buffer: AudioBuffer;
  /** O MP3 começa com um silêncio curtinho: pula, para o som sair junto com o dedo. */
  skip: number;
}
const ready = new Map<Sfx, Ready>();
let loading: Promise<void> | null = null;
let playing: { src: AudioBufferSourceNode; gain: GainNode; name: Sfx } | null = null;
let lastAt = 0;

function onset(b: AudioBuffer): number {
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]!) > 0.003) return Math.max(0, i / b.sampleRate - 0.002);
  return 0;
}

/** Chamado no primeiro toque na tela (o iPhone só libera o áudio assim). */
export function prepareSfx(): void {
  if (!loadSfxPrefs().on || !sound.available) return;
  sound.unlock();
  const ctx = sound.context;
  if (!ctx) return;
  loading ??= (async () => {
    // Toca junto com a música da pessoa, em vez de parar o Spotify.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
    await Promise.all(
      SFX.map(async (name) => {
        const data = await (await fetch(FILES[name])).arrayBuffer();
        // Forma com retorno de chamada: o Safari antigo não devolve promessa.
        const buffer = await new Promise<AudioBuffer>((ok, fail) => void ctx.decodeAudioData(data, ok, fail));
        ready.set(name, { buffer, skip: onset(buffer) });
      }),
    );
  })().catch(() => {
    loading = null;
  });
}

/** Toca na hora. Um som novo apaga o anterior depressa, sem embolar. Devolve se tocou. */
export function playSfx(name: Sfx, late = false): boolean {
  const prefs = loadSfxPrefs();
  if (!prefs.on || prefs.volume === 0 || (name === 'tap' && !prefs.taps)) return false;
  prepareSfx();
  const ctx = sound.context;
  const r = ready.get(name);
  if (name !== 'tap') lastAt = Date.now();
  if (!ctx || !r) {
    // Primeiro toque depois de abrir: os sons ainda estão chegando. Toca se for logo em seguida.
    const at = Date.now();
    if (loading && !late) void loading.then(() => Date.now() - at < 350 && playSfx(name, true));
    return false;
  }
  try {
    if (playing && name !== 'tap') {
      playing.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      playing.src.stop(ctx.currentTime + 0.3);
    }
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = r.buffer;
    gain.gain.value = prefs.volume;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0, r.skip);
    if (name !== 'tap') playing = { src, gain, name };
    return true;
  } catch {
    return false;
  }
}

/** O toque dos botões só soa se o próprio botão não tocou outra coisa. */
export function playTap(): void {
  const at = Date.now();
  window.setTimeout(() => lastAt < at && playSfx('tap'), 0);
}
