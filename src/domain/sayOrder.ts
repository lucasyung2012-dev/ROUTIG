import { addDays, toDateKey, weekday, type DateKey } from './dates';
import { saysMood } from './moods';
import { parseQuick, type QuickItem } from './quickParse';
import { flat, swap } from './swap';
import type { Act } from './talkAct';

/*
 * Pedidos, perguntas e conversa, do jeito que saem da boca: "cancela aí o cinema", "coloca o dentista na sexta",
 * "o Kumon é que horas hoje", "valeu, obrigado". Corre antes das regras de nome e de dia, com a frase como foi dita.
 * O que não é pedido nem pergunta sai daqui igual. Nada aqui muda a agenda: cada pedido vira um cartão com botão.
 */
const WD = '(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?';
const DAY = `(?:hoje|depois de amanha|amanha|${WD}(?: que vem)?|dia \\d{1,2}(?:/\\d{1,2}| de [a-z]+)?|semana que vem)`;
/** Coisas que se marcam. Com elas, "vou cancelar" e "sem Kumon hoje" são pedidos; com "assinatura" e "lixo", são tarefas. */
const APPT = '(?:dentista|medic[oa]|consulta|exame|vacina|terapia|psicolog[oa]|fono|cinema|teatro|show|festa|aniversario|churrasco|treino|futebol|futsal|volei|basquete|handebol|natacao|judo|karate|capoeira|ballet|danca|academia|kumon|aulas?|ingles|violao|piano|guitarra|bateria|musica|prova|provas|reuniao|ensaio|jogo|partida|campeonato|corte de cabelo|cabeleireiro|barbeiro|curso|reforco|encontro|almoco|jantar|viagem|passeio|excursao|visita|compromisso|evento|missa|culto|catequese)';
const isAppt = (x: string) => new RegExp(`(?:^|\\b(?:[oa]s?|meu|minha|ess[ea]|aquel[ea]) )${APPT}\\b`).test(flat(x).trim());
const DET = '(?:[oa]s?|meus?|minhas?|ess[ea]s?|aquel[ea]s?|est[ea]s?)';
const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
const tidy = (s: string) => s.replace(/^[\s:,.-]+|[\s:,.;!?-]+$/g, '').trim();
const bare = (s: string) => tidy(s).replace(/^(?:(?:[oa]s?|meus?|minhas?|ess[ea]s?|aquel[ea]s?|est[ea]s?|um|uma)\s+)+/i, '');
/** O pedaço do texto original que casou no grupo `g`, contado do fim da frase. */
const own = (s: string, m: RegExpExecArray, g: number): string => {
  const at = flat(m[0]).indexOf(m[g]!, 0);
  return s.slice(m.index + at, m.index + at + m[g]!.length);
};

/* ---------- Cortesia e palavras soltas ---------- */
const HI = '(?:oi+|ola|opa|hey|ei|e ai|eai|bom dia|boa tarde|boa noite|alo|muito obrigad[oa]|obrigad[oa]|brigad[oa]|valeu|vlw|beleza|blz|ok|okay|certo|ta bom|ta certo|ta|tchau|por favor|legal|entao|ah|olha|agora|bom|claro|sim)';
const VERB = '(?:cancel|desmarc|apag|exclu|delet|remov|risc|mud|remarc|adi|transf|antecip|atras|empurr|troc|pass|marc|coloc|bot|poe|tir|limp)';
/** "Obrigado, agora marca dentista amanhã", "bom dia hoje eu tenho dentista": o cumprimento sai. */
const greet = (s: string): string => {
  for (let i = 0; i < 5; i++) {
    const n = swap(s, new RegExp(`^${HI}[\\s,.!]+(?=(?:(?:${HI})[\\s,.!]+)*(?:(?:eu|hoje|amanha|${DAY}|a gente|nos|tenho|tem|preciso|quero|vou|fui|fiz|acordei|me)\\b|${VERB}[a-z]*\\b))`), (m, x) => (/^(?:agora|bom|entao|sim|ah|olha|claro)\b/.test(flat(x)) && !new RegExp(`^${VERB}`).test(flat(s).slice(x.length)) ? null : m.index === 0 ? '' : null));
    if (n === s) break;
    s = n;
  }
  return s;
};
const END = /[\s,.!]+(?:por favor|ai|pfv?|ta bom|ta|ok|okay|beleza|ne|obrigad[oa]|valeu|viu|pra mim|para mim)[\s.!]*$/;
function polite(s: string): string {
  for (let i = 0; i < 3; i++) s = swap(s, END, (_, x) => (/\bta$/.test(flat(x).trim()) && /\bcomo$/.test(flat(s).slice(0, -x.length)) ? null : ''));
  return swap(s.trim(), new RegExp(`^((?:[a-z]+ ){0,3}${VERB}[a-z]*) (?:pra|para) mim(?= (?:[oa]s?|meu|minha) )`), (m, x) => x.slice(0, m[1]!.length));
}

const AUX = '(?:(?:por favor|eu|acho que|acho melhor|melhor|quero|queria|vou ter que|vou|preciso|tenho que|tem que|tem como|da pra|da para|voce pode|voce consegue|pode|poderia|consegue|consegues|bora|vamos|ja|entao|e|ai|logo|agora|se der|se puder),? )*';
const FILL = '(?:(?:ai|logo|ja|pra mim|para mim|por favor|tambem|agora)\\b,? )*';
const KILL = '(?:cancel(?:ar?|e)|desmar(?:car?|que)|apag(?:ar?|ue)|exclu(?:ir?|a|i)|delet(?:ar?|e)|remov(?:er?|a)|risc(?:ar?|que)|esquec(?:e|a|er)|tir(?:a|e|ar))';
/** Outro pedido ou outra coisa na mesma frase: quem separa é `talkAct`. */
const MORE = / (?:vou|fui|quero|tenho|depois|cancel[ae]|desmarc[ae]|apag[ae]|mud[ae]|marc[ae]|coloc[ae]|bot[ae]|remarc[ae]|adi[ae]|me lembra)\b/;
/** O motivo, que não é do nome: "cancela o cinema que eu vou viajar", "…tá chovendo", "…não vou mais". */
const WHY = [
  /,? (?:que|pois|porque|pq|ja que|por causa d[aeo]s?) (?:eu |a gente |ele |ela |nos |[oa] |minha |meu |nao |ta |to |vou |tenho |vai |hoje |amanha |esta |estou |[a-z]+).*$/,
  /,? (?:ta|esta) (?:chovendo|muito|caro|tarde|cheio|longe|frio|calor|cancelad).*$/,
  /,? (?:eu )?nao (?:vou|quero|posso|da|consigo|tenho)(?: (?:mais|ir|nao|vontade|tempo|dinheiro))*$/,
  /,? (?:eu )?(?:to|estou|tou) (?:com|sem|doente|cansad|gripad|mal|muito|ocupad).*$/,
];
const reason = (s: string): string => WHY.reduce((x, re) => swap(x, re, () => ''), s);
/** "O cinema, o dentista e o médico", "cinema dentista e médico". */
function targets(x: string): string[] {
  const p = flat(x);
  const cuts = [...p.matchAll(new RegExp(`(?:,| e|, e)(?: tambem)? (?=(?:n?[oa]s?|meu|minha) )|(?:,| e|, e)(?: tambem)? (?=${APPT}\\b)| (?=(?:n?[oa]) ${APPT}\\b)`, 'g'))];
  const out: string[] = [];
  let from = 0;
  for (const c of cuts) {
    out.push(x.slice(from, c.index));
    from = c.index + c[0].length;
  }
  out.push(x.slice(from));
  const last = out.length > 1 ? out.flatMap((y) => (new RegExp(`^${APPT} ${APPT}$`).test(flat(y).trim()) ? y.trim().split(' ') : [y])) : out;
  return last.map(tidy).filter(Boolean);
}

