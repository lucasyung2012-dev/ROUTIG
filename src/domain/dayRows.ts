import { toMinutes } from './events';
import type { JournalThing } from './journal';
import { toPast } from './retell';
import { plain } from './routeIcons';

/*
 * A lista "O que eu fiz": a rota, o calendário e o que a pessoa contou falam da mesma coisa com nomes
 * diferentes. Aqui viram uma linha só, no passado, em ordem de hora. O que não tem hora fica separado.
 */

export interface DayRow extends JournalThing {
  /** As outras anotações da mesma coisa. */
  also: JournalThing[];
}

/** Só verbos conhecidos: "Super Mario" e "Celular" também terminam em "er" e "ar". */
const VERBS = new Set(
  'acampar acordar almocar alongar andar aprender apresentar arrumar assistir atualizar baixar beber brincar buscar cantar caminhar chegar colocar comecar comer comprar consertar continuar conversar correr costurar cozinhar criar cuidar dancar decorar desenhar deitar descansar devolver dirigir editar encontrar ensaiar entregar enviar escovar escrever escutar estudar fazer ficar filmar gravar guardar imprimir instalar ir jantar jogar lanchar lavar ler levantar levar ligar limpar mandar marcar meditar montar mudar nadar navegar organizar ouvir pagar passar passear pedalar pedir pegar pensar pesquisar pintar planejar plantar praticar preparar programar publicar receber regar responder resolver retirar revisar sair secar tentar terminar tirar tocar tomar trabalhar treinar trocar varrer vender ver viajar visitar voltar'.split(' '),
);

/** O nome no caderno: "Tomar banho" já aconteceu, então é "Tomei banho". */
export function didTitle(title: string): string {
  let s = title.trim().replace(/\s+(?:agora(?: mesmo)?|hoje)$/i, '');
  s = s.replace(/\b(o\s+cap[ií]tulo)s\s+(\d+)(?!\s*(?:,|e|a|ao|até)\s*\d)/i, '$1 $2');
  // Sem o "me", arrumar para sair é se arrumar.
  s = s.replace(/^arrumar (?=(?:para|pra) (?:ir|sair|dormir)\b)/i, 'me arrumar ');
  const m = /^(me\s+|se\s+)?([a-zà-ú]+)(?=\s|$)/i.exec(s);
  if (!m || !VERBS.has(plain(m[2]!))) return s;
  const out = `${m[1] ? 'me ' : ''}${toPast(m[2]!)}${s.slice(m[0].length)}`;
  return out.charAt(0).toLocaleUpperCase() + out.slice(1);
}

const FILL = new Set('o a os as um uma de do da dos das no na nos nas em com por para pra meu minha meus minhas e eu ja livro li fiz fui the my trilogy trilogia'.split(' '));
const chapterOf = (t: string) => /\b(?:capitulos?|chapters?|edicao|edicoes|issue|parte) (\d{1,3})\b/.exec(plain(t))?.[1] ?? null;
const words = (title: string) => {
  const went = didTitle(title).replace(/^fui\s+([a-zà-ú]+r)(?=\s|$)/i, (all, v: string) => (VERBS.has(plain(v)) ? toPast(v) : all));
  return [...new Set(plain(went).replace(/\b(?:ate )?(?:o )?(?:capitulos?|chapters?|edicao|edicoes|issue|parte) \d{1,3}\b/g, ' ').split(/[^a-z0-9]+/).filter((w) => w && !FILL.has(w)))];
};

const start = (x: JournalThing) => (x.time ? toMinutes(x.time) : null);
/** A mesma coisa, com outro nome? Na dúvida, ficam as duas. */
export function samePiece(a: JournalThing, b: JournalThing): boolean {
  const book = a.icon === 'book' && b.icon === 'book';
  const [ca, cb] = [chapterOf(a.title), chapterOf(b.title)];
  if (ca && cb && ca !== cb) return false;
  const [wa, wb] = [words(a.title), words(b.title)];
  const [few, many] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  const alike = few.length > 0 && few.every((w) => many.includes(w)) && (book || wa.length === wb.length);
  const sameChapter = book && !!ca && ca === cb && few.some((w) => many.includes(w));
  if (!alike && !sameChapter) return false;
  const [sa, sb] = [start(a), start(b)];
  // Contado duas vezes sem hora pode ter sido feito duas vezes; o que o app anotou sozinho é a mesma coisa.
  if (sa === null || sb === null) return !a.line || !b.line || sameChapter;
  return sa === sb || (sa < sb ? sa + a.minutes > sb : sb + b.minutes > sa);
}

/** Uma linha para cada coisa, na ordem do dia. */
export function dayRows(things: readonly JournalThing[]): { timed: DayRow[]; loose: DayRow[] } {
  const groups: JournalThing[][] = [];
  // Com hora primeiro: o que não tem hora entra na linha que tem.
  for (const x of [...things].sort((a, b) => Number(a.time === null) - Number(b.time === null))) {
    // Uma anotação pode ligar duas que sozinhas não se reconheciam ("Thunder" e "Hunger Games").
    const [first, ...others] = groups.filter((all) => all.some((y) => samePiece(x, y)));
    if (!first) groups.push([x]);
    else {
      first.push(x);
      for (const g of others) first.push(...groups.splice(groups.indexOf(g), 1)[0]!);
    }
  }
  const rows = groups.map((all): DayRow => {
    const base = all.find((x) => x.line) ?? all[0]!;
    const rest = all.filter((x) => x !== base);
    if (!rest.length) return { ...base, title: didTitle(base.title), also: [] };
    const clocks = all.filter((x) => x.time);
    const from = clocks.length ? Math.min(...clocks.map((x) => start(x)!)) : null;
    const end = clocks.length ? Math.max(...clocks.map((x) => start(x)! + x.minutes)) : 0;
    const first = clocks.find((x) => start(x) === from);
    // O nome mais completo; empatados, o que mais combina com os outros ("Thunder" era "Hunger").
    const fit = (x: JournalThing) => (chapterOf(x.title) ? 100 : 0) + rest.concat(base).reduce((n, y) => n + (y === x ? 0 : words(x.title).filter((w) => words(y.title).includes(w)).length), 0);
    const name = [...all].sort((a, b) => fit(b) - fit(a) || Number(!!b.line) - Number(!!a.line))[0]!;
    return { ...base, title: didTitle(name.title), icon: name.icon, time: first?.time ?? null, approx: first?.approx, minutes: from === null ? Math.max(...all.map((x) => x.minutes)) : end - from || Math.max(...all.map((x) => x.minutes)), also: rest };
  });
  return { timed: rows.filter((r) => r.time).sort((a, b) => start(a)! - start(b)!), loose: rows.filter((r) => !r.time) };
}
