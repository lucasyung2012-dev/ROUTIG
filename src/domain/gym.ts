import type { DateKey } from './dates';
import type { Stop } from './route';
import { plain } from './routeIcons';

/* Treino da academia: fichas (A, B, C), séries com repetições e carga, recordes. Só carga do exercício, nunca peso do corpo (Parte 12.4). */

export interface GymSet {
  ex: string;
  reps: number;
  kg: number | null;
}
export interface GymExercise {
  name: string;
  sets: number;
  reps: number;
  kg: number | null;
}
export interface GymPlan {
  id: string;
  name: string;
  exercises: GymExercise[];
}
export interface LiveSet {
  reps: number;
  kg: number | null;
  done: boolean;
}
export interface LiveExercise {
  name: string;
  sets: LiveSet[];
}
export interface LiveWorkout {
  planId: string | null;
  name: string;
  startedAt: string;
  items: LiveExercise[];
  /** Começou por um compromisso ou tarefa do Hoje: terminar o treino conclui ele. */
  from?: { stop: Stop; date: DateKey };
  /** Hora (ms) em que o descanso acaba. */
  restUntil: number | null;
}
interface WithSets {
  date: DateKey;
  createdAt: string;
  planId?: string | null;
  sets?: GymSet[];
}

export const isGym = (s: { name: string; kind: string }) => s.kind === 'other' && /\b(?:academia|musculacao|gym|weights?|crossfit)\b/.test(plain(s.name));
/** Uma parada do Hoje que é treino de academia. */
export const isGymStop = (title: string) => /\b(?:academia|musculacao|malhar|gym)\b/.test(plain(title));
export const exKey = (name: string) => plain(name).replace(/[^a-z0-9]+/g, ' ').trim();

