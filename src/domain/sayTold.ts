import { myPast, theirPast, toWe, wePast } from './pastVerbs';
import { flat, once } from './swap';

/*
 * O dia contado de um fôlego só, sem vírgula: "a gente foi no mercado comeu pastel e minha mãe me buscou às 5".
 * Aqui a frase ganha os pontos que o ditado não pôs, e cada pedaço fica com o seu lugar, a sua parte do dia e a sua hora.
 * Só mexe no que já aconteceu; rodar duas vezes não muda nada.
 */

/** Como o `swap` comum, mas olhando a frase inteira: o que vem antes conta mesmo depois de uma troca recusada. */
function swap(s: string, re: RegExp, by: (m: RegExpExecArray, own: string) => string | null): string {
  const all = new RegExp(re.source, 'g');
  for (let i = 0, from = 0; i < 60; i++) {
    all.lastIndex = from;
    const p = flat(s);
    const m = all.exec(p);
    if (!m) break;
    const v = by(m, s.slice(m.index, m.index + m[0].length));
    if (v !== null) s = s.slice(0, m.index) + v + s.slice(m.index + m[0].length);
    if (v === null) {
      const gap = p.indexOf(' ', m.index + 1);
      if (gap < 0) break;
      from = gap;
    } else from = m.index + Math.max(1, v.length);
  }
  return s;
}

const ONES: Record<string, number> = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const N = `(?:${Object.keys(ONES).join('|')}|1\\d|2[0-3]|\\d)`;
const num = (w: string) => ONES[w] ?? Number(w);
const T = `(?:${N}(?::\\d\\d|h\\d\\d|h| horas?)?(?: e (?:meia|\\d\\d|quinze))?|(?:ao )?meio[- ]dia(?: e meia)?|(?:a )?meia[- ]noite)`;
/** Um horário dito inteiro: "às 3", "das 2 às 4", "umas 8 e meia", "meio-dia". */
const AT = `(?:d[ae]s? ${T} (?:as|ate as|ate|a) ${T}|(?:as|umas|la pel[ao]s?|la por|por volta das?|perto das|pelas) ${T}|(?:ao )?meio[- ]dia(?: e meia)?|(?:a )?meia[- ]noite)`;
const PART = '(?:de manha|pela manha|a tarde|de tarde|pela tarde|a noite|de noite|pela noite|de madrugada)';
const END = '(?![a-z\\d:])';
const DAYS = 'segunda|terca|quarta|quinta|sexta|sabado|domingo';
const HOLDS = /\b(?:que|porque|pq|quando|quem|enquanto|onde|se|como|nao|qual|quanto|pois|durante)$/;
/** Entram entre quem fez e o verbo: "a gente também já foi". */
const SMALL = '(?:(?:nao|ja|tambem|so|ainda|ate|quase|me|nos|se|te|logo) )*';
const KIN = '(?:mae|pai|irma|irmao|irmaos|irmas|avo|avos|vo|tia|tio|tios|tias|prima|primo|primos|primas|amiga|amigo|amigos|amigas|professora?|treinador|treinadora|medic[oa]|dentista|vizinh[oa]|padrinho|madrinha|namorad[oa]|mamae|papai|familia|time|turma|colegas?)';
const PERSON = new RegExp(`^(?:(?:[oa]s? )?(?:meus?|minhas?) [a-z]+|(?:[oa]s? |um |uma )?${KIN}(?: de [a-z]+)?|el[ea]s?|[oa]s? [a-z]+|[a-z]+) ${SMALL}([a-z]+)${END}`);
const FEEL = '(?:bom|boa|legal|otim[oa]|incrivel|ruim|chat[oa]|pessim[oa]|normal|cansativ[oa]|tranquil[oa]|corrid[oa]|dificil|facil|divertid[oa]|massa|top|demais|maravilhos[oa]|pesad[oa]|especial)';
const VERY = '(?:(?:muito|bem|super|mais ou menos|meio|tao|um pouco) )*';

const mine = (w: string) => myPast(w) || wePast(w);
const wordsOf = (p: string) => p.split(/[^a-z0-9]+/).filter(Boolean);

/** A frase conta o que já aconteceu? Pergunta, nota e pedido ficam como estão. */
function told(p: string): boolean {
  // Aula e placar têm leitura própria.
  if (/^(?:hoje )?(?:n[oa] |em )(?:aula de )?[a-z]+,? (?:a gente )?(?:vimos|vi|viu|aprendi|aprendemos|aprendeu|falamos|falou|comecamos|comecou|estudamos|estudou)\b/.test(p) || /^nao entendi\b/.test(p) || /\b\d+ (?:a|x) \d+,? (?:nao|quer dizer|digo)\b/.test(p)) return false;
  if (p.includes('?') || p.length > 1500 || /^(?:nota|anota|anotar|frase|lista|objetivo|meta|habito|tarefa|lembr\w*|ideia|acabei|terminei)\b/.test(p)) return false;
  const w = wordsOf(p);
  return /^(?:hoje )?(?:a gente |nos )?(?:marcou|combinou|marcamos|combinamos) de /.test(p) || w.some((x, i) => (mine(x) || (w[i - 1] === 'gente' && !!toWe(x)) || x === 'teve' || x === 'veio') && !HOLDS.test(w.slice(0, i).join(' '))) || new RegExp(`\\b(?:${KIN}|ele|ela) ${SMALL}[a-z]+(?:ou|eu|iu|foi|fez)\\b`).test(p) || new RegExp(`^(?:hoje|ontem|(?:o|meu) dia|hoje o dia) (?:foi|tava|estava) `).test(p);
}

