import { plain } from './routeIcons';

/*
 * Restaurar em todos os aparelhos, nas chaves que guardam várias coisas num registro só: o que já existia
 * volta como no backup, e o que foi criado depois continua, no fim da lista.
 */

type Obj = Record<string, unknown>;
type Join = (back: unknown, cur: unknown) => unknown;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const obj = (v: unknown): Obj => (isObj(v) ? v : {});
const blank = (v: unknown) => v === undefined || v === null || v === '';
const words = (v: unknown) => plain(String(v)).replace(/\s+/g, ' ').trim();

/** Quem é esta coisa: o id; sem id, o nome dela. */
const nameOf = (x: unknown): unknown => (isObj(x) ? (x.id ?? words(x.title ?? x.text ?? x.name ?? x.kind ?? '')) : x);
/** Uma a uma: duas coisas de mesmo nome continuam duas. `same` junta por dentro a que está nos dois. */
const list =
  (same: Join = (b) => b): Join =>
  (back, cur) => {
    if (!Array.isArray(cur)) return back;
    if (!Array.isArray(back)) return blank(back) ? cur : back;
    const rest = [...cur];
    const out = back.map((b) => {
      const i = rest.findIndex((c) => nameOf(c) === nameOf(b));
      return i < 0 ? b : same(b, rest.splice(i, 1)[0]);
    });
    return [...out, ...rest];
  };
/** Nome → coisa. */
const map =
  (same: Join = (b) => b): Join =>
  (back, cur) => {
    if (!isObj(cur)) return back;
    if (!isObj(back)) return blank(back) ? cur : back;
    return { ...Object.fromEntries(Object.entries(back).map(([k, v]) => [k, k in cur ? same(v, cur[k]) : v])), ...Object.fromEntries(Object.entries(cur).filter(([k]) => !(k in back))) };
  };
/** Os campos citados se juntam; os outros voltam como no backup. */
const fields =
  (how: Record<string, Join>): Join =>
  (back, cur) => {
    if (!isObj(cur)) return back;
    if (!isObj(back)) return blank(back) ? cur : back;
    return { ...back, ...Object.fromEntries(Object.entries(how).filter(([k]) => k in back || k in cur).map(([k, f]) => [k, f(back[k], cur[k])])) };
  };
/** Um texto só: vazio no backup, vale o que foi escrito depois. */
const filled: Join = (back, cur) => (blank(back) ? cur : back);
const later = (back: unknown, cur: unknown) => (String(cur ?? '') > String(back ?? '') ? cur : back);
/** Um registro que só vale para um dia: se o de agora é de outro dia, mais novo, é ele que continua. */
const ofDay =
  (how: Record<string, Join>): Join =>
  (back, cur) =>
    !isObj(cur) || cur.date === obj(back).date ? fields(how)(back, cur) : later(obj(back).date, cur.date) === cur.date ? cur : back;

const WEEK = ['week', 'goalIds', 'days', 'try'];
const week: Join = (back, cur) => {
  if (!isObj(cur) || !isObj(back)) return blank(back) ? cur : back;
  const same = cur.week === back.week;
  // As escolhas e os dias delas andam juntos.
  const now = same ? !(back.goalIds as unknown[] | undefined)?.length : later(back.week, cur.week) === cur.week;
  const pick = Object.fromEntries(WEEK.filter((k) => k in (now ? cur : back)).map((k) => [k, (now ? cur : back)[k]]));
  if (same && blank(pick.try) && cur.try) pick.try = cur.try;
  const rest = Object.fromEntries(Object.entries(back).filter(([k]) => !WEEK.includes(k)));
  return { ...rest, ...pick, moods: map()(back.moods, cur.moods), closed: later(back.closed, cur.closed) ?? null };
};

const KEYS: Array<[RegExp, Join]> = [
  [/^(gym\.plans|interests\.categories)$/, list()],
  [/^(history\.overrides|quickKinds|journalMoodWords|drawTaste|theory|dayPlans)$/, map()],
  [/^tasks\.config$/, fields({ statuses: list(), categories: list() })],
  [/^calendar\.config$/, fields({ categories: list() })],
  [/^dashboard\.config$/, fields({ profiles: list() })],
  [/^my\.letter$/, fields({ letters: map() })],
  [/^year\./, fields({ win: filled, mission: filled, decisions: list(fields({ steps: list() })), build: fields({ title: filled, items: list() }), bosses: map(fields({ hits: list() })) })],
  [/^myPark$/, fields({ spots: map(), looks: map(), built: map(), decor: list(), wins: list(), gifts: list() })],
  [/^weekPlan$/, week],
  [/^(routeExtra|routeNext)$/, ofDay({ ids: list(), order: list(), min: map(), at: map() })],
  [/^routineSteps$/, ofDay({ done: map(list()) })],
  [/^journalMotto:/, filled],
  // Cada um é um registro: o que estava na lixeira no backup e hoje existe continua.
  [/^(topic|miss):/, (back, cur) => (obj(back).deletedAt && isObj(cur) && !cur.deletedAt ? cur : back)],
  // O treino aberto é o de agora: um antigo, já terminado, não reabre.
  [/^gym\.live$/, (_, cur) => cur],
];

/** As chaves em que o que chega atrasado de outro aparelho ainda se junta ao que foi restaurado (domain/sync.ts). */
export const joinsLate = (key: string): boolean => key !== 'gym.live' && KEYS.some(([k]) => k.test(key));

/** O valor do backup com o que foi criado depois dele. Preferência volta como no backup. */
export function keepAdded(key: string, back: unknown, cur: unknown): unknown {
  const join = KEYS.find(([k]) => k.test(key))?.[1];
  return join ? join(back, cur) : back;
}
