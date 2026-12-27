/** Confere as lições: npx vite-node scripts/licoes.ts [arquivo] */
import { readdirSync } from 'node:fs';
import { courseFaults } from '../src/domain/course/check';
import { parseCourse } from '../src/domain/course/parse';

const only = process.argv[2];
const dir = new URL('../src/domain/course/text/', import.meta.url);
for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts') && (!only || x.startsWith(only)))) {
  const m = (await import(new URL(f, dir).href)) as { default: string };
  const c = parseCourse(f, m.default);
  console.log(f, c.units.length, 'lições', c.units.reduce((n, u) => n + u.asks.length, 0), 'perguntas');
  for (const x of courseFaults(c)) console.log('  ', x);
}
