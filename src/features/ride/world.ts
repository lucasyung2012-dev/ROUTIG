import * as T from 'three';
import { clamp, fbm, MOODS, noise, paintSky, rand, SKY_H, SKY_UP, SKY_W, smooth, type Hour } from './pixel';

/* O mundo em blocos: a estrada, os quatro lugares, o ônibus por fora e por dentro, e o trem de prata. */

const X0 = -74;
const X1 = 74;
const P0 = -34;
const P1 = 206;
const CHUNK = 40;

/** A curva da estrada: `p` cresce para a frente (no 3D, para o fundo). */
export const roadX = (p: number) => Math.sin(p * 0.045) * 9 + Math.sin(p * 0.11 + 1) * 2.5;
export const roadY = (p: number) => 1.6 + smooth(34, 62, p) * 4.2 - smooth(100, 128, p) * 4.2;
/** O trilho do trem, à direita, em cima do viaduto. */
export const railX = (p: number) => 13 + roadX(p) * 0.65;
/** Baixo o bastante para o trem passar inteiro na janela do ônibus. */
export const RAIL_Y = 3.4;

function natural(x: number, p: number, d: number): number {
  const n = fbm(x * 0.07 + 9, p * 0.07 + 3, 4);
  let h = 0.9 + n * 2.4;
  const wob = (fbm(x * 0.09 + 60, p * 0.09 + 2, 3) - 0.5) * 1.5;
  const lakes = Math.min(Math.hypot((x - roadX(24) - 19) / 14, (p - 22) / 17), Math.hypot((x - roadX(30) + 24) / 15, (p - 34) / 11));
  h -= (1 - smooth(0.75, 1.12, lakes + wob)) * smooth(3.4, 7, d) * 3.4 * (0.6 + n);
  const m = smooth(38, 60, p) * (1 - smooth(98, 122, p));
  if (m > 0) {
    const a = 1 - Math.abs(noise(x * 0.075 + 5, p * 0.075) * 2 - 1);
    h += m * (3.2 + (a * a * 0.75 + fbm(x * 0.16, p * 0.16 + 7, 3) * 0.4 - 0.12) * 12 * smooth(4, 17, d));
  }
  h -= smooth(158, 172, p) * smooth(3, 9, d) * 4;
  // Embaixo do viaduto o morro não passa do trilho.
  const r = smooth(2, 6, Math.abs(x - railX(p)));
  return Math.min(h, 1.5 + r * 20);
}
export function groundAt(x: number, p: number): number {
  const d = Math.abs(x - roadX(p));
  const k = smooth(1.9, 5.5, d);
  const flat = roadY(p) - 0.35;
  return Math.round((d < 2 ? flat : flat * (1 - k) + natural(x, p, d) * k) * 2) / 2;
}

const color = (c: string) => new T.Color(c);
type Draw = (x: number, y: number, w: number, h: number, c: string) => void;
function texture(w: number, h: number, paint: (r: Draw) => void): T.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  paint((x, y, a, b, k) => {
    g.fillStyle = k;
    g.fillRect(x, y, a, b);
  });
  const t = new T.CanvasTexture(c);
  t.magFilter = T.NearestFilter;
  t.minFilter = T.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const gray = (v: number) => `rgb(${v},${v},${v})`;

