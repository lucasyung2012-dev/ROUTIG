import { regularPast } from './pastVerbs';
import { addDays, toDateKey, weekday, type DateKey } from './dates';
import { PRACTICE } from './quickParse';
import { sayDay } from './sayDay';
import { DAY, sayTime } from './sayTime';
import { flat, swap } from './swap';

/*
 * A primeira arrumação do que foi ditado no "+": só o QUANDO (dia, hora, repetição, duração) e as palavras de
 * pedido em volta dele. Reescreve para as formas que as outras regras já entendem e não decide nada sozinho.
 * Hora em `sayTime.ts`, dia em `sayDay.ts`. Jeito novo de dizer dia ou hora entra lá, e não nas regras de baixo.
 */
const WD = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
/** Nota, frase e lista ficam como foram ditas. */
const AS_SAID = /^\s*(?:anot|nota\b|nova nota|frase\b|ideia\b|(?:tive )?uma ideia|lista\b|take a note|note\b)/;
/** Pergunta tem a leitura dela: "que dia é a Páscoa", "quanto falta pro Natal". */
const ASKS = /\?\s*$|^\s*(?:(?:e|me (?:diz|fala|mostra)) )?(?:quando|quant[oa]s?|qual|quais|que (?:dia|horas?)|o que|onde|como|por ?que|quem|tem (?:algo|alguma|algum|o que)|falta)\b/;
const PAST = /\b(?:fui|fiz|vi|li|comi|tive|estive|dormi|corri|fomos|fizemos|vimos|foi|foram|teve|estava|ontem|anteontem|passad[ao])\b/;
/** Combinar e agendar são no passado, mas a coisa ainda vai acontecer. */
const SET = /^(?:combinei|agendei|marquei|marcaram|ficou|ficaram|comecei)$/;
const isTold = (p: string, own: string) => PAST.test(p) || /(?<!\p{L})saí(?!\p{L})/iu.test(own) || (p.match(/[a-z]{3,}/g) ?? []).some((w) => regularPast(w) && !SET.test(w));
const T = '(?:as \\d{1,2}(?::\\d\\d|h(?:\\d\\d)?| horas?)?(?: e meia)?(?: da (?:manha|tarde|noite))?)';
/** O dia, com a hora se vier junto. */
const WHEN = `(?:(?:n[ao] |pr[ao] |para )?${DAY}(?:,? (?:${T}|de (?:manha|tarde|noite)|a (?:tarde|noite)|o dia inteiro|o dia todo|dia inteiro|dia todo))?)`;

