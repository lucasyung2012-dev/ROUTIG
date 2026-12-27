/* O que o microfone ouviu: que nota é, quando a corda bateu e quando a música parou. Só contas; nada é gravado. */

export const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export const hzMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);
export const rms = (b: Float32Array) => Math.sqrt(b.reduce((s, x) => s + x * x, 0) / Math.max(1, b.length));

export interface Heard {
  hz: number;
  midi: number;
  /** Quanto está fora: de −50 a 50 centésimos de semitom. */
  cents: number;
  /** De 0 a 1: som de corda limpa fica perto de 1. */
  clear: number;
}
/** Acha a nota pela repetição do desenho do som (método de McLeod). `null` quando não é uma nota só. */
export function hearPitch(input: Float32Array, rate: number, low = 70, high = 1100): Heard | null {
  // Metade da resolução já basta para o violão e gasta quatro vezes menos.
  const n = Math.floor(input.length / 2);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = (input[2 * i]! + input[2 * i + 1]!) / 2;
  const sr = rate / 2;
  const mean = b.reduce((s, x) => s + x, 0) / n;
  for (let i = 0; i < n; i++) b[i]! -= mean;
  const max = Math.min(Math.floor(sr / low) + 2, n >> 1);
  const nsdf = new Float32Array(max + 1);
  for (let lag = 0; lag <= max; lag++) {
    let ac = 0;
    let en = 0;
    for (let i = 0; i < n - lag; i++) {
      const [x, y] = [b[i]!, b[i + lag]!];
      ac += x * y;
      en += x * x + y * y;
    }
    nsdf[lag] = en ? (2 * ac) / en : 0;
  }
  // Cada morro depois do primeiro vale é um candidato; fica o primeiro que chega perto do mais alto.
  const tops: number[] = [];
  let i = 1;
  while (i < max && nsdf[i]! > 0) i++;
  for (; i < max; i++) {
    if (nsdf[i]! <= 0) continue;
    let top = i;
    while (i < max && nsdf[i]! > 0) {
      if (nsdf[i]! > nsdf[top]!) top = i;
      i++;
    }
    if (top > 1 && top < max) tops.push(top);
  }
  if (!tops.length) return null;
  const best = Math.max(...tops.map((x) => nsdf[x]!));
  const at = tops.find((x) => nsdf[x]! >= best * 0.93)!;
  const [l, c, r] = [nsdf[at - 1]!, nsdf[at]!, nsdf[at + 1]!];
  const d = l - 2 * c + r;
  const lag = at + (d ? (l - r) / (2 * d) : 0);
  const hz = sr / lag;
  if (hz < low || hz > high) return null;
  const m = hzMidi(hz);
  const midi = Math.round(m);
  return { hz, midi, cents: Math.round((m - midi) * 100), clear: c };
}

/** Junta várias leituras: só diz a nota quando ela firma, e uma vez por toque. */
export class NoteFinder {
  private last = -1;
  private times = 0;
  private told = -1;
  private quiet = 0;
  push(h: Heard | null, level: number, floor: number): number | null {
    if (!h || h.clear < 0.88 || level < floor) {
      this.times = 0;
      this.last = -1;
      if (++this.quiet > 4) this.told = -1;
      return null;
    }
    this.quiet = 0;
    this.times = h.midi === this.last ? this.times + 1 : 1;
    this.last = h.midi;
    if (this.times < 3 || h.midi === this.told) return null;
    this.told = h.midi;
    return h.midi;
  }
  /** Bateu de novo: a mesma nota pode valer outra vez. */
  again() {
    this.told = -1;
  }
}

/** Acha o instante de cada batida na corda pelo salto de volume, mesmo com a nota de antes soando. */
export class StrikeFinder {
  private hist: number[] = [];
  private lastAt = -1;
  private prev = 0;
  constructor(
    private rate: number,
    private hop = Math.round(rate * 0.004),
  ) {}
  /** `t0`: segundo em que o bloco começa. Devolve os segundos das batidas. */
  push(block: Float32Array, t0: number): number[] {
    const out: number[] = [];
    // Entre dois blocos pode faltar um pedacinho de som: esse salto não é uma batida.
    this.prev = block[0] ?? 0;
    for (let i = 0; i + this.hop <= block.length; i += this.hop) {
      let e = 0;
      // A diferença entre amostras realça o ataque, que é agudo, e apaga o grave que ainda soa.
      for (let k = 0; k < this.hop; k++) {
        const x = block[i + k]!;
        e += (x - this.prev) ** 2;
        this.prev = x;
      }
      const v = Math.sqrt(e / this.hop);
      const t = t0 + i / this.rate;
      const recent = this.hist.slice(-14, -1);
      const base = recent.length ? recent.reduce((a, x) => a + x, 0) / recent.length : v;
      if (this.hist.length > 6 && v > 0.0025 && v > base * 2.2 && t - this.lastAt > 0.11) {
        out.push(t);
        this.lastAt = t;
      }
      this.hist.push(v);
      if (this.hist.length > 40) this.hist.shift();
    }
    return out;
  }
}

