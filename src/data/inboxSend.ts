import { matchSubject, detectAssessmentType } from '@/domain/academyImport';
import { emptyAssessmentInput } from '@/domain/academy';
import { todayKey, type DateKey } from '@/domain/dates';
import type { EntityRef } from '@/domain/entity';
import { exerciseLine, parseLift } from '@/domain/gym';
import { cleanTitle, parseDate, stripDateTime, type InboxItem } from '@/domain/inbox';
import { dictate } from '@/domain/dictate';
import { quickWord } from '@/domain/languages';
import { parseMonies } from '@/domain/quickMoney';
import { parseSport } from '@/domain/quickSport';
import { saidDay } from '@/domain/saidDay';
import { emptyActivityInput } from '@/domain/sports';
import { isExamTitle } from '@/domain/study';
import { createAssessment, softDeleteAssessment } from './academyRepo';
import { getDb } from './db';
import { saveMoney, softDeleteBudgetEntry } from './financePlanRepo';
import { gradeTarget, saveGrade } from './gradeRepo';
import { addLifts, findGym } from './gymRepo';
import { markSent, reopen } from './inboxRepo';
import { createVocab, softDeleteVocab } from './languagesRepo';
import { saveActivity, softDeleteActivity } from './sportsRepo';

/* "Lanche 25" é das Finanças, "Hund = cachorro" é de Idiomas, "supino 3x10 40kg" é do treino e "prova de história
   sexta" é da Academy. A Caixa de entrada reconhece e leva cada um para a sua casa. */

export type Home = 'finance' | 'languages' | 'sports' | 'academy';
export interface Delivery {
  to: Home;
  /** Diferencia dois destinos do mesmo módulo (dois idiomas). */
  key: string;
  title: string;
  detail: string;
  date: DateKey | null;
  money?: { amount: number; income: boolean };
  /** Guarda no módulo, marca o item como resolvido e devolve o desfazer. */
  send: (label: (category: string) => string) => Promise<() => Promise<unknown>>;
}

const PAIR = /^([^=→\n]{1,80}?)\s*[=→]\s*([^=→\n]{1,120})$/;
const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** De que idioma é a palavra, pelo jeito de escrever. */
function writtenIn(term: string): 'mandarin' | 'german' | null {
  if (/\p{Script=Han}/u.test(term)) return 'mandarin';
  return /[äöüß]/i.test(term) || /^(?:der|die|das|ein|eine|ich|nicht|zu)\s/i.test(term) || /^\p{Lu}\p{Ll}+$/u.test(term) ? 'german' : null;
}