/** Palavras de pedido e de enchimento: "põe na agenda", "ó", "parece que", "vai ter", "é a". */
function asked(s: string): string {
  if (!new RegExp(`(?<![a-z])(?:${DAY}|as \\d|\\d{1,2}/\\d)`).test(flat(s))) return s;
  s = swap(s, new RegExp(`^(?:(?:o|e|ah+|eh+|hum+|hmm+|uh+|olha so|parece que),? )+(?=(?:${DAY}|eu|tem|tenho)(?![a-z]))`), () => '');
  s = swap(s, /,? (?:ta|ta bom|ok|okay)[.!]?$/, () => '');
  s = swap(s, new RegExp(`(?<![a-z])(?:a gente (?:vai ter|tem)|nos (?:vamos ter|temos)|vai (?:ter|rolar)|teremos)(?! (?:que|de) )(?= )`), () => 'tem');
  s = swap(s, new RegExp(`^((?:${WHEN} )?)tem (?:uma?|[ao]) (?=[a-z]{4})`), (m, own) => `${own.slice(0, m[1]!.length)}tem `);
  // "Amanhã é a prova", "dia 20 é aniversário da Ana". Com mais datas na frase, quem lê é `manyDates.ts`.
  if ((flat(s).match(new RegExp(`(?<![a-z])${DAY}|(?<![\\d:/]|\\bas )\\d{1,2}(?= (?:e|a vespera|vespera) )`, 'g')) ?? []).length < 2)
    s = swap(s, new RegExp(`^(${WHEN},? )(e|vai ser|sera) (?:(?:o|a|um|uma) )?(?=[a-z]{4})(?!(?:dia|hora|isso|quando|melhor|muito|bom|boa|legal|hoje|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado|para|mais|tudo|nada|algo|alguma|dele|dela|nosso|nossa)\\b)`), (m, own) => {
      if (m[2] === 'e' && !/ é /i.test(own)) return null;
      // "Hoje é o melhor dia da minha vida" é do caderno.
      if (/^hoje/.test(m[1]!) && !/^(?:aniversario|niver|prova|feriado|jogo|festa|reuniao|dentista|aula)/.test(flat(s).slice(m.index + m[0].length))) return null;
      return own.slice(0, m[1]!.length);
    });
  // "A reunião vai ser sexta", "o dentista ficou pra sexta": o artigo do começo também não é do nome.
  const said = swap(s, new RegExp(`(?<=[a-z]{3}) (?:vai ser|sera|vai acontecer|ficou(?: marcad[ao])?|(?:ta|esta) marcad[ao])(?: (?:pr[ao]|para(?: [ao])?|n[ao]|em))? (?=${DAY}|as \\d)`), () => ' ');
  if (said !== s) s = swap(said, new RegExp(`^((?:${DAY},? )?)(?:[oa]|minha|meu) (?=[a-z]{3})`), (m, own) => own.slice(0, m[1]!.length));
  s = swap(s, /^marcaram (?!meu|minha)(?:uma?|[ao])? ?(?=[a-z]{4})/, () => '');
  /* "Me lembra do dentista", "põe aí", "coloca na agenda", "cria um evento". */
  s = swap(s, /^me lembr(?:a|e|ar) d[oa] (?=[a-z]{3})/, () => '');
  const thing = '(?:(?:um |uma )?(?:nov[oa] )?(?:evento|compromisso)(?: (?:de|do|da|pra|para|no|na))? )';
  const where = '(?:(?:pra|para) mim |(?:n[ao]|em) (?:minha |meu )?(?:agenda|calendario) )';
  s = swap(s, new RegExp(`^(?:(?:poe|cria|crie|agende|agenda|inclui|insere|registra) (?:ai )?${where}*${thing}?|(?:coloca|coloque|bota|marca|marque|adiciona|adicione) (?:ai )?(?:${where}+${thing}?|${thing}))(?=[a-z]{3})(?!(?:uma? )?(?:rotina|lista|habito|objetivo|meta|tarefa|nota|lembrete)\\b)`), () => '');
  s = swap(s, /^(?:(?:eu )?tenho )?(?:um )?(?:novo )?(?:compromisso|evento)(?: de| do| da)? (?!que )(?=.*[a-z])/, (m, own) => {
    const rest = flat(s).slice(m.index + own.length).replace(new RegExp(`${DAY}|${T}|\\b(?:n[ao]|pr[ao]|para|de|a|o|manha|tarde|noite)\\b|[^a-z]`, 'g'), '');
    return rest.length > 2 ? '' : null;
  });
  return s;
}

/** "Combinei de ir no cinema sexta", "agendei o dentista pra sexta": o que vale é o que vai acontecer. */
function arranged(s: string): string {
  const p = flat(s);
  const ahead = new RegExp(`(?<![a-z])(?:amanha|hoje|${DAY}|semana que vem)(?![a-z])`).exec(p);
  if (!ahead || ahead.index < 8) return s;
  const join = (what: string, who: string) => {
    const at = new RegExp(`,? (?:(?:n[ao]|pr[ao]|para) )?(?:${DAY}|semana que vem|${T})`).exec(flat(what));
    return at ? `${what.slice(0, at.index)} com ${who}${what.slice(at.index)}` : `${what} com ${who}`;
  };
  s = swap(s, /^(?:eu )?combinei (?:com ((?:[oa]s? |minha |meu )?[a-z]+) )?(?:de |que (?:a gente )?(?:vai|vou) )([a-z]*[aei]r .+)$/, (m, own) => {
    const what = own.slice(own.length - m[2]!.length);
    const from = own.search(/ com /i) + 5;
    return m[1] ? join(what, own.slice(from, from + m[1].length)) : what;
  });
  s = swap(s, /^(?:eu )?(?:combinei|agendei) (?!com |de |que )(?:[oa] |uma? )?(?=[a-z]{3})/, () => '');
  // Chamado com dia e hora é compromisso com a pessoa.
  if (new RegExp(`\\bas \\d`).test(flat(s))) s = swap(s, /^((?:[oa] |minha |meu )?[a-z]+) me (?:chamou|convidou) (?:pra|para) ([a-z]*[aei]r .+)$/, (m, own) => join(own.slice(own.length - m[2]!.length), own.slice(0, m[1]!.length).replace(/^A /, 'a ').replace(/^O /, 'o ')));
  return s;
}