/* ---------- O que a pessoa corrigiu enquanto falava ---------- */
function corrected(s: string): string {
  const OOPS = ',? (?:ah |nao,? |opa )?(?:nao|quer dizer|pera|perai|espera|alias|digo|desculpa|ou melhor)(?: (?:foi|era))?,? ';
  s = swap(s, new RegExp(`\\bd[ae]s? ${T} (?:as|ate as|ate) ${T}${OOPS}(?=d[ae]s? ${T} (?:as|ate as|ate) )`), () => '');
  s = swap(s, new RegExp(`\\bas ${T}${OOPS}(?=as ${T}${END})`), () => '');
  return swap(s, new RegExp(`\\b(fui|fomos|voltei|cheguei|passei) (?:n[oa]|pr[oa]|ao) [a-z]+${OOPS}(?=(?:n[oa]|pr[oa]|ao) [a-z]+)`), (m, own) => `${own.slice(0, m[1]!.length)} `);
}

/* ---------- A hora dita sem "às" ---------- */
const REACH = '(?:cheguei|chegamos|voltei|voltamos|sai|saimos|acordei|acordamos|levantei|almocei|almocamos|jantei|jantamos|lanchei|lanchamos|tomei cafe|tomamos cafe)';
const PLACE = '(?: (?:em casa|(?:pra|para|de|da|do|na|no|pro|ao) (?:minha )?[a-z]+(?: d[aeo] [a-z]+)?))?';
function clocks(s: string): string {
  // "Quando deu cinco horas eu fui no treino".
  s = swap(s, new RegExp(`(?<=^|[a-z\\d.,] )(?:quando )?(?:deu|deram) (${N})(?:h| horas?)?( e meia)?,? (?:(?:e|ai) )?(?=(?:eu |a gente )?[a-z]+)`), (m) => `às ${num(m[1]!)}h${m[2] ? '30' : ''} `);
  // "Cheguei em casa uma hora", "almocei lá pela uma e meia": chegar e comer têm hora, e não duração.
  const late = /\b(?:noite|festa|balada|madrugada)\b/.test(flat(s));
  s = swap(s, new RegExp(`\\b(${REACH}${PLACE}) (?:a |as |la pela |pela |umas? (?=uma)|por volta da )?(${N})( horas?|h)?(?: e (meia|quinze|\\d\\d))?(?: horas?)?(?= da (?:manha|tarde|noite)|(?! (?:atrasad|depois|antes|mais|de|vezes|da |minutos|reais|capitul|pagin))[,.]?(?: |$))`), (m, own) => {
    if (!m[3] && !m[4] && m[2] !== 'uma' && m[2] !== '1') return null;
    if (/^\d/.test(m[2]!) && !m[3] && !m[4]) return null;
    // "Almocei uma pizza": não é hora.
    const after = flat(s).slice(m.index + m[0].length, m.index + m[0].length + 16);
    if (!m[3] && !m[4] && !/\b(?:a|as|pela) $/.test(own.slice(0, m[1]!.length + 1 + m[0].length - m[1]!.length - 1 - m[2]!.length).toLowerCase()) && /^ (?!e |ai |depois |li |vi |fui )[a-z]/.test(after) && !mine(wordsOf(after)[0] ?? '')) return null;
    const h = num(m[2]!) + (num(m[2]!) <= 1 && !late && !/^ da /.test(after) && !/^(?:acord|levant)/.test(m[1]!) ? 12 : 0);
    return `${own.slice(0, m[1]!.length)} às ${h}${m[4] ? `:${m[4] === 'meia' ? '30' : m[4] === 'quinze' ? '15' : m[4]}` : 'h'}`;
  });
  // "Fui na academia 6 horas da manhã", "fui na academia 18 30".
  s = swap(s, new RegExp(`(?<=[a-z]) (?<!\\b(?:as|das|ate|umas|pelas|a|la|por|de|dia|pela) )(${N})(?: horas?|h)(?: e (meia))? (?=da (?:manha|tarde|noite))`), (m) => ` às ${num(m[1]!)}${m[2] ? ':30' : 'h'} `);
  return swap(s, new RegExp(`\\b((?:fui|fomos|${REACH})${PLACE}) (1\\d|2[0-3]|\\d) ([0-5]\\d)(?=$|[,.]| (?:e|ai|depois)\\b)`), (m, own) => `${own.slice(0, m[1]!.length)} às ${m[2]}:${m[3]}`);
}

/* ---------- A parte do dia ---------- */
const OF: Record<string, string> = { manha: 'da manhã', tarde: 'da tarde', noite: 'da noite', madrugada: 'da madrugada' };
function parts(s: string): string {
  const past = (w: string) => mine(w) || w === 'teve';
  // "De tarde umas 4", "de manhã umas 8 e meia": a hora já diz tudo, com o lado certo do dia.
  s = swap(s, new RegExp(`(?<=[a-z] )${PART},? ((?:as|umas|la pelas|pelas) ${T})${END}(?! da (?:manha|tarde|noite))`), (m, own) => `${own.slice(own.length - m[1]!.length)} ${OF[/manha|tarde|noite|madrugada/.exec(m[0])![0]]}`);
  // "À tarde, estudei das 2 às 4".
  s = swap(s, new RegExp(`((?:^|[.;] ?)(?:e |ai )?)(${PART}),? ((?:eu |a gente |nos )?(?:me )?([a-z]+)(?: (?!as\\b|das\\b|umas\\b|e\\b|depois\\b|ai\\b)[a-z]+)* (?:d[ae]s? ${T} (?:as|ate as|ate) ${T}|(?:as|umas) ${T}))${END}(?! da (?:manha|tarde|noite))`), (m, own) => {
    if (!past(m[4]!) && !theirPast(m[4]!)) return null;
    const lead = m[1]!.length;
    return `${own.slice(0, lead)}${own.slice(own.length - m[3]!.length)} ${OF[/manha|tarde|noite|madrugada/.exec(m[2]!)![0]]}`;
  });
  // "Estudei de manhã e de tarde eu joguei", "fui pra escola de manhã de tarde fui no treino": começa outra coisa.
  s = swap(s, new RegExp(`(?<=[a-z\\d]),?( e| ai| depois)* (${PART})(?=,? ((?:eu |a gente |nos )?(?:me )?)([a-z]+)${END})`), (m, own) => {
    if (!past(m[4]!) && !(m[3]!.includes('gente') && toWe(m[4]!))) return null;
    const before = flat(s).slice(0, m.index + 1);
    if (!wordsOf(before).some((w) => mine(w) || theirPast(w)) || /\b(?:hoje|ontem)$/.test(before)) return null;
    // "Fui na igreja de manhã almocei na minha avó": a manhã é da igreja, e ninguém almoça de manhã.
    if ((!m[1] && /manha/.test(m[2]!)) || (/^almo/.test(m[4]!) && !/tarde/.test(m[2]!))) return null;
    return `. ${own.slice(own.length - m[2]!.length)}`;
  });
  s = swap(s, new RegExp(`(?:^|[.;] ?)${PART}, (?=(?:eu |a gente )?[a-z]+)`), (_, own) => `${own.slice(0, -2)} `);
  // "Antes do jantar eu toquei violão": quando foi fica no fim do nome.
  s = swap(s, /((?:^|[.;] ?|\bai )(?:(?:hoje|ontem) )?)(antes d[aeo]s? [a-z]+),? ((?:eu )?([a-z]+)(?:(?! (?:e|ai|depois|dai)\b)[^,.;\n])*)/, (m, own) => {
    if (!past(m[4]!)) return null;
    const a = m[1]!.length;
    return `${own.slice(0, a)}${own.slice(own.length - m[3]!.length)} ${own.slice(a, a + m[2]!.length).toLowerCase()}`;
  });
  return swap(s, /(^|[.;] ?| e | ai )mais cedo,? (?:eu )?([a-z]+)/, (m, own) => (past(m[2]!) ? `${own.slice(0, m[1]!.length)}${own.slice(own.length - m[2]!.length)}` : null));
}

