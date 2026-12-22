import { fold } from './academyImport';

/* Boletim colado (V3): lê o texto copiado do site da escola e separa matérias e notas. */

export interface ReportCard {
  columns: string[];
  rows: Array<{ name: string; scores: Array<number | null> }>;
  /** 10 ou 100, pelo maior número encontrado. */
  scale: 10 | 100;
}

const NUM = /^\d{1,3}(?:[.,]\d{1,2})?$/;
const EMPTY = /^(?:-+|–|—|\*+|n\/?a|s\/?n|nc)$/i;
/** Colunas que não são nota de período. */
const NOT_GRADE = /falt|ausen|absen|freq|presen|final|\bmf\b|situac|result|total|%|recup|\brec\b|carga|aulas|exame|anual|\bano\b|conceito/;
const HEADER = /disciplina|materia|componente|bim|trim|semestre|etapa|unidade|periodo|media|nota|falta|subject|grade|term|quarter|situac/;
/** Linhas do site que não são matéria. */
const NOISE = /^(?:aluno|aluna|nome|turma|serie|matricula|ano letivo|escola|colegio|boletim|student|class|school|data|emitido|responsavel|total|media (?:geral|final))\b/;

const value = (c: string) => Number(c.replace(',', '.'));

/** Separa a linha em células: tabulação, barra, ponto e vírgula ou espaços duplos; senão, o nome e os números do fim. */
function cells(line: string): string[] {
  if (/[\t|;]/.test(line)) {
    const c = line.split(/[\t|;]/).map((x) => x.trim());
    while (c.length && !c[0]) c.shift();
    while (c.length && !c.at(-1)) c.pop();
    return c;
  }
  const wide = line.split(/\s{2,}/).map((x) => x.trim()).filter(Boolean);
  const words = (wide.length > 1 ? wide : [line.trim()]).flatMap((part, i) => {
    if (i > 0) return part.split(/\s+/).every((w) => NUM.test(w) || EMPTY.test(w)) ? part.split(/\s+/) : [part];
    const w = part.split(/\s+/);
    let k = w.length;
    while (k > 1 && (NUM.test(w[k - 1]!) || EMPTY.test(w[k - 1]!))) k--;
    // "Projeto 2" sozinho é nome; com vírgula ou mais de um número, é nota.
    const tail = w.slice(k);
    return [w.slice(0, k).join(' ').replace(/[:\-–—]+$/, '').trim(), ...tail];
  });
  return words;
}

export function parseReportCard(text: string): ReportCard {
  let header: string[] | null = null;
  const rows: ReportCard['rows'] = [];
  /** No celular a tabela às vezes cola com uma célula por linha: junta os números na última matéria. */
  let pending: string | null = null;
  const names: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const c = cells(line);
    const isNum = (x: string) => NUM.test(x) || EMPTY.test(x);
    const f = fold(line);
    if (c.every(isNum) || (c.length === 2 && !c[0] && isNum(c[1]!))) {
      const vals = c.filter(Boolean).map((x) => (NUM.test(x) ? value(x) : null));
      const last = rows.at(-1);
      if (pending) {
        rows.push({ name: pending, scores: vals });
        pending = null;
      } else last?.scores.push(...vals);
      continue;
    }
    const scores = c.slice(1).filter((x) => x !== '');
    if (!scores.some(isNum)) {
      if (!rows.length && (c.length > 1 || HEADER.test(f)) && HEADER.test(f)) {
        header = c.length > 1 ? c : null;
        continue;
      }
      if (NOISE.test(f) || HEADER.test(f) || c[0]!.length > 60 || !/[a-zà-ú]{2}/i.test(c[0]!)) {
        pending = null;
        continue;
      }
      pending = c[0]!;
      names.push(pending);
      continue;
    }
    pending = null;
    if (NOISE.test(f) || !/[a-zà-ú]{2}/i.test(c[0]!)) continue;
    // Com cabeçalho, células vazias contam para manter as colunas no lugar.
    const body = header && c.length <= header.length ? c.slice(1) : scores;
    rows.push({ name: c[0]!.slice(0, 80), scores: body.map((x) => (NUM.test(x) ? value(x) : null)) });
  }
  // Sem nenhuma nota: a pessoa colou só a lista de matérias.
  if (!rows.length) return { columns: [], rows: [...new Set(names)].map((name) => ({ name, scores: [] })), scale: 10 };

  const width = Math.max(...rows.map((r) => r.scores.length));
  const label = (i: number) => header?.[i + 1] ?? '';
  let keep = Array.from({ length: width }, (_, i) => i).filter((i) => !NOT_GRADE.test(fold(label(i))) && rows.some((r) => r.scores[i] != null));
  // "Média" ao lado dos bimestres é o resultado deles, não mais um período.
  if (keep.some((i) => /bim|trim|semestre|etapa|unidade|periodo|\d/.test(fold(label(i))))) keep = keep.filter((i) => !/^media$|^average$/.test(fold(label(i)).trim()));
  const max = Math.max(0, ...rows.flatMap((r) => keep.map((i) => r.scores[i] ?? 0)));
  const scale = max > 10 ? 100 : 10;
  const seen = new Set<string>();
  return {
    columns: keep.map((i, n) => label(i) || `${n + 1}º`),
    rows: rows.filter((r) => !seen.has(fold(r.name)) && seen.add(fold(r.name))).map((r) => ({ name: r.name, scores: keep.map((i) => { const v = r.scores[i] ?? null; return v !== null && v <= scale ? v : null; }) })),
    scale,
  };
}
