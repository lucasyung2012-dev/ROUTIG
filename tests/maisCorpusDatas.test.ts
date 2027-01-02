import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ler } from './corpus/ler';

/*
 * "Compare antes e depois": frases de dia, hora e repetição que o "+" já entende, com o resultado de cada uma.
 * Cada linha de `corpus/mais-datas.json` é [agora, frase, coisa, coisa...]. Se uma mudança no "+" trocar o resultado de
 * alguma, este teste mostra qual. Só troque uma linha quando o resultado novo for melhor para quem falou.
 */
const corpus = JSON.parse(readFileSync('tests/corpus/mais-datas.json', 'utf8')) as Array<[string, string, ...string[]]>;

it(`as ${corpus.length} frases de dia e hora continuam como estavam`, () => {
  const changed = corpus.flatMap(([agora, frase, ...was]) => {
    const now = ler(frase, agora);
    return JSON.stringify(now) === JSON.stringify(was) ? [] : [{ agora, frase, era: was, ficou: now }];
  });
  expect(changed).toEqual([]);
}, 120_000);
