/** O desenho da folha do dia. É o mesmo na tela e na imagem que vai para a família. */
export interface PageRow {
  /** Onde está o desenho do ícone, já na página. */
  icon: SVGSVGElement | null;
  color: string;
  ink: string;
  title: string;
  sub: string;
  /** Aconteceu dentro da linha de cima: menor e mais para dentro. */
  inner?: boolean;
}
export interface DayPageArt {
  title: string;
  date: string;
  note: string;
  boxes: Array<{ label: string; value: string; color: string }>;
  route: { title: string; rows: PageRow[]; empty: string; hide?: true };
  habits: { title: string; rows: Array<{ name: string; color: string }> };
  goals: { title: string; rows: Array<PageRow & { share: number }> };
  extra: Array<{ title: string; lines: string[] }>;
  left: { title: string; rows: string[] };
  message: { title: string; text: string };
  footer: string;
}

/** A largura da folha comprida, a da tela. */
const TALL = 360;
const L = 44;
const R = 20;
const INK = '#23233a';
const PEN = '#2450c4';
const PAPER = '#fffefa';
const font = (n: number) => `${n}px "Minha Letra", "Patrick Hand", "Comic Sans MS", cursive`;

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

const GAP = 26;
/** Desenha (ou só mede, sem `paint`) e devolve a altura da folha. Com mais de uma coluna, sai no formato de uma foto. */
function run(g: G, a: DayPageArt, height: number, W = TALL, cols = 1, bold = false): number {
  const paint = height > 0;
  const full = W - L - R;
  const SOFT = bold ? '#3d3d57' : '#5d5d78';
  const sub = bold ? 18 : 16;
  // Em colunas, o desenho encosta mais na margem e sobra lugar para o nome.
  const gut = cols > 1 ? 60 : 78;
  const inner = (full - GAP * (cols - 1)) / cols;
  // Onde a coluna de agora começa.
  let X = L;
  let y = 34;
  const text = (s: string, x: number, at: number, size: number, color: string, align: CanvasTextAlign = 'left') => {
    g.font = font(size);
    if (!paint) return;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(s, x, at);
    // Na foto, a letra sai mais cheia, para ler de longe.
    if (bold) {
      g.strokeStyle = color;
      g.lineWidth = size / 42;
      g.lineJoin = 'round';
      g.strokeText(s, x, at);
    }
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
    text(s, X, y, 23, PEN);
    const w = g.measureText(s).width;
    stroke(PEN, 1.6, () => {
      g.moveTo(X, y + 6);
      g.quadraticCurveTo(X + w * 0.5, y + 3, X + w + 6, y + 6.5);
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

  const rowTall = (row: PageRow, n: number) => Math.max(cols > 1 ? 48 : 54, n * 22 + (row.sub ? 18 : 0) + (cols > 1 ? 8 : 14));
  const path = (rows: readonly PageRow[]) => {
  const at: Array<{ x: number; y: number; row: PageRow; lines: string[] }> = [];
  g.font = font(20);
  let top = y - 6;
  rows.forEach((row, i) => {
    const l = wrap(g, row.title, inner - gut - (row.inner ? 18 : 0));
    const h = rowTall(row, l.length);
    at.push({ x: X + (i % 2 ? (cols > 1 ? 32 : 44) : 19), y: top + h / 2, row, lines: l });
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
    if (paint) badge(g, p.row, p.x, p.y, p.row.inner ? 14 : 19);
    const tall = p.lines.length * 22 + (p.row.sub ? 18 : 0);
    const tx = X + gut + (p.row.inner ? 18 : 0);
    let ty = p.y - tall / 2 + 17;
    for (const l of p.lines) {
      text(l, tx, ty, 20, INK);
      ty += 22;
    }
    if (p.row.sub) text(p.row.sub, tx, ty - 3, sub, SOFT);
  }
  y = top + 4;
  };

  text(a.title, L, y, 16, SOFT);
  y += 31;
  lines(a.date, L, 30, INK, full + 8, 32);
  if (a.note) {
    y -= 8;
    text(a.note, L, y, 17, SOFT);
    y += 20;
  }
  if (a.boxes.length) {
    y -= 10;
    const w = (full - 8 * (a.boxes.length - 1)) / a.boxes.length;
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

  if (!a.route.hide) heading(a.route.title);
  if (a.route.hide) y -= 14;
  else if (!a.route.rows.length) lines(a.route.empty, L, 18, SOFT, inner);
  else {
    const start = y;
    // As colunas terminam quase juntas, mesmo com nomes compridos de um lado.
    g.font = font(20);
    const tall = a.route.rows.map((x) => rowTall(x, wrap(g, x.title, inner - gut).length));
    const all = tall.reduce((n, h) => n + h, 0);
    const parts: PageRow[][] = Array.from({ length: cols }, () => []);
    let sum = 0;
    a.route.rows.forEach((x, i) => {
      parts[Math.min(cols - 1, Math.floor(((sum + tall[i]! / 2) / all) * cols))]!.push(x);
      sum += tall[i]!;
    });
    let low = y;
    for (const [c, rows] of parts.entries()) {
      if (!rows.length) continue;
      X = L + c * (inner + GAP);
      y = start;
      path(rows);
      low = Math.max(low, y);
    }
    X = L;
    y = low;
  }

  const blocks: Array<() => void> = [
    ...(a.habits.rows.length ? [() => {
    if (a.habits.rows.length) {
      heading(a.habits.title);
      const pairs = inner < 260 ? 1 : 2;
      const w = pairs === 1 ? inner : (inner - 12) / 2;
      for (let i = 0; i < a.habits.rows.length; i += pairs) {
        const pair = a.habits.rows.slice(i, i + pairs);
        g.font = font(18);
        const said = pair.map((h) => wrap(g, h.name, w - 34));
        pair.forEach((h, k) => {
          const x = X + k * (w + 12);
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
    }] : []),
    ...(a.goals.rows.length ? [() => {
    if (a.goals.rows.length) {
      heading(a.goals.title);
      for (const r of a.goals.rows) {
        g.font = font(20);
        const said = wrap(g, r.title, inner - 48);
        const top = y;
        said.forEach((l, n) => text(l, X + 48, y + n * 22, 20, INK));
        y += said.length * 22 - 4;
        lines(r.sub, X + 48, sub, SOFT, inner - 48, 20);
        y -= 20;
        y += 8;
        if (paint) {
          badge(g, r, X + 19, (top - 16 + y + 10) / 2, 18);
          g.fillStyle = '#e4e4ee';
          g.beginPath();
          box(g, X + 48, y, inner - 48, 9, 4.5);
          g.fill();
          g.fillStyle = r.color;
          g.beginPath();
          box(g, X + 48, y, Math.max(9, (inner - 48) * r.share), 9, 4.5);
          g.fill();
        }
        y += 36;
      }
      y -= 18;
    }
    }] : []),
    ...a.extra.map((b) => () => {
      heading(b.title);
      for (const l of b.lines) lines(l, X, 18, INK, inner, 23);
      y -= 6;
    }),
    ...(a.left.rows.length ? [() => {
    if (a.left.rows.length) {
      heading(a.left.title);
      for (const l of a.left.rows) {
        stroke(SOFT, 1.6, () => box(g, X + 1, y - 14, 17, 17, 4));
        lines(l, X + 28, 18, INK, inner - 28, 23);
        y += 4;
      }
      y -= 8;
    }
    }] : []),
    ...(a.message.text ? [() => {
    if (a.message.text) {
      heading(a.message.title);
      lines(a.message.text, X, 20, PEN, inner, 25);
    }
    }] : []),
  ];
  // Cada parte vai para a coluna que está mais vazia.
  const ends = Array.from({ length: cols }, () => y);
  for (const draw of blocks) {
    const c = ends.indexOf(Math.min(...ends));
    X = L + c * (inner + GAP);
    y = ends[c]!;
    draw();
    ends[c] = y;
  }
  X = L;
  y = Math.max(...ends);
  y += 14;
  if (a.footer) lines(a.footer, L, 14, SOFT, full);
  return y + 8;
}

/** Sem canvas (ou antes de a letra chegar) devolve false, e a versão em texto continua lá. */
export function drawDayPage(canvas: HTMLCanvasElement, a: DayPageArt): boolean {
  return paintOn(canvas, a, TALL, 1);
}

/** Mais alta que isto, a conversa corta. Mais larga que isto, a letra fica pequena no celular de quem recebe. */
const PHOTO = 1.5;
const WIDE = 522;
const fit = (g: G, a: DayPageArt): { w: number; cols: number } | null => {
  for (let w = TALL; w <= WIDE; w += 18) for (const cols of w < 468 ? [1] : [1, 2]) if (run(g, a, 0, w, cols, true) <= w * PHOTO) return { w, cols };
  return null;
};
/** As folhas para mandar, com letra grande: uma só no dia curto; no cheio, a rota primeiro e o resto na seguinte. */
export function drawDayPhotos(a: DayPageArt, pageOf: (n: number, total: number) => string): HTMLCanvasElement[] {
  const g = typeof Path2D === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!g) return [];
  const rest: DayPageArt = { ...a, note: '', boxes: [], route: { ...a.route, rows: [], hide: true } };
  const bare: DayPageArt = { ...a, habits: { ...a.habits, rows: [] }, goals: { ...a.goals, rows: [] }, extra: [], left: { ...a.left, rows: [] }, message: { ...a.message, text: '' }, footer: '' };
  let pages = [a];
  if (!fit(g, a)) {
    const { rows } = a.route;
    // A rota se divide em quantas folhas precisar para a letra continuar grande.
    let n = 1;
    const part = (k: number): DayPageArt => ({ ...bare, ...(k ? { note: '', boxes: [] } : {}), route: { ...a.route, rows: rows.slice(Math.ceil((rows.length * k) / n), Math.ceil((rows.length * (k + 1)) / n)) } });
    while (n < 6 && !Array.from({ length: n }, (_, k) => part(k)).every((p) => fit(g, p))) n++;
    const more = a.habits.rows.length + a.goals.rows.length + a.extra.length + a.left.rows.length + a.message.text.length > 0;
    pages = [...Array.from({ length: n }, (_, k) => part(k)), ...(more ? [rest] : [])];
    if (!more) pages[pages.length - 1]!.footer = a.footer;
    pages = pages.map((p, k) => ({ ...p, title: `${p.title} · ${pageOf(k + 1, pages.length)}` }));
  }
  return pages.map((p) => {
    const { w, cols } = fit(g, p) ?? { w: WIDE, cols: 2 };
    const c = document.createElement('canvas');
    paintOn(c, p, w, cols, true);
    return c;
  });
}

function paintOn(canvas: HTMLCanvasElement, a: DayPageArt, w: number, cols: number, bold = false): boolean {
  if (typeof Path2D === 'undefined') return false;
  const g = canvas.getContext('2d');
  if (!g) return false;
  const h = Math.ceil(run(g, a, 0, w, cols, bold));
  const k = h > 4000 ? 2 : 3;
  canvas.width = w * k;
  canvas.height = h * k;
  g.scale(k, k);
  run(g, a, h, w, cols, bold);
  return true;
}
