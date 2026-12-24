/** O desenho da folha do dia. É o mesmo na tela e na imagem que vai para a família. */
export interface PageRow {
  /** Onde está o desenho do ícone, já na página. */
  icon: SVGSVGElement | null;
  color: string;
  ink: string;
  title: string;
  sub: string;
}
export interface DayPageArt {
  title: string;
  date: string;
  note: string;
  boxes: Array<{ label: string; value: string; color: string }>;
  route: { title: string; rows: PageRow[]; empty: string };
  habits: { title: string; rows: Array<{ name: string; color: string }> };
  goals: { title: string; rows: Array<PageRow & { share: number }> };
  extra: Array<{ title: string; lines: string[] }>;
  left: { title: string; rows: string[] };
  message: { title: string; text: string };
  footer: string;
}

const W = 360;
const L = 44;
const R = 20;
const INK = '#23233a';
const SOFT = '#5d5d78';
const PEN = '#2450c4';
const PAPER = '#fffefa';
const font = (n: number) => `${n}px "Patrick Hand", "Comic Sans MS", cursive`;

type G = CanvasRenderingContext2D;

function wrap(g: G, text: string, width: number): string[] {
  const out: string[] = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (let word of part.split(/\s+/)) {
      if (line && g.measureText(`${line} ${word}`).width > width) {
        out.push(line);
        line = '';
      }
      // Uma palavra maior que a linha é cortada, e não sai da folha.
      while (g.measureText(word).width > width && word.length > 1) {
        let n = word.length - 1;
        while (n > 1 && g.measureText(word.slice(0, n)).width > width) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  return out;
}

const num = (el: Element, k: string) => Number(el.getAttribute(k) ?? 0);
function shapeOf(el: Element): Path2D | null {
  const p = new Path2D();
  const tag = el.tagName.toLowerCase();
  if (tag === 'path') return new Path2D(el.getAttribute('d') ?? '');
  if (tag === 'circle') p.arc(num(el, 'cx'), num(el, 'cy'), num(el, 'r'), 0, 7);
  else if (tag === 'ellipse') p.ellipse(num(el, 'cx'), num(el, 'cy'), num(el, 'rx'), num(el, 'ry'), 0, 0, 7);
  else if (tag === 'rect') box(p, num(el, 'x'), num(el, 'y'), num(el, 'width'), num(el, 'height'), num(el, 'rx') || num(el, 'ry'));
  else if (tag === 'line') p.moveTo(num(el, 'x1'), num(el, 'y1')), p.lineTo(num(el, 'x2'), num(el, 'y2'));
  else if (tag === 'polyline' || tag === 'polygon') {
    const n = (el.getAttribute('points') ?? '').trim().split(/[\s,]+/).map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) p.lineTo(n[i]!, n[i + 1]!);
    if (tag === 'polygon') p.closePath();
  } else return null;
  return p;
}
function box(p: Path2D | G, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  p.moveTo(x + r, y);
  p.arcTo(x + w, y, x + w, y + h, r);
  p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r);
  p.arcTo(x, y, x + w, y, r);
  p.closePath();
}

function badge(g: G, row: PageRow, x: number, y: number, r: number) {
  g.fillStyle = row.color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  if (!row.icon) return;
  const k = (r * 1.12) / 24;
  g.save();
  g.translate(x - 12 * k, y - 12 * k);
  g.scale(k, k);
  g.strokeStyle = g.fillStyle = row.ink;
  g.lineWidth = Number(row.icon.getAttribute('stroke-width') ?? 2) || 2;
  g.lineCap = g.lineJoin = 'round';
  const solid = row.icon.getAttribute('fill');
  for (const el of row.icon.querySelectorAll('path,circle,ellipse,rect,line,polyline,polygon')) {
    const p = shapeOf(el);
    if (!p) continue;
    const fill = el.getAttribute('fill') ?? solid;
    if (fill && fill !== 'none') g.fill(p);
    if ((el.getAttribute('stroke') ?? row.icon.getAttribute('stroke')) !== 'none') g.stroke(p);
  }
  g.restore();
}

