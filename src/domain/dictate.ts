import { wordsToNumber } from './heard';
import { keepDay } from './daySaid';
import { everyday } from './dictateDay';
import { flat, swap } from './swap';
import { sayTold } from './sayTold';
import { sayWhat } from './sayWhat';
import { sayWhen } from './sayWhen';
import { tidySpeech } from './tidySpeech';

/**
 * O que o ditado do celular escreve errado: ponto final no meio da ideia, número e hora por extenso, "né" e "tipo",
 * palavra parecida no lugar da certa ("fiz com mão" é Kumon). Aqui o texto é consertado antes de ser entendido.
 */
/** Nota, frase e lista ficam como foram ditas. */
const AS_SAID = /^\s*(?:anot|nota\b|nova nota|frase\b|ideia\b|(?:tive )?uma ideia|lista\b|take a note|note\b)/;
const H: Record<string, number> = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const HOUR = Object.keys(H).join('|');
const MIN = '(?:vinte e cinco|trinta e cinco|quarenta e cinco|cinquenta e cinco|cinco|dez|quinze|vinte|trinta|quarenta|cinquenta)';
const NUM = '(?:\\d+|(?:um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzentos|trezentos|quatrocentos|quinhentos|mil)(?: e (?:um|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem))*)';
const PART = '(?:manha|tarde|noite|madrugada)';
const val = (w: string) => Number(w) || wordsToNumber(w);
const two = (n: number) => String(n).padStart(2, '0');
const DAY = '(?:hoje|amanha|depois de amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado|dia \\d{1,2}(?:/\\d{1,2})?)(?:-feira)?(?: que vem)?';

/** Coisas que se quer fazer: ditadas em fila, sem vírgula, cada uma começa num destes verbos. */
const DO = 'fazer|estudar|tocar|ler|ir|jogar|lavar|arrumar|tomar|treinar|escrever|comprar|assistir|terminar|limpar|praticar|correr|almocar|jantar|dormir|desenhar|programar|ligar|organizar|revisar|passear|cozinhar|acordar|sair|escovar|ver|beber|comer|mandar|pagar|levar|buscar|pegar|guardar|dobrar|varrer|regar|descansar|meditar|caminhar|nadar|malhar|montar|gravar|editar|trocar|visitar|brincar|devolver|entregar|lanchar|escutar|ouvir|cantar|pintar|alongar|preparar|dar|aprender|responder|imprimir|carregar';
/** Antes destas palavras a ação ainda é a mesma: "para estudar", "vou ler". */
const HOLD = /(?:^|[\s,.])(?:quero|vou|vai|ia|preciso|posso|consigo|conseguir|tentar|comecar|voltar|poder|deixar|do|no|para|pra|pro|de|a|que|e|ou|depois|sem|por|nao|me|ate|antes|ir|vamos|so|tambem|ja|agora|hoje|amanha|\d)[\s,]*$/;

/** "Estudar alemão fazer Kumon ir na academia" → uma por linha. */
function queue(s: string, again: string): string {
  const p = flat(s);
  const cuts = [...p.matchAll(new RegExp(` (?:e (?:depois )?)?(?=(?:${DO}) |(?:dormir|almocar|jantar|lanchar|descansar|treinar|meditar)$)`, 'g'))].map((m) => ({ at: m.index, end: m.index + m[0].length })).filter(({ at }) => !HOLD.test(p.slice(0, at)) && new RegExp(`\\b(?:${DO}) `).test(p.slice(0, at)) && !/(?:^| )(?:ir|sair|passar) (?:(?!\b(?:e|depois)\b).)*$/.test(p.slice(0, at) + (/^ (?:comprar|ler|assistir|jantar|almocar|ver|buscar|pegar|comer|visitar|levar|devolver|entregar|brincar|nadar)/.test(p.slice(at)) ? '' : ' e ')));
  if (!cuts.length) return s;
  const out = cuts.reduceRight((all, c) => all.slice(0, c.at) + again + all.slice(c.end), s);
  // Dito em fila é para fazer agora, e não um objetivo novo.
  return new RegExp(`^(?:${DO}) `).test(p) && again.length > 1 ? `agora ${out}` : out;
}

