import { addDays, type DateKey } from './dates';
import { isSchool, type Idea } from './dayKind';
import { parseAll } from './dayTalk';
import { fromMinutes } from './events';
import { parseQuick, type QuickItem } from './quickParse';
import { spokenFix } from './quickTitle';
import { plain } from './routeIcons';

const DAY = /\b(?:hoje|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado|dia \d{1,2}|tod[oa]s? (?:os |as )?dias?|fim de semana)\b/;

const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
const NOTHING = /^(?:(?:nao|nada|nenhum|sem compromissos?|nao tenho(?: nada| nenhum)?|nada (?:nao|marcado|demais)|acho que nao)[\s.!]*)+$/;
/** "Escola, cinema com meu pai e jantar em família": cada compromisso é um. */
const SPLIT = /\s*[,;\n]\s*(?:e\s+)?|\.\s+|\s+(?:e\s+)?(?:depois|ai|dai)\s+(?!d[aeo]s? )|\s+e\s+(?=(?:(?:eu|ainda|tambem) )*(?:tenho|tem|vou|ir|kumon|dentista|cinema|festa|escola|academia|aula|almoco|jantar|janta|cha|cafe|missa|futebol|jogo|treino|prova|medico|consulta|aniversario|[a-z]{3,}(?:ar|er|ir))\b)/g;
/** O jeito de começar e de terminar a frase que não é o compromisso. */
const LEAD = /^(?:(?:entao|tipo|ah|bom|olha|e|ai|so|talvez|(?:eu )?(?:acho|sei) que|(?:eu )?so tenho|e que)[,\s]+)+/;
const DOUBT = /,? (?:mas|so que|porem) (?:eu )?(?:ainda )?nao (?:sei|tenho certeza|decidi)\b.*$/;
function trim(s: string): string {
  const from = LEAD.exec(flat(s))?.[0].length ?? 0;
  const rest = s.slice(from);
  const end = DOUBT.exec(flat(rest))?.index ?? rest.length;
  return rest
    .slice(0, end)
    .replace(/^(?:eu )?vou (?=(?:n[oa]|ao|à|pr[oa]|para|em)\s)/i, 'ir ')
    .replace(/^(?:vai ser|vai ter|tem|é) (?:o |a )?(?=anivers)/i, '')
    .replace(/\bumas? (?=\d{1,2}(?:(?::|h)\d{0,2})?(?: e pouc[oa]s?)?$)/i, 'às ')
    .replace(/\ba partir d[oe] (?=mei[oa])/i, 'ao ')
    .replace(/\ba partir d[ae]s? (?=\d)/i, 'às ')
    .trim();
}
/** "Prova de matemática e de física": são duas provas. */
const exams = (s: string) =>
  s
    .replace(/(prova d[ea] [\p{L}]+) e (?:(?:uma |a )?(?:outra )?)d[ea] (?=\p{L}+)/iu, '$1 e prova de ')
    .replace(/(?<=prova d[ea] .*?),? e (?=n[oa] (?:domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:-feira)? d[ea] )/iu, ', ');
