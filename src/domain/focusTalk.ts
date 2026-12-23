import { flat, swap } from './swap';

/* Tudo que se diz de foco e de quanto tempo as coisas levam, reescrito num jeito só. */

const NUM: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40 };
const n = (x: string | undefined) => (x ? (NUM[x] ?? Number(x)) : 0);
const HOUR = '(?:as |a |ao |umas )?(\\d{1,2})(?::(\\d{2})|h(\\d{2})?(?![a-z])| horas?)?( e meia)?(?![\\d:])(?! ?min)';
const LONG = '(?:meia hora|(?:\\d{1,2}|uma|duas|tres) ?h(?:oras?)?(?: ?(?:e )?(?:meia|\\d{2})(?: ?min(?:utos?)?)?)?|\\d{1,3} ?min(?:utos?)?|(?:dez|quinze|vinte|trinta|quarenta) min(?:utos?)?)';
const clock = (h: string, m1?: string, m2?: string, half?: string) => (Number(h) % 24) * 60 + (half ? 30 : Number(m1 ?? m2 ?? 0));
const text = (x: number) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;

/** "1h30", "uma hora e meia", "quarenta minutos" em minutos. */
export function minutesSaid(said: string): number {
  const p = flat(said);
  if (/meia hora/.test(p)) return 30;
  const h = /(\d{1,2}|uma|duas|tres) ?h(?:oras?)?(?: ?(?:e )?(meia|\d{2}))?/.exec(p);
  if (h) return n(h[1]) * 60 + (h[2] === 'meia' ? 30 : n(h[2]));
  return n(/([a-z]+|\d{1,3}) ?min/.exec(p)?.[1]);
}

const INFINITIVE: Record<string, string> = { fazendo: 'fazer', lendo: 'ler', vendo: 'ver', escrevendo: 'escrever', correndo: 'correr' };
const infinitive = (g: string) => INFINITIVE[flat(g)] ?? g.replace(/ndo$/i, 'r');

