import { isSleep } from './night';
import { fromMinutes } from './events';
import { plain } from './routeIcons';
import type { Stop } from './route';

/* Adiantar ou adiar uma parada, e levar as próximas junto. */

/** O que tem hora marcada com outra pessoa não anda sozinho com o resto do dia. A pessoa ainda pode escolher levar. */
const WITH_OTHERS = /\b(?:kumon|aula|escola|colegio|prova|dentista|medic[oa]|consulta|oftalmo|psicolog[oa]|terapia|fisioterapia|exame|vacina|reuniao|aniversario|festa|casamento|missa|culto|show|cinema|teatro|voo|aviao|viagem|excursao|formatura|jogo d[eo]|entrevista|seminario|class|school|exam|dentist|doctor|appointment|meeting|birthday|party|flight|wedding)\b/;
const PEOPLE = /\b(?:com|n[ao]|casa d[aeo]) (?:[ao]s? |minhas? |meus? )?(?:vo|vovo|avo|tia|tio|mae|pai|pais|prim[ao]s?|irma|irmao|amig[ao]s?|namorad[ao]|professora?|chefe|galera|familia)\b/;
export const stays = (title: string): boolean => WITH_OTHERS.test(plain(title)) || PEOPLE.test(plain(title)) || isSleep(title);

/** "Tocar violão às 16h" é uma atividade da pessoa e dá para começar; "Kumon" ou "Ir ao cinema" só acontece. */
export const startable = (title: string): boolean => /^(?!(?:ir|sair|jantar|almocar|lanchar|viajar|encontrar|buscar|levar|acordar)\b)[a-z]+(?:ar|er|ir)\b/.test(plain(title)) && !stays(title);

/** As paradas com hora que vêm depois desta hoje, na ordem. */
export function laterThan<T extends Pick<Stop, 'key' | 'at' | 'done' | 'source' | 'planned'>>(stop: Pick<Stop, 'key' | 'at'>, stops: readonly T[]): T[] {
  if (stop.at === null) return [];
  return stops
    .filter((s) => s.key !== stop.key && !s.done && (s.source === 'event' || s.source === 'task' || s.planned) && s.at !== null && s.at >= stop.at! && s.at < 1440)
    .sort((a, b) => a.at! - b.at!);
}

/** A hora nova, ou null quando passaria da meia-noite. */
export const shifted = (at: number, by: number): string | null => (at + by >= 0 && at + by < 1440 ? fromMinutes(at + by) : null);

/** Compromisso que já terminou e ninguém disse se aconteceu. O app pergunta, e não marca sozinho. */
export const passed = (s: Pick<Stop, 'source' | 'done' | 'at' | 'minutes' | 'title'>, now: number): boolean => s.source === 'event' && !s.done && s.at !== null && s.at + s.minutes <= now && !isSleep(s.title);
/** O que já passou fica logo depois do que foi feito, e não no meio do que ainda falta. */
export function pastFirst<T extends Parameters<typeof passed>[0]>(stops: readonly T[], now: number): T[] {
  const old = stops.filter((s) => passed(s, now));
  return [...stops.filter((s) => s.done), ...old, ...stops.filter((s) => !s.done && !old.includes(s))];
}
