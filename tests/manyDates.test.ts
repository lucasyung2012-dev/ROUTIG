import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { buildTints, setTints } from '@/domain/tints';
import { splitDates } from '@/domain/manyDates';
import { habitColor, lookFor } from '@/features/today/routeLook';

const T = '2026-12-22'; // terça
const plans = (s: string) => parseAll(s, T).plans.map((p) => [p.kind, p.title, p.date, p.time ?? ''].join('|'));

describe('várias datas na mesma frase', () => {
  const FEASTS = ['span|Natal|2026-12-25|', 'span|Véspera de Natal|2026-12-24|', 'event|Comemoração|2026-12-24|20:00', 'span|Véspera de Ano Novo|2026-12-31|', 'span|Ano Novo|2027-01-01|'];
  it('o pedido do Natal vira cinco coisas, cada uma no seu dia', () => {
    expect(plans('adicionar que dia 25 é Natal, 24 é véspera de Natal, comemoração à noite, 31 é véspera de Ano Novo e 1 de janeiro é Ano Novo')).toEqual(FEASTS);
    // Ditado, sem vírgula nenhuma.
    expect(plans('Dia 25 que é Natal à noite 24 véspera de Natal comemoração à noite dia 31 véspera de ano novo e 1 de janeiro ano novo')).toEqual(FEASTS);
  });
  it('a data pode vir antes ou depois', () => {
    expect(plans('Almoço sábado e cinema domingo')).toEqual(['event|Almoço|2026-12-26|12:30', 'event|Cinema|2026-12-27|15:00']);
    expect(plans('dia 26 dentista às 15h, dia 28 jantar às 20h')).toEqual(['event|Dentista|2026-12-26|15:00', 'event|Jantar|2026-12-28|20:00']);
    expect(plans('24 é véspera de Natal, comemoração à noite, dia 24')).toEqual(['span|Véspera de Natal|2026-12-24|', 'event|Comemoração|2026-12-24|20:00']);
  });
  it('uma coisa só continua uma coisa só', () => {
    for (const s of ['Viagem do dia 26 ao dia 30', 'férias de 12/12 a 27/1', 'Kumon toda segunda e quarta', 'almoço sábado 12h até 14h', 'reunião dia 25, sexta', 'ler 20 páginas hoje', 'trocar a aula de sexta para segunda']) expect(splitDates(s), s).toBeNull();
    expect(plans('Comemoração à noite dia 24')).toEqual(['event|Comemoração|2026-12-24|20:00']);
  });
});

describe('uma cor só por assunto', () => {
  const goal = (id: string, name: string, color?: string) => ({ id, name, refs: [], milestones: [], status: 'active' as const, route: { icon: 'study' as const, kind: 'rhythm' as const, minutes: 25, perWeek: 7, books: [], color } });
  it('a cor do hábito vale no objetivo, na parada e no que foi contado', () => {
    setTints(buildTints([{ id: 'h', name: 'Kumon', color: '#438BEA' }], [goal('g', 'Fazer Kumon')]));
    for (const [n, i] of [['Kumon', 'habit'], ['Fazer Kumon', 'study'], ['Fiz Kumon', 'study'], ['↻ Kumon', 'habit']] as const) expect(lookFor(n, i).from, n).toBe('#438BEA');
    expect(lookFor('Tocar violão', 'music').from).not.toBe('#438BEA');
  });
  it('sem cor no hábito, vale a do objetivo; sem nenhuma, a do assunto', () => {
    setTints(buildTints([{ id: 'h', name: 'Violão', color: '#7C5CFC' }], [goal('g', 'Tocar violão', '#30A46C')]));
    expect(habitColor({ name: 'Violão' })).toBe('#30A46C');
    setTints(new Map());
    expect(habitColor({ name: 'Violão' })).not.toBe('#7C5CFC');
  });
});
