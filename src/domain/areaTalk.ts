import type { DateKey } from './dates';
import { parseSport } from './quickSport';
import { plain } from './routeIcons';
import { saidDay } from './saidDay';

/* O assunto da frase: matéria da escola, música, treino, partida, livro, palavra nova e rotina. Cada um alimenta a sua área. */

export type SongSaid = 'again' | 'new' | 'stuck' | 'learned' | 'started';
export interface GymMove {
  name: string;
  minutes: number | null;
}
export type AreaSaid =
  | { k: 'lesson'; subject: string; topic: string; date: DateKey; /** "Não entendi". */ hard?: true }
  | { k: 'song'; /** Vazio: a música que está treinando. */ name: string; is: SongSaid; part: string; date: DateKey }
  | { k: 'tip'; /** O que o professor de música falou, para a nota da música de agora. */ text: string; date: DateKey }
  | { k: 'gym'; moves: GymMove[]; at: number | null; date: DateKey }
  | { k: 'match'; sport: string; score: string; outcome: 'win' | 'loss' | 'draw' | null; minutes: number | null; date: DateKey }
  | { k: 'book'; title: string; status: 'reading' | 'want'; date: DateKey }
  | { k: 'word'; lang: string; word: string; meaning: string }
  | { k: 'routine'; title: string; steps: string[] };

const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
const tidy = (s: string) => s.replace(/^[\s:,.;-]+|[\s:,.;!?-]+$/g, '').trim();
const split = (s: string) => s.split(/\s*,\s*(?:e\s+)?(?:depois\s+)?|\s+e\s+(?:depois\s+)?/).map(tidy).filter(Boolean);

/** Matérias da escola, do jeito que se fala, com o nome escrito certo. */
const SUBJECTS: ReadonlyArray<readonly [string, string]> = [
  ['matematica', 'Matemática'], ['algebra', 'Matemática'], ['geometria', 'Matemática'], ['portugues', 'Português'], ['lingua portuguesa', 'Português'], ['gramatica', 'Português'], ['redacao', 'Redação'], ['literatura', 'Literatura'],
  ['historia', 'História'], ['geografia', 'Geografia'], ['fisica', 'Física'], ['quimica', 'Química'], ['biologia', 'Biologia'], ['ciencias', 'Ciências'], ['ingles', 'Inglês'], ['alemao', 'Alemão'], ['espanhol', 'Espanhol'],
  ['filosofia', 'Filosofia'], ['sociologia', 'Sociologia'], ['artes', 'Artes'], ['arte', 'Artes'], ['informatica', 'Informática'], ['robotica', 'Robótica'], ['violao', 'Violão'], ['musica', 'Música'], ['teoria musical', 'Música'],
];
const S = SUBJECTS.map(([k]) => k).sort((a, b) => b.length - a.length).join('|');
export const subjectName = (said: string): string => SUBJECTS.find(([k]) => k === plain(said).trim())?.[1] ?? cap(said.trim());
export const isMusicSubject = (s: string) => /^(?:violao|musica|guitarra|piano|teoria musical)$/.test(plain(s));
export const languageOf = (subject: string): 'de' | 'en' | 'es' | null => ({ alemao: 'de', ingles: 'en', espanhol: 'es' } as const)[plain(subject) as 'alemao'] ?? null;

const cut = (s: string, p: string, part: string, from = 0) => {
  const at = p.indexOf(part, from);
  return tidy(s.slice(at, at + part.length));
};