/* ---------- O lugar dito antes ---------- */
const NOT_PLACE = new RegExp(`^(?:${DAYS}|manha|tarde|noite|meio|fim|final|comeco|inicio|ferias|dia|hora|verdade|ano|mes|semana|feriado|vespera|minha|meu|quinta|outro|outra|mesmo|mesma|proximo|ultimo|ultima|primeiro|primeira)$`);
function places(s: string): string {
  const SPOT = '(?:em casa|na casa d[aeo] (?:minha |meu )?[a-z]+|n[oa]s? [a-z]+)';
  return swap(s, new RegExp(`((?:^|[.,;] ?|(?<=[a-z\\d]) )(?:(?:e|ai|dai|depois|hoje|ontem) )*)(?:la )?(${SPOT})( hoje| ontem)?,? ((?:eu |a gente |nos )?(?:me )?(?:ja )?)([a-z]+)((?:(?! (?:e|ai|depois|dai)\\b)[^,.;\\n])*)`), (m, own) => {
    const spot = m[2]!;
    const verb = m[5]!;
    if (!(mine(verb) || verb === 'teve' || (m[4]!.includes('gente') && toWe(verb))) || NOT_PLACE.test(spot.split(' ').at(-1)!) || NOT_PLACE.test(spot.split(' ')[1]!)) return null;
    const before = flat(s).slice(0, m.index + m[1]!.length);
    const a = m[1]!.length + (m[0].slice(m[1]!.length).startsWith('la ') ? 3 : 0);
    const name = spot.split(' ').at(-1)!;
    const again = new RegExp(`\\b(?:[nd][oa]|pr[oa]|para|ao?|em|num|numa|minha|d[oa]|o|a) ${name}\\b`).test(before);
    // "Fui no mercado na farmácia comprei pão": sem "e" nem "eu", o lugar é do verbo de antes.
    const opens = !before.trim() || /(?:[.,;]|\b(?:e|ai|dai|depois|hoje|ontem)) *$/.test(before);
    // "Tive aula de português no recreio joguei bola": aula não é no recreio.
    const pause = /^(?:recreio|intervalo)$/.test(name) && /\btive (?:aula|prova)s? (?:(?!\b[a-z]+ei\b)[^.;])*$/.test(before);
    if (!opens && !pause && !(again && m[4])) return null;
    const who = own.slice(a + spot.length + (m[3]?.length ?? 0)).replace(/^,? /, '');
    const lead = pause && !opens ? '. ' : own.slice(0, m[1]!.length);
    const day = m[3] ? `${m[3].trim()} ` : '';
    if (again && before.trim()) return `${lead.replace(/[\s,.;]*(?:(?:e|ai|aí|dai|daí|depois) )*$/i, '')}. lá ${m[4]!.trim() && !/^me/.test(m[4]!) ? '' : 'eu '}${who}`;
    // O verbo seguinte começa outra coisa: o lugar fica com o primeiro.
    const w = [...flat(who).matchAll(/[a-z]+/g)];
    const first = w.findIndex((x) => x[0] === verb);
    const next = w.slice(first + 1).find((x) => mine(x[0]) && !HOLDS.test(flat(who).slice(0, x.index).trim()));
    const cut = next ? next.index : who.length;
    const head = who.slice(0, cut).replace(/\s+(?:eu)?\s*$/i, '');
    const put = own.slice(a, a + spot.length);
    return `${lead}${day}${head} ${put.charAt(0).toLowerCase()}${put.slice(1)}${next ? ` ${who.slice(cut)}` : ''}`;
  });
}