const LONG = '(?:meia hora|\\d{1,2} ?h ?\\d{2}|(?:\\d{1,3}|um|uma|duas|dois|tres|quatro|cinco|dez|quinze|vinte|trinta|quarenta) ?(?:min(?:utos?|utinhos?)?|h(?:oras?|orinha)?|dias?|semanas?)(?: e (?:meia|\\d{1,2}|quinze)(?: ?min(?:utos?)?)?)?)(?![a-z\\d])';
const NUM: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, meia: 30 };
function minutes(said: string): number {
  if (/meia hora/.test(said)) return 30;
  const hm = /^(\d{1,2}) ?h ?(\d{2})$/.exec(said);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  const m = /^(\d{1,3}|[a-z]+) ?(min|h|dia|semana)[a-z]*(?: e (meia|quinze|\d{1,2}))?/.exec(said);
  if (!m) return 0;
  const n = NUM[m[1]!] ?? Number(m[1]);
  const more = m[3] ? (NUM[m[3]] ?? Number(m[3])) : 0;
  return m[2] === 'h' ? n * 60 + more : m[2] === 'min' ? n : n * (m[2] === 'dia' ? 1440 : 10080);
}

/* ---------- Um pedido por linha ---------- */
const LAST_DAY = new RegExp(` (?:d[eo] |n[oa] |pr[ao] |para )?${DAY}$`);
const PUTS = '(?:poe|ponha|coloc(?:a|que)|bot(?:a|e)|adicion(?:a|e))';
/** Cada coisa com o seu artigo é uma coisa: "o dentista e a academia". "Pão e queijo" e "do Pedro e da Ana" são uma só. */
const apart = (list: string[]) => list.length > 1 && list.every((x) => new RegExp(`^${DET} [a-z]`).test(flat(x)));
const allAppt = (list: string[]) => list.length > 1 && list.every((x) => isAppt(x.replace(/^n(?=[oa] )/i, '')));
/**
 * Um pedido para várias coisas vira um pedido para cada uma; o resto volta igual. Nome colado ("Dentista e a academia")
 * não acha nada na agenda, ou acha a coisa errada.
 */
export function eachThing(s: string): string[] {
  const p = flat(s);
  let m: RegExpExecArray | null;
  // "Tira a academia de amanhã e põe natação": a nova fica no dia da que saiu.
  if ((m = new RegExp(`^(${AUX}${KILL} ${FILL}(?:[oa]s?|meu|minha) .+?),? e (${PUTS} .+)$`).exec(p)) && !/ no lugar$/.test(p)) {
    const on = LAST_DAY.exec(m[1]!);
    const day = on && s.slice(on.index, m[1]!.length).trim();
    const put = s.slice(-m[2]!.length);
    return [...eachThing(s.slice(0, m[1]!.length)), day && !new RegExp(`\\b${DAY}\\b`).test(m[2]!) ? `${put} ${day.replace(/^(?:de|do) /i, '')}` : put];
  }
  // "Cancela o dentista e compra pão": apagar uma coisa e fazer outra.
  if ((m = new RegExp(`^(${AUX}${KILL} ${FILL}(?:[oa]s?|meu|minha) .+?),? e ((?:compra|lava|arruma|estuda|faz|liga|pega|leva|manda|entrega) .+)$`).exec(p))) return [...eachThing(s.slice(0, m[1]!.length)), s.slice(-m[2]!.length)];
  // "Apaga o inglês, vou no dentista às 4".
  if ((m = new RegExp(`^(${AUX}${KILL} ${FILL}(?:[oa]s?|meu|minha) [^,]+?)(?:,| e)(?: eu)? (vou (?:n[oa]|pr[oa]|ao?) .+)$`).exec(p))) return [...eachThing(s.slice(0, m[1]!.length)), s.slice(-m[2]!.length)];
  // "Apaga comprar caderno e lavar o tênis".
  if ((m = new RegExp(`^(${AUX}${KILL} ${FILL})([a-z]+[aei]r [^,]+?) e ([a-z]+[aei]r .+)$`).exec(p)) && !/r $/.test(m[1]!)) return [s.slice(0, m[1]!.length + m[2]!.length), `${s.slice(0, m[1]!.length)}${s.slice(-m[3]!.length)}`];
  // "Não vou mais no dentista e na academia", "amanhã não vou no Kumon nem no treino".
  if ((m = new RegExp(`^((?:${DAY},? )?(?:eu )?nao vou(?: mais)?) (n[oa]s? [a-z]+(?: d[aeo] [a-z]+)?),? (?:e|nem) (n[oa]s? ${APPT}\\b.*)$`).exec(p))) return [s.slice(0, m[1]!.length + 1 + m[2]!.length), ...eachThing(`${s.slice(0, m[1]!.length)} ${s.slice(-m[3]!.length)}`)];
  // "Desmarquei o dentista e a natação".
  if ((m = /^((?:eu )?(?:cancelei|desmarquei|desmarcou|cancelou|cancelaram|desmarcaram) )([^?]+)$/.exec(p))) {
    const list = targets(s.slice(m[1]!.length));
    if (apart(list) && allAppt(list)) return list.map((x) => `${s.slice(0, m![1]!.length)}${x}`);
  }
  // "Cancela o cinema, o dentista e o médico".
  if ((m = new RegExp(`^((?:${DAY},? )?${AUX}(${KILL}) ${FILL}(?:${DAY},? )?)(.+)$`).exec(p)) && !/ (?:tudo|todos|todas)\b/.test(p) && !MORE.test(flat(reason(s.slice(-m[3]!.length))))) {
    const list = targets(swap(reason(s.slice(-m[3]!.length)), / d[ao] (?:minha |meu )?(?:lista|agenda|rota|calendario)$/, () => ''));
    if (list.every((x) => flat(x).split(' ').length < 7) && (allAppt(list) || (apart(list) && !/^(?:tir|risc|esquec)|r$/.test(m[2]!)))) {
      // "Amanhã apaga o inglês e o treino", "…o dentista e o cinema de sábado": um dia só vale para todos.
      const first = new RegExp(`\\b${DAY}\\b`).exec(m[1]!);
      const days = list.map((x) => LAST_DAY.exec(flat(x))?.[0]);
      const last = days.filter(Boolean).length === 1 ? days.at(-1) : undefined;
      return list.map((x, i) => `cancela ${x}${first ? ` ${s.slice(first.index, first.index + first[0].length)}` : last && i < list.length - 1 ? last : ''}`);
    }
  }
  // "Muda o dentista e a academia pra sexta", "adia o Kumon e o treino uma hora".
  if ((m = new RegExp(`^(${AUX}(?:mud|pass|remarc|adi|coloc|bot|jog|transf|antecip|adiant|atras|empurr)[a-z]* (?:em )?)(${DET} .+?)( (?:(?:pr[ao]s?|para|n[ao]) (?:as |o |a )?(?:${DAY}|dia |\\d|meio dia|uma |duas |tres |quatro |cinco |seis |sete |oito |nove |dez |onze ).*|(?:em |por |uns |umas )?${LONG}(?: .*)?))$`).exec(p))) {
    const list = targets(s.slice(m[1]!.length, m[1]!.length + m[2]!.length));
    const tail = s.slice(-m[3]!.length);
    if (apart(list) && allAppt(list)) return list.map((x) => `${s.slice(0, m![1]!.length)}${x}${tail}`);
  }
  return [s];
}
/** Tira o cumprimento e separa pedidos ditos juntos. O que não é pedido fica como foi dito. */
export function splitSaid(line: string): string[] {
  if (!/\s/.test(line.trim()) || /^\s*(?:anot|nota\b|frase\b|ideia\b|lista\b)/.test(flat(line))) return [line];
  const said = greet(line.replace(/\s+/g, ' ').trim());
  const s = polite(said);
  let m: RegExpExecArray | null;
  // "I have a test on friday", "I need to buy a gift".
  if (/^i (?:have|need|want|played|studied|went|watched|read) /.test(flat(s)) && !/\?/.test(s)) return [s.replace(/^i (?:(?:have|need|want) to |have (?:an? )?)?/i, '')];
  // "Muda o dentista pra sexta e me lembra um dia antes".
  if ((m = new RegExp(`^(${AUX}(?:mud|pass|remarc|adi|coloc|bot|marc)[a-z]* (${DET} [^,]+?) (?:pr[ao]s?|para|n[ao]) .+?),? e me (?:lembra|avisa) (${LONG}) antes$`).exec(flat(s)))) {
    const what = own(s, m, 2);
    return [own(s, m, 1), `me lembra ${own(s, m, 3)} antes d${/^(?:a|minha)/.test(m[2]!) ? 'a' : 'o'} ${bare(what)}`];
  }
  // "Muda o dentista pra sexta o médico pra segunda".
  if ((m = new RegExp(`^(${AUX}(?:mud|pass|remarc|adi|coloc|bot)[a-z]*) (${DET} [a-z]+(?: [a-z]+)? (?:pr[ao]s?|para) (?:${DAY}|as \\d\\S*|\\d\\S*)),? (?:e )?(${DET} ${APPT}\\b.* (?:pr[ao]s?|para) (?:${DAY}|as \\d\\S*|\\d\\S*))$`).exec(flat(s)))) return [`${own(s, m, 1)} ${own(s, m, 2)}`, `muda ${s.slice(-m[3]!.length)}`];
  const each = eachThing(s);
  if (each.length > 1) return each.flatMap((x) => splitSaid(x));
  if ((m = new RegExp(`^((?:${DAY},? )?${AUX}${KILL} ${FILL})(.+)$`).exec(flat(s))) && !/ (?:tudo|todos|todas)\b/.test(flat(s)) && !MORE.test(flat(reason(s.slice(-m[2]!.length))))) {
    const list = targets(reason(s.slice(-m[2]!.length)));
    // "Cancela o inglês que eu tô doente": como a pessoa está também conta.
    const how = /,? (?:(?:que|pois|porque|pq|ja que) )?(?:eu )?((?:to|estou|tou) .+)$/.exec(m[2]!);
    if (list.length === 1 && how && saysMood(how[1]!).length) return [s.slice(0, s.length - how[0].length), s.slice(-how[1]!.length)];
  }
  return [said];
}

