import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { lerConversa } from './corpus/lerConversa';

/*
 * "Compare antes e depois": dia contado, mudar, apagar, perguntas e papo que o "+" já entende, com o resultado de cada frase.
 * Cada linha de `corpus/mais-conversa.json` é [agora, frase, coisa, coisa...]. Se uma mudança no "+" trocar o resultado de
 * alguma, este teste mostra a frase, o antes e o depois. Só troque uma linha quando o resultado novo for melhor para quem falou.
 */
const corpus = JSON.parse(readFileSync('tests/corpus/mais-conversa.json', 'utf8')) as Array<[string, string, ...string[]]>;

it(`as ${corpus.length} frases de conversa continuam como estavam`, () => {
  const changed = corpus.flatMap(([agora, frase, ...era]) => {
    const ficou = lerConversa(frase, agora);
    return JSON.stringify(ficou) === JSON.stringify(era) ? [] : [{ agora, frase, era, ficou }];
  });
  expect(changed).toEqual([]);
}, 300_000);
