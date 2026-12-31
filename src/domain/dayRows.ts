import { fromMinutes, toMinutes } from './events';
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
  /** A hora é um palpite do app. */
  guessed?: true;
  /** Sem hora, mas com lugar na ordem do dia: por volta de quando, em minutos. */
  near?: number;
  /** Foi depois da meia-noite, antes de dormir: já era o dia seguinte. */
  next?: true;
  /** Aconteceu dentro da linha de cima. */
  inner?: true;
}
/** Acordou e dormiu, em minutos do dia. */
export interface DayEnds {
  wake?: number | null;
  bed?: number | null;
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
export function dayRows(things: readonly JournalThing[], o: DayEnds = {}): { timed: DayRow[]; loose: DayRow[] } {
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
  const every = groups.map((all): DayRow => {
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
  // O que foi feito dentro de outra coisa anda com ela. Se ela foi apagada, volta a ser uma linha comum.
  const has = (r: DayRow, id: string) => [r, ...r.also].some((x) => x.line?.id === id);
  const parentOf = (r: DayRow) => every.find((p) => p !== r && !!r.line?.of && has(p, r.line.of) && !p.line?.of);
  const kids = every.filter((r) => parentOf(r));
  const rows = every
    .filter((r) => !kids.includes(r))
    .map((r) => {
      const first = r.time ? null : kids.filter((k) => parentOf(k)!.key === r.key && k.time).sort((a, b) => start(a)! - start(b)!)[0];
      return first ? { ...r, time: first.time, approx: true, guessed: true as const } : r;
    });
  // Depois da meia-noite, antes de dormir, ainda é o fim deste dia.
  const late = (r: DayRow) => start(r)! < 300 && (o.wake ? start(r)! < o.wake : o.bed != null && o.bed < 720 && start(r)! <= o.bed);
  const order = (r: DayRow) => start(r)! + (late(r) ? 1440 : 0);
  const timed = rows.filter((r) => r.time);
  const loose: DayRow[] = [];
  /** Só o lugar na ordem é conhecido: a hora serve para ordenar e não aparece. */
  const unsure = new Set<string>();
  const put = (r: DayRow, at: number) => timed.push({ ...r, time: fromMinutes(Math.max(0, Math.round(at)) % 1440), approx: true, guessed: true });
  const free = rows.filter((r) => !r.time);
  for (const r of free) {
    const at = whenOf(r, timed.filter((x) => !x.guessed), free, things, o);
    if (at === null) loose.push(r);
    else {
      if (at.unsure) unsure.add(r.key);
      put(r, at.at);
    }
  }
  const family = (r: DayRow): DayRow[] => [
    r,
    ...kids.filter((k) => parentOf(k)!.key === r.key).sort((a, b) => (start(a) ?? 1441) - (start(b) ?? 1441)).map((k): DayRow => ({ ...k, inner: true, ...(k.time && late(k) ? { next: true as const } : {}) })),
  ];
  return { timed: timed.sort((a, b) => order(a) - order(b)).map((r) => (unsure.has(r.key) ? { ...r, time: null, approx: undefined, near: start(r)! } : late(r) ? { ...r, next: true as const } : r)).flatMap(family), loose: loose.flatMap(family) };
}

/** Antes disso ninguém janta: a refeição ajuda a pôr em ordem o que foi contado sem hora. */
const earliest = (title: string) => (/^(?:ja )?(?:jantei|jantar|jantamos)\b/.test(plain(title)) ? 1140 : /^(?:ja )?(?:almocei|almoco|almocar|almocamos)\b/.test(plain(title)) ? 690 : 0);

/**
 * Quando deve ter sido: antes da academia para a qual se arrumou, na hora em que foi marcado, ou depois do que contou antes.
 * `unsure`: sabe-se a ordem, mas a hora seria inventada.
 */
function whenOf(r: DayRow, timed: DayRow[], free: DayRow[], things: readonly JournalThing[], o: DayEnds): { at: number; unsure?: boolean } | null {
  const p = plain(r.title);
  const goes = /^(?:ja )?(?:me )?(?:arrumei|preparei|aprontei|troquei|vesti|aqueci|alonguei|fui|sai|peguei|separei)\b.*? (?:para|pra) (?:(?:ir|sair|fazer) )?(?:(?:para|pra|na|no|ao?|o) )?(.+)$/.exec(p);
  const back = /^(?:ja )?(?:voltei|cheguei|sai) d[aoe] (.+)$/.exec(p);
  const what = goes?.[1] ?? back?.[1];
  if (what) {
    if (goes && /^(?:dormir|deitar|cama)\b/.test(what) && o.bed != null) return { at: (o.bed < 720 ? o.bed + 1440 : o.bed) - (r.minutes || 10) };
    const target = words(what);
    const hit = timed.find((x) => target.length > 0 && target.every((w) => words(x.title).includes(w)));
    if (hit) return { at: goes ? start(hit)! - (r.minutes || 15) : start(hit)! + hit.minutes };
  }
  if (r.line) {
    // Contado sem hora: vem depois do que foi contado antes.
    const told = things.filter((x) => x.line && !x.line.of);
    const i = told.findIndex((x) => x.key === r.key);
    const last = told.slice(0, i).reduce((n, x, k) => (x.time ? k : n), -1);
    const next = told.slice(i + 1).find((x) => x.time);
    if (last >= 0) {
      const prev = told[last]!;
      const end = start(prev)! + prev.minutes;
      const limit = next && start(next)! >= start(prev)! ? start(next)! : 1439;
      // Várias seguidas sem hora: só a primeira começa quando a anterior acabou.
      let at = end;
      for (const x of told.slice(last + 1, i)) at = Math.max(at, earliest(x.title)) + (x.minutes || 1);
      at = Math.max(at, earliest(r.title));
      return { at: Math.min(at, limit), unsure: i - last > 1 || at !== end };
    }
    if (!next) return null;
    const between = told.slice(i + 1, told.indexOf(next));
    return { at: Math.max(0, start(next)! - r.minutes - between.reduce((n, x) => n + (x.minutes || 1), 0)), unsure: between.length > 0 };
  }
  if (r.stamp === undefined) return null;
  // Várias marcadas de uma vez só, no fim do dia: a hora do toque não diz nada.
  if (free.filter((x) => x.stamp !== undefined && Math.abs(x.stamp - r.stamp!) <= 2).length > 2) return null;
  return { at: Math.max(o.wake != null && r.stamp >= o.wake ? o.wake : 0, r.stamp - r.minutes) };
}
