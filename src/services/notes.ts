import { sound } from '@/features/focus/sound';

/** Sons do treino, feitos no próprio aparelho: a corda tocada e o metrônomo. */
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
function pluck(ctx: AudioContext, midi: number, at: number) {
  const g = ctx.createGain();
  g.connect(ctx.destination);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.28, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
  for (const [n, type, v] of [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.15]] as const) {
    const o = ctx.createOscillator();
    const own = ctx.createGain();
    own.gain.value = v;
    o.type = type;
    o.frequency.value = hz(midi) * n;
    o.connect(own).connect(g);
    o.start(at);
    o.stop(at + 1.5);
  }
}
/** Notas uma depois da outra ou todas juntas. Precisa vir de um toque. */
export function playNotes(notes: readonly number[], together = false): boolean {
  sound.unlock();
  const ctx = sound.context;
  if (!ctx) return false;
  notes.forEach((n, i) => pluck(ctx, n, ctx.currentTime + 0.05 + (together ? i * 0.02 : i * 0.65)));
  return true;
}

/** Quatro cliques para entrar no ritmo. Devolve o segundo em que cai a primeira batida da pessoa. */
export function countIn(bpm: number, beats = 4): { ctx: AudioContext; start: number } | null {
  sound.unlock();
  const ctx = sound.context;
  if (!ctx) return null;
  const from = ctx.currentTime + 0.25;
  for (let i = 0; i < beats; i++) click(ctx, from + (i * 60) / bpm, i === 0);
  return { ctx, start: from + (beats * 60) / bpm };
}
function click(ctx: AudioContext, at: number, first: boolean) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = first ? 1500 : 1000;
  g.gain.setValueAtTime(first ? 0.4 : 0.25, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  o.connect(g).connect(ctx.destination);
  o.start(at);
  o.stop(at + 0.06);
}

/** Metrônomo: marca os cliques um pouco antes, para não atrasar quando a tela está ocupada. */
export class Metronome {
  private timer = 0;
  private next = 0;
  private beat = 0;
  bpm = 60;
  constructor(private onBeat: (beat: number) => void) {}
  get running() {
    return this.timer !== 0;
  }
  start(): boolean {
    sound.unlock();
    const ctx = sound.context;
    if (!ctx || this.timer) return !!this.timer;
    this.next = ctx.currentTime + 0.1;
    this.beat = 0;
    const step = () => {
      // Voltou de uma pausa do sistema: recomeça daqui, sem disparar os cliques perdidos.
      if (this.next < ctx.currentTime - 0.5) this.next = ctx.currentTime + 0.05;
      while (this.next < ctx.currentTime + 0.15) {
        click(ctx, this.next, this.beat % 4 === 0);
        const b = this.beat % 4;
        window.setTimeout(() => this.timer && this.onBeat(b), Math.max(0, (this.next - ctx.currentTime) * 1000));
        this.next += 60 / this.bpm;
        this.beat++;
      }
    };
    step();
    this.timer = window.setInterval(step, 50);
    return true;
  }
  stop() {
    window.clearInterval(this.timer);
    this.timer = 0;
  }
}
/** Abre a busca certa no YouTube. O ROUTIG não vê o que você assiste. */
export const youtubeSearch = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
