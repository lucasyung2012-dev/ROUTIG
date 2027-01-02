import { flat, swap } from './swap';

/*
 * Jeitos de dizer a HORA. Cada regra troca um jeito de falar pelo jeito que o resto do "+" já lê:
 * "às 15h", "às 15:30", "das 14h às 16h". Roda antes de tudo (ver `sayWhen.ts`); rodar de novo não muda nada.
 */
const LOW: Record<string, number> = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
/** De 13 a 23, que só existem por extenso no ditado. */
const HIGH: Record<string, number> = { treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, 'vinte e uma': 21, 'vinte e duas': 22, 'vinte e tres': 23, vinte: 20 };
const MINUTES: Record<string, number> = { meia: 30, cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };
const LW = Object.keys(LOW).join('|');
const HW = Object.keys(HIGH).join('|');
const MW = `(?:(?:vinte|trinta|quarenta|cinquenta) e cinco|${Object.keys(MINUTES).join('|')})`;
const PART = '(?: da (?:manha|tarde|noite|madrugada))';
/** Uma hora em número, já arrumada, com a parte do dia se foi dita. */
const CLOCK = `(?:\\d{1,2}(?::\\d\\d|\\s?h(?:\\d\\d)?(?![a-z])| horas?\\b)?(?: e meia)?${PART}?)`;
/** Uma hora em número com sinal de hora ("14h", "14:30"). */
const MARKED = '(?:[01]?\\d|2[0-4])(?::[0-5]\\d|\\s?h(?:[0-5]\\d)?)(?![\\da-z])';
export const DAY = '(?:hoje|(?:depois de )?amanha|(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?(?: que vem)?|dia \\d{1,2}(?:/\\d{1,2}|(?: de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)))?)';
/** Depois da hora a frase continua com a coisa a fazer. */
export const GOES = '(?:eu|a gente|nos|tenho|tem|vou|vai|preciso|quero|temos|vamos)';
const NOUN = '(?:minutos?|min|horas?|reais|paginas?|capitulos?|exercicios?|questoes|vezes|pessoas|anos|alunos|quilos?|km|litros?|copos?|series|dias|meses|semanas)';
const LONG = '(?:(?:uma?|duas|dois|tres|quatro|cinco|\\d{1,2}) horas?(?: e meia)?|meia hora|(?:dez|quinze|vinte|trinta|quarenta|cinquenta|\\d{1,3}) min(?:utos?)?)';

/** O que se faz num momento: "ligar pra Ana em 20 minutos" é daqui a 20 minutos. */
const SOON = /^(?:(?:eu )?(?:vou|preciso|quero) )?(?:ligar|sair|chegar|buscar|encontrar|voltar)\b/;

const two = (n: number) => String(n).padStart(2, '0');
const mins = (w: string) => w.split(' e ').reduce((n, x) => n + MINUTES[x]!, 0);
const hour = (w: string) => LOW[w] ?? HIGH[w] ?? Number(w);
const clock = (h: number, min = 0) => (min ? `${h}:${two(min)}` : `${h}h`);
const end = (own: string, n: number) => own.slice(own.length - n);

