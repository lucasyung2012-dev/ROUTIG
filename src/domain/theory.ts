import type { Ask } from './lesson';

/* Teoria e ouvido: tríades, acordes de quatro notas, intervalos e campo harmônico. As contas são feitas aqui, sem IA. */

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
export const PT: Record<string, string> = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };
export const notePt = (n: string) => `${PT[n[0]!]}${n.slice(1).replace(/#/g, '♯').replace(/b/g, '♭')}`;
export const pitch = (n: string) => (NATURAL[LETTERS.indexOf(n[0] as 'C')]! + [...n.slice(1)].reduce((x, c) => x + (c === '#' ? 1 : -1), 0) + 12) % 12;
/** Sobe `steps` letras e `semis` semitons: escreve a nota com o nome certo (Fá♯, e não Sol♭). */
export function up(root: string, steps: number, semis: number): string {
  const at = (LETTERS.indexOf(root[0] as 'C') + steps) % 7;
  const d = ((pitch(root) + semis - NATURAL[at]! + 18) % 12) - 6;
  return LETTERS[at]! + (d > 0 ? '#'.repeat(d) : 'b'.repeat(-d));
}
export const INTERVALS = { m2: [1, 1], M2: [1, 2], m3: [2, 3], M3: [2, 4], P4: [3, 5], d5: [4, 6], P5: [4, 7], A5: [4, 8], m6: [5, 8], M6: [5, 9], d7: [6, 9], m7: [6, 10], M7: [6, 11], P8: [7, 12] } as const;
export type Interval = keyof typeof INTERVALS;
export const INTERVAL_PT: Record<Interval, string> = { m2: 'Segunda menor', M2: 'Segunda maior', m3: 'Terça menor', M3: 'Terça maior', P4: 'Quarta justa', d5: 'Quinta diminuta', P5: 'Quinta justa', A5: 'Quinta aumentada', m6: 'Sexta menor', M6: 'Sexta maior', d7: 'Sétima diminuta', m7: 'Sétima menor', M7: 'Sétima maior', P8: 'Oitava' };
export const INTERVAL_EN: Record<Interval, string> = { m2: 'Minor second', M2: 'Major second', m3: 'Minor third', M3: 'Major third', P4: 'Perfect fourth', d5: 'Diminished fifth', P5: 'Perfect fifth', A5: 'Augmented fifth', m6: 'Minor sixth', M6: 'Major sixth', d7: 'Diminished seventh', m7: 'Minor seventh', M7: 'Major seventh', P8: 'Octave' };

export const CHORDS = {
  '': ['M3', 'P5'],
  m: ['m3', 'P5'],
  dim: ['m3', 'd5'],
  '7M': ['M3', 'P5', 'M7'],
  m7: ['m3', 'P5', 'm7'],
  '7': ['M3', 'P5', 'm7'],
  'm7(b5)': ['m3', 'd5', 'm7'],
} as const satisfies Record<string, readonly Interval[]>;
export type ChordKind = keyof typeof CHORDS;
export const chordNotes = (root: string, kind: ChordKind): string[] => [root, ...CHORDS[kind].map((i) => up(root, INTERVALS[i][0], INTERVALS[i][1]))];
const MAJOR: ReadonlyArray<readonly [number, number]> = [[0, 0], [1, 2], [2, 4], [3, 5], [4, 7], [5, 9], [6, 11]];
/** Campo harmônico maior: em tríades ou com a sétima. */
export const harmonicField = (key: string, sevenths = false): string[] => MAJOR.map(([s, h], i) => up(key, s, h) + (sevenths ? ['7M', 'm7', 'm7', '7M', '7', 'm7', 'm7(b5)'] : ['', 'm', 'm', '', '', 'm', 'dim'])[i]!);