/** "Ainda hoje", "no máximo até sexta", "antes de sexta": só o dia interessa. */
function deadline(s: string, today: DateKey): string {
  s = swap(s, /\b(?:ainda hoje|hoje ainda)\b/, () => 'hoje');
  s = swap(s, /\bate hoje (?=de |a (?:noite|tarde))/, () => 'hoje ');
  s = swap(s, new RegExp(`\\b(ate (?:amanha|${DAY})) (?:de manha|(?:a|de) (?:tarde|noite))$`), (m, own) => own.slice(0, m[1]!.length));
  s = swap(s, new RegExp(`,? (?:(?:no maximo|o mais tardar|com prazo|no mais tardar)(?: (?:ate|pra|para|de|em|n[ao]))?) (?=(?:[oa] )?(?:${DAY}|\\d{1,2}/\\d))`), () => ' até ');
  return swap(s, new RegExp(`\\bantes (?:de|da|do) (${WD.join('|')})(?:[- ]feira)?(?=$|[,.])`), (m) => {
    const d = addDays(today, ((WD.indexOf(m[1]!) - weekday(today) + 7) % 7 || 7) - 1);
    return d === today ? 'hoje' : `até dia ${+d.slice(8)}/${+d.slice(5, 7)}`;
  });
}

/** "Amanhã escola das 7 às 12, dentista às 3 e futebol das 4 às 5": cada nome com a sua hora é uma coisa. */
function inList(s: string): string {
  const H = '(?:\\d{1,2}(?::\\d\\d|h(?:\\d\\d)?)?(?: e meia)?|meio[- ]dia|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)';
  const at = `(?:das? ${H} (?:as|ate as|ate) ${H}|as ${H}(?: e meia)?)(?: da (?:manha|tarde|noite))?`;
  const name = '(?:(?!(?:e|das?|as|ate|vou|eu|quero|preciso|tenho|tem|depois|ai|entao|nao|quer|ou|digo|alias)\\b)[a-z]+(?: (?!(?:e|das|as|ate|vou|eu|depois|ai|entao)\\b)[a-z]+){0,3})';
  const p = flat(s);
  const list = (one: string) => new RegExp(`^((?:${DAY},? )?)(?:tenho |tem )?(${one}(?:(?:,? e |, ?| )${one})+)[.!]?$`).exec(p);
  // A hora vem depois do nome ("escola das 7 às 12") ou antes dele ("das 9 às 11 aula de desenho e às 14h dentista").
  const after = list(`${name} ${at}`);
  const all = after ?? list(`${at} ${name}`);
  if (!all || !/\bdas? \S+(?: e meia)? (?:as|ate)/.test(p)) return s;
  const day = s.slice(0, all[1]!.length);
  const body = s.slice(s.length - p.slice(p.indexOf(all[2]!, all[1]!.length)).length);
  return [...flat(body).matchAll(new RegExp(after ? `${name} ${at}` : `${at} ${name}`, 'g'))].map((m) => `${day}${body.slice(m.index, m.index + m[0].length)}`).join('\n');
}

