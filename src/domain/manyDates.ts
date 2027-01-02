import { plain } from './routeIcons';

/**
 * Várias datas na mesma frase: "dia 25 é Natal, 24 é véspera de Natal, comemoração à noite, 31 é véspera de Ano Novo".
 * Devolve uma frase para cada coisa, cada uma com a sua data. Null quando a frase fala de uma data só.
 */
const MONTHS = 'janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|january|february|march|april|may|june|july|august|september|october|november|december';
const DAY = '(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?';
const FEAST = /^(?:a |o )?(vespera de natal|vespera d[eo] ano[- ]novo|vespera d[eo] reveillon|natal|ano[- ]novo|reveillon)(?![a-z])/;
const FEAST_NAME = (s: string) => (/^vespera de natal/.test(s) ? 'Véspera de Natal' : /^vespera/.test(s) ? 'Véspera de Ano Novo' : s === 'natal' ? 'Natal' : s === 'reveillon' ? 'Réveillon' : 'Ano Novo');
const ANCHOR = new RegExp(
  `(?<![a-z0-9/:])(?:(?:n?[oa]|em|neste|nesse|nesta|nessa) )?(?:(?:dia )?\\d{1,2}o?(?: de (?:${MONTHS})(?![a-z])|/\\d{1,2}(?!\\d))|dia \\d{1,2}(?![\\d:])|\\d{1,2}(?= (?:que )?(?:e|eh|vai|sera|tem) )|\\d{1,2}(?= (?:a )?(?:vespera|natal|ano[- ]novo|reveillon))|depois de amanha|amanha|hoje|${DAY}(?: que vem)?)(?![a-z])`,
  'g',
);
/** Antes da primeira data: só o pedido ("adiciona aí que…"), sem assunto nenhum. */
const ORDER = /^(?:(?:adicion\w*|coloc\w*|marc[ae]\w*|bot[ae]\w*|anot\w*|poe|por favor|que|ai|entao|tipo|olha|eu|quero|e|no calendario|para mim|pra mim|vai ter|tem|tenho|vou ter|add|ess[ae] semana|semana que vem)(?![a-z])|[\s,.:;-])+/;
const LEAD = /^(?:(?:que|e|eh|sera|vai ser|vai ter|vou ter|eu tenho|tenho|tem|dai|ai|tambem|la)(?![a-z])|[\s,.:;-])+/;
const TAIL = /(?:[\s,.:;-]+|(?<![a-z])(?:e|ai|no|na|o|a|vai ter|depois))+$/;

/** Sem acento e com o mesmo tamanho, para cortar os dois juntos. */
const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
const strip = (s: string, re: RegExp) => {
  const m = re.exec(flat(s));
  return m && m[0] ? s.slice(0, m.index) + s.slice(m.index + m[0].length) : s;
};
const body = (s: string) => strip(strip(s, LEAD), TAIL).trim();

interface Anchor {
  at: number;
  end: number;
  text: string;
}

function anchors(line: string): Anchor[] {
  const f = flat(line);
  const out: Anchor[] = [];
  for (const m of f.matchAll(ANCHOR)) {
    const end = m.index + m[0].length;
    const before = f.slice(0, m.index);
    const after = f.slice(end);
    const num = /^\d{1,2}$/.test(m[0].trim());
    // "25 e 26" não é "25 é".
    if (num && / (?:que )?e /.test(after.slice(0, 7)) && !/^ (?:que )?é /i.test(line.slice(end, end + 7))) continue;
    // Horas, intervalos e "toda segunda" são de outra leitura.
    if (/(?:\b(?:ate|a|as|ao|das|entre|tod[oa]s?|tod[oa]s? [oa]s|de)|-) $/.test(before) || (/\d/.test(m[0]) ? /^ (?:a|ate|as) (?:o )?(?:dia )?\d/ : /^ (?:a|ate) (?:o )?(?:dia )?\d/).test(after) || /^\s?(?:h\b|horas?\b|min|:)/.test(after)) continue;
    const prev = out.at(-1);
    // "dia 25, sexta": a mesma data dita de dois jeitos.
    if (prev && /\d/.test(prev.text) && !/\d/.test(m[0]) && !body(line.slice(prev.end, m.index))) {
      prev.end = end;
      continue;
    }
    const text = m[0].trim();
    out.push({ at: m.index, end, text: num ? `dia ${text}` : text });
  }
  return out;
}

function phrases(what: string, when: string): string[] {
  const f = FEAST.exec(flat(what));
  if (!f) return [`${what} ${when}`];
  const rest = body(what.slice(f[0].length));
  // "Natal à noite" continua sendo o dia todo; "Natal, comemoração à noite" são duas coisas.
  const more = rest && !/^(?:a|de|pela) (?:noite|tarde|manha)$/.test(flat(rest)) && !/^(?:do|da|de|com|n[oa]) /.test(flat(rest));
  if (rest && !more && /^(?:do|da|de|com|n[oa]) /.test(flat(rest))) return [`${what} ${when}`];
  return [`${FEAST_NAME(f[1]!)} ${when}`, ...(more ? [`${rest} ${when}`] : [])];
}

export function splitDates(line: string): string[] | null {
  const list = anchors(line);
  if (list.length < 2) return null;
  const head = strip(line.slice(0, list[0]!.at), ORDER).trim();
  if (head) {
    // "Almoço sábado e cinema domingo": a data vem no fim de cada pedaço.
    const parts = line.split(/,\s+|;\s*|\s+e\s+/).map((p) => p.trim()).filter(Boolean);
    const each = parts.map((p) => ({ p, a: anchors(p) }));
    if (!each.every(({ p, a }) => a.length === 1 && body(p.slice(0, a[0]!.at) + p.slice(a[0]!.end)))) return null;
    // "De 2/1 a 4/1 vou viajar": o "a 4/1" fecha um intervalo, e o pedaço fica como foi dito.
    return each.flatMap(({ p, a }) => (/^a \d/.test(a[0]!.text) && /\d $/.test(flat(p).slice(0, a[0]!.at)) ? [p] : phrases(body(strip(p.slice(0, a[0]!.at), ORDER) + p.slice(a[0]!.end)), a[0]!.text)));
  }
  const said = list.map((a, i) => line.slice(a.end, list[i + 1]?.at ?? line.length));
  const what = said.map(body);
  const last = what.length - 1;
  if (!what[last]) {
    // "…, comemoração à noite, dia 24": a última data é do pedaço que veio antes dela.
    const before = said[last - 1]!;
    const cut = strip(before, TAIL).lastIndexOf(',');
    if (cut < 0 || !body(before.slice(0, cut))) return null;
    what[last] = body(before.slice(cut + 1));
    what[last - 1] = body(before.slice(0, cut));
  }
  // "Segunda e quarta academia": a primeira data usa o assunto da seguinte.
  for (let i = last - 1; i >= 0; i--) what[i] ||= what[i + 1]!;
  return list.flatMap((a, i) => phrases(what[i]!, a.text));
}
