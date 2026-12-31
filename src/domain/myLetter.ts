/* A letra da pessoa vira uma fonte de verdade (TrueType), montada no aparelho. Nada sai dele além da sincronização dela. */

/** Um risco: x e y em sequência, de 0 a 1000 dentro do quadro. */
export type Ink = number[];
export type Letters = Record<string, Ink[]>;

export const FAMILY = 'Minha Letra';
/** Linhas do quadro: onde a letra senta, o topo das pequenas e o topo das grandes. */
export const BASE = 700;
export const SMALL = 430;
export const TALL = 200;

const SETS = ['abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '0123456789', 'ç´~^`.,!?:'] as const;
export const ALL = SETS.join('').split('');
export const PER_PAGE = 9;
/** Sem as 26 pequenas, a frase ficaria com duas letras misturadas. */
export const ready = (l: Letters) => [...SETS[0]].every((c) => l[c]?.length);

const MARKS: Record<string, string> = { '\u0301': '´', '\u0303': '~', '\u0302': '^', '\u0300': '`' };
const ACCENTED = [...'áàãâéêíóõôúÁÀÃÂÉÊÍÓÕÔÚ'];

const UNIT = 1.5;
const RADIUS = 31;
const SIDE = 42;
type Pt = [number, number];
interface Glyph {
  code: number;
  width: number;
  contours: Pt[][];
}

const box = (ink: readonly Ink[]) => {
  const xs = ink.flatMap((s) => s.filter((_, i) => i % 2 === 0));
  const ys = ink.flatMap((s) => s.filter((_, i) => i % 2 === 1));
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
const move = (ink: readonly Ink[], dx: number, dy: number): Ink[] => ink.map((s) => s.map((v, i) => v + (i % 2 ? dy : dx)));

/** Tira os pontos que quase não mudam o risco. */
export function thin(s: Ink, gap = 9): Ink {
  const out: Ink = s.slice(0, 2);
  for (let i = 2; i < s.length; i += 2) {
    const far = Math.hypot(s[i]! - out[out.length - 2]!, s[i + 1]! - out[out.length - 1]!);
    if (far >= gap || (i === s.length - 2 && far > 0)) out.push(s[i]!, s[i + 1]!);
  }
  return out.map(Math.round);
}

/** A letra com acento, feita da letra e do sinal que a pessoa desenhou. */
function accented(ch: string, l: Letters): Ink[] | null {
  const [base, mark] = [...ch.normalize('NFD')] as [string, string];
  let body = l[base];
  const sign = l[MARKS[mark]!];
  if (!body?.length || !sign?.length) return null;
  // O pingo do "i" dá lugar ao acento.
  if (base === 'i' && body.length > 1) {
    const top = [...body].sort((a, b) => box([a]).y1 - box([b]).y1)[0]!;
    body = body.filter((s) => s !== top);
  }
  const b = box(body);
  const s = box(sign);
  return [...body, ...move(sign, (b.x0 + b.x1 - s.x0 - s.x1) / 2, b.y0 - 60 - s.y1)];
}

/** Cada pedaço do risco vira uma cápsula, todas no mesmo sentido: cruzar por cima nunca abre buraco. */
function contoursOf(ink: readonly Ink[], x0: number): Pt[][] {
  const at = (x: number, y: number): Pt => [(x - x0) * UNIT + SIDE + RADIUS, (BASE - y) * UNIT];
  const out: Pt[][] = [];
  for (const s of ink) {
    const pts: Pt[] = [];
    for (let i = 0; i < s.length; i += 2) pts.push(at(s[i]!, s[i + 1]!));
    if (pts.length === 1) pts.push(pts[0]!);
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1]!, pts[i]!];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const cap = (c: Pt, from: number) => [0, 1, 2, 3, 4].map((k): Pt => [Math.round(c[0] + RADIUS * Math.cos(from - (k * Math.PI) / 4)), Math.round(c[1] + RADIUS * Math.sin(from - (k * Math.PI) / 4))]);
      out.push([...cap(b, ang + Math.PI / 2), ...cap(a, ang - Math.PI / 2)]);
    }
  }
  return out;
}

export function glyphsOf(l: Letters): Glyph[] {
  const make = (ch: string, ink: readonly Ink[]): Glyph => {
    // A perna do "j" e do "y" passa por baixo da letra vizinha, sem abrir espaço.
    const above = ink.map((s) => s.filter((_, i) => s[i - (i % 2) + 1]! <= BASE + 30)).filter((s) => s.length);
    const b = box(above.length ? above : ink);
    return { code: ch.codePointAt(0)!, width: Math.round((b.x1 - b.x0) * UNIT + 2 * (SIDE + RADIUS)), contours: contoursOf(ink, b.x0) };
  };
  const out = Object.entries(l).filter(([, ink]) => ink.length).map(([ch, ink]) => make(ch, ink));
  for (const ch of ACCENTED) {
    const ink = accented(ch, l);
    if (ink) out.push(make(ch, ink));
  }
  // Ç: o cê grande com o rabinho não foi desenhado; sem ele vale a letra comum do app.
  return [{ code: 32, width: 300, contours: [] }, ...out].sort((a, b) => a.code - b.code);
}

/* ---------- O arquivo da fonte ---------- */

