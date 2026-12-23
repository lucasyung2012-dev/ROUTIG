import { plain } from './routeIcons';

/**
 * O humor do caderno. A pessoa diz como está com as palavras dela ("cansado, mas feliz") ou toca numa carinha.
 * Cada vez é guardada com a hora, e pode ter vários sentimentos juntos.
 */
export const MOODS = ['awful', 'sad', 'angry', 'anxious', 'tired', 'ok', 'calm', 'good', 'happy', 'great'] as const;
export type MoodId = (typeof MOODS)[number];

/** `up`: de 0 (péssimo) a 4 (ótimo), para comparar os dias. */
export const MOOD: Record<MoodId, { color: string; up: number }> = {
  awful: { color: '#8190A8', up: 0 },
  sad: { color: '#6FA8F5', up: 1 },
  angry: { color: '#F26D61', up: 1 },
  anxious: { color: '#F9A052', up: 1 },
  tired: { color: '#B79CED', up: 1.5 },
  ok: { color: '#CDC9BD', up: 2 },
  calm: { color: '#6BD0D4', up: 3 },
  good: { color: '#A9D86A', up: 3 },
  happy: { color: '#FFD24A', up: 4 },
  great: { color: '#FF94C2', up: 4 },
};

export interface Feel {
  id: string;
  /** Minutos do dia; null numa folha de outro dia. */
  at: number | null;
  moods: MoodId[];
  /** Nas palavras da pessoa. Vazio quando ela só tocou na carinha. */
  text: string;
}
export const FEEL_MAX = 160;
const LIMIT = 24;

const isMood = (m: unknown): m is MoodId => (MOODS as readonly unknown[]).includes(m);
export const cleanFeels = (l: readonly Feel[]): Feel[] =>
  l.map((f) => ({ id: f.id, at: f.at === null ? null : Math.min(1439, Math.max(0, Math.round(f.at))), moods: [...new Set(f.moods.filter(isMood))], text: f.text.trim().slice(0, FEEL_MAX) })).filter((f) => f.moods.length).slice(-LIMIT);
export const upOf = (moods: readonly MoodId[]) => moods.reduce((n, m) => n + MOOD[m].up, 0) / moods.length;

/** Carinhas das folhas antigas, que só tinham cinco. */
const OLD: MoodId[] = ['awful', 'sad', 'ok', 'good', 'great'];
/** O humor com que o dia ficou: o último que foi dito. */
export function dayMoods(d: { mood: number | null; feels?: Feel[] } | null | undefined): MoodId[] {
  const last = d?.feels?.at(-1);
  return last ? last.moods : d?.mood != null ? [OLD[d.mood] ?? 'ok'] : [];
}

/** O humor de agora: o que foi marcado há pouco ainda pode ganhar palavras ou outra carinha. */
export const currentFeel = (feels: readonly Feel[], now: number | null): Feel | undefined => {
  const last = feels.at(-1);
  return last && (now === null || last.at === null || (now >= last.at && now - last.at <= 30)) ? last : undefined;
};
/** As carinhas confirmadas: corrige o humor `edit`, ou guarda um novo com a hora de agora. */
export function putMood(feels: readonly Feel[], edit: string | null, moods: readonly MoodId[], now: number | null, id: string): Feel[] {
  if (!moods.length) return [...feels];
  if (edit && feels.some((f) => f.id === edit)) return feels.map((f) => (f.id === edit ? { ...f, moods: [...moods] } : f));
  return [...feels, { id, at: now, moods: [...moods], text: '' }];
}
/** As palavras entram na carinha tocada há pouco, se ela ainda não tem nenhuma. */
export function sayFeel(feels: readonly Feel[], text: string, moods: MoodId[], now: number | null, id: string): Feel[] {
  const cur = currentFeel(feels, now);
  return cur && !cur.text ? feels.map((f) => (f === cur ? { ...f, text, moods: moods.length ? moods : f.moods } : f)) : [...feels, { id, at: now, moods, text }];
}

/** Corrige as carinhas e as palavras de um humor. A hora só muda se a pessoa mudar; o dia, nunca. */
export function editFeel(feels: readonly Feel[], x: Feel, id: string): Feel[] {
  if (!x.moods.length) return [...feels];
  // Folha antiga: o humor dela ganha um lugar, sem inventar hora.
  if (!x.id) return [{ ...x, id }, ...feels];
  const old = feels.find((f) => f.id === x.id);
  const next = feels.map((f) => (f.id === x.id ? x : f));
  return old && old.at !== x.at && next.every((f) => f.at !== null) ? next.sort((a, b) => a.at! - b.at!) : next;
}

