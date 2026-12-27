import { z } from 'zod';
import { addDays, type DateKey } from './dates';
import { newId } from './ids';
import { plain } from './routeIcons';

/* A lição: explicação curta, exemplo, perguntas e os erros de novo no fim. O que foi aprendido volta em dias cada vez mais longe. */

const base = { id: z.string().min(1).max(60), q: z.string().trim().max(400), why: z.string().trim().max(500).default('') };
export const askSchema = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('choice'), options: z.array(z.string().trim().min(1).max(160)).min(2).max(5), answer: z.number().int().min(0).max(4) }),
  z.object({ ...base, kind: z.literal('blank'), answer: z.string().trim().min(1).max(120), also: z.array(z.string().trim().min(1).max(120)).max(6).optional(), /** Para ouvir e escrever. */ say: z.object({ text: z.string().max(200), lang: z.string().max(12) }).optional() }),
  z.object({ ...base, kind: z.literal('order'), parts: z.array(z.string().trim().min(1).max(120)).min(2).max(7) }),
  z.object({ ...base, kind: z.literal('pairs'), pairs: z.array(z.tuple([z.string().trim().min(1).max(80), z.string().trim().min(1).max(80)])).min(2).max(5) }),
  z.object({ ...base, kind: z.literal('open'), answer: z.string().trim().max(600) }),
]);
export type Ask = z.infer<typeof askSchema>;

export interface TopicLesson {
  explain: string[];
  example: string;
  asks: Ask[];
  /** Feita pela IA ou com as palavras da pessoa. */
  by: 'ai' | 'own';
}
export interface TopicRun {
  date: DateKey;
  right: number;
  total: number;
}
/** Um assunto do caminho: o que foi visto numa aula. */
export interface Topic {
  id: string;
  subject: string;
  title: string;
  /** Dia da aula. */
  date: DateKey;
  /** O que a pessoa contou da aula. */
  said: string;
  hard?: boolean;
  lesson: TopicLesson | null;
  /** Quantas revisões deram certo seguidas. */
  step: number;
  due: DateKey;
  runs: TopicRun[];
  /** Perguntas erradas da última vez: voltam primeiro. */
  wrong: string[];
  /** A explicação com as palavras da pessoa. */
  mine?: string;
  /** Lição do curso guardado no app: o conteúdo vem de lá, aqui fica só como foi. */
  unit?: string;
  /** Perguntas que a pessoa marcou como erradas. */
  bad?: string[];
  /** Já sabia: acertou no teste do começo. */
  known?: boolean;
  createdAt: string;
  deletedAt: string | null;
}

/** Dias até a próxima revisão, a cada vez que dá certo. */
export const GAPS = [1, 3, 7, 14, 30, 60, 120] as const;
export const newTopic = (x: { subject: string; title: string; date: DateKey; said?: string; hard?: boolean }, at: string): Topic => ({ id: newId('top'), subject: x.subject, title: x.title, date: x.date, said: x.said ?? '', ...(x.hard ? { hard: true } : {}), lesson: null, step: 0, due: x.date, runs: [], wrong: [], createdAt: at, deletedAt: null });

const fold = (s: string) => plain(s).replace(/ß/g, 'ss').replace(/[^a-z0-9+\-/=²³]+/g, ' ').trim();
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}
/** Conta: o que vale é o número. "x = 3", "3 m/s" e "1.500" também servem; para 3/4, 0,75 também. `null` quando não é conta. */
function rightNumber(said: string, answer: string): boolean | null {
  const fr = /^(-?\d+)\/(\d+)$/.exec(answer);
  if (!fr && !/^-?\d+(?:,\d+)?$/.test(answer)) return null;
  const nums = said.replace(/^[a-z]\w*\s*(?:\([^)]*\))?\s*=\s*/i, '').match(/-?\s?\d+(?:[.,]\d+)*(?:\s?\/\s?\d+)?/g) ?? [];
  if (!nums.length) return null;
  if (nums.length > 1) return false;
  const n = nums[0]!.replace(/\s/g, '');
  if (fr) return n === answer || (!n.includes('/') && Math.abs(Number(n.replace(',', '.')) - Number(fr[1]) / Number(fr[2])) < 0.0051 && /[.,]\d{2}|[.,]5$/.test(n));
  if (n.includes('/')) return false;
  const want = Number(answer.replace(',', '.'));
  return Number(n.replace(',', '.')) === want || (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(n) && Number(n.replace(/\./g, '').replace(',', '.')) === want);
}
/** Resposta escrita: acento, maiúscula e um errinho de digitação não contam. Número tem que ser igual. */
export function rightText(said: string, answer: string, also: readonly string[] = []): boolean {
  const minus = (x: string) => x.replace(/[−–—]/g, '-').trim();
  const s = fold(minus(said));
  if (!s) return false;
  return [answer, ...also].map(minus).some((a) => {
    const sum = rightNumber(minus(said), a);
    if (sum !== null) return sum;
    const x = fold(a);
    const bare = (v: string) => v.replace(/^(?:o|a|os|as|um|uma|the|an) /, '');
    if (s === x || bare(s) === bare(x)) return true;
    // Começo e fim mudam o sentido (fenótipo, genótipo; schwarzen, schwarzer): só o meio perdoa um errinho.
    const [p, q] = [bare(s), bare(x)];
    if (p.slice(0, 2) !== q.slice(0, 2) || p.slice(-2) !== q.slice(-2)) return false;
    return !/\d/.test(x) && x.length > 5 && distance(bare(s), bare(x)) <= (x.length > 10 ? 2 : 1);
  });
}