export async function deliveriesOf(item: Pick<InboxItem, 'id' | 'kind' | 'text' | 'url'>, today: DateKey = todayKey(), gradeName: (subject: string) => string = (s) => s): Promise<Delivery[]> {
  if (item.kind !== 'text' || item.url || item.text.includes('\n')) return [];
  const text = cleanTitle(item.text);
  if (!text) return [];
  const db = getDb();
  const finish = async (ref: EntityRef, undo: () => Promise<unknown>) => {
    await markSent(item.id, ref);
    return async () => {
      await undo();
      await reopen(item.id);
    };
  };

  const pair = PAIR.exec(text);
  if (pair && !/^[\d\s+*/x().,-]+$/i.test(pair[1]!)) {
    const [term, translation] = [pair[1]!.trim(), pair[2]!.trim()];
    const langs = (await db.languages.filter((l) => !l.deletedAt && !l.native).toArray()).sort((a, b) => a.order - b.order);
    const like = writtenIn(term);
    const sure = like ? langs.filter((l) => l.profile === like) : [];
    return (sure.length ? sure : langs.filter((l) => l.profile !== 'mandarin' || langs.length === 1)).slice(0, 3).map((l) => ({
      to: 'languages' as const,
      key: l.id,
      title: `${term} = ${translation}`,
      detail: l.name,
      date: null,
      send: async () => {
        const v = await createVocab(quickWord(l.id, l.profile, term, translation));
        return finish({ type: 'language', id: l.id }, () => softDeleteVocab(v.id));
      },
    }));
  }

  const said = saidDay(text, today);
  const lift = parseLift(said.text);
  if (lift)
    return [{
      to: 'sports',
      key: 'lift',
      title: lift.map((e) => exerciseLine(e)).join(', '),
      detail: '',
      date: said.date,
      send: async () => {
        const r = await addLifts(lift, said.date, today);
        return finish({ type: 'sport', id: (await findGym())?.id ?? '' }, r.undo);
      },
    }];

  // "Tirei 9 em história" ou só "História 9": a nota é da matéria.
  const short = /^(\p{L}[\p{L} ]{2,30}?) (\d{1,2}(?:[.,]\d{1,2})?(?:\/\d{1,3})?)$/u.exec(said.text.trim());
  const grade = said.date > today ? null : await gradeTarget(dictate(short && !/^(?:tirei|nota)\b/i.test(said.text) ? `tirei ${short[2]} em ${short[1]}` : said.text), said.date, gradeName);
  if (grade)
    return [{
      to: 'academy',
      key: grade.subject.id,
      title: `${grade.input.name}: ${String(grade.score).replace('.', ',')}/${String(grade.max).replace('.', ',')}`,
      detail: grade.subject.name,
      date: said.date,
      send: async () => finish({ type: 'subject', id: grade.subject.id }, await saveGrade(grade)),
    }];

  if (isExamTitle(text)) {
    const years = await db.academicYears.filter((y) => !y.deletedAt).toArray();
    const year = years.find((y) => y.current) ?? years[0];
    const subjects = year ? await db.subjects.where('yearId').equals(year.id).filter((s) => !s.deletedAt).toArray() : [];
    const subjectId = matchSubject(text, subjects);
    const subject = subjects.find((s) => s.id === subjectId);
    if (!year || !subject) return [];
    const date = parseDate(text, today);
    const title = cap(date ? stripDateTime(text) : text);
    const on = date ?? today;
    const periodId = year.periods.find((p) => p.start && p.end && on >= p.start && on <= p.end)?.id ?? year.periods[0]?.id ?? null;
    return [{
      to: 'academy',
      key: subject.id,
      title,
      detail: subject.name,
      date,
      send: async () => {
        const a = await createAssessment({ ...emptyAssessmentInput(subject.id, periodId), name: title, type: detectAssessmentType(text) ?? 'test', date });
        return finish({ type: 'subject', id: subject.id }, () => softDeleteAssessment(a.id));
      },
    }];
  }

  // Dinheiro só do que já foi: "pagar 50 da excursão amanhã" é tarefa. Sem "reais", o texto tem que ser "coisa número".
  const past = said.date <= today && !parseFuture(text, today);
  const spoke = /\b(?:gastei|paguei|comprei|ganhei|recebi|dividi|rachei|reais|r\$|conto|pila|mesada)/i.test(text) || /^[+-]\s*\d/.test(text);
  const bare = /^\p{L}[\p{L}\s]{1,30}? \d{1,4}(?:[.,]\d{1,2})?$/u.test(said.text.trim()) && !/^(?:ler|li|cap|capitulo|capítulo|página|pagina|aula|dia|número|numero|fase|n[ií]vel|sala|parte|vers[ãa]o|top|volume|livro|exerc[ií]cio)/i.test(text);
  const monies = past && (spoke || bare) && !/^(?:pagar|comprar|gastar|receber|ligar)\b/i.test(text) ? parseMonies(said.text) : [];
  if (monies.length) {
    const net = monies.reduce((n, m) => n + (m.kind === 'income' ? m.amount : -m.amount), 0);
    return [{
      to: 'finance',
      key: 'money',
      title: cap(monies.map((m) => m.title).filter(Boolean).join(', ')),
      detail: '',
      date: said.date,
      money: { amount: Math.abs(net), income: net > 0 },
      send: async (label) => {
        const ids: string[] = [];
        for (const m of monies) ids.push((await saveMoney(m, label(m.category), said.date, today)).id);
        return finish({ type: 'budgetEntry', id: ids[0]! }, () => Promise.all(ids.map(softDeleteBudgetEntry)));
      },
    }];
  }

  const sports = await db.sports.filter((s) => !s.deletedAt).toArray();
  const q = past ? parseSport(text, today) : null;
  const flat = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const sport = q && sports.find((s) => flat(s.name) === flat(q.name));
  if (q && sport && (q.minutes || q.score || q.distance || q.outcome))
    return [{
      to: 'sports',
      key: sport.id,
      title: [sport.name, q.title, q.score, q.distance, q.minutes ? `${q.minutes} min` : ''].filter(Boolean).join(', '),
      detail: '',
      date: q.date,
      send: async () => {
        const a = await saveActivity(null, { ...emptyActivityInput(sport.id, q.score || q.outcome ? 'match' : 'training', q.date), durationMin: q.minutes, title: q.distance || q.title, score: q.score, outcome: q.outcome }, today);
        return finish({ type: 'sport', id: sport.id }, () => softDeleteActivity(a.id));
      },
    }];
  return [];
}

const parseFuture = (text: string, today: DateKey) => {
  const d = parseDate(text, today);
  return !!d && d > today && !/\b(?:ontem|passad[oa])\b/i.test(text);
};

/** Onde abrir o que já saiu da Caixa. */
export const sentPath = (r: EntityRef): string | null =>
  r.type === 'note' ? `/notes/${r.id}` : r.type === 'library' ? '/library' : r.type === 'budgetEntry' ? '/finance' : r.type === 'language' ? `/languages/${r.id}?tab=vocab` : r.type === 'sport' ? (r.id ? `/sports/${r.id}` : '/sports') : r.type === 'subject' ? `/academy/subjects/${r.id}` : null;