/** O chão: só as faces que aparecem, em pedaços, para o aparelho desenhar só o que está à vista. */
function buildLand(scene: T.Scene): void {
  const top = new T.MeshLambertMaterial({ vertexColors: true, map: texture(16, 16, (r) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) r(x, y, 1, 1, gray(205 + Math.floor(rand(x >> 1, y + 3) * 3) * 17 + (rand(x, y) > 0.9 ? 16 : 0))); }) });
  const wall = new T.MeshLambertMaterial({ vertexColors: true, map: texture(16, 16, (r) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) r(x, y, 1, 1, gray(165 + Math.floor(rand(x >> 2, (y >> 2) + 9) * 4) * 16)); }) });
  wall.map!.wrapS = wall.map!.wrapT = T.RepeatWrapping;
  const W = X1 - X0 + 1;
  const heights = new Float32Array(W * (P1 - P0 + 1));
  const h = (x: number, p: number) => (x < X0 || x > X1 || p < P0 || p > P1 ? 0 : heights[(p - P0) * W + x - X0]!);
  for (let p = P0; p <= P1; p++) for (let x = X0; x <= X1; x++) heights[(p - P0) * W + x - X0] = groundAt(x, p);
  const pal = { sand: color('#e2c489'), a: color('#8fbf55'), b: color('#6da84e'), c: color('#4d8c4b'), rock: color('#8c7f86'), dark: color('#6f6577'), snow: color('#f2f1f7') };
  const tone = new T.Color();
  for (let from = P0; from <= P1; from += CHUNK) {
    const T0 = { pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[] };
    const S0 = { pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[] };
    const quad = (o: typeof T0, a: number[], b: number[], c: number[], d: number[], n: [number, number, number], uv: number[]) => {
      o.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      o.uv.push(uv[0]!, uv[1]!, uv[2]!, uv[1]!, uv[2]!, uv[3]!, uv[0]!, uv[1]!, uv[2]!, uv[3]!, uv[0]!, uv[3]!);
      for (let i = 0; i < 6; i++) {
        o.nor.push(...n);
        o.col.push(tone.r, tone.g, tone.b);
      }
    };
    for (let p = from; p < Math.min(from + CHUNK, P1 + 1); p++)
      for (let x = X0; x <= X1; x++) {
        const y = h(x, p);
        // O fundo do lago não aparece.
        const n = fbm(x * 0.13 + 40, p * 0.13, 3);
        tone.copy(y <= 0.6 ? pal.sand : y < 3.2 ? (n > 0.56 ? pal.a : n > 0.42 ? pal.b : pal.c) : y < 6.5 ? (n > 0.5 ? pal.c : pal.rock) : y < 9.6 ? (n > 0.52 ? pal.rock : pal.dark) : pal.snow).multiplyScalar(0.9 + rand(x, p) * 0.18);
        const [x0, x1, z0, z1] = [x - 0.5, x + 0.5, -p - 0.5, -p + 0.5];
        if (y > -0.4) quad(T0, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [0, 0, 1, 1]);
        const side = (o: number, a: number[], b: number[], nx: number, nz: number) => {
          if (o >= y || y < 0) return;
          const lo = Math.max(o, -0.5);
          quad(S0, [a[0]!, lo, a[1]!], [b[0]!, lo, b[1]!], [b[0]!, y, b[1]!], [a[0]!, y, a[1]!], [nx, 0, nz], [0, lo, 1, y]);
        };
        side(h(x, p - 1), [x0, z1], [x1, z1], 0, 1);
        side(h(x, p + 1), [x1, z0], [x0, z0], 0, -1);
        side(h(x + 1, p), [x1, z1], [x1, z0], 1, 0);
        side(h(x - 1, p), [x0, z0], [x0, z1], -1, 0);
      }
    for (const [o, m] of [[T0, top], [S0, wall]] as const) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(o.pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(o.nor, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(o.uv, 2));
      g.setAttribute('color', new T.Float32BufferAttribute(o.col, 3));
      const mesh = new T.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
}

function ribbon(at: (p: number) => [number, number], half: number, step: number, tile: number): T.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let i = 0;
  for (let p = P0; p <= P1; p += step, i++) {
    const [x, y] = at(p);
    const slope = (at(p + 0.1)[0] - at(p - 0.1)[0]) / 0.2;
    const len = Math.hypot(1, slope);
    for (const s of [-half, half]) {
      pos.push(x + s / len, y, -(p - (s * slope) / len));
      uv.push(s < 0 ? 0 : 1, p / tile);
    }
    if (i) {
      const k = i * 2;
      idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

type Box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, glow?: string) => T.Mesh;
const boxGeo = new T.BoxGeometry(1, 1, 1);
const boxIn = (g: T.Object3D, shadow = true): Box => (w, h, d, x, y, z, c, glow) => {
  const m = new T.Mesh(boxGeo, new T.MeshLambertMaterial({ color: color(c), emissive: color(glow ?? '#000000') }));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  g.add(m);
  return m;
};

/** O ônibus por fora: amarelo e laranja, como o do 7º ano. */
function buildShell(): T.Group {
  const g = new T.Group();
  const box = boxIn(g);
  box(1.25, 0.28, 3.1, 0, 0.42, 0, '#dd6a1b');
  box(1.27, 0.24, 3.12, 0, 0.66, 0, '#f4c21c');
  box(1.24, 0.72, 3.1, 0, 1.12, 0, '#fbf0d4');
  box(1.1, 0.1, 2.9, 0, 1.53, 0, '#fffaf0');
  box(0.6, 0.12, 1, 0, 1.62, 0.3, '#cbbf9f');
  box(1.26, 0.12, 3.13, 0, 0.24, 0, '#1c1a2c');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) box(0.04, 0.46, 0.42, s * 0.63, 1.16, 1.12 - i * 0.54, '#ffcf6b', '#d08a2a');
    for (const z of [1, -1]) {
      box(0.2, 0.5, 0.5, s * 0.58, 0.25, z, '#15131f');
      box(0.06, 0.2, 0.2, s * 0.69, 0.25, z, '#a5a7b8');
    }
    box(0.22, 0.14, 0.06, s * 0.42, 0.6, -1.57, '#fff6cf', '#fff0b0');
    box(0.2, 0.12, 0.06, s * 0.45, 0.6, 1.57, '#ff4030', '#ff2010');
  }
  box(1.02, 0.5, 0.05, 0, 1.16, -1.56, '#ffdf9a', '#c08830');
  box(0.9, 0.4, 0.05, 0, 1.18, 1.56, '#ffcf6b', '#a87020');
  box(0.9, 0.14, 0.05, 0, 1.46, -1.57, '#6b3df0', '#5a30d0');
  return g;
}

