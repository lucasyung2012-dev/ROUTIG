import { describe, expect, it } from 'vitest';
import { check, finished, newTopic, nextTopic, ownAsks, queueFor, readLesson, rightText, shuffled, stateOf, subjectsOf, type Topic } from '@/domain/lesson';
import { chordNotes, harmonicField, INTERVAL_PT, nextBpm, theoryRound, type TheoryText } from '@/domain/theory';

const T = '2026-03-11';
const tx = { what: (x: string) => `O que é ${x}?`, fill: 'Complete:', explain: (x: string) => `Explique ${x}`, example: (x: string) => `Exemplo de ${x}` };
const topic = (o: Partial<Topic> = {}): Topic => ({ ...newTopic({ subject: 'Biologia', title: 'Célula', date: T }, `${T}T10:00:00Z`), ...o });
describe('lição', () => {
  it('sem IA, pergunta só o que a pessoa contou', () => {
    const asks = ownAsks('A mitocôndria é a usina de energia da célula. O núcleo é onde fica o DNA. A membrana é a parede que controla o que entra. A célula tem 3 partes principais', 'Célula', tx);
    expect(asks.filter((a) => a.kind === 'choice')).toHaveLength(3);
    const c = asks[0]!;
    expect(c.kind === 'choice' && c.options[c.answer]).toBe('a usina de energia da célula');
    expect(asks.at(-2)).toMatchObject({ kind: 'open', id: 'mine' });
    expect(ownAsks('', 'Célula', tx).map((a) => a.kind)).toEqual(['open', 'open']);
  });
  it('perdoa acento e um errinho, mas não número', () => {
    expect(rightText('fotosintese', 'fotossíntese')).toBe(true);
    expect(rightText('a Glicose', 'glicose')).toBe(true);
    expect(rightText('1822', '1823')).toBe(false);
    expect(rightText('mol', 'sol')).toBe(false);
    expect(rightText('gross', 'groß')).toBe(true);
  });
  it('a revisão vai para mais longe quando dá certo e volta amanhã quando não', () => {
    const a = finished(topic(), T, 7, 8, ['q1']);
    expect([a.step, a.due, a.wrong]).toEqual([1, '2026-03-12', ['q1']]);
    expect(finished(a, T, 8, 8, []).step).toBe(1);
    const b = finished(a, '2026-03-12', 5, 5, []);
    expect([b.step, b.due]).toEqual([2, '2026-03-15']);
    expect(finished(b, '2026-03-15', 1, 5, ['q1'])).toMatchObject({ step: 0, due: '2026-03-16' });
    expect(stateOf(b, '2026-03-14')).toBe('kept');
  });
  it('as erradas voltam primeiro', () => {
    const asks = Array.from({ length: 9 }, (_, i) => ({ id: `q${i}`, kind: 'blank' as const, q: '__', answer: 'x', why: '' }));
    const t = topic({ lesson: { explain: ['a'], example: '', asks, by: 'ai' }, wrong: ['q7'], runs: [{ date: T, right: 7, total: 8 }] });
    expect(queueFor(t)[0]!.id).toBe('q7');
    expect(queueFor(t)).toHaveLength(5);
    expect(queueFor({ ...t, runs: [] })).toHaveLength(8);
    expect(shuffled(['a', 'b', 'c'], 'x')).not.toEqual(['a', 'b', 'c']);
  });
  it('prova perto vem primeiro, e o difícil antes do resto', () => {
    const kept = topic({ id: 'k', step: 3, due: '2026-04-01', runs: [{ date: '2026-03-01', right: 5, total: 5 }] });
    const list = [kept, topic({ id: 'h', subject: 'Física', hard: true }), topic({ id: 'n', subject: 'Física' })];
    const s = subjectsOf(list, T, [{ title: 'Prova de biologia', date: '2026-03-14' }], ['Artes']);
    expect(s.map((x) => x.name)).toEqual(['Biologia', 'Física', 'Artes']);
    expect(nextTopic(s[0]!, T)?.id).toBe('k');
    expect(nextTopic(s[1]!, T)?.id).toBe('h');
    expect(nextTopic({ ...s[0]!, exam: null }, T)).toBeNull();
  });
  it('não confia na IA: tira pergunta malfeita', () => {
    const ok = { tipo: 'escolha', pergunta: 'Qual?', opcoes: ['a', 'b', 'c'], resposta: 1, porque: 'sim' };
    const raw = { explicacao: ['x'], exemplo: 'y', perguntas: [ok, { ...ok, resposta: 4 }, { ...ok, opcoes: ['a', 'A'] }, { tipo: 'lacuna', pergunta: 'A ___ é', resposta: 'casa' }, { tipo: 'lacuna', pergunta: 'sem espaço', resposta: 'casa' }, { tipo: 'ordem', pergunta: 'Ordene', partes: ['1', '2', '3'] }, { tipo: 'nada' }, null] };
    expect(readLesson(raw)?.asks.map((a) => a.kind)).toEqual(['choice', 'blank', 'order']);
    expect(readLesson({ ...raw, perguntas: [ok] })).toBeNull();
    expect(readLesson('oi')).toBeNull();
    expect(check({ id: 'a', kind: 'order', q: 'x', parts: ['1', '2'], why: '' }, ['2', '1'])).toBe(false);
  });
});
describe('corretor', () => {
  it('perdoa um errinho no meio, mas não o que muda o sentido', () => {
    expect([rightText('mitocondria', 'mitocôndria'), rightText('mitocodria', 'mitocôndria'), rightText('Renacimento', 'Renascimento')]).toEqual([true, true, true]);
    for (const [s, a] of [['fenótipo', 'genótipo'], ['exotérmica', 'endotérmica'], ['independente', 'dependente'], ['schwarzer', 'schwarzen']]) expect([s, rightText(s!, a!)]).toEqual([s, false]);
  });
});
describe('teoria musical', () => {
  const text: TheoryText = { field: (k, d) => `${d} de ${k}`, fieldWhy: (k, l) => `${k}: ${l}`, notes: (c) => `Notas de ${c}`, which: (a, b) => a + b, what: (c, n) => `${n} em ${c}`, major: 'Maior', minor: 'Menor', interval: INTERVAL_PT, up: (i, n) => `${i} ${n}`, play: { note: (n) => `toque ${n}`, from: (i, n) => `${i} de ${n}`, chord: (c) => `toque ${c}`, find: 'ache' } };
  it('as notas e os campos estão certos', () => {
    expect(harmonicField('C')).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    expect(harmonicField('D', true)).toEqual(['D7M', 'Em7', 'F#m7', 'G7M', 'A7', 'Bm7', 'C#m7(b5)']);
    expect(harmonicField('F')[3]).toBe('Bb');
    expect(chordNotes('E', '')).toEqual(['E', 'G#', 'B']);
    expect(chordNotes('Bb', 'm7')).toEqual(['Bb', 'Db', 'F', 'Ab']);
    expect(chordNotes('F', 'dim')).toEqual(['F', 'Ab', 'Cb']);
  });
  it('toda pergunta tem uma resposta só', () => {
    let n = 7;
    const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
    for (const s of ['field', 'triads', 'sevenths', 'ear'] as const)
      for (let l = 1; l <= 5; l++) {
        const r = theoryRound(s, l, text, rnd);
        expect(r).toHaveLength(5);
        for (const a of r) if (a.kind === 'choice' || a.kind === 'ear') expect([new Set(a.options).size, a.answer < a.options.length]).toEqual([a.options.length, true]);
      }
    expect(nextBpm(60, true)).toBe(64);
    expect(nextBpm(60, false)).toBe(54);
  });
});
describe('responder tocando', () => {
  const tx: TheoryText = { field: String, fieldWhy: String, notes: String, which: (a, b) => a + b, what: String, major: 'M', minor: 'm', interval: INTERVAL_PT, up: String, play: { note: (n) => `N ${n}`, from: (i, n) => `${i}|${n}`, chord: (c) => `A ${c}`, find: 'ache' } };
  it('pede a nota certa', () => {
    let n = 11;
    const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
    const names = ['Dó', 'Dó♯', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Lá♭', 'Lá', 'Si♭', 'Si'];
    const semis: Record<string, number> = { 'Terça menor': 3, 'Terça maior': 4, 'Quarta justa': 5, 'Quinta diminuta': 6, 'Quinta justa': 7, 'Sétima menor': 10, 'Sétima maior': 11 };
    const seen = new Set<string>();
    for (let l = 1; l <= 5; l++)
      for (let k = 0; k < 40; k++)
        for (const s of ['neck', 'find'] as const)
          for (const a of theoryRound(s, l, tx, rnd)) {
            if (a.kind !== 'play') throw new Error(a.kind);
            if (s === 'find') expect([a.want, a.heard! >= 40 && a.heard! <= 71]).toEqual([[a.heard], true]);
            const m = /^(.+)\|(.+)$/.exec(a.q);
            if (!m) continue;
            const root = names.indexOf(m[2]!);
            const iv = Object.keys(semis).find((x) => x.toLowerCase() === m[1]!.toLowerCase());
            if (root < 0 || !iv) continue;
            seen.add(iv);
            expect([a.q, a.want[0]! % 12]).toEqual([a.q, (root + semis[iv]!) % 12]);
          }
    expect(seen.size).toBeGreaterThanOrEqual(5);
  });
});