/** Sabe se a pessoa está tocando e avisa quando ela para. */
export class PlayWatch {
  private low = 0.02;
  private since: number | null = null;
  private loud = 0;
  constructor(private pause = 2.2) {}
  get floor() {
    return Math.max(0.004, this.low * 2.5);
  }
  get playing() {
    return this.since !== null;
  }
  push(level: number, t: number): { from: number; to: number } | null {
    this.low = level < this.low ? this.low * 0.8 + level * 0.2 : Math.min(0.02, this.low * 1.002);
    if (level > this.floor) {
      this.since ??= t;
      this.loud = t;
      return null;
    }
    if (this.since === null || t - this.loud < this.pause) return null;
    const run = { from: this.since, to: this.loud };
    this.since = null;
    // Uma cadeira arrastada não é música.
    return run.to - run.from >= 1.5 ? run : null;
  }
}

export interface Timing {
  /** De cada batida, quanto saiu antes (−) ou depois (+), em milissegundos. `null`: não tocou. */
  each: Array<number | null>;
  hits: number;
  /** Quanto varia em volta da batida, em milissegundos. */
  spread: number;
  /** Andamento que saiu de verdade. */
  bpm: number;
  verdict: 'steady' | 'rushed' | 'dragged' | 'loose' | 'few';
}
/**
 * Compara as batidas ouvidas com as pedidas. O atraso fixo do aparelho (e do fone) aparece igual em todas:
 * por isso ele é descontado, e o que se mede é a firmeza e se o andamento correu ou caiu.
 */
export function judgeTiming(strikes: readonly number[], start: number, bpm: number, beats: number): Timing {
  const T = 60 / bpm;
  const pairs: Array<{ k: number; t: number }> = [];
  // O atraso do aparelho: o que alinha mais batidas de uma vez.
  let shift = 0;
  let best = -1;
  for (let s = -0.1; s <= Math.min(0.35, T * 0.45); s += 0.01) {
    const n = strikes.filter((t) => {
      const x = (t - start - s) / T;
      return x > -0.3 && x < beats - 0.7 && Math.abs(x - Math.round(x)) < 0.14;
    }).length;
    if (n > best) [best, shift] = [n, s];
  }
  const used = new Set<number>();
  let drift = shift;
  for (let k = 0; k < beats; k++) {
    const want = start + k * T + drift;
    const near = strikes.map((t, i) => ({ t, i, d: Math.abs(t - want) })).filter((x) => !used.has(x.i) && x.d < T * 0.34).sort((a, b) => a.d - b.d)[0];
    if (!near) continue;
    used.add(near.i);
    pairs.push({ k, t: near.t });
    // Segue quem está acelerando ou caindo aos poucos.
    drift += (near.t - want) * 0.6;
  }
  const each: Array<number | null> = Array.from({ length: beats }, () => null);
  if (pairs.length < Math.max(4, beats * 0.5)) return { each, hits: pairs.length, spread: 0, bpm, verdict: 'few' };
  const mk = pairs.reduce((a, p) => a + p.k, 0) / pairs.length;
  const mt = pairs.reduce((a, p) => a + p.t, 0) / pairs.length;
  const slope = pairs.reduce((a, p) => a + (p.k - mk) * (p.t - mt), 0) / pairs.reduce((a, p) => a + (p.k - mk) ** 2, 0);
  const own = 60 / slope;
  const off = pairs.map((p) => p.t - (start + p.k * T));
  const mid = [...off].sort((a, b) => a - b)[off.length >> 1]!;
  pairs.forEach((p, i) => (each[p.k] = Math.round((off[i]! - mid) * 1000)));
  const spread = Math.round(Math.sqrt(pairs.reduce((a, p) => a + (p.t - (mt + slope * (p.k - mk))) ** 2, 0) / pairs.length) * 1000);
  const change = own / bpm - 1;
  return { each, hits: pairs.length, spread, bpm: Math.round(own), verdict: change > 0.03 ? 'rushed' : change < -0.03 ? 'dragged' : spread > 45 ? 'loose' : 'steady' };
}

/** As seis cordas, da mais grossa para a mais fina. */
export const STRINGS = [40, 45, 50, 55, 59, 64] as const;
export const nearString = (midi: number) => [...STRINGS].map((m, i) => ({ i, d: Math.abs(m - midi) })).sort((a, b) => a.d - b.d)[0]!.i;

/** Uma pergunta para responder tocando: cada nota certa anda; a oitava não importa. */
export function playStep(want: readonly number[], at: number, midi: number): { at: number; ok: boolean } {
  const ok = (((midi - want[at]!) % 12) + 12) % 12 === 0;
  return { at: ok ? at + 1 : at, ok };
}
