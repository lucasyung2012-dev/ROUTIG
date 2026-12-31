/* A viagem do ano: o caminho do ônibus e os lugares por onde ele passa. O mundo em blocos mora em features/ride. */

export type PlaceId = 'village' | 'mountain' | 'city' | 'harbor';
export interface Place {
  id: PlaceId;
  /** Onde o nome aparece no mapa, medido ao longo da estrada. */
  at: number;
  /** De onde até onde o lugar vai. */
  from: number;
  to: number;
  /** A altura da plaquinha. */
  up: number;
}
export const PLACES: readonly Place[] = [
  { id: 'village', at: 2, from: -6, to: 38, up: 5 },
  { id: 'mountain', at: 74, from: 38, to: 114, up: 10 },
  { id: 'city', at: 138, from: 114, to: 162, up: 13 },
  { id: 'harbor', at: 180, from: 162, to: 196, up: 12 },
];
export const placeAt = (p: number): Place => PLACES.find((x) => p < x.to) ?? PLACES.at(-1)!;

/** Quanto o ônibus anda num dia inteiro cumprido. */
const DAY = 1.5;
/** O fim da vila. A regra para subir a serra ainda vai ser combinada com a pessoa: até lá o ônibus para aqui. */
const GATE = 36;
/**
 * Onde o ônibus está: anda um pouco em cada dia vivido e, dentro do dia, a cada parada. Nunca volta.
 * `days` são os dias de antes de hoje com alguma coisa feita.
 */
export const ridePlace = (days: number, done: number, total: number): number => Math.min(GATE, 1 + days * DAY + (total > 0 ? Math.min(1, done / total) * DAY : 0));

/** A viagem começa junto com o ano da pessoa, na última semana de dezembro. */
export const rideStart = (today: string): string => {
  const y = Number(today.slice(0, 4));
  return today.slice(5) >= '12-26' ? `${y}-12-26` : `${y - 1}-12-26`;
};
