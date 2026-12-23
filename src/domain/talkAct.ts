import { addDays, type DateKey } from './dates';
import { iconFor, plain, type RouteIcon } from './routeIcons';
import { parseQuick } from './quickParse';
import { spokenHours } from './spoken';

/* O "+" também obedece: mudar, apagar, anotar, perguntar, focar e criar hábito. O resto da frase segue o caminho de sempre. */

export type Act = { raw: string } & (
  | { type: 'remove'; q: string; date: DateKey | null; soft: boolean }
  | { type: 'move'; q: string; from: DateKey | null; date: DateKey | null; time: string | null; minutes: number | null }
  | { type: 'habit'; title: string; icon: RouteIcon; times: number | null; weekdays: number[]; time: string | null }
  | { type: 'note'; title: string; text: string }
  | { type: 'phrase'; text: string }
  | { type: 'list'; title: string; items: string[]; date: DateKey | null }
  | { type: 'focus'; minutes: number; about: string; icon: RouteIcon }
  | { type: 'day'; date: DateKey }
  | { type: 'when'; q: string }
  | { type: 'spent'; from: DateKey; to: DateKey; span: 'today' | 'week' | 'month' }
  | { type: 'idea' }
  | { type: 'not'; title: string }
);

const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
const tidy = (s: string) => s.replace(/^[\s:,.-]+|[\s:,.;!?-]+$/g, '').trim();

const REMOVE = /^(?:(?:pode|por favor|quero|preciso) )*(apag(?:ar?|ue)|desmar(?:car?|que)|cancel(?:ar?|e)|exclu(?:ir?|a)|delet(?:ar?|e)|tir(?:a|e)|remov(?:er?|a)|delete|cancel|remove) (?:[oa]s? |the |my |meu |minha )?/;
const MOVE = /^(?:(?:pode|por favor|quero|preciso) )*(?:mud(?:ar?|e)|pass(?:ar?|e)|adi(?:ar?|e)|remar(?:car?|que)|tro(?:car?|que)|mov(?:er?|a)|antecip(?:ar?|e)|transf(?:erir|ere|ira)|move|reschedule) (?:[oa]s? |the |my |meu |minha )?(.+?) (?:para|pra|pro|to) (.+)$/;
const FREQ = '(?:tod[oa]s? (?:os )?dias?|diariamente|every day|(?:por|ao|a) dia|\\d (?:x|vezes|dias) (?:por|na) semana|tod[oa]s? )';
/** Coisas pequenas de todo dia: são hábito, não tarefa. */
const SMALL = new RegExp(`^(?:quero |vou |preciso )?(?:beber|tomar) .*\\b(?:agua|vitamina|remedio)\\b.*${FREQ}|^(?:quero |vou |preciso )?(?:arrumar a cama|meditar|alongar|escovar os dentes|passar fio dental|dormir cedo|drink water|meditate|make my bed)\\b.*${FREQ}`);
const PAST = /^(?:fui|fiz|li|vi|comi|bebi|dormi|corri|sai|assisti|consegui|escrevi|tive|[a-z]{2,}[^raeio\s]ei)$/;
const INF = /^(?:ler|ir|ver|[a-z]+(?:ar|er|ir))\b/;

const items = (s: string) => s.split(/\s*,\s*(?:e\s+)?|\s+e\s+/).map(tidy).filter(Boolean);

