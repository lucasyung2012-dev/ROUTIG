import { partAt } from './dayFlow';
import { isSchool } from './dayKind';
import { everyday } from './everyday';
import { isSleep } from './night';
import type { DayPart, Stop } from './route';
import { iconFor, plain, type RouteIcon } from './routeIcons';
import { startable } from './shift';

/* O dia como a linha do ônibus. "A bordo": o que se faz onde estiver. "Parada de verdade": o ônibus vai até lá e espera. */

export type BusKind = 'aboard' | 'place';
export type BusPlace = 'school' | 'music' | 'cinema' | 'food' | 'sport' | 'health' | 'party' | 'trip' | 'shop' | 'home' | 'other';
export type BusState = 'done' | 'now' | 'later' | 'late';
/** A paisagem da estrada: a bordo, uma para cada área da vida; até uma parada de verdade, a cidade. */
export type BusLand = 'serra' | 'sp' | 'porto' | 'neve' | 'vale' | 'herois' | 'coliseu' | 'relogio' | 'costa' | 'arena' | 'blocos' | 'estudios' | 'farol';
/** Que cena o motor desenha na chegada. */
export type BusFacade = 'musica' | 'escola' | 'cinema' | 'quadra' | 'restaurante' | 'familia' | 'shopping' | 'clinica' | 'piscina' | 'parque' | 'generico';

export interface BusStop {
  stop: Stop;
  kind: BusKind;
  /** Que lugar é, numa parada de verdade. */
  place: BusPlace | null;
  /** A cena da chegada, numa parada de verdade. */
  facade: BusFacade | null;
  land: BusLand;
  state: BusState;
  /** Minutos do dia; numa parada feita, a hora em que foi. `null`: quando quiser. */
  at: number | null;
  /** O título que vem antes dela na linha, quando a parte do dia muda. */
  part?: DayPart | 'any';
  /** Dormir: fecha o dia. */
  sleep: boolean;
}
export interface BusLine {
  stops: BusStop[];
  next: BusStop | null;
  /** O ônibus está logo antes desta posição; no fim da lista, a linha acabou. */
  bus: number;
  /** Banho, dente, refeição sozinhos: toque rápido, e não parada. */
  ticks: Stop[];
}

const AT_HOME = /^(?:(?:em|na minha|minha) )?(?:casa|quarto|home)$|\b(?:online|zoom|meet|teams)\b/;
/** Sair, buscar, encontrar: só acontece em outro lugar. */
const GO_OUT = /^(?:ir|sair|buscar|levar|encontrar|visitar|viajar|passear|comprar|pegar|go|visit|buy|pick up)\b/;
/** Mesmo com "prova" ou "jogo" no nome, isto se faz sentado em qualquer lugar. */
const SEATED = /^(?:estudar|revisar|ler|fazer (?:[ao]s? |uns? |umas? )?(?:licao|dever|tarefa|trabalho|resumo|redacao|exercicios?)|escrever|assistir|ver|planejar|preparar|montar|arrumar|praticar|study|read|review|watch|write|plan|practice)\b|\b(?:kumon|licao|dever de casa|tarefa de casa|homework)\b/;
const MEET = /\b(?:aula|escola|colegio|dentista|medic[oa]|consulta|terapia|vacina|exame|cinema|teatro|show|missa|culto|festa|aniversario|casamento|ensaio|restaurante|shopping|mercado|aeroporto|natacao|futebol|volei|basquete|tenis|academia|class|dentist|doctor|party|movies|gym)\b/;

