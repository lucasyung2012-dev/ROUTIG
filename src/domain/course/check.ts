import { rightText } from '../lesson';
import type { Course } from './parse';
import { SUMS } from './sums';

/** O que está malfeito numa matéria. Vazio quer dizer que pode ir para o app. */
export function courseFaults(c: Course): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const u of c.units) {
    const bad = (x: string) => out.push(`${u.id}: ${x}`);
    if (!/^[a-z]{2,4}-[a-z0-9-]+$/.test(u.id) || ids.has(u.id)) bad('id repetido ou estranho');
    ids.add(u.id);
    if (![9, 1, 2].includes(u.level)) bad('ano');
    if (!u.explain.length || u.explain.length > 4) bad('de 1 a 4 telas de explicação');
    if (u.explain.some((x) => x.length > 420)) bad(`explicação comprida (${Math.max(...u.explain.map((x) => x.length))})`);
    if (!u.example || u.example.length > 420) bad('exemplo');
    for (const g of u.gens) if (!SUMS[g]) bad(`conta que não existe: ${g}`);
    if (u.asks.length < (u.gens.length ? 6 : 10)) bad(`poucas perguntas (${u.asks.length})`);
    if (new Set(u.asks.map((a) => a.id)).size < u.asks.length) bad('pergunta repetida');
    let long = 0;
    let tests = 0;
    for (const a of u.asks) {
      const say = (x: string) => bad(`${x}: ${a.q || ('say' in a ? a.say?.text : '')}`);
      if (a.q.length > 260) say('pergunta comprida');
      if (!a.why && a.kind !== 'pairs') say('sem o porquê');
      if (a.why.length > 260) say('porquê comprido');
      if (a.kind === 'choice') {
        tests++;
        if (a.options.length < 3 || a.options.length > 4) say('de 3 a 4 opções');
        if (new Set(a.options.map((o) => o.toLowerCase())).size < a.options.length) say('opção repetida');
        if (a.options.some((o) => o.length > 110)) say('opção comprida');
        const rest = Math.max(...a.options.slice(1).map((o) => o.length));
        if (a.options[0]!.length > rest * 1.25 + 4) long++;
      } else if (a.kind === 'blank') {
        if (a.answer.length > 70 && !a.say) say('resposta comprida demais para escrever');
        for (const x of [a.answer, ...(a.also ?? [])]) if (!rightText(x, a.answer, a.also)) say('a própria resposta não vale');
      } else if (a.kind === 'order' && (a.parts.length < 3 || a.parts.length > 7 || new Set(a.parts).size < a.parts.length)) say('ordem malfeita');
      else if (a.kind === 'pairs' && (a.pairs.length < 3 || a.pairs.length > 5 || a.pairs.some((p) => p.length !== 2 || p[0].length > 42 || p[1].length > 60) || new Set(a.pairs.map((p) => p[1])).size < a.pairs.length)) say('pares malfeitos');
    }
    // A certa não pode ser sempre a mais comprida: dá para adivinhar sem saber.
    if (tests > 3 && long / tests > 0.4) bad(`a resposta certa é a mais comprida em ${long} de ${tests}`);
    if (!u.gens.length && new Set(u.asks.map((a) => a.kind)).size < 3) bad('use pelo menos 3 tipos de pergunta');
  }
  return out;
}