/* ---------- Comentários colados ---------- */
function comments(s: string): string {
  // "Hoje foi um dia ruim briguei com meu irmão", "tô estressado tive prova": o humor é uma coisa, o que fez é outra.
  s = swap(s, new RegExp(`((?:^|[.;] ?)(?:querido diario,? )?(?:(?:hoje|ontem|o dia|meu dia)(?: eu)? )+(?:foi|tava|estava|to|tou|estou) (?:um dia )?${VERY}${FEEL}|(?:^|[.;] ?)(?:hoje )?(?:eu )?(?:to|tou|estou) ${VERY}[a-z]+(?:ad[oa]|id[oa]|iz|te))(?:,| e)? (?=(?:eu |a gente )?(?:me )?([a-z]+)${END})`), (m, own) => (mine(m[2]!) || flat(s).slice(m.index + m[0].length).startsWith('a gente ') ? `${own.slice(0, m[1]!.length)}. ` : null));
  s = once(s, /^(hoje (?:e|foi) feriado)(?:,| e)? (?=(?:eu )?(?:me )?[a-z]+(?:ei|i|ui|iz)\b)/, () => '');
  s = once(s, /^feriado,? (?=(?:eu )?[a-z]+(?:ei|i|ui|iz)\b)/, () => '');
  s = once(s, /^querido diario[,.]? (?=\S)/, () => '');
  // "Fui no treino das 5 às 6 foi muito bom": quem foi bom foi o treino.
  s = swap(s, new RegExp(`\\b(fui|fomos|foi) (n[oa]|pr[oa]) ([a-z]+)((?: ${AT})?),?(?: e)? foi (?=${VERY}${FEEL}${END})`), (m, own) => {
    const at = m[0].indexOf(` ${m[3]!}`) + 1;
    return `${own.slice(0, at + m[3]!.length + m[4]!.length)}. ${/a$/.test(m[2]!) ? 'a' : 'o'} ${own.slice(at, at + m[3]!.length)} foi `;
  });
  s = swap(s, new RegExp(`\\b(tive|teve|fiz) ((?:uma? )?(prova|aula|treino|jogo|ensaio|apresentacao|reuniao|festa|trabalho))((?: d[aeo] [a-z]+)?(?: ${AT})?),?(?: (?:e|que))? foi (?=${VERY}${FEEL}${END})`), (m, own) => `${own.slice(0, m[1]!.length + 1 + m[2]!.length + m[4]!.length)}. ${/^(?:treino|jogo|ensaio|trabalho)$/.test(m[3]!) ? 'o' : 'a'} ${m[3] === 'apresentacao' ? 'apresentação' : m[3] === 'reuniao' ? 'reunião' : m[3]} foi `);
  s = swap(s, /(?<=[a-z\d]),?(?: e| mas)?(?= (?:eu )?acho que (?:fui|foi|me sai) )/, (m) => (wordsOf(flat(s).slice(0, m.index)).some((w) => mine(w) || w === 'teve') ? '.' : null));
  // "Quando cheguei em casa almocei": são duas coisas. "Quando chegou foi direto pro mar": só a segunda.
  s = swap(s, /(?<=^|[a-z\d.,] )(?:assim que|quando) (?:eu |a gente )?([a-z]+) ((?:eu |a gente )?)([a-z]+)(?![a-z])/, (m, own) => ((mine(m[1]!) || toWe(m[1]!)) && (mine(m[3]!) || toWe(m[3]!)) ? own.slice(own.length - m[3]!.length - m[2]!.length) : null));
  s = swap(s, /(?<=^|[.;] ?|\b(?:ai|depois|e) )(?:assim que|quando) (?=(?:eu |a gente )?([a-z]+)\b([^.;\n]*))/, (m) => {
    const w = wordsOf(m[2]!);
    return (mine(m[1]!) || toWe(m[1]!)) && w.some((x) => mine(x)) ? '' : null;
  });
  return swap(s, /(?<=^|[.;] ?|\b(?:ai|depois|e) )enquanto (?:eu )?[a-z]+(?:ava|ia)(?: [a-z]+){0,3}?,? (?=(?:eu )([a-z]+)\b)/, (m) => (mine(m[1]!) ? '' : null));
}

/* ---------- Um verbo para várias coisas ---------- */
function lists(s: string): string {
  for (let i = 0, was = ''; i < 5 && was !== s; i++) [was, s] = [s, oneMore(s)];
  return s;
}
function oneMore(s: string): string {
  // "Fui no mercado depois na farmácia", "fiz a lição de matemática depois a de português".
  s = swap(s, /\b(fui|fomos|passei|passamos) ((?:n[oa]|pr[oa]|ao?) (?:(?!\b(?:fui|fomos|passei|passamos)\b)[^.,;\n])*?),?( e)? depois ((?:n[oa]|pr[oa]|ao?) ([a-z]+)(?: d[aeo] [a-z]+)?)(?=$|[,.;]| (?:e|ai|depois|as|das|umas|la|voltei|voltamos|cheguei|chegamos|fui|fomos)\b)/, (m, own) => {
    if (NOT_PLACE.test(m[5]!) || wordsOf(m[2]!).some(mine)) return null;
    return `${own.slice(0, own.length - m[4]!.length)}${m[1]} ${own.slice(own.length - m[4]!.length)}`;
  });
  s = swap(s, /\b(fiz|estudei|li|vi|terminei|entreguei|visitei|visitamos|vimos|comi|comemos|comprei|compramos) ((?:(?!\b(?:fiz|estudei|li|vi|terminei|entreguei|visitei|visitamos|vimos|comi|comemos|comprei|compramos)\b)[^.,;\n])*?),?( e)? depois ((?:[oa] de|uma?) [a-z]+)(?=$|[,.;]| (?:e|ai|depois)\b)/, (m, own) => (wordsOf(m[2]!).some(mine) ? null : `${own.slice(0, own.length - m[4]!.length)}${m[1]} ${own.slice(own.length - m[4]!.length)}`));
  // "Estudei matemática das 2 às 3 português das 3 às 4 e história das 4 às 5".
  const NAME = `((?:(?:de|n[oa]|pr[oa]|ao?|o) )?(?!(?:e|eu|ai|depois|as|das|ate|umas|com|da|do|hoje|ontem|amanha|meia|para|pra|mas|sem|em|por|que|quando)\\b)[a-zç]{3,}(?: d[aeo] [a-z]{3,})?)`;
  return swap(s, new RegExp(`(?<![a-z])([a-z]+) ((?:(?!\\b(?:e|ai|depois)\\b)[^.,;\\n\\d])*?)(${AT})(?:,? e |, | (?:e )?depois | )${NAME} (?=${AT}${END})`), (m, own) => {
    if (!mine(m[1]!) || /^(?:acordei|dormi|voltei|cheguei|sai|levantei)$/.test(m[1]!) || wordsOf(`${m[2]} ${m[4]}`).some((w) => mine(w) || theirPast(w) || w === 'vou' || w === 'tenho' || w === 'quero')) return null;
    const head = own.slice(0, m[1]!.length);
    const whole = own.slice(0, m[1]!.length + 1 + m[2]!.length + m[3]!.length);
    const name = own.slice(own.length - 1 - m[4]!.length, own.length - 1);
    // "Tive aula de inglês às 2 e de violão às 4".
    const of = /^de /.test(m[4]!) ? /^(.*?) ?\bde /.exec(own.slice(m[1]!.length + 1, m[1]!.length + 1 + m[2]!.length))?.[1] : undefined;
    return `${whole}. ${head.toLowerCase()} ${of ? `${of} ` : ''}${name} `;
  });
}

