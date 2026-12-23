import { describe, expect, it } from 'vitest';
import { suggest } from '@/domain/inbox';
import { parseQuick } from '@/domain/quickParse';

const T = '2026-12-23';
const quick = (s: string) => { const q = parseQuick(s, T); return [q?.title, q?.priority, q?.hasDate ? q.date : null]; };
const box = (text: string) => { const s = suggest({ kind: 'text', text, url: null }, T); return [s.type, s.title, s.date]; };

describe('o que o avaliador achou', () => {
  it('"urgente" vira prioridade e sai do nome', () => {
    expect(quick('Pagar a conta sexta, urgente')).toEqual(['Pagar a conta', 'urgent', '2026-12-25']);
    expect(quick('urgente: ligar pro dentista')).toEqual(['Ligar pro dentista', 'urgent', null]);
    expect(quick('entregar trabalho amanhã é importante')).toEqual(['Entregar trabalho', 'high', '2026-12-24']);
    // Faz parte do nome.
    expect(quick('comprar remédio urgente do vô')[1]).toBeUndefined();
    expect(quick('ler um livro importante')[1]).toBeUndefined();
  });
  it('a Caixa de entrada entende ideia, mês por extenso e o que acontece num dia', () => {
    expect(box('ideia para música nova')).toEqual(['idea', 'ideia para música nova', null]);
    expect(box('prova de alemão dia 15 de janeiro')).toEqual(['event', 'prova de alemão', '2027-01-15']);
    expect(box('entregar trabalho 3 de março')).toEqual(['task', 'entregar trabalho', '2027-03-03']);
    expect(box('aniversário da vó 28 de dezembro')).toEqual(['event', 'aniversário da vó', '2026-12-28']);
  });
});
