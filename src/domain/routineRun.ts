import { usualMinutes } from './shelf';

/** Quanto leva um passo: o que a pessoa escreveu ("ler 10 min") ou o de costume. */
export function stepMinutes(text: string): number {
  // "Correr 400 m" e "nadar 50 m" são metros.
  const meters = /\b(?:corr|nad|caminh|and|pedal|rem|run|swim|walk|row)\p{L}*/iu.test(text);
  const said = /(\d{1,3})\s*min/i.exec(text)?.[1] ?? (meters ? undefined : /\b(\d{1,3})\s*m\b/i.exec(text)?.[1]);
  return said ? Math.min(180, Math.max(1, Number(said))) : usualMinutes(text, 10);
}
/** O passo da vez: o que estava correndo, o próximo sem pular e, no fim, os pulados. */
export function turnOf<S extends { id: string; done: boolean }>(steps: readonly S[], later: readonly string[], current?: string): S | undefined {
  const left = steps.filter((s) => !s.done);
  return left.find((s) => s.id === current) ?? left.find((s) => !later.includes(s.id)) ?? later.map((id) => left.find((s) => s.id === id)).find((s) => !!s);
}
/** Divide o caminho até o prazo em partes iguais, com o último passo no dia do prazo. */
export function spread(count: number, from: string, to: string): string[] {
  const day = (d: string) => Math.floor(Date.parse(`${d}T12:00:00Z`) / 864e5);
  const a = day(from);
  const n = Math.max(0, day(to) - a);
  return Array.from({ length: count }, (_, i) => new Date((a + Math.round((n * (i + 1)) / count)) * 864e5).toISOString().slice(0, 10));
}