const PLACES: Array<[BusPlace, RegExp]> = [
  ['music', /\b(?:escola de musica|conservatorio|ensaio)\b/],
  ['cinema', /\b(?:cinema|teatro|movies|theater)\b/],
  ['shop', /\b(?:mercado|supermercado|shopping|padaria|farmacia|loja|feira|comprar|buy|store|mall)\b/],
  ['home', /\b(?:casa d[aeo]s?|(?:para|pra) casa)\b/],
];
const BY_ICON: Partial<Record<RouteIcon, BusPlace>> = { music: 'music', sport: 'sport', food: 'food', health: 'health', party: 'party', trip: 'trip', study: 'school', language: 'school' };
/** A ordem importa: a primeira área que o nome disser ganha. */
const LANDS: Array<[BusLand, RegExp]> = [
  ['serra', /\b(?:estud\w*|escola|kumon|licao|dever de casa|revisar|revisao|prova|study|school|homework|review|exam)\b/],
  ['neve', /\b(?:leitura|ler|livros?|reading|read|books?)\b/],
  ['vale', /\b(?:idiomas?|alemao|ingles|languages?|german|english)\b/],
  ['costa', /\b(?:musica|violao|guitarra|piano|bateria|ukulele|instrumento|music|guitar|instrument)\b/],
  ['arena', /\b(?:esportes?|corpo|corrida|correr|treino|treinar|academia|futebol|sports?|body|run(?:ning)?|workout|training|gym)\b/],
  ['blocos', /\b(?:projetos?|criar|construir|projects?|create|build)\b/],
  ['estudios', /\b(?:filmes?|series?|descanso|descansar|lazer|movies?|film|rest|leisure)\b/],
  ['herois', /\b(?:objetivos?|metas?|goals?)\b/],
  ['relogio', /\b(?:organizar|planejar|arrumar|quarto|mochila|organize|plan|tidy|room|backpack)\b/],
  ['porto', /\b(?:dormir|noite|sleep|bed(?:time)?|night)\b/],
];
/** Quando o nome não diz nada, vale o assunto da parada. */
const LAND_BY_ICON: Partial<Record<RouteIcon, BusLand>> = { book: 'neve', language: 'vale', music: 'costa', sport: 'arena', code: 'blocos' };

