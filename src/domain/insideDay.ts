import type { DayFact } from './dayTalk';
import { plain } from './routeIcons';

/*
 * "Fui no shopping, lá fui no Monopoly e depois fiquei mais um pouco no shopping": o shopping é uma coisa
 * só, e o Monopoly aconteceu dentro dele. O mesmo para o que foi feito enquanto a pessoa estava em casa.
 */
type Did = Extract<DayFact, { type: 'did' }>;

const SMALL = new Set('em na no nas nos ao a o aos as pra pro para de da do e la ate mais um pouco pouquinho tempo ainda ali minha meu casa'.split(' '));
const placeWords = (s: string) => plain(s).split(/[^a-z0-9]+/).filter((w) => w && !SMALL.has(w));
const WENT = /^(?:fui|fomos) (?:em|na|no|nas|nos|ao|a|aos|pra|pro|para)\b/;
const STAYED = /^(?:fiquei|ficamos|continuei|continuamos)\b(.*)$/;
const HOME = /^(?:fiquei|ficamos) (?:em|na) (?:minha )?casa$/;
const MOVED = /^(?:fui|fomos|sai|saimos|voltei|voltamos|cheguei|chegamos|dormi|acordei)\b/;
const endOf = (f: Did): number | null => (f.at !== null && f.minutes ? f.at + f.minutes : (f.until ?? null));

function stretch(f: Did, end: number | null): void {
  if (end === null || (endOf(f) ?? -1) >= end) return;
  if (f.at !== null) f.minutes = end - f.at;
  else f.until = end;
  if (f.known) f.moved = true;
}

/** Junta a volta ao mesmo lugar e marca com `inner` o que aconteceu dentro da coisa de antes. */
export function groupInside(facts: DayFact[]): void {
  for (let i = 0; i < facts.length; i++) {
    const f = facts[i]!;
    if (f.type !== 'did' || f.inner) continue;
    const said = plain(f.title);
    const home = HOME.test(said);
    // O que vem em seguida no mesmo dia, até ela sair dali.
    const rest: Did[] = [];
    for (const x of facts.slice(i + 1)) {
      if (x.type !== 'did' || x.date !== f.date) break;
      rest.push(x);
    }
    if (WENT.test(said)) {
      const place = placeWords(said.replace(WENT, ''));
      const back = rest.findIndex((x) => {
        const m = STAYED.exec(plain(x.title));
        if (!m || !place.length) return false;
        const w = placeWords(m[1]!);
        return w.length ? w.every((y) => place.includes(y)) : /\bla\b|\bmais um (?:pouco|pouquinho|tempo)$/.test(m[1]!);
      });
      const between = rest.slice(0, Math.max(0, back));
      if (back > 0 && !between.some((x) => /^(?:voltei|voltamos|cheguei|chegamos|dormi|acordei)\b/.test(plain(x.title)))) {
        for (const x of between) x.inner = true;
        stretch(f, endOf(rest[back]!));
        facts.splice(facts.indexOf(rest[back]!), 1);
        rest.splice(back, 1);
      }
    }
    const [from, to] = [f.at, endOf(f)];
    const sure = !f.approx && from !== null && to !== null;
    for (const [n, x] of rest.entries()) {
      if (x.inner) continue;
      const stop = endOf(x);
      // "Lá eu nadei e joguei tênis", "almocei lá": continua no mesmo lugar.
      const there = WENT.test(said) && !MOVED.test(plain(x.title)) && (/ la$/.test(plain(x.title)) || (n > 0 && !!rest[n - 1]!.inner && !!rest[n - 1]!.within && x.at === null));
      const within = sure && x.at !== null && x.at >= from && x.at < to && (stop ?? x.at) <= to && (home || WENT.test(said));
      const atHome = home && !MOVED.test(plain(x.title)) && (x.since || (n === 0 && (x.at === null || x.approx)));
      if (there && x.approx) Object.assign(x, { at: null, approx: false });
      if (there && n > 0 && !/ la$/.test(plain(x.title))) x.within = true;
      if (there || x.within || within || atHome) x.inner = true;
      else break;
      if (atHome) {
        if (f.at === null && x.at !== null) Object.assign(f, { at: x.at, approx: true });
        stretch(f, stop);
      }
    }
  }
}
