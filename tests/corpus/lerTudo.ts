import { vi } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import type { Act } from '@/domain/talkAct';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';

/** Um pedido em uma linha, sem a frase original e sem o ícone. */
function pedido(x: Act): string {
  const { raw: _raw, type, ...rest } = x as Act & Record<string, unknown>;
  delete (rest as Record<string, unknown>).icon;
  return `${type} ${JSON.stringify(rest)}`;
}

/**
 * Como `ler`, mas com o que importa em tarefa, hábito, objetivo, nota e dinheiro:
 * "goal|Ler 12 livros|prazo 2027-12-31", "task|Ligar pro dentista|urgent", "gasto|Lanche|20|2027-03-10", "habit {...}".
 * O dia só aparece quando a frase disse um. `agora` é fixo ("2027-03-10 14:00").
 */
export function lerTudo(frase: string, agora: string): string[] {
  vi.useFakeTimers({ now: new Date(`${agora.replace(' ', 'T')}:00`), toFake: ['Date'] });
  try {
    const hoje = agora.slice(0, 10);
    const said = spokenFix(frase);
    const { acts, rest } = takeActs(said.text, hoje);
    // Mudança que a tela não acha na agenda volta para a frase.
    const back = acts.flatMap((x) => (x.type === 'move' && x.soft && x.alt ? [x.alt] : []));
    const r = parseAll([rest, ...back].filter(Boolean).join('\n'), hoje, hoje, undefined, []);
    return [
      ...r.plans.map((p) =>
        [
          said.kind ?? p.kind, p.title, p.hasDate && p.date, p.time && `${p.time}${p.approx ? '~' : ''}`, p.durationMin && p.ends && `${p.durationMin}min`, p.repeat.length && `rep${p.repeat.join('')}`,
          p.perWeek && `${p.perWeek}x por semana`, p.every && '2sem', p.monthly && 'mes', p.yearly && 'ano', p.endDate && p.endDate > p.date && `fim ${p.endDate}`, p.last && `ate ${p.last}`,
          p.deadline && `prazo ${p.deadline}`, p.due && 'até', p.chapters && `${p.chapters} capítulos`, p.priority, p.note && `nota ${p.note}`, p.noDay && 'qual dia?',
        ].filter(Boolean).join('|')),
      ...r.facts.map((f) =>
        f.type === 'money' ? `${f.money.kind === 'income' ? 'entrou' : 'gasto'}|${f.money.title}|${f.money.amount}|${f.date}` : f.type === 'did' ? `fiz|${f.title}|${f.date}|${f.at ?? ''}|${f.minutes}` : `fato ${f.type}`),
      ...acts.filter((x) => !(x.type === 'move' && x.soft && x.alt)).map(pedido),
    ];
  } finally {
    vi.useRealTimers();
  }
}