export function sayTime(s: string, told: boolean): string {
  /* ---------- A hora escrita de outro jeito ---------- */
  // "Às dezoito horas", "às vinte e uma e trinta", "das treze às quinze". "As vinte páginas" não é hora.
  s = swap(s, new RegExp(`\\b((?:as|das|ate as|ate|pelas|umas) )(${HW})( horas?)?(?: e (${MW}))?(?= |$|[,.;!?])(?! (?:${NOUN}|pras?|para|pro|de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))\\b)`), (m, own) => {
    const sure = m[3] || m[4] || /à/i.test(own.slice(0, m[1]!.length)) || new RegExp(`^(?:$|[,.;!?]| (?:${GOES}|as|ate|hoje|amanha|da|com|n[ao])\\b)`).test(flat(s).slice(m.index + m[0].length));
    return sure ? `${own.slice(0, m[1]!.length)}${clock(HIGH[m[2]!]!, m[4] ? mins(m[4]) : 0)}` : null;
  });
  // "Ler as vinte páginas" não são oito da noite.
  s = swap(s, new RegExp(`(?<=[a-z]{2} )as (${LW}|${HW}|\\d{1,2}) (?=(?:paginas|questoes|folhas|series|licoes|atividades|fotos|musicas|palavras|redacoes)\\b)`), (m, own) => (/^as/i.test(own) ? `${hour(m[1]!)} ` : null));
  // "Às 4 e quinze": a hora em número e os minutos por extenso.
  s = swap(s, new RegExp(`\\b((?:as|das|ate as|ate|pelas|umas) )(\\d{1,2}) e (?!meia)(${MW})(?![a-z])(?! ${NOUN}\\b)`), (m, own) => `${own.slice(0, m[1]!.length)}${m[2]}:${two(mins(m[3]!))}`);
  // "Às 16.30", "16h30min".
  s = swap(s, /\b((?:as|das|ate|pelas|umas) )(\d{1,2})\.([0-5]\d)(?![\d.])/, (m, own) => `${own.slice(0, m[1]!.length)}${m[2]}:${m[3]}`);
  s = swap(s, /\b(\d{1,2}) ?h ?([0-5]\d) ?min(?:utos?)?\b/, (m) => `${m[1]}h${m[2]}`);
  s = swap(s, / (?:em ponto|certinho|certinhas)(?=$|[ ,.])/, () => '');
  s = swap(s, /\bla (?:pras|para as|pra as) (?=\d|[a-z]+(?: |$))/, () => 'lá pelas ');
  s = swap(s, /\ba uma(?: hora)? da (tarde|manha|madrugada)\b/, (m) => (m[1] === 'tarde' ? 'às 13h' : `às 1h da ${m[1] === 'manha' ? 'manhã' : m[1]}`));

  /* ---------- Hora sem o "às", junto do dia ---------- */
  // "Amanhã três e meia tenho dentista", "dentista amanhã 15 e 30".
  s = swap(s, new RegExp(`\\b(?!dia )(${DAY},? )(${LW}|${HW}|\\d{1,2}) e (${MW}|[0-5]\\d)(?= ${GOES} |$|[,.])`), (m, own) => (hour(m[2]!) > 23 ? null : `${own.slice(0, m[1]!.length)}às ${hour(m[2]!)}:${two(/\d/.test(m[3]!) ? Number(m[3]) : mins(m[3]!))}`));
  // "Cinema 7 e meia sexta".
  s = swap(s, new RegExp(`(?<=[a-z]{4} )(?<!\\b(?:nota|media|tirei|tirar|capitulo|pagina|idade) )(${LW}|\\d{1,2}) e meia(?= (?:n[ao] )?${DAY}(?: |$))`), (m) => `às ${hour(m[1]!)}:30`);
  // "Quinta 9h às 11h30 aula de desenho e 14h dentista".
  s = swap(s, new RegExp(`(?<=[a-z]{3}) e (?=${MARKED} [a-z]{4})`), () => ' e às ');
  // "Dentista amanhã umas 4".
  s = swap(s, new RegExp(`\\b(${DAY} )(?:tipo )?umas (\\d{1,2})(?= ${GOES} |$|[,.])`), (m, own) => `${own.slice(0, m[1]!.length)}umas ${m[2]}h`);

  /* ---------- Começo e fim ---------- */
  // "Da uma às três", "de uma até as duas e meia".
  s = swap(s, new RegExp(`\\b(?:das?|de) (uma)(?: hora)?(?: e (${MW}))? (?:ate as|ate|as|a) (${LW}|\\d{1,2})(?![:\\dh])(?: horas?)?(?: e (${MW}))?(?![a-z])`), (m) => `das ${m[2] ? `1:${two(mins(m[2]))}` : 1} às ${hour(m[3]!)}${m[4] ? `:${two(mins(m[4]))}` : ''}`);
  // "Entre as duas e as quatro".
  s = swap(s, new RegExp(`\\bentre as (${LW}|\\d{1,2})(?: horas?)?(?: e (meia))? e as (${LW}|\\d{1,2})(?![:\\dh])(?: horas?)?(?: e (meia))?(?![a-z])`), (m) => `das ${hour(m[1]!)}${m[2] ? ':30' : ''} às ${hour(m[3]!)}${m[4] ? ':30' : ''}`);
  // "Amanhã 14h às 16h", "sexta 14h-16h": falta só o "das".
  s = swap(s, new RegExp(`(?<![\\d:])(?<!\\b(?:das?|de|do|desde|desde as|ate|ate as|as|entre|entre as|pelas|umas|por|durante|e|volta das) )(${MARKED}) ?(?:-|as|ate as|ate|a) ?(${MARKED}|24h)`), (m) => `das ${m[1]!.replace(/\s/g, '')} às ${m[2]!.replace(/\s/g, '')}`);
  // "Jogo amanhã de 2 a 4": depois do dia é hora, e não placar nem data.
  s = swap(s, new RegExp(`\\b((?:hoje|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)? )de (\\d{1,2}) a (\\d{1,2})(?=$|[,.]| ${GOES} )`), (m, own) => `${own.slice(0, m[1]!.length)}das ${m[2]} às ${m[3]}`);
  // "Das 20h à meia-noite": o fim do dia.
  s = swap(s, new RegExp(`\\b(das (?:\\d{1,2}|${LW})(?::\\d\\d|h(?:\\d\\d)?| horas)?${PART}?) (?:ate a|ate|as|a) meia[- ]noite(?! e )`), (m, own) => `${own.slice(0, m[1]!.length)} às 24h`);
  if (!told) {
    // "Aula amanhã até meio-dia": só o fim, como "até as 12".
    if (!/\b(?:as|das?|do|de) (?:\d|mei[oa])/.test(flat(s))) s = swap(s, /\bate (?:o )?meio[- ]dia$/, () => 'até as 12');
    // "Hoje à meia-noite" é a virada para amanhã.
    s = swap(s, /\bhoje (?:a )?meia[- ]noite(?: e (meia))?(?! e )/, (m) => `amanhã às 0${m[1] ? ':30' : 'h'}`);
    s = startAndEnd(s);
  }

  // "Acordar amanhã às seis e quarenta" é de manhã, com o dia antes ou depois da hora.
  s = swap(s, new RegExp(`\\b((?:acordar|levantar|despertar) (?:${DAY}) as )(${LW}|\\d{1,2})((?::\\d\\d|h(?:\\d\\d)?| horas?)?(?: e (?:meia|${MW}))?)$`), (m, own) => (hour(m[2]!) > 3 && hour(m[2]!) < 12 ? `${own} da manhã` : null));

  /* ---------- Parte do dia junto com a hora ---------- */
  // "No final da tarde", "na parte da tarde".
  s = swap(s, /\b(?:n[ao] |pel[ao] |durante [ao] )?(?:parte|periodo) da (manha|tarde|noite)\b/, (m) => (m[1] === 'manha' ? 'de manhã' : `de ${m[1]}`));
  const near: Record<string, string> = { 'i manha': '8h', 'f manha': '11h', 'i tarde': '14h', 'f tarde': '17:30', 'i noite': '19h', 'f noite': '22h' };
  s = swap(s, /\b(?:n?o|pel[ao]|la pelo) (fim|final|finalzinho|comeco|comecinho|inicio) da (manha|tarde|noite)\b/, (m) => `umas ${near[`${/^f/.test(m[1]!) ? 'f' : 'i'} ${m[2]}`]}`);
  // "Amanhã cedo", "amanhã de manhã cedinho às 8". Acordar e dormir cedo já têm a leitura deles.
  if (!/\b(?:acord|levant|dormi|deit)/.test(flat(s))) s = swap(s, new RegExp(`\\b(${DAY})(?: de manha)?,? (?:(?:bem|muito|logo|mais) )?ced(?:o|inho)(?![a-z])`), (m, own) => `${own.slice(0, m[1]!.length)} de manhã`);
  // "Amanhã de manhã às 9", "festa sábado à noite às 8": a parte do dia é da hora, e não do nome.
  s = swap(s, new RegExp(`(?<=^|${DAY},? )(?:de|a|pela) (manha|tarde|noite),? ((?:as|umas|la pelas|pelas) )(\\d{1,2}|${LW})((?::\\d\\d|h(?:\\d\\d)?| horas?)?(?: e (?:meia|${MW}))?)(?![a-z\\d:])(?!${PART}| (?:as|ate|a) (?:as )?\\d)`), (m, own) => {
    const h = hour(m[3]!);
    const at = end(own, m[2]!.length + m[3]!.length + m[4]!.length);
    return h === 12 || h === 0 ? null : h > 12 ? at : `${at} da ${m[1] === 'manha' ? 'manhã' : m[1]}`;
  });

  /* ---------- Quanto dura ---------- */
  s = swap(s, /\b(?:durante )?o dia (?:inteir|tod)(?:o|inho)\b/, (m) => (/^o dia (?:inteiro|todo)$/.test(m[0]) ? null : 'o dia inteiro'));
  s = swap(s, /\bdurante (o|a) (?=(?:dia|semana|tarde|noite) (?:inteir|tod))/, (m, own) => end(own, m[1]!.length + 1));
  s = swap(s, new RegExp(`\\b(?:durante|com duracao de|com (?:uma )?duracao (?:de )?) ?(${LONG})(?![a-z])`), (m, own) => `por ${end(own, m[1]!.length)}`);
  s = swap(s, new RegExp(`\\bcom (${LONG}) de duracao\\b`), (m, own) => `por ${own.slice(4, 4 + m[1]!.length)}`);
  if (!told) s = swap(s, new RegExp(`(?<=[a-z\\d]),? (?:que |e )(?:(?:vai|deve) )?(?:dura|durar|demora|demorar) (?:uns |umas )?(${LONG})(?![a-z])`), (m, own) => ` por ${end(own, m[1]!.length)}`);
  // "Reunião de duas horas amanhã às 4", "terminar a redação em duas horas". "De duas em duas horas" é repetição.
  if (!told && /\bas \d|^[a-z]+[aei]r\b/.test(flat(s)) && !SOON.test(flat(s))) s = swap(s, new RegExp(`(?<=[a-z]{3}) (?<!\\b(?:partir|volta|cerca|depois|antes|dentro) )(?:de|em) (${LONG})(?=$|[,.]| (?:${DAY}|n[ao]|as \\d))(?! as (?:${LW})\\b)`), (m, own) => (/ de \S+ em /.test(flat(s)) ? null : ` por ${end(own, m[1]!.length)}`));
  s = swap(s, new RegExp(`\\bde (${LW}) em \\1 horas\\b`), (m) => `de ${hour(m[1]!)} em ${hour(m[1]!)} horas`);
  // "Estudar amanhã às 3 uma hora".
  s = swap(s, new RegExp(`\\b((?:as|pelas) ${CLOCK},? )(${LONG})$`), (m, own) => `${own.slice(0, m[1]!.length)}por ${end(own, m[2]!.length)}`);

  /* ---------- Daqui a pouco ---------- */
  if (!told) {
    // "Em 20 minutos tenho dentista", "ligar pra Ana em 20 minutos". "Ler 10 páginas em 20 minutos" é quanto dura.
    s = swap(s, new RegExp(`^(?:dentro de|em) (${LONG}),? (?=(?:${GOES}|ligar|sair|chegar|buscar|encontrar|voltar) )`), (m, own) => `daqui a ${own.slice(own.indexOf(' ', /^dentro/i.test(own) ? 7 : 0) + 1, own.indexOf(' ', /^dentro/i.test(own) ? 7 : 0) + 1 + m[1]!.length)} `);
    s = swap(s, new RegExp(`^((?:(?:eu )?(?:tenho|tem) (?!que |de )|(?:(?:eu )?(?:vou|preciso|quero) )?(?:ligar|sair|chegar|buscar|encontrar|voltar) )[^\\d,.]*?)(?:dentro de|em) (${LONG})$`), (m, own) => `${own.slice(0, m[1]!.length)}daqui a ${end(own, m[2]!.length)}`);
    s = swap(s, new RegExp(`^(?:mais tarde|logo mais|ja ja|daqui a pouqui?nho),? (?=${GOES} )`), () => 'hoje ');
    s = swap(s, new RegExp(`^hoje (?:mais tarde|logo mais|ja ja),? (?=${GOES} )`), () => 'hoje ');
  }
  return s;
}

