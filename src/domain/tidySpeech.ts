import { regularPast, theirPast } from './pastVerbs';
import { addDays, toDateKey, weekday } from './dates';
import { wordsToNumber } from './heard';
import { plain } from './routeIcons';
import { flat, swap } from './swap';
import { tidyOrders } from './tidyOrders';

/*
 * Jeitos de falar que mudavam o sentido: hora sem "às" ("almocei umas 2"), o mesmo verbo com dois horários,
 * a correção no meio ("das 3 não das 4 às 6"), "todo dia 5" e "aos sábados". Cada um é reescrito do jeito
 * que o resto do "+" já entende. O que não tem certeza fica como foi dito.
 */
const WORD: Record<string, number> = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, 'meio-dia': 12, 'meio dia': 12 };
const HW = 'uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze';
const HN = `(?:${HW}|[01]?\\d|2[0-3])`;
const PART = '(?: da (?:manha|tarde|noite|madrugada))';
/** Uma hora dita, com ou sem minutos. */
const T = `(?:meio[- ]dia|${HN}(?::[0-5]\\d|h(?:[0-5]\\d)?| horas?)?(?: e meia)?${PART}?)`;
const RANGE = `(?:das?|de|do|desde as) ${T} (?:ate as|ate|as|a) ${T}`;
const END = '(?=$|[,.;\\n]| (?:e|ai|dai|depois)\\b)';
const num = (w: string) => WORD[w] ?? Number(w);
/** Coisas que acontecem a uma hora, e não por um tempo. */
const POINT = '(?:almocei|almocamos|jantei|jantamos|lanchei|cheguei|chegamos|voltei|voltamos|sai|saimos|levantei|tomei (?:cafe|banho|sorvete|acai|lanche)|entrei|deitei|acordei)';
const WD = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const WDS = `(?:${WD.join('|')})(?:-feira| feira)?`;
const WDP = '(?:domingos|segundas|tercas|quartas|quintas|sextas|sabados)(?:-feiras| feiras)?';
const PAST = '(?:fui|fiz|vi|li|comi|sai|joguei|estudei|viajei|assisti|tive|toquei|almocei|jantei|treinei|dormi|acordei|fomos|a gente foi)';
const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const oneDay = (w: string) => ({ domingos: 'domingo', segundas: 'segunda', tercas: 'terça', quartas: 'quarta', quintas: 'quinta', sextas: 'sexta', sabados: 'sábado' })[w.replace(/[- ]feiras$/, '')]!;
const dm = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;