export function focusTalk(input: string, now: Date): string {
  const at = now.getHours() * 60 + now.getMinutes();
  let s = swap(input, /\b(meia|uma|duas|\d) (horinha|horinhas|minutinhos)\b/, (m) => `${m[1]} ${m[2]!.startsWith('hor') ? (/^(?:meia|uma|1)$/.test(m[1]!) ? 'hora' : 'horas') : 'minutos'}`);

  // "Tô tocando violão desde as 4 e vou até 5 e meia".
  s = swap(s, new RegExp(`^(?:eu )?(?:to|estou) ([a-z]+ndo)\\b(.*?) desde ${HOUR}(?:,? (?:e )?(?:(?:eu )?vou )?(?:ate|parar|terminar|acabar) ${HOUR})?[.!]?$`), (m, own) => {
    const start = flat(own).indexOf(m[1]!);
    const rest = own.slice(start + m[1]!.length, start + m[1]!.length + m[2]!.length);
    return `foco ${infinitive(own.slice(start, start + m[1]!.length))}${rest}, começou ${text(clock(m[3]!, m[4], m[5], m[6]))}${m[7] ? ` e vai acabar ${text(clock(m[7], m[8], m[9], m[10]))}` : ''}`;
  });
  // "Comecei a estudar às 3 e terminei às 4": uma coisa só, já feita.
  s = swap(s, new RegExp(`^(?:eu )?comecei a ((?:[a-z]+)(ar|er|ir))\\b(.*?),? ${HOUR},? (?:e )?(?:terminei|acabei|parei) ${HOUR}[.!]?$`), (m, own) => {
    const i = flat(own).indexOf(m[1]!, 8);
    const verb = own.slice(i, i + m[1]!.length - 2) + (m[2] === 'ar' ? 'ei' : 'i');
    const rest = own.slice(i + m[1]!.length, i + m[1]!.length + m[3]!.length);
    return `${verb.replace(/cei$/, 'quei').replace(/gei$/, 'guei').replace(/^faz[i]$/, 'fiz')}${rest} das ${text(clock(m[4]!, m[5], m[6], m[7]))} às ${text(clock(m[8]!, m[9], m[10], m[11]))}`;
  });
  // "Comecei a tocar violão às 16h", "comecei violão faz 20 minutos". Se também terminou, já é um fato.
  if (!/\b(?:ontem|anteontem|terminei|acabei|parei|semana|mes|ano)\b/.test(flat(s))) {
    s = swap(s, new RegExp(`^(?:eu )?comecei (?:o foco )?(?:a |o |de |no |na )?(.*?) ?\\b(?:faz|ha|tem) (${LONG})(?: atras)?(?: ?(?:de |no |na |com )?(?:o )?([a-z ]+))?[.!]?$`), (m, own) => {
      const what = m[1]!.replace(/^foco ?/, '') || m[3];
      if (!what || minutesSaid(m[2]!) > 360) return null;
      const i = flat(own).lastIndexOf(what);
      return `foco ${own.slice(i, i + what.length)}, começou ${text((at - minutesSaid(m[2]!) + 1440) % 1440)}`;
    });
    s = swap(s, new RegExp(`^(?:eu )?comecei (?:o foco (?:de |no |na |em )?)?(?:a |o )?((?!ir\\b).+?),? (?=(?:as|a) \\d)${HOUR}(?:,? (?:e )?(?:(?:eu )?vou )?(?:ate|parar|terminar|acabar) ${HOUR})?[.!]?$`), (m, own) => {
      const from = [0, 720].map((x) => (at - ((clock(m[2]!, m[3], m[4], m[5]) + (Number(m[2]) < 12 ? x : 0)) % 1440) + 1440) % 1440);
      if (Math.min(...from) > 360) return null;
      const i = flat(own).indexOf(m[1]!, 8);
      return `foco ${own.slice(i, i + m[1]!.length)}, começou ${text(clock(m[2]!, m[3], m[4], m[5]))}${m[6] ? ` e vai acabar ${text(clock(m[6], m[7], m[8], m[9]))}` : ''}`;
    });
  }
  // "Vou tocar violão agora até 17:30", "quero ler agora por 1 hora e meia": é para já.
  s = swap(s, new RegExp(`^(?:eu )?(?:vou|quero|bora|vamos) ((?!foc|dormir|ir\\b|sair\\b)[a-z]+[aei]r\\b.*?),? agora,? ((?:por |durante )?${LONG}|ate ${HOUR})[.!]?$`), (m, own) => {
    const p = flat(own);
    const i = p.indexOf(m[1]!);
    return `foco ${own.slice(i, i + m[1]!.length)} ${own.slice(p.lastIndexOf(m[2]!), p.lastIndexOf(m[2]!) + m[2]!.length)}`;
  });

  if (/^(?:[a-z]+ ){0,3}(?:foco|focar|timer|cronometro|pomodoro)\b/.test(flat(s))) {
    s = swap(s, /,? a partir de agora\b/, () => '');
    s = swap(s, /\bate (?:a )?meia[- ]noite\b/, () => 'até às 0h');
    s = swap(s, /\bate (?:o )?meio[- ]dia\b/, () => 'até às 12h');
    s = swap(s, /,? (?:com|e) (?:uma |\d )?pausas?(?: de)?(?: \d{1,2}(?: ?min(?:utos?)?)?)?\b/, () => '');
    s = swap(s, new RegExp(` (?:uns|umas|por volta de|mais ou menos|cerca de|quase|mais)(?= ${LONG}(?![a-z]))`), () => '');
    s = swap(s, /,? (?:uns |so )?\d{1,2} (?:capitulos?|paginas?)\b/, () => '');
    s = swap(s, /^((?:timer|cronometro)\b.*?min(?:utos?)?) (?:pr[ao]|para)(?: [oa])? /, (m, own) => `${own.slice(0, m[1]!.length)} `);
    // "Das 16 às 17:30": se já é essa hora, começa agora; se ainda falta, é um plano com hora.
    const span = new RegExp(`,? (?:de|das|da) ${HOUR} (?:as|a|ate) ${HOUR}`).exec(flat(s));
    if (span) {
      let from = clock(span[1]!, span[2], span[3], span[4]);
      let to = clock(span[5]!, span[6], span[7], span[8]);
      if (from < 720 && from + 720 <= at + 360 && from + 720 >= at - 360 && Math.abs(from + 720 - at) < Math.abs(from - at)) from += 720;
      if (to < from) to += 720;
      if (from <= at + 5 && to < 1440) s = `${s.slice(0, span.index)}, começou ${text(from)} e vai acabar ${text(to)}${s.slice(span.index + span[0].length)}`;
      else s = swap(s, /^(?:[a-z]+ )*?(?:foco|focar) (?:n[oa] |em |de )?/, () => '');
    }
  }

  // "Tocar violão às 16h e termina 17:30".
  s = swap(s, /(?<=\b(?:as|a) \d{1,2}(?::\d{2}|h\d{0,2}| horas?)?),? (?:e )?(?:vai )?(?:termina|acaba)r?(?: as)? (?=\d)/, () => ' até ');
  // "O violão agora leva 1h30", "muda o violão pra 1h30 de duração": quanto dura o que já está marcado.
  s = swap(s, new RegExp(`^(?:[oa] |meu |minha )?((?!foco\\b|quero\\b|vou\\b)(?![a-z]+[aei]r\\b)[a-z][^,]*?),? (?:agora )?(?:vai )?(?:demorar?|levar?|durar?)(?: uns| umas)? (${LONG})[.!]?$`), (m, own) => {
    const i = flat(own).indexOf(m[1]!);
    return `duração de ${own.slice(i, i + m[1]!.length)}: ${minutesSaid(m[2]!)} minutos`;
  });
  s = swap(s, new RegExp(`^(?:mud(?:a|e|ar)|troc(?:a|ar)|coloc(?:a|ar)|deix(?:a|ar)|aument(?:a|ar)|diminu(?:i|ir)) (?:a duracao d[aeo] |o tempo d[aeo] )(?!foco)(.+?) (?:pra|para|com|em|a) (${LONG})[.!]?$|^(?:mud(?:a|e|ar)|troc(?:a|ar)|coloc(?:a|ar)|deix(?:a|ar)) (?:[oa] )?(?!foco)(.+?) (?:pra|para|com|em) (${LONG}) de duracao[.!]?$`), (m, own) => {
    const what = m[1] ?? m[3]!;
    const i = flat(own).indexOf(` ${what}`) + 1;
    return `duração de ${own.slice(i, i + what.length)}: ${minutesSaid((m[2] ?? m[4])!)} minutos`;
  });
  return s;
}