/** "Depois do almoço", sem hora: lá pelas duas. */
const AFTER: ReadonlyArray<readonly [RegExp, number]> = [[/ depois d[oe] (?:almoco|almocar)$/, 840], [/ depois d[oe] (?:jantar|janta)$/, 1260], [/ depois da (?:escola|aula)$/, 810]];
/** "Escola até 5h10": o que se sabe é a hora de sair. */
const SCHOOL = /^((?:(?:na |no )?(?:hoje|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?,? )?)(?:(?:eu|vou|fico|ficar|ir|estar|tenho|tem) )*(?:(?:para|pra|na|no|a|o) )*(escola|colegio|aulas?) (?:e (?:fico|ficar|vou ficar) )?ate (?:as |umas )?(\d{1,2})(?:(?::|h)(\d{2})?)?(?: horas?)?(?= |$)/;
const noon = (s: string) => s.replace(/(\bat[ée]) (?:o |ao )?meio[- ]dia( e meia)?/i, (_m, a: string, half?: string) => `${a} 12:${half ? '30' : '00'}`);
function school(piece: string): string {
  const m = SCHOOL.exec(flat(piece));
  if (!m) return piece;
  const h = Number(m[3]) <= 7 ? Number(m[3]) + 12 : Number(m[3]);
  return `${piece.slice(0, m[1]!.length)}Escola das 7:00 às ${h}:${m[4] ?? '00'}${piece.slice(m[0].length)}`;
}
/** Sem hora dita: refeição e escola têm hora de costume, e a tela deixa mudar. */
function usualAt(title: string): readonly [number, number] | null {
  const p = plain(title);
  if (/^(?:almocar|almoco)\b/.test(p)) return [750, 90];
  if (/^(?:jantar|janta)\b/.test(p)) return [1200, 90];
  return isSchool(title) ? [420, 300] : null;
}
function pieces(s: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (const m of flat(s).matchAll(SPLIT)) {
    out.push(s.slice(from, m.index));
    from = m.index + m[0].length;
  }
  return [...out, s.slice(from)].map((x) => x.trim()).filter(Boolean);
}

/** O que a pessoa sabe de um dia: sem dizer o dia, é o que está aberto na tela. */
export function readKnown(input: string, date: DateKey, today: DateKey, now: number): QuickItem[] {
  if (NOTHING.test(plain(input).trim())) return [];
  // "Terça cinema às 19h, jantar às 21h": o dia dito vale para o que vem depois.
  let on: DateKey | null = null;
  let exam = false;
  return pieces(exams(noon(input))).flatMap((x) => {
    let raw = trim(x);
    // "Prova de história na segunda e na terça de geografia".
    if (exam) raw = raw.replace(/^(n?[oa]? ?(?:domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:-feira)?),? ?d[ea] /i, '$1 prova de ');
    exam = /\bprova\b/i.test(raw);
    let later: number | null = null;
    for (const [re, m] of AFTER) {
      const cut = re.exec(flat(raw));
      if (cut) [later, raw] = [m, raw.slice(0, cut.index)];
    }
    let piece = school(spokenFix(raw).text.replace(/^agora /i, ''));
    // "De manhã" fala do dia que está aberto, e não de hoje.
    if (!/\bhoje\b/.test(plain(raw))) piece = piece.replace(/\s*\bhoje\b/i, '').trim();
    if (NOTHING.test(plain(piece).replace(new RegExp(DAY.source, 'g'), '').replace(/^[\s,-]*(?:feira)?[\s,]*(?:eu )?/, '').trim())) {
      return [];
    }
    const said = DAY.test(plain(piece));
    const at = on ?? date;
    const lead = said || at === today ? '' : at === addDays(today, 1) ? 'amanhã ' : `dia ${Number(at.slice(8))}/${Number(at.slice(5, 7))} `;
    const { plans } = parseAll(`${lead}${piece}`, today, today, at === today && !said ? now : 0);
    return plans.map((q): QuickItem => {
      if (said && q.hasDate && !q.repeat.length) on = q.date;
      const day = q.repeat.length || (said && q.hasDate) || q.kind === 'span' ? {} : { date: at, endDate: at, hasDate: true };
      // Compromisso sem hora fica como coisa do dia, até a pessoa pôr a hora.
      const usual = q.kind !== 'span' && (!q.time || q.guess) ? (later !== null ? ([later, q.durationMin] as const) : usualAt(q.title)) : null;
      if (usual) q = { ...q, time: fromMinutes(usual[0]), durationMin: q.ends ? q.durationMin : usual[1], approx: true };
      if (/^cafe da manha com\b/.test(plain(q.title)) && !q.ends) q = { ...q, durationMin: 60 };
      const kind = q.kind === 'span' ? 'span' : q.time ? 'event' : 'task';
      const title = q.title
        .replace(/^(?:agora|[oa](?= (?:jantar|almo[çc]o|festa|missa|aula|prova|jogo))) /i, '')
        .replace(/^eu vou (?=(?:n[oa]|ao|à|pr[oa]|para|em)\s)/i, 'ir ')
        .replace(q.time ? / (?:à noite|à tarde|de manhã)$/i : /$^/, '');
      return { ...q, ...day, kind, title: title.charAt(0).toLocaleUpperCase() + title.slice(1), queue: undefined, noDay: undefined, guess: undefined } as QuickItem;
    });
  });
}
/** Um toque na sugestão: entra com a hora de costume, que dá para mudar. */
export function fromIdea(x: Idea, date: DateKey, today: DateKey): QuickItem {
  const time = fromMinutes(x.at);
  const q = parseQuick(`${x.title} às ${time}`, today)!;
  return { ...q, kind: 'event', title: x.title, date, endDate: date, hasDate: true, time, durationMin: x.minutes, ends: true, repeat: [], approx: false, noDay: undefined, guess: undefined } as QuickItem;
}