const LEARN = '(?:aprendi|aprendemos|vimos|estudamos|comecamos(?: a (?:ver|estudar))?|comecei a (?:ver|estudar)|(?:[oa] )?profess?ora? (?:explicou|ensinou|deu|passou)|tivemos|teve|a materia foi|foi)';
function lesson(s: string, p: string, date: DateKey): AreaSaid | null {
  let m: RegExpExecArray | null;
  const make = (subject: string, topic: string, hard?: true): AreaSaid | null => {
    const clean = tidy(topic.replace(/^(?:sobre|como (?:e|é)|a mat[ée]ria(?: d[eo])?|o assunto(?: d[eo])?)\s+/i, ''));
    if (/^(?:(?:muito |bem |meio )?(?:legal|chat[oa]|bo[am]|dif[ií]cil|f[aá]cil|cancelad[oa]|divertid[oa]|ruim|cansativ[oa]|normal|adiad[oa])\b)|^(?:prova|aula|nada|dever|li[cç][aã]o|trabalho|tarefa)\b/i.test(clean) || clean.length > 160) return null;
    return clean || hard ? { k: 'lesson', subject: subjectName(subject), topic: cap(clean), date, ...(hard ? { hard } : {}) } : null;
  };
  // "Na aula de biologia vimos fotossíntese".
  if ((m = new RegExp(`^(?:eu )?(?:n?a|durante a|depois da|tive) aula de (${S}),? (?:e )?(?:hoje )?(?:a gente |nos |eu )?(?:e )?${LEARN},? (?:sobre )?(.+)$`).exec(p))) return make(m[1]!, cut(s, p, m[2]!, m[0].length - m[2]!.length));
  // "Aprendi função do segundo grau em matemática".
  if ((m = new RegExp(`^(?:a gente |nos |eu )?(?:aprendi|aprendemos|estudamos|vimos|comecamos a ver) (?:sobre )?(.+?),? (?:n?a aula de|na materia de|na|em|de) (${S})$`).exec(p)) && !/^a |palavra/.test(m[1]!)) return make(m[2]!, cut(s, p, m[1]!));
  // "A matéria de física foi leis de Newton", "matéria nova de química: ligações".
  if ((m = new RegExp(`^(?:a )?materia (?:nova |de hoje )?(?:de|em|d[ao] aula de) (${S})(?: de hoje| hoje)?(?: foi| e|,|:)+ (.+)$`).exec(p))) return make(m[1]!, cut(s, p, m[2]!, m[0].length - m[2]!.length));
  // "Não entendi a matéria de química", "não entendi mol em química".
  if ((m = new RegExp(`^(?:eu )?nao (?:entendi|(?:to|tou|estou) entendendo|consegui entender)(?: (?:nada|muito bem|direito|bem))?(?: (?:d[aeo]|[oa]))?(?: (?:materia|aula|parte))?(?: de| em)? ?(${S})$`).exec(p))) return make(m[1]!, '', true);
  if ((m = new RegExp(`^(?:eu )?nao (?:entendi|(?:to|tou|estou) entendendo|consegui entender)(?: direito| bem)? (?:[oa]s? )?(.+?) (?:n?a aula de|na materia de|em|de) (${S})$`).exec(p))) return make(m[2]!, cut(s, p, m[1]!), true);
  return null;
}

