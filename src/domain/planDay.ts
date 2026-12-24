import type { DayPart, StopSource } from './route';

/* Montar o dia: põe hora no que não tem, com folga, e diz o que não cabe. A pessoa confere antes de valer. */

export interface PlanThing {
  key: string;
  source: StopSource;
  title: string;
  minutes: number;
  /** Hora que a pessoa marcou: não anda. */
  at: number | null;
  /** Quanto pesa hoje. O mais pesado escolhe o horário primeiro. */
  weight: number;
  part?: DayPart;
  /** Só serve neste intervalo (almoço, jantar). */
  within?: readonly [number, number];
  /** Dormir: fecha o dia. */
  sleep?: boolean;
}
export interface PlanOpts {
  /** O primeiro e o último minuto que dá para usar. */
  from: number;
  until: number;
  /** Tempo de tela com hora marcada, depois do que mais importa. 0 = sem. */
  treat?: number;
}
export interface PlanBlock {
  key: string;
  at: number;
  minutes: number;
}
export interface DayPlanned {
  blocks: PlanBlock[];
  /** Não coube, do mais importante para o menos. */
  left: string[];
  treat: { at: number; minutes: number } | null;
  /** Minutos livres que sobraram para o imprevisto. */
  slack: number;
}

/** Parte do tempo livre que fica vazia: sem folga, um atraso derruba o dia inteiro. */
const KEEP_FREE = 0.25;
const MEALS: ReadonlyArray<readonly [number, number]> = [
  [12 * 60 + 15, 13 * 60],
  [19 * 60 + 30, 20 * 60 + 10],
];
/** Comer tem hora certa mesmo quando ninguém disse. */
export const mealAt = (title: string): readonly [number, number] | undefined => (/^(?:almocar|almoco|lunch)\b/.test(title) ? [11 * 60 + 45, 14 * 60] : /^(?:jantar|janta|dinner)\b/.test(title) ? [18 * 60 + 45, 21 * 60] : /^(?:tomar )?(?:cafe da manha|breakfast)\b/.test(title) ? [6 * 60, 10 * 60 + 30] : undefined);
const PART: Record<DayPart, readonly [number, number]> = { morning: [5 * 60, 12 * 60], afternoon: [12 * 60, 18 * 60], evening: [18 * 60, 24 * 60] };
const up = (n: number) => Math.ceil(n / 5) * 5;
/** Respiro depois de cada coisa: maior depois de uma hora ou mais. */
const rest = (minutes: number) => (minutes >= 60 ? 15 : 10);

type Gap = [number, number];
const cut = (gaps: Gap[], a: number, b: number): Gap[] => gaps.flatMap(([x, y]): Gap[] => (b <= x || a >= y ? [[x, y]] : [...(a > x ? [[x, a] as Gap] : []), ...(b < y ? [[b, y] as Gap] : [])]));

