import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import type { Known } from '@/domain/known';
import { spokenFix } from '@/domain/quickTitle';

const D = '2026-12-26';
const NOW = 19 * 60 + 3;
const said = (s: string, known: Known[] = []) => parseAll(spokenFix(s).text, D, D, NOW, known).facts.map((f) => (f.type === 'did' ? [f.title, f.at, f.minutes] : [f.type]));
describe('"desde que cheguei", "durante" e "e voltamos"', () => {
  it('a tarde no shopping, com a frase real', () => {
    expect(said('Depois do almoço em família eu fui no shopping cidade São Paulo e durante nós fomos pro Monopoly Experience das 14:40 até 15:50 , depois ficamos no shopping até 16:20 e voltamos. Ficamos em casa e eu fiquei mexendo na minha conta do YouTube e meus vídeos desde a hora que cheguei em casa até agora')).toEqual([
      ['Fui no shopping cidade São Paulo', null, 0],
      ['Fomos pro Monopoly Experience', 880, 70],
      ['Ficamos no shopping', 950, 30],
      ['Voltamos', 980, 0],
      ['Ficamos em casa', 980, 0],
      ['Fiquei mexendo na minha conta do YouTube e meus vídeos', 980, 163],
    ]);
  });
  it('conta da chegada até agora, dita de vários jeitos', () => {
    expect(said('cheguei em casa às 4 e fiquei jogando desde então até agora')[1]).toEqual(['Fiquei jogando', 960, 183]);
    expect(said('voltei pra casa às 5 e estou vendo vídeo desde que cheguei')[1]).toEqual(['Fiquei vendo vídeo', 1020, 123]);
    expect(said('fui na casa da minha avó das 3 às 6 e voltei pra casa, desde a hora que cheguei tô programando')[2]).toEqual(['Fiquei programando', 1080, 63]);
  });
  it('usa a chegada que já está no caderno; sem ela, pergunta a hora', () => {
    const s = 'fiquei jogando desde que cheguei em casa até agora';
    expect(said(s)).toEqual([['Fiquei jogando', null, 0]]);
    expect(said(s, [{ key: 'line:a', title: 'Cheguei em casa', date: D, at: 1000, minutes: 0, place: 'sheet' } as unknown as Known])).toEqual([['Fiquei jogando', 1000, 143]]);
  });
  it('"durante isso" não empurra o que vem depois, e "durante a tarde" fica como está', () => {
    expect(said('fui no shopping das 2 às 5 e durante isso eu almocei')).toEqual([['Fui no shopping', 840, 180], ['Almocei', null, 0]]);
    expect(said('li durante 20 minutos')).toEqual([['Li', null, 20]]);
    expect(said('estudei durante a tarde')).toEqual([['Estudei durante a tarde', null, 0]]);
  });
});
