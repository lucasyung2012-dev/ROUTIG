import type { Ask } from '../lesson';

/* Contas inventadas na hora. Cada uma sabe a resposta e mostra os passos quando a pessoa erra. */

export type Rnd = () => number;
type Sum = (r: Rnd) => { q: string; a: string | number; also?: string[]; why: string; wrong?: Array<string | number> };

const int = (r: Rnd, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T,>(r: Rnd, l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
const nz = (r: Rnd, a: number, b: number): number => int(r, a, b) || nz(r, a, b);
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
/** Número no jeito brasileiro: vírgula e sinal de menos de verdade. */
export const br = (n: number) => String(Math.round(n * 1e6) / 1e6).replace('.', ',').replace('-', '−');
const par = (n: number) => (n < 0 ? `(${br(n)})` : br(n));
const term = (n: number, x: string) => `${n < 0 ? '−' : ''}${Math.abs(n) === 1 && x ? '' : br(Math.abs(n))}${x}`;
const plus = (n: number, x = '') => ` ${n < 0 ? '−' : '+'} ${Math.abs(n) === 1 && x ? '' : br(Math.abs(n))}${x}`;
const frac = (n: number, d: number) => {
  const g = gcd(n, d) * (d < 0 ? -1 : 1);
  return d / g === 1 ? br(n / g) : `${br(n / g)}/${d / g}`;
};
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n: number) => `${n < 0 ? '⁻' : ''}${[...String(Math.abs(n))].map((d) => SUP[Number(d)]).join('')}`;
const SUB = '₀₁₂₃₄₅₆₇₈₉';
const sub = (n: number) => [...String(n)].map((d) => SUB[Number(d)]).join('');
const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]] as const;