export type Said = number | string | readonly string[];
/** `null`: resposta aberta, quem diz é a pessoa ou a IA. */
export function check(a: Ask, said: Said): boolean | null {
  if (a.kind === 'choice') return said === a.answer;
  if (a.kind === 'blank') return rightText(String(said), a.answer, a.also);
  if (a.kind === 'order') return Array.isArray(said) && said.length === a.parts.length && said.every((x, i) => x === a.parts[i]);
  if (a.kind === 'pairs') return Array.isArray(said) && said.length === 0;
  return null;
}
export const answerText = (a: Ask): string => (a.kind === 'choice' ? a.options[a.answer]! : a.kind === 'order' ? a.parts.join(' → ') : a.kind === 'pairs' ? a.pairs.map((p) => p.join(' = ')).join(', ') : a.answer);

/** Mesma mistura para a mesma semente: a tela não embaralha sozinha. */
export function shuffled<T>(list: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const j = (h >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  // Uma sequência que já sai pronta não é exercício.
  return out.length > 1 && out.every((x, i) => x === list[i]) ? [...out.slice(1), out[0]!] : out;
}

const DEF = /^(.{2,60}?)\s+(?:é|são|significa|quer dizer|serve para|is|are|means)\s+(.{4,200})$/i;
const LITTLE = /^(?:para|como|quando|porque|entre|sobre|muito|mais|menos|pelo|pela|isso|esse|essa|este|esta|cada|todo|toda|onde|qual|depois|antes|também|ainda)$/i;
/** Sem IA: as perguntas saem do que a pessoa contou da aula. Só usa o que ela disse; não inventa matéria. */
export function ownAsks(said: string, title: string, words: { what: (x: string) => string; fill: string; explain: (x: string) => string; example: (x: string) => string }): Ask[] {
  const lines = said.split(/[.;\n!?]+/).map((x) => x.trim()).filter((x) => x.length > 8);
  const defs = lines.flatMap((l) => {
    const m = DEF.exec(l);
    return m ? [{ term: m[1]!.replace(/^(?:e|que|o|a|os|as|um|uma)\s+/i, ''), text: m[2]!, line: l }] : [];
  });
  const asks: Ask[] = [];
  defs.slice(0, 6).forEach((d, i) => {
    const others = defs.filter((x) => x !== d).map((x) => x.text);
    if (others.length >= 2) {
      const options = shuffled([d.text, ...others.slice(0, 3)], d.term);
      asks.push({ id: `d${i}`, kind: 'choice', q: words.what(d.term), options: options.map((o) => o.slice(0, 160)), answer: options.indexOf(d.text), why: d.line });
    }
  });
  lines.slice(0, 8).forEach((l, i) => {
    if (asks.some((a) => a.why === l)) return;
    const key = [...l.matchAll(/[\p{L}\d][\p{L}\d²³-]*/gu)].map((m) => m[0]).filter((w) => (w.length > 4 || /^\d+$/.test(w)) && !LITTLE.test(w)).sort((a, b) => b.length - a.length)[0];
    if (key) asks.push({ id: `b${i}`, kind: 'blank', q: `${words.fill} ${l.replace(key, '_____')}`, answer: key, why: l });
  });
  if (defs.length >= 2) asks.push({ id: 'p', kind: 'pairs', q: title, pairs: defs.slice(0, 4).map((d) => [d.term.slice(0, 80), d.text.slice(0, 80)]), why: '' });
  asks.push({ id: 'mine', kind: 'open', q: words.explain(title), answer: said.slice(0, 600), why: '' });
  asks.push({ id: 'ex', kind: 'open', q: words.example(title), answer: '', why: '' });
  return asks;
}

/** As perguntas desta vez: as erradas primeiro, no máximo oito. Na revisão vêm menos. */
export function queueFor(t: Pick<Topic, 'lesson' | 'wrong' | 'runs' | 'id'>): Ask[] {
  const all = t.lesson?.asks ?? [];
  const bad = all.filter((a) => t.wrong.includes(a.id));
  const rest = all.filter((a) => !t.wrong.includes(a.id));
  if (!t.runs.length) return all.slice(0, 8);
  const mixed = shuffled(rest, `${t.id}${t.runs.length}`);
  const open = mixed.filter((a) => a.kind === 'open').slice(0, 1);
  return [...bad, ...mixed.filter((a) => a.kind !== 'open').slice(0, Math.max(0, 5 - bad.length)), ...open].slice(0, 8);
}

/** Guarda como foi e marca a volta: bem, mais longe; mal, já amanhã. Fazer duas vezes no mesmo dia não pula etapa. */
export function finished(t: Topic, date: DateKey, right: number, total: number, wrong: readonly string[]): Topic {
  const ok = total === 0 || right / total >= 0.6;
  const again = t.runs.some((r) => r.date === date && r.right / Math.max(1, r.total) >= 0.6);
  const step = ok ? (again ? t.step : Math.min(GAPS.length, t.step + 1)) : 0;
  return { ...t, step, due: addDays(date, GAPS[Math.max(0, step - 1)]!), runs: [...t.runs, { date, right, total }].slice(-30), wrong: [...wrong], hard: ok ? undefined : t.hard };
}

export type TopicState = 'new' | 'due' | 'kept';
export const stateOf = (t: Topic, today: DateKey): TopicState => (!t.runs.length ? 'new' : t.due <= today ? 'due' : 'kept');

export interface Subject {
  name: string;
  topics: Topic[];
  due: number;
  /** Dias até a prova marcada, se houver. */
  exam: { date: DateKey; title: string; about?: string } | null;
}
const examKey = (s: Subject) => (s.exam && s.topics.length ? s.exam.date : '9');
/** As matérias do caminho, a mais urgente primeiro. Prova perto puxa a matéria inteira. */
export function subjectsOf(topics: readonly Topic[], today: DateKey, exams: ReadonlyArray<{ title: string; date: DateKey; about?: string }> = [], extra: readonly string[] = []): Subject[] {
  const by = new Map<string, Topic[]>();
  for (const t of topics) if (!t.deletedAt) by.set(plain(t.subject), [...(by.get(plain(t.subject)) ?? []), t]);
  for (const x of extra) if (!by.has(plain(x))) by.set(plain(x), []);
  const names = new Map([...extra.map((x) => [plain(x), x] as const), ...topics.map((t) => [plain(t.subject), t.subject] as const)]);
  return [...by]
    .map(([key, list]) => ({
      name: names.get(key)!,
      topics: [...list].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)),
      due: list.filter((t) => stateOf(t, today) !== 'kept').length,
      exam: exams.filter((e) => e.date >= today && e.date <= addDays(today, 21) && plain(e.title).includes(key)).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null,
    }))
    .sort((a, b) => examKey(a).localeCompare(examKey(b)) || b.due - a.due || (b.topics.at(-1)?.date ?? '').localeCompare(a.topics.at(-1)?.date ?? ''));
}
/** O que fazer agora nesta matéria: o que ficou difícil, o novo, o que venceu; com prova perto, o mais fraco. */
export function nextTopic(s: Subject, today: DateKey): Topic | null {
  const rank = (t: Topic) => (t.hard ? 0 : { new: 1, due: 2, kept: 3 }[stateOf(t, today)]);
  const open = s.topics.filter((t) => stateOf(t, today) !== 'kept');
  const pool = open.length ? open : s.exam ? s.topics.filter((t) => !t.runs.some((r) => r.date === today)) : [];
  return [...pool].sort((a, b) => rank(a) - rank(b) || a.step - b.step || a.due.localeCompare(b.due))[0] ?? null;
}
/** Quanto ficou na cabeça: dá para ver o caminho andar. */
export const keptPart = (s: Pick<Subject, 'topics'>) => (s.topics.length ? s.topics.reduce((n, t) => n + Math.min(1, t.step / 4), 0) / s.topics.length : 0);