/* ---------- O que a frase pede ---------- */
const NOTHING = 'Tudo bem. Não guardei nada.';
const say = (raw: string, text: string): Act => ({ raw, type: 'say', text });
const parse = (x: string, today: DateKey): QuickItem | null => parseQuick(x, today);
/** Só o dia e a hora: se sobrar algum nome, não é. */
function when(x: string, today: DateKey): QuickItem | null {
  const t = swap(swap(tidy(x), /^(?:pras|para as|pra as|as) (?=\d|[a-z]+)/, () => 'às '), /^(?:pr[ao]|para|n[ao]|em) (?:[oa] )?(?=\S)/, () => '').replace(/^(?=\d{1,2}(?:[:h]|$| e meia))/, 'às ');
  const q = parse(`qq ${t}`, today);
  return q && (q.time || q.hasDate) && !q.repeat.length && !(q.endDate && q.endDate > q.date) && /^qq$/i.test(q.title) ? q : null;
}
function thing(x: string, today: DateKey): { q: string; date: DateKey | null; time: string | null } | null {
  const q = parse(bare(x), today);
  return q?.title ? { q: cap(bare(q.title)), date: q.hasDate ? q.date : null, time: q.guess || q.approx ? null : q.time } : null;
}
const NAME = '((?:(?!(?:e|eu|vou|que|e|mas|quero|preciso|fico|fiquei|foi|nao|se|quando|porque|tenho|as|pra|para|ate)\\b)[a-z0-9]+)(?: (?!(?:e (?:que|a que|quando|qual)|e$|eu|vou|que|mas|quero|preciso|fico|fiquei|foi|nao|se|quando|porque|tenho)\\b)[a-z0-9]+){0,5})';
const TH = `(?:[oa]s? |meus? |minhas? )?`;

