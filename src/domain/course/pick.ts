import { addDays, type DateKey } from '../dates';
import { nextTopic, shuffled, stateOf, type Ask, type Subject, type Topic } from '../lesson';
import { plain } from '../routeIcons';
import type { Course, Unit } from './parse';
import { makeSum } from './sums';

/* Que lição vem agora, que perguntas ela faz desta vez e o que a pessoa já sabia. */

export const unitId = (u: Pick<Unit, 'id'>) => `u-${u.id}`;
/** Uma lição do curso como assunto do caminho. Antes de ser feita, ela ainda não está no banco. */
export const unitTopic = (u: Unit, subject: string, today: DateKey): Topic => ({ id: unitId(u), subject, title: u.title, date: today, said: '', lesson: null, step: 0, due: today, runs: [], wrong: [], unit: u.id, createdAt: '', deletedAt: null });

/** A certa vem sempre em primeiro no texto; na tela, não. */
const mixed = (a: Ask, seed: string): Ask => {
  if (a.kind !== 'choice') return a;
  const options = shuffled(a.options, `${a.id}${seed}`);
  return { ...a, options, answer: options.indexOf(a.options[a.answer]!) };
};
const LESSON = 8;
/**
 * As perguntas desta vez: primeiro o que a pessoa errou (a conta volta com outros números), depois contas novas
 * e as próximas da fila. Cada volta mostra perguntas diferentes, até passar por todas.
 */
export function unitAsks(u: Unit, t: Pick<Topic, 'runs' | 'wrong' | 'bad'>, o: { voice?: boolean; count?: number; salt?: string } = {}): Ask[] {
  const count = o.count ?? LESSON;
  const round = t.runs.length;
  const seed = `${u.id}${round}${o.salt ?? ''}`;
  const ok = u.asks.filter((a) => !t.bad?.includes(a.id) && (o.voice !== false || !('say' in a && a.say)));
  const again = [...new Set(t.wrong.map((w) => (w.startsWith('@') ? w.split(':')[0]! : w)))].slice(0, 4).flatMap((w, i): Ask[] => {
    if (w.startsWith('@')) return u.gens.includes(w.slice(1)) ? [makeSum(w.slice(1), `${seed}e${i}`)] : [];
    const a = ok.find((x) => x.id === w);
    return a ? [mixed(a, seed)] : [];
  });
  const sums = u.gens.length ? Array.from({ length: Math.max(0, 4 - again.filter((a) => a.id.startsWith('@')).length) }, (_, i) => makeSum(u.gens[(i + round) % u.gens.length]!, `${seed}n${i}`)) : [];
  // Duas contas iguais por acaso não ensinam nada.
  const fresh = sums.filter((a, i) => ![...again, ...sums.slice(0, i)].some((x) => x.q === a.q));
  const line = shuffled(ok, u.id).filter((a) => !again.some((x) => x.id === a.id));
  const need = Math.max(0, count - again.length - fresh.length);
  const from = line.length ? (round * need) % line.length : 0;
  const next = [...line.slice(from), ...line.slice(0, from)].slice(0, need).map((a) => mixed(a, seed));
  // Conta e pergunta intercaladas: trocar de tipo faz pensar em vez de repetir.
  const rest: Ask[] = [];
  for (let i = 0; i < Math.max(fresh.length, next.length); i++) rest.push(...[next[i], fresh[i]].filter((x): x is Ask => !!x));
  return [...again, ...rest].slice(0, count);
}

