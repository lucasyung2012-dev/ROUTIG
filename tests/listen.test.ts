import { describe, expect, it } from 'vitest';
import { hearPitch, judgeTiming, midiHz, nearString, NoteFinder, PlayWatch, playStep, rms, StrikeFinder, STRINGS } from '@/domain/listen';

const SR = 48_000;
let h = 7;
const rnd = () => ((h = (h * 16807) % 2147483647) / 2147483647) * 2 - 1;
/** Uma corda dedilhada (Karplus-Strong), parecida com a de verdade: ataque com ruído e harmônicos que somem. */
function string(midi: number, sec: number, cents = 0, gain = 0.4): Float32Array {
  const hz = midiHz(midi + cents / 100);
  const n = Math.round(SR * sec);
  const out = new Float32Array(n);
  const p = SR / hz - 0.5;
  const size = Math.ceil(p) + 2;
  const line = new Float32Array(size).map(() => rnd());
  // Atraso com pedaço de amostra, para a afinação sair exata.
  let w = 0;
  const read = (d: number) => {
    const x = (w - d + size * 4) % size;
    const i = Math.floor(x);
    return line[i % size]! * (1 - (x - i)) + line[(i + 1) % size]! * (x - i);
  };
  let last = 0;
  for (let i = 0; i < n; i++) {
    const v = read(p);
    const y = 0.996 * (v + last) * 0.5;
    last = v;
    line[w] = y;
    w = (w + 1) % size;
    out[i] = y * gain;
  }
  return out;
}
const mix = (len: number, parts: Array<[number, Float32Array]>, noise = 0) => {
  const out = new Float32Array(Math.round(len * SR));
  for (const [t, s] of parts) for (let i = 0, o = Math.round(t * SR); i < s.length && o + i < out.length; i++) out[o + i]! += s[i]!;
  if (noise) for (let i = 0; i < out.length; i++) out[i]! += rnd() * noise;
  return out;
};

