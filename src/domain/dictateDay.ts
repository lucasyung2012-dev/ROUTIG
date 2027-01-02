import { focusTalk } from './focusTalk';
import { flat, swap } from './swap';

/** O jeito de falar do dia a dia, passado para a forma que o "+" já entende. */
const HOURS: Record<string, number> = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11 };
const HOUR = `(?:\\d{1,2}|${Object.keys(HOURS).join('|')})`;
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DAY = '(?:hoje|amanha|depois de amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado|dia \\d{1,2})(?:-feira)?(?: que vem)?';
const WISH = '(?:vou|quero|preciso|irei|tenho que)';
const LONG = '(?:\\d{1,3}|uma?|duas|dez|quinze|vinte|trinta|quarenta|cinquenta|meia) (?:horas?|minutos?|min)(?: e meia)?|meia hora';
const DOING = '(?:estudar|jogar|treinar|ler|ver|assistir|trabalhar|programar|tocar|desenhar|aula|ficar|trabalho|curso|ensaio|treino)';
const two = (n: number) => String(n).padStart(2, '0');
const infinitive = (w: string) => w.replace(/(a|e|i)ndo$/i, '$1r');

export function everyday(input: string, now: Date): string {
  let s = focusTalk(input, now);

  /* ---------- O que não é para fazer ---------- */
  if (/^(?:eu )?nao sei (?:o )?que (?:eu )?(?:fazer|faco|faca)(?: (?:agora|hoje))?[.!?]?$/.test(flat(s))) return 'o que eu faço agora';
  if (/^(?:hoje )?(?:eu )?(?:nao )?vou fazer nada(?: hoje)?[.!]?$/.test(flat(s))) return '';
  // "Se der tempo eu vou tocar violão", "quando eu chegar em casa vou tomar banho": o que vale é a coisa a fazer.
  s = swap(s, new RegExp(`^(?:e |ai )?se (?:der|sobrar|eu tiver)(?: um)?(?: tempo)?,? (?:eu )?(?=${WISH} )`), () => '');
  s = swap(s, /,? se (?:der|sobrar)(?: um)?(?: tempo)?[.!]?$/, () => '');
  // "Se chover eu vou ver filme": a condição fica nas observações. "Se chover eu não vou": é um recado, e a academia fica.
  const cond = new RegExp(`^(se (?!${WISH}\\b|nao\\b)(?:(?!\\b(?:nao )?${WISH}\\b)[^,\\n])+?),? (?:eu )?((nao )?${WISH} .+)$`).exec(flat(s))
    // "Ver se o Pedro terminou": o "se" é do que se vai ver, e não uma condição.
    ?? new RegExp(`^(?:eu )?((nao )?${WISH} .+?(?<!\\b(?:ver|saber|perguntar|conferir|descobrir|olhar|checar|testar))),? (se (?:chover|nao chover|(?:fizer|estiver|tiver|tiver sol|puder|parar de|minha|meu|[oa]|eu) ?.*))$`).exec(flat(s));
  if (cond) {
    const first = /^se /.test(cond[0]);
    const cut = (part: string) => s.slice(flat(s).lastIndexOf(part), flat(s).lastIndexOf(part) + part.length);
    let why = cut(first ? cond[1]! : cond[3]!);
    let what = cut(first ? cond[2]! : cond[1]!);
    const no = first ? cond[3] : cond[2];
    if (no) {
      // "Não vou na academia, vou estudar em casa": a segunda parte é o que vai fazer.
      const then = /,?(?: e| mas)?(?: eu)? (?=(?:vou|quero) )/.exec(flat(what).slice(8));
      const rest = then ? `\n${why} ${what.slice(8 + then.index + then[0].length)}` : '';
      if (then) what = what.slice(0, 8 + then.index);
      return `anota: ${why}, ${what}${rest}`;
    }
    // O dia dito na condição é o dia da coisa.
    const day = new RegExp(` ${DAY}$`).exec(flat(why))?.[0];
    if (day) { what += why.slice(-day.length); why = why.slice(0, -day.length); }
    // Colado: "se eu acordar cedo" não é uma coisa a fazer. A observação separa de novo.
    return `${what} porque ${why.replace(/ /g, '_')}`;
  }
  s = swap(s, new RegExp(`^(?:quando|assim que|logo que) (?:(?!\\b${WISH}\\b)[^,\\n])+?,? (?:eu )?(?=${WISH} (?:me )?[a-z]+r\\b)`), () => '');
  s = swap(s, /^talvez (?:eu )?va (?=(?:n[oa]|pr[ao]|em|ao?) )/, () => 'vou ');
  s = swap(s, /^(?:eu )?(?:queria|quero) ((?:me )?[a-z]+[aei]r\b.*?) agora[.!]?$/, (m, own) => `agora vou ${own.slice(flat(own).indexOf(m[1]!), flat(own).indexOf(m[1]!) + m[1]!.length)}`);
  // "Dormi mal, acordei umas 3 vezes": não é hora de acordar.
  s = swap(s, /,?(?: e)?(?: eu)? acordei (?:umas )?(?:\d{1,2}|uma|duas|tres|quatro|cinco|varias|muitas) vez(?:es)?/, () => '');

  // "Foco. Violão. 40 minutos", "modo foco violão", "violão foco 1 hora": é um pedido só.
  s = swap(s, /^(?:modo |sessao de )(?=foco\b)/, () => '');
  // "Vai demorar 1h30", "leva 2 horas", "estudar 1 h e 30": é quanto dura, e não a que horas.
  const long = (h: string | undefined, m: string | undefined) => (h ? (HOURS[h] ?? Number(h)) * 60 : 0) + (m === 'meia' ? 30 : Number(m ?? 0));
  s = swap(s, /[,.]? (?:e |que )?(?:vai |deve |vou )?(?:demorar?|levar?|durar?)(?: (?:uns|umas|cerca de|mais ou menos))? (?:(\d{1,2}|uma|duas|tres) ?h(?:oras?)?(?: ?e ?)?(meia|\d{2})?(?: ?min(?:utos?)?)?|(\d{1,3}) ?min(?:utos?)?|(meia hora))(?![a-z\d:])/, (m) => ` por ${m[4] ? 30 : (m[3] ?? long(m[1], m[2]))} minutos`);
  s = swap(s, /(?<!\b(?:as|a|ate|das|umas)) ([1-3]) h e (\d{2}|meia)(?: ?min(?:utos?)?)?(?![a-z\d:])/, (m) => ` por ${long(m[1], m[2])} minutos`);
  // "Foco no Kumon e depois ler": o que vem depois é outra coisa.
  if (/^(?:[a-z]+ ){0,3}(?:foco|focar)\b/.test(flat(s))) s = swap(s, /[.,;]? (?:e )?(?:depois|em seguida|ai)(?: disso)? (?=[a-z])/, () => '\n');
  s = swap(s, /^(?:acabei|terminei) (?:tudo )?mais cedo[.,;]? (?:e |entao )?(?=adiant|antecip|pux)/, () => '');
  if (/^foco[.,:;]? /.test(flat(s)) && s.length < 80) s = s.replace(/^(foco)[.,:;]+ /i, '$1 ').replace(/[.,;] (?=(?:\d|uma?\b|duas\b|meia hora))/gi, ' ');
  if (/^(?:[a-z]+ ){0,3}(?:foco|focar)\b/.test(flat(s))) s = swap(s, /\b(uma|duas|tres|\d) horas? e meia\b/, (m) => `${(HOURS[m[1]!] ?? Number(m[1])) * 60 + 30} minutos`);
  s = swap(s, /^((?:[a-z]+ ){1,2})foco (?=(?:de |por )?(?:\d|uma? hora|duas horas|meia hora))/, (m, own) => (/\b(?:em|de|do|no|com|e|o|um|quero|vou|fiz|comecar|iniciar|ligar|colocar|botar|bota|coloca|liga|comeca|inicia|bora|vamos|pode)\b/.test(m[1]!) ? null : `foco ${own.slice(0, m[1]!.length)}`));

  /* ---------- Duas coisas ditas de uma vez ---------- */
  s = swap(s, /(?<=[a-z\d]),?(?: e)? (?:so falta|falta so|falta)(?: eu)? (?=(?:me )?[a-z]+[aei]r\b)/, () => '\npreciso ');
  s = swap(s, /^(?:hoje )?(?:so falta|falta so|falta)(?: eu)? (?=(?:me )?[a-z]+[aei]r\b)/, () => 'preciso ');
  s = swap(s, /^(?:hoje )?(?:so falta|falta so) (?=(?:[oa] )?[a-z]+$)/, () => 'preciso fazer ');
  // "De manhã eu fui na escola das 7 às 12": a hora já diz que é de manhã.
  s = swap(s, new RegExp(`^((?:${DAY} )?)de manha,? (?:eu )?(?=[a-z]+(?:ei|i|iz)\\b.*\\b(?:das|as) \\d)`), (m, own) => own.slice(0, m[1]!.length));
  // "De manhã eu estudei à tarde eu joguei e à noite eu vou ler"; o dia dito no começo vale para todas.
  const parts = new RegExp(`^(?:(${DAY}) )?(?:de manha|a tarde|a noite) `).exec(flat(s));
  if (parts) {
    const day = parts[1] ? `${s.slice(0, parts[1].length)} ` : '';
    s = swap(s, /(?<=[a-z\d]),?(?: e)? (?=(?:de manha|a tarde|a noite) (?:eu )?(?:me )?(?:vou|quero|preciso|[a-z]+(?:[aei]r|ei|i|iz)|ir)\b)/, (m) => (m.index < parts[0].length ? null : `\n${day}`));
  }
  // Cada linha é lida de novo; a que não ficou menor já está pronta.
  if (s.includes('\n')) return s.split('\n').map((l) => (l.length < input.length ? everyday(l, now) : l)).join('\n');
  // "De manhã eu estudei" → "eu estudei hoje de manhã": a parte do dia fica no fim, e não no nome.
  s = swap(s, new RegExp(`^((?:${DAY} )?)(de manha|(?:a|de) tarde|(?:a|de) noite),? ((?:eu )?(?:me )?(?:vou |quero |preciso |[a-z]*(?:[aei]r|ei|[a-z]i|iz)\\b)(?!.*(?:\\d|\\bas\\b|\\bdepois\\b|\\bmanha\\b|\\btarde\\b|\\bnoite\\b)).*)$`), (m, own) => {
    const rest = own.slice(own.length - m[3]!.length);
    const part = own.slice(m[1]!.length, m[1]!.length + m[2]!.length);
    const when = ` ${m[1] ? own.slice(0, m[1].length) : 'hoje '}${part.replace(/^de (?=t|n)/i, 'à ')}`;
    // "Ver filme e jogar": as duas são da mesma parte do dia.
    const all = new RegExp(`^(?:eu )?${WISH} `).test(m[3]!) ? rest.split(/,? e (?=[a-z]+[aei]r )|,? e (?=[a-z]+[aei]r$)/i) : [rest];
    return all.map((x) => x + when).join('\n');
  });
  // "Dia 1 de janeiro eu vou viajar": o "eu" no meio não começa outra coisa.
  s = swap(s, new RegExp(`^((?:${DAY}|dia \\d{1,2} de [a-z]+|semana que vem)) eu (?=${WISH} )`), (m, own) => `${own.slice(0, m[1]!.length)} `);
  s = swap(s, /^(vespera d[eo] (?:natal|ano[- ]novo|reveillon)(?: (?:hoje|amanha))?) a noite\b/, (m, own) => `${own.slice(0, m[1]!.length)} às 20h`);
  // "Às 5 eu vou sair e às 7 eu volto".
  s = swap(s, new RegExp(`(?<=^| )(as ${HOUR}(?::\\d\\d|h)?(?: e meia)?) eu volto\\b`), (m, own) => `${own.slice(0, m[1]!.length)} vou voltar`);
  s = swap(s, new RegExp(`^(as ${HOUR}(?::\\d\\d|h)?(?: e meia)? (?:eu )?vou .+?),? e (?=as ${HOUR}(?::\\d\\d|h)?(?: e meia)? (?:eu )?vou )`), (m, own) => `${own.slice(0, m[1]!.length)}\n`);
  // "Amanhã quero acordar às 7 e correr".
  s = swap(s, new RegExp(`^((?:${DAY} )?)((?:eu )?(?:${WISH} )?acordar (?:as )?${HOUR}(?::\\d\\d|h)?(?: e meia)?) e (?=[a-z]+[aei]r\\b)`), (m, own) => `${own.slice(0, m[1]!.length + m[2]!.length)}\n${own.slice(0, m[1]!.length)}`);
  // "Estudar 1 hora de alemão 30 minutos de mandarim e ler 20 páginas".
  s = swap(s, new RegExp(`\\b(estudar|estudei) (?:por )?(${LONG}) de ([a-z]+)(?:,| e)? (${LONG}) de ([a-z]+)(?: e|,)?(?= |$)`), (m, own) => {
    const p = flat(own);
    const a = p.indexOf(` ${m[3]} `) < 0 ? m[3]! : own.slice(p.indexOf(` de ${m[3]!}`) + 4, p.indexOf(` de ${m[3]!}`) + 4 + m[3]!.length);
    const b = own.slice(p.lastIndexOf(m[5]!), p.lastIndexOf(m[5]!) + m[5]!.length);
    const day = m[1] === 'estudar' && m.index === 0 ? 'hoje ' : '';
    return `${day}${m[1]} ${a} por ${m[2]}\n${day}${m[1]} ${b} por ${m[4]}\n`;
  });
  s = swap(s, new RegExp(`\\b(estudei|estudar) ([a-z]+) por (${LONG})(?:,| e)?(?: depois)? ([a-z]+) por (?=${LONG})`), (m, own) => `${own.slice(0, `${m[1]} ${m[2]} por ${m[3]}`.length)}\n${m[1]} ${own.slice(flat(own).lastIndexOf(m[4]!), flat(own).lastIndexOf(m[4]!) + m[4]!.length)} por `);
  // "Almocei às 13h e dormi até as 3" é um cochilo, e não a noite.
  s = swap(s, new RegExp(`(?<=\\balmocei\\b.*?),?(?: e)?(?: depois)?(?: eu)? dormi ate (?:as )?(${HOUR})(?:h| horas?)?$`), (m) => `\ncochilei até as ${(HOURS[m[1]!] ?? Number(m[1])) % 12 + 12}h`);

  /* ---------- Férias, hábitos e metas ---------- */
  s = swap(s, /^(?:n[ao]s? (?:minhas )?|durante as )ferias,? (?:eu )?quero (.+)$/, (m, own) => {
    const all = own.slice(own.length - m[1]!.length);
    const cuts = [...m[1]!.matchAll(/(?:,| e)? (?=(?:ler|aprender|tocar|ir|estudar|fazer|treinar|terminar|programar|desenhar|jogar|viajar|correr) )/g)].filter((c) => c.index > 3 && !/\b(?:a|para|pra|de)$/.test(m[1]!.slice(0, c.index)));
    let from = 0;
    const list: string[] = [];
    for (const c of cuts) { list.push(all.slice(from, c.index)); from = c.index + c[0].length; }
    return [...list, all.slice(from)].map((x) => `objetivo ${x.trim()} até o fim das férias`).join('\n');
  });
  // "Parar de roer unha", "não comer doce durante a semana": é de todo dia.
  if (!/\b(?:hoje|amanha|ontem|agora|as \d|dia \d)\b/.test(flat(s)) && /^(?:parar de [a-z]|nao (?:comer|beber|tomar|mexer|usar|jogar|gastar|roer|brigar|gritar|xingar|dormir tarde|ficar|ver|fumar|atrasar|reclamar)\b)/.test(flat(s)))
    s = `hábito ${s}`.replace(/,? (?:durante a semana|nos dias de semana)$/i, ' de segunda a sexta');
  s = swap(s, /^(?:eu )?(?:quero|preciso) (?=(?:parar de|usar menos|beber mais|tomar mais|comer mais|comer menos|dormir mais|gastar menos|dormir (?:\d{1,2}|sete|oito|nove) horas)(?: |$))/, () => 'hábito ');
  s = swap(s, /^(habito dormir (?:\d{1,2}|sete|oito|nove) horas) (?:por (?:dia|noite)|tod[oa]s? (?:os? )?(?:as )?(?:dias?|noites?))$/, (m, own) => own.slice(0, m[1]!.length));
  s = swap(s, /^((?:eu )?nao quero mais) (?:o |ter o )?habito de /, (m, own) => `${own.slice(0, m[1]!.length)} `);

  /* ---------- Dia e hora ---------- */
  // "Estudar pra prova de ciências que é na sexta": estuda até lá.
  s = swap(s, new RegExp(`\\b(estudar (?:pra|para)(?: a)? prova(?: d[aeo] [a-z]+)?),? que (?:e|vai ser) (?:n[oa] )?(?=${DAY})`), (m, own) => `${own.slice(0, m[1]!.length)} até `);
  // "A viagem é do dia 2 ao 9", "o aniversário é 3 de maio": o "é" não é do nome.
  s = swap(s, /(?<=[a-z]) (e) (?=(?:do )?dia \d|\d{1,2} de [a-z]|(?:n[oa] )?(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha)\b)/, (_, own) => (/é/i.test(own) ? ' ' : null));
  s = swap(s, /^[oa] (?=(?:viagem|festa|prova|reuniao|consulta|aula|excursao|formatura)\b(?!.*\b(?:mudou|passou|durou|foi|cancel|desmarc)))/, () => '');
  s = swap(s, /\b(?:n?o )?mes que vem\b(?! dia)/, () => `dia 1 de ${MONTHS[(now.getMonth() + 1) % 12]}`);
  s = swap(s, /\beu comeco (?=(?:n?[ao]s?|pr[ao]) )/, () => 'vou começar ');
  s = swap(s, new RegExp(`((?:^| )as ${HOUR}(?::\\d\\d|h)?(?: e meia)?) eu (?=${WISH} )`), (m, own) => `${own.slice(0, m[1]!.length)} `);
  s = swap(s, /\bficar ([a-z]+(?:ando|endo|indo))\b/, (_, own) => infinitive(own.slice(own.indexOf(' ') + 1)));
  // "Jogar até as 6", "aula até as 5": é a hora que acaba, e não a que começa.
  s = swap(s, new RegExp(`^((?:(${DAY}) )?(?:agora )?(?:eu )?(?:(?:vou|quero|preciso|tenho|tem) )?${DOING}\\b(?:(?!\\b(?:d[ao]s? (?=\\d|uma|duas|mei[oa])|as\\b|depois\\b|e\\b))[^,\\n])*?) ate (?:as )?(${HOUR})(?:h| horas?)?(?: e (meia))?(?: da (manha|tarde|noite))?$`), (m, own) => {
    // "Ler capítulo três até cinco" conta capítulos, não horas.
    if (!/ ate as /.test(m[0]) && /\b(?:capitulo|pagina|fase|nivel|episodio|edicao|volume|licao|exercicio|questao)s? \S+$/.test(m[1]!)) return null;
    const h = HOURS[m[3]!] ?? Number(m[3]);
    const min = m[4] ? 30 : 0;
    // O dia pode vir depois do nome: "estudar história amanhã até as 6".
    const day = m[2] ?? new RegExp(`\\b${DAY}`).exec(m[1]!)?.[0];
    const here = !day || day === 'hoje';
    const clock = now.getHours() * 60 + now.getMinutes();
    let end = h * 60 + min;
    if (h < 12 && m[5] !== 'manha' && (m[5] ? true : here ? end <= clock : h < 8)) end += 720;
    if (end >= 1440 || (here && end <= clock)) return null;
    const start = here ? clock : end - 60;
    return `${own.slice(0, m[1]!.length)} das ${Math.floor(start / 60)}:${two(start % 60)} às ${Math.floor(end / 60)}:${two(end % 60)}`;
  });
  s = swap(s, /\b(to|tou|estou) n[oa] (?:onibus|carro|metro|uber|trem)(?= indo )/, (m, own) => own.slice(0, m[1]!.length));

  /* ---------- Dinheiro, treino e palavra trocada ---------- */
  s = swap(s, /\bcomprei (.+?) de (\d+(?:,\d\d)?) reais(?: n[oa] [a-z ]+)?$/, (m, own) => `${own.slice(0, 'comprei '.length + m[1]!.length)} por ${m[2]} reais`);
  s = swap(s, /(\bme deu \d+(?:,\d\d)? reais) (?:de (?:natal|aniversario|presente|pascoa)|no meu aniversario)$/, (m, own) => own.slice(0, m[1]!.length));
  s = swap(s, /(\d x ?\d{1,3}|\d+ de \d+)( com)? (\d+) ?(kg|quilos)( e [a-z ]+?) (\d) de (\d{1,3}) com (\d+)(?! ?(?:kg|quilos|reais|\d))/, (m, own) => `${own.slice(0, m[1]!.length)} com ${m[3]} kg${m[5]} ${m[6]} de ${m[7]} com ${m[8]} kg`);
  s = swap(s, /\b(n?o) (?:come ao|com ao|comeao|come on)(?=$|[,.]| (?:as|hoje|amanha|e|depois)\b)/, (m) => `${m[1]} Kumon`);
  return s.trim();
}