/** "Sexta às 3, não, sábado às 4", "dia 20 quer dizer 21", "às 15h ops 16h": vale o que foi dito por último. */
function corrected(s: string): string {
  const OOPS = ',? (?:(?:nao|quer dizer|ou melhor|na verdade|alias|ops?|opa|pera(?: ai)?|perai|espera|errei|digo|desculpa|corrigindo),? )+(?:e )?';
  const H = '(?:as |umas |la pelas )(?:\\d{1,2}(?::\\d\\d|h(?:\\d\\d)?| horas?)?|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?: e meia)?(?: da (?:manha|tarde|noite))?';
  const PART = '(?:(?:de|a) (?:manha|tarde|noite))';
  const last = (m: RegExpExecArray, own: string) => own.slice(own.length - m[1]!.length);
  // O dia e a hora mudaram juntos.
  s = swap(s, new RegExp(`(?<![a-z])(?:n[ao] )?${DAY} ${H}${OOPS}((?:n[ao] )?${DAY} ${H})(?![a-z\\d:])`), last);
  // Só o número do dia: o que vem depois do novo número segue na frase.
  s = swap(s, new RegExp(`\\bdia \\d{1,2}((?:/\\d{1,2}| de [a-z]+)?)${OOPS}(?:dia )?(\\d{1,2})(?![\\d:h/]| horas?| de )`), (m) => `dia ${m[2]}${m[1]}`);
  s = swap(s, new RegExp(`(?<![a-z\\d])${PART}${OOPS}(${PART})(?![a-z])`), last);
  return swap(s, new RegExp(`\\b(?:as )(?:\\d{1,2}(?::\\d\\d|h(?:\\d\\d)?)?),? ops?,? (?:as )?(\\d{1,2}(?::\\d\\d|h(?:\\d\\d)?)?)(?![a-z\\d:])`), (m, own) => `às ${last(m, own)}`);
}

export function sayWhen(line: string, now: Date): string {
  const p = flat(line);
  if (!/\s/.test(line.trim()) || AS_SAID.test(p) || ASKS.test(p)) return line;
  const today = toDateKey(now);
  let s = line.replace(/\s+/g, ' ').trim();
  if (/\b(?:combinei|agendei|me (?:chamou|convidou))\b/.test(p)) s = arranged(s);
  const told = isTold(flat(s), s);
  s = sayTime(corrected(s), told);
  if (!told) s = deadline(s, today);
  s = sayDay(s, today, told);
  if (told) return s;
  // "Estudar história à noite", sem dia, é hoje, se a noite ainda vem. O que se pratica sempre continua objetivo.
  const over = { manha: 12, tarde: 18, noite: 24 };
  if (!PRACTICE.test(flat(s)) && !/\b(?:tod[oa]s?|cada|sempre|objetivo|meta|habito|vez|vezes|seman\w+|mes|dias?|horas?|depois|antes|se|quando|parar|nao)\b|\d/.test(flat(s)) && !new RegExp(`(?<![a-z])(?:${DAY}|amanha|agora)(?![a-z])`).test(flat(s)))
    s = swap(s, /^((?:(?:eu )?(?:vou|preciso) )?[a-z]+[aei]r\b[^,.;\n]*?) ((?:de|a|pela) (manha|tarde|noite))$/, (m, own) => (now.getHours() < over[m[3] as keyof typeof over] ? `${own.slice(0, m[1]!.length)} hoje ${own.slice(own.length - m[2]!.length)}` : null));
  // "Amanhã depois do almoço tenho dentista": o nome vem primeiro, como em "dentista amanhã depois do almoço".
  s = swap(s, new RegExp(`^(${DAY},? )((?:depois|antes) d[aeo]s? [a-z]+),? ((?:eu )?(?:tenho|tem) (?!que )[^,.;\\d]+)$`), (m, own) => `${own.slice(0, m[1]!.length)}${own.slice(own.length - m[3]!.length)} ${own.slice(m[1]!.length, m[1]!.length + m[2]!.length)}`);
  return s.split('\n').map((l) => inList(asked(l))).join('\n');
}