/** Perguntas sobre o que está marcado. Nunca mudam nem apagam. */
function asked(s: string, raw: string, today: DateKey): Act | null {
  const sure = /\?\s*$/.test(s);
  let t = tidy(s);
  const told = swap(t, /^(?:e )?(?:me )?(?:fala|diz|mostra|conta|le|ve|voce sabe|sabe|ja sabe)(?: (?:pra|para) mim)?(?: ai)? (?=(?:o )?(?:que|quais|qual|quando|meu|minha|[oa] (?:horario|hora|dia|data|agenda))\b)/, () => '');
  const shown = told !== t;
  t = told;
  const p = flat(t);
  const day = (): DateKey => {
    const q = parse(`x ${t.replace(/[?,]/g, '')}`, today);
    return q?.hasDate ? q.date : today;
  };
  const WHEN = `(?: (?:pra|para|de|em|n[ao])?(?: |^)?${DAY}| (?:pra|para|de) ${DAY})?`;
  const find = (x: string): Act | null => {
    const on = /^(?:as )?provas?$/.test(flat(x).trim()) ? null : thing(x.replace(/^(?:pr[óo]xim[oa]s?)\s+/i, ''), today);
    if (!on) return { raw, type: 'when', q: bare(x) };
    const said = bare(tidy(x));
    // O nome fica como foi dito, sem maiúscula nova.
    return { raw, type: 'when', q: on.date || /^[A-ZÀ-Ú]/.test(said) ? on.q : on.q.charAt(0).toLocaleLowerCase() + on.q.slice(1), ...(on.date ? { date: on.date } : {}) };
  };
  let m: RegExpExecArray | null;
  /* O dia */
  if (/^(?:o que|oque|oq|q|que que) (?:eu |e que eu |a gente )?(?:tenho|temos|tem|vai ter)(?: marcado| pra fazer| para fazer)? (?:n?ess[ae] |n?est[ae] |na |no )(?:semana|mes)$/.test(p)) return { raw, type: 'dunno' };
  if (/^(?:e )?o que (?:eu )?(?:tenho que|preciso) fazer agora$|^e agora$/.test(p)) return { raw, type: 'next' };
  const WHAT = '(?:o que|oque|oq|o que e que|que que)';
  if (!/\b(?:semana|mes|comprar|entregar|estudar|ler|levar)\b/.test(p) && new RegExp(`^(?:e )?(?:${DAY},? )?(?:${WHAT} (?:e que )?(?:eu |a gente |nos )?(?:ainda )?(?:tenho|temos|tem|vai ter|vou ter|ta marcado|esta marcado|falta|preciso|vou fazer|devo fazer)(?: que| pra| para| eu)?(?: fazer| marcado)?|(?:eu |a gente )?(?:tenho|tem|temos) o que(?: (?:pra|para) fazer)?)${WHEN}$`).test(p)) return { raw, type: 'day', date: day() };
  if (new RegExp(`^(?:quais|qual|quant[oa]s)(?: e| sao)?(?: [oa]s?)?(?: meus?| minhas?)? (?:compromissos|coisas|tarefas|eventos|agenda|programacao|rotina)(?: (?:eu )?(?:tenho|temos))?(?: marcad[oa]s?)? (?:pra |para |de |n[ao] |d[ao] )?${DAY}$`).test(p)) return { raw, type: 'day', date: day() };
  if (/^(?:quais|qual)(?: sao)?(?: as)?(?: minhas)? tarefas$/.test(p)) return { raw, type: 'go', to: '/tasks', name: 'Tarefas' };
  if (new RegExp(`^(?:(?:o )?(?:meu|minha) )?(?:agenda|programacao) (?:de|da|do|pra|para) ${DAY}$|^(?:meu|minha) (?:agenda|dia) (?:de )?${DAY}$|^(?:mostra|abre|ver|ve|me fala|fala|le|me mostra)(?: [oa])?(?: meu| minha)? (?:dia|agenda|programacao|compromissos)(?: (?:de |do )?${DAY})?$`).test(p) && (/\b(?:hoje|amanha|dia)\b/.test(p) || new RegExp(`\\b${DAY}`).test(p))) return { raw, type: 'day', date: day() };
  if ((m = /^(?:what time|what day|when) is (?:my |the )([a-z ]+)$/.exec(p))) return { raw, type: 'when', q: cap(m[1]!) };
  if (shown && /^meu dia$/.test(p)) return { raw, type: 'day', date: today };
  if (new RegExp(`^como (?:foi|ficou) (?:o )?meu dia(?: (?:de )?(hoje|ontem|anteontem))?$`).test(p) && !/ficou/.test(p)) return { raw, type: 'did', date: addDays(today, /anteontem/.test(p) ? -2 : /ontem/.test(p) ? -1 : 0) };
  if (new RegExp(`^como (?:que |e que )?(?:ta|esta|vai ser|vai estar|ficou|fica|e) (?:(?:[oa] )?(?:meu|minha) (?:dia|agenda|${WD})|[oa] dia)(?: (?:de )?${DAY})?$`).test(p)) return { raw, type: 'day', date: day() };
  if (new RegExp(`^(?:e )?(?:${DAY})$`).test(p) && sure) return { raw, type: 'day', date: day() };
  if (new RegExp(`^(?:${DAY},? )?(?:sera que )?(?:eu )?(?:tenho|tem|vou ter|vai ter|temos) (?:alguma coisa|algo|algum compromisso|tempo livre)(?: marcad[oa]| pra fazer)?${WHEN}$|^(?:que horas |${DAY},? )(?:eu )?(?:to|estou|vou estar|fico|tenho tempo) livre${WHEN}$`).test(p) && (sure || !/tempo livre/.test(p))) return { raw, type: 'day', date: day() };
  if (/^(?:quando|que dia) (?:eu )?(?:to|estou|vou estar|fico) livre$/.test(p)) return { raw, type: 'dunno' };
  /* Objetivos e hábitos */
  if (/^(?:como (?:ta|estao|esta|tao|vao|vai)|quais sao|quanto falta (?:pra|para|pro)(?: eu)?(?: (?:terminar|acabar|bater|completar|cumprir|chegar n?[oa]))?)?(?: ?[oa]s?)? ?(?:o )?meus? (?:objetivos?|metas?)$|^(?:como (?:ta|esta|vai)|quanto falta (?:pra|para)(?: eu)?(?: bater| cumprir)?) (?:a )?minha meta$/.test(p)) return { raw, type: 'go', to: '/goals', name: 'Objetivos' };
  if (/^(?:como (?:estao|tao|vao)|quais sao)?(?: os)? ?meus habitos$/.test(p)) return { raw, type: 'go', to: '/habits', name: 'Hábitos' };
  /* Quanto falta */
  if ((m = new RegExp(`^(?:quant[oa]s? )?(?:paginas|capitulos) (?:ainda )?falta[m]? (?:pra|para) (?:eu )?(?:acabar|terminar|ler) (?:o )?(.+)$|^quanto falta (?:pra|para) (?:eu )?(?:ler|acabar|terminar) (?:o )?(livro.*?)(?: todo| inteiro)?$`).exec(p))) return { raw, type: 'chapters', q: tidy(own(t, m, m[1] ? 1 : 2)) };
  if ((m = new RegExp(`^(?:(?:quant[oa]s? (?:horas|minutos|semanas|dias|tempo)|falta[mn]? (?:quanto|muito)(?: tempo)?|falta[mn]? quant[oa]s (?:horas|minutos|semanas|dias))(?: (?:ainda )?falta[mn]?)?) (?:ate|pr[ao]s?|para)(?: chegar| comecar| acabar)? (?:[oa]s? |meu |minha )?(.+)$`).exec(p)) && !/\b(?:eu|vou|ler|fazer|ir)\b/.test(m[1]!)) {
    const name = bare(own(t, m, 1));
    const q = /^natal/.test(flat(name)) ? parse('dia 25/12 x', today) : /^(?:ano[- ]novo|reveillon)/.test(flat(name)) ? parse('dia 1/1 x', today) : parse(`x ${name}`, today);
    return { raw, type: 'until', q: cap(name), date: q?.hasDate ? q.date : null };
  }
  /* Tempo gasto */
  if ((m = /^quant[oa] (?:tempo )?(?:eu )?(?:ja )?((?:estudei|treinei|li|joguei|dormi|toquei|corri|nadei|pratiquei)(?: [a-z]+)?) (hoje|ontem|(?:n?ess[ae]|n?est[ae]|n[ao]) (?:semana|mes))$/.exec(p))) return { raw, type: 'time', q: m[1]!, sleep: false, from: /hoje/.test(m[2]!) ? today : /mes/.test(m[2]!) ? `${today.slice(0, 7)}-01` : addDays(today, -6) };
  /* Já fiz? */
  if (sure && /^(?:eu )?(?:ja )?(?:fiz|fui|li|tomei|comi|estudei|treinei|escovei|arrumei|entreguei|joguei|toquei|almocei|jantei|bebi|terminei|paguei|mandei)\b/.test(p) && !/,/.test(p)) return { raw, type: 'did', date: /\banteontem\b/.test(p) ? addDays(today, -2) : /\bontem\b/.test(p) ? addDays(today, -1) : today };
  /* Quando */
  if (/^quando (?:acab|termin)\w* (?:as |minhas )*ferias$/.test(p)) return null;
  if (/^(?:que horas|quando|que dia) (?:e|sao|vai ser) (?:[oa]s? )?(?:meu |minha )?proxim[oa] (?:compromisso|coisa|evento|parada|tarefa|aula|prova)\b|\bhoje$.*\bque dia/.test(p)) return null;
  if (/^(?:quando|que dia) (?:tem|tenho|sao|e|vai ter|vou ter) (?:as )?(?:minhas )?provas?$/.test(p) || (/^(?:eu )?(?:tenho|tem|vou ter|vai ter) provas? (?:n?ess[ae]|n?est[ae]|n[ao]|semana que vem|mes que vem|algum)\b/.test(p) && sure)) return { raw, type: 'exam' };
  const ASK = '(?:quando|que horas|a que horas|que dia|em que dia|qual(?: e)?(?: [oa])? (?:dia|data|hora|horario))';
  const IS = '(?: (?:que e|e|sao|vai ser|vao ser|sera|d[aeo]s?|que tem|tem|tenho|eu tenho|vou ter|vai ter|a gente tem|comeca|comecam|vai comecar|acabam?|terminam?|(?:eu |a gente )?(?:vou|vai|tenho que ir|preciso ir) (?:n[oa]s?|ao?|pr[ao])))+';
  if ((m = new RegExp(`^${ASK}${IS} ${TH}(?:proxim[oa] )?${NAME}$`).exec(p)) && !/^(?:hoje|amanha|natal|pascoa|carnaval|pai|mae)\b/.test(m[1]!) && !/\b(?:dormi|acordei)\b/.test(p) && !(/^(?:quando|que horas) (?:eu )?(?:vou|vai)/.test(p) && /,/.test(p))) return /^(?:a )?provas?$/.test(m[1]!) && /^que dia|^quando/.test(p) && /\b(?:tem|sao)\b/.test(p) ? { raw, type: 'exam' } : find(own(t, { ...m, index: 0 } as RegExpExecArray, 1));
  if (/^(?:(?:[oa] )?(?:horario|hora|dia|data) d[aeo]s? (?!cada))/.test(p) && shown) return find(t.replace(/^(?:[oa] )?\S+ d[aeo]s? /i, ''));
  if ((m = new RegExp(`^(?:e )?${TH}${NAME},? (?:e |vai ser |comeca |sao |sera )?(?:(?<!\\bem )quando|que horas?|que dia|a que horas|qual (?:o )?(?:dia|horario))(?: (?:e|vai ser|comeca))?( ${DAY})?$`).exec(p)) && !/^(?:hoje|amanha|ja|so|nao sei|sei|nem|ate|desde|todo)\b/.test(m[1]!)) return find(`${own(t, { ...m, index: 0 } as RegExpExecArray, 1)}${m[2] ?? ''}`);
  if ((m = new RegExp(`^(?:cade|onde (?:ta|esta)) (?:[oa]s? |meu |minha )${NAME}$`).exec(p)) && isAppt(m[1]!)) return find(own(t, { ...m, index: 0 } as RegExpExecArray, 1));
  if ((m = new RegExp(`^(?:qual (?:e )?)(?:[oa] )?(?:meu |minha )?proxim[oa] (?!compromisso|coisa|evento|parada|tarefa|aula|prova)${NAME}$`).exec(p))) return find(own(t, m, 1));
  if (!sure) return null;
  if ((m = new RegExp(`^(?:e )?(?:sera que )?((?:${DAY},? )?)(?:eu |a gente )?(?:tenho|tem|temos|vai ter|vou ter|teremos|e dia de) (?!que |de |como |certeza|nada|alguem|problema|jeito|mais )(?:uma? )?(.+)$`).exec(p)) && m[2]!.length < 50 && !/\b(?:que|pra|para|como)\b/.test(m[2]!)) {
    const two = new RegExp(`^(.+?) (?:${DAY}) ou (?:${DAY})$`).exec(m[2]!);
    const x = t.slice(t.length - m[2]!.length);
    return find(two ? x.slice(0, two[1]!.length) : `${x}${m[1] ? ` ${own(t, m, 1).replace(/,/g, '')}` : ''}`);
  }
  if ((m = new RegExp(`^(?:[oa]s? |meu |minha )(.+?) (?:e|sera|vai ser|ta marcad[oa]|esta marcad[oa]) (?:(?:n[ao] |pr[ao] )?(${DAY})|as \\d{1,2}\\S*(?: da [a-z]+)?|mesmo .*)$`).exec(p)) && m[1]!.split(' ').length < 6) return find(`${own(t, m, 1)}${m[2] ? ` ${m[2]}` : ''}`);
  if ((m = new RegExp(`^e (?:[oa]s? |meu |minha )${NAME}$`).exec(p))) return find(own(t, { ...m, index: 0 } as RegExpExecArray, 1));
  // "Cancelaram o cinema?": pergunta mostra, e nunca apaga.
  if ((m = new RegExp(`^(?:ja )?(?:cancelaram|desmarcaram|adiaram|mudaram) ${TH}(.+)$|^${TH}(.+?) (?:foi|ta|esta) (?:cancelad|desmarcad|adiad|mantid|confirmad)[oa]$`).exec(p))) return find(own(t, { ...m, index: 0 } as RegExpExecArray, m[1] ? 1 : 2));
  if (new RegExp(`^(?:eu )?(?:devo|sera que (?:eu )?(?:devo|cancelo|desmarco|mudo)|deveria|vale a pena) .*\\b(?:cancel|desmarc|mud|adi|apag)?`).test(p)) return { raw, type: 'dunno' };
  return null;
}

