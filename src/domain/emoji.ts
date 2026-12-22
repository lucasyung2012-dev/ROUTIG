import { iconFor, plain, type RouteIcon } from './routeIcons';

/** O emoji de um aviso: primeiro pela palavra, depois pelo assunto. Só nos avisos; as telas usam desenho. */
const WORDS: Array<[RegExp, string]> = [
  [/\b(velorio|enterro|funeral|missa de)/, '🤍'],
  [/\b(provas?|simulado|exam)\b/, '📝'],
  [/\b(violao|guitarra|ukulele|guitar)/, '🎸'],
  [/\bpiano|teclado/, '🎹'],
  [/\b(bateria|drums)/, '🥁'],
  [/\b(cantar|sing)/, '🎤'],
  [/\b(alemao|german)/, '🇩🇪'],
  [/\b(chines|mandarim|chinese|mandarin)/, '🇨🇳'],
  [/\b(ingles|english)/, '🇬🇧'],
  [/\b(espanhol|spanish)/, '🇪🇸'],
  [/\b(frances|french)/, '🇫🇷'],
  [/\b(japones|japanese)/, '🇯🇵'],
  [/\b(coreano|korean)/, '🇰🇷'],
  [/\b(italiano|italian)/, '🇮🇹'],
  [/\b(futebol|soccer|football)/, '⚽'],
  [/\b(tenis|tennis)/, '🎾'],
  [/\b(basquete|basketball)/, '🏀'],
  [/\b(volei|volleyball)/, '🏐'],
  [/\b(natacao|nadar|swim)/, '🏊'],
  [/\b(correr|corrida|run)/, '🏃'],
  [/\b(bike|pedalar)/, '🚴'],
  [/\b(dentista|dentist|dente|teeth)/, '🦷'],
  [/\b(aniversario|birthday)/, '🎂'],
  [/\b(cinema|filme|movie)/, '🎬'],
  [/\b(natal|christmas)/, '🎄'],
  [/\b(agua|water)/, '💧'],
  [/\b(dormir|sono|sleep|cama|bed)/, '🌙'],
  [/\b(celular|tela|phone|screen)/, '📵'],
  [/\b(fruta|fruit)/, '🍎'],
  [/\b(remedio|vitamina|medicine|vitamin)/, '💊'],
];
const OF: Record<RouteIcon, string> = { food: '🍽️', health: '🩺', trip: '🧳', party: '🎉', sport: '💪', music: '🎵', language: '🗣️', game: '🎮', code: '💻', book: '📖', study: '📚', task: '✅', habit: '🔁', star: '⭐' };

export function emojiOf(text: string, icon?: RouteIcon): string {
  const p = plain(text);
  return WORDS.find(([re]) => re.test(p))?.[1] ?? OF[icon ?? iconFor(text, 'star')];
}
