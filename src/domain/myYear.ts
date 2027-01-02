import { addDays, diffDays, type DateKey } from './dates';
import { plain } from './routeIcons';

/* "Meu ano": como a pessoa vence, o chefão de cada mês, as decisões e o que ela quer montar. */

export const BOSS_ART = ['reel', 'clock', 'pillow', 'pick'] as const;
export type BossArtId = (typeof BOSS_ART)[number];

export interface Boss {
  name: string;
  art: BossArtId;
  /** Quantos dias de golpe ele aguenta. */
  life: number;
  /** O que tira vida dele. */
  rule: string;
  /** Palavra que, aparecendo no que foi feito no dia, já conta como golpe. */
  auto?: string;
  /** Dias marcados à mão. */
  hits: DateKey[];
}
export interface Step {
  text: string;
  done?: DateKey;
}
export interface Decision {
  title: string;
  steps: Step[];
}
export interface MyYear {
  win: string;
  mission: string;
  decisions: Decision[];
  build: { title: string; items: Array<Step & { note?: string }> };
  /** Por mês, de "01" a "12". */
  bosses: Record<string, Boss>;
}

export const emptyYear = (): MyYear => ({ win: '', mission: '', decisions: [], build: { title: '', items: [] }, bosses: {} });
export const isBlank = (y: MyYear) => !y.win && !y.mission && !y.decisions.length && !y.build.items.length && !Object.keys(y.bosses).length;

/** Nos últimos dias de dezembro já se fala do ano que vem. */
export const yearFor = (today: DateKey) => +today.slice(0, 4) + (today.slice(5) >= '12-26' ? 1 : 0);
/** O mês do chefão da vez dentro daquele ano. */
export const bossMonth = (year: number, today: DateKey) => (+today.slice(0, 4) < year ? '01' : +today.slice(0, 4) > year ? '12' : today.slice(5, 7));
/**
 * O chefão da vez. O plano já vira o ano no dia 26, mas o chefão de dezembro vale até o dia 31,
 * se o plano deste ano (`now`) tiver um. Sem ele, já é o de janeiro.
 */
export function bossTurn(today: DateKey, now: Pick<MyYear, 'bosses'> | null): { year: number; month: string } {
  const plan = yearFor(today);
  const year = +today.slice(0, 4);
  return year < plan && now?.bosses[today.slice(5, 7)] ? { year, month: today.slice(5, 7) } : { year: plan, month: bossMonth(plan, today) };
}

export interface Fight {
  left: number;
  life: number;
  hitToday: boolean;
  /** Hoje já contou sozinho, pelo que foi feito. */
  autoToday: boolean;
  won: boolean;
  /** Dias até começar; 0 = já começou. */
  startsIn: number;
  lastDay: DateKey;
}

export function monthEnd(month: string): DateKey {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return addDays(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`, -1);
}

/** Cada dia tira 1, no máximo uma vez, e só dentro do mês do chefão. */
export function fightOf(boss: Boss, month: string, today: DateKey, done: ReadonlyArray<{ date: DateKey; title: string }>): Fight {
  // Do começo da palavra: "arte" não vale para "a parte do trabalho".
  const words = (s: string) => ` ${plain(s).replace(/[^a-z0-9]+/g, ' ').trim()}`;
  const word = words(boss.auto ?? '');
  const auto = new Set(word.trim() ? done.filter((d) => words(d.title).includes(word)).map((d) => d.date) : []);
  const days = new Set([...boss.hits, ...auto].filter((d) => d.slice(0, 7) === month && d <= today));
  const left = Math.max(0, boss.life - days.size);
  return { left, life: boss.life, hitToday: days.has(today), autoToday: auto.has(today), won: left === 0, startsIn: Math.max(0, diffDays(`${month}-01`, today)), lastDay: monthEnd(month) };
}

export const nextStepOf = (d: Decision) => d.steps.find((s) => !s.done) ?? null;

/** Troca os textos sem perder o que já foi feito. */
export function keepDone<T extends Step>(before: readonly T[], after: readonly T[]): T[] {
  return after.map((s) => {
    const old = before.find((b) => plain(b.text) === plain(s.text));
    return old?.done ? { ...s, done: old.done } : s;
  });
}

export const linesOf = (text: string) => text.split('\n').map((l) => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
/** "Alemão: toda semana" vira o nome e a explicação. */
export function itemOf(line: string): Step & { note?: string } {
  const [text, ...rest] = line.split(':');
  const note = rest.join(':').trim();
  return note ? { text: text!.trim(), note } : { text: line.trim() };
}

/** O iPhone cola "Vencer: ..." como se fosse um link, com %20 no lugar dos espaços. Volta ao texto normal; código cortado no fim some. */
export function unlink(text: string): string {
  if (!/%(?:20|0A)/i.test(text)) return text;
  return text
    .replace(/(?:%[0-9a-f]{2})+/gi, (codes) => {
      try {
        return decodeURIComponent(codes);
      } catch {
        return '';
      }
    })
    .replace(/%[0-9a-f]?$/i, '')
    .replace(/\r\n?/g, '\n');
}

/** O texto pronto, colado de uma vez. Uma linha por coisa; os passos de uma decisão vêm com "-". Null quando não é isso. */
export function readYearText(text: string, year: number, today: DateKey): MyYear | null {
  const y = emptyYear();
  let last: 'decision' | 'build' | null = null;
  let boss: Boss | null = null;
  for (const raw of unlink(text).split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (/^[-•*]/.test(line)) {
      const s = line.replace(/^[-•*]\s*/, '');
      if (last === 'decision') y.decisions.at(-1)!.steps.push({ text: s });
      else if (last === 'build') y.build.items.push(itemOf(s));
      continue;
    }
    const m = /^([^:]+):\s*(.+)$/.exec(line);
    if (!m) continue;
    const value = m[2]!.trim();
    last = null;
    switch (plain(m[1]!).trim()) {
      case 'vencer':
        y.win = value;
        break;
      case 'missao':
        y.mission = value;
        break;
      case 'chefao':
        boss = { name: value, art: 'reel', life: 10, rule: '', hits: [] };
        y.bosses[bossMonth(year, today)] = boss;
        break;
      case 'vida':
        if (boss) boss.life = Math.min(31, Math.max(1, Math.round(Number(value)) || 10));
        break;
      case 'golpe':
        if (boss) boss.rule = value;
        break;
      case 'decisao':
        y.decisions.push({ title: value, steps: [] });
        last = 'decision';
        break;
      case 'montar':
        y.build.title = value;
        last = 'build';
        break;
    }
  }
  return isBlank(y) ? null : y;
}
