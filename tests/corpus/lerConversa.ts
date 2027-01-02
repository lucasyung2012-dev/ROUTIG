import { vi } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { freeTime } from '@/domain/looseTalk';
import { spokenFix } from '@/domain/quickTitle';
import { findThings, takeActs } from '@/domain/talkAct';

/** Uma agenda inventada, para ver o que cada pedido acha. Há duas provas e dois futebóis de propósito. */
const coisa = (title: string, date: string | null, time: string | null, series = false) => ({ id: `${title}:${date}`, key: `${title}:${date}`, kind: 'event' as const, title, date, time, minutes: 60, series: series ? date : null });
const AGENDA = [
  coisa('Dentista', '2026-11-19', '15:00'), coisa('Kumon', '2026-11-18', '17:00', true), coisa('Kumon', '2026-11-25', '17:00', true), coisa('Treino', '2026-11-18', '18:00', true), coisa('Treino', '2026-11-20', '18:00', true),
  coisa('Futebol', '2026-11-21', '10:00'), coisa('Futebol com o Pedro', '2026-11-22', '16:00'), coisa('Cinema', '2026-11-20', '19:00'), coisa('Prova de matemática', '2026-11-23', '08:00'), coisa('Prova de história', '2026-11-25', '08:00'),
  coisa('Comprar caderno', null, null), coisa('Jantar', '2026-11-18', '20:00'), coisa('Aula de violão', '2026-11-20', '16:00'), coisa('Aula de inglês', '2026-11-19', '17:00', true), coisa('Médico', '2026-11-24', '09:00'), coisa('Ler o livro', '2026-11-18', null),
  coisa('Lavar o tênis', '2026-11-19', null), coisa('Festa da Ana', '2026-11-21', '19:00'), coisa('Reunião de pais', '2026-11-20', '18:00'),
];
const hora = (m: number | null | undefined) => (m == null ? '' : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`);
const junta = (...x: Array<string | false | null | undefined | number>) => x.filter((y) => y !== 0 && y !== '' && y != null && y !== false).join(' ');

/**
 * Como `lerTudo`, para conversa: dia contado, mudar e apagar, pergunta e papo.
 * "> Fui no boliche 15:00 +60" aconteceu dentro da coisa de antes; "~" é hora aproximada;
 * "muda Dentista 20/11 :: Dentista 19/11" e "tira Cinema :: Cinema 20/11" são cartões com botão, e mostram o que acharam.
 */
export function lerConversa(frase: string, agora: string): string[] {
  vi.useFakeTimers({ now: new Date(`${agora.replace(' ', 'T')}:00`), toFake: ['Date'] });
  try {
    const hoje = agora.slice(0, 10);
    const dm = (x: string | null | undefined) => (x ? `${x.slice(8)}/${x.slice(5, 7)}` : '');
    const dia = (x: string | null | undefined) => (x === hoje ? '' : dm(x));
    const livre = freeTime(frase);
    if (livre) return [`livre ${livre}`];
    const { acts, rest } = takeActs(spokenFix(frase).text, hoje);
    const volta: string[] = [];
    const out: string[] = [];
    for (const a of acts) {
      const acha = (d: string | null) => [...new Map(findThings(AGENDA, 'q' in a ? a.q : '', d).map((x) => [x.id, x])).values()];
      const nomes = (l: Array<{ title: string; date: string | null }>) => l.map((x) => junta(x.title, dm(x.date))).join(' | ') || 'nada';
      if (a.type === 'remove') {
        const l = a.all ? AGENDA.filter((x) => x.date === a.date) : acha(a.date);
        // O que a tela não acha na agenda volta para a frase.
        if (!l.length && a.soft) volta.push(a.raw);
        else out.push(`${junta('tira', a.all || !a.q ? 'tudo' : a.q, dm(a.date))} :: ${nomes(l)}`);
      } else if (a.type === 'move') {
        const l = acha(a.from);
        if (!l.length && a.soft) volta.push(a.alt ?? a.raw);
        else {
          const time = a.half && a.time && l.some((x) => (x.time ?? '') >= '12') ? `${+a.time.slice(0, 2) + 12}${a.time.slice(2)}` : a.time;
          out.push(`${junta('muda', a.q, a.was && `era ${a.was}`, a.from && `de ${dm(a.from)}`, a.date && `para ${dm(a.date)}`, time, a.shift && `desloca ${a.shift}`, a.minutes && !a.time && `+${a.minutes}`, a.always && 'sempre')} :: ${nomes(l)}`);
        }
      } else if (a.type === 'when') out.push(`${junta('quando', a.q, dm(a.date))} :: ${nomes(acha(a.date ?? null))}`);
      else {
        const { raw: _raw, type, ...resto } = a as typeof a & Record<string, unknown>;
        delete (resto as Record<string, unknown>).icon;
        out.push(junta(type, Object.keys(resto).length > 0 && JSON.stringify(resto)));
      }
    }
    const r = parseAll([rest, ...volta].filter(Boolean).join('\n'), hoje, hoje, undefined, []);
    for (const f of r.facts) {
      if (f.type === 'did') out.push(junta(f.inner && '>', f.title, f.at !== null && `${hora(f.at)}${f.approx ? '~' : ''}`, f.minutes && `+${f.minutes}`, f.until && !f.minutes && `até ${hora(f.until)}`, dia(f.date)));
      else if (f.type === 'sleep') out.push(junta('sono', hora(f.bed), f.wake !== null && `acordou ${hora(f.wake)}`, f.hours && `${f.hours}h`, dia(f.date)));
      else if (f.type === 'screen') out.push(junta('tela', `${f.hours}h`, dia(f.date)));
      else if (f.type === 'money') out.push(junta('dinheiro', f.money.title, f.money.amount, dia(f.date)));
      else out.push(junta('humor', f.moods.join(','), `"${f.text}"`, dia(f.date)));
    }
    for (const p of r.plans) out.push(junta('plano', p.title, p.time && `${p.time}${p.approx ? '~' : ''}`, p.ends && `+${p.durationMin}`, p.kind !== 'task' && p.kind !== 'event' && `[${p.kind}]`, p.repeat.length && `rep${p.repeat.join('')}`, p.monthly && 'mensal', p.last && `até ${dm(p.last)}`, p.due && 'prazo', p.hasDate && dm(p.date)));
    return out;
  } finally {
    vi.useRealTimers();
  }
}