class Bytes {
  private b: number[] = [];
  u8(...v: number[]) {
    for (const x of v) this.b.push(x & 255);
    return this;
  }
  u16(...v: number[]) {
    for (const x of v) this.b.push((x >> 8) & 255, x & 255);
    return this;
  }
  u32(...v: number[]) {
    for (const x of v) this.b.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255);
    return this;
  }
  add(o: Bytes) {
    for (const x of o.b) this.b.push(x);
    return this;
  }
  pad() {
    while (this.b.length % 4) this.b.push(0);
    return this;
  }
  get size() {
    return this.b.length;
  }
  sum() {
    let s = 0;
    for (let i = 0; i < this.b.length; i += 4) s = (s + (((this.b[i]! << 24) | ((this.b[i + 1] ?? 0) << 16) | ((this.b[i + 2] ?? 0) << 8) | (this.b[i + 3] ?? 0)) >>> 0)) >>> 0;
    return s;
  }
  out() {
    return Uint8Array.from(this.b);
  }
}

export function buildFont(l: Letters): Uint8Array {
  const list: Glyph[] = [{ code: 0, width: 400, contours: [] }, ...glyphsOf(l)];
  const all = list.flatMap((g) => g.contours.flat());
  const lim = (i: 0 | 1, f: (a: number, b: number) => number) => all.reduce((m, p) => f(m, p[i]), 0);
  const [xMin, yMin, xMax, yMax] = [lim(0, Math.min), lim(1, Math.min), lim(0, Math.max), lim(1, Math.max)];
  const [UP, DOWN] = [900, 350];

  const glyf = new Bytes();
  const loca = new Bytes();
  const hmtx = new Bytes();
  for (const g of list) {
    loca.u32(glyf.size);
    const pts = g.contours.flat();
    const left = pts.length ? Math.min(...pts.map((p) => p[0])) : 0;
    hmtx.u16(g.width, left);
    if (!pts.length) continue;
    const ys = pts.map((p) => p[1]);
    glyf.u16(g.contours.length, left, Math.min(...ys), Math.max(...pts.map((p) => p[0])), Math.max(...ys));
    let end = -1;
    for (const c of g.contours) glyf.u16((end += c.length));
    glyf.u16(0);
    for (const _ of pts) glyf.u8(1);
    for (const i of [0, 1] as const) pts.forEach((p, k) => glyf.u16(p[i] - (k ? pts[k - 1]![i] : 0)));
    glyf.pad();
  }
  loca.u32(glyf.size);

  // Um trecho por letra: simples, e são poucas.
  const codes = list.slice(1).map((g, i) => ({ code: g.code, id: i + 1 }));
  const n = codes.length + 1;
  const pow = Math.floor(Math.log2(n));
  const cmap = new Bytes().u16(0, 1, 3, 1).u32(12).u16(4, 16 + n * 8, 0, n * 2, 2 ** (pow + 1), pow, n * 2 - 2 ** (pow + 1));
  codes.forEach((c) => cmap.u16(c.code));
  cmap.u16(0xffff, 0);
  codes.forEach((c) => cmap.u16(c.code));
  cmap.u16(0xffff);
  codes.forEach((c) => cmap.u16(c.id - c.code));
  cmap.u16(1);
  for (let i = 0; i < n; i++) cmap.u16(0);

  const words = [[1, FAMILY], [2, 'Regular'], [4, FAMILY], [6, 'MinhaLetra']] as const;
  const name = new Bytes().u16(0, words.length, 6 + words.length * 12);
  const text = new Bytes();
  for (const [id, w] of words) {
    name.u16(3, 1, 0x409, id, w.length * 2, text.size);
    for (const c of w) text.u16(c.charCodeAt(0));
  }
  name.add(text);

  const wide = Math.max(...list.map((g) => g.width));
  const os2 = new Bytes()
    .u16(3, 450, 400, 5, 0, 650, 700, 0, 140, 650, 700, 0, 480, 50, 260, 0)
    .u8(0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
    .u32(1, 0, 0, 0)
    .u8(32, 32, 32, 32)
    .u16(0x40, codes[0]!.code, codes.at(-1)!.code, UP, -DOWN, 0, Math.max(UP, yMax), Math.max(DOWN, -yMin))
    .u32(1, 0)
    .u16(420, 750, 0, 32, 1);
  const head = new Bytes().u16(1, 0, 1, 0).u32(0, 0x5f0f3cf5).u16(0x000b, 1000).u32(0, 0, 0, 0).u16(xMin, yMin, xMax, yMax, 0, 8, 2, 1, 0);
  const tables: Array<[string, Bytes]> = [
    ['OS/2', os2],
    ['cmap', cmap],
    ['glyf', glyf],
    ['head', head],
    ['hhea', new Bytes().u16(1, 0, UP, -DOWN, 0, wide, 0, 0, wide, 1, 0, 0, 0, 0, 0, 0, 0, list.length)],
    ['hmtx', hmtx],
    ['loca', loca],
    ['maxp', new Bytes().u16(1, 0, list.length, Math.max(...list.map((g) => g.contours.flat().length)), Math.max(...list.map((g) => g.contours.length)), 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)],
    ['name', name],
    ['post', new Bytes().u16(3, 0, 0, 0, -100, 50).u32(0, 0, 0, 0, 0)],
  ];
  const p2 = Math.floor(Math.log2(tables.length));
  const dir = new Bytes().u16(1, 0, tables.length, 16 * 2 ** p2, p2, tables.length * 16 - 16 * 2 ** p2);
  const body = new Bytes();
  const start = 12 + tables.length * 16;
  let headAt = 0;
  for (const [tag, t] of tables) {
    if (tag === 'head') headAt = start + body.size;
    dir.u8(...[...tag].map((c) => c.charCodeAt(0))).u32(t.sum(), start + body.size, t.size);
    body.add(t).pad();
  }
  dir.add(body);
  const file = dir.out();
  new DataView(file.buffer).setUint32(headAt + 8, (0xb1b0afba - dir.sum()) >>> 0);
  return file;
}