/* ---------- Teste do começo ---------- */
const PROBES = 10;
/** Até dez lições espalhadas pelo curso, do fácil ao difícil, uma pergunta de cada. */
export function placement(c: Course, salt: string): Array<{ unit: Unit; ask: Ask }> {
  const n = Math.min(PROBES, c.units.length);
  const at = [...new Set(Array.from({ length: n }, (_, i) => Math.round((i * (c.units.length - 1)) / Math.max(1, n - 1))))];
  return at.map((i) => {
    const unit = c.units[i]!;
    const pool = unit.asks.filter((a) => a.kind === 'choice' || (a.kind === 'blank' && !a.say && !unit.gens.length));
    const ask = unit.gens.length ? makeSum(unit.gens[0]!, salt) : mixed(shuffled(pool, salt + unit.id)[0]!, salt);
    return { unit, ask };
  });
}
/** O que já sabia: a lição testada e acertada, e as que ficam entre duas acertadas. */
export function knownUnits(c: Course, probes: ReadonlyArray<{ unit: Unit; ask: Ask }>, wrong: readonly string[]): string[] {
  const right = new Map(probes.map((p) => [c.units.findIndex((u) => u.id === p.unit.id), !wrong.includes(p.ask.id)]));
  const at = [...right.keys()].sort((a, b) => a - b);
  return c.units.filter((_, i) => right.get(i) ?? (right.get(at.filter((x) => x < i).at(-1)!) && right.get(at.find((x) => x > i)!))).map((u) => u.id);
}
/** Já sabia: fica verde e volta mais para frente, em dias espalhados, para conferir. */
export const knownTopic = (u: Unit, subject: string, today: DateKey, n: number): Topic => ({ ...unitTopic(u, subject, today), known: true, step: 3, due: addDays(today, 10 + n * 2), runs: [{ date: today, right: 1, total: 1 }], createdAt: new Date().toISOString() });

/* ---------- A próxima ---------- */
const SMALL = new Set(['prova', 'teste', 'para', 'sobre', 'capitulo', 'capitulos', 'pagina', 'paginas', 'materia', 'bimestre', 'trimestre', 'matematica', 'fisica', 'quimica', 'biologia', 'historia', 'geografia', 'portugues', 'ingles', 'alemao', 'segundo', 'primeiro', 'grau']);
/** A lição cai na prova? Compara as palavras do que foi marcado com as da lição. */
export function inExam(u: Pick<Unit, 'keys'>, exam: string): boolean {
  const own = u.keys.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !SMALL.has(w));
  // "Funções" e "função" são a mesma coisa: vale o começo da palavra.
  const stem = (w: string) => w.replace(/(?:oes|aes|ao|ais|is|as|os|es|s|a|o|e)$/, '');
  return plain(exam).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !SMALL.has(w)).some((w) => own.some((x) => x === w || (stem(x).length > 3 && stem(x) === stem(w))));
}
/** A próxima lição nova: o que cai na prova passa na frente; depois, a ordem do curso. */
export function nextUnit(c: Course, rows: readonly Topic[], exam = ''): Unit | null {
  const done = new Set(rows.filter((r) => r.unit && r.runs.length).map((r) => r.unit));
  const open = c.units.filter((u) => !done.has(u.id));
  return (exam && open.find((u) => inExam(u, exam))) || open[0] || null;
}
/**
 * O que fazer agora numa matéria. Com prova marcada: o que cai nela e venceu, o que cai e ainda não foi visto,
 * e só depois o resto. Sem prova: rever o que venceu e, em dia, uma lição nova.
 */
export function nextUp(s: Subject, c: Course | null, today: DateKey): Topic | null {
  const old = nextTopic(s, today);
  if (!c) return old;
  const virtual = (u: Unit | null) => (u ? unitTopic(u, s.name, today) : null);
  const open = s.topics.some((x) => stateOf(x, today) !== 'kept');
  const exam = s.exam ? `${s.exam.title} ${s.exam.about ?? ''}` : '';
  if (exam) {
    const falls = (x: Topic) => (x.unit ? c.units.some((u) => u.id === x.unit && inExam(u, exam)) : inExam({ keys: plain(x.title) }, exam));
    const hot = { ...s, topics: s.topics.filter(falls) };
    if (hot.topics.some((x) => stateOf(x, today) !== 'kept')) return nextTopic(hot, today);
    const fresh = nextUnit({ ...c, units: c.units.filter((u) => inExam(u, exam)) }, s.topics);
    if (fresh) return virtual(fresh);
    if (!open && hot.topics.length) return nextTopic(hot, today) ?? old;
  }
  return (open ? old : null) ?? virtual(nextUnit(c, s.topics)) ?? old;
}
/** Quanto do curso já passou pela cabeça. */
export const doneUnits = (c: Course, rows: readonly Topic[]) => c.units.filter((u) => rows.some((r) => r.unit === u.id && r.runs.length)).length;
export const unitState = (r: Topic | undefined, today: DateKey) => (r && r.runs.length ? stateOf(r, today) : 'ahead');
