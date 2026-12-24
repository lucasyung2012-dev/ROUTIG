import type { QuickItem } from './quickParse';
import { usualMinutes as usualOf } from './route';
import { plain } from './routeIcons';
import { sameSubject } from './known';
import { usualMinutes } from './shelf';

/** Quanto a pessoa costuma levar nisto, pelas últimas vezes. null = ainda não dá para saber. */
export type Pace = (title: string) => number | null;
export const noPace: Pace = () => null;

/** Da mais nova para a mais antiga. Uma vez só não é costume; e vale o meio das últimas cinco, para um dia estranho não mandar. */
export function paceFrom(past: ReadonlyArray<{ title: string; minutes: number }>): Pace {
  const seen = new Map<string, number | null>();
  return (title) => {
    if (!seen.has(title)) {
      const last = past.filter((x) => sameSubject(x.title, title)).slice(0, 5).map((x) => x.minutes).sort((a, b) => a - b);
      seen.set(title, last.length < 2 ? null : Math.max(5, Math.round(last[last.length >> 1]! / 5) * 5));
    }
    return seen.get(title)!;
  };
}

const minutesIn = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const BED = /^(?:(?:me )?(?:preparar|arrumar|aprontar)(?: tudo)? (?:pra|para) (?:dormir|a cama|deitar)|rotina (?:da noite|de dormir))\b/;
/** Nomes que já dizem que há outras coisas dentro. */
const WRAP = new RegExp(`${BED.source}|^(?:me )?(?:preparar|arrumar|aprontar)(?:-me)?(?: (?:pra|para) .+)?$|^rotina\\b`);
export const isRoutineName = (title: string) => WRAP.test(plain(title).trim());
const NIGHTLY = /\b(?:banho|dentes?|fio dental|pijama|remedio|roupa|rosto|cabelo|xixi|banheiro|celular)\b/;
const ALL = /,?\s+tudo(?:\s+iss?[ot])?$/i;

/**
 * "Tomar banho, escovar o dente, me preparar pra dormir, tudo das 22h às 22h30": o tempo é das três juntas.
 * Quando a última é o nome do conjunto, as outras ficam dentro dela; senão, dividem o tempo na ordem.
 */
export function gather(plans: QuickItem[]): QuickItem[] {
  const out: QuickItem[] = [];
  for (const q of plans) {
    const all = ALL.test(q.title);
    const title = q.title.replace(ALL, '');
    const name = plain(title).trim();
    const plainOne = (x: QuickItem) => (x.kind === 'task' || x.kind === 'event') && x.date === q.date && !x.repeat.length && !x.ends && !x.due && !x.live;
    const bed = BED.test(name);
    if (!title || !q.time || !q.ends || q.repeat.length || !(all || bed)) {
      out.push(q);
      continue;
    }
    let from = out.length;
    while (from > 0) {
      const x = out[from - 1]!;
      if (!plainOne(x) || (x.time && !x.approx) || (!all && !NIGHTLY.test(plain(x.title)))) break;
      from--;
      // Com hora de "depois disso", é a primeira do grupo.
      if (x.time) break;
    }
    const inside = out.splice(from);
    if (!inside.length) out.push({ ...q, title });
    else if (WRAP.test(name)) out.push({ ...q, title, kind: 'task', inside: inside.map((x) => x.title) });
    else {
      const each = [...inside, { ...q, title }];
      const long = each.map((x) => usualMinutes(x.title, usualOf(x.icon)));
      const total = long.reduce((a, b) => a + b, 0);
      let gone = 0;
      const cut = long.map((m) => Math.round((((gone += m) / total) * q.durationMin) / 5) * 5);
      // Cada uma fica com pelo menos 5 minutos.
      for (let i = 0; i < cut.length; i++) cut[i] = Math.max(cut[i]!, (i ? cut[i - 1]! : 0) + 5);
      cut[cut.length - 1] = q.durationMin;
      for (let i = cut.length - 2; i >= 0; i--) cut[i] = Math.max(1, Math.min(cut[i]!, cut[i + 1]! - 5));
      const start = minutesIn(q.time);
      each.forEach((x, i) => {
        const a = i ? cut[i - 1]! : 0;
        out.push({ ...x, kind: 'task', date: q.date, endDate: q.date, hasDate: q.hasDate, time: clock((start + a) % 1440), durationMin: Math.max(5, cut[i]! - a), ends: true, approx: i > 0 });
      });
    }
  }
  return out;
}

/** Sem duração dita, vale o costume da pessoa ou o tempo normal daquilo; e o que vem "depois" acompanha. */
export function timeThem(plans: QuickItem[], pace: Pace): void {
  let old: number[] = [];
  let end: number | null = null;
  let day = '';
  for (const q of plans) {
    if (q.date !== day) [old, end, day] = [[], null, q.date];
    if (q.kind !== 'task' && q.kind !== 'event') continue;
    const was = q.time ? minutesIn(q.time) : null;
    const before = q.durationMin;
    if (!q.ends) {
      const n = pace(q.title) ?? usualMinutes(q.title, 0);
      // O próximo horário dito já tinha encurtado esta.
      if (n) Object.assign(q, { durationMin: [25, 60, 120].includes(before) ? n : Math.min(n, before), usual: true });
    }
    if (end !== null && end < 1440 && !q.repeat.length && !q.due) {
      if (was === null ? q.queue && q.kind === 'task' : q.approx && old.includes(was)) Object.assign(q, { time: clock(end), approx: true });
    }
    if (!q.time) {
      [old, end] = [[], null];
      continue;
    }
    old = was === null ? [] : [was + before, was + usualMinutes(q.title, before)];
    end = q.ends || q.usual ? minutesIn(q.time) + q.durationMin : null;
  }
}

/** "tomar banho e escovar dente". */
export const listOf = (names: readonly string[], locale: string): string => new Intl.ListFormat(locale, { type: 'conjunction' }).format(names.map((n) => n.charAt(0).toLowerCase() + n.slice(1)));