const TALK = new RegExp(
  '^(?:(?:oi+|ola|opa|hey|e ai|eai|alo|fala|fala ai|salve|bom dia|boa tarde|boa noite|tudo (?:bem|bom|certo|joia)|como (?:vai|voce (?:ta|esta|vai))|com voce|obrigad[oa]|muito|brigad[oa]|valeu|vlw|falou|por tudo|pela ajuda|ok|okay|beleza|blz|sim|ta(?: bom| certo)?|tchau|ate (?:mais|logo|amanha)|feliz (?:natal|ano novo)|good (?:morning|night|afternoon)|how are you|hi|hello|thanks|thank you|bye|mae|pai|mano|cara|amig[oa]|gente|pessoal|claude|viu|mesmo|me ajuda|k{3,}|(?:ha){2,}|(?:rs){2,}|como voce funciona|o que voce (?:faz|sabe|sabe fazer)|quem e voce)[\\s,.!?]*)+$',
);
const NOISE = /^(?:(?:show|top|massa|boa|isso|isso mesmo|isso ai|pode ser|claro|com certeza|sim|nao|hum+|aham|uhum|aff+|ue|uau|nossa|eita|que (?:saco|legal|bom|massa|droga|chato)|k+|rs|haha|muito bom|tanto faz|bora|vamos|acabou|terminei|parabens|me desculpa|desculpa|foi mal|nao sei|sei la|eu te amo|te amo|testando|teste|som|1|2|3|um|dois|tres|alguem ai|tem alguem ai|quem te criou|voce e (?:burr[oa]|chat[oa]|legal|de verdade|um robo|real)|(?:me )?cont[ae] uma (?:piada|historia)|cant[ae] uma musica)[\s,.!?]*)+$/;

/** Conversa, sem nada para guardar. */
function small(p: string, raw: string): Act | null {
  const t = p.trim();
  if (/^(?:nao,? obrigad[oa]|nao quero|nao,? (?:deixa|valeu)|esquece|deixa)[\s.!]*$/.test(t)) return say(raw, NOTHING);
  // Uma palavra só de número não é conversa.
  if (TALK.test(t) && !/^(?:com voce|mae|pai|cara|gente|pessoal|claude|mano|muito|mesmo|viu|amig[oa])[\s.!?]*$/.test(t)) return { raw, type: 'hello' };
  if (NOISE.test(t) && !/^(?:[\d\s,.]+|um|dois|tres|nao|nossa)$/.test(t)) return { raw, type: 'dunno' };
  return null;
}