const SCORE = '(?:\\d{1,3}(?:[.,]\\d{1,2})?|zero|um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)(?: e mei[oa])?(?: de \\d{1,3}| pontos)?';
/** "Minha nota de história foi 8", "nota 8 em história", "recebi a prova de inglês e tirei 9": tudo é "tirei". */
function grades(input: string): string {
  let s = input;
  const when = '((?:hoje |ontem )?)';
  const tail = '[.!]?$';
  s = swap(s, new RegExp(`^${when}(?:a |minha )?nota (?:(?:de|em|na prova de|da prova de) )([a-z ]+?) (?:foi|deu|e|ficou) (${SCORE})${tail}`), (m, own) => `${m[1]}tirei ${m[3]} em ${own.slice(own.toLowerCase().indexOf(' ', own.toLowerCase().indexOf('nota') + 5) + 1).split(/ (?:foi|deu|é|ficou) /i)[0]}`);
  s = swap(s, new RegExp(`^${when}nota (${SCORE}) (?=(?:em|n[ao]) )`), (m) => `${m[1]}tirei ${m[2]} `);
  s = swap(s, new RegExp(`^${when}(?:recebi|chegou|peguei|saiu|veio) (?:a |o )?(prova|trabalho|nota|teste|redacao)( [a-z ]+?)?,? (?:e )?(?:eu )?(?:tirei|fiquei com|foi) (${SCORE})${tail}`), (m, own) => {
    const at = flat(own).indexOf(m[2]!) + m[2]!.length;
    const of = own.slice(at, at + (m[3]?.length ?? 0)).trim();
    return m[2] === 'nota' ? (of ? `${m[1]}tirei ${m[4]} em ${of.replace(/^(?:de|da|do|em) /i, '')}` : null) : `${m[1]}tirei ${m[4]} n${/^(?:prova|redacao)$/.test(m[2]!) ? 'a' : 'o'} ${own.slice(at - m[2]!.length, at)}${of ? ` ${of}` : ''}`;
  });
  // "Tirei 9 em matemática e 8 em português": são duas notas.
  if (/\btirei /.test(flat(s))) s = swap(s, new RegExp(`(?:,| e) (?=${SCORE} (?:em|n[ao]) [a-z])`), () => '\ntirei ');
  return s;
}

/** Coisas de mercado de uma palavra só. */
const FOOD = '(?:pao|paes|leite|ovos?|arroz|feijao|macarrao|carne|frango|queijo|presunto|manteiga|cafe|acucar|sal|oleo|agua|suco|refrigerante|banana|maca|uva|laranja|limao|tomate|alface|cebola|alho|batata|cenoura|iogurte|biscoito|bolacha|chocolate|sorvete|sabao|detergente|shampoo|sabonete|pizza|farinha|requeijao|cereal|granola|peixe|frutas|verduras)';