function plans(s: string, today: string): string {
  // O dia dito no começo vale para tudo o que vem depois.
  const lead = new RegExp(`^(?:n[ao] )?(?:(?:depois de )?amanha|${WDS}|dia \\d{1,2}(?:/\\d{1,2})?) `).exec(flat(s))?.[0] ?? '';
  // "Amanhã de manhã escola, de tarde inglês e de noite jogo".
  if (!/\b(?:fui|fiz|vi|li|[a-z]{2,}ei)\b/.test(flat(s)))
    s = swap(s, /^((?:(?:amanha|hoje|segunda|terca|quarta|quinta|sexta|sabado|domingo) )?de (?:manha|tarde) [^,.;\n\d]+?)(?:,| e|, e)? (?=(?:de|a) (?:tarde|noite) [a-z])(?![^\n]* as \d)([^\n]+)$/, (m, own) =>
      `${own.slice(0, m[1]!.length)}\n${lead}${swap(own.slice(own.length - m[2]!.length), /(?<=[a-z])(?:,| e|, e)? (?=(?:de|a) noite [a-z])/, () => `\n${lead}`)}`);
  // "Acordar às 7 de segunda a sexta e às 9 no sábado".
  const days = `(?:de [a-z]+ a [a-z]+|(?:n[ao]s? |aos |as )?(?:${WDS}|${WDP})(?: e (?:n[ao]s? )?(?:${WDS}|${WDP}))?|tod[oa]s? (?:os |as )?[a-z]+)`;
  s = swap(s, new RegExp(`^([a-z]+(?: [a-z]+){0,3}?) as (${T}) (${days}),? e as (${T}) (${days})$`), (m, own) => {
    const head = own.slice(0, m[1]!.length);
    const second = own.slice(own.length - m[5]!.length).replace(/^(?:n[ao]s?|aos|às|as) /i, '');
    return `${head} às ${m[2]} ${m[3]}\n${head} às ${m[4]} ${/^de /.test(m[3]!) && !/^tod/.test(second) ? `toda ${second}` : m[5]}`;
  });
  const y = Number(today.slice(0, 4));
  const next = (md: string) => (`${y}-${md}` >= today ? `${y}-${md}` : `${y + 1}-${md}`);
  // "Todo dia 5 pagar a academia" é uma vez por mês.
  s = swap(s, /\btodo dia (\d{1,2})(?! ?(?:minutos?|min|horas?|h\b|paginas?|vezes|copos?|capitulos?|exercicios?|flexoes|abdominais|litros?|km|x\b|:|as\b|a\b|e\b))(?= [a-z])/, (m) => (Number(m[1]) >= 1 && Number(m[1]) <= 31 ? `dia ${m[1]} de todo mês` : null));
  // "Uma hora por dia" é quanto tempo, todo dia.
  s = swap(s, /(?<!\b(?:as|das|ate|e|as \d{1,2}) )\b(uma|duas|tres|\d{1,2}) horas?(?: e (meia))? por dia\b/, (m) => /\b(?:dormir|sono)\b/.test(plain(s)) ? null : `por ${num(m[1]!) * 60 + (m[2] ? 30 : 0)} minutos todo dia`);
  s = swap(s, /\bantes do (natal|ano novo)\b/, (m) => `até dia ${m[1] === 'natal' ? '24/12' : '31/12'}`);
  // "A professora marcou prova de matemática sexta": o que fica no dia é a prova.
  s = swap(s, new RegExp(`^(?:[oa] (?:professora?|prof|escola|colegio)(?: de [a-z]+)?|minha professora|meu professor) (?:marcou|remarcou) (?=(?:um |uma |a |o )?(?:prova|teste|simulado|trabalho|apresentacao|reuniao|excursao|seminario)\\b.*(?:${WDS}|amanha|dia \\d|semana que vem))`), () => '');
  s = swap(s, new RegExp(`^(?:[oa] (?:professora?|prof|escola)(?: de [a-z]+)?|minha professora|meu professor) (?:passou|deu|pediu|mandou) (?=(?:um |uma |a |o )?(?:licao|dever|trabalho|tarefa|lista|redacao|pesquisa)\\b.*(?:${WDS}|amanha|dia \\d|semana que vem))`), () => '');
  s = swap(s, /\bantes do dia (\d{1,2})(?!\d|h|:)/, (m) => (Number(m[1]) > 1 ? `até dia ${Number(m[1]) - 1}` : null));
  s = swap(s, new RegExp(`^de amanha ate (${WDS}|dia \\d{1,2}) (.+)$`), (m, own) => `${own.slice(own.length - m[2]!.length)} até ${m[1]}`);
  s = swap(s, /(?<![a-z])(?:no|la pelo) fim da tarde\b/, () => 'umas 17:30');
  s = swap(s, /(?<![a-z])a meia[- ]noite\b/, () => 'meia-noite');
  s = swap(s, /^hoje (?=depois d[aeo] .+ vou )/, () => '');
  s = swap(s, /\b((?:estudar|fazer|praticar|treinar) )(\d{1,3}) (?:minutos|min) de ([a-z]+) e (\d{1,3}) (?:minutos |min )?de ([a-z]+)/, (m, own) => {
    const verb = own.slice(0, m[1]!.length);
    const a = own.indexOf(' de ') + 4;
    return `${verb}${own.slice(a, a + m[3]!.length)} por ${m[2]} minutos\n${verb}${own.slice(own.length - m[5]!.length)} por ${m[4]} minutos`;
  });
  s = swap(s, /\b(fazer )(\d{1,3}) (?:minutos|min) de ([a-z]+)/, (m, own) => `${own.slice(0, m[1]!.length)}${own.slice(own.length - m[3]!.length)} por ${m[2]} minutos`);
  s = swap(s, /\b(prova de [a-z]+ (?:no )?dia \d{1,2}(?:\/\d{1,2})?),? (?:e )?(?:de )?([a-z]+) (?=(?:no )?dia \d{1,2})/, (m, own) => `${own.slice(0, m[1]!.length)}\nprova de ${own.trimEnd().slice(-m[2]!.length)} `);
  s = swap(s, /^([a-z][^,.;\n\d]*?) dia (\d{1,2}) e (?:dia )?(\d{1,2})((?: as \S+)?)$/, (m, own) => {
    const head = own.slice(0, m[1]!.length);
    const tail = own.slice(own.length - m[4]!.length || own.length);
    return `${head} dia ${m[2]}${tail}\n${head} dia ${m[3]}${tail}`;
  });
  s = swap(s, /^([a-z]+(?:ar|er|ir)(?: [a-z]+){0,4}?) hoje e amanha((?: as \S+)?)$/, (m, own) => {
    const head = own.slice(0, m[1]!.length);
    const tail = own.slice(own.length - m[2]!.length || own.length);
    return `${head} hoje${tail}\n${head} amanhã${tail}`;
  });
  // "Estudar das 2 às 4 e futebol às 5": a segunda tem nome e hora próprios.
  if (!new RegExp(`\\b(?:${PAST}|[a-z]{3,}ei)\\b`).test(flat(s))) s = swap(s, new RegExp(`(${RANGE}) e (?=(?!(?:das?|n[ao]|de|as|depois|ai|eu|vou|o|a|[a-z]+(?:ei|amos|emos|imos)|fui|sai|vi|li|comi|fiz)\\b)[a-z]+(?: (?!as\\b|das\\b)[a-z]+){0,3} (?:as|das) ${T})`), (m, own) => `${own.slice(0, m[1]!.length)}\n${lead}`);
  s = swap(s, /\bviagem (.*?)dia (\d{1,2})(?:\/(\d{1,2})| de ([a-z]+)) por (\d{1,2}) dias\b/, (m, own) => {
    const mo = m[3] ? Number(m[3]) : MONTHS.indexOf(m[4]!) + 1;
    if (!mo) return null;
    const y0 = Number(today.slice(0, 4));
    const md = `${String(mo).padStart(2, '0')}-${m[2]!.padStart(2, '0')}`;
    const from = `${`${y0}-${md}` >= today ? y0 : y0 + 1}-${md}`;
    return `${own.slice(0, 7 + m[1]!.length)}de ${dm(from)} a ${dm(addDays(from, Number(m[5]) - 1))}`;
  });
  // "Exercícios 1 a 10" são números, não horas.
  s = swap(s, /\b((?:exercicios?|questoes|numeros?|itens) )(?:de |do )?(\d{1,3}) (?:a|ao|ate|ate o) (\d{1,3})\b/, (m, own) => `${own.slice(0, m[1]!.length)}do ${m[2]} ao ${m[3]}`);
  // "Aos sábados", "às segundas", "nas quartas": repete.
  s = swap(s, new RegExp(`\\b(?:aos|as|nas|nos|todas as|todos os) (${WDP})(?: e (?:(?:aos|as|nas|nos) )?(${WDP}))?(?![a-z])`), (m) => `toda ${oneDay(m[1]!)}${m[2] ? ` e ${oneDay(m[2])}` : ''}`);
  s = swap(s, /\btod[oa]s? (?:o |os )?(?:fim|fins|final|finais) de semana\b/, () => 'todo sábado e domingo');
  s = swap(s, new RegExp(`(?<![a-z])de (segunda)(?:-feira)? a (quarta|quinta|sabado)(?:-feira)?(?![a-z-])`), (m) => {
    if (/\b(?:viagem|viajar|acampamento|passeio|excursao|ferias)\b/.test(flat(s))) return null;
    const [a, b] = [WD.indexOf(m[1]!), WD.indexOf(m[2]!)];
    return b > a + 1 ? `toda ${WD.slice(a, b + 1).join(', ').replace(/, (?=[^,]*$)/, ' e ')}` : null;
  });
  s = swap(s, /\b(?:quinzenal(?:mente)?|de (?:quinze|15) em (?:quinze|15) dias)\b/, () => 'a cada duas semanas');
  // "Em novembro tenho formatura": sem o dia certo, fica no começo do mês, para a pessoa acertar.
  s = swap(s, /^(?:n?o mes de |em |para |pra )(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro),? (?:eu |a gente )?(?=(?:tenho|vou|tem|vamos|preciso|quero) )/, (m) => {
    const mo = String(MONTHS.indexOf(m[1]!) + 1).padStart(2, '0');
    return mo === today.slice(5, 7) ? null : `dia ${dm(next(`${mo}-01`))} `;
  });
  s = swap(s, /\bde (?:(\d) em \1|(dois|tres) em \2) dias\b/, (m) => `a cada ${m[1] ?? (m[2] === 'dois' ? 2 : 3)} dias`);
  s = swap(s, new RegExp(`(?<=a cada duas semanas )n[ao] (${WDS})`), (m) => m[1]!);
  // Datas ditas com palavras.
  s = swap(s, /\bn?o dia das criancas\b/, () => `dia ${dm(next('10-12'))}`);
  s = swap(s, /\bn?o ultimo dia do mes\b/, () => `dia ${dm(addDays(`${today.slice(5, 7) === '12' ? y + 1 : y}-${String((Number(today.slice(5, 7)) % 12) + 1).padStart(2, '0')}-01`, -1))}`);
  s = swap(s, /\bdia (\d{1,2}) do (\d{1,2})(?!\d|h|:)/, (m) => (Number(m[2]) <= 12 ? `dia ${m[1]}/${m[2]}` : null));
  s = swap(s, new RegExp(`(?:n[ao] )?(?<![a-z])(${WDS}) (?:da|na) (?:outra semana|semana que vem)`), (m) => {
    const w = WD.indexOf(m[1]!.replace(/[- ]feira$/, ''));
    const monday = addDays(today, 7 - ((weekday(today) + 6) % 7));
    return `dia ${dm(addDays(monday, (w + 6) % 7))}`;
  });
  // Lembrete sem perder o verbo: "me avisa às 6 de colocar o lixo".
  s = swap(s, new RegExp(`\\bme (?:avisa|lembra|avise|lembre) ((?:(?:amanha|hoje) )?(?:as ${T}|de (?:manha|tarde|noite))) (?:de |pra |para )(?=[a-z]+r\\b)(.+)$`), (m, own) => {
    const at = m[0].indexOf(m[1]!);
    return `${own.slice(own.length - m[2]!.length)} ${own.slice(at, at + m[1]!.length)}`;
  });
  s = swap(s, /\bnao (?:se )?esquece(?=r? de [a-z]+r\b)r?/, () => 'não esquecer');
  s = swap(s, new RegExp(`^(?:eu )?(?:tenho|so tenho) ate (${WDS}|amanha|dia \\d{1,2}(?:/\\d{1,2})?) (?:pra|para) (.+)$`), (m, own) => `${own.slice(own.length - m[2]!.length)} até ${m[1]}`);
  // Muletas entre as palavras.
  s = swap(s, /\b(tenho que|preciso|vou|quero|tenho|fui|e|ai|amanha|hoje) (?:tipo assim|tipo|assim|meio que) (?=[a-z])/, (m) => `${m[1]} `);
  s = swap(s, /(?<=[a-z]) (?:tipo|acho que|sei la)(?= (?:as|das|umas|pelas|la pelas|de|por volta) \S*(?:\d|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze))/, () => '');
  s = swap(s, /^(?:lembrei que|e que|entao e que|sabe que|ah e) (?=(?:amanha|hoje|dia|eu|tem|tenho|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b)/, () => '');
  s = swap(s, /^(?:sei la|tipo assim|tipo|entao|bom(?! dia\b)|olha),? (?=[a-z])/, () => '');
  s = swap(s, /^primeiro (?=(?:vou |eu vou )?[a-z]+r\b.*\bdepois\b)/, () => '');
  s = swap(s, /\bse der tempo,? /, () => '');
  // Duas coisas de cada vez: a prova tem o dia dela, e o estudo, o dele.
  s = swap(s, new RegExp(`(\\b(?:prova|trabalho|apresentacao|entrega)\\b[^,.;\\n]*?(?:${WDS}|amanha|dia \\d{1,2}(?:/\\d{1,2})?)(?: as ${T})?),?(?: e)? (?=(?:eu )?(?:preciso|quero|vou|tenho que) [a-z]+r\\b)`), (_, own) => `${own.replace(/,?(?:\s+e)?\s+$/i, '')}\n`);
  // "Aula terça às 17 e quinta às 18", "remédio às 8 e às 20": a mesma coisa duas vezes.
  const when = `(?:(?:n[ao] )?(?:${WDS}|amanha|hoje|dia \\d{1,2}(?:/\\d{1,2})?) as ${T})`;
  s = swap(s, new RegExp(`^((?:eu )?(?:tenho |tem |vou ter )?[a-z][^,.;\\n\\d]*?) (${when}),? e (${when})$`), (m, own) => {
    const head = own.slice(0, m[1]!.length);
    return `${head} ${own.slice(head.length + 1, head.length + 1 + m[2]!.length)}\n${head} ${own.slice(own.length - m[3]!.length)}`;
  });
  s = swap(s, new RegExp(`^([a-z][^,.;\\n\\d]*?) as (${T}) e (?:as )(${T})((?: tod[oa]s? (?:os? |as? )?dias?)?)$`), (m, own) => {
    const head = own.slice(0, m[1]!.length);
    if (new RegExp(`(?:${POINT}|${PAST})\\b`).test(m[1]!)) return null;
    return `${head} às ${m[2]}${m[4]}\n${head} às ${m[3]}${m[4]}`;
  });
  return s;
}

function past(s: string): string {
  // "Procurei meu caderno e meu pai gostou do presente": são duas coisas, do mesmo dia.
  const yesterday = /^ontem\b/.test(flat(s)) ? 'ontem ' : '';
  s = swap(s, /(?<=(?:^|[,.;\n] ?)(?:(?:eu|hoje|ontem) )*((?!(?:ontem|hoje|eu) )[a-z]+) [^,.;\n]*[a-z0-9]) e (?=(?:meus?|minhas?|[oa]s?) [a-z]+ (?:(?:nao|me|se|ja) )*([a-z]+)\b)/, (m) => (theirPast(m[2]!) && (regularPast(m[1]!) || /^(?:fui|fiz|tive)$/.test(m[1]!)) ? `\n${yesterday}` : null));
  s = swap(s, /,? no entanto,? /, () => ' ');
  s = swap(s, /^(?:se nao me engano|desde entao),? (?=[a-z])/, () => '');
  // "Esqueci de fazer a lição": ainda falta fazer. Com "ontem" ou "na sexta", já passou.
  s = swap(s, new RegExp(`^(?:(?:ah|nossa|putz|ai|eu|me),? )*(?:esqueci|lembrei) (?:de )(?=[a-z]+[aeio]r\\b(?!.*\\b(?:ontem|${WDS})\\b))`), () => '');
  // "Posso estudar amanhã às 3?", "você pode marcar dentista?".
  s = swap(s, /^(?:(?:sera que )?(?:eu )?posso|(?:voce |vc )?(?:pode|consegue)(?: me)?(?= (?:marcar|colocar|anotar|adicionar|botar|por))) ([a-z]+[aeio]r .*[a-z0-9])\?$/, (m, own) => own.slice(m[0]!.length - 1 - m[1]!.length, -1));
  // "Graças à ajuda dele, eu terminei o trabalho": o começo explica, e não é outra coisa.
  s = swap(s, /^((?:gracas|embora|apesar|por causa|por sorte|por azar|sem querer|um dia|um belo dia|mesmo|por muito tempo)\b[^,.;\d]{0,60}), ((?:eu )?[^,.;]+)([.!]?)$/, (m, own) => (/\b(?:vou|quero|preciso|tenho)\b/.test(m[0]!) ? null : `${own.slice(m[1]!.length + 2, m[1]!.length + 2 + m[2]!.length)} ${own.slice(0, 1).toLowerCase()}${own.slice(1, m[1]!.length)}`));
  // "Eu e meu amigo jogamos bola das 3 às 5".
  s = swap(s, new RegExp(`^(?:eu e )((?:(?:meu|minha|meus|minhas|o|a|os|as) )?[a-z]+) ([a-z]+(?:amos|emos|imos)|fomos)((?: (?!das\\b|as\\b|ate\\b|com\\b|e\\b)[a-z]+)*)`), (m, own) => {
    const at = own.length - m[3]!.length;
    return `${own.slice(at - m[2]!.length)} com ${own.slice(5, 5 + m[1]!.length)}`;
  });
  const say = (own: string, n: number) => own.slice(0, n);
  // "Dormi pouco, umas 5 horas"; "fui dormir tarde, umas 2 da manhã"; "acordei tarde, às 11".
  s = swap(s, new RegExp(`\\bdormi(?: (?:super |muito |bem |bastante |pouco |mal |so |tarde |cedo )*(?:bem|bastante|pouco|mal|so|muito))?,? umas (${HN}|\\d{1,2}) horas(?: e (meia))?(?! d[ae] )`), (m) => `dormi ${num(m[1]!)} horas${m[2] ? ' e meia' : ''}`);
  s = swap(s, new RegExp(`\\b(fui dormir|dormi|deitei|acordei|levantei) (?:super |muito |bem |mais )?(tarde|cedo),? (?:la pel[ao]s |as |a |umas |tipo )?(${HN})(?: e (meia|[0-5]\\d))?(?: horas)?(${PART})?${END}`), (m, own) => {
    const h = num(m[3]!);
    const woke = /^(?:acordei|lev)/.test(m[1]!);
    return `${say(own, m[1]!.length)} às ${h}:${m[4] === 'meia' ? '30' : (m[4] ?? '00')}${m[5] ?? (woke && h < 12 ? ' da manhã' : '')}`;
  });
  // "Das 2 às 6 eu estava no clube".
  s = swap(s, new RegExp(`^((?:hoje|ontem) )?(${WHEN}),? (?:eu |a gente )?(?:estava|tava) (?=n[ao] )(.+)$`), (m, own) => `${m[1] ?? ''}fiquei ${own.slice(own.length - m[3]!.length)} ${m[2]}`);
  s = swap(s, /\b(comprei (?:um|uma|uns|umas) [a-z]+) de (\d+ reais) (?=(?:pra|para|pro) )(.+)$/, (m, own) => `${own.slice(0, m[1]!.length)} ${own.slice(own.length - m[3]!.length)} por ${m[2]}`);
  // "Dormi até as 10" é a hora de acordar.
  s = swap(s, new RegExp(`^((?:(?:hoje|eu|domingo|sabado) )*)dormi (?:muito |bem |tarde )*ate (?:as )?(${HN})(?::([0-5]\\d)|h)?( e meia)?${END}`), (m, own) => (num(m[2]!) >= 5 && num(m[2]!) <= 12 ? `${own.slice(0, m[1]!.length)}acordei às ${num(m[2]!)}:${m[4] ? '30' : (m[3] ?? '00')}` : null));
  // Soneca: de tarde e curta, não é a noite de sono.
  // "Dormi no ônibus" é um cochilo, e não a noite.
  s = swap(s, /\bdormi (?=(?:(?:um pouco|de novo) )?(?:n[oa]|durante a|no meio da) (?:carro|onibus|metro|trem|aviao|van|uber|taxi|aula|viagem|rede|cinema)\b)/, () => 'cochilei ');
  s = swap(s, new RegExp(`\\b(?:dormi|cochilei|tirei (?:um|uma) (?:cochilo|soneca|sonequinha))(?: (?:a|de) tarde)?( (?:n[oa]|durante a) [a-z]+)? das? (${HN}) (?:as|ate as|ate|a) (${HN})(${PART})?${END}`), (m) => {
    const [a, b] = [num(m[2]!), num(m[3]!)];
    if (/manha|madrugada|noite/.test(m[4] ?? '')) return null;
    const [x, y] = [a >= 1 && a <= 6 ? a + 12 : a, b >= 1 && b <= 8 ? b + 12 : b];
    return x >= 12 && x <= 18 && y > x && y - x <= 3 ? `cochilei${m[1] ?? ''} das ${x}:00 às ${y}:00` : null;
  });
  s = swap(s, new RegExp(`\\bdormi (depois do almoco|de tarde|a tarde) (?:umas |por |uns )?(${HN}|\\d{2}) (horas?|minutos)${END}`), (m, own) => `cochilei por ${num(m[2]!)} ${m[3]} ${own.slice(6, 6 + m[1]!.length)}`);
  s = swap(s, /\bmeu tempo de tela (?:hoje )?(?:foi|deu|ficou em|foi de) (?=(?:umas |uns )?(?:\d|uma|duas|tres|quatro|cinco|seis|sete|oito))/, () => 'fiquei no celular por ');
  // A hora sem "às": "almocei umas 2", "jantei 7 e meia", "tomei café 8 e 10".
  s = swap(s, new RegExp(`\\b(${POINT}(?: (?!as\\b|umas\\b|das\\b|por\\b|ate\\b|e\\b)[a-z]+){0,3}?) (?:umas|la pras|la pelas|la por) (${HN})(?::([0-5]\\d))?(?: e (meia|[0-5]\\d))?(?: horas)?(${PART})?${END}`), (m, own) => `${say(own, m[1]!.length)} por volta das ${num(m[2]!)}${m[4] ? `:${m[4] === 'meia' ? '30' : m[4]}` : m[3] ? `:${m[3]}` : 'h'}${m[5] ?? ''}`);
  s = swap(s, new RegExp(`\\b(${POINT}(?: (?!as\\b|umas\\b|das\\b|por\\b|ate\\b|e\\b)[a-z]+){0,3}?) (${HN}) e (meia|[0-5]\\d)(${PART})?${END}`), (m, own) => `${say(own, m[1]!.length)} às ${num(m[2]!)}:${m[3] === 'meia' ? '30' : m[3]}${m[4] ?? ''}`);
  s = swap(s, new RegExp(`\\b((?:fui|fomos) (?:n[ao]|pr[ao]) (?:(?!as\\b|umas\\b|das\\b|por\\b|ate\\b|e\\b)[a-z]+ ?){1,4}?) ?(?:umas|la pras|la pelas) (${HN})(?: e (meia))?(?: horas)?(${PART})?${END}`), (m, own) => `${say(own, m[1]!.length).trim()} por volta das ${num(m[2]!)}${m[3] ? ':30' : 'h'}${m[4] ?? ''}`);
  s = swap(s, new RegExp(`\\b([a-z]+(?:ei|ndo)) umas (${HN}|\\d{1,2}) horas(?: e (meia))?(?! da )${END}`), (m, own) => (new RegExp(`^${POINT}$`).test(m[1]!) ? null : `${say(own, m[1]!.length)} por ${num(m[2]!) * 60 + (m[3] ? 30 : 0)} minutos`));
  // "Sexta eu fui numa festa": a sexta que passou.
  s = swap(s, new RegExp(`(^|[,.;\\n] ?)(?:n[ao] )?(${WDS})(?: passad[ao])?,? (?:eu )?(?=${PAST}\\b)`), (m) => `${m[1]}na ${m[2]} `);
  // O mesmo verbo com dois horários: são duas vezes.
  s = swap(s, new RegExp(`(^|[,.;\\n] ?|\\b(?:e|eu|ai|depois) )([a-z]+(?:ei|i)(?: (?!e\\b|das\\b|de\\b|as\\b)[a-z]+){0,4}?) (${RANGE})((?:(?:,| e|, e) ${RANGE})+)${END}`), (m, own) => {
    const at = m[1]!.length;
    const what = own.slice(at, at + m[2]!.length);
    const more = m[4]!.match(new RegExp(RANGE, 'g'))!;
    return `${own.slice(0, at)}${what} ${own.slice(at + m[2]!.length + 1, at + m[2]!.length + 1 + m[3]!.length)}${more.map((r) => `. ${what} ${r}`).join('')}`;
  });
  // "Estudei matemática das 2 às 3 e física das 3 às 4".
  s = swap(s, new RegExp(`\\b(estudei|joguei|treinei|toquei|vi|li|assisti|fiz) ((?:(?!e\\b|das\\b)[a-z]+ ){1,3})(${RANGE})(?:,| e|, e) ((?!${PAST}\\b|fiquei|depois|dai\\b|entao|la\\b|ai\\b|eu\\b|a gente|nos\\b|vou\\b|das\\b|de\\b|do\\b|as\\b|[a-z]+(?:ei|amos|emos|imos)\\b)(?:(?!das\\b)[a-z]+ ){1,3})(?=${RANGE})`), (m, own) => {
    const tail = own.slice(own.length - m[4]!.length);
    return `${own.slice(0, m[1]!.length + 1 + m[2]!.length + m[3]!.length)}. ${m[1]} ${tail}`;
  });
  s = swap(s, new RegExp(`\\b(fui|fomos) (n[ao] (?:(?!das\\b)[a-z]+ ){1,3}${RANGE})(?:,| e|, e) (?=(?:n[ao]|ao) (?:(?!das\\b)[a-z]+ ){1,3}${RANGE})`), (m, own) => `${own.slice(0, m[1]!.length + 1 + m[2]!.length)}. ${m[1]} `);
  s = swap(s, new RegExp(`\\bfiquei (n[ao] [a-z]+) ((?:por )?(?:${HN}|\\d{1,2}|meia) (?:horas?|minutos)) e (?=n[ao] [a-z]+ (?:por )?(?:${HN}|\\d{1,2}|meia) (?:hora|minuto))`), (_, own) => `${own.replace(/\s+e\s+$/i, '')}. fiquei `);
  // "De tarde eu estudei e de noite eu vi um filme".
  s = swap(s, /(^| e |[,.] ?| )de (tarde|noite),? (?=(?:eu )?(?:fui|vi|li|fiz|comi|sai|[a-z]+ei)\b)/, (m) => `${m[1]}à ${m[2]} `);
  s = swap(s, /\bsai (?=(?:a|o) (?:nota|resultado|boletim|gabarito|album|filme|jogo novo)\b)/, () => 'vai sair ');
  return s;
}

/** O presente que é plano. */
function present(s: string): string {
  // "Amanhã às 7 acordo, tomo café e vou pra escola": é o que vai fazer.
  const day = new RegExp(`^(?:n[ao] )?(?:(?:depois de )?amanha|${WDS}) `).exec(flat(s))?.[0].length;
  if (day) {
    const said = s.slice(0, day);
    const now: Record<string, string> = { acordo: 'acordar', tomo: 'tomar', saio: 'sair', almoco: 'almoçar', janto: 'jantar', volto: 'voltar', levanto: 'levantar' };
    s = swap(s, /(,? e |, |(?<!\b(?:tenho|um|o|de|em)) )(?:eu )?(acordo|tomo|saio|almoco|janto|volto|levanto)(?= (?!da |de )|,|$)/, (m, own) => (/almoço/i.test(own) ? null : `${m[1]}vou ${now[m[2]!]}`));
    s = swap(s, /(?<=vou [^,.;\n]+),?(?: e)? (?=vou )/, (m) => (/\d/.test(s.slice(m.index)) || /\be às \d[^,.;]*$/.test(s.slice(0, m.index)) ? '. ' : /\d/.test(s) ? ', depois ' : `\n${said}`));
    s = swap(s, /(?<=[a-z0-9] )sai (?=[oa]s? )/, () => 'vai sair ');
  }
  return s;
}

/* ---------- Dia contado hora por hora ---------- */

const CLOCK = `(?:meio[- ]dia|${HN}(?: ?h ?[0-5]\\d(?!\\d)|:[0-5]\\d| ?h(?:oras?)?(?![a-z\\d]))?(?: e (?:meia|[0-5]?\\d(?![\\d:h])))?${PART}?)`;
const WHEN = `(?:(?:desde (?:as )?|das |da |de )${CLOCK} (?:ate as |ate a |ate |as |a )${CLOCK}|(?<!ate )as ${CLOCK})`;
const LINK = '(?:[.,;]? ?\\b(?:e depois|e ai depois|e dai depois|e ai|e dai|ai depois|depois|dai|ai|e)|[.,;])';
const DOES = `(?:(?:eu |a gente )?(?:vou |tenho |preciso |quero |${PAST}\\b|[a-z]{3,}(?:ei|amos|emos)\\b))`;
const GAP = new RegExp(`(^(?:(?:(?:depois de )?amanha|hoje|(?:n[ao] )?${WDS}|dia \\d{1,2}(?:/\\d{1,2})?),? )?|${LINK} )(${WHEN}),? (?=(${DOES}[^.,;\\n\\d]*?)( por (?:\\d{1,3}|uma|duas|meia) (?:horas?|minutos?)(?: e (?:meia|\\d{1,2}))?(?: minutos)?)?(?=$|${LINK} (?:${WHEN}|${DOES})))`, 'g');
/** "8h40", "8 e 40" e "sete e meia" viram 8:40 e 7:30. */
const clear = (when: string) =>
  when.replace(new RegExp(`(?<=^|\\b(?:das|da|de|desde|desde as|as|a|ate|ate as|ate a) )(${HN})(?:(?: ?h ?|:)([0-5]\\d)|(?: ?h(?:oras?)?)?(?: e (meia|[0-5]?\\d))|(?: ?h(?:oras?)?)?)(?![\\d:a-z])`, 'g'), (_, h: string, a?: string, b?: string) => `${num(h)}:${b === 'meia' ? '30' : (a ?? b ?? '00').padStart(2, '0')}`).replace(/\bate\b/, 'até').replace(/(?<![a-z])as (?=\d)/g, 'às ').replace(/^desde (?:às )?/, 'das ').replace(/^(?:da|de) /, 'das ').replace(/manha/g, 'manhã');

/** "Das 7h10 às 8h10 eu vou estudar, às 9 eu vou nadar": a hora vai para depois do que se faz, e cada coisa fica separada. */
function hourByHour(s: string): string {
  // "À 1:35 da tarde" é "às 1:35"; "até as dez e aí" é "até as 10".
  s = swap(s, /(?<=^|[a-z]{2}[,.]? |[,.] )a (?=(?:1|uma)(?::[0-5]\d| ?h\b| e (?:meia|[0-5]?\d)\b| da tarde))(?<!\b(?:ate|das|meia|uma|hora) a )/, () => 'às ');
  s = swap(s, new RegExp(`(?<![a-z])(?<!(?:meia|${HW}) )ate (?:as )?(${HW})( e meia)?(?=$|[,.;\\n]| (?:e|ai|dai|depois) )(?! e (?:meia|${HW}|\\d|quinze|vinte|trinta))`), (m, own) => `${own.slice(0, 3)}${/^ate as/.test(m[0]) ? ' as' : ''} ${num(m[1]!)}${m[2] ? ':30' : ''}`);
  s = swap(s, new RegExp(`(?<![a-z])(?:das|desde as) (?:${HW})(?: e meia)? ate (?:as )?\\d{1,2}(?::30)?(?![\\d:h])`), (m) => clear(m[0]));
  const p = flat(s);
  if ((p.match(new RegExp(`\\b(?:${WHEN}|ate as ${CLOCK})`, 'g')) ?? []).length < 2) return s;
  let out = '';
  let from = 0;
  // Só com coisas por fazer, cada uma vai para a sua linha, com o dia do começo.
  const told = new RegExp(`\\b(?:${PAST}|[a-z]{3,}(?:ei|amos|emos|imos))\\b`).test(p);
  const day = new RegExp(`^(?:(?:depois de )?amanha|hoje|(?:n[ao] )?${WDS}|dia \\d{1,2}(?:/\\d{1,2})?)(?= )`).exec(p)?.[0].length ?? 0;
  const next = told ? '. ' : `\n${day ? `${s.slice(0, day)} ` : ''}`;
  for (const m of p.matchAll(GAP)) {
    const at = m.index + m[0].length;
    if (m.index < from) continue;
    out += `${s.slice(from, m.index)}${m.index ? next : s.slice(0, m[1]!.length)}${s.slice(at, at + m[3]!.length).trim()} ${clear(m[2]!)}`;
    from = at + m[3]!.length;
  }
  return swap(out + s.slice(from), new RegExp(`(?<![a-z\\d])${WHEN}(?![a-z\\d:])`), (m) => clear(m[0]));
}

/** Hora corrigida no meio, "10 pra 1" e palavra repetida. */
function common(s: string): string {
  // "Na segunda parte do livro" é a parte 2, e não o dia.
  s = swap(s, /(?<![a-z])(segunda|terca|quarta|quinta|sexta) (?=(?:parte|metade|vez|fase|temporada|serie|etapa|rodada|edicao)(?![a-z]))/, (m) => `${{ segunda: 2, terca: 3, quarta: 4, quinta: 5, sexta: 6 }[m[1]!]}ª `);
  // "Na 2ª parte do livro eu chorei": o que a pessoa fez vem antes.
  s = swap(s, /^(n[ao] \dª [^,.;\n]+?),? eu ([a-z]+)([^,.;\n]*)$/, (m, own) => (regularPast(m[2]!) ? `eu ${own.slice(own.length - m[2]!.length - m[3]!.length)} ${own.slice(0, m[1]!.length)}` : null));
  s = swap(s, /(?<![a-z])(na|no|de|da|do|em|eu|com|para|pra|que|a|o)(?: \1)+(?= )/, (m, own) => own.slice(0, m[1]!.length));
  const FIX = '(?:,? ?(?:quer dizer|nao|digo|alias|ou melhor|na verdade|errei),? )';
  s = swap(s, new RegExp(`${RANGE}${FIX}(${RANGE})`), (m, own) => own.slice(own.length - m[1]!.length));
  s = swap(s, new RegExp(`\\b(?:das?|as) ${T}${FIX}(${RANGE})`), (m, own) => own.slice(own.length - m[1]!.length));
  s = swap(s, new RegExp(`(?<!\\bas )\\b(?:ao )?meio[- ]dia${FIX}(?:as |a )?(${HN})(?: horas?)?${END}`), (m) => `às ${num(m[1]!) < 12 ? num(m[1]!) + 12 : num(m[1]!)}h`);
  // "Estudar história, quer dizer, geografia".
  s = swap(s, new RegExp(`\\b([a-z]{4,}),? (?:quer dizer|digo|ou melhor),? ([a-z]{4,})${END}`), (m, own) => (/^(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha|hoje|tarde|noite|duas|tres|quatro|cinco|seis|sete|oito|nove|onze|doze|meia)$/.test(m[2]!) ? null : own.slice(own.length - m[2]!.length)));
  s = swap(s, /\b((?:estudei|estudar|joguei|toquei|li|fiz) )[a-z]{3,}, nao, ([a-z]{3,})(?=$|[,.])/, (m, own) => `${own.slice(0, m[1]!.length)}${own.slice(own.length - m[2]!.length)}`);
  // "10 pra 1", "5 pras 6", "5 pro meio-dia".
  s = swap(s, new RegExp(`\\b((?:as|das?|ate|(?:${POINT}|fui|fomos)(?: (?!as\\b|das\\b)[a-z]+){0,4}|amanha|hoje) )(cinco|dez|quinze|vinte|vinte e cinco|5|10|15|20|25) (?:pras?|para as|pro|para o) (${HW}|1[0-2]|[1-9]|meio[- ]dia)(${PART})?(?=$|[,.;\\n]| (?:e|ai|depois|as|ate|hoje|amanha|eu|[a-z]{4,})\\b)`), (m, own) => {
    if (/\b(?:mud|pass|troc|remarc|adi)[a-z]* /.test(plain(s))) return null;
    const h = num(m[3]!);
    const min = 60 - (Number(m[2]) || wordsToNumber(m[2]!) || 0);
    const lead = m[1]!.trim();
    return `${/^(?:as|das?|ate)$/.test(lead) ? (lead === 'as' ? 'às' : lead === 'ate' ? 'até as' : 'das') : `${own.slice(0, lead.length)} às`} ${h === 1 ? 12 : h - 1}:${String(min).padStart(2, '0')}${m[4] ?? ''}`;
  });
  return s;
}

export function tidySpeech(line: string, now = new Date()): string {
  if (!/\s/.test(line.trim())) return line;
  // "Cheguei em casa às 7", dito à noite, foi às 19h.
  const late = swap(line, new RegExp(`\\b((?:cheguei|chegamos|voltei|voltamos) (?:em|pra|para) casa (?:as|umas) )([5-9])(?::([0-5]\\d)|h)?( e meia)?${END}`), (m, own) => (now.getHours() * 60 + now.getMinutes() >= (Number(m[2]) + 12) * 60 ? `${own.slice(0, m[1]!.length)}${Number(m[2]) + 12}:${m[4] ? '30' : (m[3] ?? '00')}` : null));
  return tidyOrders(hourByHour(present(common(late))))
    .split('\n')
    .map((l) => plans(past(l), toDateKey(now)))
    .join('\n');
}