/** "Às 2 vou jogar bola até as 5", "começa às 2 e termina às 4": uma coisa só, com começo e fim. */
function startAndEnd(s: string): string {
  const p = flat(s);
  const T = `(?:${CLOCK}|(?:${LW})(?: e meia)?${PART}?(?![a-z]))`;
  const starts = [...p.matchAll(new RegExp(`\\b(?:(?:que )?comeca(?:ndo)? )?as (${T})`, 'g'))];
  if (/\b(?:das|entre|desde|foco|focar|comecou|comecei)\b/.test(p) || !starts.length) return s;
  const a = starts[0]!;
  const from = a.index + a[0].length;
  const b = new RegExp(`,? (?:e )?(?:(?:(?:vai|fica|ficar|fico) )?ate (?:as? )?|(?:(?:vou |vai )?(?:termina|acaba|parar|paro|terminar|acabar)) (?:as? )?)(?:(meia[- ]noite)|(${T}))(?=$|[,.;]| ${GOES} )`).exec(p.slice(from));
  if (!b) return s;
  // Sem o "as" nem o "h", "até 20" pode ser página. E outra hora no meio é outra coisa.
  if (!b[1] && !/ as? /.test(b[0]) && !new RegExp(MARKED).test(b[2]!)) return s;
  if (starts.length > 1 && starts[1]!.index < from + b.index) return s;
  // Entre o começo e o fim só cabe uma coisa.
  if (/[,;.\n]| (?:e|depois|ai) /.test(p.slice(from, from + b.index))) return s;
  const num = (own: string) => own.replace(new RegExp(`^(${LW})(?![a-z])`), (w) => String(LOW[w]));
  const first = num(p.slice(from - a[1]!.length, from));
  const last = b[1] ? '24h' : num(b[2]!);
  return `${s.slice(0, a.index)}das ${first} às ${last}${s.slice(from, from + b.index)}${s.slice(from + b.index + b[0].length)}`;
}