const PART = '(?:refrao|introducao|intro|verso|ponte|solo|final|comeco|inicio|meio|segunda parte|primeira parte|ultima parte|parte [ab\\d]+|compassos? \\d+(?: (?:a|ao|ate|e)(?: o)? \\d+)?|pestana|ritmo|batida|dedilhado|troca de acordes?|acorde de [a-z#]+)';
const NOT_SONG = /\b(?:trabalho|provas?|jogo|livro|fase|projeto|redacao|exercicios?|licao|dever|filme|conta|corrida|aula|treino)\b/;
const INSTRUMENT = /^(?:o |a )?(?:violao|guitarra|piano|teclado|bateria|baixo|flauta|violino|ukulele|musicas?|(?:um )?instrumento)$/;
function song(s: string, p: string, date: DateKey): AreaSaid | null {
  let m: RegExpExecArray | null;
  const make = (name: string, is: SongSaid, part = ''): AreaSaid | null => {
    const clean = tidy(name.replace(/^(?:(?:a|uma|essa|na|da) )?m[úu]sica (?:nova )?(?:chamada |que (?:é|e|se chama) )?/i, '').replace(/\s+(?:n[oa] |com (?:o |a )?)(?:viol[aã]o|guitarra|piano|aula)$/i, '').replace(/\s+(?:inteir[ao]|tod[ao]|complet[ao]|de novo|outra vez|mais uma vez)$/i, ''));
    return NOT_SONG.test(plain(clean)) || INSTRUMENT.test(plain(clean)) || clean.length > 100 ? null : { k: 'song', name: cap(clean), is, part: cap(tidy(part)), date };
  };
  if ((m = new RegExp(`^(?:eu )?(?:travei|empaquei|parei|to travad[oa]|estou travad[oa]|nao consigo (?:passar|tocar)) ?(?:n?[oa]s?|em|d[oa]) (${PART})(?: (?:de|da|do|d[ao] musica|na|no|em) (.+))?$`).exec(p))) {
    const part = cut(s, p, m[1]!);
    return make(m[2] ? cut(s, p, m[2], m[0].length - m[2].length) : '', 'stuck', part);
  }
  if ((m = /^(?:eu )?(?:travei|empaquei) na musica (.+)$/.exec(p))) return make(cut(s, p, m[1]!), 'stuck');
  // O professor passou: a mesma de novo ou uma nova.
  if ((m = /^(?:[oa] )?(?:meu |minha )?profess?ora?( de (?:violao|guitarra|piano|musica|teclado))? (?:me )?(?:passou|pediu|mandou|falou)(?: (?:pra|para) (?:eu |mim )?)?(?: ?(?:que )?(?:eu )?(tocar|treinar|estudar|praticar|tocasse))?(?: (?:de novo|novamente))? ?((?:a |uma |outra )?musica )?(nova)?[,:]? ?(.+)$/.exec(p)) && (m[1] || m[3] || m[2]?.startsWith('toca'))) {
    const again = /\b(?:de novo|outra vez|novamente|mais uma vez)\b/.test(p);
    return make(cut(s, p, m[5]!, m[0].length - m[5]!.length).replace(/^(?:pra|para) (?:eu )?tocar /i, ''), again ? 'again' : 'new');
  }
  if ((m = /^(?:eu )?(?:(?:ja )?(?:aprendi|consegui|consigo|sei)(?: a)? tocar|tirei a musica|terminei (?:de (?:aprender|tocar) |a musica )) ?(.+)$/.exec(p))) {
    const name = cut(s, p, m[1]!, m[0].length - m[1]!.length);
    return new RegExp(`^(?:[oa] )?${PART} d`).test(plain(name)) ? null : make(name, 'learned');
  }
  if ((m = /^(?:eu )?comecei (?:a (?:tocar|aprender) (?:a musica )?|a musica )(.+)$/.exec(p)) && (/tocar|musica/.test(p) || /violao/.test(p))) return make(cut(s, p, m[1]!, m[0].length - m[1]!.length), 'started');
  return null;
}

/** "O professor falou pra tocar mais devagar": é um recado, e não o nome de uma música. */
function tip(s: string, p: string, date: DateKey): AreaSaid | null {
  const m = /^(?:[oa] )?(?:meu |minha )?profess?ora?( de (?:violao|guitarra|piano|musica))? (?:me )?(?:falou|disse|pediu|mandou|recomendou|corrigiu)(?: (?:pra|para) (?:eu |mim )?| que (?:e (?:pra|para) )?(?:eu )?| )(.+)$/.exec(p);
  const how = m && /^(?:(?:eu|tenho|preciso|devo|que|de|a|tocar|treinar|estudar|praticar|tocasse|fazer) )*(?:mais|bem|devagar|sem|com (?:o |a )?(?:metronomo|polegar|mao|pulso|dedos?|calma)|usar|contar|prestar|relaxar|cuidar|melhorar|o ritmo|a postura|os? dedos?|o polegar|a mao|escalas?)\b/.test(m[2]!);
  return how ? { k: 'tip', text: cap(tidy(s.slice(s.length - m![2]!.length))), date } : null;
}

