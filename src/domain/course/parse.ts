import type { Ask } from '../lesson';
import { plain } from '../routeIcons';

/*
 * O curso guardado no app: cada matéria é um texto simples, fácil de ler e de corrigir.
 *
 *   # id | Título | ano (9 = base, 1 = 1º do médio, 2 = desafio) | palavras de busca
 *   > uma tela de explicação        = o exemplo
 *   ? pergunta | certa | errada | errada | errada || por quê
 *   _ frase com a [resposta/outra forma] no lugar || por quê
 *   w pergunta | resposta/outra forma || por quê
 *   o pedido | primeiro | segundo | terceiro || por quê
 *   p pedido | a = b | c = d | e = f || por quê
 *   h frase para ouvir e escrever || tradução
 *   @ conta que o app inventa na hora
 */
export interface Unit {
  id: string;
  title: string;
  level: number;
  /** Palavras que ligam a prova marcada a esta lição. */
  keys: string;
  explain: string[];
  example: string;
  asks: Ask[];
  gens: string[];
}
export interface Course {
  subject: string;
  units: Unit[];
}

/** Um nome curto e estável para a pergunta: mudar a ordem no texto não troca os erros guardados. */
export function askId(q: string): string {
  let h = 5381;
  for (const c of q) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
/** "4/quatro" são duas formas de responder; "3/4" é uma fração. */
const ways = (s: string) => s.split(/(?<!\d)\/|\/(?!\d)/).map((x) => x.trim());
const cut = (s: string) => s.split(/\s+\|\s+/).map((x) => x.trim());

export function parseCourse(subject: string, text: string, voice = ''): Course {
  const units: Unit[] = [];
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    const mark = l[0]!;
    const [body = '', why = ''] = l.slice(1).trim().split(/\s+\|\|\s+/);
    if (mark === '#') {
      const [id = '', title = '', level = '', keys = ''] = cut(body);
      units.push({ id, title, level: Number(level), keys: plain(`${title} ${keys}`), explain: [], example: '', asks: [], gens: [] });
      continue;
    }
    const u = units.at(-1);
    if (!u) throw new Error(`Linha sem lição: ${l}`);
    const f = cut(body);
    const base = { id: askId(body), why };
    if (mark === '>') u.explain.push(body.replace(/\s*\\n\s*/g, '\n'));
    else if (mark === '=') u.example = body.replace(/\s*\\n\s*/g, '\n');
    else if (mark === '@') u.gens.push(body);
    else if (mark === '?') u.asks.push({ ...base, kind: 'choice', q: f[0]!, options: f.slice(1), answer: 0 });
    else if (mark === '_') {
      const m = /\[([^\]]+)\]/.exec(body);
      if (!m) throw new Error(`Falta a resposta: ${l}`);
      const [answer, ...also] = ways(m[1]!);
      u.asks.push({ ...base, kind: 'blank', q: body.replace(m[0], '_____'), answer: answer!, ...(also.length ? { also } : {}) });
    } else if (mark === 'w') {
      const [answer, ...also] = ways(f[1]!);
      u.asks.push({ ...base, kind: 'blank', q: f[0]!, answer: answer!, ...(also.length ? { also } : {}) });
    } else if (mark === 'o') u.asks.push({ ...base, kind: 'order', q: f[0]!, parts: f.slice(1) });
    else if (mark === 'p') u.asks.push({ ...base, kind: 'pairs', q: f[0]!, pairs: f.slice(1).map((x) => x.split(/\s+=\s+/) as [string, string]) });
    else if (mark === 'h') u.asks.push({ ...base, kind: 'blank', q: '', answer: body, say: { text: body, lang: voice } });
    else throw new Error(`Linha estranha: ${l}`);
  }
  return { subject, units };
}