/* ---------- Entender as palavras ---------- */

const WORDS: Array<[RegExp, MoodId]> = [
  [/^(?:pessim[oa]|horrivel|terrivel|arrasad[oa]|destruid[oa]|acabad[oa]|no fundo do poco|awful|terrible|horrible|miserable)\b/, 'awful'],
  [/^(?:triste\w*|mal|ruim|chatead[oa]|magoad[oa]|desanimad[oa]|decepcionad[oa]|sozinh[oa]|solitari[oa]|pra baixo|para baixo|deprimid[oa]|com saudades?|frustrad[oa]|chorando|chat[oa](?![a-z])|sad|down|lonely|disappointed|bad|upset)\b/, 'sad'],
  [/^nervos[oa] com (?:raiva|meu|minha|ele|ela|voce|o meu|a minha)\b/, 'angry'],
  [/^(?:nervos[oa]|com frio na barriga|nervous)\b/, 'anxious'],
  [/^(?:brav[oa]|irritad[oa]|com raiva|raiva|put[oa]|estressad[oa]|furios[oa]|indignad[oa]|de saco cheio|angry|mad|annoyed|stressed|pissed)\b/, 'angry'],
  [/^(?:ansios[oa]|preocupad[oa]|com medo|assustad[oa]|apreensiv[oa]|tens[oa]|insegur[oa]|agitad[oa]|perdid[oa]|sobrecarregad[oa]|anxious|worried|scared|afraid|overwhelmed)\b/, 'anxious'],
  [/^(?:cansad[oa]|cansativ[oa]|exaust[oa]|com sono|sono|sonolent[oa]|mort[oa]|esgotad[oa]|com preguica|preguica|quebrad[oa]|doente|tired|exhausted|sleepy|sick)\b/, 'tired'],
  [/^(?:normal|mais ou menos|ok|okay|tanto faz|entediad[oa]|com tedio|tedio|neutr[oa]|indiferente|nem bem nem mal|so-so|bored|meh)\b/, 'ok'],
  [/^(?:calm[oa]|tranquil[oa]|de boa|relaxad[oa]|em paz|sossegad[oa]|leve|suave|descansad[oa]|aliviad[oa]|calm|relaxed|chill|peaceful|relieved)\b/, 'calm'],
  [/^(?:bem|bom|boa|legal|satisfeit[oa]|confiante|focad[oa]|produtiv[oa]|motivad[oa]|determinad[oa]|good|fine|well|nice|focused|productive|motivated)\b/, 'good'],
  [/^(?:feliz\w*|alegre|content[e]?|animad[oa]|empolgad[oa]|orgulhos[oa]|grat[oa]|divertid[oa]|apaixonad[oa]|happy|glad|excited|proud|grateful)\b/, 'happy'],
  [/^(?:incrivel|otim[oa]|maravilhos[oa]|perfeit[oa]|radiante|realizad[oa]|nas nuvens|fantastic[oa]|excelente|great|amazing|awesome|perfect|wonderful)\b/, 'great'],
];
const NOT = /\b(?:nao|nem|sem|not|never|nunca)(?: (?:to|tou|estou|ta|esta|me sinto|me senti|fiquei|muito|tao|mais|i'?m|feeling|so|very))* ?$/;
/** Aqui a pessoa conta o motivo, e não o que sente. */
const WHY = /\b(?:porque|pq|por causa|ja que|because|since)\b/;
const START = /^(?:(?:hoje|agora|eu|mas|ainda|hj|e) )*(?:(?:to|tou|estou|ando|estava|tava|fiquei|me sinto|me senti|me sentindo|acordei|i'?m|i am|i feel|i felt|feeling)\b ?)?/;
const FILL = /^(?:(?:um pouco|bem|muito|meio|super|tao|mega|bastante|quase|so|very|a bit|really)\b ?)+/;

/** Palavras que a pessoa ensinou tocando na carinha ("de boa na lagoa" → calmo). */
let learned: ReadonlyMap<string, MoodId> = new Map();
export function learnMoods(raw: unknown): void {
  learned = new Map(raw && typeof raw === 'object' ? Object.entries(raw).filter((e): e is [string, MoodId] => isMood(e[1])) : []);
}
/** O que guardar quando ela ensina: a frase sem o "tô meio". */
export const learnKey = (text: string) => plain(text).split(WHY)[0]!.replace(START, '').replace(FILL, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

/** Os sentimentos ditos, na ordem, no máximo dois. Vazio quando não reconhece nenhum. */
export function readMoods(text: string): MoodId[] {
  const all = plain(text);
  const find = (s: string): MoodId[] => {
    const out: MoodId[] = [];
    let end = 0;
    for (const m of s.matchAll(/(?<![a-z0-9])[a-z]/g)) {
      if (m.index < end) continue;
      const rest = s.slice(m.index);
      const before = s.slice(0, m.index);
      const own = [...learned].find(([k]) => rest.startsWith(k) && !/[a-z0-9]/.test(rest[k.length] ?? ''));
      const hit = own?.[1] ?? WORDS.find(([re]) => re.test(rest))?.[1];
      if (!hit) continue;
      end = m.index + (own ? own[0].length : WORDS.map(([re]) => re.exec(rest)?.[0].length ?? 0).find(Boolean)!);
      // "Mais ou menos bem", "bem cansado": a primeira palavra só mede a segunda.
      if (/^bem (?!mas|e\b|com\b|que\b|hoje|porque)[a-z]/.test(rest) && WORDS.some(([re]) => re.test(rest.slice(4)))) continue;
      if (NOT.test(before)) {
        if (hit === 'good' || hit === 'happy' || hit === 'great') out.push('sad');
        continue;
      }
      if (!out.includes(hit)) out.push(hit);
    }
    return out.slice(0, 2);
  };
  const [first] = all.split(WHY);
  const got = find(first!);
  return got.length ? got : find(all);
}

/** No "+": a frase começa dizendo como a pessoa está ("tô ansioso com a prova")? */
export function saysMood(text: string): MoodId[] {
  const p = plain(text).trim();
  // "O dia foi bom", "estressado com tanta tarefa": sem o "tô" também vale.
  if (/^(?:hoje )?(?:o |meu )?dia (?:foi|esta sendo|ta sendo|ta|esta) (?:[a-z]+ ){0,2}[a-z]+[!. ]*$/.test(p)) return readMoods(text);
  if (/^(?:(?:muito|meio|bem|super|bastante) )?[a-z]+(?:ad[oa]|id[oa]|os[oa]|az|iz|ste|gre|sm[oa]|lm[oa]|v[oa])(?: (?:com|demais|hoje|porque|por causa)\b.*|[!. ]*)$/.test(p) && WORDS.some(([re]) => re.test(p.replace(FILL, '')))) return readMoods(text);
  const said = /^(?:(?:hoje|agora|eu|mas|ainda|e) )*(?:to|tou|estou|ando|estava|tava|fiquei|me sinto|me senti|acordei|i'?m|i am|i feel|i felt)\b ?/.exec(p);
  if (!said) return [];
  const rest = p.slice(said[0].length).replace(/^nao (?:to|estou|me sinto) /, 'nao ').replace(FILL, '');
  if (/^(?:(?:muito|super|bastante|tudo|meio) )*bem[!. ]*$/.test(p.slice(said[0].length))) return ['good'];
  const near = WORDS.some(([re]) => re.test(rest)) || /^nao /.test(rest) || [...learned.keys()].some((k) => rest.startsWith(k));
  return near ? readMoods(text) : [];
}

/** Em quantos dias cada humor apareceu, do mais comum para o menos. O dia com dois "feliz" conta uma vez. */
export function moodTotals(days: ReadonlyArray<{ mood: number | null; feels?: Feel[] } | null | undefined>): Array<{ mood: MoodId; days: number }> {
  const n = new Map<MoodId, number>();
  for (const d of days) for (const m of new Set(d?.feels?.length ? d.feels.flatMap((f) => f.moods) : dayMoods(d))) n.set(m, (n.get(m) ?? 0) + 1);
  return [...n].map(([mood, days]) => ({ mood, days })).sort((a, b) => b.days - a.days || MOODS.indexOf(b.mood) - MOODS.indexOf(a.mood));
}
