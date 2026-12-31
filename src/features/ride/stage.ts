import * as T from 'three';
import { PLACES } from '@/domain/ride';
import { clamp, hourMix, smooth } from './pixel';
import { buildWorld, railX, roadX, roadY, type World } from './world';

/* Um palco só para o app inteiro: a mesma imagem vai do banco do ônibus para o mapa e para a janela do foco, sem cortar. */

export type View = 'seat' | 'out' | 'map' | 'window';
export interface RideState {
  /** Onde o ônibus está na estrada. */
  p: number;
  view: View;
  /** O centro do mapa. */
  mapP: number;
  /** Minutos do dia: o céu acompanha o relógio de verdade. */
  minutes: number;
  /** Anda sozinho (foco correndo). */
  driving: boolean;
  still: boolean;
}
export interface Pin {
  id: string;
  x: number;
  y: number;
}
interface Shot {
  pos: T.Vector3;
  at: T.Vector3;
  fov: number;
  near: number;
  far: number;
  fog: [number, number];
  span: number;
  scale: number;
  veil: number;
}

const FILTER = `varying vec2 v;uniform sampler2D t,d;uniform vec2 s;uniform float n,f,dark;
float L(vec2 p){float z=texture2D(d,p).x;return n*f/(f-z*(f-n));}
float B(vec2 p){vec2 q=mod(floor(p),4.);vec2 a=mod(q,2.),b=floor(q/2.);float m=mod(a.x+a.y,2.)*2.+a.y,k=mod(b.x+b.y,2.)*2.+b.y;return(m*4.+k+.5)/16.-.5;}
void main(){vec2 e=1./s;vec3 c=texture2D(t,v).rgb;float z=L(v);float o=max(L(v+vec2(e.x,0.)),max(L(v-vec2(e.x,0.)),max(L(v+vec2(0.,e.y)),L(v-vec2(0.,e.y)))))-z;
c*=1.-.34*step(.07*z*.4+(z<3.?.12:.9),o)*step(z,90.);
vec3 g=vec3(0.);for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec3 k=texture2D(t,v+vec2(float(i),float(j))*e*2.2).rgb;g+=max(k-1.25,0.)*exp(-float(i*i+j*j)*.25);}c+=g*.12;
c=c/(1.+max(max(c.r,c.g),c.b)*.16)*1.08;c=pow(max(c,0.),vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.16);
vec2 u=v-.5;c*=(1.-dot(u,u)*.42)*(1.-dark);c=floor(c*22.+B(gl_FragCoord.xy)*.9+.5)/22.;gl_FragColor=vec4(c,1.);}`;

/** Quantos segundos a câmera leva de um lugar ao outro. */
const TRAVEL: Record<string, number> = { 'seat>map': 3.4, 'map>seat': 2.6, 'out>map': 2.4, 'map>out': 2.2 };
const FAR = 760;

export class Stage {
  readonly canvas = document.createElement('canvas');
  onPins: ((pins: Pin[]) => void) | null = null;
  private renderer: T.WebGLRenderer;
  private world: World;
  private target: T.WebGLRenderTarget;
  private quad = new T.Scene();
  private flat = new T.Camera();
  private filter: T.ShaderMaterial;
  private cam = new T.PerspectiveCamera(50, 1, 0.05, FAR);
  private state: RideState = { p: 1, view: 'seat', mapP: 1, minutes: 720, driving: false, still: false };
  private from: Shot | null = null;
  private fromView: View = 'seat';
  private moved = 99;
  private p = -1;
  private mapP = 1;
  private loop = 0;
  private last = 0;
  private time = 0;
  private drive = 0;
  private warpAt = -99;
  private trainAt = -99;
  private frame = 0;
  private lost = false;
  private shade = -99;
  private size: [number, number] = [0, 0];
  private seen = true;
  private watch: IntersectionObserver;

