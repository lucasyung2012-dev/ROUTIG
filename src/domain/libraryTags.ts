import { normalizeTags, type LibraryItem, type LibraryKind } from './library';
import { iconFor, plain, type RouteIcon } from './routeIcons';

/* Tags sugeridas: do assunto do título, do que já foi usado em materiais parecidos e do objetivo ligado. */

const TOPICS: Array<[RegExp, string, string]> = [
  [/hunger games|jogos vorazes|catching fire|mockingjay|em chamas|divergent|maze runner|1984|fahrenheit/, 'distopia', 'dystopia'],
  [/harry potter|percy jackson|narnia|senhor dos aneis|lord of the rings|hobbit|fantasia|fantasy/, 'fantasia', 'fantasy'],
  [/\b(prova|exercicios?|lista|apostila|simulado|resumo|capitulo|aula|exam|worksheet|homework)\b/, 'escola', 'school'],
  [/\b(kumon|matematica|algebra|geometria|math)\b/, 'matemática', 'math'],
  [/\b(historia|guerra|revolucao|history|war)\b/, 'história', 'history'],
  [/\b(biologia|quimica|fisica|ciencias?|biology|chemistry|physics|science)\b/, 'ciências', 'science'],
  [/\b(alemao|deutsch|german)\b/, 'alemão', 'german'],
  [/\b(chines|mandarim|hsk|chinese)\b/, 'chinês', 'chinese'],
  [/\b(cifra|partitura|violao|acordes?|guitar|chords?|tabs?)\b/, 'violão', 'guitar'],
  [/\b(codigo|programacao|javascript|python|github|coding|programming)\b/, 'programação', 'coding'],
  [/\b(receitas?|bolo|cozinha|recipes?)\b/, 'receitas', 'recipes'],
  [/\b(biografia|biography|autobiography)\b/, 'biografia', 'biography'],
];
const BY_ICON: Partial<Record<RouteIcon, [string, string]>> = { study: ['escola', 'school'], music: ['música', 'music'], sport: ['esporte', 'sport'], language: ['idiomas', 'languages'], code: ['programação', 'coding'], food: ['receitas', 'recipes'], trip: ['viagem', 'travel'] };
const SITES: Array<[RegExp, string, string]> = [
  [/youtu\.?be/, 'vídeo', 'video'],
  [/cifraclub|ultimate-guitar|songsterr/, 'violão', 'guitar'],
  [/github|stackoverflow/, 'programação', 'coding'],
];
/** Título em inglês num app em português merece a tag. */
const ENGLISH = /\b(the|of|and|with|how to|your|my)\b/;

export function suggestTags(o: { title: string; url: string; kind: LibraryKind; author: string; tags: readonly string[]; linked: readonly string[]; pt: boolean }, all: ReadonlyArray<Pick<LibraryItem, 'tags' | 'kind' | 'author'>>): string[] {
  const text = plain(`${o.title} ${o.linked.join(' ')}`);
  const lang = o.pt ? 1 : 2;
  const out: string[] = [];
  for (const row of TOPICS) if (row[0].test(text)) out.push(row[lang]);
  for (const row of SITES) if (row[0].test(o.url.toLowerCase())) out.push(row[lang]);
  if (o.pt && o.kind === 'book' && ENGLISH.test(plain(o.title))) out.push('em inglês');
  for (const name of o.linked) {
    const b = BY_ICON[iconFor(name)];
    if (b) out.push(b[lang - 1]!);
  }
  // Depois, as que a pessoa mais usa: primeiro as do mesmo autor e do mesmo tipo.
  const score = new Map<string, number>();
  for (const i of all) for (const tag of i.tags) score.set(tag, (score.get(tag) ?? 0) + 1 + (o.author && i.author === o.author ? 6 : 0) + (i.kind === o.kind ? 2 : 0));
  out.push(...[...score].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag));
  const have = new Set(o.tags.map((x) => x.toLowerCase()));
  return normalizeTags(out).filter((x) => !have.has(x.toLowerCase())).slice(0, 6);
}

/** Colou um link no lugar do título: vira link, com o nome do site ou da página. */
export function readTitle(raw: string): { title: string; url: string } {
  const text = raw.trim();
  const m = /^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(\/\S*)?$/i.exec(text);
  if (!m || (!/^https?:/i.test(text) && !/\/|\.(?:com|br|org|net|io|edu|gov|be)$/i.test(text))) return { title: text, url: '' };
  const url = /^https?:/i.test(text) ? text : `https://${text}`;
  const slug = (m[2] ?? '').split(/[?#]/)[0]!.split('/').filter(Boolean).pop() ?? '';
  const words = slug.replace(/\.[a-z]{2,5}$/i, '').replace(/[-_]+/g, ' ').trim();
  const site = m[1]!.replace(/^www\./i, '');
  return { title: /[a-zà-ú]{3,} [a-zà-ú]/i.test(words) ? words.charAt(0).toUpperCase() + words.slice(1) : site, url };
}
