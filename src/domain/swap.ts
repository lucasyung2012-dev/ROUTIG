import { plain } from './routeIcons';

/** Sem acento e minúsculo, com o mesmo tamanho: a posição vale nos dois textos. */
export const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
/** Troca pelo texto sem acento, mantendo o que a pessoa escreveu no resto. `null` deixa como está. */
export function swap(s: string, re: RegExp, by: (m: RegExpExecArray, own: string) => string | null): string {
  let from = 0;
  for (let i = 0; i < 30; i++) {
    const m = re.exec(flat(s).slice(from));
    if (!m) break;
    const at = from + m.index;
    const v = by(m, s.slice(at, at + m[0].length));
    if (v !== null) s = s.slice(0, at) + v + s.slice(at + m[0].length);
    from = at + (v === null ? Math.max(1, m[0].length) : v.length);
  }
  return s;
}