const KNOWN = /\b(?:supino|agachamentos?|leg ?press|roscas?|remadas?|puxadas?|desenvolvimento|elevac(?:ao|oes)|triceps|biceps|crucifixo|flex(?:ao|oes)|abdomina(?:l|is)|prancha|cadeira (?:extensora|flexora|abdutora|adutora)|(?:mesa )?flexora|extensora|stiff|(?:levantamento )?terra|panturrilhas?|afundo|passada|barra fixa|paralelas?|hack|peck ?deck|voador|cross ?over|mergulho|encolhimento|hip thrust|burpees?|squats?|bench press|deadlift|curls?|pull ?ups?|push ?ups?|rows?|lunges?|plank)\b/;
const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c === '×' ? 'x' : c)).join('');
const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** "Supino 3x10 40kg", "fiz supino 3 de 10 com 20 quilos". `loose` é a linha de uma ficha: vale só o nome. */
export function parseExercise(input: string, loose = false): GymExercise | null {
  let s = ` ${input.replace(/\s+/g, ' ').trim()} `;
  const take = (re: RegExp) => {
    const m = re.exec(flat(s));
    if (m) s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`;
    return m;
  };
  const kg = take(/ (?:com |de |a )?(\d{1,3}(?:[.,]\d{1,2})?) ?(?:kgs?|quilos?|kilos?)(?= |,|\.)(?: (?:de |em )?cada (?:lado|braco|perna))?/);
  const by = take(/ (?:de )?(\d{1,2}) ?(?:x|\*|por|de|vezes(?: de)?|series? (?:de|com)|sets? of) ?(\d{1,3})(?: (?:repeticoes|reps?|vezes))?(?= |,|\.)/);
  const only = by ? null : take(/ (?:de )?(\d{1,3}) (?:repeticoes|reps?)(?= |,|\.)/) ?? take(/ (?:de )?(\d{1,2}) series?(?= |,|\.)/);
  const first = by || only ? null : take(/^ (?:fiz )?(\d{1,3}) (?=\S)/);
  const name = s
    .replace(/[\s,.;:–-]+$/g, '')
    .trim()
    .replace(/^(?:(?:hoje|eu|fiz|treinei|no|na|o|a|de|do|da|did|i)\s+)+/i, '')
    .replace(/\s+(?:de|com|no|na|em)$/i, '')
    .replace(/^[-•*\d.)\s]+/, '')
    .trim();
  if (name.length < 3 || /\d/.test(name)) return null;
  const known = KNOWN.test(flat(name));
  if (!loose && !(known && (by || only || first)) && !(by && kg && /x|\*|serie/.test(by[0]))) return null;
  const series = !!only && /serie/.test(only[0]);
  const sets = by ? Number(by[1]) : series ? Number(only![1]) : (only || first) && !loose ? 1 : 3;
  const reps = by ? Number(by[2]) : series ? 10 : only ? Number(only[1]) : first ? Number(first[1]) : 10;
  if (sets < 1 || sets > 12 || reps < 1 || reps > 300) return null;
  const load = kg ? Number(kg[1]!.replace(',', '.')) : null;
  return { name: cap(name).slice(0, 60), sets, reps, kg: load };
}
/** Uma frase com um ou mais exercícios. Só vale se todos forem exercícios. */
export function parseLift(input: string): GymExercise[] | null {
  const parts = input.split(/\s*(?:;|,(?!\d))\s*(?:e\s+|depois\s+)?|\s+(?:e depois|depois|e)\s+(?=\D)/).filter((x) => x.trim());
  const l = parts.map((x) => parseExercise(x));
  return l.length && l.every((x) => x) ? (l as GymExercise[]) : null;
}
/** Uma linha por exercício, como no papel. */
export const parsePlan = (text: string): GymExercise[] => text.split('\n').map((l) => parseExercise(l, true)).filter((x): x is GymExercise => !!x).slice(0, 30);
export const formatKg = (n: number, locale = 'pt-BR') => n.toLocaleString(locale, { maximumFractionDigits: 2 });
export const exerciseLine = (e: GymExercise, locale?: string) => `${e.name} ${e.sets}x${e.reps}${e.kg ? ` ${formatKg(e.kg, locale)}kg` : ''}`;

/** "Treino de peito 1h": o grupo que foi treinado. */
export const MUSCLE = /^(?:(?:de |do |da |dos )?(?:peito|costas|pernas?|bracos?|ombros?|biceps|triceps|gluteos?|abdomen|superior(?:es)?|inferior(?:es)?|membros (?:superiores|inferiores)|corpo todo|full body|push|pull|legs?|[a-f])(?: e |,? )?)+$/;

/* ---------- Histórico ---------- */

const sorted = <A extends WithSets>(acts: readonly A[]) => acts.filter((a) => a.sets?.length).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
const beats = (a: { kg: number | null; reps: number }, b: { kg: number | null; reps: number }) => (a.kg ?? 0) > (b.kg ?? 0) || ((a.kg ?? 0) === (b.kg ?? 0) && a.reps > b.reps);
export const bestSet = (sets: readonly GymSet[]) => sets.reduce<GymSet | null>((m, s) => (!m || beats(s, m) ? s : m), null);

export interface ExerciseStat {
  key: string;
  name: string;
  best: GymSet & { date: DateKey };
  /** Do mais antigo para o mais novo. */
  days: Array<{ date: DateKey; sets: GymSet[]; top: GymSet }>;
}
export function exerciseStats(acts: readonly WithSets[]): ExerciseStat[] {
  const out = new Map<string, ExerciseStat>();
  for (const a of sorted(acts)) {
    const by = new Map<string, GymSet[]>();
    for (const s of a.sets!) by.set(exKey(s.ex), [...(by.get(exKey(s.ex)) ?? []), s]);
    for (const [key, sets] of by) {
      const top = bestSet(sets)!;
      const cur = out.get(key) ?? { key, name: top.ex, best: { ...top, date: a.date }, days: [] };
      if (beats(top, cur.best)) cur.best = { ...top, date: a.date };
      cur.days.push({ date: a.date, sets, top });
      out.set(key, cur);
    }
  }
  return [...out.values()].sort((a, b) => b.days.at(-1)!.date.localeCompare(a.days.at(-1)!.date) || a.name.localeCompare(b.name));
}
/** Os exercícios em que hoje passou do que já tinha feito. O primeiro registro não é recorde. */
export function newRecords(sets: readonly GymSet[], before: readonly WithSets[]): GymSet[] {
  const old = new Map(exerciseStats(before).map((e) => [e.key, e.best]));
  return [...new Set(sets.map((s) => exKey(s.ex)))].flatMap((k) => {
    const top = bestSet(sets.filter((s) => exKey(s.ex) === k))!;
    return old.has(k) && beats(top, old.get(k)!) ? [top] : [];
  });
}
export const volume = (sets: readonly GymSet[]) => Math.round(sets.reduce((n, s) => n + s.reps * (s.kg ?? 0), 0));

/** Depois da A vem a B; depois da última, volta para a primeira. */
export function nextPlan(plans: readonly GymPlan[], acts: readonly WithSets[]): GymPlan | null {
  if (!plans.length) return null;
  const last = [...acts].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).find((a) => plans.some((p) => p.id === a.planId));
  return plans[(plans.findIndex((p) => p.id === last?.planId) + 1) % plans.length]!;
}
/** Os exercícios já com a carga e as repetições da última vez. */
export function prepare(exercises: readonly GymExercise[], acts: readonly WithSets[]): LiveExercise[] {
  const stats = new Map(exerciseStats(acts).map((e) => [e.key, e]));
  return exercises.map((e) => {
    const last = stats.get(exKey(e.name))?.days.at(-1)?.sets;
    return { name: e.name, sets: Array.from({ length: e.sets }, (_, i) => ({ reps: last?.[i]?.reps ?? last?.at(-1)?.reps ?? e.reps, kg: last?.[i]?.kg ?? last?.at(-1)?.kg ?? e.kg, done: false })) };
  });
}
export const doneSets = (w: Pick<LiveWorkout, 'items'>): GymSet[] => w.items.flatMap((e) => e.sets.filter((s) => s.done).map((s) => ({ ex: e.name, reps: s.reps, kg: s.kg })));

const TEMPLATE: Array<[string, string, string]> = [
  ['A', 'Peito, ombros e tríceps', 'Supino reto 3x10\nSupino inclinado 3x10\nDesenvolvimento 3x10\nElevação lateral 3x12\nTríceps na corda 3x12'],
  ['B', 'Costas e bíceps', 'Puxada na frente 3x10\nRemada baixa 3x10\nRemada com halter 3x10\nRosca direta 3x10\nRosca martelo 3x12'],
  ['C', 'Pernas e abdômen', 'Agachamento 3x10\nLeg press 3x12\nCadeira extensora 3x12\nMesa flexora 3x12\nPanturrilha 3x15\nAbdominal 3x15'],
];
export const templatePlans = (id: () => string): GymPlan[] => TEMPLATE.map(([l, name, text]) => ({ id: id(), name: `${l}: ${name}`, exercises: parsePlan(text) }));