/** O ditado do iPhone troca letras no "irei" e no "vou". */
const misheard = (text: string): string => {
  // "Vó" com acento é a avó.
  // "À 1 da tarde" se lê como "às 13h".
  text = text.replace(/(^|[\s,.;])à (?=\d|uma(?![\p{L}]))/giu, (_, b: string) => `${b}às `);
  // "Das 8 e 55 às 9 e 5": os minutos ditos com "e".
  text = swap(text, /(?<!entre )\b((?:as|das?|ate|pelas|umas|do) )([01]?\d|2[0-3]) e (5|[0-5]\d)(?![\d:]|[.,]\d|h| ?(?:minutos?|min|reais|real|conto|%|paginas?|capitulos?|exercicios?|vezes|anos|pessoas)\b)/, (m, own) => `${own.slice(0, m[1]!.length)}${m[2]}:${m[3]!.padStart(2, '0')}`);
  // "Depois das 9:10 até 9:40 fiz lição": o "depois" só liga; a hora é da lição.
  text = swap(text, /(^|[a-z0-9](?= )|[,.;\n]) ?(?:(?:e|ai|dai) )*(?:ai |dai )?depois (?!de amanha)(?=d(?:as?|o|e) \S+(?: da (?:manha|tarde|noite)| e meia)? (?:ate as|ate|as|a) \S+(?: da (?:manha|tarde|noite)| e meia)?,? (?:(?:eu|nos|a gente|ja|me) )*(?:vou|quero|irei|preciso|tenho|fui|fiz|li|vi|comi|[a-z]{3,}ei|[a-z]{3,}amos)\b)/, (m, own) => (m[1] ? `${own.slice(0, m[1].length)}${/[a-z0-9]/.test(m[1]) ? '. ' : ' '}` : ''));
  let s = swap(text, /\bvo(?= (?!por\b)[a-z]+r\b)/, (_, own) => (/ó/i.test(own) ? own : 'vou'));
  // "Tô com fome, vou jantar": a tarefa é jantar.
  s = swap(s, /^(?:eu )?(?:to|estou) com [a-z]+,? (?=(?:eu )?(?:vou|preciso|quero) )/, () => '');
  // "…hoje eu ainda quero também estudar": começa outra coisa, e "ainda" e "também" não são do nome.
  // "Às 8h55 eu vou…": a hora na frente é dessa coisa, e não da anterior.
  const T = `(?:\\d{1,2}(?::\\d\\d|h(?:\\d\\d)?)?|${HOUR})(?: e (?:meia|${MIN}))?(?: da ${PART})?`;
  const alone = new RegExp(`(?:^|[,.;\\n] ?| (?=(?:e|ai|dai|depois) ))(?:(?:e|ai|dai|depois|entao|hoje|amanha) )*(?:(?:as|das?|do|de|ate|pelas|umas|desde|a) )+${T}(?: (?:as|ate|ate as|a) ${T})?$`);
  const onlyTime = (before: string) => alone.test(before);
  s = swap(s, /(?<=[a-z0-9]) (?:e )?(?:(?:hoje|agora) )?eu (?:(?:ainda|tambem) )*(quero|vou|irei|preciso|tenho que)(?: (?:ainda|tambem))*(?= [a-z]+r\b)/, (m) => (/(?:^|[\s,.;])(?:que|se|quando|porque|onde|como|hoje|amanha|ontem|agora|depois|ai|entao|domingo|segunda|terca|quarta|quinta|sexta|sabado|feira|tambem|ainda|mas|so)$/.test(flat(s).slice(0, m.index)) || onlyTime(flat(s).slice(0, m.index)) || /(?:^|[\s,.;])(?:de )?\d{1,2}\/\d{1,2} (?:a|ate) \d{1,2}\/\d{1,2}$/.test(flat(s).slice(0, m.index)) ? null : ` depois ${m[1]}`));
  s = swap(s, /\b(?:ainda|tambem) (quero|vou|irei|preciso|tenho que)(?= )/, (m) => m[1]!);
  s = swap(s, /\b(quero|vou|irei|preciso|tenho que) (?:(?:ainda|tambem) )+(?=[a-z]+r\b)/, (m) => `${m[1]} `);
  s = swap(s, /\b(?:psicina|picina|pscina|piscna)(s?)\b/, (m) => `piscina${m[1]}`);
  s = swap(s, /\b(?:irie|iriei|irey|irrei|hirei|ireii)(?= [a-z]+r\b)/, () => 'irei');
  s = swap(s, /\b(?:depois|e|ai) iria(?= [a-z]+r\b)/, (m) => m[0].replace('iria', 'irei'));
  return swap(s, /^(?:(?:amanha|hoje) )?(?:eu )?iria (?=(?:n[ao]|pr[ao]|para|ao?) )/, (_, own) => own.slice(0, -5) + 'ir ');
};

