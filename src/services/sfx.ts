/**
 * Efeitos sonoros do app: harpa, piano e xilofone gravados de verdade, com um teclado digital feito
 * por nós, todos em ré maior (como foram feitos: docs/SONS.md). Um som por vez, no volume escolhido
 * neste aparelho. No iPhone, respeitam a chave de silencioso.
 */
import { sound } from '@/features/focus/sound';

/** Várias versões de cada som (toque-1.mp3, toque-2.mp3…; as abas têm seis): a mesma nunca toca duas vezes seguidas. */
const URLS = import.meta.glob<string>('../assets/sounds/*.mp3', { eager: true, query: '?url', import: 'default' });
const NAMES = { tab: 'aba', tap: 'toque', added: 'novo', start: 'comecar', pause: 'pausar', done: 'feito', finish: 'fim', streak: 'chama' };
const FILES = Object.fromEntries(Object.entries(NAMES).map(([k, file]) => [k, Object.keys(URLS).filter((p) => p.includes(`/${file}-`)).sort().map((p) => URLS[p]!)])) as Record<keyof typeof NAMES, string[]>;
export type Sfx = keyof typeof FILES;
export const SFX = Object.keys(FILES) as Sfx[];

export interface SfxPrefs {
  on: boolean;
  /** O toque baixinho em cada botão e aba. */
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
const ready = new Map<Sfx, Ready[]>();
const lastPick = new Map<Sfx, number>();
let loading: Promise<void> | null = null;
let playing: { src: AudioBufferSourceNode; gain: GainNode; name: Sfx } | null = null;
let lastAt = 0;

function onset(b: AudioBuffer): number {
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]!) > 0.003) return Math.max(0, i / b.sampleRate - 0.002);
  return 0;
}

/** Os baixinhos: soam por baixo e não cortam nem são cortados por outro. */
const isSoft = (n: Sfx) => n === 'tap' || n === 'tab';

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
        const all = await Promise.all(
          FILES[name].map(async (url) => {
            const data = await (await fetch(url)).arrayBuffer();
            // Forma com retorno de chamada: o Safari antigo não devolve promessa.
            const buffer = await new Promise<AudioBuffer>((ok, fail) => void ctx.decodeAudioData(data, ok, fail));
            return { buffer, skip: onset(buffer) };
          }),
        );
        ready.set(name, all);
      }),
    );
  })().catch(() => {
    loading = null;
  });
}

/** Sorteia uma versão diferente da última. */
function pickVariant(name: Sfx, count: number): number {
  const last = lastPick.get(name);
  const i = last === undefined || count < 2 ? Math.floor(Math.random() * count) : (last + 1 + Math.floor(Math.random() * (count - 1))) % count;
  lastPick.set(name, i);
  return i;
}

/** Toca na hora. Um som novo apaga o anterior depressa, sem embolar. Devolve se tocou. */
export function playSfx(name: Sfx, late = false): boolean {
  const prefs = loadSfxPrefs();
  if (!prefs.on || prefs.volume === 0 || (isSoft(name) && !prefs.taps)) return false;
  prepareSfx();
  const ctx = sound.context;
  const all = ready.get(name);
  if (!isSoft(name)) lastAt = Date.now();
  if (!ctx || !all?.length) {
    // Primeiro toque depois de abrir: os sons ainda estão chegando. Toca se for logo em seguida.
    const at = Date.now();
    if (loading && !late) void loading.then(() => Date.now() - at < 350 && playSfx(name, true));
    return false;
  }
  const r = all[pickVariant(name, all.length)]!;
  try {
    if (playing && !isSoft(name)) {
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
    if (!isSoft(name)) playing = { src, gain, name };
    return true;
  } catch {
    return false;
  }
}

/** O toque dos botões e das abas só soa se o próprio botão não tocou outra coisa. */
export function playTap(name: 'tap' | 'tab' = 'tap'): void {
  const at = Date.now();
  window.setTimeout(() => lastAt < at && playSfx(name), 0);
}

/** Deu certo em qualquer tela (salvou, concluiu): toca se a própria ação ainda não tocou nada. */
export function playSuccess(): void {
  const at = Date.now();
  window.setTimeout(() => at - lastAt > 900 && lastAt < at && playSfx('added'), 0);
}
