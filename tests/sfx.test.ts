import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Áudio de mentira: anota o que tocou, em que volume e de onde começou. */
function fakeAudio() {
  const log: Array<{ volume: number; offset: number; stopped: boolean }> = [];
  class Ctx {
    state = 'running';
    currentTime = 0;
    destination = {};
    createGain() {
      return { gain: { value: 1, setTargetAtTime: vi.fn() }, connect: vi.fn() };
    }
    createBufferSource() {
      let gain: { gain: { value: number } };
      let entry: (typeof log)[number];
      return { buffer: null, connect: (g: typeof gain) => (gain = g), start: (_: number, offset: number) => log.push((entry = { volume: gain.gain.value, offset, stopped: false })), stop: () => (entry.stopped = true) };
    }
    decodeAudioData(_: ArrayBuffer, ok: (b: unknown) => void) {
      // 25 ms de silêncio do MP3 antes do som.
      const d = new Float32Array(1000);
      d.fill(0.5, 25);
      ok({ sampleRate: 1000, getChannelData: () => d });
    }
  }
  vi.stubGlobal('AudioContext', Ctx);
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new ArrayBuffer(8))));
  return log;
}

describe('efeitos sonoros', () => {
  let sfx: typeof import('@/services/sfx');
  let log: ReturnType<typeof fakeAudio>;
  beforeEach(async () => {
    localStorage.clear();
    vi.resetModules();
    log = fakeAudio();
    sfx = await import('@/services/sfx');
    sfx.prepareSfx();
    await new Promise((r) => setTimeout(r, 5));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('toca sem o silêncio do começo e um som novo apaga o anterior', () => {
    expect(sfx.playSfx('start')).toBe(true);
    expect(log[0]).toMatchObject({ volume: 0.7, stopped: false });
    expect(log[0]!.offset).toBeCloseTo(0.023);
    sfx.playSfx('pause');
    expect(log.map((l) => l.stopped)).toEqual([true, false]);
  });

  it('três versões de cada som, sem repetir a última', async () => {
    const played: unknown[] = [];
    const Ctx = AudioContext as unknown as { prototype: { createBufferSource: () => object } };
    const make = Ctx.prototype.createBufferSource;
    Ctx.prototype.createBufferSource = function () {
      const src = make.call(this) as { buffer: unknown; start: (a: number, b: number) => void };
      const start = src.start;
      src.start = (a, b) => (played.push(src.buffer), start(a, b));
      return src;
    };
    for (let i = 0; i < 30; i++) sfx.playSfx('done');
    expect(new Set(played).size).toBe(3);
    expect(played.some((b, i) => i > 0 && b === played[i - 1])).toBe(false);
  });

  it('o toque do botão não soa por cima do som da própria ação', async () => {
    sfx.playTap();
    sfx.playSfx('pause');
    await new Promise((r) => setTimeout(r, 5));
    expect(log).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 5));
    sfx.playTap();
    await new Promise((r) => setTimeout(r, 5));
    expect(log).toHaveLength(2);
  });

  it('desligado fica mudo; dá para desligar só o toque dos botões', () => {
    sfx.saveSfxPrefs({ on: true, taps: false, volume: 0.4 });
    expect([sfx.playSfx('tap'), sfx.playSfx('done')]).toEqual([false, true]);
    expect(log[0]!.volume).toBe(0.4);
    sfx.saveSfxPrefs({ on: false, taps: true, volume: 1 });
    expect(sfx.playSfx('done')).toBe(false);
    expect(log).toHaveLength(1);
  });
});
