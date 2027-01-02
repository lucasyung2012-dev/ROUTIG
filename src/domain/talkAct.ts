import { readArea, workSteps, type AreaSaid } from './areaTalk';
import { regularPast } from './pastVerbs';
import { addDays, parseDateKey, type DateKey } from './dates';
import { changeTalk, eachChange } from './changeTalk';
import { iconFor, plain, type RouteIcon } from './routeIcons';
import { parseQuick } from './quickParse';
import { parseLift, type GymExercise } from './gym';
import { saidDay } from './saidDay';
import { readFocusOrder, type FocusOrder } from './focusTalk';
import { readShift, type ShiftSaid } from './shiftTalk';
import { spokenHours } from './spoken';
import { dictate } from './dictate';
import { eachThing, saidActs } from './sayOrder';
import { tidyHeard } from './heard';

/* O "+" também obedece: mudar, apagar, anotar, perguntar, focar e criar hábito. O resto da frase segue o caminho de sempre. */

export type Act = { raw: string } & (
  /** `all`: tudo daquele dia. `kind`: foi dito "não vou mais"; sem nada marcado, só não conta. */
  | { type: 'remove'; q: string; date: DateKey | null; soft: boolean; all?: true; not?: true; key?: string }
  | { type: 'move'; /** No que se repete: daqui para a frente, e não só desta vez. */ always?: true; q: string; from: DateKey | null; date: DateKey | null; time: string | null; minutes: number | null; shift?: number; soft?: true; /** O que adicionar se nada parecido existir. */ alt?: string; /** Não disse manhã nem noite: vale o período de antes. */ half?: true; /** A hora de antes, se foi dita. */ was?: string }
  | { type: 'remind'; q: string; before: number }
  | { type: 'habit'; title: string; icon: RouteIcon; times: number | null; month?: number; weekdays: number[]; time: string | null }
  | { type: 'note'; title: string; text: string }
  | { type: 'phrase'; text: string }
  /** Séries feitas na academia. */
  | { type: 'lift'; list: GymExercise[]; date: DateKey }
  | { type: 'list'; title: string; items: string[]; date: DateKey | null }
  /** Matéria, música, treino, partida, livro, palavra ou rotina: vai para a área dela. */
  | { type: 'area'; area: AreaSaid }
  /** `minutes` nulo: a pessoa não disse quanto. `until`: "até 23h35", em minutos do dia. */
  | { type: 'focus'; minutes: number | null; until?: number; /** "Começou às 16h": o que já correu conta. */ since?: number; about: string; icon: RouteIcon }
  /** "Pausa o foco", "mais 20 minutos de foco". */
  | { type: 'timer'; order: FocusOrder }
  /** "Adia tudo em 50 minutos", "tô atrasado meia hora". */
  | ({ type: 'shift' } & ShiftSaid)
  | { type: 'day'; date: DateKey }
  | { type: 'when'; q: string; date?: DateKey }
  | { type: 'exam' }
  | { type: 'night' }
  | { type: 'screen'; from: DateKey }
  | { type: 'spent'; from: DateKey; to: DateKey; span: 'yesterday' | 'today' | 'week' | 'month'; q: string }
  | { type: 'did'; date: DateKey }
  | { type: 'next' }
  | { type: 'until'; q: string; date: DateKey | null }
  | { type: 'time'; q: string; sleep: boolean; from: DateKey }
  | { type: 'chapters'; q: string }
  | { type: 'say'; text: string }
  | { type: 'hello' }
  | { type: 'go'; to: string; name: string }
  | { type: 'rename'; q: string; title: string }
  | { type: 'dunno' }
  | { type: 'idea' }
  | { type: 'not'; title: string }
);

const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
const tidy = (s: string) => s.replace(/^[\s:,.-]+|[\s:,.;!?-]+$/g, '').trim();

const REMOVE = /^(?:(?:pode|por favor|quero|preciso) )*(apag(?:ar?|ue)|desmar(?:car?|que)|cancel(?:ar?|e)|exclu(?:ir?|a)|delet(?:ar?|e)|tir(?:a|e)|remov(?:er?|a)|delete|cancel|remove) (?:[oa]s? |the |my |meu |minha )?/;
const MOVE = /^(?:(?:pode|por favor|quero|preciso) )*(?:mud(?:ar?|e)|pass(?:ar?|e)|adi(?:ar?|e)|remar(?:car?|que)|tro(?:car?|que)|mov(?:er?|a)|antecip(?:ar?|e)|adiant(?:ar?|e)|jog(?:ar?|ue)|empurr(?:ar?|e)|atras(?:ar?|e)|transf(?:erir|ere|ira)|move|reschedule) (?:[oa]s? |the |my |meu |minha )?(.+?) (?:para|pra|pro|to) (.+)$/;
const FIX = /^(?:(?:pode|por favor|quero|preciso) )*(arrum(?:ar?|e)|ajust(?:ar?|e)|alter(?:ar?|e)|corrig(?:ir?|e)|corrija|coloc(?:ar?|que)|bot(?:ar?|e)|deix(?:ar?|e)|por|poe) (?:[oa]s? |meu |minha )?(.+?) (?:para|pra|pro) (.+)$/;
const KIND = /^(?:objetivo|compromisso|tarefa|evento|h[áa]bito|parada) (?:d[aeo]s? )?/i;
const FREQ = '(?:tod[oa]s? (?:os )?dias?|diariamente|every day|(?:por|ao|a) dia|\\d (?:x|vezes|dias) (?:por|na) semana|tod[oa]s? )';
/** Coisas pequenas de todo dia: são hábito, não tarefa. */
const SMALL = new RegExp(`^(?:quero |vou |preciso )?(?:beber|tomar) .*\\b(?:agua|vitamina|remedio)\\b.*${FREQ}|^(?:quero |vou |preciso )?(?:arrumar a cama|meditar|alongar|escovar os dentes|passar fio dental|dormir cedo|drink water|meditate|make my bed)\\b.*${FREQ}`);
const PAST = { test: (w: string): boolean => /^(?:fui|fiz|sai|tive|roi)$/.test(w) || regularPast(w) };
const INF = /^(?:ler|ir|ver|[a-z]+(?:ar|er|ir))\b/;

const items = (s: string) => s.split(/\s*,\s*(?:e\s+)?|\s+e\s+/).map(tidy).filter(Boolean);

/** Coisas de comprar ditas sem vírgula: "shampoo e pasta de dente", "arroz feijão e ovo". */
const TAIL = /^(?:higienic[oa]|integral|desnatado|ralado|moid[ao]|doce|salgad[ao]|frances|fresc[ao]|congelad[ao]|gelad[ao]|branc[ao]|pret[ao]|vermelh[ao]|verde|azul|light|zero|eletric[ao]|escolar)s?$/;
function goods(s: string): string[] {
  if (s.includes(',')) return items(s);
  return s.split(/\s+e\s+/).flatMap((part) => {
    const out: string[] = [];
    let glue = false;
    for (const w of part.trim().split(/\s+/)) {
      const p = flat(w);
      const link = /^(?:de|do|da|dos|das|com|sem|em|para|pra|o|a|os|as|meu|minha)$/.test(p);
      if (out.length && (glue || link || TAIL.test(p))) out.push(`${out.pop()} ${w}`);
      else out.push(w);
      glue = link || /^(?:\d+|um|uma|dois|duas|tres|meia|kg|quilos?|litros?|pacotes?|caixas?|latas?)$/.test(p);
    }
    return out;
  }).map(tidy).filter(Boolean);
}