/** O ônibus por dentro: roxo e latão, como um trem de luxo, com as coisas da pessoa espalhadas. */
function buildCabin(): { group: T.Group; holo: T.Group } {
  const g = new T.Group();
  const box = boxIn(g, false);
  const [WOOD, DEEP, PLUM, BRASS, CREAM] = ['#7a4a33', '#2b1d52', '#4b2f8f', '#e0ac48', '#f3e4c6'];
  // Chão de tábua, com o tapete no corredor.
  for (let i = 0; i < 8; i++) box(0.155, 0.04, 3.1, -0.545 + i * 0.156, 0.4, 0, i % 2 ? WOOD : '#6d412d');
  box(0.26, 0.012, 3.1, 0, 0.425, 0, '#8f2f4b');
  box(0.02, 0.014, 3.1, -0.115, 0.426, 0, BRASS);
  box(0.02, 0.014, 3.1, 0.115, 0.426, 0, BRASS);
  // Teto com a luz e os frisos.
  // O teto é de vidro no meio: dá para ver o céu.
  for (const s of [-1, 1]) {
    box(0.2, 0.05, 3.1, s * 0.52, 1.53, 0, '#3a2470');
    box(0.018, 0.03, 3.1, s * 0.42, 1.515, 0, BRASS);
    for (let z = -1.1; z < 1.5; z += 0.5) box(0.05, 0.015, 0.09, s * 0.52, 1.5, z, '#fff1c4', '#c89a4a');
  }
  for (const z of [-1.42, -0.55, 0.35, 1.25]) box(0.86, 0.03, 0.05, 0, 1.525, z, DEEP);
  // Paredes: embaixo o painel, em cima o friso, no meio as janelas altas.
  for (const s of [-1, 1]) {
    box(0.04, 0.24, 3.1, s * 0.62, 0.53, 0, DEEP);
    box(0.045, 0.025, 3.1, s * 0.615, 0.655, 0, BRASS);
    box(0.06, 0.09, 3.1, s * 0.61, 1.465, 0, DEEP);
    box(0.065, 0.02, 3.1, s * 0.605, 1.415, 0, BRASS);
    for (const z of [-1.5, -0.62, 0.52, 1.5]) {
      box(0.05, 0.78, 0.075, s * 0.61, 1.04, z, PLUM);
      box(0.055, 0.78, 0.012, s * 0.605, 1.04, z, BRASS);
    }
    // Cortina presa do lado.
    box(0.05, 0.62, 0.06, s * 0.585, 1.1, 0.46, '#b8323f');
    box(0.055, 0.035, 0.07, s * 0.582, 0.98, 0.46, BRASS);
  }
  // A frente: painel, volante, colunas e o letreiro.
  box(1.24, 0.34, 0.26, 0, 0.58, -1.44, DEEP);
  box(1.24, 0.03, 0.3, 0, 0.76, -1.42, BRASS);
  box(1.24, 0.05, 0.28, 0, 0.785, -1.43, PLUM);
  for (const s of [-1, 1]) box(0.07, 0.62, 0.08, s * 0.585, 1.1, -1.52, DEEP);
  box(0.018, 0.56, 0.03, 0, 1.08, -1.55, DEEP);
  box(1.24, 0.17, 0.1, 0, 1.44, -1.5, DEEP);
  box(1.0, 0.115, 0.02, 0, 1.44, -1.445, '#120c26');
  box(1.04, 0.015, 0.025, 0, 1.505, -1.445, BRASS);
  box(1.04, 0.015, 0.025, 0, 1.375, -1.445, BRASS);
  const wheel = new T.Mesh(new T.TorusGeometry(0.125, 0.017, 6, 14), new T.MeshLambertMaterial({ color: color('#1a1430') }));
  wheel.position.set(-0.33, 0.86, -1.2);
  wheel.rotation.x = -0.6;
  g.add(wheel);
  box(0.22, 0.02, 0.02, -0.33, 0.86, -1.2, BRASS);
  for (const [i, c] of ['#ff5a4a', '#ffd447', '#58d68a'].entries()) box(0.03, 0.02, 0.03, -0.1 + i * 0.05, 0.815, -1.33, c, c);
  // Um bloco de grama no painel.
  box(0.075, 0.05, 0.075, 0.42, 0.835, -1.42, '#7a5233');
  box(0.077, 0.025, 0.077, 0.42, 0.872, -1.42, '#6da84e');
  // Bancos de veludo com o encosto de latão.
  const seat = (x: number, z: number) => {
    box(0.36, 0.1, 0.32, x, 0.6, z, PLUM);
    box(0.36, 0.14, 0.06, x, 0.48, z + 0.05, DEEP);
    box(0.36, 0.42, 0.085, x, 0.84, z + 0.17, '#5a3aa8');
    box(0.3, 0.3, 0.02, x, 0.83, z + 0.22, PLUM);
    box(0.38, 0.03, 0.095, x, 1.06, z + 0.17, BRASS);
    box(0.24, 0.1, 0.02, x, 0.98, z + 0.222, CREAM);
  };
  seat(-0.4, -0.95);
  seat(0.4, -0.95);
  seat(-0.4, -0.3);
  seat(0.4, -0.3);
  // O guarda-chuva amarelo, encostado no banco da direita.
  const umb = new T.Group();
  const cone = new T.Mesh(new T.ConeGeometry(0.05, 0.42, 6), new T.MeshLambertMaterial({ color: color('#ffd21f'), emissive: color('#4a3600') }));
  cone.rotation.x = Math.PI;
  umb.add(cone);
  const ub = boxIn(umb, false);
  ub(0.014, 0.16, 0.014, 0, 0.28, 0, '#5b3421');
  ub(0.05, 0.014, 0.014, 0.018, 0.36, 0, '#5b3421');
  umb.position.set(0.19, 0.72, -0.18);
  umb.rotation.z = -0.22;
  g.add(umb);
  // A trompa azul, pendurada na coluna da esquerda.
  const horn = new T.Group();
  const blue = new T.MeshLambertMaterial({ color: color('#2f7be0'), emissive: color('#0a2350') });
  horn.add(new T.Mesh(new T.TorusGeometry(0.06, 0.014, 6, 14), blue));
  const bell = new T.Mesh(new T.ConeGeometry(0.055, 0.09, 10, 1, true), new T.MeshLambertMaterial({ color: color('#4a94f2'), emissive: color('#0a2350'), side: T.DoubleSide }));
  bell.position.set(0.055, -0.075, 0.02);
  bell.rotation.z = 0.5;
  horn.add(bell);
  horn.position.set(-0.555, 1.2, -0.62);
  horn.rotation.y = 0.95;
  g.add(horn);
  // O violão, na capa, no banco da esquerda.
  const guitar = new T.Group();
  const gb = boxIn(guitar, false);
  gb(0.17, 0.17, 0.05, 0, 0, 0, '#c9803a');
  gb(0.13, 0.12, 0.05, 0, 0.13, 0, '#c9803a');
  gb(0.05, 0.05, 0.052, 0, 0.09, 0.002, '#2a1710');
  gb(0.03, 0.3, 0.03, 0, 0.32, 0, '#4a2a1a');
  gb(0.045, 0.06, 0.03, 0, 0.49, 0, '#2a1710');
  guitar.position.set(-0.42, 0.75, -0.24);
  guitar.rotation.set(0.12, 0.35, 0.1);
  g.add(guitar);
  // A mesinha da janela, com a xícara e o caderno.
  box(0.24, 0.025, 0.42, 0.49, 0.71, 0.05, WOOD);
  box(0.245, 0.012, 0.43, 0.49, 0.698, 0.05, BRASS);
  box(0.055, 0.065, 0.055, 0.5, 0.757, 0.18, '#f6f1e6');
  box(0.045, 0.006, 0.045, 0.5, 0.79, 0.18, '#5a3320');
  box(0.12, 0.018, 0.16, 0.46, 0.732, -0.05, '#5a3aa8');
  box(0.11, 0.008, 0.15, 0.462, 0.745, -0.05, '#f6f1e6');
  // O mapa em holograma, saindo do painel.
  const holo = new T.Group();
  const light = new T.MeshBasicMaterial({ color: color('#58c8ff'), transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false });
  const cells = new T.InstancedMesh(boxGeo, light, 100);
  const m = new T.Matrix4();
  for (let i = 0; i < 100; i++) {
    const [a, b] = [i % 10, Math.floor(i / 10)];
    const h = Math.max(0.006, (groundAt(Math.round((a - 5) * 6), Math.round(20 + b * 9)) - 0.5) * 0.011);
    m.compose(new T.Vector3((a - 4.5) * 0.021, h / 2, (4.5 - b) * 0.021), new T.Quaternion(), new T.Vector3(0.014, h, 0.014));
    cells.setMatrixAt(i, m);
  }
  holo.add(cells);
  const beam = new T.Mesh(new T.CylinderGeometry(0.13, 0.03, 0.1, 12, 1, true), new T.MeshBasicMaterial({ color: color('#2f9fff'), transparent: true, opacity: 0.12, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  beam.position.y = -0.055;
  holo.add(beam);
  holo.position.set(0.16, 0.93, -1.36);
  g.add(holo);
  return { group: g, holo };
}

/** O trem de prata: bico de bala, frisos e a luz fria nas janelas. */
function buildTrain(): T.Group[] {
  return Array.from({ length: 7 }, (_, i) => {
    const g = new T.Group();
    const box = boxIn(g);
    const nose = i === 0;
    box(1.5, 1.25, nose ? 3.4 : 4.7, 0, 0.95, nose ? 0.65 : 0, '#c9d1e0');
    box(1.2, 0.2, nose ? 3.2 : 4.6, 0, 1.65, nose ? 0.7 : 0, '#e8edf6');
    box(1.54, 0.09, nose ? 3.4 : 4.72, 0, 0.55, nose ? 0.65 : 0, '#e0ac48');
    for (const s of [-1, 1]) box(0.05, 0.36, nose ? 2.6 : 4.2, s * 0.75, 1.15, nose ? 0.8 : 0, '#1b2740', '#5fb6e8');
    if (nose) {
      for (let k = 0; k < 5; k++) box(1.5 - k * 0.22, 1.25 - k * 0.2, 0.34, 0, 0.92 - k * 0.06, -1.2 - k * 0.32, k % 2 ? '#dfe5f0' : '#c9d1e0');
      box(0.5, 0.12, 0.1, 0, 0.72, -2.68, '#ffffff', '#fff2c0');
    }
    g.visible = false;
    return g;
  });
}

export interface Look {
  hours: [Hour, Hour, number];
  center: T.Vector3;
  fog: [number, number];
  /** Metade do que a sombra cobre em volta do centro. */
  span: number;
  /** As nuvens em cima do que ainda não foi vivido: de onde começam e quanto aparecem. */
  veil: number;
  veilAmount: number;
  time: number;
  rain: boolean;
  /** O salto do começo do foco, de 0 a 1. */
  warp: number;
}
export interface World {
  scene: T.Scene;
  bus: T.Group;
  shell: T.Group;
  cabin: T.Group;
  holo: T.Group;
  stopSign: T.Group;
  place: (p: number, time: number, moving: boolean, scale: number) => void;
  look: (o: Look) => void;
  face: (cam: T.Camera) => void;
  /** O trem: posição da cabeça ao longo do trilho, ou nada. */
  train: (p: number | null) => void;
  flames: (from: number, amount: number, time: number) => void;
}

export function buildWorld(): World {
  const scene = new T.Scene();
  buildLand(scene);
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const one = new T.Vector3();

  const water = texture(64, 64, (r) => {
    r(0, 0, 64, 64, '#2a6f96');
    for (let i = 0; i < 70; i++) r((rand(i, 1) * 64) | 0, (rand(i, 2) * 64) | 0, 4 + ((rand(i, 3) * 7) | 0), 1, i % 3 ? '#337fa6' : '#5fb0c9');
    for (let i = 0; i < 12; i++) r((rand(i, 5) * 64) | 0, (rand(i, 6) * 64) | 0, 3, 1, '#bfeaf0');
  });
  water.wrapS = water.wrapT = T.RepeatWrapping;
  water.repeat.set(44, 44);
  const sea = new T.Mesh(new T.PlaneGeometry(420, 420), new T.MeshLambertMaterial({ map: water }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, 0.32, -90);
  sea.receiveShadow = true;
  scene.add(sea);

  const asphalt = texture(27, 40, (r) => {
    for (let y = 0; y < 40; y++) for (let x = 0; x < 27; x++) r(x, y, 1, 1, rand(x, y) > 0.8 ? '#575468' : '#4c495c');
    r(0, 0, 1, 40, '#b9a99a');
    r(26, 0, 1, 40, '#b9a99a');
    for (const y of [2, 22]) r(13, y, 1, 10, '#dba238');
  });
  asphalt.wrapT = T.RepeatWrapping;
  const road = new T.Mesh(ribbon((p) => [roadX(p), roadY(p) + 0.02], 1.35, 0.5, 4), new T.MeshLambertMaterial({ map: asphalt, side: T.DoubleSide }));
  road.receiveShadow = true;
  scene.add(road);

  // O viaduto do trem.
  const stone = new T.MeshLambertMaterial({ color: color('#b7a6b0') });
  const deck = new T.Mesh(ribbon((p) => [railX(p), RAIL_Y], 0.95, 2, 4), new T.MeshLambertMaterial({ color: color('#8d8096'), side: T.DoubleSide }));
  deck.castShadow = deck.receiveShadow = true;
  scene.add(deck);
  const pillars = new T.InstancedMesh(boxGeo, stone, 200);
  let k = 0;
  for (let p = P0; p < P1; p += 6) {
    m.compose(v.set(railX(p), RAIL_Y / 2 - 0.6, -p), q, one.set(0.9, RAIL_Y + 0.6, 0.8));
    pillars.setMatrixAt(k++, m);
    m.compose(v.set(railX(p), RAIL_Y - 0.45, -p), q, one.set(1.5, 0.4, 1.8));
    pillars.setMatrixAt(k++, m);
  }
  for (let p = P0; p < P1; p += 2) {
    if (k >= 200) break;
    m.compose(v.set(railX(p), RAIL_Y - 0.12, -p), q, one.set(2, 0.22, 2.2));
    pillars.setMatrixAt(k++, m);
  }
  pillars.count = k;
  pillars.castShadow = true;
  scene.add(pillars);

  // Coisas em pé, sempre viradas para a câmera, como na Roma do Coliseu.
  const upright: Array<[T.BufferAttribute, Float32Array]> = [];
  const stand = (map: T.Texture, w: number, h: number, list: Array<[number, number, number, number]>, glow = false) => {
    const g = new T.PlaneGeometry(w, h);
    g.translate(0, h / 2, 0);
    const n = g.getAttribute('normal') as T.BufferAttribute;
    for (let i = 0; i < 4; i++) n.setXYZ(i, 0, 0.9, 0.35);
    const pos = g.getAttribute('position') as T.BufferAttribute;
    upright.push([pos, (pos.array as Float32Array).slice()]);
    const mesh = new T.InstancedMesh(g, new T.MeshLambertMaterial({ map, alphaTest: 0.5, side: T.DoubleSide, ...(glow && { emissive: color('#ffffff'), emissiveMap: map, emissiveIntensity: 0.25 }) }), list.length);
    list.forEach(([x, y, z, s], i) => {
      m.compose(v.set(x, y, z), q, one.set(s, s, s));
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  };
  const pine = texture(16, 24, (r) => {
    r(7, 20, 2, 4, '#5a3a26');
    for (let a = 0; a < 4; a++)
      for (let y = 0; y < 7; y++) {
        const w = 1 + Math.floor((y + a * 2.1) * 0.62);
        const yy = a * 4 + y + 1;
        r(8 - w, yy, w * 2, 1, y > 4 ? '#1f5140' : '#2f7550');
        r(8 - w, yy, Math.max(1, w >> 1), 1, '#4a9a5c');
        if (y === 6) r(8 - w, yy, w * 2, 1, '#173c36');
      }
  });
  const oak = texture(18, 20, (r) => {
    r(8, 14, 2, 6, '#6a452b');
    for (let y = 0; y < 15; y++)
      for (let x = 0; x < 18; x++) {
        const d = Math.hypot((x - 8.5) / 8.5, (y - 7) / 7.2);
        if (d + rand(x >> 1, y >> 1) * 0.16 < 1.02) r(x, y, 1, 1, y < 5 && x < 11 ? '#93c457' : y > 11 ? '#356b40' : rand(x >> 1, y) > 0.55 ? '#5f9d49' : '#4b8544');
      }
  });
  const pines: Array<[number, number, number, number]> = [];
  const oaks: typeof pines = [];
  for (let i = 0; i < 8500; i++) {
    const x = X0 + 2 + rand(i, 71) * (X1 - X0 - 4);
    const p = P0 + 2 + rand(i, 72) * (P1 - P0 - 4);
    const d = Math.abs(x - roadX(p));
    if (d < 3.1 || Math.abs(x - railX(p)) < 2.6 || (p > 124 && p < 160 && d < 19) || (p < 9 && p > -9 && d < 11)) continue;
    const h = groundAt(Math.round(x), Math.round(p));
    if (h < 1 || h > 9) continue;
    const den = fbm(x * 0.09 + 3, p * 0.09 + 8, 3);
    if (den < (h > 3 ? 0.44 : 0.5)) continue;
    (h > 2.6 || den > 0.6 ? pines : oaks).push([x, h, -p, 0.8 + rand(i, 73) * 0.75]);
  }
  stand(pine, 1.9, 2.9, pines);
  stand(oak, 2, 2.2, oaks);
  const posts: typeof pines = [];
  for (let p = -8; p < 200; p += 9) posts.push([roadX(p) - 1.9, roadY(p), -p, 1]);
  stand(texture(6, 22, (r) => {
    r(1, 2, 1, 20, '#2b2740');
    r(1, 1, 5, 1, '#2b2740');
    r(4, 2, 2, 2, '#ffe9a0');
  }), 0.7, 2.6, posts, true);

  // Casas e prédios.
  const lit: T.MeshLambertMaterial[] = [];
  const building = (x: number, z: number, y: number, w: number, d: number, h: number, c: string, dark: string, roof: string | null, seed: number) => {
    const [a, b] = [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
    const map = texture(a * 8, b * 8, (r) => {
      r(0, 0, a * 8, b * 8, c);
      for (let i = 0; i < a * b * 5; i++) r((rand(i, seed) * a * 8) | 0, (rand(i, seed + 1) * b * 8) | 0, 3, 1, dark);
      for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
        r(i * 8 + 2, j * 8 + 1, 4, 5, dark);
        r(i * 8 + 2, j * 8 + 1, 4, 4, rand(i + seed, j) > 0.35 ? '#ffd98a' : '#4b5f86');
      }
    });
    const glow = texture(a * 8, b * 8, (r) => {
      r(0, 0, a * 8, b * 8, '#000000');
      for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) if (rand(i + seed, j) > 0.35) r(i * 8 + 2, j * 8 + 1, 4, 4, '#ffb84a');
    });
    const mat = new T.MeshLambertMaterial({ map, emissiveMap: glow, emissive: color('#ffffff') });
    lit.push(mat);
    const body = new T.Mesh(boxGeo, mat);
    body.scale.set(w, h, d);
    body.position.set(x, y + h / 2, z);
    body.castShadow = body.receiveShadow = true;
    scene.add(body);
    if (roof) {
      const g = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-w / 2 - 0.25, 0), new T.Vector2(w / 2 + 0.25, 0), new T.Vector2(0, w * 0.48)]), { depth: d + 0.4, bevelEnabled: false });
      const r = new T.Mesh(g, new T.MeshLambertMaterial({ color: color(roof) }));
      r.position.set(x, y + h, z - d / 2 - 0.2);
      r.castShadow = true;
      scene.add(r);
    } else boxIn(scene)(w + 0.2, 0.3, d + 0.2, x, y + h + 0.1, z, dark);
  };
  const paint = [['#d9983f', '#7d4a1e'], ['#c65f43', '#5e2216'], ['#5fa39a', '#225450'], ['#e6d2a6', '#8a6b3e']] as const;
  ([[-5, 0], [5, 1], [-6, 6], [6, -5], [-9, 2], [9, 5], [-5, -6]] as const).forEach(([dx, p], i) => building(roadX(p) + dx, -p, groundAt(Math.round(roadX(p) + dx), p) - 0.3, 2.4, 2.4, 1.9, paint[i % 4]![0], paint[i % 4]![1], ['#8e3b2e', '#6d3a5c', '#3f4a7a'][i % 3]!, i * 9));
  const tower = [['#c98a5a', '#6e4630'], ['#b6a4c4', '#5f5178'], ['#8fa5bd', '#4d6079'], ['#e0cfa8', '#85703f'], ['#a9606a', '#5c2f40']] as const;
  for (let i = 0; i < 40; i++) {
    const p = 126 + rand(i, 81) * 32;
    const x = roadX(p) + (rand(i, 82) > 0.5 ? 1 : -1) * (4.4 + rand(i, 83) * 13);
    if (Math.abs(x - railX(p)) < 3.2) continue;
    const w = 2 + Math.round(rand(i, 85) * 1.4);
    building(x, -p, 1.2, w, w, Math.max(2, 2 + Math.round(Math.pow(rand(i, 84), 1.6) * 9 * (1 - Math.abs(p - 142) / 26))), tower[i % 5]![0], tower[i % 5]![1], null, i * 13 + 3);
  }
  {
    // O prédio vermelho suspenso da avenida, e o farol do porto.
    const box = boxIn(scene);
    const x = roadX(138) - 6.5;
    box(3, 1.6, 9, x, 4.4, -138, '#d93a2b');
    box(3.06, 0.7, 8.4, x, 4.45, -138, '#ffd98a', '#7a5a20');
    for (const s of [-1, 1]) box(3.1, 3.8, 0.5, x, 2.7, -138 + s * 4.3, '#a3241c');
    const lx = roadX(182) + 6;
    for (let i = 0; i < 7; i++) box(1.7 - i * 0.1, 1.1, 1.7 - i * 0.1, lx, 1.4 + i * 1.1, -182, i % 2 ? '#d9483b' : '#fbf3e4');
    box(1.2, 1, 1.2, lx, 9.3, -182, '#ffe9a0', '#ffe9a0');
  }

  // O ponto onde o ônibus espera.
  const stopSign = new T.Group();
  {
    const box = boxIn(stopSign);
    box(0.08, 2, 0.08, 0, 1, 0, '#2b2740');
    box(0.62, 0.62, 0.08, 0, 2.1, 0, '#6b3df0', '#2a1470');
    box(0.36, 0.2, 0.1, 0, 2.14, 0, '#ffffff', '#6a6a80');
    box(1.1, 0.1, 0.42, 0.9, 0.5, -0.6, '#a86a3a');
    for (const s of [-1, 1]) box(0.08, 0.5, 0.36, 0.9 + s * 0.45, 0.25, -0.6, '#2b2740');
    scene.add(stopSign);
  }

  const bus = new T.Group();
  const shell = buildShell();
  const { group: cabin, holo } = buildCabin();
  bus.add(shell, cabin);
  scene.add(bus);
  const inside = new T.PointLight('#ffd9a0', 0, 4, 1.1);
  inside.position.set(0, 1.12, -0.2);
  cabin.add(inside);
  const beam = new T.Mesh(
    new T.ConeGeometry(1.9, 8, 24, 1, true),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { k: { value: 0 } },
      vertexShader: 'varying float a;void main(){a=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying float a;uniform float k;void main(){gl_FragColor=vec4(1.,.8,.42,1.)*k*a*a;}',
    }),
  );
  beam.rotation.x = Math.PI / 2;
  beam.position.set(0, 0.55, -5.6);
  bus.add(beam);
  const lamp = new T.SpotLight('#ffd890', 0, 16, 0.5, 0.7, 1);
  lamp.position.set(0, 1, -1.8);
  lamp.target.position.set(0, -0.3, -8);
  bus.add(lamp, lamp.target);

  const cars = buildTrain();
  scene.add(...cars);

  // As duas trilhas de fogo da arrancada.
  const fire = new T.InstancedMesh(boxGeo, new T.MeshBasicMaterial({ color: '#ffffff' }), 120);
  fire.frustumCulled = false;
  fire.visible = false;
  for (let i = 0; i < 120; i++) fire.setColorAt(i, color(['#fff0a0', '#ffb030', '#ff6a20'][i % 3]!).multiplyScalar(1.6));
  scene.add(fire);

  // As nuvens do que ainda não foi vivido.
  const puffs: Array<[number, number, number]> = [];
  for (let p = 30; p < 236; p += 2.6)
    for (let x = -90; x < 92; x += 2.6) {
      const n = fbm(x * 0.05 + 7, p * 0.05, 4);
      if (n > 0.46) puffs.push([x + rand(x, p), p, n]);
    }
  const veil = new T.InstancedMesh(boxGeo, new T.MeshLambertMaterial({ color: '#dcd8f0', emissive: color('#2c2a50') }), puffs.length);
  veil.frustumCulled = false;
  scene.add(veil);

  // A chuva e o salto das estrelas.
  const lines = (n: number, c: string, o: number) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 6), 3));
    const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: c, transparent: true, opacity: o, fog: false }));
    l.frustumCulled = false;
    l.visible = false;
    scene.add(l);
    return l;
  };
  const rain = lines(420, '#a9c6f0', 0.5);
  const stars = lines(260, '#d8ecff', 0.95);

  const sun = new T.DirectionalLight('#ffffff', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 170;
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.05;
  const fill = new T.HemisphereLight('#ffffff', '#444444', 1);
  scene.add(sun, sun.target, fill);

  const skies: Partial<Record<Hour, T.DataTexture>> = {};
  const skyOf = (h: Hour) => (skies[h] ??= (() => {
    const t = new T.DataTexture(paintSky(h), SKY_W, SKY_H, T.RGBAFormat);
    t.magFilter = T.NearestFilter;
    t.minFilter = T.NearestFilter;
    t.wrapS = T.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  })());
  const dome = new T.Mesh(
    new T.SphereGeometry(500, 24, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 }, w: { value: 0 } },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform sampler2D a,b;uniform float k,w;void main(){vec3 n=normalize(d);vec2 u=vec2(atan(n.x,-n.z)/6.2831853+.5,clamp(asin(n.y)/${SKY_UP.toFixed(3)},.003,.997));vec3 c=pow(mix(texture2D(a,u).rgb,texture2D(b,u).rgb,k),vec3(2.2));gl_FragColor=vec4(mix(c,vec3(.004,.008,.04),w),1.);}`,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  scene.fog = new T.Fog('#ffffff', 20, 100);

  const ca = new T.Color();
  const cb = new T.Color();
  const blend = (a: string, b: string, u: number) => ca.set(a).lerp(cb.set(b), u);
  let veilKey = '';
  return {
    scene, bus, shell, cabin, holo, stopSign,
    place(p, time, moving, scale) {
      bus.position.set(roadX(p), roadY(p) + 0.02 + (moving ? (Math.floor(time * 7) % 2) * 0.02 : 0), -p);
      bus.rotation.y = -Math.atan((roadX(p + 0.4) - roadX(p - 0.4)) / 0.8);
      bus.rotation.x = Math.atan((roadY(p + 0.6) - roadY(p - 0.6)) / 1.2);
      bus.scale.setScalar(scale);
      water.offset.set(time * 0.012, time * 0.02);
      holo.rotation.y = time * 0.35;
      holo.position.y = 0.93 + Math.sin(time * 1.6) * 0.006;
    },
    look(o) {
      const [h1, h2, u] = o.hours;
      const [a, b] = [MOODS[h1], MOODS[h2]];
      const num = (x: number, y: number) => x + (y - x) * u;
      sun.color.copy(blend(a.sun, b.sun, u));
      sun.intensity = num(a.power, b.power) * (1 - o.warp * 0.8);
      fill.color.copy(blend(a.sky, b.sky, u));
      fill.groundColor.copy(blend(a.ground, b.ground, u));
      fill.intensity = num(a.fill, b.fill);
      const lamps = num(a.lamps, b.lamps);
      (beam.material as T.ShaderMaterial).uniforms.k!.value = lamps > 0.5 ? (lamps - 0.5) * 0.5 : 0;
      lamp.intensity = lamps > 0.5 ? (lamps - 0.4) * 80 : 0;
      inside.intensity = 0.25 + lamps * 0.75;
      for (const x of lit) x.emissiveIntensity = lamps;
      const fog = scene.fog as T.Fog;
      fog.color.copy(blend(a.fog, b.fog, u));
      [fog.near, fog.far] = o.fog;
      const uni = (dome.material as T.ShaderMaterial).uniforms;
      uni.a!.value = skyOf(h1);
      uni.b!.value = skyOf(h2);
      uni.k!.value = u;
      uni.w!.value = o.warp;
      sun.target.position.copy(o.center);
      sun.position.set(o.center.x + num(a.dir[0], b.dir[0]) * 70, o.center.y + num(a.dir[1], b.dir[1]) * 70, o.center.z + num(a.dir[2], b.dir[2]) * 70);
      const c = sun.shadow.camera;
      if (c.right !== o.span) {
        c.left = c.bottom = -o.span;
        c.right = c.top = o.span;
        c.updateProjectionMatrix();
      }
      veil.visible = o.veilAmount > 0.01;
      const key = `${o.veil.toFixed(1)}|${o.veilAmount.toFixed(2)}`;
      if (veil.visible && key !== veilKey) {
        veilKey = key;
        puffs.forEach(([x, p, n], i) => {
          const e = Math.max(0.001, smooth(o.veil, o.veil + 16, p + (n - 0.5) * 120) * o.veilAmount);
          // Montes altos no meio e fiapos na beira, em vez de um lençol.
          const fat = clamp((n - 0.46) / 0.22);
          const w = (2 + fat * 2) * e;
          m.compose(v.set(x, 9 + Math.round((fat * 6 + rand(x * 3, p * 5) * 2.4) * 2) / 2, -p), q, one.set(w * 1.3, (1.2 + fat * 2.6) * e, w));
          veil.setMatrixAt(i, m);
        });
        veil.instanceMatrix.needsUpdate = true;
      }
      rain.visible = o.rain;
      if (o.rain) {
        const at = rain.geometry.getAttribute('position') as T.BufferAttribute;
        for (let i = 0; i < 420; i++) {
          const x = bus.position.x + (rand(i, 1) - 0.3) * 24;
          const z = bus.position.z + (rand(i, 2) - 0.5) * 26;
          const y = (((rand(i, 3) * 16 - o.time * 17) % 16) + 16) % 16 + bus.position.y - 3;
          // Dentro do ônibus não chove.
          const dry = Math.abs(x - bus.position.x) < 1.2 && Math.abs(z - bus.position.z) < 2.2;
          at.setXYZ(i * 2, x, dry ? -9 : y, z);
          at.setXYZ(i * 2 + 1, x - 0.09, dry ? -9 : y + 0.55, z);
        }
        at.needsUpdate = true;
      }
      stars.visible = o.warp > 0.01;
      if (stars.visible) {
        const at = stars.geometry.getAttribute('position') as T.BufferAttribute;
        for (let i = 0; i < 260; i++) {
          const far = 3 + rand(i, 11) * 16;
          const len = 0.1 + o.warp * o.warp * (6 + rand(i, 14) * 14);
          v.set((i % 2 ? 1 : -1) * far, 1 + (rand(i, 12) - 0.45) * far * 1.5, (rand(i, 13) - 0.5) * 40).applyMatrix4(bus.matrixWorld);
          at.setXYZ(i * 2, v.x, v.y, v.z);
          at.setXYZ(i * 2 + 1, v.x, v.y, v.z + len);
        }
        at.needsUpdate = true;
      }
    },
    face(cam) {
      cam.getWorldDirection(v);
      dome.position.copy(cam.position);
      const a = Math.atan2(-v.x, -v.z);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      for (const [pos, base] of upright) {
        for (let i = 0; i < 4; i++) pos.setXYZ(i, base[i * 3]! * c, base[i * 3 + 1]!, -base[i * 3]! * s);
        pos.needsUpdate = true;
      }
    },
    train(p) {
      cars.forEach((c, i) => {
        const at = p === null ? null : p - i * 5;
        c.visible = at !== null && at > P0 && at < P1;
        if (!c.visible || at === null) return;
        c.position.set(railX(at), RAIL_Y, -at);
        c.rotation.y = -Math.atan((railX(at + 0.5) - railX(at - 0.5)) / 1);
      });
    },
    flames(from, amount, time) {
      fire.visible = amount > 0.01;
      if (!fire.visible) return;
      for (let i = 0; i < 120; i++) {
        const p = from + (Math.floor(i / 2) / 60) * 7;
        const h = amount * (0.12 + rand(i, Math.floor(time * 14)) * 0.5);
        m.compose(v.set(roadX(p) + (i % 2 ? 0.55 : -0.55), roadY(p) + h / 2, -p), q, one.set(0.16, clamp(h, 0.001, 1), 0.14));
        fire.setMatrixAt(i, m);
      }
      fire.instanceMatrix.needsUpdate = true;
    },
  };
}
