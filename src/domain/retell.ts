import { plain } from './routeIcons';

/**
 * Contar o dia falando não é escrever uma lista: "depois de ficar com meu pai eu tomei café, ele saiu,
 * fiquei vendo TV até agora 9h, vai demorar uns sete minutos". Aqui a frase vira pedaços que o "+" já entende.
 */
const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
const swap = (s: string, re: RegExp, by: (m: RegExpExecArray, own: (i: number) => string) => string | null): string => {
  let from = 0;
  for (let i = 0; i < 20; i++) {
    const m = re.exec(flat(s).slice(from));
    if (!m) break;
    const at = from + m.index;
    const all = s.slice(at, at + m[0].length);
    // O trecho com a escrita da pessoa, e não a versão sem acento.
    const own = (g: number) => (m[g] ? all.substr(m[0].indexOf(m[g]!), m[g]!.length) : '');
    const v = by(m, own);
    if (v !== null) s = s.slice(0, at) + v + s.slice(at + m[0].length);
    from = at + (v === null ? Math.max(1, m[0].length) : v.length);
  }
  return s;
};

const ACCENT: Record<string, string> = { violao: 'violão', alemao: 'alemão', licao: 'lição', redacao: 'redação', portugues: 'português', matematica: 'matemática', musica: 'música', ingles: 'inglês', historia: 'história', frances: 'francês', cafe: 'café', natacao: 'natação', almoco: 'almoço', aniversario: 'aniversário' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ODD: Record<string, string> = { ser: 'fui', fazer: 'fiz', ir: 'fui', ver: 'vi', ter: 'tive', estar: 'estive', vir: 'vim', por: 'pus', trazer: 'trouxe', dizer: 'disse', poder: 'pude', saber: 'soube' };
/** "ficar" → "fiquei", "comer" → "comi". */
export function toPast(inf: string): string {
  const p = plain(inf);
  if (ODD[p]) return ODD[p]!;
  if (/^(?:almoc|comec|danc|lanc|abrac|alcanc)ar$/.test(p)) return `${p.slice(0, -2)}ei`;
  const stem = inf.slice(0, -2).toLowerCase();
  if (!p.endsWith('ar')) return `${stem}i`;
  if (/car$/i.test(inf)) return `${stem.slice(0, -1)}quei`;
  if (p.endsWith('gar')) return `${stem.slice(0, -1)}guei`;
  return `${stem.replace(/ç$/, 'c')}ei`;
}

const NOT = '(?!sei\\b|lei\\b|rei\\b|hei\\b|arrumarei\\b|irei\\b)';
const PAST1 = `${NOT}(?:fiz|fui|li|vi|comi|bebi|corri|dormi|sai|assisti|tive|estive|escrevi|(?![a-z]+(?:ar|er|ir)ei\\b)[a-z]{2,}ei)`;
const N = '(?:\\d{1,3}|uma?|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|doze|quinze|vinte(?: e cinco)?|trinta|quarenta(?: e cinco)?|cinquenta|meia)';
const VERB = 'fazer|estudar|tocar|ler|jogar|tomar|ir|lavar|arrumar|comprar|terminar|correr|treinar|jantar|almocar|assistir|ver|programar|dormir|acordar|escrever|limpar|ligar|praticar|desenhar|pagar|sair|vai|vou|irei|quero|preciso|depois|apos|ai|agora|eu|ele|ela|e';
const NUMBER: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, quinze: 15, vinte: 20, 'vinte e cinco': 25, trinta: 30, quarenta: 40, 'quarenta e cinco': 45, cinquenta: 50 };

const WHO = 'pai|mae|irmao|irma|avo|tio|tia|primo|prima|amigo|amiga|namorado|namorada|professor|professora';
/** Outra pessoa como sujeito. */
const THEY = `(?:ele|ela|eles|elas|(?:o |a |os |as )?(?:meu|minha|meus|minhas) (?:${WHO})s?)`;