function readAct(input: string, today: DateKey): Act | null {
  const raw = input.trim();
  const s = spokenHours(raw).replace(/\s+/g, ' ').trim();
  const p = flat(s);
  let m: RegExpExecArray | null;

  /* ---------- Perguntas ---------- */
  if (/^(?:o )?que (?:eu )?(?:tenho|vou fazer|falta|tem)(?! que\b)\b(?!.*\bcomprar\b)|^(?:como (?:ta|esta|e) )(?:o )?meu dia|^what do i have|^whats? (?:on|next)/.test(p)) return { raw, type: 'day', date: parseQuick(`x ${s.replace(/[?]/g, '')}`, today)?.date ?? today };
  if ((m = /^(?:quando|que (?:dia|horas?)|when)(?: (?:e|vai ser|sera|tenho|is))? (?:[oa]s? |meu |minha |my |the )?(.+?)\??$/.exec(p)) && !/\b(?:vou|irei|quero)\b|,/.test(p) && /\?$|^(?:quando|que (?:dia|horas?)) (?:e|vai ser|sera|tenho)\b|^when/.test(p)) return { raw, type: 'when', q: tidy(s.slice(m.index + m[0].length - m[1]!.length - (p.endsWith('?') ? 1 : 0))) };
  if (/^quanto (?:eu )?(?:ja )?gastei|^how much (?:did|have) i spen/.test(p)) {
    const span = /\bhoje\b|today/.test(p) ? 'today' : /\bsemana\b|week/.test(p) ? 'week' : 'month';
    return { raw, type: 'spent', span, to: today, from: span === 'today' ? today : span === 'week' ? addDays(today, -6) : `${today.slice(0, 7)}-01` };
  }
  if (/\b(?:nada|sem nada) (?:para|pra) fazer\b|^o que (?:eu )?(?:posso|devo) fazer|^(?:me )?(?:da|de|sugere|sugira|sorteia) (?:uma |alguma |para mim|pra mim)|\bnothing to do\b|^(?:to|estou|tava) (?:entediad[oa]|no tedio)/.test(p)) return { raw, type: 'idea' };

  /* ---------- Não fiz ---------- */
  if ((m = /^(?:(?:eu|hoje|ainda|ontem) )*nao (?:(?:me|te) )?([a-z]+)/.exec(p)) && PAST.test(m[1]!) && !/,|\bmas\b/.test(p) && !/\bdormi\b/.test(p)) return { raw, type: 'not', title: cap(tidy(s)) };

  /* ---------- Anotar ---------- */
  if ((m = /^frase (?:do dia|de hoje):?\s+/.exec(p))) return { raw, type: 'phrase', text: cap(tidy(s.slice(m[0].length)) || s) };
  if ((m = /^(?:anot(?:ar?|e)(?: ai)?(?: que)?|(?:nova )?nota|take a note|note)\s*:?\s+/.exec(p)) && !/^nota \d/.test(p)) {
    const text = cap(tidy(s.slice(m[0].length)));
    if (text) return { raw, type: 'note', title: text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text, text };
  }
  if ((m = /^(?:(?:tive )?uma )?(?:ideia|idea)(?: (?:para|pra|pro|de|do|da|for) ([^:]+?))?\s*:\s*/.exec(p))) {
    const text = cap(tidy(s.slice(m[0].length)));
    if (text) return { raw, type: 'note', title: cap(tidy(s.slice(0, m[0].length))), text };
  }

  /* ---------- Listas ---------- */
  if ((m = /^(?:lista (?:de |para |pra )?([^:]+)|(?:shopping )?list)\s*:\s*/.exec(p))) {
    const l = items(s.slice(m[0].length));
    if (l.length) return { raw, type: 'list', title: cap(tidy(s.slice(0, m[0].length))), items: l.map(cap), date: null };
  }
  if (/^(?:(?:preciso|tenho que|vou) )?(?:comprar|buy) /.test(p) && /,/.test(p)) {
    const q = parseQuick(s, today);
    const l = q && !q.time ? items(q.title.replace(/^(?:tenho que |preciso )?(?:comprar|buy)\s+/i, '')) : [];
    // "Comprar pão, estudar e correr" são coisas diferentes.
    if (l.length > 2 && !l.some((x) => INF.test(flat(x)))) return { raw, type: 'list', title: /buy/.test(p) ? 'Shopping' : 'Compras', items: l.map(cap), date: q!.hasDate ? q!.date : null };
  }

  /* ---------- Foco agora ---------- */
  if (/^(?:(?:quero|vou|pode) )?(?:(?:comecar?|inici(?:ar?|e)|lig(?:ar?|ue)|coloc(?:ar?|a)|botar?|start) )?(?:um |uma |o |a )?(?:\d{1,3} ?(?:min(?:utos?)?|minutes) (?:de |of )?)?(?:foco|focar|timer|pomodoro|cronometro|focus)\b/.test(p) && !/\b(?:amanha|as \d|segunda|terca|quarta|quinta|sexta|sabado|domingo|todo)\b/.test(p)) {
    const min = /(\d{1,3}) ?min/.exec(p);
    const h = /(\d) ?h(?:ora)?/.exec(p);
    const about = /\b(?:foco|focar|focus)(?: (?:de |por )?\d{1,3} ?(?:min(?:utos?)?|h(?:oras?)?))? (?:no|na|em|de|para|pra|on) (.+?)(?: (?:por|de) \d.*)?$/.exec(p);
    const name = about ? cap(tidy(s.slice(p.lastIndexOf(about[1]!), p.lastIndexOf(about[1]!) + about[1]!.length))) : '';
    return { raw, type: 'focus', minutes: Math.min(240, Math.max(1, min ? Number(min[1]) : h ? Number(h[1]) * 60 : 25)), about: /^\d/.test(name) ? '' : name, icon: iconFor(name, 'star') };
  }

  /* ---------- Hábito ---------- */
  const named = /^(?:(?:quero |vou )?(?:cri(?:ar?|e)|adicion(?:ar?|e)|coloc(?:ar?|a)|bot(?:ar?|a)|add|create) )?(?:um |o |a )?(?:novo |new )?(?:habito|habit)(?: de| of)?\s*:?\s+/.exec(p);
  if (named || SMALL.test(p)) {
    const body = named ? s.slice(named[0].length) : s;
    const q = parseQuick(body.replace(/\s+(?:por|ao) dia\b/i, ' todo dia'), today);
    if (q) return { raw, type: 'habit', title: q.title, icon: q.icon, times: q.perWeek && q.perWeek < 7 ? q.perWeek : null, weekdays: q.repeat.length === 7 ? [] : q.repeat, time: q.time };
  }

  /* ---------- Mudar e apagar ---------- */
  if ((m = MOVE.exec(p))) {
    const at = p.length - m[2]!.length;
    const when = parseQuick(`qq ${/^\d{1,2}(?::\d\d|h)/.test(m[2]!) ? 'às ' : /^as \d/.test(m[2]!) ? '' : ''}${s.slice(at)}`, today);
    // "Passar roupa para a mãe" não é mudança: precisa sobrar só a hora ou o dia.
    if (when && (when.time || when.hasDate) && /^qq$/i.test(when.title)) {
      const start = p.indexOf(m[1]!, 0);
      const what = parseQuick(s.slice(start, start + m[1]!.length), today);
      if (what) return { raw, type: 'move', q: what.title, from: what.hasDate ? what.date : null, date: when.hasDate ? when.date : null, time: when.time, minutes: when.ends ? when.durationMin : null };
    }
  }
  if ((m = REMOVE.exec(p))) {
    const what = parseQuick(s.slice(m[0].length), today);
    if (what) return { raw, type: 'remove', q: what.title.replace(/\s+d[ao] (?:rota|calend[áa]rio|agenda)$/i, ''), date: what.hasDate ? what.date : null, soft: !/^(?:desmar|apagu?e? )/.test(m[1]!) };
  }
  return null;
}