describe('o violão ouvido', () => {
  it('acha a nota em todo o braço, mesmo com chiado', () => {
    for (let m = 40; m <= 80; m++) {
      const s = mix(0.6, [[0, string(m, 0.6)]], 0.004);
      const x = hearPitch(s.slice(12_000, 12_000 + 4096), SR)!;
      expect([m, x?.midi, Math.abs(x?.cents ?? 99) < 8]).toEqual([m, m, true]);
    }
  });
  it('mostra quanto a corda está desafinada', () => {
    for (const m of STRINGS) for (const c of [-35, -15, 15, 35]) {
      const x = hearPitch(string(m, 0.5, c).slice(9000, 9000 + 4096), SR)!;
      expect([m, c, x.midi, Math.abs(x.cents - c) <= 7]).toEqual([m, c, m, true]);
      expect(nearString(x.midi)).toBe(STRINGS.indexOf(m));
    }
  });
  it('chiado e silêncio não são nota', () => {
    const f = new NoteFinder();
    for (let i = 0; i < 40; i++) expect(f.push(hearPitch(new Float32Array(4096).map(() => rnd() * 0.05), SR), 0.03, 0.004)).toBeNull();
    expect(hearPitch(new Float32Array(4096), SR)).toBeNull();
  });
  it('diz cada nota uma vez só', () => {
    const f = new NoteFinder();
    const s = mix(2.1, [[0, string(48, 0.7)], [0.7, string(52, 0.7)], [1.4, string(55, 0.7)]]);
    const got: number[] = [];
    for (let i = 0; i + 4096 < s.length; i += 1600) {
      const b = s.slice(i, i + 4096);
      const m = f.push(hearPitch(b, SR), rms(b), 0.004);
      if (m !== null) got.push(m);
    }
    expect(got).toEqual([48, 52, 55]);
  });
  it('acha o instante de cada batida com a anterior ainda soando', () => {
    for (const gap of [0.25, 0.5, 1]) {
      const at = Array.from({ length: 12 }, (_, i) => 0.4 + i * gap);
      const s = mix(at.at(-1)! + 0.6, at.map((t, i) => [t, string([40, 52, 55, 59][i % 4]!, 1.2, 0, 0.3)]), 0.002);
      const f = new StrikeFinder(SR);
      const got: number[] = [];
      for (let i = 0; i < s.length; i += 768) got.push(...f.push(s.slice(i, i + 768), i / SR));
      expect([gap, got.length]).toEqual([gap, 12]);
      got.forEach((t, i) => expect(Math.abs(t - at[i]!)).toBeLessThan(0.012));
    }
  });
  it('pedaços de som de tamanho irregular, com falhas, não viram batida', () => {
    const at = Array.from({ length: 8 }, (_, i) => 0.4 + i * 0.6);
    const s = mix(5.5, at.map((t, i) => [t, string([45, 52, 57, 60][i % 4]!, 1.6, 0, 0.4)]), 0.001);
    const f = new StrikeFinder(SR);
    const got: number[] = [];
    for (let i = 0, k = 0; i < s.length; k++) {
      const n = [1408, 1536, 1289, 2304][k % 4]!;
      got.push(...f.push(s.slice(i, i + n), i / SR));
      i += n + (k % 5 === 0 ? 128 : 0);
    }
    expect(got).toHaveLength(8);
    got.forEach((t, i) => expect(Math.abs(t - at[i]!)).toBeLessThan(0.015));
  });
  it('julga o ritmo sem culpar o atraso do aparelho', () => {
    const play = (bpm: number, late: number, wobble = 0, drop: number[] = []) => Array.from({ length: 16 }, (_, i) => 10 + late + (i * 60) / bpm + rnd() * wobble).filter((_, i) => !drop.includes(i));
    expect(judgeTiming(play(80, 0), 10, 80, 16)).toMatchObject({ verdict: 'steady', hits: 16, bpm: 80 });
    for (const late of [0.06, 0.15, 0.25]) expect(judgeTiming(play(80, late), 10, 80, 16)).toMatchObject({ verdict: 'steady', hits: 16 });
    expect(judgeTiming(play(86, 0.05), 10, 80, 16)).toMatchObject({ verdict: 'rushed', bpm: 86 });
    expect(judgeTiming(play(75, 0.05), 10, 80, 16)).toMatchObject({ verdict: 'dragged', bpm: 75 });
    expect(judgeTiming(play(80, 0.05, 0.11), 10, 80, 16).verdict).toBe('loose');
    const holes = judgeTiming(play(80, 0.05, 0, [3, 9]), 10, 80, 16);
    expect([holes.verdict, holes.hits, holes.each[3], holes.each[9]]).toEqual(['steady', 14, null, null]);
    expect(judgeTiming([10, 11], 10, 80, 16).verdict).toBe('few');
  });
  it('colcheias entre as batidas não atrapalham', () => {
    const s = Array.from({ length: 32 }, (_, i) => 10.08 + (i * 60) / 160);
    expect(judgeTiming(s, 10, 80, 16)).toMatchObject({ verdict: 'steady', hits: 16 });
  });
  it('percebe quando a música para', () => {
    const w = new PlayWatch(2);
    const runs: Array<{ from: number; to: number }> = [];
    for (let t = 0; t < 30; t += 0.05) {
      const on = (t > 3 && t < 12) || (t > 13 && t < 15) || (t > 20 && t < 24) || (t > 27 && t < 27.3);
      const r = w.push(on ? 0.05 : 0.002, t);
      if (r) runs.push(r);
    }
    expect(runs.map((r) => [Math.round(r.from), Math.round(r.to)])).toEqual([[3, 15], [20, 24]]);
  });
  it('responde tocando em qualquer oitava', () => {
    expect(playStep([48, 52, 55], 0, 60)).toEqual({ at: 1, ok: true });
    expect(playStep([48, 52, 55], 1, 41)).toEqual({ at: 1, ok: false });
  });
});
