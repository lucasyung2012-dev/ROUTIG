import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { dayMoods, learnKey, learnMoods, readMoods, sayFeel, tapMood, type Feel } from '@/domain/moods';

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
  it('tocar: até duas carinhas; depois de meia hora é outro humor', () => {
    let f: Feel[] = tapMood([], 'tired', 600, 'a');
    f = tapMood(f, 'happy', 605, 'b');
    expect(f).toEqual([{ id: 'a', at: 600, moods: ['tired', 'happy'], text: '' }]);
    f = sayFeel(f, 'terminei tudo', [], 610, 'c');
    expect(f).toHaveLength(1);
    f = tapMood(f, 'calm', 900, 'd');
    expect(f.map((x) => x.moods)).toEqual([['tired', 'happy'], ['calm']]);
    expect(dayMoods({ mood: 3, feels: f })).toEqual(['calm']);
    expect(tapMood(f, 'calm', 901, 'e')).toHaveLength(1);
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