const FACADES: Array<[BusFacade, RegExp]> = [
  ['familia', /\b(?:casa d[aeo]s?|(?:friend|grandma|grandpa)'?s? (?:house|place))\b/],
  ['quadra', /\b(?:futebol|quadra|jogo|basquete|volei|tenis|football|soccer|court|match|game)\b/],
  ['restaurante', /\b(?:jantar|restaurante|almoco|pizzaria|dinner|lunch|restaurant)\b/],
  ['familia', /\b(?:familia|aniversario|avo|family|birthday|grandma|grandpa)\b/],
  ['shopping', /\b(?:shopping|mall)\b/],
  ['cinema', /\b(?:cinema|movies|theater)\b/],
  ['clinica', /\b(?:dentista|medic[oa]|clinica|consulta|dentist|doctor|clinic|appointment)\b/],
  ['piscina', /\b(?:natacao|piscina|swimming|swim|pool)\b/],
  ['parque', /\b(?:parque|praia|passeio|park|beach)\b/],
  ['musica', /\b(?:violao|musica|piano|guitar|music|conservatorio|ensaio)\b/],
  ['escola', /\b(?:escola|colegio|school)\b/],
];

export function landOf(s: Pick<Stop, 'source' | 'title' | 'icon' | 'goal'>): BusLand {
  if (isSleep(s.title)) return 'porto';
  if (s.source === 'study') return 'serra';
  const named = (text: string) => LANDS.find(([, re]) => re.test(plain(text)))?.[0];
  return named(s.title) ?? named(s.goal?.name ?? '') ?? LAND_BY_ICON[s.icon] ?? 'serra';
}

/** O lugar escrito no compromisso manda; depois, o nome. */
export function facadeOf(title: string, where = ''): BusFacade {
  const named = (text: string) => FACADES.find(([, re]) => re.test(plain(text)))?.[0];
  return named(where) ?? named(title) ?? (isSchool(title) || isSchool(where) ? 'escola' : 'generico');
}

export function placeOf(title: string, where = ''): BusPlace {
  const p = plain(`${title} ${where}`);
  const named = PLACES.find(([, re]) => re.test(p))?.[0];
  return named ?? (isSchool(title) || isSchool(where) ? 'school' : (BY_ICON[iconFor(title)] ?? BY_ICON[iconFor(where)] ?? 'other'));
}

/** `where`: o lugar escrito no compromisso. Ele manda mais que o nome. */
export function kindOf(s: Pick<Stop, 'source' | 'title'>, where = ''): BusKind {
  const p = plain(s.title).trim();
  const w = plain(where).trim();
  if (isSleep(s.title)) return 'aboard';
  if (w) return AT_HOME.test(w) ? 'aboard' : 'place';
  if (/\bonline\b/.test(p) || s.source === 'study' || s.source === 'habit') return 'aboard';
  if (GO_OUT.test(p)) return 'place';
  if (SEATED.test(p)) return 'aboard';
  if (s.source === 'event') return startable(s.title) && !MEET.test(p) ? 'aboard' : 'place';
  // Objetivo é tempo de prática; tarefa só vira lugar quando o nome diz.
  return s.source === 'task' && MEET.test(p) ? 'place' : 'aboard';
}

export interface BusOptions {
  /** A parada que já está na vez: em viagem, ou onde o ônibus espera. */
  current?: string | null;
  /** O lugar escrito em cada compromisso, pela chave da parada. */
  where?: Readonly<Record<string, string>>;
}

/** `now`: minutos do dia. Os `stops` vêm de `loadRouteDay`, na ordem dele. */
export function busLine(stops: readonly Stop[], now: number, o: BusOptions = {}): BusLine {
  const ticks = stops.filter((s) => everyday(s.title) && !isSleep(s.title) && !o.where?.[s.key]);
  const line = stops.filter((s) => !ticks.includes(s));
  const isLate = (s: Stop) => !s.done && s.at !== null && s.at + s.minutes <= now && !isSleep(s.title);

  // O que passou, feito ou não, na ordem da hora. Feito sem hora fica junto do que foi feito antes dele.
  let seen = -1;
  const past = line
    .filter((s) => s.done || (isLate(s) && s.key !== o.current))
    .map((s) => {
      const at = s.done ? (s.when?.at ?? null) : s.at;
      if (at !== null) seen = at;
      return { s, at, sort: at ?? seen };
    })
    .sort((a, b) => a.sort - b.sort);

  const open = line.filter((s) => !s.done && !isLate(s) && !isSleep(s.title));
  const timed = open.filter((s) => s.at !== null).sort((a, b) => a.at! - b.at!);
  const loose = open.filter((s) => s.at === null);
  const bed = line.filter((s) => !s.done && isSleep(s.title));
  // O que não tem hora só passa na frente se couber antes do próximo horário.
  const fits = loose.find((s) => !timed[0] || now + s.minutes <= timed[0].at!);
  // Só sobrou o que ficou para trás: dá para fazer agora, a não ser o compromisso, que já foi.
  const behind = past.filter((x) => !x.s.done && kindOf(x.s, o.where?.[x.s.key]) === 'aboard').at(-1)?.s;
  const next = line.find((s) => !s.done && s.key === o.current) ?? fits ?? timed[0] ?? behind ?? bed[0] ?? null;

  const before = past.filter((x) => x.s !== next);
  const after = [...timed, ...loose, ...bed].filter((s) => s !== next);
  let part: DayPart | 'any' | undefined;
  const make = (s: Stop, at: number | null): BusStop => {
    const where = o.where?.[s.key];
    const kind = kindOf(s, where);
    const sleep = isSleep(s.title);
    const here = sleep || (at === null && (s.done || s === next)) ? undefined : at === null ? 'any' : (partAt(at) as DayPart);
    const head: Pick<BusStop, 'part'> = here && here !== part ? { part: here } : {};
    if (here) part = here;
    return { stop: s, kind, place: kind === 'place' ? placeOf(s.title, where) : null, facade: kind === 'place' ? facadeOf(s.title, where) : null, land: kind === 'aboard' ? landOf(s) : 'sp', state: s.done ? 'done' : s === next ? 'now' : isLate(s) ? 'late' : 'later', at, sleep, ...head };
  };
  const all = [...before.map((x) => make(x.s, x.at)), ...(next ? [next] : []).map((s) => make(s, s.at)), ...after.map((s) => make(s, s.at))];
  return { stops: all, next: all[before.length]?.state === 'now' ? all[before.length]! : null, bus: before.length, ticks };
}
