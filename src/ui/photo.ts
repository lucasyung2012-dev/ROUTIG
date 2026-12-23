/* O corte de uma foto: as contas e o desenho. A tela é o PhotoEditor. */

export const MAX_ZOOM = 5;
/** Foto de celular tem dezenas de megapixels: aberta inteira, trava o aparelho. */
const WORK_SIDE = 2400;
const SAVE_SIDE = 1280;

export interface Point {
  x: number;
  y: number;
}
const size = (w: number, h: number, ratio: number, zoom: number) => {
  const cw = Math.min(w, h * ratio);
  return { w: cw / zoom, h: cw / ratio / zoom };
};
/** O centro (de 0 a 1) nunca deixa o corte sair da foto. */
export function clampCenter(w: number, h: number, ratio: number, zoom: number, c: Point): Point {
  const s = size(w, h, ratio, zoom);
  const keep = (v: number, half: number) => Math.min(1 - half, Math.max(half, v));
  return { x: keep(c.x, s.w / w / 2), y: keep(c.y, s.h / h / 2) };
}
/** O pedaço da foto que aparece no quadro. */
export function cropRect(w: number, h: number, ratio: number, zoom: number, center: Point) {
  const s = size(w, h, ratio, zoom);
  const c = clampCenter(w, h, ratio, zoom, center);
  return { x: c.x * w - s.w / 2, y: c.y * h - s.h / 2, w: s.w, h: s.h };
}

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
export async function loadPhoto(photo: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(photo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, WORK_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = canvasOf(img.naturalWidth * k, img.naturalHeight * k);
    const g = c.getContext('2d')!;
    // JPEG não tem transparência: sem isto, o fundo de um PNG ficaria preto.
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Um quarto de volta para a direita. */
export function turned(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = canvasOf(src.height, src.width);
  const g = c.getContext('2d')!;
  g.translate(c.width, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(src, 0, 0);
  return c;
}
export function exportCrop(src: HTMLCanvasElement, r: { x: number; y: number; w: number; h: number }): Promise<Blob> {
  const k = Math.min(1, SAVE_SIDE / Math.max(r.w, r.h));
  const c = canvasOf(r.w * k, r.h * k);
  c.getContext('2d')!.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('encode'))), 'image/jpeg', 0.85));
}
