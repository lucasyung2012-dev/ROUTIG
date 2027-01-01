/*
 * A porta do motor CINE para o app. O motor só é baixado e montado quando a primeira tela pede.
 * Há uma tela de pixel só: ela muda de lugar na página, e quem abriu por último fica com ela.
 */
import type { BusFacade, BusLand } from '@/domain/busLine';

export type CineLand = BusLand;
export type CinePlan = 'lado' | 'tras' | 'alto';
export type CineEvent = 'plano' | 'chegando' | 'cartao' | 'chegou';
export interface CineSet {
  terra?: CineLand;
  /** Hora do dia, com fração: 16.5 é quatro e meia da tarde. */
  hora?: number;
  plano?: CinePlan;
  /** Troca de câmera sem a passagem animada. */
  corte?: boolean;
  /** As câmeras se revezam sozinhas. */
  diretor?: boolean;
  velocidade?: number;
  /** Sem animação: para quem pediu menos movimento. */
  calmo?: boolean;
}
export interface CineTrip {
  tipo: 'bordo' | 'parada';
  nome: string;
  minutos: number;
  hora: string;
  lugarTipo: BusFacade;
}
interface Engine {
  mount: (c: HTMLCanvasElement, o: { manual: boolean; set: Record<string, unknown> }) => unknown;
  set: (o: CineSet & { dist?: number }) => void;
  viagem: (t: CineTrip) => void;
  chegar: () => void;
  pular: () => void;
  seguir: () => void;
  quadro: (dt: number) => void;
  on: (e: CineEvent, f: () => void) => unknown;
  estado: { resta: number; rapido?: number; va: number; foco?: number | boolean; cena: unknown; plano: string };
}
interface Made {
  CINE: Engine;
  PRED: Record<string, unknown>;
  tom: () => number[] | null;
}

class Cine {
  private readonly canvas = document.createElement('canvas');
  /** Onde a tela espera quando ninguém a mostra. */
  private readonly park = document.createElement('div');
  private readonly hosts: HTMLElement[] = [];
  private readonly heard = new Map<CineEvent, Set<() => void>>();
  private readonly seen: IntersectionObserver;
  private inView = true;
  private raf = 0;
  private last = 0;
  private toned = 0;
  private calm = false;
  private left: (() => number) | null = null;

  constructor(private readonly made: Made) {
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.cssText = 'position:absolute;left:0;top:0;image-rendering:pixelated;pointer-events:none';
    this.park.append(this.canvas);
    made.CINE.mount(this.canvas, { manual: true, set: { terra: 'serra', hora: 12, plano: 'lado', corte: 1, dist: 320 } });
    // O motor deixa um atalho de teste na janela; o app não usa.
    delete (window as unknown as { quadro?: unknown }).quadro;
    for (const e of ['plano', 'chegando', 'cartao', 'chegou'] as const) made.CINE.on(e, () => this.heard.get(e)?.forEach((f) => f()));
    this.seen = new IntersectionObserver((all) => (this.inView = all.at(-1)!.isIntersecting));
  }

  /** Mostra a paisagem dentro deste elemento. Ao sair, ela volta para quem estava antes; `back` avisa esse outro. */
  attach(host: HTMLElement & { cineBack?: () => void }, back: () => void): () => void {
    host.cineBack = back;
    this.hosts.push(host);
    this.show();
    return () => {
      const mine = this.hosts.at(-1) === host;
      this.hosts.splice(this.hosts.indexOf(host), 1);
      if (!mine) return;
      this.show();
      (this.hosts.at(-1) as typeof host | undefined)?.cineBack?.();
    };
  }
  shows = (host: HTMLElement) => this.hosts.at(-1) === host;

  private show() {
    const host = this.hosts.at(-1);
    this.seen.disconnect();
    (host ?? this.park).prepend(this.canvas);
    cancelAnimationFrame(this.raf);
    if (!host) return;
    this.inView = true;
    this.seen.observe(host);
    this.fit();
    this.toned = 0;
    this.last = 0;
    this.raf = requestAnimationFrame(this.loop);
  }
  /** O motor mede o lugar quando a janela avisa que mudou de tamanho. */
  fit = () => void window.dispatchEvent(new Event('resize'));

  private readonly loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden || !this.inView) return;
    const e = this.made.CINE.estado;
    const real = (now - this.last) / 1000;
    if (this.last && real < (this.calm ? 0.5 : e.cena ? 1 / 50 : 1 / 32) - 0.002) return;
    this.last = now;
    // Quem manda no tempo é o foco do app; o motor só mostra. Ele nunca chega sozinho no meio.
    if (this.left && !e.cena) e.resta = Math.max(1, this.left());
    this.made.CINE.quadro(Math.min(0.05, real));
    if (now - this.toned < 1000) return;
    this.toned = now;
    const c = this.made.tom();
    if (c) this.hosts.at(-1)?.parentElement?.style.setProperty('--n', c.map((v) => Math.round(v * 0.6)).join(' '));
  };

  set(o: CineSet) {
    if (o.calmo !== undefined) this.calm = o.calmo;
    this.made.CINE.set(o.calmo ?? this.calm ? { ...o, velocidade: o.velocidade === undefined ? undefined : 0 } : o);
    this.toned = 0;
  }
  /** Começa a estrada. `left` diz quantos segundos faltam; sem ele, o motor conta sozinho (`fast`: quantas vezes mais rápido). */
  viagem(t: CineTrip, o: { left?: () => number; fast?: number }) {
    this.left = o.left ?? null;
    this.made.CINE.viagem({ ...t, lugarTipo: this.made.PRED[t.lugarTipo] ? t.lugarTipo : 'generico' });
    this.made.CINE.estado.rapido = o.fast ?? 1;
    if (this.calm && !o.left) this.chegar();
  }
  chegar() {
    this.made.CINE.estado.rapido = 1;
    this.made.CINE.chegar();
  }
  pular = () => this.made.CINE.pular();
  /** Sai da chegada e volta para a estrada. */
  seguir() {
    this.left = null;
    this.made.CINE.estado.rapido = 1;
    this.made.CINE.seguir();
  }
  pausa(on: boolean) {
    this.made.CINE.estado.va = on || this.calm ? 0 : 20;
    this.made.CINE.set({ diretor: !on });
  }
  get plano() {
    return this.made.CINE.estado.plano;
  }
  on(e: CineEvent, f: () => void): () => void {
    const all = this.heard.get(e) ?? new Set();
    this.heard.set(e, all.add(f));
    return () => void all.delete(f);
  }
}
export type { Cine };

let loading: Promise<Cine | null> | null = null;
/** Aparelho sem tela de desenho (ou o ambiente de teste): a página funciona igual, com fundo liso. */
export const loadCine = (): Promise<Cine | null> =>
  (loading ??= typeof IntersectionObserver === 'undefined' ? Promise.resolve(null) : import('./motor').then((m) => new Cine(m.criarMotor() as unknown as Made)).catch(() => null));
