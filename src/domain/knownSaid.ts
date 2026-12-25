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
const SPLIT = /\s*[,;\n]\s*(?:e\s+)?|\.\s+|\s+(?:e\s+)?(?:depois|ai|dai)\s+(?!d[aeo]s? )|\s+e\s+(?=(?:(?:eu|ainda|tambem) )*(?:tenho|tem|vou|ir|kumon|dentista|cinema|festa|escola|academia|aula|[a-z]{3,}(?:ar|er|ir))\b)/g;
/** "Escola até 5h10": o que se sabe é a hora de sair. */
const SCHOOL = /^((?:(?:na |no )?(?:hoje|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?,? )?)(?:(?:eu|vou|fico|ficar|ir|estar|tenho|tem) )*(?:(?:para|pra|na|no|a|o) )*(escola|colegio|aulas?) (?:e (?:fico|ficar|vou ficar) )?ate (?:as |umas )?(\d{1,2})(?:(?::|h)(\d{2})?)?(?: horas?)?(?= |$)/;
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
  return pieces(input).flatMap((raw) => {
    const piece = school(spokenFix(raw).text.replace(/^agora /i, ''));
    const said = DAY.test(plain(piece));
    const at = on ?? date;
    const lead = said || at === today ? '' : at === addDays(today, 1) ? 'amanhã ' : `dia ${Number(at.slice(8))}/${Number(at.slice(5, 7))} `;
    const { plans } = parseAll(`${lead}${piece}`, today, today, at === today && !said ? now : 0);
    return plans.map((q): QuickItem => {
      if (said && q.hasDate && !q.repeat.length) on = q.date;
      const day = q.repeat.length || (said && q.hasDate) || q.kind === 'span' ? {} : { date: at, endDate: at, hasDate: true };
      // Compromisso sem hora fica como coisa do dia, até a pessoa pôr a hora.
      const usual = q.kind !== 'span' && (!q.time || q.guess) ? usualAt(q.title) : null;
      if (usual) q = { ...q, time: fromMinutes(usual[0]), durationMin: q.ends ? q.durationMin : usual[1], approx: true };
      const kind = q.kind === 'span' ? 'span' : q.time ? 'event' : 'task';
      const title = q.title.replace(/^agora /i, '');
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
