/* O pincel do mundo em blocos: sorteio que sempre dá igual, ruído, pontilhado e as cores de cada hora. */

export type RGB = [number, number, number];
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (a: number, b: number, v: number) => {
  const x = clamp((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

/** Um sorteio de 0 a 1 que depende só do lugar: o mundo sai igual em todo aparelho. */
export function rand(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const ease = (t: number) => t * t * (3 - 2 * t);
export function noise(x: number, y: number): number {
  const a = Math.floor(x);
  const b = Math.floor(y);
  const u = ease(x - a);
  const v = ease(y - b);
  return (rand(a, b) * (1 - u) + rand(a + 1, b) * u) * (1 - v) + (rand(a, b + 1) * (1 - u) + rand(a + 1, b + 1) * u) * v;
}
export function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y) * amp;
    total += amp;
    x = x * 2 + 17.3;
    y = y * 2 + 9.1;
    amp *= 0.5;
  }
  return sum / total;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
export const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)]!;

export type Hour = 'dawn' | 'day' | 'dusk' | 'night';
export interface Mood {
  sun: string;
  power: number;
  dir: [number, number, number];
  sky: string;
  ground: string;
  fill: number;
  fog: string;
  /** Faróis, janelas acesas e postes. */
  lamps: number;
}
export const MOODS: Record<Hour, Mood> = {
  dawn: { sun: '#ffd9a8', power: 3.8, dir: [0.6, 0.45, -0.2], sky: '#bcd0f4', ground: '#7a6a62', fill: 2.1, fog: '#f0d3b4', lamps: 0.25 },
  day: { sun: '#ffedc4', power: 3.5, dir: [-0.5, 0.75, 0.15], sky: '#b5d6ff', ground: '#6b7a4e', fill: 1.8, fog: '#cfe3f0', lamps: 0.08 },
  dusk: { sun: '#ffac62', power: 5.4, dir: [-0.62, 0.55, -0.1], sky: '#c7a2e6', ground: '#8a5468', fill: 2.6, fog: '#e88a68', lamps: 0.75 },
  night: { sun: '#8fb2ff', power: 1.3, dir: [-0.5, 0.7, -0.5], sky: '#6a84d4', ground: '#2a2e5e', fill: 2.4, fog: '#24386c', lamps: 1.1 },
};
const SKY: Record<Hour, { ramp: string[]; cloud: string; glow: number }> = {
  dawn: { ramp: ['#3b5a9c', '#5d86bd', '#8fb4d6', '#c7d6dc', '#f6dcb8', '#ffc48c'], cloud: '#fff0dc', glow: 0.22 },
  day: { ramp: ['#2f66b8', '#4a86d0', '#6fa6e0', '#9cc6ec', '#c6e0f2', '#e2f0f4'], cloud: '#ffffff', glow: 0.1 },
  dusk: { ramp: ['#1b1546', '#2c1d5e', '#4a2873', '#74347f', '#a5427d', '#d75a6b', '#f27f55', '#fbaa55', '#ffd27a'], cloud: '#ff9a72', glow: 0.3 },
  night: { ramp: ['#060818', '#090d24', '#0d1433', '#131d45', '#1b2a59', '#263b6e', '#34507f'], cloud: '#2a3f70', glow: 0.25 },
};
export const SKY_W = 768;
export const SKY_H = 176;
/** O quanto do céu o desenho cobre, do horizonte para cima (em radianos). */
export const SKY_UP = 1.05;

/** O céu em volta do mundo, pintado ponto a ponto. O meio da largura é a frente do ônibus. */
export function paintSky(hour: Hour): Uint8Array {
  const p = SKY[hour];
  const ramp = p.ramp.map(hex);
  const cloud = hex(p.cloud);
  const out = new Uint8Array(SKY_W * SKY_H * 4);
  // Fim de tarde com dois sóis; de noite, a lua fica do lado da janela.
  const discs: Array<[number, number, number, RGB]> =
    hour === 'dusk'
      ? [[0.55, 0.13, 9, hex('#fff0b8')], [0.578, 0.2, 5.5, hex('#ffd0a0')], [0.76, 0.12, 9, hex('#fff0b8')]]
      : hour === 'night'
        ? [[0.735, 0.42, 7, hex('#eef3ff')], [0.54, 0.52, 7, hex('#eef3ff')]]
        : [[0.545, hour === 'dawn' ? 0.12 : 0.62, 7, hex('#fffbe6')]];
  for (let y = 0; y < SKY_H; y++) {
    const up = 1 - y / SKY_H;
    for (let x = 0; x < SKY_W; x++) {
      let glow = 0;
      let disc: RGB | null = null;
      for (const [u, h, r, c] of discs) {
        const d = Math.hypot(x - u * SKY_W, (up - h) * SKY_H);
        glow = Math.max(glow, Math.exp(-d / 34));
        if (d < r) disc = c;
      }
      const at = clamp(Math.pow(1 - up, 1.5) + glow * p.glow) * (ramp.length - 1) + dither(x, y) * 0.9;
      let c = ramp[clamp(Math.round(at), 0, ramp.length - 1)]!;
      const n = fbm(x * 0.022, y * 0.085 + 3, 5);
      if (disc) c = disc;
      else if (n + dither(x, y) * 0.03 > 0.57 + up * 0.05) c = mix(c, cloud, (hour === 'day' ? 0.85 : 0.42) * (1 - up * 0.4));
      else if ((hour === 'night' || (hour === 'dusk' && up > 0.55)) && rand(x, y * 7) > 0.9945) c = [235, 240, 255];
      const i = ((SKY_H - 1 - y) * SKY_W + x) * 4;
      out[i] = c[0];
      out[i + 1] = c[1];
      out[i + 2] = c[2];
      out[i + 3] = 255;
    }
  }
  return out;
}

/** As duas horas entre as quais o relógio está, e quanto já andou de uma para a outra. */
export function hourMix(minutes: number): [Hour, Hour, number] {
  const marks: Array<[number, Hour]> = [[0, 'night'], [300, 'night'], [370, 'dawn'], [430, 'dawn'], [520, 'day'], [980, 'day'], [1060, 'dusk'], [1110, 'dusk'], [1180, 'night'], [1440, 'night']];
  const i = Math.max(1, marks.findIndex(([m]) => m > minutes));
  const [a, from] = marks[i - 1]!;
  const [b, to] = marks[i]!;
  return [from, to, clamp((minutes - a) / (b - a))];
}