const PAGES: Array<[RegExp, string]> = [
  [/^(?:caderno|diario|notebook)/, '/journal'],
  [/^(?:calendario|agenda|calendar)/, '/calendar'],
  [/^(?:parque|park)/, '/my-park'],
  [/^(?:gastos|financas|dinheiro|finance)/, '/finance'],
  [/^(?:objetivos?|metas?|goals?)/, '/goals'],
  [/^(?:habitos?|habits?)/, '/habits'],
  [/^(?:tarefas?|tasks?|listas?)/, '/tasks'],
  [/^(?:notas?|notes?)$/, '/notes'],
  [/^(?:foco|focus)/, '/focus'],
  [/^(?:notas? da escola|boletim|escola|academy|provas?|estudos)/, '/academy'],
  [/^(?:biblioteca|livros?|library)/, '/library'],
  [/^(?:configuracoes|ajustes|settings)/, '/settings'],
];
const formatNumber = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
/** Contas simples: "quanto é 12 vezes 8", "15% de 80", "90 dividido por 4". */
function calc(p: string, show: (n: number) => string): string | null {
  const e = p.replace(/^(?:quanto (?:e|da|fica)|calcula|how much is|what is|what's)\s+/, '').replace(/[=?]+$/, '').trim();
  const num = (x: string) => Number(x.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  const pct = /^(\d+(?:[.,]\d+)?) ?(?:%|por cento) (?:de|of) (\d+(?:[.,]\d+)*)$/.exec(e);
  if (pct) return show((num(pct[1]!) * num(pct[2]!)) / 100);
  const m = /^(\d+(?:[.,]\d+)*)((?: ?(?:\+|-|\*|x|\/|mais|menos|vezes|dividido por|plus|minus|times) ?\d+(?:[.,]\d+)*)+)$/.exec(e);
  if (!m || /^\d{1,2}\/\d{1,2}$/.test(e)) return null;
  const terms = [num(m[1]!)];
  for (const [, op, n] of m[2]!.matchAll(/ ?(\+|-|\*|x|\/|mais|menos|vezes|dividido por|plus|minus|times) ?(\d+(?:[.,]\d+)*)/g)) {
    const v = num(n!);
    if (/^(?:\*|x|vezes|times)$/.test(op!)) terms.push(terms.pop()! * v);
    else if (/^(?:\/|div)/.test(op!)) terms.push(terms.pop()! / v);
    else terms.push(/^(?:-|menos|minus)$/.test(op!) ? -v : v);
  }
  const r = terms.reduce((a, b) => a + b, 0);
  return Number.isFinite(r) ? show(r) : null;
}

/** "Foco, violão 1 h e 30": o tempo pode vir antes ou depois, e o resto é o assunto. */
function focusSaid(said: string): { minutes: number | null; about: string } {
  const p = flat(said);
  const n = (x: string | undefined) => (!x ? 0 : ((({ um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, meia: 30, quinze: 15, trinta: 30 }) as Record<string, number>)[x] ?? Number(x)));
  const long =
    /(?:\b(?:de|por|durante) )?\b(\d{1,2}|uma?|duas|dois|tres|quatro) ?(?:h(?:oras?)?)(?![a-z])(?:(?: e | )?(\d{1,2}|meia|quinze|trinta)(?: ?min(?:utos?)?)?(?![a-z\d]))?/.exec(p) ??
    /(?:\b(?:de|por|durante) )?\b(\d{1,2})h(\d{2})(?!\d)/.exec(p);
  const half = long ? null : /(?:\b(?:de|por|durante) )?\bmeia hora\b/.exec(p);
  const min = long || half ? null : (/(?:\b(?:de|por|durante) )?\b(\d{1,3}) ?min(?:utos?|utes)?\b/.exec(p) ?? /(?:\b(?:de|por) )?\b(5|\d0|\d5|1[0-2]0)$/.exec(p));
  const hit = long ?? half ?? min;
  const total = long ? n(long[1]) * 60 + n(long[2]) : half ? 30 : min ? Number(min[1]) : null;
  const rest = hit ? `${said.slice(0, hit.index)} ${said.slice(hit.index + hit[0].length)}` : said;
  const at = /\b(?:foco|focar|timer|pomodoro|cronometro|focus)\b[\s,.:]*/.exec(flat(rest));
  if (/\bsem (?:tempo|limite|hora)\b/.test(flat(rest))) return { minutes: total, about: '' };
  const name = (at ? rest.slice(at.index + at[0].length) : '').replace(/^(?:(?:n[oa]s?|em|de|d[oa]|para|pra|on|livre|agora|por|e)(?=\s|$)[\s,]*)+/i, '').replace(/[\s,]+(?:agora|de|por|em|n[oa])$/i, '').replace(KIND, '');
  return { minutes: total ? Math.min(240, Math.max(1, total)) : null, about: /^\d|^$/.test(name.trim()) ? '' : cap(tidy(name)) };
}

/** "Muda o Kumon de toda quarta pra 5", "…pra 5 sempre". */
const EVER = /,? (?:para |pra )?sempre\b|,? (?:daqui|de agora) (?:pra|para a|em) (?:frente|diante)|,? a partir de agora|,? em tod[oa]s(?: (?:os|as) (?:dias|semanas))?$|,? de tod[oa]s? (?:[oa]s? )?(?:dias?|semanas?|segundas?|tercas?|quartas?|quintas?|sextas?|sabados?|domingos?)(?:-feiras?)?\b/;
function readAct(input: string, today: DateKey): Act | null {
  const ever = EVER.exec(flat(input));
  if (ever) {
    const a = readAct(`${input.slice(0, ever.index)}${input.slice(ever.index + ever[0].length)}`, today);
    if (a?.type === 'move' && (a.time || a.shift)) return { ...a, raw: input.trim(), always: true };
  }
  // "…pra 5 só hoje", "só dessa vez".
  const just = /,? (?:so|apenas) (?:(?:por |d?)?ess[ae] (?:vez|semana)|(?=hoje\b|amanha\b))/.exec(flat(input));
  if (just) {
    const a = readAct(`${input.slice(0, just.index)} ${input.slice(just.index + just[0].length)}`.trim(), today);
    if (a?.type === 'move') return { ...a, raw: input.trim() };
  }
  const raw = input.trim();
  const c = changeTalk(raw);
  const a = readOrder(c.text, today);
  if (a?.type !== 'move') return c.text === raw ? a : readOrder(raw, today);
  return { ...a, raw, ...(c.was ? { was: c.was } : {}), ...(c.alt ? { alt: c.alt, soft: true as const } : {}) };
}

/** "Arrumar a mochila pra amanhã", "passar o uniforme pra segunda": se não há nada parecido marcado, é a tarefa desse dia. "Arruma" e "passa" são pedidos. */
const chore = (p: string, when: { time: string | null }) => !when.time && /^(?:(?:eu )?(?:preciso|vou|quero) )?(?:arrumar|passar|trocar|corrigir|ajustar) /.test(p) && !/\b(?:aula|treino|dentista|medic[oa]|consulta|reuniao|prova|jogo|ensaio|compromisso|evento|kumon|academia|jantar|almoco|horario)\b/.test(p);
function readOrder(input: string, today: DateKey): Act | null {
  const raw = input.trim();
  const s = spokenHours(raw).replace(/\s+/g, ' ').trim();
  const p = flat(s);
  let m: RegExpExecArray | null;
  if (!/\b(?:amanha|tomorrow)\b/.test(p)) {
    const day = saidDay(s, today);
    const list = parseLift(day.text);
    if (list) return { raw, type: 'lift', list, date: day.date };
  }

  /* ---------- Perguntas ---------- */
  if (/^(?:o )?que (?:eu )?(?:preciso|tenho que|tenho pra|falta)(?= .*\b(?:semana|mes|entregar)\b)/.test(p)) return { raw, type: 'go', to: '/tasks', name: 'Tarefas' };
  if (/^(?:o )?que (?:eu )?(?:tenho|vou fazer|falta|tem)(?! que\b)\b(?!.*\bcomprar\b)|^(?:como (?:ta|esta|e) )(?:o )?meu dia|^what do i have|^whats? (?:on|next)/.test(p)) return { raw, type: 'day', date: parseQuick(`x ${s.replace(/[?]/g, '')}`, today)?.date ?? today };
  if (/^(?:quais|que) tarefas\b/.test(p)) return { raw, type: 'go', to: '/tasks', name: 'Tarefas' };
  if (/^o que (?:eu )?(?:ja )?(?:fiz|foi que eu fiz)|^what did i do/.test(p)) return { raw, type: 'did', date: /\banteontem\b/.test(p) ? addDays(today, -2) : /\bontem\b|yesterday/.test(p) ? addDays(today, -1) : today };
  if (/^(?:qual (?:e |que e )?)?(?:o |a )?(?:meu |minha )?(?:proxim[oa]) (?:compromisso|coisa|evento|parada|tarefa|aula)\b|^o que (?:vem|tem) (?:agora|depois|a seguir)|^o que (?:eu )?faco agora/.test(p)) return { raw, type: 'next' };
  if ((m = /^(?:quantos dias|quanto(?: tempo)?|how many days|how long) (?:ainda )?(?:falta[mn]?|until|to|till)\s?(?:para|pras?|pros?)? ?(?:acabar(?:em)? |chegar |comecar(?:em)? |o fim d[aeo]s? )?(?:[oa]s? |my |the )?(.+)$/.exec(p))) {
    const name = tidy(s.slice(s.length - m[1]!.length));
    const q = /^(?:natal|christmas)/.test(m[1]!) ? parseQuick('dia 25/12 x', today) : /^(?:ano[- ]novo|reveillon|new year)/.test(m[1]!) ? parseQuick('dia 1/1 x', today) : parseQuick(`x ${name}`, today);
    return { raw, type: 'until', q: cap(name), date: q?.hasDate ? q.date : null };
  }
  if (/^(?:qual (?:e |que e |vai ser )?|quando (?:e |vai ser )?|que dia (?:e |vai ser )?)?(?:a |minha )*(?:proxima )(?:prova|avaliacao)\b|^(?:quais|que) provas\b/.test(p)) return { raw, type: 'exam' };
  if (/^quanto (?:dinheiro )?(?:eu )?(?:ja )?(?:recebi|ganhei)\b/.test(p)) return { raw, type: 'go', to: '/finance', name: 'Finanças' };
  if ((m = /^(?:quanto|quantos capitulos) (?:eu )?(?:ja )?li (?:d[eo] )?(?:livro )?(.+?)\??$/.exec(p)) && !/\b(?:hoje|semana|mes)\b/.test(p)) return { raw, type: 'chapters', q: tidy(m[1]!) };
  if (/^(?:quantas horas|quanto(?: tempo)?|qual (?:foi )?(?:o )?(?:meu )?tempo) .*\b(?:celular|tela|telefone)\b/.test(p)) return { raw, type: 'screen', from: /\bhoje\b/.test(p) ? today : /\bmes\b/.test(p) ? `${today.slice(0, 7)}-01` : addDays(today, -6) };
  if (/^quando (?:acab|termin|v[ao]o? acabar)\w* (?:as |minhas )*ferias\b/.test(p)) return { raw, type: 'until', q: 'Férias', date: null };
  if (/^(?:quantas horas|quanto(?: tempo)?|como) (?:eu )?(?:tenho |estou |to )?(?:dormi|dormindo|dormido)\b/.test(p)) return { raw, type: 'time', q: '', sleep: true, from: addDays(today, -6) };
  if ((m = /^(?:quanto tempo|quantas horas|quantas vezes|how long|how many times) (?:eu |did i |have i )?(?:ja )?(.+?)(?: (?:hoje|essa semana|esta semana|na semana|esse mes|este mes|no mes|this week|this month|today))?\??$/.exec(p)) && !/\b(?:falta|leva|demora)/.test(p))
    return { raw, type: 'time', q: m[1]!, sleep: false, from: /\bhoje\b|today/.test(p) ? today : /\bmes\b|month/.test(p) ? `${today.slice(0, 7)}-01` : addDays(today, -6) };
  if ((m = /^quantos capitulos (?:ainda )?(?:falta[m]?|tem)(?: (?:d[eo]|para|pra|no|em)(?: (?:eu )?(?:terminar|acabar))?)? ?(?:o )?(.*)$/.exec(p))) return { raw, type: 'chapters', q: tidy(m[1]!) };
  const sum = calc(p, (d) => cap(formatNumber(d)));
  if (sum) return { raw, type: 'say', text: sum };
  if (/^que dia (?:e|é) hoje/.test(p)) return { raw, type: 'say', text: cap(new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDateKey(today))) };
  if (/^(?:a )?que horas (?:eu )?(?:dormi|acordei|fui dormir)\b/.test(p)) return { raw, type: 'night' };
  if (/^(?:que horas|quando) (?:e|vai ser|tem) (?:[oa] )?(?:meu |minha )?proxim[oa] (?:compromisso|coisa|evento|parada|tarefa|aula)\b/.test(p)) return { raw, type: 'next' };
  if (/^(?:eu )?(?:tenho|tem|vou ter) (?:alguma coisa|algo|algum compromisso|compromisso)\b|^(?:eu )?(?:to|tou|estou|vou estar|fico) (?:livre|ocupad[oa])\b/.test(p)) return { raw, type: 'day', date: parseQuick(`x ${s.replace(/[?]/g, '')}`, today)?.date ?? today };
  if (/^quanto (?:dinheiro )?(?:eu )?(?:tenho|sobrou)(?: de dinheiro| guardado)?\??$|^quanto dinheiro\b/.test(p)) return { raw, type: 'go', to: '/finance', name: 'Finanças' };
  if (/^qual (?:e |que e |foi )?(?:a )?(?:minha )?(?:nota|media)\b/.test(p)) return { raw, type: 'go', to: '/academy', name: 'Academy' };
  if (/^(?:hoje )?(?:choveu|nevou|fez (?:muito )?(?:sol|frio|calor))\b|^(?:hoje )?(?:eu )?(?:acordei (?:muito |bem )?(?:cedo|tarde))(?: hoje)?$/.test(p)) return { raw, type: 'phrase', text: cap(tidy(s)) };
  if (/^(?:me )?(?:avis|lembr|cham)\w*(?: me)? (?:se|quando|caso|antes de) (?:for |vai |comecar a )?(?:chover|chovesse|chuva|fizer (?:sol|frio|calor)|esfriar|esquentar)\b/.test(p)) return { raw, type: 'say', text: 'Ainda não sei ver a previsão do tempo. Não guardei nada.' };
  if (/^(?:eu )?(?:(?:to|tou|estou) (?:so )?(?:esperando|contando os dias (?:para|pra)|na espera d[aeo]s?)|nao vejo a hora d[aeo]s?) (?:[oa]s? |chegar (?:[oa]s? )?)?(?:minhas |meu |minha )?(?:ferias|natal|ano novo|aniversario|viagem|fim de semana|fim do ano|feriado|sexta|sabado|domingo)\b/.test(p)) return { raw, type: 'phrase', text: cap(tidy(s)) };
  if (/^que horas (?:sao|e agora)\b/.test(p)) return { raw, type: 'say', text: new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date()) };
  if ((m = /^(?:quero )?(?:me )?(?:abr(?:ir?|e|a)|mostr(?:ar?|e)|ver|vai (?:para|pra|no|na)|(?:quero )?ir (?:para|pra) (?=[oa] (?:parque$|caderno|calendario))|open|show|go to) (?:me )?(?:[oa]s? |meus? |minhas? |the |my )?([a-z ]+)$/.exec(p))) {
    const to = PAGES.find(([re]) => re.test(m![1]!));
    if (to) return { raw, type: 'go', to: to[1], name: cap(tidy(s.slice(s.length - m[1]!.length))) };
  }
  // O que já foi feito se desmarca no caderno, onde dá para ver tudo.
  if (/^(?:apag\w+|desmar\w+|tir[ae]r?) (?:o )?que (?:eu )?(?:fiz|fui|li|toquei|estudei|joguei|treinei)\b/.test(p)) return { raw, type: 'go', to: '/journal', name: 'Caderno' };
  if ((m = /^(?:mud|troc|alter)(?:ar?|e|a|ue) o nome d[aeo]s? (.+?) (?:para|pra|por) (.+)$/.exec(p))) return { raw, type: 'rename', q: cap(tidy(s.slice(p.indexOf(m[1]!), p.indexOf(m[1]!) + m[1]!.length))), title: cap(tidy(s.slice(s.length - m[2]!.length))) };
  if ((m = /^renome(?:ar|ia|ie) (?:[oa] )?(.+?) (?:para|pra|por|como) (.+)$/.exec(p))) return { raw, type: 'rename', q: cap(tidy(s.slice(p.indexOf(m[1]!), p.indexOf(m[1]!) + m[1]!.length))), title: cap(tidy(s.slice(s.length - m[2]!.length))) };
  if (/^(?:vai|sera que vai|tem previsao)\b.*\b(?:chover|chuva|sol|frio|calor)\b|^(?:como (?:ta|esta|vai estar) o tempo|previsao do tempo)|^(?:mud|troc)\w+ a cor\b|^(?:toca|poe|coloca|bota) (?:uma |a )?musica\b/.test(p)) return { raw, type: 'dunno' };
  if ((m = /^(.{3,40}?) (?:hoje )?nao(?: hoje)?$/.exec(p)) && /hoje/.test(p) && !PAST.test(m[1]!.split(' ')[0]!)) return { raw, type: 'remove', q: cap(tidy(s.slice(0, m[1]!.length))), date: today, soft: false, not: true };
  if (/^(?:esquece|deixa (?:pra la|quieto)|nada nao|deixa)[\s!.]*$/.test(p)) return { raw, type: 'say', text: 'Tudo bem. Não guardei nada.' };
  if (/^(?:cara ou coroa|joga uma moeda|flip a coin)/.test(p)) return { raw, type: 'say', text: Math.random() < 0.5 ? 'Cara' : 'Coroa' };
  if (/^(?:oi+|ola|e ai|eai|bom dia|boa (?:tarde|noite)|obrigad[oa]|valeu|vlw|brigad[oa]|k{3,}|(?:ha|rs){2,}|hi|hello|thanks|thank you|quem e voce|o que voce (?:faz|sabe fazer)|ajuda|help|what can you do|ok|okay|okey|blz|beleza|ta(?: bom| certo)?|certo|sim|legal|pronto|perfeito|entendi|tchau|falou|ate (?:mais|logo|amanha)|muito obrigad[oa]|(?:oi|ola),? (?:bom dia|boa (?:tarde|noite)|tudo bem))[\s!?.]*$/.test(p)) return { raw, type: 'hello' };
  if (!/[a-z0-9]/.test(p)) return { raw, type: 'dunno' };
  if ((m = /^(?:quando|que (?:dia|horas?)|when)(?: (?:e|vai ser|sera|(?:eu )?tenho|vai ter|comecam?|comeca|terminam?|acabam?|vai comecar|is))? (?:[oa]s? |meu |minha |my |the )?(.+?)\??$/.exec(p)) && !/\b(?:vou|irei|quero)\b|,/.test(p) && /\?$|^(?:quando|que (?:dia|horas?)) (?:e|vai ser|sera|(?:eu )?tenho|vai ter|comeca|termina|acaba|vai comecar)\b|^when/.test(p)) {
    const q = tidy(s.slice(m.index + m[0].length - m[1]!.length - (p.endsWith('?') ? 1 : 0)));
    // "Que horas é a academia sexta": o dia não faz parte do nome.
    const on = parseQuick(q, today);
    return on?.hasDate && (!on.time || on.guess) ? { raw, type: 'when', q: on.title, date: on.date } : { raw, type: 'when', q };
  }
  if (/^quanto (?:eu )?(?:ja )?gastei|^how much (?:did|have) i spen/.test(p)) {
    const eve = /\bontem\b|yesterday/.test(p);
    const span = eve ? 'yesterday' : /\bhoje\b|today/.test(p) ? 'today' : /\bsemana\b|week/.test(p) ? 'week' : 'month';
    const of = /\b(?:com|no|na|em|de|on) (?:[oa]s? )?(?!(?:semana|mes|hoje|ontem|dezembro)\b)([a-z]+(?: [a-z]+)?)/.exec(p.replace(/ (?:hoje|ontem|(?:n?ess[ae]|n?est[ae]|na|no) (?:semana|mes)).*$/, ''));
    return { raw, type: 'spent', q: of ? of[1]! : '', span, to: eve ? addDays(today, -1) : today, from: eve ? addDays(today, -1) : span === 'today' ? today : span === 'week' ? addDays(today, -6) : `${today.slice(0, 7)}-01` };
  }
  if (/\b(?:nada|sem nada) (?:para|pra) fazer\b|^o que (?:eu )?(?:posso|devo) fazer|^(?:me )?(?:(?:da|de) (?:uma |alguma |outra )?(?:ideias?|dicas?|sugest\w+|opc\w+)|(?:sugere|sugira|sorteia) (?:uma |alguma |para mim|pra mim))|\bnothing to do\b|^(?:to|estou|tava) (?:entediad[oa]|no tedio)/.test(p)) return { raw, type: 'idea' };

  /* ---------- Não fiz ---------- */
  if ((m = /^(?:(?:eu|hoje|ainda|ontem) )*nao (?:(?:me|te) )?([a-z]+)/.exec(p)) && PAST.test(m[1]!) && !/,|\bmas\b/.test(p) && !/\bdormi\b/.test(p)) return { raw, type: 'not', title: cap(tidy(s)) };

  /* ---------- Anotar ---------- */
  if ((m = /^frase (?:do dia|de hoje):?\s+/.exec(p))) return { raw, type: 'phrase', text: cap(tidy(s.slice(m[0].length)) || s) };
  if ((m = /^(?:anot(?:ar?|e)(?: ai)?(?: que)?|(?:nova )?nota|take a note|note)\s*:?\s+/.exec(p)) && !/^nota \d/.test(p)) {
    const text = cap(tidy(s.slice(m[0].length)));
    if (text) return { raw, type: 'note', title: text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text, text };
  }
  if ((m = /^(?:(?:tive )?uma )?(?:ideia|idea)(?: (?:para|pra|pro|de|do|da|for) ([^:]+?))?\s*:\s*/.exec(p) ?? /^(?:tive (?:uma )?)?ideia (?:(?:para|pra|pro|de|do|da) (?:[oa] |meu |minha )?[a-z]+ (?:de )?)?(?=[a-z]+(?:ar|er|ir) )/.exec(p))) {
    const text = cap(tidy(s.slice(m[0].length)));
    if (text) return { raw, type: 'note', title: cap(tidy(s.slice(0, m[0].length))), text };
  }

  /* ---------- Listas ---------- */
  if ((m = /^(?:lista (?:de |para |pra )?([^:]+)|(?:shopping )?list)\s*:\s*/.exec(p))) {
    const l = items(s.slice(m[0].length));
    if (l.length) return { raw, type: 'list', title: cap(tidy(s.slice(0, m[0].length))), items: l.map(cap), date: null };
  }
  if ((m = /^lista (?:de|do|da) (?!compras|mercado|supermercado|feira)([a-z]+(?: escolar| de casa)?) (?!(?:de|do|da|para|pra|com) )([^:]+ e [^:]+)$/.exec(p)) && !/\b(?:amanha|hoje|as \d)\b/.test(p))
    return { raw, type: 'list', title: cap(tidy(s.slice(0, s.length - m[2]!.length))), items: goods(s.slice(s.length - m[2]!.length)).map(cap), date: null };
  if ((m = /^(?:lista (?:de compras|(?:d[eoa]|pr[oa]|para o) (?:mercado|supermercado|feira))|comprar na feira) ([^:]+)$/.exec(p)) && !/\b(?:amanha|hoje|as \d)\b/.test(p)) {
    const said = s.slice(s.length - m[1]!.length);
    const l = goods(said);
    if (l.length) return { raw, type: 'list', title: 'Lista de compras', items: l.map(cap), date: null };
  }
  // "Põe na lista de compras shampoo e pasta de dente".
  if ((m = /^(?:adicion(?:ar?|e)|coloc(?:ar?|a|que)|bot(?:ar?|a)|poe|inclu(?:ir?|i)|anot(?:ar?|a|e)) na (?:minha )?(lista(?: d[eao] (?:compras|mercado|feira|supermercado))?):? (.+)$/.exec(p))) {
    const l = goods(s.slice(s.length - m[2]!.length));
    if (l.length) return { raw, type: 'list', title: m[1] === 'lista' ? 'Lista de compras' : cap(m[1]!), items: l.map(cap), date: null };
  }
  if ((m = /^(?:adicion(?:ar?|e)|coloc(?:ar?|a|que)|bot(?:ar?|a)|poe|inclu(?:ir?|i)|add) (.+) (?:na|a|to the|to my) (lista(?: de [a-z]+)?|(?:shopping )?list)$/.exec(p))) {
    const at = p.indexOf(m[1]!);
    const name = m[2] === 'lista' ? 'Lista de compras' : m[2]!;
    return { raw, type: 'list', title: cap(name), items: goods(s.slice(at, at + m[1]!.length)).map(cap), date: null };
  }
  if (/^(?:(?:preciso|tenho que|vou) )?(?:comprar|buy) /.test(p) && /,/.test(p)) {
    const q = parseQuick(s, today);
    const l = q && !q.time ? items(q.title.replace(/^(?:tenho que |preciso )?(?:comprar|buy)\s+/i, '')) : [];
    // "Comprar pão, estudar e correr" são coisas diferentes.
    if (l.length > 2 && !l.some((x) => INF.test(flat(x)))) return { raw, type: 'list', title: /buy/.test(p) ? 'Shopping' : 'Compras', items: l.map(cap), date: q!.hasDate ? q!.date : null };
  }

  // "Arrumar o quarto: dobrar roupa, limpar mesa e varrer": a tarefa e os passos dela.
  if ((m = new RegExp(`^((?:(?:eu )?(?:preciso|vou|tenho que) )?(?:${INF.source.slice(1)}[^:,]*|(?:redacao|trabalho|projeto|licao|festa|viagem|mala|mochila)[^:,]*?))(?:\\s*:| com os passos:?) (.+)$`).exec(p)) && /,/.test(m[2]!) && !REMOVE.test(p) && !/^(?:se|que) /.test(m[2]!)) {
    const l = items(s.slice(s.length - m[2]!.length));
    const q = parseQuick(s.slice(0, m[1]!.length), today);
    if (q && !q.time && l.length > 2 && l.every((x) => x.length < 60)) return { raw, type: 'list', title: q.title, items: l.map(cap), date: q.hasDate ? q.date : null };
  }

  /* ---------- Foco agora ---------- */
  const order = readFocusOrder(s);
  if (order) return { raw, type: 'timer', order };
  // "Foco tocar violão, começou 16:00 e vai acabar 17:30": as horas saem antes, e o resto é um foco comum.
  if (/^(?:[a-z]+ ){0,3}(?:foco|focar|focus)\b/.test(p)) {
    const H = '(?:as |a |desde as |la pelas |umas )?(\\d{1,2})(?::(\\d{2})|h(\\d{2})?(?![a-z])| ?h e (\\d{2})| horas?(?: e (\\d{2}))?)?( e meia)?(?![\\d:])';
    const S = new RegExp(`[\\s,.]*\\b(?:que |ja |e |eu )*(?:comecou|comecei|comecando|iniciei|iniciou) ${H}`);
    const E = new RegExp(`[\\s,.]*\\b(?:que |e |vai |vou |eu |deve |para |pra )*(?:(?:acaba|termina)(?:r|ndo)?|acabo|termino|parar) ${H}`);
    const at = (x: RegExpExecArray) => (Number(x[1]) % 24) * 60 + (x[6] ? 30 : Number(x[2] ?? x[3] ?? x[4] ?? x[5] ?? 0));
    let left = s;
    const take = (re: RegExp) => {
      const x = re.exec(flat(left));
      if (!x) return undefined;
      left = `${left.slice(0, x.index)}${left.slice(x.index + x[0].length)}`;
      return at(x);
    };
    const since = take(S);
    const until = take(E);
    if (since !== undefined || until !== undefined) {
      const inner = readAct(left.trim(), today);
      if (inner?.type === 'focus') return { ...inner, raw, ...(until === undefined ? {} : { until }), ...(since === undefined ? {} : { since }) };
    }
  }
  if (/^(?:(?:quero|vou|pode|bora|vamos) )?(?:(?:comecar?|inici(?:ar?|e)|lig(?:ar?|ue)|coloc(?:ar?|a)|botar?|start) )?(?:um |uma |o |a )?(?:\d{1,3} ?(?:min(?:utos?)?|minutes|h(?:oras?)?) (?:de |of )?)?(?:foco|focar|timer|pomodoro|cronometro|focus)\b/.test(p) && !/\b(?:amanha|(?<!ate )as \d|segunda|terca|quarta|quinta|sexta|sabado|domingo|todo)\b/.test(p)) {
    // "Foco até 23h35 no objetivo de ler Hunger Games": a hora de acabar sai antes, para não virar duração.
    const end = /\s(?:ate|until) (?:as |a )?(\d{1,2})(?:(?:h|:| horas?(?: e)? ?)(\d{2})?)?(?: e (meia))?(?![\d])/.exec(p);
    if (end && Number(end[1]) < 25) {
      const cut = (x: string) => `${x.slice(0, end.index)}${x.slice(end.index + end[0].length)}`.trim();
      const bare = cut(s).replace(/\s+/g, ' ');
      const inner = readAct(bare, today);
      if (inner?.type === 'focus') return { ...inner, raw, until: (Number(end[1]) % 24) * 60 + (end[3] ? 30 : Number(end[2] ?? 0)) };
    }
    const f = focusSaid(s);
    return { raw, type: 'focus', minutes: f.minutes, about: f.about, icon: iconFor(f.about, 'star') };
  }

  // "Bora estudar alemão 30 minutos", "começar o violão agora".
  if (!/^vamos (?:dormir|ver|falar|esperar|manter|comer|beber|embora|sair|ficar|deitar|voltar|dar|fazer isso|nos |ajuda-)/.test(p) && (m = /^(?:(?:bora|vamos|partiu) |(?=(?:quero )?(?:comecar?|inici(?:ar?|e)) .*\bagora$))(?:quero )?(?:(?:comecar?|inici(?:ar?|e)) )?(?:a )?(?:[oa] )?(.+)$/.exec(p)) && !/\b(?:amanha|as \d|dia \d|\d{1,2}\/\d{1,2}|sabado|domingo|segunda|terca|quarta|quinta|sexta)\b/.test(p)) {
    const q = parseQuick(s.slice(s.length - m[1]!.length).replace(/\s+agora\b/i, ''), today);
    if (q && !q.time) return { raw, type: 'focus', minutes: q.ends ? Math.min(240, q.durationMin) : null, about: q.title, icon: q.icon };
  }
  // "Me avisa 1 hora antes do dentista".
  if ((m = /^(?:me )?(?:avis(?:ar?|e)|lembr(?:ar?|e)|remind me)(?: me)? (?:(\d{1,3}|uma?|meia|duas|dois) ?(min(?:utos?)?|h(?:oras?)?|dias?) )?antes d[aeo]s? (?:minha |meu )?(.+)$/.exec(p))) {
    const n = m[1] ? (({ um: 1, uma: 1, meia: 0.5, duas: 2, dois: 2 }) as Record<string, number>)[m[1]] ?? Number(m[1]) : 1;
    return { raw, type: 'remind', q: tidy(s.slice(s.length - m[3]!.length)), before: Math.round(n * (!m[2] || m[2][0] === 'h' ? 60 : m[2][0] === 'd' ? 1440 : 1)) };
  }

  /* ---------- Hábito ---------- */
  const named = /^(?:(?:quero |vou )?(?:cri(?:ar?|e)|adicion(?:ar?|e)|coloc(?:ar?|a)|bot(?:ar?|a)|add|create) )?(?:um |o |a )?(?:novo |new )?(?:habito|habit)(?: de| of)?\s*:?\s+/.exec(p);
  if (named || SMALL.test(p)) {
    const body = named ? s.slice(named[0].length) : s;
    // "Dormir 8 horas" é quanto, e não a que horas.
    if (/^dormir (?:pelo menos |no minimo |umas )?(?:\d{1,2}|seis|sete|oito|nove|dez) ?h(?:oras?)?$/.test(plain(body.trim()))) return { raw, type: 'habit', title: cap(tidy(body)), icon: iconFor(body), times: null, weekdays: [], time: null };
    // "Ficar no máximo 2 horas no celular", "jogar só 1 hora": quanto tempo fica no nome.
    const long = named ? /(?<=\b(?:so|maximo|pelo menos|no minimo|ate|menos de|apenas) |\bficar )(?:por )?(?:\d{1,3}|uma|duas|tres|quatro) (?:horas?|minutos?|min)\b/.exec(flat(body)) : null;
    const said = long ? `${body.slice(0, long.index)}qqlong${body.slice(long.index + long[0].length)}` : body;
    const q = parseQuick(said.replace(/\s+(?:por|ao) dia\b/i, ' todo dia'), today);
    // "No máximo 1 hora de celular por dia" chega como "no máximo celular por 60 minutos": o nome volta ao que foi dito.
    const most = named ? /^((?:no )?maximo|(?:no )?minimo|pelo menos|so) ([a-z ]+) por (\d+) minutos$/.exec(flat(body).trim()) : null;
    if (q && most) {
      const n = Number(most[3]);
      const head = /max/.test(most[1]!) ? 'No máximo' : /min/.test(most[1]!) ? 'No mínimo' : most[1] === 'so' ? 'Só' : 'Pelo menos';
      const thing = body.trim().slice(most[1]!.length + 1, most[1]!.length + 1 + most[2]!.length);
      return { raw, type: 'habit', title: `${head} ${n % 60 ? `${n} minutos` : `${n / 60} ${n === 60 ? 'hora' : 'horas'}`} de ${thing}`, icon: q.icon, times: null, weekdays: [], time: null };
    }
    if (q) return { raw, type: 'habit', title: (long ? q.title.replace(/qqlong/i, body.slice(long.index, long.index + long[0].length)) : q.title).replace(/(?<=no máximo |pelo menos |no mínimo |só )por (60|120|180) minutos$/i, (_a, n: string) => `${Number(n) / 60} ${n === '60' ? 'hora' : 'horas'}`), icon: q.icon, times: q.perWeek && q.perWeek < 7 ? q.perWeek : null, weekdays: q.repeat.length === 7 ? [] : q.repeat, time: q.time };
  }

  /* ---------- Mudar e apagar ---------- */
  if (/^(?:desfaz|desfazer|apaga|cancela|exclui|deleta|socorro|teste|sei la|nada)$|^apag\w* (?:ess[ea]|isso|o ultimo|a ultima|est[ea])\b/.test(p)) return { raw, type: 'dunno' };
  if (/^(?:hoje )?nao (?:quero|vou) fazer nada\b/.test(p)) return { raw, type: 'dunno' };
  if ((m = /^troc\w* (?:[oa] )?(.+?) por (?!(?:dia|semana|mes|ano)\b)([a-z].+)$/.exec(p))) {
    const what = parseQuick(s.slice(p.indexOf(m[1]!), p.indexOf(m[1]!) + m[1]!.length), today);
    // "Troca o Kumon por sexta": é o dia que muda, e não o nome.
    const day = parseQuick(`qq ${s.slice(s.length - m[2]!.length)}`, today);
    if (what && day && (day.hasDate || day.time) && !day.repeat.length && /^qq$/i.test(day.title)) return { raw, type: 'move', q: what.title, from: what.hasDate ? what.date : null, date: day.hasDate ? day.date : null, time: day.time, minutes: null };
    if (what) return { raw, type: 'rename', q: what.title, title: cap(tidy(s.slice(s.length - m[2]!.length))) };
  }
  // "De 8 em 8 horas", "a cada dois dias": acontece sempre, é hábito.
  if (/ de (\d{1,2}) em \1 horas$/.test(p)) return { raw, type: 'habit', title: cap(tidy(s)), icon: iconFor(s), times: null, weekdays: [], time: null };
  if ((m = /(?:^| )a cada (dois|2|tres|3|quatro|4|cinco|5|seis|6) dias(?: |$)/.exec(p))) return { raw, type: 'habit', title: cap(tidy(`${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\s+/g, ' '))), icon: iconFor(s), times: /dois|2/.test(m[1]!) ? 4 : /tres|3|quatro|4/.test(m[1]!) ? 2 : 1, weekdays: [], time: null };
  // "O jogo foi cancelado", "cancelaram o jogo".
  if ((m = /^(?:[oa]s? |meu |minha )(.+?) (?:foi |ta |esta )?(?:cancelad[oa]|desmarcad[oa])s?$/.exec(p) ?? /^(?:cancelaram|desmarcaram) (?:[oa]s? |meu |minha )?(.+)$/.exec(p))) {
    const what = parseQuick(s.slice(p.indexOf(m[1]!), p.indexOf(m[1]!) + m[1]!.length), today);
    if (what) return { raw, type: 'remove', q: what.title, date: what.hasDate ? what.date : null, soft: false };
  }
  if (/^(?:apag|exclu|delet|remov|tir)\w* (?:[oa]s? |meu |minha )?(?:gastos?|entradas?|compras?)\b/.test(p)) return { raw, type: 'go', to: '/finance', name: 'Finanças' };
  if (/^apag\w* tudo$/.test(p)) return { raw, type: 'remove', q: '', date: today, soft: false, all: true };
  const cut = (x: string) => x.replace(/\s+(?:porque|pq|que eu vou|ja que|because)\s.*$/i, '');
  const lasts = /^dura[cç][aã]o de (.+): (\d{1,3}) minutos$/i.exec(s);
  if (lasts) return { raw, type: 'move', q: cap(lasts[1]!), from: null, date: null, time: null, minutes: Math.min(600, Number(lasts[2])), soft: true, alt: `${cap(lasts[1]!)} por ${lasts[2]} minutos` };
  const moved = readShift(s);
  if (moved) {
    const day = moved.to ? parseQuick(`qq ${moved.to}`, today) : null;
    if (!moved.to || day?.hasDate) return { raw, type: 'shift', ...moved, ...(day ? { to: day.date } : {}) };
  }
  // "Adia o jantar em 1 hora", "atrasa a academia 30 minutos".
  if ((m = /^(?:(?:pode|quero|preciso) )*(adi(?:ar?|e)|atras(?:ar?|e)|empurr(?:ar?|e)|antecip(?:ar?|e)|adiant(?:ar?|e)) (?:[oa]s? |meu |minha )?(.+?) (?:em |por |mais )?(\d{1,3}|uma?|duas|dois|meia) ?(min(?:utos?)?|h(?:oras?)?|dias?)$/.exec(p))) {
    const n = (({ um: 1, uma: 1, duas: 2, dois: 2, meia: 0.5 }) as Record<string, number>)[m[3]!] ?? Number(m[3]);
    const at = p.indexOf(m[2]!, m[1]!.length);
    const what = parseQuick(s.slice(at, at + m[2]!.length), today);
    if (what) return { raw, type: 'move', q: what.title, from: what.hasDate ? what.date : null, date: null, time: null, minutes: null, shift: Math.round(n * (m[4]![0] === 'h' ? 60 : m[4]![0] === 'd' ? 1440 : 1)) * (/^a(?:nt|diant)/.test(m[1]!) ? -1 : 1) };
  }
  // "O dentista mudou para sexta às 14h", "na verdade o cinema é às 21h".
  if ((m = /^(?:(na verdade|alias|opa|errei),? )?(?:[oa]s? |meu |minha )(.+?) (mudou|passou|ficou|foi (?:adiad|remarcad|transferid|antecipad)[oa]|agora (?:e|vai ser)|e agora|vai ser agora|e|vai ser|sera)(?: (?:para|pra|pro))? ((?:[oa]s? |n?[oa] )?.+)$/.exec(p)) && (m[1] || m[3] !== 'e')) {
    const tail = s.slice(s.length - m[4]!.length);
    const when = parseQuick(`qq ${/^\d{1,2}(?::\d\d|h)/.test(tail) ? 'às ' : ''}${tail}`, today);
    if (when && (when.time || when.hasDate) && /^qq$/i.test(when.title)) return { raw, type: 'move', q: cap(tidy(s.slice(p.indexOf(m[2]!), p.indexOf(m[2]!) + m[2]!.length))), from: null, date: when.hasDate ? when.date : null, time: when.time, minutes: when.ends ? when.durationMin : null, soft: true, alt: `${s.slice(p.indexOf(m[2]!), p.indexOf(m[2]!) + m[2]!.length)} ${/^\d{1,2}(?::\d\d|h)/.test(tail) ? 'às ' : ''}${tail}` };
  }
  // "Arrumar horário do objetivo ler Hunger Games 23h05 até 23h35": sem "para", a hora vem depois do nome.
  if ((m = /^(?:(?:pode|por favor|quero|preciso) )*(?:arrum|ajust|alter|corrij|corrig|mud|troc|atualiz|remarc)[a-z]* (?:o |a |os |as )?(?:hor[a-z]+|hora) (?:d[aeo]s? )(?!.* (?:para|pra|pro) (?:[ao]s? )?(?:hor|\d))(.+)$/.exec(cut(p)))) {
    const said = cut(s).slice(cut(p).length - m[1]!.length).replace(KIND, '');
    const what = parseQuick(said, today);
    if (what && (what.time || what.hasDate)) return { raw, type: 'move', q: what.title, from: null, date: what.hasDate ? what.date : null, time: what.time, minutes: what.ends ? what.durationMin : null, soft: true, alt: said };
  }
  // "Arrumar o objetivo ler Hunger Games para o horário 22h15". "Arrumar o quarto para sexta" só vale se já existir.
  if ((m = FIX.exec(cut(p))) && (/^(?:arrum|ajust|alter|corrij|corrig)/.test(m[1]!) || /^(?:(?:o |as |a )?hor|as \d)/.test(m[3]!))) {
    const said = cut(s).slice(cut(p).length - m[3]!.length).replace(/^(?:[oa]s? )?hor[áa]rio (?:d[aeo]s? |[àa]s )?/i, '');
    const when = parseQuick(`qq ${/^\d{1,2}(?::\d\d|h)/.test(said) ? 'às ' : ''}${said}`, today);
    const start = p.indexOf(m[2]!);
    const name = s.slice(start, start + m[2]!.length).replace(/^hor[áa]rio d[aeo]s?\s+/i, '');
    const bare = name.replace(KIND, '');
    const what = parseQuick(bare, today);
    if (what && when && (when.time || when.hasDate) && /^qq$/i.test(when.title)) {
      const sure = bare !== s.slice(start, start + m[2]!.length) || said.length !== m[3]!.length || /^(?:coloc|bot|deix|por|poe)/.test(m[1]!);
      return { raw, type: 'move', q: what.title, from: what.hasDate ? what.date : null, date: when.hasDate ? when.date : null, time: when.time, minutes: when.ends ? when.durationMin : null, soft: true, ...(sure ? { alt: `${bare} ${/^\d/.test(said) ? 'às ' : ''}${said}` } : chore(p, when) && !what.hasDate ? { alt: s } : {}) };
    }
  }
  if ((m = MOVE.exec(cut(p)))) {
    const at = cut(p).length - m[2]!.length;
    const when = parseQuick(`qq ${/^\d{1,2}(?::\d\d|h)/.test(m[2]!) ? 'às ' : ''}${s.slice(at, at + m[2]!.length)}`, today);
    // "Passar roupa para a mãe" não é mudança: precisa sobrar só a hora ou o dia.
    if (when && (when.time || when.hasDate) && /^qq$/i.test(when.title)) {
      const start = p.indexOf(m[1]!, 0);
      const what = parseQuick(s.slice(start, start + m[1]!.length), today);
      if (what) return { raw, type: 'move', q: cap(what.title.replace(/^(?:hor[áa]rio|hora|dia) d[aeo]s?\s+/i, '')), from: what.hasDate ? what.date : null, date: when.hasDate ? when.date : null, time: when.time, minutes: when.ends ? when.durationMin : null, ...(chore(p, when) && !what.hasDate ? { soft: true as const, alt: s } : {}) };
    }
  }
  // "Não vou mais no cinema", "não preciso mais comprar pão".
  if ((m = /^(?:(?:eu|hoje|amanha|ja) )*nao (?:vou|irei|preciso|quero|vai ter|tem|tenho)(?: mais)?(?: conseguir| poder)?(?: (?:ter|ir|de)\b)? ?(?:n?[oa]s? |ao |para |pra |que )?(.+)$/.exec(p)) && !/\b(?:nada|sei|consigo)\b/.test(p)) {
    const what = parseQuick(`${s.slice(s.length - m[1]!.length)}${/^(?:eu )?(?:hoje|amanha)\b/.exec(p)?.[0] ? ` ${/^(?:eu )?hoje/.test(p) ? 'hoje' : 'amanhã'}` : ''}`, today);
    if (what) return { raw, type: 'remove', q: what.title, date: what.hasDate ? what.date : null, soft: false, not: true };
  }
  if ((m = REMOVE.exec(p))) {
    const said = cut(s.slice(m[0].length)).replace(KIND, '');
    const any = /^(?:tudo|todos? (?:os )?(?:compromissos|eventos|tarefas)|(?:aquel[ae]s?|ess[ae]s?|est[ae]s?)? ?(?:eventos?|compromissos?|coisas?|tarefas?))\b/.exec(flat(said));
    if (any) {
      const q = parseQuick(`x ${said.slice(any[0].length)}`, today);
      if (q?.hasDate) return { raw, type: 'remove', q: '', date: q.date, soft: false, ...(/^tud?o|^tod/.test(any[0]) ? { all: true as const } : {}) };
    }
    const what = parseQuick(said, today);
    if (what) return { raw, type: 'remove', q: what.title.replace(/\s+d[ao] (?:rota|calend[áa]rio|agenda)$/i, ''), date: what.hasDate ? what.date : null, soft: !/^(?:desmar|(?:cancel|exclu|delet)\w*[^r]$)/.test(m[1]!) };
  }
  // Pergunta para outra pessoa não é tarefa: "você gosta de jogar?", "o que ela queria?".
  if (/\?$/.test(p) && !/\d|\b(?:amanha|hoje|lembr\w+|marc\w+|anot\w+|coloc\w+|adicion\w+|sexta|sabado|domingo|segunda|terca|quarta|quinta)\b/.test(p) && /^(?:e |mas |entao )?(?:voces?|tu|el[ea]s?|isso|isto|ess[ea]|est[ea]|o que|[ao] que horas|de quant\w+|(?:para|pra|com|de|a) quem|de que|gosta|gostas|gostaria|sabe|sabes|sabia|quer|queres|esta|estas|ta|e verdade|por acaso|ja (?:viu|foi|comeu|fez|terminou)|(?!.*\b(?:vou|quero|preciso|tenho|irei|fui|fiz)\b).*\bvoces?)\b/.test(p)) return { raw, type: 'dunno' };
  if (/^(?:quant[oa]s?|qual|quais|quem|onde|por ?que|como|sera que|what|which|who|where|why|how)\b.*\?$|^(?:quant[oa]s?|qual (?:e|o|a)|quem e|onde (?:e|fica|esta)|por que)\b/.test(p)) return { raw, type: 'dunno' };
  return null;
}

/** Manhã e noite sem dizer. Coisa de manhã ou de dia útil fica na hora dita. */
const BY_DAY = /\b(?:dentista|medic[oa]|consulta|exame|vacina|provas?|aulas?|reuniao|escola|curso)\b/;
/** "Passa o jantar para as 9": sem dizer manhã nem noite, o jantar continua de noite. Para outro dia, a hora é a que foi dita. */
function sameHalf(a: Act, said: string, today: DateKey): Act[] {
  if (a.type !== 'move' || !a.time || a.time < '01:00' || a.time >= '12:00' || /\b(?:manha|madrugada|cedo|am)\b/.test(plain(said))) return [a];
  if (a.date && a.date !== today) {
    // "O jantar pra sexta às 8": o nome diz que é de noite.
    const t = parseQuick(`${a.q} às ${Number(a.time.slice(0, 2))}${a.time.slice(2)}`, today)?.time;
    return [t && t.slice(3) === a.time.slice(3) && Number(t.slice(0, 2)) % 12 === Number(a.time.slice(0, 2)) % 12 && /jantar|balada|cinema|show/.test(plain(a.q)) ? { ...a, time: t } : a];
  }
  return [BY_DAY.test(plain(a.q)) && a.time >= '07:00' ? a : { ...a, half: true }];
}

/** Separa as ordens do que é para adicionar ou contar. Uma ordem vai até o próximo verbo de ordem, ou o fim da frase. */
export function takeActs(input: string, today: DateKey): { acts: Act[]; rest: string } {
  const acts: Act[] = [];
  const rest: string[] = [];
  const lines = input.split(/\n+/).flatMap(eachThing).filter((l) => {
    const said = saidActs(l, today);
    // Sem nada parecido marcado, o pedido volta a ser a frase: `raw` e `alt` já saem lidos.
    for (const a of said ?? []) acts.push(...sameHalf(a.type === 'move' && a.soft ? { ...a, alt: dictate(a.alt ?? a.raw) } : a.type === 'remove' && a.soft ? { ...a, raw: dictate(a.raw) } : a, l, today));
    return !said;
  });
  for (const heard of tidyHeard(lines.join('\n'), today).split(/\n+/)) {
    const area = takeAreas(heard, today);
    acts.push(...area.acts);
    if (!area.rest) continue;
    const line = eachChange(area.rest);
    const keep: string[] = [];
    const parts = splitOrders(line);
    for (const part of parts) {
      const a = part.trim() ? readAct(part, today) : null;
      if (a?.type === 'dunno' && !/[a-z0-9]/i.test(part)) continue;
      // "Apaga o dentista e a academia": são dois pedidos.
      const two = a?.type === 'remove' && !a.all ? a.q.split(/\s+e\s+(?=(?:[oa]s?|meu|minha)\s)/i) : [];
      if (a?.type === 'remove' && two.length > 1) acts.push(...two.map((q) => ({ ...a, q: cap(q.replace(/^(?:[oa]s?|meu|minha)\s+/i, '')), raw: `${a.raw} #${q}`, soft: false })));
      // "Passa o jantar para as 9": sem dizer manhã nem noite, o jantar continua de noite.
      else if (a) acts.push(...sameHalf(a, part, today));
      else if (part.trim()) keep.push(part.trim());
    }
    if (keep.length) rest.push(parts.length > 1 ? keep.join('. ') : line);
  }
  // "Beleza, cancela o cinema": o cumprimento só tem resposta quando vem sozinho.
  const real = acts.filter((a) => a.type !== 'hello');
  return { acts: real.length || rest.length ? real : acts.slice(0, 1), rest: rest.join('\n') };
}

/** O que é de uma área sai inteiro, antes de a frase ser cortada: a vírgula de "esteira, escada e perna" é do treino. */
function takeAreas(line: string, today: DateKey): { acts: Act[]; rest: string } {
  const read = (x: string, day?: DateKey): Act | null => {
    const raw = x.trim();
    const area = raw ? readArea(raw, today) : null;
    if (area) return { raw, type: 'area', area: day && 'date' in area && area.date === today ? { ...area, date: day } : area };
    const work = raw ? workSteps(raw) : null;
    const q = work && parseQuick(work.said, today);
    return work && q ? { raw, type: 'list', title: q.title, items: work.steps, date: q.hasDate ? q.date : null } : null;
  };
  const whole = read(line);
  if (whole) return { acts: [whole], rest: '' };
  const parts = line.split(/(?<=\D)[.;]\s+|,?\s+(?:e )?(?:depois|a[ií]|tamb[ée]m)\s+(?=(?:eu |na aula|fui|fiz|joguei|travei|aprendi|comecei|o prof))|,\s+(?=(?:na aula de|travei n|o professor|a professora|minha rotina|joguei )\b)/i).filter((x) => x?.trim());
  if (parts.length < 2) return { acts: [], rest: line };
  const first = saidDay(line, today).date;
  const got = parts.map((x) => read(x, first < today ? first : undefined));
  if (!got.some(Boolean)) return { acts: [], rest: line };
  return { acts: got.flatMap((a) => a ?? []), rest: parts.filter((_, i) => !got[i]).join('. ') };
}

const ORDER = '(?:apag(?:a|ue)|desmar(?:ca|que)|cancel(?:a|e)|exclui|delet(?:a|e)|mud(?:a|e)|adi(?:a|e)|atrasa|antecipa|adianta|empurra|(?:to|estou) (?:atrasad|adiantad)[oa]|me avisa|remar(?:ca|que)|passa|anot(?:a|e)|cria|adiciona|marca|marque|coloca|bota)';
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

const STOP = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'no', 'na', 'em', 'com', 'ir', 'mais', 'meu', 'minha', 'e', 'para', 'the', 'my']);
/** O que mais parece com o nome dito, do mais perto para o mais longe. */
export function findThings<T extends { title: string; date: DateKey | null }>(list: readonly T[], q: string, date: DateKey | null): T[] {
  const words = plain(q).split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
  if (!words.length && !(date && !q)) return [];
  const same = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, -1)) || b.startsWith(a.slice(0, -1))));
  return list
    .filter((x) => (!date || x.date === date) && words.every((w) => plain(x.title).split(/[^a-z0-9]+/).some((y) => same(w, y))))
    .sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'));
}