function line(input: string, now: Date): string {
  const g = grades(input);
  if (g.includes('\n')) return g.split('\n').map((l) => line(l, now)).join('\n');
  input = g.replace(/^\s*anota[çc][ãa]o[:,]? (?=\S)/i, 'anota ');
  if (!input.trim() || AS_SAID.test(flat(input))) return input;
  let s = everyday(input.replace(/\s+/g, ' ').trim(), now);
  if (s.includes('\n')) return s.split('\n').map((l) => line(l, now)).join('\n');
  s = misheard(s);
  // Ponto depois de palavra que pede continuação ("eu quero. Estudar") é pausa para respirar.
  s = swap(s, /\b(quero|vou|preciso|tenho|que|de|do|da|com|no|na|para|pra|pro|e|um|uma|as|ate|depois)[.,] +(?=[a-z])/, (m, own) => `${own.slice(0, m[1]!.length)} `);
  s = s.replace(/([.!?]) +E (?=[a-zà-ú])/g, '$1 ');
  // "Quero estudar alemão. Fazer Kumon. Ir na academia": são três coisas da mesma vontade.
  if (new RegExp(`\\b(?:quero|vou|preciso) |^(?:${DAY} )?(?:${DO}) `).test(flat(s)) && !/\b(?:se|quando|porque|gastei|fui|fiz)\b/.test(flat(s))) {
    const day = new RegExp(`^(${DAY}) `).exec(flat(s))?.[1];
    const again = () => `\n${day ? `${s.slice(0, day.length)} ` : /\btod[oa]s? |\bpor (?:dia|semana)\b/.test(flat(s)) ? '' : 'agora '}`;
    s = swap(s, /[.;] +(?=(?:me )?[a-z]*[aeio]r\b)/, again);
    // Sem pontuação nenhuma: "estudar alemão fazer Kumon ir na academia".
    if (!/,/.test(s)) s = queue(s, again());
    // Cada uma volta para o começo, já sozinha.
    if (s.includes('\n')) return s.split('\n').map((l) => line(l, now)).join('\n');
  }
  s = swap(s, /^(urgente|importante) (?=[a-z]+[aeio]r\b)/, (_, own) => `${own.trimEnd()}: `);
  s = s.replace(/^(?:ah+|hum+|[ée]+|ent[ãa]o|tipo|bom|assim)[\s,]+(?=(?:eu|ent[ãa]o|esqueci|que|amanh[ãa]|hoje|ontem|tipo|quero|vou|tenho|fui|fiz)\b)/i, '');
  // "Ontem eu esqueci de marcar que eu li": o que importa é que leu.
  s = swap(s, /^((?:ontem|hoje|anteontem) )?(?:eu )?(?:me )?esqueci[, ]+de (?:marcar|colocar|anotar|por|botar|adicionar|falar|dizer) (?:aqui )?(?:que )?(?:eu )?(?=[a-z]+i\b)/, (m, own) => `${own.slice(0, m[1]?.length ?? 0)}eu `);
  // "Eu ia na academia mas não fui": não foi.
  s = swap(s, /^(?:hoje )?(?:eu )?(?:ia|iria|queria ir|era pra eu ir|era para eu ir) (?:ir )?((?:n[ao]|ao?|pr[ao]) .+?),? (?:mas|so que|e)(?: (?:eu|ai))? (?:nao (?:fui|deu|consegui|rolou)|acabei nao indo|desisti)(?: ir)?[.!]?$/, (m, own) => `não fui ${own.slice(flat(own).indexOf(m[1]!), flat(own).indexOf(m[1]!) + m[1]!.length)}`);
  // "Comprar pão leite e ovo": o ditado não põe vírgula.
  s = swap(s, new RegExp(`^((?:(?:preciso|quero|vou|tenho que) )?comprar )(${FOOD}(?: ${FOOD})+(?: e ${FOOD}))$`), (m, own) => own.slice(0, m[1]!.length) + own.slice(m[1]!.length).replace(/ (?!e )/g, ', ').replace(' e, ', ' e '));
  s = s.replace(/^(?:ah+[\s,]+)?(?:eu )?esqueci[\s,]+(?:de (?:falar|dizer|marcar|colocar)[\s,]+)?(?:que )?(?=(?:ontem|hoje|anteontem|eu)\b)/i, '');
  s = s.replace(/\b(quero|vou|preciso) [ée] (?=[a-zà-ú]+r\b)/gi, '$1 ').replace(/(?<![a-zà-ú])tipo[\s,]+(?=(?:umas?|uns|[àa]s|l[áa] pelas)(?![a-zà-ú]))/gi, '').replace(/(?<![a-zà-ú-])(?:h[ãa]|ahn|[ée]{2,}|hmm+)(?![a-zà-ú-])[\s,]*/gi, '');
  const clock = `${now.getHours()}:${two(now.getMinutes())}`;
  // "Acabei de acordar", "acordei agora": é a hora de agora. Os outros "acabei de…" ganham a hora em dayTalk.
  s = swap(s, /\bacabei(?: agora)? de (?:acordar|dormir|levantar)\b(?: agora)?/, () => 'acordei agora');
  s = swap(s, new RegExp(`\\bacordei agora(?: pouco| ha pouco)?(?:,? (?:sao|as|ja sao) (${HOUR}|\\d{1,2})(?: e (meia|${MIN}))?)?(?![a-z\\d:])`), (m) => `acordei às ${m[1] ? `${H[m[1]] ?? m[1]}:${two(!m[2] ? 0 : m[2] === 'meia' ? 30 : val(m[2]))}` : clock}`);
  s = s.replace(/\s+agora (?:h[áa] )?pou(?:co|quinho)\b/gi, ' há pouco');
  if (now.getHours() >= 20 || now.getHours() < 5) s = swap(s, /^(?:eu )?(?:ja )?(?:vou|(?:to|estou) indo) dormir(?: agora| ja)?[.!]?$/, () => `fui dormir às ${clock}`);
  s = swap(s, /^acorda (?=as? )/, () => 'acordar ');
  s = swap(s, new RegExp(`^(me (?:lembr|avis)[a-z]*) (?:em|dentro de) (${NUM}) (?=min|hora)`), (m) => `${m[1]} daqui a ${val(m[2]!)} `);
  // "Hoje à noite tem jantar às oito": a noite é da hora, e não do nome.
  s = swap(s, new RegExp(`(?<=^|^${DAY} )(?:a|de) (noite|tarde) (?:(?:eu )?tem |tenho |vai ter )?((?:(?!\\b(?:depois|manha)\\b)[^,.])*?(?:as|umas|la pelas) (?:${HOUR}|\\d{1,2}(?::\\d\\d|h)?)(?: e (?:meia|${MIN}))?)$`), (m, own) => `${own.slice(own.length - m[2]!.length)} da ${m[1]}`);
  // Um tempo para cada coisa: "alemão por meia hora e chinês por vinte minutos".
  s = swap(s, /^((?:eu )?(?:hoje |ontem )?)([a-z]{2,}ei|fiz|li) ([a-z ]+? por [^,]+? (?:minutos?|horas?|hora)) e (?!eu |[a-z]+(?:ei|i) )([a-z ]+? por )/, (m, own) => `${own.slice(0, own.length - m[4]!.length)}${m[2]} ${own.slice(own.length - m[4]!.length)}`);
  // "Prova de física na quarta e de química na sexta".
  s = swap(s, new RegExp(`\\b(prova|trabalho|aula|licao) (de [a-z]+ (?:n[ao] )?${DAY}) e (?=de [a-z]+ (?:n[ao] )?${DAY})`), (m, own) => `${own}${own.slice(0, m[1]!.length)} `);
  s = swap(s, /\b(licao|dever|trabalho)( .+?)[,.]? falta (?:(?:so|ainda) )?([ao] )(?=d[eao])/, (m, own) => `${own.slice(0, m[1]!.length + m[2]!.length)}\npreciso fazer ${m[3]}${own.slice(0, m[1]!.length)} `);
  s = swap(s, new RegExp(`\\b(tirei) (${NUM})(?: (e meio|e meia))?(?= )`), (m) => `tirei ${val(m[2]!)}${m[3] ? ',5' : ''}`);
  s = swap(s, /(?:,| e)(?: eu)? (?=fiz [a-z ]{3,30} \d{1,2} ?x ?\d{1,3}\b)/, () => '\n');
  if (s.includes('\n')) return s.split('\n').map((l) => line(l, now)).join('\n');
  // Kumon não está no dicionário do ditado.
  s = swap(s, /\b(fazer|fiz|faco|fazendo|terminar|terminei|tenho|tem|aula de|licao de|dever de|o|do|no) (?:com mao|comum|com um|cumon|kumom|kumon|comun|cu mon|commun)(?=$|[,.!]| (?:hoje|amanha|ontem|tod[oa]s?|as|de (?:manha|tarde|noite)|e|depois|agora|ai|antes|por|as \d|\d)\b)/, (m, own) => (/com um$/.test(m[0]) && !/^(?:faz|fiz|faco)/.test(m[0]) ? null : `${own.slice(0, m[1]!.length)} Kumon`));
  // "Tenho que ir" é "vou ir": o "que" sobrava no nome.
  s = swap(s, /(?<!\bque |\bque eu )\b(?:eu )?(?:tenho|tinha|temos|tem) (?:que|de) (?=(?:me |te )?[a-z]*[aeio]r\b)/, () => 'preciso ');
  s = swap(s, new RegExp(`\\b(${DAY}) (?:eu|a gente) (?:vou|vai) (?=(?:n[oa]s?|ao?s?|pr[oa]s?|para)\\b)`), (m, own) => `${own.slice(0, m[1]!.length)} ir `);
  s = swap(s, new RegExp(`\\b(${DAY}) (?:eu|a gente) (?:quero|vou|vai|preciso) (?=(?:me |te )?[a-z]+[aeio]r\\b)`), (m, own) => `${own.slice(0, m[1]!.length)} `);

  // "Meio-dia e dez até duas": começo e fim.
  s = swap(s, new RegExp(`\\b(?:ao |das? |as |do )?(mei[oa])[- ](dia|noite)(?: e (meia|${MIN}))?(?: (?:ate|as) (?:as )?(${HOUR}|\\d{1,2})(?: e (meia|${MIN}))?(?: da ${PART})?)?(?![a-z\\d:])`), (m) => {
    if (!m[3] && !m[4]) return null;
    const min = (w: string | undefined) => (!w ? 0 : w === 'meia' ? 30 : val(w));
    const from = `${m[2] === 'dia' ? 12 : 0}:${two(min(m[3]))}`;
    if (!m[4]) return `às ${from}`;
    const h = H[m[4]] ?? Number(m[4]);
    return `das ${from} às ${m[2] === 'dia' && h < 12 ? h + 12 : h}:${two(min(m[5]))}`;
  });
  // "Uma hora e quinze": é duração quando não vem depois de "às".
  s = swap(s, new RegExp(`(?<!\\b(?:as|das|ate|umas|pelas|a|la|as \\d{1,2}) )\\b(?:por |durante )?(${HOUR}|\\d{1,2}) horas? e (${MIN}|[1-5]\\d)(?: minutos)?(?=$|[,.]| (?:hoje|amanha|ontem|e|de|depois)\\b)`), (m) => `por ${(H[m[1]!] ?? Number(m[1])) * 60 + val(m[2]!)} minutos`);
  // "Às duas horas e quinze": 2:15.
  s = swap(s, new RegExp(`\\bas (${HOUR}|\\d{1,2}) horas? e (${MIN}|[1-5]\\d)(?: minutos)?(?=$|[,.]| )`), (m) => `às ${H[m[1]!] ?? m[1]}:${two(/^\d/.test(m[2]!) ? Number(m[2]) : val(m[2]!))}`);
  s = swap(s, /^antes de dormir,? (?:(?:eu )?(?:vou|quero) )?((?:me )?[a-z]{2,}r\b(?:(?! e )[^,])*?)[.!]?$/, (m, own) => `${own.slice(m[0].indexOf(m[1]!), m[0].indexOf(m[1]!) + m[1]!.length)} antes de dormir`);
  // "Depois da academia tomar banho e jantar": a vírgula que o ditado não pôs.
  s = swap(s, /^((?:hoje |amanha )?(?:depois|antes) d[aeo]s? [a-z]+) (?=(?:me )?[a-z]{2,}[aei]r\b)/, (_, own) => `${own.trimEnd()}, `);
  // "Minha mãe pediu pra eu lavar a louça": é lavar a louça.
  s = swap(s, /^(?:(?:a |o )?(?:minha|meu) )?(?:mae|pai|avo|irmao|irma|tia|tio|professora?|treinador) (?:me )?(?:pediu|mandou|falou|disse) (?:(?:pra|para) )?(?:eu |mim )?(?=[a-z]+[aei]r\b)/, () => 'preciso ');
  s = swap(s, /^(?:eu )?(?:to|estou) de m[au][lu] humor\b/, () => 'tô irritado');
  // "Comprei pão, gastei doze reais", "fui no cinema e gastei trinta": o nome do gasto é o que veio antes.
  s = swap(s, new RegExp(`\\b(comprei [a-z ]{2,30}?),? (?:e )?gastei (${NUM}(?:,\\d\\d)?) reais(?=$|[.,])`), (m, own) => `${own.slice(0, m[1]!.length)} por ${/^\d/.test(m[2]!) ? m[2] : val(m[2]!)} reais`);
  s = swap(s, new RegExp(`\\bfui (n[oa]|ao?) ([a-z]+),? (?:e )?gastei (${NUM}(?:,\\d\\d)?) reais$`), (m, own) => `${own.slice(0, `fui ${m[1]} ${m[2]}`.length)} e gastei ${/^\d/.test(m[3]!) ? m[3] : val(m[3]!)} reais ${/^a/.test(m[1]!) ? (m[1] === 'a' ? 'na' : 'no') : m[1]} ${own.slice(`fui ${m[1]} `.length, `fui ${m[1]} ${m[2]}`.length)}`);
  // "Tô no capítulo 8": já leu até o 7. Na página, é até onde leu.
  s = swap(s, /^(?:eu )?(?:to|estou|parei) n[oa] (capitulo|pagina) (\d+|[a-z]+) (?=d[aeo] )/, (m) => {
    const n = /^\d/.test(m[2]!) ? Number(m[2]) : val(m[2]!);
    return !n || (m[1] === 'capitulo' && n < 2) ? null : m[1] === 'pagina' ? `li até a página ${n} ` : `li até o capítulo ${n - 1} `;
  });
  // "Estudar alemão duas horas e meia": é quanto tempo, e não às 14:30.
  s = swap(s, new RegExp(`\\b((?:estud|treinei|treinar|trein|toqu|toc|jogu|jog|program|pratic|trabalh|corr|caminh|desenh|escrev|limp)[a-z]*(?: (?!as |das |ate |por |de |a |la |ha |faz )[a-z]+){0,2}|ler|li) (${HOUR}|\\d{1,2}) horas?(?: e (meia))?(?=$|[,.]| (?:hoje|amanha|ontem|todo|toda|e|depois|de (?:manha|tarde|noite))\\b)`), (m, own) => `${own.slice(0, m[1]!.length)} por ${(H[m[2]!] ?? Number(m[2])) * 60 + (m[3] ? 30 : 0)} minutos`);
  // "Reunião hoje dez pras oito": 7:50. "Das dez pras oito" é mudar de uma hora para a outra.
  s = swap(s, new RegExp(`(^|[a-z,] )(?<!\\b(?:das|de|do|da|dia|e) )(?:as )?(cinco|dez|quinze|vinte e cinco|vinte|5|10|15|20|25) (?:pras|para as|pra as|pra) (${HOUR}|\\d{1,2})(?=$|[,.]| (?:hoje|amanha|da|e|depois|com|n[oa]|eu|tenho|tem|vou)\\b)`), (m, own) => `${own.slice(0, m[1]!.length)}às ${((H[m[3]!] ?? Number(m[3])) + 23) % 24 || 12}:${two(60 - val(m[2]!))}`);
  // "Treino hoje seis e meia até sete e meia": começo e fim, sem o "das".
  s = swap(s, new RegExp(`(^|[a-z,] )(?<!\\b(?:as|das|umas|pelas|a|la|por|durante|entre|e|de|dia|capitulo|capitulos|pagina|paginas|nivel|fase|do|da|o) )(${HOUR})(?: e (meia))? ate (?:as )?(${HOUR})(?: e (meia))?(?=$|[,.]| (?:hoje|amanha|da|e|depois|com|n[oa])\\b)`), (m, own) => `${own.slice(0, m[1]!.length)}das ${H[m[2]!]}:${m[3] ? '30' : '00'} às ${H[m[4]!]}:${m[5] ? '30' : '00'}`);
  // "Filme hoje nove": depois do dia, um número sozinho no fim é a hora.
  s = swap(s, new RegExp(`\\b(${DAY}) (${HOUR}|1\\d|2[0-3]|[1-9])$`), (m, own) => (/^(?:ler|li|comprar|fazer|beber|tomar)\b/.test(flat(s)) ? null : `${own.slice(0, m[1]!.length)} às ${H[m[2]!] ?? m[2]}h`));
  // "Dentista três e meia da tarde", "aula quatro da tarde": hora sem o "às".
  s = swap(s, new RegExp(`(^|[a-z,] )(?<!\\b(?:as|das|ate|umas|pelas|a|la|por|durante|entre|e|de|dia) )(${HOUR})(?: e (meia|${MIN}))? da (${PART})(?![a-z])`), (m, own) => `${own.slice(0, m[1]!.length)}às ${H[m[2]!]}${m[3] ? `:${two(m[3] === 'meia' ? 30 : val(m[3]))}` : 'h'} da ${m[4] === 'manha' ? 'manhã' : m[4]}`);
  s = swap(s, new RegExp(`(^|[a-z,] )(?<!\\b(?:as|das|ate|umas|pelas|a|la|por|durante|entre|e|de|dia|mais|menos) )(${HOUR}) e meia(?=$|[,.]| (?:e|depois|ai|com|n[oa]|amanha|hoje)\\b)`), (m, own) => (/ei $/.test(m[1]!) && !/(?:acordei|almocei|jantei|cheguei)\s*$/.test(flat(s).slice(0, m.index + m[1]!.length)) ? null : `${own.slice(0, m[1]!.length)}às ${H[m[2]!]}:30`));

  // Quanto tempo: "vinte minutos", "uma hora de alemão".
  s = swap(s, new RegExp(`\\b(${NUM}) (?=(?:minutos?|minutinhos?|min|capitulos?|paginas?|quilos?|kg|km|quilometros?|reais|flexoes|series|repeticoes)\\b)`), (m) => (/^\d/.test(m[1]!) ? null : `${val(m[1]!)} `));
  s = swap(s, new RegExp(`\\b(capitulo|cap|pagina|nivel|fase) (${NUM})(?![a-z\\d])`), (m, own) => (/^\d/.test(m[2]!) ? null : `${own.slice(0, m[1]!.length)} ${val(m[2]!)}`));
  s = swap(s, /(?<!\b(?:as|das|ate|por|a|meia|e|de) )\b(uma|1|duas|2|tres|3) horas?(?: e (meia))? de (?=[a-z]{4})(?!(?:almoco|atraso|duracao|viagem)\b)([a-z]+(?: [a-z]+)?)(?=$|[,.]| (?:e|depois|hoje|amanha)\b)/, (m, own) => (/\b(?:manha|tarde|noite)\b/.test(m[3]!) ? null : `${own.slice(own.length - m[3]!.length)} por ${(H[m[1]!] ?? Number(m[1])) * 60 + (m[2] ? 30 : 0)} minutos`));

  // "Terminei o capítulo sete e comecei o oito": está no 7.
  s = swap(s, new RegExp(`\\b(?:terminei|acabei)(?: de ler)? o capitulo (\\d+)(?:(?: e|,)? (?:ja )?comecei o (?:capitulo )?${NUM})?`), (m) => `${/^acabei de/.test(m[0]) ? 'acabei de ler' : 'li'} até o capítulo ${m[1]}`);

  // Todos os preços da frase, e não só o primeiro.
  if (/\b(?:gastei|paguei|comprei|ganhei|recebi)\b/.test(flat(s))) s = swap(s, new RegExp(`(\\S+(?:,| e| mais)) (${NUM}) (?=(?:no|na|em|com|de|do|da) [a-z])`), (m, own) => (/^\d/.test(m[2]!) || wordsToNumber(m[1]!) ? null : `${own.slice(0, m[1]!.length)} ${val(m[2]!)} `));
  // "Supino três de dez com quarenta quilos".
  s = swap(s, new RegExp(`\\b(${NUM})(?: series)? (?:de|por|x|vezes) (${NUM})(?: repeticoes)?(?: (?:com|de|a))? (\\d+(?:[.,]\\d+)?) ?(?:quilos?|kg)\\b`), (m) => `${val(m[1]!)}x${val(m[2]!)} ${m[3]}kg`);
  s = swap(s, new RegExp(`\\b(${NUM}) series de (${NUM})\\b`), (m) => `${val(m[1]!)}x${val(m[2]!)}`);
  // Placar: "ganhou de três a um".
  if (/\b(?:ganh\w+|perd\w+|empat\w+|venc\w+)\b/.test(flat(s))) s = swap(s, new RegExp(`\\bde (${NUM}) a (${NUM})(?![a-z\\d])`), (m) => `de ${val(m[1]!)} a ${val(m[2]!)}`);

  // "Hoje foi muito bom eu joguei futebol": o humor é uma coisa, o que fez é outra.
  s = swap(s, /^((?:hoje |ontem |o dia |meu dia )?(?:foi|esta sendo|ta sendo) (?:um dia )?(?:muito |bem |super |mais ou menos |meio )?(?:bom|boa|legal|otimo|incrivel|ruim|chato|pessimo|normal|cansativo|tranquilo)) (?=(?:eu|a gente|fui|fiz|joguei|sai) )/, (_, own) => `${own.trimEnd()}\n`);
  // "Beber água todo dia e dormir cedo" são dois hábitos.
  s = swap(s, /^(.+ todo dia) e ((?:[a-z]+[aeio]r)(?: [a-z]+){1,4})$/, (m, own) => `${own.slice(0, m[1]!.length)}\n${own.slice(own.length - m[2]!.length)} todo dia`);
  return s.replace(/ +/g, ' ').trim();
}

const oneLine = (l: string, now: Date): string => (AS_SAID.test(flat(l)) ? [l] : tidySpeech(l, now).split('\n')).map((x) => line(x, now)).join('\n');
export const dictate = (input: string, now = new Date()): string => input.split('\n').flatMap((l) => sayTold(l, now).split('\n')).flatMap((l) => sayWhat(l, now).split('\n')).flatMap((l) => sayWhen(l, now).split('\n')).map((l) => keepDay(l, (x) => oneLine(x, now))).join('\n');
