import type { JournalLine } from './journal';
import { plain } from './routeIcons';

/*
 * Conserto do que o "+" guardou errado até 22/12/2026: "Programei de até da tarde" (restos da hora no
 * nome) e "toquei até 5h30 da tarde" guardado como 5h30 de duração. Só mexe em linhas com esses restos.
 */
const TAIL = /\s+(?:(?:de|do|das|desde|entre|a partir)\s+(?:(?:ate|a|as|e)\s+)?|(?:ate|a|as)\s+)da (tarde|manha|noite|madrugada)$|\s+(?:(?:de|do|das|desde|a partir) ate|entre(?: e)?|desde|a partir|ate)$/;

export function mendLines(lines: readonly JournalLine[]): { lines: JournalLine[]; fixed: Array<{ before: JournalLine; after: JournalLine }> } {
  const out = lines.map((l) => ({ ...l }));
  const fixed: Array<{ before: JournalLine; after: JournalLine }> = [];
  out.forEach((l, i) => {
    const m = TAIL.exec(plain(l.text));
    if (!m || m.index < 2) return;
    const before = { ...lines[i]! };
    l.text = l.text.slice(0, m.index).trim();
    const old = l.at === null ? null : l.at + l.minutes;
    // A "duração" era a hora do fim.
    if (m[1] && l.at !== null && l.minutes > 0 && l.minutes < 13 * 60) {
      const late = m[1] === 'tarde' || m[1] === 'noite';
      const until = late && l.minutes < 720 ? l.minutes + 720 : l.minutes;
      if (until > l.at) l.minutes = until - l.at;
    }
    // A seguinte começava no fim errado, ou ficou sem hora por causa dele.
    const next = out[i + 1];
    if (next && l.at !== null && l.at + l.minutes !== old && (next.at === null || (next.approx && next.at === old))) Object.assign(next, { at: l.at + l.minutes, approx: true });
    fixed.push({ before, after: { ...l } });
  });
  return { lines: out, fixed };
}