/** Separa as ordens do que é para adicionar ou contar. Uma ordem vai até o próximo verbo de ordem, ou o fim da frase. */
export function takeActs(input: string, today: DateKey): { acts: Act[]; rest: string } {
  const acts: Act[] = [];
  const rest: string[] = [];
  for (const line of input.split(/\n+/)) {
    const keep: string[] = [];
    const parts = splitOrders(line);
    for (const part of parts) {
      const a = part.trim() ? readAct(part, today) : null;
      if (a) acts.push(a);
      else if (part.trim()) keep.push(part.trim());
    }
    if (keep.length) rest.push(parts.length > 1 ? keep.join('. ') : line);
  }
  return { acts, rest: rest.join('\n') };
}

const ORDER = '(?:apag(?:a|ue)|desmar(?:ca|que)|cancel(?:a|e)|exclui|delet(?:a|e)|mud(?:a|e)|adi(?:a|e)|remar(?:ca|que)|passa|anot(?:a|e)|cria|adiciona|marca|marque|coloca|bota)';
function splitOrders(line: string): string[] {
  const p = flat(line);
  const out: string[] = [];
  let from = 0;
  for (const m of p.matchAll(new RegExp(`(?:[.;?!,]\\s*(?:e |ai |depois )?|\\s+(?:e|ai|depois)\\s+)(?=${ORDER}\\s)|[?;]\\s+|\\.\\s+`, 'g'))) {
    out.push(line.slice(from, m.index + (m[0].startsWith('?') ? 1 : 0)));
    from = m.index + m[0].length;
  }
  out.push(line.slice(from));
  // Sem ordem nenhuma, a frase fica inteira, como foi dita.
  return out.some((x) => x.trim() && readAct(x, '2026-01-01')) ? out : [line];
}

const STOP = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'no', 'na', 'em', 'com', 'meu', 'minha', 'e', 'para', 'the', 'my']);
/** O que mais parece com o nome dito, do mais perto para o mais longe. */
export function findThings<T extends { title: string; date: DateKey | null }>(list: readonly T[], q: string, date: DateKey | null): T[] {
  const words = plain(q).split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
  if (!words.length) return [];
  const same = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, -1)) || b.startsWith(a.slice(0, -1))));
  return list
    .filter((x) => (!date || x.date === date) && words.every((w) => plain(x.title).split(/[^a-z0-9]+/).some((y) => same(w, y))))
    .sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'));
}