/** `now`: minutos do dia, para "até agora". */
export function retell(input: string, now: number): string {
  let s = input;
  // O ditador põe maiúscula no meio da frase.
  s = s.replace(new RegExp(`(?<=[a-zà-ú0-9,] )(?:Após|Aí|Almoçar|${VERB.split('|').filter((v) => v.length > 1).map((v) => v[0]!.toUpperCase() + v.slice(1)).join('|')})(?= )`, 'g'), (w) => w.toLowerCase());
  // "Fiquei programado" é programando; "fiquei cansado" continua como está.
  s = swap(s, /\b(fiquei|estava|tava|estive|passei|continuei)((?: (?!e\b|depois\b|ai\b)[a-z0-9]+){0,3}?) (program|estud|jog|convers|trabalh|trein|desenh|toc|assist|estud|navega|mex|escut|escrev|brinc|cozinh|arrum|limp|nad)(ado|ido)\b/, (m, own) => `${own(1)}${own(2)} ${own(3)}${m[4] === 'ado' ? 'ando' : /^(?:assist)$/.test(m[3]!) ? 'indo' : 'endo'}`);
  s = swap(s, /\b(?:es)?tava (?=[a-z]+ndo\b)/, () => 'fiquei ');
  // "Depois que eu almoçar" é depois do almoço; "depois que terminar o Kumon", depois do Kumon.
  s = swap(s, /\b(depois|antes) (?:que|de) (?:eu )?(almocar|almocei|jantar|jantei)(?= (?:eu )?(?:vou|quero|irei|preciso|tenho)\b)/, (m) => `${m[1]} do ${m[2]!.startsWith('a') ? 'almoço' : 'jantar'}`);
  s = swap(s, /\bdepois que (?:eu )?(?:terminar|acabar|fizer) ([oa]) (?=[a-z])/, (m) => `depois d${m[1]} `);
  // "Antes do almoço quero ler": o nome é ler.
  s = swap(s, /^(antes d[ao]s? (?:cafe da manha|[a-z]+)),? (?:eu )?((?:vou|quero|irei|preciso) [^,.;]+)$/, (_m, own) => `${own(2)} ${own(1).toLowerCase()}`);
  s = swap(s, /\b(?:acabei|terminei) de (almocar|jantar|lanchar|acordar|chegar|tomar)\b/, (m) => toPast(m[1]!));
  // O ditador às vezes come o acento.
  s = s.replace(/(?<![a-zà-ú])(violao|alemao|licao|redacao|portugues|matematica|musica|ingles|historia|frances|cafe|natacao|almoco|aniversario)(?![a-zà-ú])/gi, (w) => (w[0] === w[0]!.toUpperCase() ? cap(ACCENT[w.toLowerCase()]!) : ACCENT[w.toLowerCase()]!));
  // "Fiquei com meu pai… tomei café com ele": é com meu pai.
  for (const [he, my] of [['ele', 'meu'], ['ela', 'minha']] as const) {
    const m = new RegExp(`\\b${my} (?:${WHO})\\b`).exec(flat(s));
    if (m) s = s.slice(0, m.index + m[0].length) + swap(s.slice(m.index + m[0].length), new RegExp(`\\bcom ${he}\\b`), () => `com ${s.substr(m.index, m[0].length)}`);
  }
  // "Fiquei vendo TV uma hora" é quanto tempo, e não a que horas.
  s = swap(s, new RegExp(`(\\b(?:${PAST1}) (?:(?!\\b(?:depois|ai|agora)\\b)[^,.;])*?(?<!\\b(?:as|a|la|pelas|umas|ate|por|durante|de|das|mais|menos))) (uma|duas|tres) horas?(?: e (meia))?(?! da\\b)(?=$|[\\s,.;])`), (m, own) => `${own(1)} por ${NUMBER[m[2]!]! * 60 + (m[3] ? 30 : 0)} minutos`);
  // "Vai demorar tipo sete minutos" é a duração do que acabou de ser dito.
  s = swap(s, new RegExp(`[\\s,.]+(?:(?:logo|e|isso|acho que|que|la) )*(?:vai|deve|pode|vou) (?:demorar|durar|levar|dar|ser)(?: (?:tipo|uns|umas|mais ou menos|cerca de|em torno de|no maximo|so|quase))* (${N}) ?(min(?:utos?|utinhos?)?|horas?|h)(?: e (meia))?(?![a-z])`), (m) => {
    const n = m[1] === 'meia' ? 0.5 : (NUMBER[m[1]!] ?? Number(m[1]));
    const min = Math.round((m[2]!.startsWith('h') ? 60 : 1) * (n + (m[3] ? 0.5 : 0)));
    return Number.isFinite(min) && min > 0 ? ` por ${min} minutos` : null;
  });
  // "Até agora 9h" é até as 9h; "até agora" sozinho é até este minuto. "Até agora não fiz nada" fica.
  s = swap(s, /\bate agora,? (?:(?:as|umas|tipo|que (?:e|sao)) )*(?=\d{1,2}(?::\d\d|\s?h))/, () => 'até as ');
  s = swap(s, new RegExp(`(\\b(?:${PAST1}) (?:(?!\\b(?:depois|ai)\\b)[^,.;])*?)ate agora(?! nao\\b)(?=$|[\\s,.;])`), (_m, own) => `${own(1)}até as ${String(Math.floor(now / 60)).padStart(2, '0')}:${String(now % 60).padStart(2, '0')}`);
  // "Depois de ficar com meu pai eu tomei café": as duas coisas já aconteceram.
  s = swap(s, new RegExp(`\\b(?:logo )?(?:depois|apos|antes) de (?:eu )?((?:me |te )?)([a-z]+(?:ar|er|ir))\\b((?:(?!\\b(?:depois|antes|ai|agora|quero|vou|irei|preciso)\\b)[^,.;]){0,80}?),? (?:(?:eu|ja) )*(?=(?:me )?(${PAST1})\\b)`), (m, own) => {
    // "Antes de dormir li": o que veio primeiro é a leitura.
    if (/^(?:logo )?antes/.test(m[0]) || /\b(?:que|porque|quando)$/.test(m[3]!.trim())) return null;
    return `${own(1)}${toPast(own(2))}${own(3)}, depois `;
  });
  // "Depois de fazer Kumon eu vou tocar violão": são duas coisas, nesta ordem.
  s = swap(s, new RegExp(`(^|[.;,\\n]\\s*)depois de (?:eu )?((?:me )?[a-z]+(?:ar|er|ir)\\b(?:(?!\\b(?:depois|ai|agora)\\b)[^,.;]){0,60}?),? (?:eu )?(?=(?:vou|quero|irei|preciso) )`), (m, own) => (/\b(?:acordar|que|quando)\b/.test(m[2]!) ? null : `${own(1)}vou ${own(2)}, depois `));
  // O que outra pessoa fez não é seu: "depois ele saiu do trabalho eu fiquei…".
  s = swap(s, new RegExp(`(^|[\\s,.;])(?:(?:e|ai|depois|dai|entao) )*${THEY} (?:ja )?(?!e\\b|me\\b|nos\\b)(?:[a-z]+(?:ou|eu|iu|aram|eram|iram)|foi|foram|fez|veio|teve)\\b(?:(?!\\b(?:depois|ai|agora)\\b)[^,.;]){0,60}?,? (?:e )?(?=(?:eu (?:ja )?(?:${PAST1}|vou|quero|irei|preciso)|${PAST1}|vou|irei|depois|ai|agora)\\b)`), (m) => (m[1] || '') + (m[1] === ' ' ? 'depois ' : ''));
  return s.replace(/\bdepois (?=(?:depois|aí|agora)\b)/gi, '').replace(/\s+/g, (w) => (w.includes('\n') ? '\n' : ' '));
}