/* ---------- Dinheiro no meio do dia ---------- */
function money(s: string): string {
  const day = /^(?:ontem|anteontem)\b/.exec(flat(s));
  // "Fui no cinema às 3 e gastei 50 reais": o gasto foi no cinema.
  s = swap(s, new RegExp(`\\b(fui|fomos) (n[oa]|ao?) ([a-z]+)((?: ${AT})?),?(?: e)? gastei (\\d+(?:,\\d\\d)?)(?: reais)?(?= (?:e|ai|depois)\\b|$|[.,])`), (m, own) => {
    const at = m[0].indexOf(` ${m[3]!}`) + 1;
    const name = own.slice(at, at + m[3]!.length);
    return `${own.slice(0, at + m[3]!.length + m[4]!.length)}. gastei ${m[5]} reais ${/a$/.test(m[2]!) ? 'na' : 'no'} ${name}`;
  });
  s = swap(s, new RegExp(`\\b([a-z]+ [oa] ([a-z]+) ${AT}),?(?: e)? custou (\\d+(?:,\\d\\d)?) reais(?=$|[,.])`), (m, own) => (mine(m[1]!.split(' ')[0]!) ? `${own.slice(0, m[1]!.length)}. gastei ${m[3]} reais n${/ a /.test(m[1]!.slice(0, 14)) ? 'a' : 'o'} ${m[2]}` : null));
  s = swap(s, /\b(almocei|jantei|lanchei)( fora)?,? (?:e )?(?:paguei|gastei) (\d+(?:,\d\d)?) reais(?=$|[.,]| (?:e|ai|depois)\b)/, (m, own) => `${own.slice(0, m[1]!.length + (m[2]?.length ?? 0))}. paguei ${m[3]} reais no ${{ almocei: 'almoço', jantei: 'jantar', lanchei: 'lanche' }[m[1]!]}`);
  // "Ganhei 20 reais do meu avô e guardei": o dinheiro é uma linha, o resto é outra.
  return once(s, /^((?:hoje |ontem |anteontem )?(?:eu )?(?:ganhei|recebi|gastei|paguei) \d+(?:,\d\d)? reais(?:(?! (?:e|ai|depois)\b)[^.,;\n\d])*?),? (?:e|ai|depois|e depois) (?=(?:eu )?([a-z]+)\b)/, (m, own) => (mine(m[2]!) && !/^(?:ganhei|recebi|gastei|paguei)$/.test(m[2]!) ? `${own.slice(0, m[1]!.length)}\n${day ? `${own.slice(0, day[0].length).toLowerCase()} ` : ''}` : null));
}

/* ---------- O cochilo ---------- */
function naps(s: string): string {
  const p = flat(s);
  const at = p.search(/\b(?:almocei|almocamos|(?:voltei|cheguei|voltamos) da escola|fui (?:pra|para a|na) escola)\b/);
  if (at < 0) return s;
  return swap(s, new RegExp(`\\bdormi(?= um pouco(?: tipo)? ate| um pouquinho(?: tipo)? ate| (?:por )?(?:meia hora|uma hora|\\d+ minutos)|(?: tipo)? ate (?:as |umas )?[1-7]\\b|(?: tipo)? ate (?:as |umas )?(?:uma|duas|tres|quatro|cinco|seis|sete)\\b| d[ae]s? [1-6]\\b)((?: um pouco| um pouquinho)?(?: tipo)? ate (?:as |umas )?)?(${N})?(?=$|[ ,.h:])`), (m, own) => {
    if (m.index < at || /\b(?:jantei|noite|festa|balada)\b/.test(p.slice(0, m.index))) return null;
    if (!m[1]) return `cochilei${own.slice(5)}`;
    const h = num(m[2] ?? '');
    return h ? `cochilei até as ${h < 12 ? h + 12 : h}${/^[:h\d]/.test(p.slice(m.index + m[0].length)) ? '' : 'h'}` : null;
  });
}