/** O foco que está correndo agora: pausar, continuar, terminar e mudar quanto dura. */
export type FocusOrder = { do: 'pause' | 'resume' | 'finish' } | { do: 'more' | 'set'; minutes: number };
export function readFocusOrder(input: string): FocusOrder | null {
  const p = flat(input).replace(/[\s.!]+$/, '').replace(/^(?:(?:pode|quero|por favor|agora) )+/, '');
  const F = '(?:o |meu |no |do )?(?:foco|timer|cronometro)';
  if (new RegExp(`^(?:paus(?:a|e|ar|ei)|para|pare|parar) ${F}$`).test(p)) return { do: 'pause' };
  if (new RegExp(`^(?:continu(?:a|e|ar)|volt(?:a|ar)|retom(?:a|ar)|despaus(?:a|ar)) (?:pr[ao] |para o |com )?${F}$`).test(p)) return { do: 'resume' };
  if (new RegExp(`^(?:termin(?:a|e|ar|ei)|acab(?:a|e|ar|ei)|encerr(?:a|e|ar|ei)|finaliz(?:a|e|ar|ei)) ${F}$`).test(p)) return { do: 'finish' };
  const more = new RegExp(`^(?:(?:coloc(?:a|ar)|bot(?:a|ar)|poe|adicion(?:a|ar)|aument(?:a|ar)|da|quero) )?(?:mais )?(${LONG}) (?:a mais )?(?:de |n?o |a mais n?o )(?:foco|timer|cronometro)$`).exec(p) ?? new RegExp(`^aument(?:a|e|ar) ${F} (?:em |mais )(${LONG})$`).exec(p);
  if (more && (/\bmais\b/.test(p) || /^(?:aument|adicion)/.test(p))) return { do: 'more', minutes: minutesSaid(more[1]!) };
  const set = new RegExp(`^(?:aument(?:a|e|ar)|diminu(?:i|a|ir)|mud(?:a|e|ar)|troc(?:a|ar)|deix(?:a|ar)|coloc(?:a|ar)) ${F} (?:pra|para|com|em) (${LONG})$`).exec(p);
  return set ? { do: 'set', minutes: minutesSaid(set[1]!) } : null;
}
