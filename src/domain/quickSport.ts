import type { DateKey } from './dates';
import { MUSCLE } from './gym';
import { plain } from './routeIcons';
import { saidDay } from './saidDay';

/* "basquete 1h30", "perdi de 3 a 1 no futebol", "corri 5km ontem": o esporte, quanto tempo, o placar e o dia. */

export interface QuickSport {
  name: string;
  /** Nulo quando a pessoa não disse. */
  minutes: number | null;
  distance: string;
  score: string;
  outcome: 'win' | 'loss' | 'draw' | null;
  /** "Treino de peito": o que foi treinado. */
  title: string;
  date: DateKey;
}
const VERB: Array<[RegExp, string]> = [
  [/^(?:corri|correr)$/, 'Corrida'],
  [/^(?:nadei|nadar)$/, 'Natação'],
  [/^(?:pedalei|pedalar)$/, 'Ciclismo'],
  [/^(?:caminhei|caminhar|andei)$/, 'Caminhada'],
  [/^(?:malhei|malhar)$/, 'Academia'],
];

export function parseSport(input: string, today: DateKey): QuickSport | null {
  const said = saidDay(input, today);
  let s = ` ${said.text} `;
  const take = (re: RegExp) => {
    const m = re.exec(s);
    if (m) s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`;
    return m;
  };
  const sc = take(/ (?:de |por )?(\d{1,3}) ?(?:a|x|×) ?(\d{1,3})(?![\d\p{L}])/iu);
  const km = take(/ (?:de |por )?(\d+(?:[.,]\d+)? ?(?:km|quil[ôo]metros?|metros?|m))(?!\p{L})/iu);
  const h = take(/ (?:de |por |durante )?(\d{1,2}|uma|duas) ?h(?:oras?)?(?!\p{L}) ?(?:e )?(?:(\d{1,2}|meia)(?: ?min(?:utos?)?)?)?(?=\s)/iu);
  const min = h ? null : take(/ (?:de |por |durante )?(\d{1,3}|meia hora) ?(?:min(?:utos?)?)?(?=\s)/iu);
  const hours = h ? (Number(h[1]) || (/^d/i.test(h[1]!) ? 2 : 1)) * 60 + (h[2] === 'meia' ? 30 : Number(h[2] ?? 0)) : 0;
  const minutes = h ? hours : min ? (/^meia/i.test(min[1]!) ? 30 : Number(min[1])) : null;
  if (minutes !== null && (minutes < 1 || minutes > 1440)) return null;
  const how = take(/ (?:eu )?(perdi|ganhei|venci|empatei|perdemos|ganhamos|vencemos|empatamos)(?!\p{L})/iu);
  const outcome = !how ? null : /^perd/i.test(how[1]!) ? 'loss' : /^emp/i.test(how[1]!) ? 'draw' : 'win';
  const name = s
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:eu )?(?:fiz|joguei|jogamos|treinei|pratiquei|fui (?:n[ao]|pr[ao]|para [ao]))\s+/i, '')
    .replace(/^(?:(?:o|a|um|uma|no|na|de|do|da|jogo|partida|treino|aula)\s+)+(?=\S)/i, '')
    .replace(/\s+(?:de|por|no|na|com)$/i, '')
    .trim();
  if (!name || /\d/.test(name)) return null;
  // "Treino de peito 1h" é academia, e não um esporte chamado Peito.
  const muscle = MUSCLE.test(plain(name)) ? name.charAt(0).toLocaleUpperCase() + name.slice(1) : '';
  const known = muscle ? 'Academia' : VERB.find(([re]) => re.test(plain(name)))?.[1];
  return { name: known ?? name.charAt(0).toLocaleUpperCase() + name.slice(1), minutes, distance: km?.[1]?.trim() ?? '', score: sc ? `${sc[1]} × ${sc[2]}` : '', outcome, title: muscle, date: said.date };
}