  constructor() {
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;image-rendering:pixelated';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.renderer = new T.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'default' });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.world = buildWorld();
    this.target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(4, 4) });
    this.filter = new T.ShaderMaterial({
      depthTest: false,
      uniforms: { t: { value: this.target.texture }, d: { value: this.target.depthTexture }, s: { value: new T.Vector2(4, 4) }, n: { value: 1 }, f: { value: FAR }, dark: { value: 0 } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: FILTER,
    });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.filter);
    quad.frustumCulled = false;
    this.quad.add(quad);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.wake();
    });
    this.watch = new IntersectionObserver((list) => {
      this.seen = list.at(-1)!.isIntersecting;
      if (this.seen) this.wake();
    });
    this.watch.observe(this.canvas);
    document.addEventListener('visibilitychange', () => !document.hidden && this.wake());
  }

  /** Muda o lugar da tela onde o mundo aparece; a imagem é sempre a mesma. */
  attach(host: HTMLElement): void {
    if (this.canvas.parentElement !== host) host.appendChild(this.canvas);
    this.fit();
    this.wake();
  }
  set(next: Partial<RideState>): void {
    const was = this.state;
    // O ponto de partida é onde a câmera está agora, antes de trocar de vista.
    const turn = !!next.view && next.view !== was.view;
    if (turn && this.moved < 90) this.go(was.view);
    this.state = { ...was, ...next };
    if (this.p < 0) {
      this.p = this.state.p;
      this.mapP = this.state.mapP;
    }
    this.wake();
  }
  private go(view: View): void {
    this.from = this.shotNow();
    this.fromView = view;
    this.moved = 0;
  }
  /** O salto das estrelas, quando o foco começa. */
  warp(): void {
    if (!this.state.still) this.warpAt = this.time;
  }
  /** O trem de prata passa ao lado: uma parada feita. */
  passTrain(): void {
    if (!this.state.still) this.trainAt = this.time;
    this.wake();
  }
  fit(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    const dot = Math.max(2, Math.round(Math.max(w / 330, h / 520)));
    const [a, b] = [Math.ceil(w / dot), Math.ceil(h / dot)];
    if (a === this.size[0] && b === this.size[1]) return;
    this.size = [a, b];
    this.renderer.setSize(a, b, false);
    this.target.setSize(a, b);
    this.filter.uniforms.s!.value.set(a, b);
    this.cam.aspect = a / b;
  }

  /** Numa faixa larga (iPad), abre para os lados sem entortar. */
  private wide(fov: number): number {
    return Math.min(fov, (2 * Math.atan(Math.tan((49 * Math.PI) / 180) / this.cam.aspect) * 180) / Math.PI);
  }
  private shot(view: View): Shot {
    const bus = this.world.bus;
    const tall = this.cam.aspect < 0.8;
    const inBus = (x: number, y: number, z: number) => new T.Vector3(x, y, z).applyEuler(bus.rotation).add(bus.position);
    const sway = this.state.still ? 0 : Math.sin(this.time * 0.7) * 0.006;
    if (view === 'seat') return { pos: inBus(0.02 + sway, 1.15 + sway * 0.6, -0.3), at: inBus(sway * 2, 0.9, -1.5), fov: tall ? 78 : this.wide(72), near: 0.05, far: FAR, fog: [22, 105], span: 30, scale: 1, veil: 0 };
    if (view === 'window') return { pos: inBus(-0.3, 1.06 + sway, 0.12), at: inBus(1.2, 1.0 + sway * 2, -0.02), fov: tall ? 72 : 52, near: 0.05, far: FAR, fog: [22, 120], span: 34, scale: 1, veil: 0 };
    if (view === 'out') {
      const p = this.p;
      return { pos: new T.Vector3(roadX(p - 9) + 2.6, roadY(p) + 4.4, -p + 9.5), at: new T.Vector3(roadX(p + 7), roadY(p + 5) + 1.4, -p - 7), fov: this.wide(46), near: 0.5, far: FAR, fog: [28, 125], span: 32, scale: 1, veil: 0 };
    }
    const c = this.mapP;
    const x = roadX(c) * 0.4;
    const far = tall ? 1 : 0.78;
    return { pos: new T.Vector3(x + 44 * far, 92 * far, -c + 82 * far), at: new T.Vector3(x, 2, -c - 4), fov: tall ? 40 : 36, near: 6, far: FAR, fog: [190, 420], span: 82, scale: 2.1, veil: 1 };
  }
  private shotNow(): Shot {
    const end = this.shot(this.state.view);
    const key = `${this.fromView}>${this.state.view}`;
    const k = this.state.still ? 1 : clamp(this.moved / (TRAVEL[key] ?? 1.8));
    if (!this.from || k >= 1) return end;
    const ease = k * k * k * (k * (6 * k - 15) + 10);
    const a = this.from;
    const pos = a.pos.clone().lerp(end.pos, ease);
    const at = a.at.clone().lerp(end.at, ease);
    const inside = (v: View) => v === 'seat' || v === 'window';
    if (inside(this.fromView) !== inside(this.state.view)) {
      // Sai (ou entra) por trás do ônibus, olhando para a frente, e só então sobe.
      const back = this.shot('out');
      const u = 1 - ease;
      pos.copy(a.pos).multiplyScalar(u * u).addScaledVector(back.pos, 2 * u * ease).addScaledVector(end.pos, ease * ease);
      at.copy(a.at).multiplyScalar(u * u).addScaledVector(back.at, 2 * u * ease).addScaledVector(end.at, ease * ease);
    }
    const num = (x: number, y: number, e = ease) => x + (y - x) * e;
    const out = pos.distanceTo(this.world.bus.position) > 14;
    return { pos, at, fov: num(a.fov, end.fov), near: out ? 2 : 0.05, far: FAR, fog: [num(a.fog[0], end.fog[0]), num(a.fog[1], end.fog[1])], span: num(a.span, end.span), scale: num(a.scale, end.scale, smooth(0.45, 1, ease)), veil: num(a.veil, end.veil, end.veil ? smooth(0.6, 1, ease) : smooth(0, 0.45, ease)) };
  }

  wake(): void {
    if (this.loop || this.lost) return;
    this.last = performance.now();
    this.loop = requestAnimationFrame(this.tick);
  }
  private tick = (now: number): void => {
    this.loop = 0;
    if (document.hidden || !this.seen || !this.canvas.isConnected || this.lost) return;
    const busy = this.moved < 4 || this.time - this.warpAt < 3 || this.time - this.trainAt < 7 || Math.abs(this.state.mapP - this.mapP) > 0.05;
    // Parado, o mundo respira devagar: poupa a bateria.
    const pace = this.state.still ? 0 : busy ? 24 : 12;
    if (pace && now - this.last < 1000 / pace - 3) {
      this.loop = requestAnimationFrame(this.tick);
      return;
    }
    const dt = Math.min(0.12, (now - this.last) / 1000);
    this.last = now;
    this.draw(dt);
    if (pace) this.loop = requestAnimationFrame(this.tick);
  };
  /** Desenha um quadro. */
  draw(dt: number): void {
    if (!this.size[0]) this.fit();
    if (!this.size[0]) return;
    const s = this.state;
    const w = this.world;
    this.time += dt;
    this.moved += this.moved >= 90 ? 0 : dt;
    const slow = s.still ? 1 : 1 - Math.exp(-dt * 0.9);
    // O ônibus nunca anda de ré.
    this.p += Math.max(0, s.p - this.p) * slow;
    this.mapP += (s.mapP - this.mapP) * (s.still ? 1 : 1 - Math.exp(-dt * 6));
    // No foco, o ônibus passeia pelo trecho já vivido; no fim dele, um túnel leva de volta ao começo.
    const lap = Math.max(30, s.p - 2);
    let p = this.p;
    let dark = 0;
    if (s.view === 'window' && !s.still) {
      if (s.driving) this.drive += dt * 0.95;
      const at = (((this.p - 1 + this.drive) % lap) + lap) % lap;
      p = 1 + at;
      if (this.drive > 0) dark = Math.max(smooth(lap - 2.5, lap - 0.6, at), this.drive > lap / 2 || at < this.p - 1 ? 1 - smooth(0.6, 2.5, at) : 0);
    } else {
      // Voltar da janela também passa pelo túnel: a paisagem muda no escuro.
      if (this.fromView === 'window' && this.drive > 1) dark = 1 - smooth(0.1, 0.9, this.moved);
      if (this.moved > 1) this.drive = 0;
    }
    const moving = s.driving || Math.abs(s.p - this.p) > 0.04;
    w.place(p, this.time, moving, 1);
    const shot = this.moved >= 90 ? this.shot(s.view) : this.shotNow();
    if (this.moved >= 90) this.moved = 5;
    w.bus.scale.setScalar(shot.scale);
    const inside = w.bus.worldToLocal(shot.pos.clone());
    const cabin = Math.abs(inside.x) < 0.62 && Math.abs(inside.z) < 1.62 && inside.y < 1.7;
    w.cabin.visible = cabin;
    w.shell.visible = !cabin;
    const c = this.cam;
    c.position.copy(shot.pos);
    c.lookAt(shot.at);
    c.fov = shot.fov;
    c.near = shot.near;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    const since = this.time - this.warpAt;
    const warp = since < 2.4 ? smooth(0, 0.7, since) * (1 - smooth(1.3, 2.4, since)) : 0;
    const map = s.view === 'map' || this.fromView === 'map';
    const center = map && shot.span > 50 ? shot.at : w.bus.position;
    w.look({ hours: hourMix(s.minutes), center, fog: shot.fog, span: Math.round(shot.span), veil: s.p + 9, veilAmount: shot.veil, time: this.time, rain: false, warp });
    w.stopSign.position.set(roadX(s.p + 3.4) + 1.9, roadY(s.p + 3.4) - 0.1, -(s.p + 3.4));
    w.stopSign.visible = s.view !== 'window';
    const ride = this.time - this.trainAt;
    // Uma parada feita: o trem passa. No foco e no mapa ele também cruza de vez em quando.
    const again = this.time % 70;
    w.train(ride < 7 ? p - 26 + ride * 13 : (s.view === 'window' || s.view === 'map') && !s.still && again > 14 && again < 24 ? p - 30 + (again - 14) * 9 : null);
    w.flames(p - 9.5, s.view === 'out' ? 1 : 0, this.time);
    w.face(c);
    const r = this.renderer;
    // A sombra só precisa mudar quando algo anda.
    if (this.frame < 2 || Math.abs(this.shade - this.time) > (moving || ride < 7 || this.moved < 4 ? 0.12 : 2)) {
      r.shadowMap.needsUpdate = true;
      this.shade = this.time;
    }
    this.frame++;
    this.filter.uniforms.n!.value = c.near;
    this.filter.uniforms.dark!.value = dark;
    r.setRenderTarget(this.target);
    r.render(w.scene, c);
    r.setRenderTarget(null);
    r.render(this.quad, this.flat);
    if (this.onPins) this.onPins(s.view === 'map' ? this.pins() : []);
  }
  private pins(): Pin[] {
    const v = new T.Vector3();
    const list = PLACES.map((x) => ({ id: x.id as string, at: v.clone().set(roadX(x.at), x.up, -x.at) }));
    return list.map(({ id, at }) => {
      at.project(this.cam);
      return { id, x: at.x / 2 + 0.5, y: 0.5 - at.y / 2 };
    });
  }
  /** Só para conferir em teste de tela: as medidas do último quadro. */
  info() {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, size: this.size, frame: this.frame, moved: this.moved, rail: railX(this.p) };
  }
}

let stage: Stage | null | undefined;
/** O palco, criado uma vez. Sem 3D no aparelho, devolve nada e o app usa o desenho de antes. */
export function getStage(): Stage | null {
  if (stage === undefined) {
    try {
      stage = new Stage();
    } catch {
      stage = null;
    }
  }
  return stage;
}