const flatSpace = (x: string) => x.replace(/\s+/g, ' ').trim();
/** Pedidos. `null` quando a frase não é um. */
function wanted(input: string, raw: string, today: DateKey): Act[] | null {
  const s = polite(greet(input));
  const p = flat(s);
  let m: RegExpExecArray | null;
  const one = (a: Act | null): Act[] | null => (a ? [a] : null);
  const grp = (g: number) => own(s, { ...m!, index: m!.index } as RegExpExecArray, g);

  /* ---------- Negado, e com condição ---------- */
  if (new RegExp(`^(?:por favor )?nao (?:cancel[ae]|apagu?[ae]|desmar(?:ca|que)|delet[ae]|remov[ae]|tir[ae]|mud[ae]|adi[ae]|remar(?:ca|que)) ${DET} [a-z]`).test(p) || new RegExp(`^(?:eu )?nao (?:quero|vou|precisa|preciso|posso|e (?:pra|para)) (?:mais )?(?:cancelar|apagar|desmarcar|deletar|remover|mudar|adiar|remarcar) ${DET} [a-z]`).test(p) || new RegExp(`^(?:eu )?nao (?:quero|vou|posso) (?:perder|faltar n?|me atrasar|atrasar) ?(?:[oa]|pr[ao]|n[ao]) ${APPT}\\b|^(?:eu )?nao (?:vou (?:sozinh[oa]|a pe) |tenho medo |preciso de ajuda )`).test(p)) return [say(raw, NOTHING)];
  // "Não esquece do cinema": mostra quando é.
  if ((m = new RegExp(`^nao (?:me )?esquec[ae] (?:d?[oa]s? )(${APPT})$`).exec(p))) return [{ raw, type: 'when', q: cap(grp(1)) }];
  if (new RegExp(`^(?:se|caso|quando) (?!der |puder )[^,]+,? (?:eu )?${KILL} ${DET} |^${KILL} ${DET} .+ (?:se|caso) (?!nao me engano)`).test(p) || new RegExp(`^(?:talvez(?: eu)? (?:cancel|desmarc|nao va )|nao sei se(?: eu)? (?:cancel|desmarc|va |nao va |vou ))[a-z]* ?(?:n?[oa] )?${APPT}?`).test(p)) return [{ raw, type: 'dunno' }];

  /* ---------- Apagar ---------- */
  if (new RegExp(`^${AUX}${KILL} tudo (?:depois|antes|d[ao] semana|d[ao] mes|que)\\b|^${AUX}(?:${KILL}|limpa) .*\\bd[ao] (?:semana|mes)$|^(?:${DAY},? )?nao (?:vou|quero) fazer nada(?: ${DAY})?$|^${AUX}${KILL} (?:meus|minhas|tod[oa]s (?:[oa]s )?(?:meus |minhas )?) ?(?:compromissos|tarefas|eventos|coisas)$`).test(p)) return [{ raw, type: 'dunno' }];
  if ((m = new RegExp(`^(?:(${DAY}),? )?${AUX}(?:${KILL} ${FILL}(?:tudo|(?:[oa] )?(?:meu |minha )?(?:dia|agenda)|(?:tod[oa]s |[oa]s |meus |minhas )+(?:compromissos|tarefas|eventos|coisas))|(?:limpa|limpar|zera|esvazia)r? (?:tod[oa] )?(?:[oa] )?(?:meu |minha )?(?:dia|agenda))(?: (?:todo|toda|inteiro|inteira))?(?: (?:d[eo] |pra |para )?(${DAY}))?$`).exec(p))) {
    const on = m[1] ?? m[2];
    const q = on ? parse(`x ${on}`, today) : null;
    return [{ raw, type: 'remove', q: '', date: q?.hasDate ? q.date : today, soft: false, all: true }];
  }
  // "Tira comprar caderno da lista".
  if ((m = new RegExp(`^${AUX}(?:${KILL}) ${FILL}(?:d[ao] (?:minha )?(?:lista|agenda|rota) )([a-z].+)$|^${AUX}(?:${KILL}) ${FILL}([a-z].+) d[ao] (?:minha |meu )?(?:lista|agenda|rota|calendario)$`).exec(p))) {
    const x = thing(m[1] ? s.slice(-m[1].length) : s.slice(s.length - p.slice(p.lastIndexOf(m[2]!)).length, s.length - p.slice(p.lastIndexOf(m[2]!) + m[2]!.length).length), today);
    return one(x && { raw, type: 'remove', q: x.q, date: x.date, soft: true });
  }
  const gone = (x: string, more: { soft: boolean; not?: true }, day?: string): Act[] | null => {
    const t = thing(`${reason(x)}${day ? ` ${day}` : ''}`, today);
    return t && { raw, type: 'remove' as const, q: t.q, date: t.date, ...more } ? [{ raw, type: 'remove', q: t.q, date: t.date, ...more }] : null;
  };
  // "Cancela o cinema e coloca teatro no lugar", "troca o dentista pelo médico".
  if ((m = new RegExp(`^${AUX}${KILL} (?:[oa] )([a-z ]+?) e (?:coloca|bota|poe) (?:[oa] )?([a-z ]+) no lugar$`).exec(p) ?? new RegExp(`^${AUX}troc[a-z]+ (?:[oa] |meu |minha )([a-z ]+?) pel[oa] (?!${WD})([a-z ]+)$`).exec(p))) return [{ raw, type: 'rename', q: cap(grp(1)), title: cap(grp(2)) }];
  if (/ (?:pr[ao]s?|para) /.test(p) === false || reason(s) !== s) {
    if ((m = new RegExp(`^(?:(${DAY}),? )?((?:${AUX}))(${KILL}) ${FILL}((?:(?:[oa]s?|meu|minha|ess[ea]|aquel[ea]) )?[a-z].*)$`).exec(p))) {
      const x = reason(s.slice(s.length - m[4]!.length));
      const inf = /r$/.test(m[3]!);
      const soft = inf || /^(?:tir|risc|esquec|apag|remov)/.test(m[3]!);
      // "Vou tirar o lixo" e "esquece o que eu falei" são outra coisa.
      if (!/^(?:tudo|tod[oa]s?|isso|o que|que|d[eao]|um|uma|foto|nota|gastos?|essa compra|o nome|a cor)\b/.test(flat(x)) && !/[,\n]/.test(tidy(x)) && flat(x).split(' ').length < 9 && !MORE.test(flat(x)) && !/^(?:[oa] )?(?:compromisso|evento|tarefa|objetivo|habito|parada)\b/.test(flat(x)) && (isAppt(x) || (!inf && !/^(?:tir|risc|esquec)/.test(m[3]!) && (/\b(?:eu|ai|logo|pra mim|agora|ess[ea]|aquel[ea])\b/.test(p) || x !== s.slice(s.length - m[4]!.length)) && !/ e /.test(flat(x))))) return gone(x, { soft }, m[1]);
    }
  }
  const PLACE = '(?:n[oa]s?|ao?|pr[oa]s?|para [oa])';
  if ((m = new RegExp(`^(?:acho que )?(?:eu )?(?:(${DAY}),? )?(?:acho que )?(?:eu )?(?:nao (?:vou|posso|consigo|da (?:pra|para)|tem como|vai dar (?:pra|para))(?: mais)?(?: (?:conseguir |poder )?ir)?|(?:vou )?falta[r]?) ${PLACE} ([a-z].*)$`).exec(p)) && (m[1] || /\bacho\b|falta|posso|consigo|da p|tem como|vai dar|pr[oa]/.test(p)) && isAppt(m[2]!) && !/,| (?:vou|e|mas) /.test(m[2]!) && !/^faltou|^falta n/.test(p)) return gone(s.slice(s.length - m[2]!.length), { soft: false, not: true }, m[1]);
  if ((m = new RegExp(`^(${DAY}),? (?:sem|nao (?:rola|tem|vai ter|vai rolar)) ((?:[oa] )?${APPT}\\b[a-z ]*)$|^sem ((?:[oa] )?${APPT}\\b[a-z ]*?) (${DAY})$`).exec(p))) return gone(grp(m[2] ? 2 : 3), { soft: false, not: true }, m[1] ?? m[4]);
  if ((m = new RegExp(`^(${DAY}),? (?:eu )?(?:tem|tenho) ((?:[oa] )?${APPT}\\b[a-z ]*?),? mas (?:eu )?nao vou(?: mais| ir)*$`).exec(p))) return gone(grp(2), { soft: false, not: true }, m[1]);
  // Notícia: "o cinema não vai rolar", "desmarquei o dentista", "o dentista cancelou".
  if ((m = new RegExp(`^(?:[oa] |meu |minha )(${APPT}\\b[a-z ]*?) (?:nao vai (?:mais )?(?:rolar|ter|acontecer|dar)|caiu|melou|cancelou|desmarcou)$`).exec(p))) return gone(grp(1), { soft: true });
  if ((m = new RegExp(`^(?:eu |(?:a |o )?(?:minha|meu) [a-z]+ |[oa] [a-z]+ )?(?:cancelei|desmarquei|desmarcou|cancelou|cancelaram|desmarcaram) ${TH}([a-z ]+)$`).exec(p)) && isAppt(m[1]!)) return gone(grp(1), { soft: true });

  /* ---------- Lembrar antes ---------- */
  if ((m = new RegExp(`^${AUX}me (?:lembr|avis)[a-z]* (?:d[aeo]s? )${TH}([a-z ]+?),? (?:com )?(${LONG}) antes$`).exec(p))) return [{ raw, type: 'remind', q: cap(bare(grp(1))), before: minutes(m[2]!) }];

  /* ---------- Adiar e adiantar por um tempo ---------- */
  if (new RegExp(`^(?:eu )?(?:to|tou|estou) (?:muito |bem |super |meio |um pouco |um pouquinho )*atrasad[oa](?: (?:com tudo|pra caramba|demais|hoje|no dia))*$`).test(p)) return [{ raw, type: 'shift', q: '', by: 30 }];
  const BY = '(?:em |por |uns |umas |mais )*';
  const LATE = '(?:adi(?:ar?|e)|atras(?:ar?|e)|empurr(?:ar?|e))';
  const EARLY = '(?:adiant(?:ar?|e)|antecip(?:ar?|e)|pux(?:ar?|e))';
  if ((m = new RegExp(`^${AUX}(?:(${LATE})|${EARLY}) ${BY}(${LONG})$`).exec(p)) && minutes(m[2]!) < 720) return [{ raw, type: 'shift', q: '', by: minutes(m[2]!) * (m[1] ? 1 : -1) }];
  if (/^(?:eu )?atrasei /.test(p) && (m = new RegExp(`^(?:eu )?atrasei (${LONG})$`).exec(p))) return [{ raw, type: 'shift', q: '', by: minutes(m[1]!) }];
  if (new RegExp(`^${AUX}(?:pass|mud|adi|empurr|jog|deix)[a-z]* tudo (?:pr[ao]|para)(?: a)? semana que vem$`).test(p)) return [{ raw, type: 'shift', q: '', by: null, to: addDays(today, ((8 - weekday(today)) % 7) || 7) }];
  if (new RegExp(`^${AUX}(?:${LATE}|mud[ae]|pass[ae]) tudo (?:depois|antes) d|^${AUX}(?:mud|troc|pass)[a-z]* (?:a semana|tudo d[ae] (?!hoje|amanha))`).test(p)) return [{ raw, type: 'dunno' }];
  const shift = (x: string, by: number, soft: boolean): Act[] | null => {
    const t = thing(x, today);
    return t && by && t.q.split(' ').length < 7 && !/ (?:pra|para) /i.test(t.q) && !/^(?:tudo|dia|resto|tarefas|paradas|coisas|compromissos|pr[oó]xim|o que|que)\b/i.test(t.q) ? [{ raw, type: 'move', q: t.q, from: t.date, date: null, time: null, minutes: null, shift: by, ...(soft ? { soft: true as const, alt: raw } : {}) }] : null;
  };
  const WAY = '(?:mais tarde|mais cedo|depois|antes|pra frente|pra tras|para frente|para tras)';
  const sign = (verb: string, way: string | undefined) => (/cedo|antes|tras/.test(way ?? '') ? -1 : new RegExp(`^${EARLY}$`).test(verb) ? -1 : 1);
  const PUT = '(?:mud(?:ar?|e)|pass(?:ar?|e)|coloc(?:ar?|que)|bot(?:ar?|e)|deix(?:ar?|e)|poe|jog(?:ar?|ue)|marc(?:ar?)|remarc(?:ar?))';
  if ((m = new RegExp(`^${AUX}(${LATE}|${EARLY}) ${BY}(${LONG}) (?:d?[oa]s? |meu |minha )([a-z].*)$`).exec(p))) return shift(s.slice(s.length - m[3]!.length), minutes(m[2]!) * sign(m[1]!, undefined), false);
  if ((m = new RegExp(`^${AUX}(${LATE}|${EARLY}) ((?:[oa]s? |meu |minha )[a-z].*?)(?<! (?:pr[ao]s?|para|as)) ${BY}(${LONG})$`).exec(p)) && !/^(?:tudo|o dia|o resto|(?:as |os |minhas |meus )*(?:tarefas|paradas|coisas|compromissos|proxim))/.test(m[2]!)) return shift(grp(2), minutes(m[3]!) * sign(m[1]!, undefined), false);
  if ((m = new RegExp(`^${AUX}(${PUT}|${LATE}|${EARLY}) ((?:[oa]s? |meu |minha )[a-z].*?) (?:pr[ao] |para )?${BY}(${LONG}) (${WAY})$`).exec(p))) return shift(grp(2), minutes(m[3]!) * sign(m[1]!, m[4]), false);
  if ((m = new RegExp(`^((?:[oa]s? |meu |minha )[a-z].*?) (?:atrasou|vai atrasar|adiantou|vai adiantar|(?:vai ser|e|sera|fica|vai ficar)(?= .*${WAY})) ${BY}(${LONG})(?: (${WAY}))?$`).exec(p))) return shift(grp(1), minutes(m[2]!) * (/\b(?:adiantou|vai adiantar)\b/.test(p) ? -1 : sign('', m[3])), true);
  // "Aumenta o treino pra 2 horas", "muda o treino pra 2 horas": quanto dura.
  if ((m = new RegExp(`^${AUX}(?:aument|diminu|estic|encurt|mud)[a-z]* ((?:[oa] |meu |minha )[a-z].*?) (?:pra|para|a) (${LONG})$`).exec(p)) && !/dia|semana/.test(m[2]!) && (!/^mud/.test(p.replace(new RegExp(`^${AUX}`), '')) || /hora|min/.test(m[2]!))) {
    const t = /\bduracao\b/.test(p) ? null : thing(grp(1), today);
    return one(t && { raw, type: 'move', q: t.q, from: t.date, date: null, time: null, minutes: minutes(m[2]!) });
  }

  /* ---------- Mudar o dia ou a hora ---------- */
  const move = (x: string, at: string, more: { soft: boolean; always?: true; news?: boolean }): Act[] | null => {
    const name = reason(x);
    const t = thing(name, today);
    const w = when(reason(at), today);
    if (!t || !w || flat(t.q).split(' ').length > 6 || /\b(?:nao|que|hor[aá]rio|tudo)\b/i.test(flat(t.q))) return null;
    return [{ raw, type: 'move', q: t.q, from: t.date && w.hasDate && t.date !== w.date ? t.date : null, date: w.hasDate ? w.date : t.date && !w.hasDate ? t.date : null, time: w.time && !w.guess && !w.approx ? w.time : null, minutes: w.ends ? w.durationMin : null, ...(more.soft ? { soft: true as const, alt: more.news ? `${bare(name)} ${tidy(at).replace(/^(?:pras|para as) /i, 'às ').replace(/^(?:pr[ao]|para) (?:[oa] )?/i, '')}` : raw } : {}), ...(more.always ? { always: true as const } : {}) }];
  };
  const LINK = '(?:pr[ao]s?|para(?: [ao]s?)?|n[ao]|as|em)';
  const AT = `(?:(?:${LINK} )?(?:${DAY}|(?:as )?\\d{1,2}(?:[:h]\\S*)?(?! ?(?:min|hora|dia|pagina|capitulo|reais))|(?:as )?(?:uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|meio[- ]dia)(?! ?(?:min|hora|dia|pagina|capitulo))).*)`;
  // "Muda o Kumon pra 6 toda quarta", "a partir de agora o Kumon é às 6": dali para a frente.
  if ((m = new RegExp(`^${AUX}(?:mud|pass|coloc)[a-z]* ((?:[oa] |meu |minha )[a-z ]+?) (${LINK} ${AT}) tod[oa]s? (?:[oa]s )?(?:${WD}|dias?|semanas?)s?$`).exec(p) ?? new RegExp(`^(?:a partir de|de) (?:agora|hoje|amanha),? (?:em diante,? )?((?:[oa] |meu |minha )[a-z ]+?) (?:e|vai ser|comeca|fica|passa (?:a ser|para|pra)) (as \\d\\S*)$`).exec(p))) return move(grp(1), grp(2), { soft: false, always: true });
  // "O dentista não é quinta, é sexta", "é sexta e não quinta", "em vez de quinta": o que não é mais sai da frase.
  let t = s;
  t = swap(t, new RegExp(` em (?:vez|lugar) d[eao] ${DAY}$`), () => '');
  t = swap(t, new RegExp(`^em (?:vez|lugar) d[eao] ${DAY},? `), () => '');
  t = swap(t, new RegExp(` nao (?:e|vai ser)(?: mais)? (?:n[ao] )?${DAY},? (?:e |e sim |vai ser |mas )+(?=(?:n[ao] )?${DAY})`), () => ' é ');
  t = swap(t, new RegExp(`(?<=(?:e|vai ser) (?:n[ao] )?${DAY}),? (?:e )?nao (?:e )?(?:mais )?(?:n[ao] )?${DAY}$`), () => '');
  const fixed = t !== s;
  const q = flat(t);
  const g2 = (g: number) => own(t, m!, g);
  if (!fixed && (m = new RegExp(`^(?:[oa] |meu |minha )([a-z ]+?) nao (?:e|vai ser)(?: mais)? (?:n[ao] )?${DAY}$`).exec(p)) && isAppt(m[1]!)) return [{ raw, type: 'when', q: cap(grp(1)) }];
  // "Troca o dentista de quinta pela sexta".
  if ((m = new RegExp(`^${AUX}troc[a-z]* ((?:[oa] |meu |minha )[a-z ]+?) de (${WD}|hoje|amanha) (?:pel[ao]|por|pr[ao]|para(?: [ao])?) (${WD}|hoje|amanha)$`).exec(q))) {
    const a = when(m[2]!, today);
    const b = when(m[3]!, today);
    const x = thing(g2(1), today);
    return one(a && b && x && { raw, type: 'move', q: x.q, from: a.date, date: b.date, time: null, minutes: null });
  }
  if (new RegExp(`^${AUX}(?:troc|invert)[a-z]* (?:[oa] )?(?:${WD} (?:por|pel[ao]|com) (?:[oa] )?${WD}|[a-z ]+? (?:com|e) (?:[oa] )[a-z ]+)$`).test(q)) return [{ raw, type: 'dunno' }];
  const CHANGE = '(?:mud(?:ar?|e|ei|aram|ou)|pass(?:ar?|e|ei|aram|ou)|adi(?:ar?|e|ei|aram|ou)|remar(?:car?|que|quei|caram|cou)|transf(?:erir|ere|ira|eri|eriram|eriu)|antecip(?:ar?|e|ei|aram|ou)|adiant(?:ar?|e|ei|aram|ou)|jog(?:ar?|ue|uei|aram|ou)|mov(?:er?|a)|empurr(?:ar?|e|aram))';
  // "Muda pra sexta o dentista".
  if ((m = new RegExp(`^${AUX}${CHANGE} ((?:pr[ao]s?|para) (?:${DAY}|as \\d\\S*|\\d\\S*)(?: as \\d\\S*)?) ((?:[oa]s? |meu |minha )[a-z ]+)$`).exec(q))) return move(g2(2), g2(1), { soft: false });
  if ((m = new RegExp(`^(${AUX})(${CHANGE}) ${FILL}((?:[oa]s? |meu |minha |ess[ea] |aquel[ea] )[a-z][^,]*?) (${LINK} ${AT})$`).exec(q))) {
    const loose = !!m[1] || s !== flatSpace(input) || flat(t).slice(m[1]!.length + m[2]!.length + 1) !== m[3]! + ' ' + m[4]!;
    const news = /(?:ei|aram|ou|eri|eriram|eriu)$/.test(m[2]!);
    // A forma simples ("muda o dentista pra sexta") já é lida em `talkAct`.
    if ((loose || news || fixed || reason(t) !== t) && (isAppt(m[3]!) || !/r$/.test(m[2]!)) && !/^(?:tudo|o dia|o resto)\b/.test(m[3]!) && !/^(?:tudo|o que|o resto|o dia)\b| e [oa] /.test(m[3]!) && !/\b(?:hor\w*ario|toda|todo|de \S+ (?:as|ate|pras?)|so|sempre)\b/.test(q) && (news ? isAppt(m[3]!) : true)) return move(g2(3), g2(4), { soft: /r$/.test(m[2]!) || news, news });
  }
  // "Coloca o dentista na sexta", "marca o dentista pra sexta às 4": se ele já existe, é mudança; se não, é ele novo.
  if ((m = new RegExp(`^${AUX}(?:coloc(?:ar?|que)|bot(?:ar?|e)|poe|marc(?:ar?|que)|deix(?:ar?|e)|agend(?:ar?|e)) ${FILL}((?:[oa]s? |meu |minha )[a-z ]+?) (${AT})$`).exec(q)) && !/^(?:o resto|o que|tudo|o dia)\b/.test(m[1]!) && !/\b(?:lista|objetivo|habito|tarefa|meta|despertador|alarme|prioridade|lembrete|toda|todo|cada|de \d)\b/.test(q)) return move(g2(1), g2(2), { soft: true });
  // "O dentista agora é sexta", "o Kumon hoje é às 6", "hoje o treino vai ser às 7", "o dentista foi pra sexta".
  const IS = '(?:(?:agora |na verdade )?(?:e|vai ser|sera|ficou|fica|vai ficar|comeca|vai comecar|ta marcad[oa])(?: agora)?(?: mais cedo| mais tarde)?|(?:foi|vai|mudou|passou)(?= (?:pr[ao]s?|para)))';
  if ((m = new RegExp(`^(?:(hoje|amanha),? )?((?:[oa]s? |meu |minha )(?!(?:gente|dia)\\b)[a-z ]+?)(?: (?:de )?(hoje|amanha))? ${IS} (${AT})$`).exec(q)) && !/,| e /.test(m[2]!) && !/,| e (?!meia\b|[1-5]?\d\b)/.test(m[4]!) && !/\b(?:todo|toda|todos|todas|cada|das|ate|que|quando|cheg\w+|vencimento|prazo|entrega|objetivo|meta|habito|a partir)\b/.test(q) && !/^(?:na verdade|alias)/.test(q)) {
    const day = m[1] ?? m[3];
    const at = g2(4);
    return move(g2(2), day && !new RegExp(DAY).test(flat(at)) ? `${day} ${at}` : at, { soft: true, news: new RegExp(` (?:foi|vai|mudou|passou|ficou) (?:pr[ao]s?|para) `).test(q) });
  }
  if ((m = new RegExp(`^mudou o horario d[ao] ([a-z ]+?)(?: agora)?,? (?:e|vai ser|pra|para) ((?:as |pras )\\d\\S*)$`).exec(q))) return move(g2(1), g2(2), { soft: true });
  // "Adia o dentista", "remarca pra outro dia": falta dizer para quando. Mostra a coisa, e nada novo entra.
  if ((m = new RegExp(`^${AUX}(?:mud[ae]|adi[ae]|remar(?:ca|que)|adiant[ae]|antecip[ae]|empurr[ae]|atras[ae]) (?:o dia d[ao] |a data d[ao] |o horario d[ao] )?((?:[oa] |meu |minha )?(?!(?:pr[ao]s?|para|e|vou|hoje|amanha|${WD}|tenho|cancela|muda)\\b)[a-z]+(?: (?!(?:pr[ao]s?|para|e|vou|hoje|amanha|${WD}|tenho|cancela|muda)\\b)[a-z]+)*)(?: (?:pra|para) (?:outro dia|outra hora|mais tarde|mais cedo|depois|frente))?$`).exec(p)) && isAppt(m[1]!)) return [{ raw, type: 'when', q: bare(cap(bare(grp(1)))) }];
  if ((m = new RegExp(`^[oa] (${APPT}\\b[a-z ]*?) foi adiad[oa]$`).exec(p))) return [{ raw, type: 'when', q: cap(grp(1)) }];
  return null;
}

/**
 * O pedido, a pergunta ou a conversa de uma linha inteira; `null` se ela é para guardar.
 * Num pedido `soft`, quem chama volta para a frase quando nada parecido está marcado.
 */
export function saidActs(line: string, today: DateKey = toDateKey(new Date())): Act[] | null {
  const raw = line.trim();
  if (!raw || raw.length > 160 || /\n/.test(raw) || /^\s*(?:anot|nota\b|nova nota|frase\b|ideia\b|(?:tive )?uma ideia|lista\b|objetivo\b|habito\b|tarefa\b)|\b(?:foco|focar|timer|pomodoro|cronometro)\b/.test(flat(raw))) return null;
  const s = raw.replace(/\s+/g, ' ');
  return ((x) => (x ? [x] : null))(small(flat(s), raw) ?? asked(greet(s), raw, today)) ?? wanted(s, raw, today);
}