export function planDay(things: readonly PlanThing[], o: PlanOpts): DayPlanned {
  const bed = things.find((x) => x.sleep && x.at !== null && x.at > o.from && x.at < o.until);
  const until = bed?.at ?? o.until;
  let gaps: Gap[] = until - o.from >= 5 ? [[up(o.from), until]] : [];
  const fixed = things.filter((x) => x.at !== null && !x.sleep);
  // O que tem hora ocupa o lugar dele, com um respiro antes e depois.
  for (const x of fixed) gaps = cut(gaps, x.at! - 10, x.at! + Math.max(x.minutes, 15) + 10);
  for (const [a, b] of MEALS) if (!fixed.some((x) => x.at! < b && x.at! + x.minutes > a) && !things.some((x) => x.at === null && x.within && x.within[0] < b && x.within[1] > a) && o.from < a) gaps = cut(gaps, a, b);
  const free = gaps.reduce((n, [a, b]) => n + b - a, 0);
  let budget = Math.max(free * (1 - KEEP_FREE), Math.min(free, 30)) - (o.treat ?? 0);

  const put = (minutes: number, after: number, within?: readonly [number, number]): number | null => {
    for (const [a, b] of gaps) {
      const at = up(Math.max(a, after, within?.[0] ?? 0));
      if (at + minutes <= b && (!within || at < within[1])) {
        gaps = cut(gaps, at, at + minutes + rest(minutes));
        return at;
      }
    }
    return null;
  };

  const blocks: PlanBlock[] = [];
  const left: string[] = [];
  const open = things.filter((x) => x.at === null && !x.sleep).sort((a, b) => b.weight - a.weight);
  for (const x of open) {
    const minutes = Math.max(5, x.minutes);
    const at = minutes > budget ? null : ((x.within || x.part ? put(minutes, o.from, x.within ?? PART[x.part!]) : null) ?? put(minutes, o.from));
    if (at === null) {
      left.push(x.key);
      continue;
    }
    budget -= minutes;
    blocks.push({ key: x.key, at, minutes });
  }
  // A tela vem depois das duas coisas mais importantes, e nunca antes.
  let treat: DayPlanned['treat'] = null;
  if (o.treat) {
    const first = blocks.slice(0, 2);
    const at = put(o.treat, Math.max(o.from, ...first.map((b) => b.at + b.minutes)));
    if (at !== null) treat = { at, minutes: o.treat };
  }
  return { blocks: blocks.sort((a, b) => a.at - b.at), left, treat, slack: Math.max(0, free - blocks.reduce((n, b) => n + b.minutes, 0) - (treat?.minutes ?? 0)) };
}

/** O que está planejado e já passou da hora: hora de refazer o resto. */
export const LATE = 20;
export const behind = (stops: ReadonlyArray<{ at: number | null; done: boolean; planned?: boolean; minutes: number }>, now: number): boolean => stops.some((s) => !s.done && !!s.planned && s.at !== null && s.at + LATE <= now);

/** Tempo sobrando até o próximo compromisso, e a melhor coisa que cabe nele. */
export function fitsNow<T extends { minutes: number; weight: number; split?: boolean }>(gap: number, things: readonly T[]): (T & { minutes: number }) | null {
  const room = gap - 5;
  if (room < 10) return null;
  const whole = things.filter((x) => x.minutes <= room).sort((a, b) => b.weight - a.weight || b.minutes - a.minutes)[0];
  if (whole) return whole;
  // Nada cabe inteiro: um pedaço do mais importante já adianta.
  const part = things.filter((x) => x.split).sort((a, b) => b.weight - a.weight)[0];
  return part ? { ...part, minutes: Math.floor(room / 5) * 5 } : null;
}

/** Espalha os objetivos escolhidos pela semana: cada um nos dias com mais tempo livre, sem juntar tudo no mesmo dia. */
export function spreadWeek(goals: ReadonlyArray<{ id: string; perWeek: number; minutes: number }>, days: ReadonlyArray<{ date: string; free: number }>): Record<string, string[]> {
  const room = new Map(days.map((d) => [d.date, d.free]));
  const out: Record<string, string[]> = {};
  for (const g of goals) {
    const mine: string[] = [];
    while (mine.length < g.perWeek) {
      const next = days
        .filter((d) => !mine.includes(d.date) && room.get(d.date)! >= g.minutes)
        .map((d) => {
          const i = days.indexOf(d);
          // Dia colado num que já tem perde força: melhor alternar.
          const near = mine.some((m) => Math.abs(days.findIndex((x) => x.date === m) - i) === 1);
          return { d, score: room.get(d.date)! * (near ? 0.6 : 1) };
        })
        .sort((a, b) => b.score - a.score || a.d.date.localeCompare(b.d.date))[0];
      if (!next) break;
      mine.push(next.d.date);
      room.set(next.d.date, room.get(next.d.date)! - g.minutes);
    }
    out[g.id] = mine.sort();
  }
  return out;
}