const MOVES: ReadonlyArray<readonly [RegExp, string]> = [
  [/esteira/, 'Esteira'], [/escada/, 'Escada'], [/bicicleta|bike/, 'Bicicleta'], [/eliptico|transport/, 'Elíptico'], [/pernas?|inferior(?:es)?/, 'Perna'], [/bracos?/, 'Braço'], [/peito/, 'Peito'], [/costas/, 'Costas'],
  [/ombros?/, 'Ombro'], [/abdomen|abdominais|abdominal/, 'Abdômen'], [/gluteos?/, 'Glúteo'], [/triceps/, 'Tríceps'], [/biceps/, 'Bíceps'], [/alongamento/, 'Alongamento'], [/pular corda|corda/, 'Corda'], [/superior(?:es)?/, 'Braço'],
];
const NUM: Record<string, number> = { cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, meia: 30, uma: 60 };
function gym(p0: string, date: DateKey): AreaSaid | null {
  let p = ` ${p0} `;
  let at: number | null = null;
  const h = / (?:as|desde as|a partir das) (\d{1,2})(?:(?::|h)(\d{2})|h| horas)?(?: da (tarde|noite|manha))? /.exec(p);
  if (h) {
    at = ((Number(h[1]) + (/tarde|noite/.test(h[3] ?? '') && Number(h[1]) < 12 ? 12 : 0)) % 24) * 60 + Number(h[2] ?? 0);
    p = p.replace(h[0], ' ');
  }
  if (!/^ (?:eu |hoje )*(?:fui|fiz|treinei|malhei|foi) /.test(p)) return null;
  const place = /\b(?:academia|treino|musculacao)\b/.test(p) || /malhei|treinei/.test(p);
  p = p.replace(/^ (?:eu |hoje )*(?:fui|fiz|treinei|malhei|foi) /, ' ').replace(/\b(?:academia|musculacao|treino)\b/g, ' ');
  const moves: GymMove[] = [];
  const used = p.replace(new RegExp(`(?:(\\d{1,3}|${Object.keys(NUM).join('|')}) ?(min(?:utos?)?|horas?|h)? ?(?:de |da |na |no )?)?(?:exercicios? (?:de |para |pra )?)?(?:${MOVES.map(([re]) => re.source).join('|')})(?: (?:por )?(\\d{1,3}|${Object.keys(NUM).join('|')}) ?(?:min(?:utos?)?|m))?(?![a-z])`, 'g'), (all, a: string | undefined, unit: string | undefined, b: string | undefined) => {
    const name = MOVES.find(([re]) => re.test(all))![1];
    const n = a ?? b;
    const v = n ? (NUM[n] ?? Number(n)) * (unit?.startsWith('h') && !NUM[n] ? 60 : 1) : 0;
    if (!moves.some((x) => x.name === name)) moves.push({ name, minutes: v > 0 && v <= 300 ? v : null });
    return ' ';
  });
  // Sobrou outra coisa na frase: não é só treino.
  if (/[a-z0-9]/.test(used.replace(/\b(?:e|de|da|do|na|no|a|o|as|os|pra|para|la|depois|tambem|com|um|uma|por|minutos?|fiz|hoje|umas?|mais|maquinas?|aparelhos?|subi|subir|andei|corri|ao|que|exercicios?)\b/g, ' '))) return null;
  const machine = moves.some((x) => /Esteira|Escada|Bicicleta|Elíptico/.test(x.name));
  return moves.length && (place || machine || moves.length > 1) ? { k: 'gym', moves, at, date } : null;
}