const KEYS = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'] as const;
/** O nome mais comum de cada nota. */
export const PITCH = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'] as const;
const DEGREE = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const show = (n: string) => n.replace(/#/g, '♯').replace(/b(?!5)/g, '♭');

export type EarAsk = { id: string; kind: 'ear'; notes: number[]; together: boolean; options: string[]; answer: number; why: string };
/** Para responder tocando. Com `heard`, a pessoa ouve a nota e procura no braço. */
export type PlayAsk = { id: string; kind: 'play'; q: string; want: number[]; heard?: number; why: string };
export const THEORY_SKILLS = ['find', 'neck', 'field', 'triads', 'sevenths', 'ear'] as const;
export type TheorySkill = (typeof THEORY_SKILLS)[number];
/** Refazer uma questão errada, a partir da foto. */
export type PhotoAsk = { id: string; kind: 'photo'; q: string; fileId: string; answer: string; why: string };
export type TheoryAsk = Ask | EarAsk | PlayAsk | PhotoAsk;

export interface TheoryText {
  field: (key: string, degree: string) => string;
  fieldWhy: (key: string, list: string) => string;
  notes: (chord: string) => string;
  which: (from: string, to: string) => string;
  what: (chord: string, part: string) => string;
  major: string;
  minor: string;
  interval: Record<Interval, string>;
  up: (interval: string, semis: number) => string;
  /** Tocar: uma nota, um intervalo a partir dela ou um acorde nota por nota. */
  play: { note: (n: string) => string; from: (interval: string, n: string) => string; chord: (c: string) => string; find: string };
}
/** Uma rodada de cinco. `rnd` vem de fora para o teste poder repetir. */
export function theoryRound(skill: TheorySkill, level: number, tx: TheoryText, rnd: () => number = Math.random, count = 5): TheoryAsk[] {
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)]!;
  const mix = (right: string, wrong: readonly string[]) => {
    const others = [...new Set(wrong)].filter((x) => x !== right).sort(() => rnd() - 0.5).slice(0, 3);
    const at = Math.floor(rnd() * (others.length + 1));
    return { options: [...others.slice(0, at), right, ...others.slice(at)], answer: at };
  };
  const keys = KEYS.slice(0, Math.min(KEYS.length, 2 + level));
  const seen = new Set<string>();
  const out: TheoryAsk[] = [];
  for (let tries = 0; out.length < count && tries < 80; tries++) {
    const root = pick(keys);
    let a: TheoryAsk;
    let sign: string;
    if (skill === 'find') {
      // Ouve e acha: no começo só cordas soltas e as primeiras casas; depois, o braço até a 7ª casa.
      const low = level < 2 ? pick([40, 43, 45, 48, 50, 52, 55, 57, 59, 60, 62, 64]) : 40 + Math.floor(rnd() * (level < 3 ? 25 : 32));
      sign = `h${low}`;
      const name = PITCH[low % 12]!;
      a = { id: sign, kind: 'play', q: tx.play.find, want: [low], heard: low, why: notePt(name) };
    } else if (skill === 'neck') {
      const kind = level < 2 ? (rnd() < 0.5 ? 'note' : 'from') : pick(['note', 'from', 'from', 'chord'] as const);
      if (kind === 'note') {
        const n = pick(level < 3 ? (['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const) : (['F#', 'C#', 'Bb', 'Eb', 'G#'] as const));
        sign = `o${n}`;
        a = { id: sign, kind: 'play', q: tx.play.note(notePt(n)), want: [pitch(n)], why: notePt(n) };
      } else if (kind === 'from') {
        const it = pick<Interval>(level < 2 ? ['M3', 'P5'] : level < 4 ? ['m3', 'M3', 'P4', 'P5'] : ['m3', 'M3', 'P4', 'd5', 'P5', 'm7', 'M7']);
        const n = up(root, INTERVALS[it][0], INTERVALS[it][1]);
        sign = `f${root}${it}`;
        a = { id: sign, kind: 'play', q: tx.play.from(tx.interval[it], notePt(root)), want: [pitch(n)], why: `${notePt(root)} → ${notePt(n)}. ${tx.up(tx.interval[it], INTERVALS[it][1])}` };
      } else {
        const c = pick<ChordKind>(level < 3 ? ['', 'm'] : ['', 'm', '7M', 'm7', '7']);
        const notes = chordNotes(root, c);
        sign = `a${root}${c}`;
        a = { id: sign, kind: 'play', q: tx.play.chord(show(root + c)), want: notes.map(pitch), why: `${show(root + c)} = ${notes.map(notePt).join(' · ')}` };
      }
    } else if (skill === 'field') {
      const sevenths = level > 3;
      const f = harmonicField(root, sevenths);
      const i = 1 + Math.floor(rnd() * 6);
      sign = root + i;
      const near = f.filter((_, k) => k !== i);
      // O maior no lugar do menor, e o contrário. Diminuto e com sétima não têm essa troca.
      const swap = /^[A-G][#b]?m?$/.test(f[i]!) ? [f[i]!.endsWith('m') ? f[i]!.slice(0, -1) : `${f[i]}m`] : [];
      a = { id: sign, kind: 'choice', q: tx.field(show(root), DEGREE[i]!), ...mix(show(f[i]!), [...near, ...swap].map(show)), why: tx.fieldWhy(show(root), f.map(show).join(' · ')) };
    } else if (skill === 'triads' || skill === 'sevenths') {
      const kind = pick<ChordKind>(skill === 'triads' ? (level < 2 ? ['', 'm'] : ['', 'm', 'dim']) : ['7M', 'm7', '7', ...(level > 2 ? (['m7(b5)'] as const) : [])]);
      const notes = chordNotes(root, kind);
      const name = show(root + kind);
      const text = notes.map(show).join(' ');
      if (rnd() < 0.5) {
        sign = `n${root}${kind}`;
        const wrong = (Object.keys(CHORDS) as ChordKind[]).filter((k) => CHORDS[k].length === CHORDS[kind].length && k !== kind).map((k) => chordNotes(root, k).map(show).join(' '));
        a = { id: sign, kind: 'choice', q: tx.notes(name), ...mix(text, [...wrong, chordNotes(pick(keys.filter((k) => k !== root)), kind).map(show).join(' ')]), why: `${name} = ${text}` };
      } else {
        const i = Math.floor(rnd() * CHORDS[kind].length);
        const it = CHORDS[kind][i] as Interval;
        sign = `i${root}${kind}${i}`;
        const wrong = (i === 0 ? ['m3', 'M3', 'P4', 'M2'] : i === 1 ? ['P5', 'd5', 'A5', 'P4'] : ['m7', 'M7', 'd7', 'M6']) as Interval[];
        a = { id: sign, kind: 'choice', q: tx.what(name, show(notes[i + 1]!)), ...mix(tx.interval[it], wrong.map((w) => tx.interval[w])), why: tx.up(tx.interval[it], INTERVALS[it][1]) };
      }
    } else {
      const low = 50 + Math.floor(rnd() * 10);
      if (level > 1 && rnd() < 0.4) {
        const minor = rnd() < 0.5;
        sign = `c${low}${minor}`;
        a = { id: sign, kind: 'ear', notes: [low, low + (minor ? 3 : 4), low + 7], together: true, options: [tx.major, tx.minor], answer: minor ? 1 : 0, why: tx.up(tx.interval[minor ? 'm3' : 'M3'], minor ? 3 : 4) };
      } else {
        const set: Interval[] = level < 2 ? ['m3', 'M3'] : level < 3 ? ['m3', 'M3', 'P5'] : level < 4 ? ['m3', 'M3', 'P4', 'P5'] : ['M2', 'm3', 'M3', 'P4', 'P5', 'm7', 'M7', 'P8'];
        const it = pick(set);
        sign = `e${low}${it}`;
        const m = mix(tx.interval[it], set.map((x) => tx.interval[x]));
        a = { id: sign, kind: 'ear', notes: [low, low + INTERVALS[it][1]], together: false, ...m, why: tx.up(tx.interval[it], INTERVALS[it][1]) };
      }
    }
    if (seen.has(sign)) continue;
    seen.add(sign);
    out.push(a);
  }
  return out;
}

/** Quanto acelerar: três voltas limpas sobem; travou, desce. */
export const FIRST_BPM = 60;
export const nextBpm = (bpm: number, clean: boolean) => Math.min(200, Math.max(40, clean ? bpm + 4 : Math.round(bpm * 0.9)));