/* ---------- Os pontos que faltam ---------- */
function stops(s: string): string {
  const p = flat(s);
  const w = [...p.matchAll(/[a-z0-9]+/g)].map((m) => ({ at: m.index, w: m[0] }));
  const edits: Array<{ from: number; to: number; text: string }> = [];
  let did = false;
  let who: '' | 'me' | 'we' | 'they' = '';
  /** Onde começa o pedaço novo: pula para trás o "e", o "aí", a hora e a parte do dia ditos antes dele. */
  const cut = (i: number) => {
    let to = i;
    const lead = new RegExp(`(?:\\b(?:e|ai|dai|depois|entao),? |[,.] ?)(${AT}|${PART}|hoje|ontem|anteontem|(?:n[oa] )?(?:${DAYS})) $`).exec(p.slice(0, i));
    const there = /(?<=[a-z\d,.] )(?:la dentro|la) $/.exec(p.slice(0, i));
    if (lead) to = i - lead[1]!.length - 1;
    else if (there) to = there.index;
    const from = p.slice(0, to).replace(/(?:[\s,]+(?:e|ai|dai|depois|entao))*[\s,]*$/, '').length;
    if (from > 0 && !/[.;\n]$/.test(p.slice(0, from))) edits.push({ from, to, text: '. ' });
  };
  const small = (i: number) => {
    let n = i;
    while (w[n] && /^(?:nao|ja|tambem|so|ainda|me|nos|se|te|logo|quase)$/.test(w[n]!.w)) n++;
    return n;
  };
  for (let i = 0; i < w.length; i++) {
    const { at, w: x } = w[i]!;
    const gap = i ? p.slice(w[i - 1]!.at + w[i - 1]!.w.length, at) : '';
    if (/[.;\n]/.test(gap)) did = false;
    const before = p.slice(0, at).trim();
    const held = HOLDS.test(before);
    // "Hoje foi o último dia de viagem arrumei a mala".
    if (x === 'foi' && (/^(?:hoje|ontem|o dia|meu dia)$/.test(before) || new RegExp(`^ ${VERY}${FEEL}${END}`).test(p.slice(at + 3)))) [did, who] = [true, 'they'];
    // "A gente…", "nós…".
    if ((x === 'a' && w[i + 1]?.w === 'gente') || x === 'nos') {
      const v = small(i + (x === 'a' ? 2 : 1));
      if (w[v] && (toWe(w[v]!.w) || (x === 'nos' && wePast(w[v]!.w)))) {
        if (!held && did) cut(at);
        if (!held) [did, who] = [true, 'we'];
        // "Lá a gente nadou": o "a gente" sai do nome, e o verbo precisa dizer que fomos nós.
        if (/\b(?:la|la dentro)$/.test(before) && toWe(w[v]!.w)) edits.push({ from: at, to: w[v]!.at + w[v]!.w.length, text: `nós ${p.slice(w[i + (x === 'a' ? 2 : 1)]!.at, w[v]!.at)}${toWe(w[v]!.w)}` });
        i = v;
        continue;
      }
    }
    // Outra pessoa: "minha mãe me buscou", "o Pedro veio".
    const other = !held && !mine(x) && !/^(?:eu|e|ai|dai|depois|entao|a|o|que|de|do|da|com|pra|para|pro|no|na|em|um|uma|ja|nao|hoje|ontem)$/.test(x) || /^(?:a|o|as|os)$/.test(x) ? PERSON.exec(p.slice(at)) : null;
    if (other && !/\b(?:com|de|d[oa]s?|pr[oa]|para|n[oa]s?|em|por|pel[oa]|que|e [a-z]+ e|uma?|[oa]s?|eu|meus?|minhas?)$/.test(before)) {
      const verb = other[1]!;
      const end = at + other[0].length;
      const head = p.slice(at, at + other[0].length - verb.length);
      const known = /^(?:(?:[oa]s? )?(?:meus?|minhas?) |el[ea]s? )/.test(head) || new RegExp(`^(?:[oa]s? |um |uma )?${KIN}\\b`).test(head);
      const name = /^(?:[oa] )?\p{Lu}/u.test(s.slice(at).replace(/^[oa] (?=\p{Lu})/u, ''));
      // "E o carro quebrou": uma coisa com "o" só começa outra frase depois do "e".
      const lasted = (verb === 'foi' || theirPast(verb)) && /^[oa]s? (?!tarde|noite|manha|gente)/.test(head) && new RegExp(`^ ${AT}`).test(p.slice(end));
      const thing = lasted || (/^[oa]s? (?!tarde|noite|manha|gente)/.test(head) && (!before || /\b(?:e|ai|dai|depois)$/.test(before)));
      const acts = (theirPast(verb) || /^(?:foi|teve|fez|veio)$/.test(verb)) && !/^(?:foi|deu)$/.test(verb) || (verb === 'foi' && known) || lasted;
      // "Tomei café com ele e depois ele saiu": o que o outro foi fazer não é do dia da pessoa.
      if (/^el[ea]s? (?!(?:nao )?(?:me|nos) )/.test(head) && /^(?:foi|saiu|voltou|chegou|ficou|dormiu|entrou)$/.test(verb)) continue;
      if (acts && (known || name || thing) && !HOLDS.test(before)) {
        if (did) cut(at);
        [did, who] = [true, 'they'];
        while (w[i + 1] && w[i + 1]!.at < end) i++;
        continue;
      }
    }
    if (mine(x) && !held) {
      const start = (() => {
        let n = i;
        while (n > 0 && /^(?:eu|me|ja|tambem|so|nos)$/.test(w[n - 1]!.w) && !/[,.;\n]/.test(p.slice(w[n - 1]!.at, w[n]!.at))) n--;
        return n;
      })();
      const lead = p.slice(0, w[start]!.at);
      // Depois de "ele fez…" ou "a gente foi…", quem conta volta a ser a pessoa. Um dia novo também corta.
      if (did && (who === 'they' || who === 'we' || new RegExp(`\\b(?:hoje|ontem|anteontem|(?:n[oa] )?(?:${DAYS})) $`).test(lead))) {
        const day = new RegExp(`(?<=[a-z\\d] )(?:hoje|ontem|anteontem|(?:n[oa] )?(?:${DAYS})) $`).exec(lead);
        if (!HOLDS.test(lead.trim())) cut(day && !/\b(?:foi|e|passad[oa]) $/.test(lead) ? day.index : w[start]!.at);
      } else if (did && /\bnao (?:me )?$/.test(lead)) cut(w[start]!.at);
      [did, who] = [true, wePast(x) && !myPast(x) ? 'we' : 'me'];
      continue;
    }
    // "Fui pra escola mas não fui no treino", "acordei com febre não fui pra escola".
    if (x === 'nao' && !did && mine(w[small(i + 1)]?.w ?? '')) {
      [did, who] = [true, 'they'];
      i = small(i + 1);
      continue;
    }
    if (x === 'nao' && did && w[i + 1] && mine(w[small(i + 1)]?.w ?? '') && !/\b(?:que|porque|se|como|ou)$/.test(before)) {
      let n = i;
      while (n > 0 && /^(?:eu|mas|so)$/.test(w[n - 1]!.w)) n--;
      cut(w[n]!.at);
      i = small(i + 1);
      who = 'they';
      continue;
    }
    if (/^(?:choveu|nevou)$/.test(x) && !held) {
      if (did) cut(at);
      [did, who] = [true, 'they'];
      continue;
    }
    if (held) continue;
    // Continua sendo "a gente": "foi no mercado comeu pastel e voltou" → "comemos", "voltamos".
    if (who === 'we' && theirPast(x) && !/^(?:deu|teve|veio|choveu|nevou|ventou|aconteceu|acabou|comecou|faltou|sobrou|durou|custou|parece\w*)$/.test(x) && !/\b(?:[oa]s?|uma?|meus?|minhas?|[nd][oa]s?|de|que|com)$/.test(before) && !(x === 'foi' && new RegExp(`^ ${VERY}${FEEL}\\b`).test(p.slice(at + 3)))) {
      // "E o carro quebrou": quem quebrou foi o carro.
      if (/\b(?:e|ai|depois) (?:[oa]s?|meus?|minhas?) (?!noite$|tarde$)[a-z]+$/.test(before)) continue;
      const regular = toWe(x);
      if (!regular) continue;
      // O "ç" de "almoçou" fica.
      const v = /(?:ou|eu|iu)$/.test(x) && regular.slice(0, x.length - 2) === x.slice(0, -2) ? `${s.slice(at, at + x.length - 2)}${regular.slice(x.length - 2)}` : regular;
      if (did) cut(at);
      edits.push({ from: at, to: at + x.length, text: v });
      continue;
    }
    if (x === 'teve' && did && !/\b(?:gente|[a-z]*(?:mae|pai|irmao|irma)|ele|ela)$/.test(before)) {
      cut(at);
      who = 'they';
    }
    if (x === 'teve') did = true;
  }
  let out = s;
  for (const e of edits.sort((a, b) => b.from - a.from || b.to - a.to)) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  return out;
}