const SPORT = /^(?:futebol|futsal|fut|society|basquete|volei|tenis|tenis de mesa|ping ?pong|handebol|beach tennis|futevolei|padel|badminton|xadrez|rugby|hoquei)$/;
function match(s: string, p: string, today: DateKey, date: DateKey): AreaSaid | null {
  if (!/\b(?:ganhei|ganhamos|perdi|perdemos|empatei|empatamos|venci|vencemos)\b/.test(p) || /\br\$|\breais\b/.test(p)) return null;
  const game = /\b(?:joguei|jogamos|jogo de|partida de|no|na) ([a-z ]+?)(?= e | contra |,| por | de \d| \d|$)/.exec(p)?.[1]?.trim() ?? '';
  if (!SPORT.test(game)) return null;
  const vs = /\bcontra (?:[oa]s? )?(.+?)(?= de \d| \d|,|$)/.exec(p);
  const q = parseSport(`${game} ${tidy(vs ? s.replace(new RegExp(` contra .{${vs[0].length - 7}}`, 'i'), '') : s).replace(new RegExp(`^.*?${game.replace(/ /g, '.')}`, 'i'), '').replace(/^[\s,]*e /, '')}`, today);
  const said = /(\d{1,3}) ?(?:a|x|×) ?(\d{1,3})/.exec(p);
  const outcome = /\b(?:ganh|venc)/.test(p) ? 'win' : /\bperd/.test(p) ? 'loss' : 'draw';
  const name = /^(?:futebol|fut|society)$/.test(game) ? 'Futebol' : game === 'volei' ? 'Vôlei' : game === 'tenis' ? 'Tênis' : /^(?:tenis de mesa|ping ?pong)$/.test(game) ? 'Tênis de mesa' : cap(game);
  return { k: 'match', sport: name, score: said ? `${said[1]} × ${said[2]}` : '', outcome, minutes: q?.minutes ?? null, date };
}

function book(s: string, p: string, date: DateKey): AreaSaid | null {
  let m = /^(?:eu )?(?:comecei|comecando) (?:a ler|o livro)(?: (?:o|um) livro)? (.+)$/.exec(p);
  const status = m ? ('reading' as const) : ('want' as const);
  m ??= /^(?:eu )?(?:comprei|ganhei|peguei) o livro (.+)$/.exec(p) ?? /^(?:adicion\w*|coloc\w*|bot\w*|poe|guard\w*) (?:o livro )?(.+?)(?: d[eo] livro)? na (?:minha )?(?:biblioteca|estante)$/.exec(p) ?? /^(?:adicion\w*|coloc\w*) o livro (.+)$/.exec(p);
  if (!m) return null;
  const title = cut(s, p, m[1]!, p.indexOf(m[1]!)).replace(/^livro /i, '').replace(/\s+de novo$/i, '');
  return !title || /^(?:um |o |meu |outro )*(?:livro|capitulo|pagina|revista)\b|^\d|^(?:as|a partir das|la pelas|umas|por volta d\w+|desde(?: as)?|de|faz|ha) \d|^(?:ontem|hoje|agora|de novo|cedo|tarde|mais|muito|e|mas|quando|depois|antes|faz|ha|na|no|em)\b|\bcapitulos?\b|\bpaginas?\b/.test(plain(title)) || title.length > 120 ? null : { k: 'book', title: cap(title), status, date };
}

