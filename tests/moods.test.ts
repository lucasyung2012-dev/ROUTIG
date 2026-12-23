import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { cleanFeels, dayMoods, learnKey, learnMoods, readMoods, putMood, sayFeel, type Feel, editFeel } from '@/domain/moods';

describe('humor nas palavras da pessoa', () => {
  it('entende um ou dois sentimentos', () => {
    const is = (s: string, ...m: string[]) => expect(readMoods(s), s).toEqual(m);
    is('cansado, mas feliz porque terminei o jogo', 'tired', 'happy');
    is('Tô ansioso com a prova', 'anxious');
    is('mais ou menos', 'ok');
    is('bem cansada', 'tired');
    is('tô bem', 'good');
    is('não tô bem', 'sad');
    is('não tô triste, tô de boa', 'calm');
    // O motivo não conta como sentimento.
    is('irritado porque o dia tava bom e choveu', 'angry');
    is('meio blé', ...[]);
  });
  it('aprende a palavra que a pessoa mostrou', () => {
    learnMoods({ [learnKey('Tô meio blé hoje')]: 'ok' });
    expect(readMoods('acordei meio blé hoje, sei lá')).toEqual(['ok']);
    learnMoods(null);
  });
  it('confirmar: quantas carinhas quiser, e dá para corrigir depois', () => {
    let f: Feel[] = putMood([], null, ['calm', 'good', 'happy'], 600, 'a');
    expect(cleanFeels(f)).toEqual([{ id: 'a', at: 600, moods: ['calm', 'good', 'happy'], text: '' }]);
    f = sayFeel(f, 'terminei tudo', [], 610, 'c');
    f = putMood(f, null, ['tired'], 900, 'd');
    // Corrigir um antigo mantém a hora, as palavras e a ordem.
    f = putMood(f, 'a', ['sad'], 950, 'e');
    expect(f).toEqual([{ id: 'a', at: 600, moods: ['sad'], text: 'terminei tudo' }, { id: 'd', at: 900, moods: ['tired'], text: '' }]);
    expect(dayMoods({ mood: 3, feels: f })).toEqual(['tired']);
    expect(putMood(f, 'a', [], 960, 'g')).toEqual(f);
    expect(dayMoods({ mood: 4 })).toEqual(['great']);
  });
  it('no "+", vai para o caderno sem atrapalhar o resto', () => {
    const T = '2026-12-22';
    const mood = (s: string) => parseAll(s, T).facts.filter((f) => f.type === 'mood').map((f) => [f.text, ...f.moods]);
    expect(mood('tô cansado, mas feliz porque terminei o jogo')).toEqual([['Tô cansado, mas feliz porque terminei o jogo', 'tired', 'happy']]);
    const r = parseAll('acordei meio-dia, tô ansioso com a prova, depois quero tocar violão', T);
    expect(r.facts.map((f) => f.type)).toEqual(['sleep', 'mood']);
    expect(r.plans.map((p) => p.title)).toEqual(['Tocar violão']);
    for (const s of ['fiquei 3 horas no celular', 'tô fazendo o jogo', 'almoço bom sábado 12h', 'acordei às 10h']) expect(mood(s), s).toEqual([]);
  });
});

describe('corrigir um humor', () => {
  const l: Feel[] = [{ id: 'a', at: 860, moods: ['sad'], text: 'mal' }, { id: 'b', at: 1200, moods: ['good'], text: '' }];
  it('muda carinhas e palavras e deixa a hora; só reordena se a hora mudar', () => {
    expect(editFeel(l, { ...l[0]!, moods: ['calm'], text: 'melhor' }, 'n')).toEqual([{ id: 'a', at: 860, moods: ['calm'], text: 'melhor' }, l[1]]);
    expect(editFeel(l, { ...l[0]!, at: 1300 }, 'n').map((f) => f.id)).toEqual(['b', 'a']);
    expect(editFeel(l, { ...l[0]!, moods: [] }, 'n')).toEqual(l);
    expect(editFeel([], { id: '', at: null, moods: ['ok'], text: 'dia normal' }, 'n')).toEqual([{ id: 'n', at: null, moods: ['ok'], text: 'dia normal' }]);
  });
});