/** O que está acontecendo ou ainda falta, colado no que já foi: "almocei tô estudando", "fiz a lição falta o trabalho". */
function still(s: string): string {
  s = swap(s, /(?<=[a-z\d])(?<!\bagora),?(?: e| mas)?(?: agora)? (?=(?:eu )?(?:to|tou|estou) (?!que\b)[a-z]+(?:ando|endo|indo)\b)/, (m) => (wordsOf(flat(s).slice(0, m.index)).some(mine) && !HOLDS.test(flat(s).slice(0, m.index + 1)) && !/\b(?:hoje|ontem)$|\bdesde [^.,;]*$/.test(flat(s).slice(0, m.index + 1)) ? '. agora ' : null));
  s = swap(s, /(?<=[a-z\d]),?(?: e| mas)?(?: so)? falta (?=[oa] [a-z]+$)/, (m) => (wordsOf(flat(s).slice(0, m.index)).some(mine) ? '\npreciso fazer ' : null));
  return swap(s, new RegExp(`(?<=[a-z\\d]),?(?: e| ai| depois)* (?=as ${T} (?:eu )?(?:tenho|vou|vai|preciso)\\b)`), (m) => (wordsOf(flat(s).slice(0, m.index)).some(mine) ? '. ' : null));
}
/** "Dirigimos 5 horas até a praia", "a professora passou uma lição e eu já fiz". */
function small(s: string): string {
  s = swap(s, new RegExp(`\\b((?:dirigi|caminh|andei|andamos|viajei|viajamos|nadei|nadamos|pedal|esper|remei|remamos|corri|corremos|trein|ensai|descans|cochil)[a-z]*) (${N}) (horas?|minutos?)(?= (?:ate|n[oa]|pra|para|pel[oa]|de|com|e|depois|ai)\\b|$|[.,])`), (m, own) => `${own.slice(0, m[1]!.length)} por ${num(m[2]!)} ${m[3]}`);
  // "A gente marcou de ir no cinema sábado": o cinema ainda vai acontecer.
  s = once(s, /^(?:hoje )?(?:eu |a gente |nos )?(?:marcou|combinou|marcamos|combinamos|combinei|marquei) de (?=(?:me )?(?:ir|ver|ler|[a-z]+[aei]r)\b)/, () => '');
  s = once(s, /^(?:eu )?ia [a-z]+[aei]r\b[^.,;\n]*?,? mas (?=(?:eu )?([a-z]+)\b)/, (m) => (mine(m[1]!) ? '' : null));
  // "Fui pro sítio sexta e voltei domingo": quem foi e voltou fala do dia que passou.
  s = swap(s, new RegExp(`\\b((?:fui|fomos|voltei|voltamos|cheguei|chegamos)(?: (?!${DAYS}|na |no |de |toda|todo|que |e )[a-z]+| n[oa] (?!${DAYS})[a-z]+){0,4}) (${DAYS})(?=$|[,.]| (?:e|ai|depois)\\b)`), (m, own) => `${own.slice(0, m[1]!.length)} ${/^(?:sab|dom)/.test(m[2]!) ? 'no' : 'na'} ${own.slice(m[1]!.length + 1)}`);
  // "Amanhã eu tenho prova e hoje eu estudei": o que vem e o que já foi.
  s = swap(s, /^((?:amanha|depois de amanha)\b[^.;\n]*?),? (?:e |mas )?(?=(?:hoje|ontem) (?:eu )?([a-z]+)\b)/, (m, own) => (mine(m[2]!) ? `${own.slice(0, m[1]!.length)}\n` : null));
  // "Fui, pra escola": a vírgula do ditado no meio de uma coisa só.
  s = swap(s, /\b(fui|fomos|voltei|cheguei|sai|acordei|almocei|jantei), (?=(?:pr[oa]|para|n[oa]|em|de|da|do|as) )/, (_, own) => own.replace(',', ''));
  // "Acordei às 3 e voltei a dormir" foi de madrugada.
  s = swap(s, /\b((?:acordei|levantei) as (?:\d|uma|duas|tres|quatro)(?: e meia|:\d\d|h)?)(?= (?:e )?(?:depois )?(?:eu )?(?:voltei a dormir|dormi de novo))/, (_, own) => `${own} da manhã`);
  s = swap(s, new RegExp(`\\bumas (${N}) e meia${END}`), (m) => `umas ${num(m[1]!)}:30`);
  // "Meu pai me acordou às 6" foi de manhã.
  s = swap(s, new RegExp(`\\bme acordou (?:as|umas) (?:[4-9]|quatro|cinco|seis|sete|oito|nove)(?::\\d\\d|h\\d\\d|h)?(?: e meia)?${END}(?! da )`), (_, own) => `${own} da manhã`);
  // "Andei de skate umas duas horas" é quanto durou.
  s = swap(s, /\b((?:andei|andamos|caminhei|nadei|pedalei|corri|esperei|estudei|treinei|li)(?: (?:de|o|a|na|no) [a-z]+| [a-z]+)?) umas (uma|duas|tres|[1-3]) horas?(?=$|[,.]| (?:e|ai|depois|com|n[oa])\b)/, (m, own) => `${own.slice(0, m[1]!.length)} por ${num(m[2]!)} horas`);
  // "7h - acordei".
  s = once(s, /^(\d{1,2})(?:h|:)(\d\d)? ?[-–:] ?(?=[a-z])/, (m) => `às ${m[1]}${m[2] ? `:${m[2]}` : 'h'} `);
  // "Eu, o Pedro e a Ana fomos no cinema": quem foi junto vai para o fim.
  s = once(s, /^((?:hoje |ontem )?)eu,? (?:e )?((?:(?:[oa]|meus?|minhas?) [a-z]+(?:,? e |, | )){1,4})([a-z]+mos) ([^.,;\n]+)$/, (m, own) => {
    if (!wePast(m[3]!) || wordsOf(m[4]!).some(mine)) return null;
    const at = m[0].indexOf(m[2]!, m[1]!.length + 3);
    return `${own.slice(0, m[1]!.length)}${own.slice(own.length - m[3]!.length - 1 - m[4]!.length)} com ${own.slice(at, at + m[2]!.length).trim().replace(/,? e$/, '')}`;
  });
  s = swap(s, /\bfor (one|two|three|four|five|\d) (hours?|minutes?)(?![a-z])/, (m) => `por ${{ one: 1, two: 2, three: 3, four: 4, five: 5 }[m[1]!] ?? m[1]} ${m[2]!.startsWith('h') ? 'horas' : 'minutos'}`);
  return swap(s, /\b((?:o|a) professora?|minha professora|meu professor) passou (?:uma? )?(licao|dever|tarefa|trabalho|exercicio|redacao)((?: d[aeo] [a-z]+)*),? (?:e|mas) (?:eu )?ja fiz\b/, (m, own) => {
    const at = own.toLowerCase().indexOf(' passou ');
    const thing = /(?:uma? )?(\S+(?: d[aeo] \S+)*)$/i.exec(own.slice(at + 8).replace(/,? (?:e|mas) (?:eu )?j[áa] fiz$/i, ''))![1]!;
    return `já fiz ${/^(?:licao|tarefa|redacao)/.test(m[2]!) ? 'a' : 'o'} ${thing} que ${own.slice(0, at)} passou`;
  });
}