const LANG = 'alemao|ingles|espanhol|frances|italiano|mandarim';
const langName = (x: string) => ({ frances: 'Francês', italiano: 'Italiano', mandarim: 'Mandarim' } as Record<string, string>)[x] ?? subjectName(x);
function word(s: string, p: string): AreaSaid | null {
  let m = new RegExp(`^(?:eu )?aprendi (?:uma |a )?palavra(?: nova)?(?: (?:em|de|do) (${LANG}))[,:]? (?:que e |e |chamada )?(.+?)(?:,| que (?:significa|quer dizer|e)| significa| quer dizer| e| =) (?:que (?:significa|quer dizer|e) |significa |quer dizer |e )?(.+)$`).exec(p);
  if (m) {
    const a = cut(s, p, m[2]!, m.index + m[0].indexOf(m[1]!) + m[1]!.length);
    return { k: 'word', lang: langName(m[1]!), word: a, meaning: tidy(s.slice(m[0].length - m[3]!.length)) };
  }
  m = new RegExp(`^(.{2,40}?) em (${LANG}) (?:e|significa|se diz|se fala|fica) (.{2,60})$`).exec(p);
  if (m && !/^(?:minha|meu|a |o |prova|aula|nota|nao|como)/.test(m[1]!) && m[3]!.split(' ').length <= 3 && !/^(?:muito|dificil|facil|legal|chat[oa]|bom|boa|amanha|hoje|na |no |as )/.test(m[3]!)) return { k: 'word', lang: langName(m[2]!), word: tidy(s.slice(m[0].length - m[3]!.length)), meaning: tidy(s.slice(0, m[1]!.length)) };
  return null;
}

function routine(s: string, p: string): AreaSaid | null {
  const m = /^(?:(?:quero )?(?:cri\w+|faz\w*|mont\w+|adicion\w+) (?:uma |a |minha )?|(?:a )?minha )?rotina (?:de |da |do |pra |para )?(.{2,40}?)(?: e(?: assim)?[:,]?| tem| com|:| sao| vai ser)+ (.+)$/.exec(p);
  if (!m) return null;
  const steps = split(s.slice(s.length - m[2]!.length)).map((x) => cap(x.replace(/^(?:primeiro|a[ií]|por [uú]ltimo|no final)\s+/i, '')));
  if (steps.length < 2 || steps.length > 20) return null;
  const name = cut(s, p, m[1]!, p.indexOf('rotina') + 6);
  const n = plain(name);
  return { k: 'routine', steps, title: /\b(?:dormir|noite|deitar)\b/.test(n) ? 'Me preparar para dormir' : /\b(?:manha|acordar)\b/.test(n) ? 'Rotina da manhã' : `Rotina de ${name}` };
}

export function readArea(input: string, today: DateKey): AreaSaid | null {
  const all = tidy(input.replace(/\s+/g, ' '));
  const w = word(all, flat(all)) ?? routine(all, flat(all));
  if (w) return w;
  const day = saidDay(all, today);
  if (day.date > today) return null;
  const s = tidy(day.text.replace(/\s+/g, ' ')).replace(/^(?:hoje|ent[ãa]o|a[íi]|tipo)[\s,]+/i, '');
  const p = flat(s);
  return lesson(s, p, day.date) ?? tip(s, p, day.date) ?? song(s, p, day.date) ?? match(s, p, today, day.date) ?? gym(p.replace(/[,.]/g, ' ').replace(/\s+/g, ' '), day.date) ?? book(s, p, day.date);
}

/** "Trabalho de história pra entregar dia 20, com pesquisa, slides e ensaio": o trabalho e os passos dele. */
export function workSteps(input: string): { said: string; steps: string[] } | null {
  const s = tidy(input);
  const m = /^((?:(?:eu )?(?:tenho|preciso)(?: que)? (?:fazer |entregar )?)?(?:um |o |uma |a )?(?:trabalho|projeto|apresentacao|seminario|maquete|video)\b.*?),? (?:com|que tem|tem que ter|passos:?|:) (.+(?:,| e ).+)$/.exec(flat(s));
  if (!m) return null;
  const steps = split(s.slice(s.length - m[2]!.length));
  // "Com o Pedro e a Ana" são pessoas, e não passos.
  if (steps.length < 2 || steps.some((x) => /^(?:[oa]s? |meus? |minhas? )?\p{Lu}/u.test(x) || x.length > 60)) return null;
  return { said: tidy(s.slice(0, m[1]!.length)).replace(/^(?:eu )?(?:tenho|preciso)(?: que)? (?:fazer |entregar )?(?:um |uma |o |a )?/i, ''), steps: steps.map(cap) };
}