export const SUMS: Record<string, Sum> = {
  /* ---------- Matemática ---------- */
  sinais(r) {
    const [a, b, c] = [nz(r, -9, 9), nz(r, -9, 9), nz(r, -9, 9)];
    return { q: `${br(a)} − ${par(b)} × ${par(c)} = ?`, a: a - b * c, why: `Primeiro a multiplicação: ${par(b)} × ${par(c)} = ${br(b * c)}. Depois ${br(a)} − ${par(b * c)} = ${br(a - b * c)}.` };
  },
  fracoes(r) {
    const [b, d] = pick(r, [[2, 3], [3, 4], [2, 5], [4, 6], [3, 5], [6, 8], [4, 10], [5, 6]] as const);
    const [a, c, less] = [int(r, 1, b - 1 || 1), int(r, 1, d - 1), r() < 0.4];
    const m = (b * d) / gcd(b, d);
    const [x, y] = [(a * m) / b, (c * m) / d];
    const n = less ? x - y : x + y;
    if (!n) return SUMS.fracoes!(r);
    const s = less ? '−' : '+';
    return { q: `${a}/${b} ${s} ${c}/${d} = ? (o mais simples)`, a: frac(n, m), why: `Mesmo denominador: ${m}. Fica ${x}/${m} ${s} ${y}/${m} = ${br(n)}/${m}${frac(n, m) === `${br(n)}/${m}` ? '' : ` = ${frac(n, m)}`}.` };
  },
  porcento(r) {
    const p = pick(r, [5, 10, 12, 15, 20, 25, 30, 35, 40, 60, 75]);
    const v = int(r, 2, 20) * 20;
    const up = r() < 0.4;
    const part = (v * p) / 100;
    return up ? { q: `Um tênis de R$ ${v} ficou ${p}% mais barato. Qual o novo preço em reais?`, a: v - part, why: `${p}% de ${v} é ${br(part)}. ${v} − ${br(part)} = ${br(v - part)}. Direto: ${v} × ${br(1 - p / 100)}.` } : { q: `Quanto é ${p}% de ${v}?`, a: part, why: `${p}% é ${br(p / 100)}. ${br(p / 100)} × ${v} = ${br(part)}.` };
  },
  regra3(r) {
    const [k, a, m] = [int(r, 2, 9), int(r, 2, 8), int(r, 2, 7)];
    const [x, y] = pick(r, [['cadernos', 'reais'], ['litros', 'reais'], ['ingressos', 'reais'], ['horas', 'páginas']] as const);
    return r() < 0.65
      ? { q: `${a} ${x} dão ${a * k} ${y}. Quantos ${y === 'páginas' ? 'páginas' : 'reais'} dão ${a * m} ${x}?`.replace('Quantos páginas', 'Quantas páginas'), a: a * m * k, why: `Direta: aumenta um, aumenta o outro. ${a} virou ${a * m} (× ${m}), então ${a * k} × ${m} = ${a * m * k}.` }
      : { q: `${a * m} pessoas pintam um muro em ${k} horas. No mesmo ritmo, em quantas horas ${a} pessoas pintam?`, a: k * m, why: `Inversa: menos gente, mais tempo. São ${m} vezes menos pessoas, então ${k} × ${m} = ${k * m} horas.` };
  },
  potencias(r) {
    const b = pick(r, [2, 3, 5, 10]);
    const [m, n] = [int(r, 2, 6), int(r, 2, 5)];
    const k = int(r, 0, 3);
    if (k === 0) return { q: `${b}${sup(m)} × ${b}${sup(n)} = ${b} elevado a quanto?`, a: m + n, why: `Mesma base multiplicando: soma os expoentes. ${m} + ${n} = ${m + n}.` };
    if (k === 1) return { q: `${b}${sup(m)} ÷ ${b}${sup(n)} = ${b} elevado a quanto?`, a: m - n, why: `Mesma base dividindo: subtrai os expoentes. ${m} − ${n} = ${br(m - n)}.` };
    if (k === 2) return { q: `(${b}${sup(m)})${sup(n)} = ${b} elevado a quanto?`, a: m * n, why: `Potência de potência: multiplica. ${m} × ${n} = ${m * n}.` };
    const e = int(r, 1, 3);
    return { q: `${b}${sup(-e)} = ? (em fração)`, a: `1/${b ** e}`, why: `Expoente negativo vira a fração: 1/${b}${e > 1 ? sup(e) : ''} = 1/${b ** e}.` };
  },
  cientifica(r) {
    const a = int(r, 11, 99) / 10;
    const e = int(r, 3, 7);
    if (Number.isInteger(a)) return SUMS.cientifica!(r);
    const big = r() < 0.5;
    const n = big ? Math.round(a * 10 ** e).toLocaleString('pt-BR') : `0,${'0'.repeat(e - 1)}${Math.round(a * 10)}`;
    return { q: `${n} = ${br(a)} × 10 elevado a quanto?`, a: big ? e : -e, why: `A vírgula anda ${e} casas para a ${big ? 'esquerda: expoente positivo' : 'direita: expoente negativo'}.` };
  },
  raizes(r) {
    const [a, b] = [int(r, 2, 7), pick(r, [2, 3, 5, 6, 7])];
    return { q: `√${a * a * b} = ?√${b}. Que número vai na frente?`, a, why: `${a * a * b} = ${a * a} × ${b}. A raiz de ${a * a} é ${a} e sai da raiz.` };
  },
  equacao1(r) {
    const [x, a, c] = [nz(r, -9, 9), int(r, 3, 9), int(r, 1, 2)];
    const b = nz(r, -12, 12);
    const d = a * x + b - c * x;
    return { q: `${a}x${plus(b)} = ${term(c, 'x')}${d ? plus(d) : ''}. Quanto é x?`, a: x, why: `x de um lado, número do outro: ${a - c}x = ${br(d - b)}. Divide por ${a - c}: x = ${br(x)}.` };
  },
  inequacao(r) {
    const [x, a] = [int(r, -6, 8), nz(r, -5, 5)];
    if (Math.abs(a) < 2) return SUMS.inequacao!(r);
    const b = int(r, 1, 9);
    const right = a > 0 ? 'x > ' : 'x < ';
    return { q: `${term(a, 'x')}${plus(b)} > ${br(a * x + b)}. Qual é a solução?`, a: right + br(x), wrong: [(a > 0 ? 'x < ' : 'x > ') + br(x), right + br(-x || x + 1), (a > 0 ? 'x < ' : 'x > ') + br(x + b)], why: `${term(a, 'x')} > ${br(a * x)}. ${a < 0 ? `Dividir por ${br(a)}, que é negativo, vira o sinal` : `Divide por ${a} e o sinal fica`}: ${right}${br(x)}.` };
  },
  sistema(r) {
    const [x, y] = [int(r, 1, 12), int(r, 1, 12)];
    const [a, b] = [int(r, 2, 4), int(r, 1, 3)];
    if (a === b) return SUMS.sistema!(r);
    return { q: `x + y = ${x + y}\n${a}x + ${b === 1 ? '' : b}y = ${a * x + b * y}\nQuanto é x?`, a: x, why: `y = ${x + y} − x. Troca na segunda: ${a}x + ${b}(${x + y} − x) = ${a * x + b * y}, então ${br(a - b)}x = ${br((a - b) * x)} e x = ${x}.` };
  },
  notaveis(r) {
    const [a, b] = [int(r, 1, 5), int(r, 2, 9)];
    const k = int(r, 0, 2);
    const A = a === 1 ? 'x' : `${a}x`;
    const A2 = a === 1 ? 'x²' : `${a * a}x²`;
    if (k === 2) return { q: `(${A} + ${b})(${A} − ${b}) = ?`, a: `${A2} − ${b * b}`, wrong: [`${A2} + ${b * b}`, `${A2} − ${2 * a * b}x + ${b * b}`, `${A2} − ${2 * b}`], why: `Soma vezes diferença: o primeiro ao quadrado menos o segundo ao quadrado.` };
    const s = k ? '−' : '+';
    return { q: `(${A} ${s} ${b})² = ?`, a: `${A2} ${s} ${2 * a * b}x + ${b * b}`, wrong: [`${A2} ${s} ${b * b}`, `${A2} ${s} ${a * b}x + ${b * b}`, `${A2} ${k ? '+' : '−'} ${2 * a * b}x + ${b * b}`], why: `Primeiro ao quadrado, ${k ? 'menos' : 'mais'} duas vezes os dois (2 · ${A} · ${b} = ${2 * a * b}x), mais o segundo ao quadrado. O termo do meio é o que mais se esquece.` };
  },
  equacao2(r) {
    const [p, q] = [nz(r, -7, 7), nz(r, -7, 7)];
    if (p >= q || p + q === 0) return SUMS.equacao2!(r);
    const [b, c] = [-(p + q), p * q];
    return { q: `x²${plus(b, 'x')}${plus(c)} = 0. Quais são as raízes?`, a: `${br(p)} e ${br(q)}`, wrong: [`${br(-p)} e ${br(-q)}`, `${br(p)} e ${br(-q)}`, `${br(p + 1)} e ${br(q + 1)}`], why: `Δ = ${par(b)}² − 4·1·${par(c)} = ${b * b - 4 * c}, e √Δ = ${q - p}. x = (${br(-b)} ± ${q - p})/2, que dá ${br(p)} e ${br(q)}. Confere: soma ${br(p + q)} e produto ${br(c)}.` };
  },
  conjuntos(r) {
    const [so1, so2, both, none] = [int(r, 3, 15), int(r, 3, 15), int(r, 2, 9), int(r, 0, 8)];
    return { q: `Numa turma, ${so1 + both} jogam futebol, ${so2 + both} jogam vôlei, ${both} jogam os dois e ${none} não jogam nada. Quantos alunos são?`, a: so1 + so2 + both + none, why: `Os ${both} dos dois foram contados duas vezes: ${so1 + both} + ${so2 + both} − ${both} = ${so1 + so2 + both}. Mais os ${none} de fora: ${so1 + so2 + both + none}.` };
  },
  funcao1(r) {
    const [a, b, x] = [nz(r, -5, 6), nz(r, -9, 9), nz(r, -4, 6)];
    if (r() < 0.5) return { q: `f(x) = ${term(a, 'x')}${plus(b)}. Quanto é f(${br(x)})?`, a: a * x + b, why: `Troca x por ${br(x)}: ${br(a)} · ${par(x)}${plus(b)} = ${br(a * x + b)}.` };
    const x2 = x + int(r, 1, 4);
    return { q: `Uma reta passa por (${br(x)}, ${br(a * x + b)}) e (${br(x2)}, ${br(a * x2 + b)}). Qual é o coeficiente angular?`, a, why: `Quanto y mudou dividido por quanto x mudou: ${br(a * (x2 - x))} ÷ ${x2 - x} = ${br(a)}.` };
  },
  funcao2(r) {
    const [h, k, a] = [nz(r, -5, 5), int(r, -9, 9), pick(r, [1, 1, 2, -1])];
    const [b, c] = [-2 * a * h, a * h * h + k];
    const top = r() < 0.5;
    return { q: `f(x) = ${term(a, 'x²')}${plus(b, 'x')}${c ? plus(c) : ''}. Qual é o ${top ? 'x' : 'y'} do vértice?`, a: top ? h : k, why: `x do vértice = −b/2a = ${br(-b)}/${br(2 * a)} = ${br(h)}. O y é f(${br(h)}) = ${br(k)}.` };
  },
  modulo(r) {
    const [a, b] = [nz(r, -8, 8), int(r, 1, 9)];
    const [p, q] = [-b - a, b - a];
    return { q: `|x${plus(a)}| = ${b}. Quais são os valores de x?`, a: `${br(p)} e ${br(q)}`, wrong: [`só ${br(q)}`, `${br(-q)} e ${br(q === 0 ? 1 : q)}`, `${br(p + 1)} e ${br(q + 1)}`].filter((x) => x !== `${br(p)} e ${br(q)}`), why: `O que está dentro pode ser ${b} ou −${b}: x = ${br(q)} ou x = ${br(p)}.` };
  },
  exponencial(r) {
    const b = pick(r, [2, 3, 5]);
    const e = int(r, 2, b === 2 ? 7 : 4);
    const c = int(r, -2, 3);
    return { q: `${b}^(x${c ? plus(c).replace(/ /g, ' ') : ''}) = ${b ** e}. Quanto é x?`, a: e - c, why: `${b ** e} = ${b}${sup(e)}. Bases iguais, expoentes iguais: x${c ? plus(c) : ''} = ${e}, então x = ${br(e - c)}.` };
  },
  logaritmo(r) {
    const b = pick(r, [2, 3, 5, 10]);
    const e = int(r, 1, b === 2 ? 7 : 4);
    if (r() < 0.6) return { q: `log${sub(b)} ${b ** e} = ?`, a: e, why: `A pergunta é: ${b} elevado a quanto dá ${b ** e}? ${b}${sup(e)} = ${b ** e}.` };
    const [m, n] = [int(r, 2, 6), int(r, 2, 6)];
    return { q: `log A = ${m} e log B = ${n}. Quanto é log (A · B)?`, a: m + n, why: `Log de produto vira soma: ${m} + ${n} = ${m + n}.` };
  },
  pa(r) {
    const [a, d, n] = [int(r, -5, 12), nz(r, -4, 8), int(r, 8, 30)];
    if (r() < 0.6) return { q: `PA: ${[0, 1, 2].map((i) => br(a + i * d)).join(', ')}… Qual é o ${n}º termo?`, a: a + (n - 1) * d, why: `Razão ${br(d)}. a${sub(n)} = ${br(a)} + ${n - 1} · ${par(d)} = ${br(a + (n - 1) * d)}. São ${n - 1} saltos, e não ${n}.` };
    const m = n % 2 ? n + 1 : n;
    const last = a + (m - 1) * d;
    return { q: `Soma dos ${m} primeiros termos da PA ${[0, 1, 2].map((i) => br(a + i * d)).join(', ')}…`, a: ((a + last) * m) / 2, why: `O último é ${br(last)}. Soma = (${br(a)} + ${par(last)}) · ${m} / 2 = ${br(((a + last) * m) / 2)}.` };
  },
  pg(r) {
    const [a, q, n] = [int(r, 1, 5), pick(r, [2, 3, -2]), int(r, 5, 7)];
    return { q: `PG: ${[0, 1, 2].map((i) => br(a * q ** i)).join(', ')}… Qual é o ${n}º termo?`, a: a * q ** (n - 1), why: `Razão ${br(q)}. a${sub(n)} = ${a} · ${par(q)}${sup(n - 1)} = ${br(a * q ** (n - 1))}.` };
  },
  juros(r) {
    const c = int(r, 2, 20) * 100;
    if (r() < 0.5) {
      const [i, t] = [int(r, 1, 6), int(r, 2, 12)];
      return { q: `R$ ${c} a juros simples de ${i}% ao mês, por ${t} meses. Quanto rende de juros, em reais?`, a: (c * i * t) / 100, why: `J = C · i · t = ${c} · ${br(i / 100)} · ${t} = ${br((c * i * t) / 100)}.` };
    }
    const i = pick(r, [10, 20]);
    return { q: `R$ ${c} a juros compostos de ${i}% ao ano, por 2 anos. Qual o valor final, em reais?`, a: c * (1 + i / 100) ** 2, why: `Multiplica por ${br(1 + i / 100)} a cada ano: ${c} · ${br(1 + i / 100)}² = ${br(c * (1 + i / 100) ** 2)}.` };
  },
  pitagoras(r) {
    const [a, b, c] = pick(r, TRIPLES);
    const k = int(r, 1, 3);
    return r() < 0.5 ? { q: `Triângulo retângulo com catetos ${a * k} e ${b * k}. Quanto mede a hipotenusa?`, a: c * k, why: `${a * k}² + ${b * k}² = ${(c * k) ** 2}. A raiz é ${c * k}.` } : { q: `Triângulo retângulo com hipotenusa ${c * k} e um cateto ${a * k}. Quanto mede o outro cateto?`, a: b * k, why: `${c * k}² − ${a * k}² = ${(b * k) ** 2}. A raiz é ${b * k}. A hipotenusa é sempre a maior.` };
  },
  trigonometria(r) {
    const [a, b, c] = pick(r, TRIPLES);
    const k = pick(r, ['seno', 'cosseno', 'tangente'] as const);
    const v = { seno: [a, c], cosseno: [b, c], tangente: [a, b] }[k] as [number, number];
    return { q: `Num triângulo retângulo, o cateto oposto a α mede ${a}, o adjacente ${b} e a hipotenusa ${c}. Qual é o ${k} de α?`.replace('o tangente', 'a tangente'), a: `${v[0]}/${v[1]}`, why: `${{ seno: 'Seno = oposto/hipotenusa', cosseno: 'Cosseno = adjacente/hipotenusa', tangente: 'Tangente = oposto/adjacente' }[k]} = ${v[0]}/${v[1]}.` };
  },
  areas(r) {
    const [a, b, h] = [int(r, 3, 12), int(r, 3, 12), int(r, 1, 6) * 2];
    const k = int(r, 0, 2);
    if (k === 0) return { q: `Área de um triângulo de base ${a} cm e altura ${h} cm, em cm²:`, a: (a * h) / 2, why: `Base vezes altura, dividido por 2: ${a} · ${h} / 2 = ${(a * h) / 2}.` };
    if (k === 1) return { q: `Área de um trapézio de bases ${a} cm e ${b} cm e altura ${h} cm, em cm²:`, a: ((a + b) * h) / 2, why: `Soma das bases vezes altura, dividido por 2: (${a} + ${b}) · ${h} / 2 = ${((a + b) * h) / 2}.` };
    return { q: `Área de um círculo de raio ${a} cm é quantas vezes π, em cm²?`, a: a * a, why: `πr² = π · ${a}² = ${a * a}π.` };
  },
  medias(r) {
    const l = Array.from({ length: 5 }, () => int(r, 2, 10));
    const s = l.reduce((x, y) => x + y, 0);
    const o = [...l].sort((x, y) => x - y);
    return r() < 0.5 ? { q: `Notas: ${l.join(', ')}. Qual é a média?`, a: s / 5, why: `Soma ${s}, dividida por 5: ${br(s / 5)}.` } : { q: `Notas: ${l.join(', ')}. Qual é a mediana?`, a: o[2]!, why: `Em ordem: ${o.join(', ')}. A do meio é ${o[2]}.` };
  },

  /* ---------- Física ---------- */
  velmedia(r) {
    const [v, t] = [int(r, 4, 12) * 10, pick(r, [2, 3, 4, 5, 0.5, 1.5])];
    return r() < 0.6 ? { q: `Um carro anda ${br(v * t)} km em ${br(t)} h. Qual a velocidade média, em km/h?`, a: v, why: `Distância dividida por tempo: ${br(v * t)} ÷ ${br(t)} = ${v} km/h.` } : { q: `A ${v} km/h, quantas horas leva para andar ${br(v * t)} km?`, a: t, why: `Tempo = distância ÷ velocidade = ${br(v * t)} ÷ ${v} = ${br(t)} h.` };
  },
  kmh(r) {
    const m = int(r, 2, 12) * 5;
    return r() < 0.5 ? { q: `${br(m * 3.6)} km/h são quantos m/s?`, a: m, why: `De km/h para m/s divide por 3,6: ${br(m * 3.6)} ÷ 3,6 = ${m}.` } : { q: `${m} m/s são quantos km/h?`, a: m * 3.6, why: `De m/s para km/h multiplica por 3,6: ${m} × 3,6 = ${br(m * 3.6)}.` };
  },
  mu(r) {
    const [s, v, t] = [int(r, -5, 10) * 10, nz(r, -8, 12), int(r, 2, 12)];
    return { q: `s = ${br(s)}${plus(v)}t (em metros e segundos). Onde o objeto está em t = ${t} s?`, a: s + v * t, why: `${br(s)}${plus(v)} · ${t} = ${br(s + v * t)} m.` };
  },
  muv(r) {
    const [v0, a, t] = [int(r, 0, 10) * 2, nz(r, -3, 6), int(r, 2, 8)];
    if (v0 + a * t < 0) return SUMS.muv!(r);
    return r() < 0.5 ? { q: `Um corpo a ${v0} m/s tem aceleração de ${br(a)} m/s². Qual a velocidade depois de ${t} s, em m/s?`, a: v0 + a * t, why: `v = v₀ + at = ${v0} + ${par(a)} · ${t} = ${br(v0 + a * t)} m/s.` } : { q: `Um corpo a ${v0} m/s tem aceleração de ${br(a)} m/s². Quantos metros anda em ${t} s?`, a: v0 * t + (a * t * t) / 2, why: `Δs = v₀t + at²/2 = ${v0} · ${t} + ${par(a)} · ${t * t}/2 = ${br(v0 * t + (a * t * t) / 2)} m.` };
  },
  torricelli(r) {
    const [v0, a, d] = [int(r, 0, 10), int(r, 1, 6), int(r, 2, 60)];
    const v = Math.sqrt(v0 * v0 + 2 * a * d);
    if (!Number.isInteger(v)) return SUMS.torricelli!(r);
    return { q: `Um carro a ${v0} m/s acelera a ${a} m/s² por ${d} m. Qual a velocidade final, em m/s?`, a: v, why: `Sem tempo, use Torricelli: v² = v₀² + 2aΔs = ${v0 * v0} + 2 · ${a} · ${d} = ${v * v}. v = ${v}.` };
  },
  queda(r) {
    const t = int(r, 1, 6);
    return r() < 0.5 ? { q: `Uma pedra cai do repouso por ${t} s (g = 10 m/s², sem ar). Quantos metros caiu?`, a: 5 * t * t, why: `h = gt²/2 = 10 · ${t * t}/2 = ${5 * t * t} m.` } : { q: `Uma pedra cai do repouso por ${t} s (g = 10 m/s², sem ar). Com que velocidade está, em m/s?`, a: 10 * t, why: `v = gt = 10 · ${t} = ${10 * t} m/s.` };
  },
  newton(r) {
    const [m, a, f] = [int(r, 2, 12), int(r, 1, 8), int(r, 1, 6) * 2];
    return r() < 0.5 ? { q: `Força resultante sobre ${m} kg que aceleram a ${a} m/s², em newtons:`, a: m * a, why: `F = ma = ${m} · ${a} = ${m * a} N.` } : { q: `Uma caixa de ${m} kg é puxada com ${m * a + f} N e o atrito é ${f} N. Qual a aceleração, em m/s²?`, a, why: `Força resultante: ${m * a + f} − ${f} = ${m * a} N. a = ${m * a} ÷ ${m} = ${a} m/s².` };
  },
  peso(r) {
    const [m, g, n] = [int(r, 2, 12) * 5, ...pick(r, [[10, 'Terra'], [1.6, 'Lua'], [4, 'Marte']] as const)];
    return { q: `Qual o peso de ${m} kg ${n === 'Marte' ? 'em' : 'na'} ${n} (g = ${br(g)} m/s²), em newtons?`, a: m * g, why: `P = mg = ${m} · ${br(g)} = ${br(m * g)} N. A massa não muda, o peso sim.` };
  },
  energia(r) {
    const [m, v, h] = [int(r, 1, 10) * 2, int(r, 1, 10), int(r, 1, 20)];
    const k = int(r, 0, 2);
    if (k === 0) return { q: `Energia cinética de ${m} kg a ${v} m/s, em joules:`, a: (m * v * v) / 2, why: `mv²/2 = ${m} · ${v * v}/2 = ${(m * v * v) / 2} J. Só a velocidade vai ao quadrado.` };
    if (k === 1) return { q: `Energia potencial de ${m} kg a ${h} m de altura (g = 10), em joules:`, a: m * 10 * h, why: `mgh = ${m} · 10 · ${h} = ${m * 10 * h} J.` };
    const w = int(r, 1, 6) * 10;
    return { q: `Um objeto cai do repouso de ${(w * w) / 20} m (g = 10, sem ar). Com que velocidade chega ao chão, em m/s?`, a: w, why: `mgh vira mv²/2: v² = 2gh = 20 · ${(w * w) / 20} = ${w * w}. v = ${w} m/s. A massa se cancela.` };
  },
  trabalho(r) {
    const [f, d, t] = [int(r, 2, 20) * 5, int(r, 2, 12), pick(r, [2, 5, 10])];
    return r() < 0.5 ? { q: `Uma força de ${f} N empurra uma caixa por ${d} m, no mesmo sentido. Qual o trabalho, em joules?`, a: f * d, why: `Trabalho = força × distância = ${f} · ${d} = ${f * d} J.` } : { q: `Uma máquina faz ${f * d} J em ${t} s. Qual a potência, em watts?`, a: (f * d) / t, why: `Potência = trabalho ÷ tempo = ${f * d} ÷ ${t} = ${br((f * d) / t)} W.` };
  },

  /* ---------- Química ---------- */
  densidade(r) {
    const [d, v] = [pick(r, [0.8, 1.2, 2.5, 2.7, 7.8, 8.9]), int(r, 2, 20) * 5];
    return r() < 0.5 ? { q: `Um corpo de ${br(d * v)} g ocupa ${v} cm³. Qual a densidade, em g/cm³?`, a: d, why: `d = m/V = ${br(d * v)} ÷ ${v} = ${br(d)}.` } : { q: `Densidade ${br(d)} g/cm³ e volume ${v} cm³. Qual a massa, em gramas?`, a: d * v, why: `m = d · V = ${br(d)} · ${v} = ${br(d * v)} g.` };
  },
  atomo(r) {
    const [n, z, a, c] = pick(r, [['Na', 11, 23, 1], ['Mg', 12, 24, 2], ['Al', 13, 27, 3], ['Cl', 17, 35, -1], ['O', 8, 16, -2], ['K', 19, 39, 1], ['Ca', 20, 40, 2], ['S', 16, 32, -2], ['F', 9, 19, -1]] as const);
    if (r() < 0.45) return { q: `${n} tem Z = ${z} e A = ${a}. Quantos nêutrons?`, a: a - z, why: `Nêutrons = A − Z = ${a} − ${z} = ${a - z}.` };
    const sign = `${Math.abs(c) > 1 ? sup(Math.abs(c)) : ''}${c > 0 ? '⁺' : '⁻'}`;
    return { q: `${n} tem Z = ${z}. Quantos elétrons tem o íon ${n}${sign}?`, a: z - c, why: `Neutro teria ${z}. Carga ${c > 0 ? `+${c}: perdeu ${c}` : `${br(c)}: ganhou ${-c}`}. Fica ${z - c}.` };
  },
  massamolar(r) {
    const [f, m, w] = pick(r, [['H₂O', 18, '2 · 1 + 16'], ['CO₂', 44, '12 + 2 · 16'], ['NaCl', 58.5, '23 + 35,5'], ['CH₄', 16, '12 + 4 · 1'], ['NH₃', 17, '14 + 3 · 1'], ['CaCO₃', 100, '40 + 12 + 3 · 16'], ['H₂SO₄', 98, '2 · 1 + 32 + 4 · 16'], ['C₆H₁₂O₆', 180, '6 · 12 + 12 · 1 + 6 · 16'], ['NaOH', 40, '23 + 16 + 1'], ['O₂', 32, '2 · 16']] as const);
    return { q: `Massa molar de ${f}, em g/mol?\n(H 1, C 12, N 14, O 16, Na 23, S 32, Cl 35,5, Ca 40)`, a: m, why: `${w} = ${br(m)} g/mol.` };
  },
  mols(r) {
    const [f, m] = pick(r, [['H₂O', 18], ['CO₂', 44], ['CH₄', 16], ['NaOH', 40], ['CaCO₃', 100], ['O₂', 32]] as const);
    const n = pick(r, [0.5, 2, 3, 4, 5, 2.5]);
    return r() < 0.5 ? { q: `Quantos mols há em ${br(m * n)} g de ${f} (${m} g/mol)?`, a: n, why: `n = massa ÷ massa molar = ${br(m * n)} ÷ ${m} = ${br(n)} mol.` } : { q: `Qual a massa de ${br(n)} mol de ${f} (${m} g/mol), em gramas?`, a: m * n, why: `massa = n · massa molar = ${br(n)} · ${m} = ${br(m * n)} g.` };
  },
  balanceio(r) {
    const [e, a, w] = pick(r, [
      ['H₂ + O₂ → H₂O', '2, 1, 2', ['1, 1, 1', '2, 2, 2', '1, 2, 2']],
      ['N₂ + H₂ → NH₃', '1, 3, 2', ['1, 2, 2', '2, 3, 1', '1, 1, 2']],
      ['CH₄ + O₂ → CO₂ + H₂O', '1, 2, 1, 2', ['1, 1, 1, 1', '1, 2, 1, 1', '2, 2, 1, 2']],
      ['Fe + O₂ → Fe₂O₃', '4, 3, 2', ['2, 3, 1', '2, 2, 1', '4, 2, 3']],
      ['Al + HCl → AlCl₃ + H₂', '2, 6, 2, 3', ['1, 3, 1, 3', '2, 3, 2, 3', '1, 6, 1, 3']],
      ['Na + Cl₂ → NaCl', '2, 1, 2', ['1, 1, 1', '1, 2, 1', '2, 2, 1']],
      ['C₃H₈ + O₂ → CO₂ + H₂O', '1, 5, 3, 4', ['1, 3, 3, 4', '1, 5, 3, 8', '2, 5, 3, 4']],
      ['KClO₃ → KCl + O₂', '2, 2, 3', ['1, 1, 3', '2, 2, 1', '1, 1, 1']],
    ] as const);
    return { q: `${e}\nQuais números equilibram a equação, na ordem?`, a, wrong: [...w], why: `Com ${a}, cada elemento aparece igual dos dois lados. Só os números da frente mudam, nunca os pequenos de baixo.` };
  },
  concentracao(r) {
    const [c, v] = [int(r, 2, 20) * 5, pick(r, [0.5, 2, 3, 0.2])];
    return { q: `${br(c * v)} g de sal em ${br(v)} L de solução. Qual a concentração, em g/L?`, a: c, why: `C = massa ÷ volume = ${br(c * v)} ÷ ${br(v)} = ${c} g/L.` };
  },
  kelvin(r) {
    const c = int(r, -10, 40) * 5;
    return r() < 0.5 ? { q: `${br(c)} °C são quantos kelvins? (use 273)`, a: c + 273, why: `K = °C + 273 = ${br(c)} + 273 = ${c + 273}.` } : { q: `${br(c * 1.8 + 32)} °F são quantos °C?`, a: c, why: `°C = (°F − 32) ÷ 1,8 = ${br(c * 1.8)} ÷ 1,8 = ${br(c)}.` };
  },
};

/** Mesma semente, mesma conta: a tela não muda sozinha. */
export function seeded(seed: string): Rnd {
  let h = 1779033703;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 3432918353);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function makeSum(name: string, seed: string): Ask {
  const x = SUMS[name]!(seeded(`${name}${seed}`));
  const id = `@${name}:${seed}`.slice(0, 60);
  const a = typeof x.a === 'number' ? br(x.a) : x.a;
  if (x.wrong) return { id, kind: 'choice', q: x.q, options: [a, ...new Set(x.wrong.map((w) => (typeof w === 'number' ? br(w) : w)).filter((w) => w !== a))], answer: 0, why: x.why };
  return { id, kind: 'blank', q: x.q, answer: a, ...(x.also ? { also: x.also } : {}), why: x.why };
}