/** "Ontem eu joguei bola às 4 e hoje às 10", "fui no cinema ontem e no parque hoje": o verbo vale para os dois dias. */
function twoDays(s: string, now: Date): string {
  s = swap(s, new RegExp(`\\b(ontem|anteontem) ((?:eu )?([a-z]+)[^.,;\\n\\d]*?) (as ${T}),? e (hoje|ontem) (?=as ${T}${END})`), (m, own) => (mine(m[3]!) ? `${own.slice(0, own.toLowerCase().lastIndexOf(' e '))}. ${m[5]} ${own.slice(m[1]!.length + 1, m[1]!.length + 1 + m[2]!.length)} ` : null));
  s = swap(s, /\b(fui|fomos|estudei|joguei|li|vi) ([^.,;\n\d]*?) (ontem|anteontem|hoje),? e ((?:n[oa] |ao )?[a-z]+(?: [a-z]+)?) (ontem|hoje)(?![a-z])/, (m, own) => {
    if (wordsOf(`${m[2]} ${m[4]}`).some(mine)) return null;
    const a = m[1]!.length + 1;
    const last = own.length - m[5]!.length - 1;
    return `${m[3]} ${m[1]} ${own.slice(a, a + m[2]!.length)}. ${m[5]} ${m[1]} ${own.slice(last - m[4]!.length, last)}`;
  });
  return once(s, /^(?:n?o )?(?:fim de semana|final de semana)(?: passado)?,? (?=(?:eu |a gente )?([a-z]+)\b)/, (m) => (mine(m[1]!) || toWe(m[1]!) ? (now.getDay() === 6 ? 'hoje ' : 'no sábado ') : null));
}

/** Cada linha do dia contado, com os pontos no lugar. Outra coisa volta como veio. */
export function sayTold(line: string, now = new Date()): string {
  if (!told(flat(line.trim()))) return line;
  let s = line.trim().replace(/ +/g, ' ').replace(/(?<=[\p{L}\d])\.$/u, '');
  for (const step of [corrected, naps, small, clocks, comments, still, (x: string) => twoDays(x, now), money, lists, parts, places, stops, clocks]) s = step(s);
  return s === line.trim() ? line : s;
}
