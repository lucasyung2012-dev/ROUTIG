import { dictate } from './dictate';
import type { QuickKind } from './quickParse';
import { saidActs, splitSaid } from './sayOrder';
import { plain } from './routeIcons';

const VERB = '(?=[a-zà-ú]+(?:ar|er|ir|or)\\b)';
const RULES: Array<[RegExp, string]> = [
  [/^(?:aprender|come[çc]ar|voltar|passar) a (?:aprender a )?(?:tocar|falar|jogar|cantar) (?:o |a |uma? )?/i, 'Aprender '],
  // "Passar protetor solar" não é "passar a fazer".
  [new RegExp(`^(?:(?:come[çc]ar|voltar|continuar) (?:a )?|passar a )${VERB}`, 'i'), ''],
  [new RegExp(`^(?:conseguir|tentar|poder|ficar de|dar um jeito de) ${VERB}`, 'i'), ''],
  [/^(?:terminar|acabar|finalizar) de (?:ler|escutar|assistir|ver) /i, 'Terminar '],
  [/^(?:terminar|acabar|finalizar) de (?:fazer|desenvolver|criar|programar|construir|montar) /i, 'Terminar '],
  [/^(ler|terminar) (?:o |um )?livro (?=\S{2})(?!de\b|por\b|da\b|do\b|com\b|que\b|inteiro\b)/i, '$1 '],
];
const VOLTAR = /^(?:voltar|come[çc]ar|passar) a (?:tocar|falar|jogar|cantar) /i;

/** O nome curto de uma coisa dita: "aprender a tocar a música tal" vira "Aprender música tal". O motivo sai do nome e vira observação. */
export function shortTitle(raw: string): { title: string; note?: string } {
  let s = raw.replace(/(?:^|[\s,]+)(?:n[ée]|sei l[áa]|por favor|tipo assim|se poss[íi]vel|se der)(?=$|[\s,.])[,.]?/gi, ' ').replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
  let note: string | undefined;
  const why = /,?\s+(?:porque|j[áa] que|pois|because)\s+(.{3,})$/i.exec(s);
  if (why && why.index >= 3) {
    note = why[1]!.trim();
    s = s.slice(0, why.index).trim();
  }
  // "Começar a tocar violão" é tocar; "aprender a tocar" é aprender.
  if (VOLTAR.test(s)) s = s.replace(/^\S+ a /i, '');
  else for (const [re, by] of RULES) s = s.replace(re, by);
  s = s.replace(/^(fiz|estudei|pratiquei|treinei|joguei|li|toquei|assisti) (?:de|por) (?!(?:manh[ãa]|tarde|noite|madrugada|novo)(?![a-zà-ú]))(?=[a-zà-ú]{3})/i, '$1 ').replace(/\s+(?:mas|por[ée]m)$/i, '');
  s = s.replace(/[\s,;:.-]+$/, '').trim() || raw;
  return { title: s.charAt(0).toLocaleUpperCase() + s.slice(1), ...(note ? { note: note.charAt(0).toLocaleUpperCase() + note.slice(1) } : {}) };
}

const SAID: Record<string, QuickKind> = { compromisso: 'event', evento: 'event', tarefa: 'task', habito: 'habit', objetivo: 'goal', meta: 'goal' };
/** Texto colado: número de lista, cabeçalho de mensagem e "Data:", "Horário:" em linhas separadas. */
function pasted(input: string): string {
  return input
    .replace(/^\s*\[\d{1,2}\/\d{1,2}(?:\/\d{2,4})?,? \d{1,2}:\d{2}(?::\d{2})?\] [^:\n]{1,40}: /gm, '')
    .replace(/^\s*\d{1,2}[.)]\s+(?=[a-zà-ú])/gim, '')
    .replace(/(?<=\S)\n(?:data|dia|quando): *(?=\d)/gi, ' dia ')
    .replace(/(?<=\S)\n(?:hor[áa]rio|hora): *(?:[àa]s )?(?=\d)/gi, ' às ')
    .replace(/(?<=(?: dia | às )\d[^\n]*)\n(?:local|onde|lugar): *(?=\S)/gi, ', ');
}
/** Pedido, pergunta e conversa ficam como foram ditos, para `takeActs` ler; o resto passa pelas regras de ditado. */
const heard = (input: string): string => pasted(input).split('\n').flatMap(splitSaid).map((l) => (saidActs(l) ? l : dictate(l))).join('\n');
/** "…, não, é um hábito": a última coisa dita troca de tipo, e a correção sai do texto. */
export function spokenFix(input: string): { text: string; kind: QuickKind | null } {
  // "Às 10 e pouco" é lá pelas 10.
  const text = heard(input.replace(/(?<=\b(?:\d{1,2}(?:[:h]\d{2})?(?: horas?)?|meia-?\s?noite|meio-?\s?dia|uma|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)) e (?:pouc[oa]s?|pouquinho)(?![\p{L}])/giu, ''));
  const m = /(?:^|[\s,.;]+)(?:(?:n[ãa]o|na verdade|ali[áa]s|isso|ele|ela)[\s,.]+)*(?:(?:n[ãa]o )?[ée] (?:isso|(?:um |uma )?(?:compromisso|evento|tarefa|h[áa]bito|objetivo|meta))[\s,.]+)?(?:[ée]|era|vira|muda (?:para|pra)) (?:um |uma )?(compromisso|evento|tarefa|h[áa]bito|objetivo|meta)[\s.!]*$/i.exec(text);
  const rest = m ? text.slice(0, m.index).trim() : '';
  // "Qual é a meta" não é correção: precisa sobrar o que corrigir.
  if (!m || rest.split(/\s+/).length < 1 || !rest || /(?<!\p{L})(?:qual|que|meu|minha|o|a|um|uma)$/iu.test(rest)) return { text, kind: null };
  return { text: rest, kind: SAID[plain(m[1]!)]! };
}

/** O que a pessoa já corrigiu uma vez não precisa corrigir de novo. */
export const kindKey = (title: string) => plain(title).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
