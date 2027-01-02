import type { DayFact } from './dayTalk';
import { plain } from './routeIcons';

/*
 * "Fui no shopping, lá fui no Monopoly e depois fiquei mais um pouco no shopping": o shopping é uma coisa
 * só, e o Monopoly aconteceu dentro dele. O mesmo para o que foi feito enquanto a pessoa estava em casa.
 */
type Did = Extract<DayFact, { type: 'did' }>;

const SMALL = new Set('em na no nas nos num numa ao a o aos as pra pro para de da do e la ate mais um pouco pouquinho tempo ainda ali minha meu casa das dos'.split(' '));
const placeWords = (s: string) => plain(s).split(/[^a-z0-9]+/).filter((w) => w && !SMALL.has(w));
const IN = '(?:em|na|no|nas|nos|num|numa|ao|a|aos|pra|pro|para)';
const WENT = new RegExp(`^(?:fui|fomos|a gente foi|(?:passei|passamos|a gente passou) (?:[ao]s? )?[a-z ]{2,14}?(?= (?:na|no|nas|nos|num|numa) )) ${IN}\\b`);
const STAYED = /^(?:fiquei|ficamos|continuei|continuamos|a gente ficou)\b(.*)$/;
/** Ficar em casa, na casa de alguém ou no hotel: o que vem depois é lá, até sair. */
const HOME = /^(?:(?:fiquei|ficamos|a gente ficou) (?:em casa|na (?:minha )?casa(?: d[aeo] [a-z ]+)?|no hotel|no sitio|na chacara|na fazenda)|(?:passei|passamos) (?:a tarde|o dia|a manha|a noite) em casa)$/;
const BACK = /^(?:fui|fomos|voltei|voltamos|cheguei|chegamos|a gente (?:foi|voltou|chegou)) (?:(?:em|pra|para) casa|(?:na|pra|para a) minha casa)$/;
const MOVED = /^(?:fui|fomos|sai|saimos|voltei|voltamos|cheguei|chegamos|dormi|acordei|a gente (?:foi|saiu|voltou|chegou)|[a-z ]*\b(?:me )?(?:buscou|levou|buscaram|levaram))\b/;
/** Ficam dentro de um lugar maior: ir ao cinema, no shopping, não é sair do shopping. */
const ROOMS = /^(?:fui|fomos|a gente foi) (?:na|no|nas|nos|num|numa|ao|a) (?:cinema|boliche|fliperama|lojas?|praca de alimentacao|livraria|sorveteria|lanchonete|banheiro|carrinhos?|montanha russa|roda gigante|brinquedos?|piscina|quadra|campinho|laboratorio|biblioteca|cantina|quiosque|atracao|laser tag|arcade|parquinho|trem fantasma|toboaguas?|escada rolante|supermercado)\b/;
const ROOMY = /\b(?:shopping|parque|clube|escola|hotel|praia|feira|festa|sitio)\b/;
/** Passear: o que se faz ali mesmo, sem precisar dizer "lá". */
const OUT = /\b(?:praia|clube|parque|piscina|sitio|festa|churrasco|feira)\b/;
const FUN = /^(?:nadei|nadamos|mergulhei|surfei|andei|andamos|brinquei|brincamos|dancei|dancamos|comi|comemos|tomei (?:sorvete|acai|agua)|tomamos sorvete|joguei (?:bola|volei|tenis|futebol|frescobol)|jogamos (?:bola|volei|tenis|futebol))\b/;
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
    const went = WENT.test(said);
    const back = BACK.test(said);
    if (went && !back) {
      const place = placeWords(said.replace(WENT, '').replace(/ com .*$/, ''));
      const far = rest.findIndex((x) => /^(?:voltei|voltamos|cheguei|chegamos|dormi|acordei|a gente (?:voltou|chegou))\b/.test(plain(x.title)));
      const again = rest.findIndex((x) => {
        const m = STAYED.exec(plain(x.title));
        if (!m || !place.length) return false;
        const w = placeWords(m[1]!);
        return w.length ? w.every((y) => place.includes(y)) : /\bla\b|\bmais um (?:pouco|pouquinho|tempo)$/.test(m[1]!);
      });
      if (again >= 0 && (far < 0 || far > again) && (again > 0 || endOf(rest[again]!) !== null)) {
        for (const x of rest.slice(0, again)) x.inner = true;
        stretch(f, endOf(rest[again]!));
        facts.splice(facts.indexOf(rest[again]!), 1);
        rest.splice(again, 1);
      }
      // "Nadei, joguei tênis e almocei lá": tudo o que veio antes do "lá" também foi lá.
      const la = rest.reduce((last, x, n) => ((far < 0 || n < far) && / la(?: dentro)?$/.test(plain(x.title)) ? n : last), -1);
      if (la > 0 && !rest.slice(0, la).some((x) => MOVED.test(plain(x.title)))) for (const x of rest.slice(0, la)) Object.assign(x, { inner: true, ...(x.at === null || x.approx ? { at: null, approx: false } : {}) });
      // "Vi um filme no shopping": o lugar já está dito em cima.
      for (const x of rest.slice(0, far < 0 ? undefined : far)) {
        const m = new RegExp(` (?:que tem )?(?:dentro d[ao]|n[oa]) ${place.join(' ')}$`).exec(plain(x.title));
        if (!m || !place.length || m.index < 3 || STAYED.test(plain(x.title)) || (MOVED.test(plain(x.title)) && !ROOMS.test(plain(x.title)))) continue;
        x.title = x.title.slice(0, m.index);
        Object.assign(x, { inner: true, within: true });
      }
    }
    const [from, to] = [f.at, endOf(f)];
    const sure = !f.approx && from !== null && to !== null;
    const roomy = went && ROOMY.test(said);
    for (const [n, x] of rest.entries()) {
      if (x.inner) continue;
      const stop = endOf(x);
      const name = plain(x.title);
      const prev = n > 0 ? rest[n - 1]! : null;
      const leaves = MOVED.test(name) && !/^dormi um pouco/.test(name) && !(roomy && ROOMS.test(name) && (n === 0 || !!prev?.inner)) && !/ de la$/.test(name);
      const loose = x.at === null || x.approx;
      // "Lá eu nadei e joguei tênis", "almocei lá": continua no mesmo lugar.
      const there = (went || back || home) && !leaves && (/ (?:de )?la(?: dentro)?$/.test(name) || (!!prev?.inner && !!prev.within && loose) || (went && OUT.test(said) && FUN.test(name) && loose && (n === 0 || !!prev?.inner)));
      // "Fui no shopping das 2 às 5, almocei e fui no cinema das 3 às 4": o almoço ficou entre as duas horas.
      const timed = x.at === null ? rest.slice(n + 1).find((y) => y.at !== null) : x;
      const last = timed ? (endOf(timed) ?? timed.at!) : 0;
      const within = sure && !!timed && timed.at! >= from && timed.at! < to && last <= to && (timed === x || !rest.slice(n, rest.indexOf(timed)).some((y) => MOVED.test(plain(y.title)))) && (home || went);
      // "Voltei pra casa e fiquei editando meus vídeos": foi em casa.
      const settled = back && n === 0 && /^(?:fiquei|ficamos|a gente ficou) [a-z]+ndo\b/.test(name);
      const atHome = home && !leaves && (x.since || (n === 0 && loose) || (!!prev?.inner && !f.minutes && f.until === undefined && loose));
      if (there && x.approx) Object.assign(x, { at: null, approx: false });
      if (there && !/ la$/.test(name)) x.within = true;
      if (there || x.within || within || atHome || settled) x.inner = true;
      else break;
      if (atHome && (n === 0 || x.since)) {
        if (f.at === null && x.at !== null) Object.assign(f, { at: x.at, approx: true });
        stretch(f, stop);
      }
    }
  }
}