/* ---------- O que a IA devolve ---------- */

const reply = z.object({ explicacao: z.array(z.string().trim().min(1).max(900)).min(1).max(6), exemplo: z.string().trim().max(1200).default(''), perguntas: z.array(z.unknown()).min(1).max(12) });
/** Lê a resposta da IA sem confiar nela: pergunta malfeita sai, e a lição só vale com três boas. */
export function readLesson(raw: unknown): TopicLesson | null {
  const r = reply.safeParse(raw);
  if (!r.success) return null;
  const asks = r.data.perguntas.flatMap((x, i): Ask[] => {
    const v = x as Record<string, unknown>;
    const a = askSchema.safeParse({ id: `q${i}`, kind: ({ escolha: 'choice', lacuna: 'blank', ordem: 'order', pares: 'pairs', aberta: 'open' } as Record<string, string>)[String(v?.tipo)], q: v?.pergunta, why: v?.porque ?? '', options: v?.opcoes, answer: v?.resposta, also: v?.tambem, parts: v?.partes, pairs: v?.pares });
    if (!a.success) return [];
    const k = a.data;
    if (k.kind === 'choice' && (k.answer >= k.options.length || new Set(k.options.map(fold)).size < k.options.length)) return [];
    if (k.kind === 'blank' && !/_{2,}/.test(k.q)) return [];
    if (k.kind === 'order' && new Set(k.parts).size < k.parts.length) return [];
    if (k.kind === 'pairs' && (new Set(k.pairs.map((p) => p[0])).size < k.pairs.length || new Set(k.pairs.map((p) => p[1])).size < k.pairs.length)) return [];
    return [k];
  });
  return asks.length >= 3 ? { explain: r.data.explicacao, example: r.data.exemplo, asks, by: 'ai' } : null;
}