/** Desenha (ou só mede, sem `paint`) e devolve a altura da folha. */
function run(g: G, a: DayPageArt, height: number): number {
  const paint = height > 0;
  const inner = W - L - R;
  let y = 34;
  const text = (s: string, x: number, at: number, size: number, color: string, align: CanvasTextAlign = 'left') => {
    g.font = font(size);
    if (!paint) return;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(s, x, at);
  };
  const lines = (s: string, x: number, size: number, color: string, width: number, gap = size * 1.18) => {
    g.font = font(size);
    for (const l of wrap(g, s, width)) {
      text(l, x, y, size, color);
      y += gap;
    }
  };
  const stroke = (color: string, width: number, draw: () => void) => {
    if (!paint) return;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    draw();
    g.stroke();
  };
  const heading = (s: string) => {
    y += 26;
    text(s, L, y, 23, PEN);
    const w = g.measureText(s).width;
    stroke(PEN, 1.6, () => {
      g.moveTo(L, y + 6);
      g.quadraticCurveTo(L + w * 0.5, y + 3, L + w + 6, y + 6.5);
    });
    y += 30;
  };

  if (paint) {
    g.fillStyle = PAPER;
    g.fillRect(0, 0, W, height);
    g.fillStyle = '#e2ebf5';
    for (let i = 18; i < W; i += 18) g.fillRect(i, 0, 1, height);
    for (let i = 18; i < height; i += 18) g.fillRect(0, i, W, 1);
    for (let i = 27; i < height - 12; i += 36) {
      g.fillStyle = '#6a4df0';
      g.beginPath();
      g.arc(20, i, 5, 0, 7);
      g.fill();
      g.fillStyle = '#9a9ab0';
      g.beginPath();
      box(g, -6, i - 2.5, 27, 5, 2.5);
      g.fill();
    }
  }

  text(a.title, L, y, 16, SOFT);
  y += 31;
  lines(a.date, L, 30, INK, inner + 8, 32);
  if (a.note) {
    y -= 8;
    text(a.note, L, y, 17, SOFT);
    y += 20;
  }
  if (a.boxes.length) {
    y -= 10;
    const w = (inner - 8 * (a.boxes.length - 1)) / a.boxes.length;
    a.boxes.forEach((b, i) => {
      const x = L + i * (w + 8);
      if (paint) {
        g.fillStyle = PAPER;
        g.beginPath();
        box(g, x, y, w, 58, 13);
        g.fill();
      }
      stroke(b.color, 2, () => box(g, x, y, w, 58, 13));
      text(b.label, x + w / 2, y + 21, 15, SOFT, 'center');
      text(b.value, x + w / 2, y + 47, 24, INK, 'center');
    });
    y += 66;
  }

  heading(a.route.title);
  if (!a.route.rows.length) lines(a.route.empty, L, 18, SOFT, inner);
  else {
    const at: Array<{ x: number; y: number; row: PageRow; lines: string[] }> = [];
    g.font = font(20);
    let top = y - 6;
    a.route.rows.forEach((row, i) => {
      const l = wrap(g, row.title, inner - 78);
      const h = Math.max(54, l.length * 22 + (row.sub ? 18 : 0) + 14);
      at.push({ x: L + (i % 2 ? 44 : 20), y: top + h / 2, row, lines: l });
      top += h;
    });
    const road = () => {
      g.moveTo(at[0]!.x, at[0]!.y);
      for (let i = 1; i < at.length; i++) {
        const [p, q] = [at[i - 1]!, at[i]!];
        const mid = (p.y + q.y) / 2;
        g.bezierCurveTo(p.x, mid, q.x, mid, q.x, q.y);
      }
    };
    if (paint && at.length > 1) {
      stroke('#6542e0', 11, road);
      g.setLineDash([1, 9]);
      stroke('#ffffffb0', 1.8, road);
      g.setLineDash([]);
    }
    for (const p of at) {
      if (paint) badge(g, p.row, p.x, p.y, 19);
      const tall = p.lines.length * 22 + (p.row.sub ? 18 : 0);
      let ty = p.y - tall / 2 + 17;
      for (const l of p.lines) {
        text(l, L + 78, ty, 20, INK);
        ty += 22;
      }
      if (p.row.sub) text(p.row.sub, L + 78, ty - 3, 16, SOFT);
    }
    y = top + 4;
  }

  if (a.habits.rows.length) {
    heading(a.habits.title);
    const w = (inner - 12) / 2;
    for (let i = 0; i < a.habits.rows.length; i += 2) {
      const pair = a.habits.rows.slice(i, i + 2);
      g.font = font(18);
      const said = pair.map((h) => wrap(g, h.name, w - 34));
      pair.forEach((h, k) => {
        const x = L + k * (w + 12);
        if (paint)
          said[k]!.forEach((l, n) => {
            g.font = font(18);
            g.globalAlpha = 0.32;
            g.fillStyle = h.color;
            g.beginPath();
            box(g, x + 27, y - 14 + n * 21, g.measureText(l).width + 8, 18, 5);
            g.fill();
            g.globalAlpha = 1;
          });
        said[k]!.forEach((l, n) => text(l, x + 31, y + n * 21, 18, INK));
        stroke(INK, 1.8, () => box(g, x + 1, y - 15, 19, 19, 4));
        stroke(PEN, 2.8, () => {
          g.moveTo(x + 5, y - 6);
          g.lineTo(x + 10, y - 1);
          g.lineTo(x + 23, y - 19);
        });
      });
      y += Math.max(...said.map((l) => l.length)) * 21 + 11;
    }
    y -= 8;
  }

  if (a.goals.rows.length) {
    heading(a.goals.title);
    for (const r of a.goals.rows) {
      g.font = font(20);
      const said = wrap(g, r.title, inner - 48);
      const top = y;
      said.forEach((l, n) => text(l, L + 48, y + n * 22, 20, INK));
      y += said.length * 22 - 4;
      text(r.sub, L + 48, y, 16, SOFT);
      y += 8;
      if (paint) {
        badge(g, r, L + 19, (top - 16 + y + 10) / 2, 18);
        g.fillStyle = '#e4e4ee';
        g.beginPath();
        box(g, L + 48, y, inner - 48, 9, 4.5);
        g.fill();
        g.fillStyle = r.color;
        g.beginPath();
        box(g, L + 48, y, Math.max(9, (inner - 48) * r.share), 9, 4.5);
        g.fill();
      }
      y += 36;
    }
    y -= 18;
  }

  for (const b of a.extra) {
    heading(b.title);
    for (const l of b.lines) lines(l, L, 18, INK, inner, 23);
    y -= 6;
  }
  if (a.left.rows.length) {
    heading(a.left.title);
    for (const l of a.left.rows) {
      stroke(SOFT, 1.6, () => box(g, L + 1, y - 14, 17, 17, 4));
      lines(l, L + 28, 18, INK, inner - 28, 23);
      y += 4;
    }
    y -= 8;
  }
  if (a.message.text) {
    heading(a.message.title);
    lines(a.message.text, L, 20, PEN, inner, 25);
  }
  y += 14;
  lines(a.footer, L, 14, SOFT, inner);
  return y + 8;
}

/** Sem canvas (ou antes de a letra chegar) devolve false, e a versão em texto continua lá. */
export function drawDayPage(canvas: HTMLCanvasElement, a: DayPageArt): boolean {
  if (typeof Path2D === 'undefined') return false;
  const g = canvas.getContext('2d');
  if (!g) return false;
  const h = Math.ceil(run(g, a, 0));
  const k = h > 4000 ? 2 : 3;
  canvas.width = W * k;
  canvas.height = h * k;
  g.scale(k, k);
  run(g, a, h);
  return true;
}
