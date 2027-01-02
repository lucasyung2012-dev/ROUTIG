import { plain } from './routeIcons';

/*
 * O horário da escola dito de uma vez: "segunda e terça fico na escola até 5h10, quarta até 2h20, quinta e sexta
 * saio meio-dia e 10". Vira uma linha simples para cada grupo de dias, do jeito que o "+" já entende.
 */

const NAMES = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'] as const;
const DAY = `(?:${NAMES.join('|')})(?:[- ]feira)?s?`;
const GROUP = new RegExp(`\\b(?:(?:de )?(${DAY}) (?:a|ate) (${DAY})|${DAY}(?:(?:,? e |, ?| )(?:de |na |as )?${DAY})*)\\b`, 'g');
const TIME = /\b(?:(meio[- ]dia)(?: e (meia|\d{1,2}))?|(\d{1,2})(?:(?:h|:| horas? e | e )(\d{2}|meia)|h| horas?)?)(?![\d/])/g;
const dayOf = (s: string) => NAMES.findIndex((n) => s.startsWith(n));
const two = (n: number) => String(n).padStart(2, '0');
const clock = (m: number) => `${Math.floor(m / 60)}:${two(m % 60)}`;

interface Said {
  at: number;
  end: number;
  min: number;
  start: boolean;
}
/** Começo do dia: "entro às 7", "das 7 às…", "saio pra escola 7h20". */
const BEGIN = /(?:\bentro|\bcomec[ao]|\bdas|\bpega?o|\bsaio (?:de casa )?(?:pra|para) (?:a |o )?(?:escola|colegio|aula)|\bde casa)(?: (?:as|a|ao|la pelas))?\s*$/;

function times(t: string): Said[] {
  return [...t.matchAll(TIME)].flatMap((m) => {
    const half = (x: string | undefined) => (x === 'meia' ? 30 : Number(x ?? 0));
    const start = BEGIN.test(t.slice(0, m.index));
    let h = m[1] ? 12 : Number(m[3]);
    const mm = half(m[1] ? m[2] : m[4]);
    if (h > 23 || mm > 59) return [];
    // Ninguém sai da escola às 3 da madrugada.
    if (!start && h >= 1 && h <= 7) h += 12;
    return [{ at: m.index, end: m.index + m[0].length, min: h * 60 + mm, start }];
  });
}

/** As linhas prontas, ou null quando a frase não é o horário da escola. */
export function schoolLines(input: string): string[] | null {
  const t = plain(input).replace(/\s+/g, ' ');
  if (!/\b(?:escola|colegio|aulas?)\b/.test(t) || !/\b(?:saio|saiu|sair|fico|ficar|termina|acaba|vou ate|ate)\b/.test(t) || /\b(?:prova|reuniao|festa|hoje|amanha|ontem|fui|fiquei|sai)\b/.test(t) || /\baulas? (?:de|com) (?!segunda|terca|quarta|quinta|sexta)/.test(t)) return null;
  const groups = [...t.matchAll(GROUP)].map((m) => {
    const a = m[1] ? dayOf(m[1]) : -1;
    const b = m[2] ? dayOf(m[2]) : -1;
    const days = a >= 0 && b >= a ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [...m[0].matchAll(new RegExp(DAY, 'g'))].map((x) => dayOf(x[0]));
    return { at: m.index, end: m.index + m[0].length, days };
  });
  const said = times(t);
  const ends = said.filter((x) => !x.start);
  if (!groups.length || !ends.length) return null;
  const start = said.find((x) => x.start)?.min ?? 7 * 60;
  // Dito duas vezes, vale a última: a pessoa se corrigiu.
  const out = new Map<number, number>();
  groups.forEach((g, i) => {
    const next = groups[i + 1]?.at ?? t.length;
    const mine = ends.find((e) => e.at >= g.end && e.at < next) ?? ends.filter((e) => e.end <= g.at && e.at >= (groups[i - 1]?.end ?? 0)).at(-1);
    if (mine && mine.min > start) for (const d of g.days) out.set(d, mine.min);
  });
  if (!out.size) return null;
  const by = new Map<number, number[]>();
  for (const [d, m] of [...out].sort((a, b) => a[0] - b[0])) by.set(m, [...(by.get(m) ?? []), d]);
  return [...by].map(([m, days]) => `Escola toda ${days.map((d) => NAMES[d]!.replace('terca', 'terça').replace('sabado', 'sábado')).join(' e ')} das ${clock(start)} às ${clock(m)}`);
}

/** "Eu acordo 7 da manhã e durmo às 11": a hora de sempre, em dia de aula. */
export function sleepLines(input: string): string[] | null {
  const t = plain(input).replace(/\s+/g, ' ');
  if (/\b(?:hoje|amanha|ontem|quando|se eu|depois que)\b/.test(t)) return null;
  const read = (re: RegExp, night: boolean) => {
    const m = re.exec(t);
    if (!m) return null;
    let h = Number(m[1]);
    const mm = m[2] === 'meia' ? 30 : Number(m[2] ?? 0);
    if (night && h >= 7 && h < 12) h += 12;
    else if (night && h === 12) h = 0;
    return h < 24 && mm < 60 ? h * 60 + mm : null;
  };
  const wake = read(/\b(?:eu|geralmente|normalmente|sempre)? ?acordo (?:geralmente |sempre )?(?:as |la pelas )?(\d{1,2})(?:(?:h|:| e )(\d{2}|meia))?\b/, false);
  const bed = read(/\bdurmo (?:geralmente |sempre )?(?:as |la pelas )?(\d{1,2})(?:(?:h|:| e )(\d{2}|meia))?\b/, true);
  const out = [wake === null ? '' : `Acordar de segunda a sexta às ${clock(wake)}${wake < 720 ? ' da manhã' : ''}`, bed === null ? '' : `Dormir toda domingo e segunda e terça e quarta e quinta às ${clock(bed)}`].filter(Boolean);
  return out.length ? out : null;
}
/** Quando as duas coisas vêm na mesma frase, cada uma vira as suas linhas. */
export function weekLines(input: string): string | null {
  const school = schoolLines(input);
  const sleep = sleepLines(input);
  if (!school && !sleep) return null;
  return [...(sleep ?? []), ...(school ?? [])].join('\n');
}
