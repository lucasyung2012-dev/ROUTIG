import { vi } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';

/**
 * O que o "+" entende de uma frase, do mesmo jeito que a tela faz, em um texto curto por coisa:
 * "event|Dentista|2027-03-11|15:00|60min|rep2|2sem|mes|ano|fim 2027-03-14|ate 2027-06-30|qual dia?".
 * `agora` é fixo ("2027-03-10 14:00"): o resultado não depende do dia em que o teste roda.
 */
export function ler(frase: string, agora: string): string[] {
  vi.useFakeTimers({ now: new Date(`${agora.replace(' ', 'T')}:00`), toFake: ['Date'] });
  try {
    const hoje = agora.slice(0, 10);
    const { acts, rest } = takeActs(spokenFix(frase).text, hoje);
    // Mudança que a tela não acha na agenda volta para a frase.
    const back = acts.flatMap((x) => (x.type === 'move' && x.soft && x.alt ? [x.alt] : []));
    const r = parseAll([rest, ...back].filter(Boolean).join('\n'), hoje, hoje, undefined, []);
    return [
      ...r.plans.map((p) =>
        [
          p.kind, p.title, p.date, p.time && `${p.time}${p.approx ? '~' : ''}`, p.ends && `${p.durationMin}min`, p.repeat.length && `rep${p.repeat.join('')}`, p.every && '2sem', p.monthly && 'mes', p.yearly && 'ano',
          p.endDate && p.endDate > p.date && `fim ${p.endDate}`, p.last && `ate ${p.last}`, p.deadline && `prazo ${p.deadline}`, p.noDay && 'qual dia?',
        ].filter(Boolean).join('|')),
      ...r.facts.map((f) => `fato ${f.type}|${f.type === 'did' ? `${f.title}|${f.date}|${f.at ?? ''}|${f.minutes}` : ''}`),
      ...acts.filter((x) => !(x.type === 'move' && x.soft && x.alt)).map((x) => `pedido ${x.type}|${'title' in x ? x.title : 'q' in x ? x.q : ''}|${'date' in x ? x.date ?? '' : ''}|${'time' in x ? x.time ?? '' : ''}`),
    ];
  } finally {
    vi.useRealTimers();
  }
}
