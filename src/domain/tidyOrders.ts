import { flat, swap } from './swap';

/*
 * Pedidos falados do jeito que saem ("dá pra mudar o treino pras 7?", "apaga o inglês, vou no dentista às 4").
 * Cada pedido vira uma linha, e o que não é pedido fica fora do nome dele.
 */
const DAY = '(?:hoje|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?';
const DROP = '(?:apaga|cancela|desmarca|remove|tira|exclui)';
const MOVE = '(?:muda|adia|passa|empurra|adianta|remarca|antecipa|atrasa)';
const THING = '(?:[oa]s?|meu|minha)';
const PAST = '(?:fui|fiz|vi|li|comi|sai|tirei|joguei|estudei|assisti|tive|toquei|almocei|jantei|treinei|dormi|acordei|cheguei|voltei|comprei|gastei|paguei|recebi|perdi|briguei|terminei|consegui|tomei|passei|fiquei)';
const FEEL = '(?:feliz|triste|cansad[oa]|animad[oa]|ansios[oa]|nervos[oa]|bravo|brava|irritad[oa]|calm[oa]|doente|chatead[oa]|com sono|com raiva|bem|mal)';
const PLACE = '(?:n[oa]s?|ao|a|pr[oa]|para|pra|pro)';

/** Quebra na posição do espaço (ou da vírgula) achado. */
const cutAt = (s: string, re: RegExp) => swap(s, re, () => '\n');

export function tidyOrders(input: string): string {
  // "Se chover, não vou na academia" é uma condição, e não um pedido.
  if (/(?:^|[,.] ?|\be )(?:se|caso|quando) (?!eu nao me engano)/.test(flat(input))) return input;
  let s = input;
  // Jeito educado em volta do pedido.
  s = swap(s, new RegExp(`^(?:(?:por favor|entao|ai|tipo|o|oi|opa|ah|e|bom|olha),? )*(?:(?:da (?:pra|para)|voce (?:pode|consegue)|voce poderia|pode|poderia|queria|quero|preciso|tem como)(?: (?:que voce|voce))? )?(muda|adia|apaga|cancela|desmarca|remarca|adianta|empurra|antecipa)r? (?=${THING} )`), (m, own) => (flat(own).startsWith(m[1]!) || (/^(?:muda|adia|remarca|adianta|empurra|antecipa)$/.test(m[1]!) && !/ (?:pr[ao]s?|para|em|\d)/.test(flat(s))) ? null : `${m[1]} `));
  s = swap(s, new RegExp(`^((?:${DROP}|${MOVE}) .+?),? (?:ta(?: bom)?|ai|por favor|ok|beleza|valeu|obrigad[oa]|pra mim|ne)[?!.]?$`), (m, own) => own.slice(0, m[1]!.length));
  s = swap(s, new RegExp(`^(${MOVE} ${THING} [a-z]+) (?:ai|tipo) (?=(?:pr|para))`), (m, own) => `${own.slice(0, m[1]!.length)} `);
  s = swap(s, new RegExp(`^(${DROP} ${THING} [a-z]+(?: [a-z]+)?|nao vou (?:mais )?${PLACE} [a-z]+),? que (?:eu )?(?:to|estou|tou) `), (m, own) => `${own.slice(0, m[1]!.length)}\ntô `);
  s = swap(s, /^nao vou (?:mais )?n([oa]) ([a-z]+) as \S+,? (?:e )?(?:sim )?vou as (\d\S*)$/, (m, own) => `muda ${m[1]} ${own.slice(flat(own).indexOf(` ${m[2]!} as `) + 1).split(' ')[0]} pras ${m[3]}`);
  // Notícia de mudança.
  s = swap(s, new RegExp(`^(?:${THING} )?([a-z]+(?: (?!foi\\b)[a-z]+)?) (?:foi )?cancelad[oa](?: (${DAY}))?$`), (m, own) => (/^(?:foi|esta|ta)$/.test(m[1]!) ? null : `cancela ${own.slice(flat(own).indexOf(m[1]!), flat(own).indexOf(m[1]!) + m[1]!.length)}${m[2] ? ` ${m[2]}` : ''}`));
  s = swap(s, new RegExp(`^(?:${THING} [a-z]+ )?(?:cancelou|cancelaram) (?=${THING} [a-z])`), () => 'cancela ');
  s = swap(s, new RegExp(`^(?:${THING} [a-z]+ )?(?:mudou|mudaram|remarcou|remarcaram|remarquei|adiou|adiaram) (?=${THING} [a-z][^,.]* (?:pr[aoe]s?|para)\\b)`), () => 'muda ');
  s = swap(s, new RegExp(`^(?!${THING} )([a-z]+(?: de [a-z]+)?) (?:mudou|passou|foi) (?=(?:pr[ao]s?|para)\\b)`), (m, own) => (/^(?:eu|ele|ela|ai|e|hoje|ontem|gente)$/.test(m[1]!) ? null : `muda o ${own.slice(0, m[1]!.length)} `));
  s = swap(s, new RegExp(`^(?:tenho|tinha|tem) ((?:(?!mas\\b)[a-z]+ ?){1,4}?) ?(?:as \\S+ )?(?:(${DAY}) )?mas (?:nao vou(?: mais)?|cancelaram|foi cancelad[oa]|nao vai (?:mais )?ter|nao quero ir)$`), (m, own) => `cancela ${own.slice(flat(own).indexOf(m[1]!), flat(own).indexOf(m[1]!) + m[1]!.length).trim()}${m[2] ? ` ${m[2]}` : ''}`);
  s = swap(s, /^desisti d[eoa] (?:ir )?/, () => 'não vou ');
  s = swap(s, new RegExp(`^deixa (${THING} [^,.]+?) (?=(?:pra|para) (?:amanha|${DAY}|depois de amanha|semana que vem)$)`), (m, own) => `muda ${own.slice(6, 6 + m[1]!.length)} `);
  s = swap(s, /^(?:pode |ja )?(?:marcar?|coloca|bota|poe) (?:ai )?(?:como (?:feit[oa]|concluid[oa]) |que (?:eu )?(?:ja )?fiz )/, () => 'fiz ');
  s = swap(s, new RegExp(`^marquei (?!(?:um |uma |o |a |\\d+ )?(?:gol|gols|ponto|pontos|cesta|cestas|falta|encontro com sucesso)\\b)(?=[a-z][^,.]* (?:n[ao] )?(?:amanha|${DAY}|dia \\d{1,2})\\b)`), () => '');
  // "Empurra o jantar pra 21h" diz a hora nova, e não quanto adiar.
  s = swap(s, new RegExp(`\\b(?:empurra|adianta|antecipa|atrasa|adia)r? (?=(?:${THING} )[^,.;\\n]+? (?:pr[ao]s?|para(?: as)?) (?:as )?\\d{1,2}(?:h|:|\\b(?! ?min| ?hora| ?dia)))`), () => 'muda ');
  s = swap(s, new RegExp(`\\b(muda ${THING} [a-z]+(?: [a-z]+)?) das? \\S+ (?:as|ate) \\S+ (?:pr[ao]s?|para|pra)(?: as| das)? (\\d{1,2}\\S*) (?:as|ate) (\\d{1,2}\\S*)`), (m, own) => `${own.slice(0, m[1]!.length)} pras ${m[2]} até ${m[3]}`);
  s = swap(s, new RegExp(`\\b(muda ${THING} [a-z]+(?: [a-z]+)? pr[ao]s?) (\\S+),? (?:nao|digo|quer dizer),? pr[ao]s? (?=\\S+)`), (m, own) => `${own.slice(0, m[1]!.length)} `);
  // "É às 5, não às 4" e "não é às 4, é às 5".
  s = swap(s, /^(?:na verdade )?([oa] [a-z]+(?: [a-z]+)?) e as (\S+?),? (?:e )?nao (?:e )?as \S+$/, (m, own) => `na verdade ${own.slice(flat(own).indexOf(m[1]!), flat(own).indexOf(m[1]!) + m[1]!.length)} é às ${m[2]}`);
  s = swap(s, /^(?:na verdade )?([oa] [a-z]+(?: [a-z]+)?) nao e as \S+?,? (?:e )?e as (\S+)$/, (m, own) => `na verdade ${own.slice(flat(own).indexOf(m[1]!), flat(own).indexOf(m[1]!) + m[1]!.length)} é às ${m[2]}`);
  // Tempo de tela e sono só com os nomes.
  s = swap(s, /^celular (\S+ horas?)(?: hoje)?(?:,| e|, e) sono (?:de )?(\S+ horas?)$/, (m) => `fiquei ${m[1]} no celular\ndormi ${m[2]}`);

  // "Amanhã apaga o inglês": o dia é do pedido.
  s = swap(s, new RegExp(`^((?:n[ao] )?${DAY}),? ((?:${DROP}|${MOVE}) ${THING} [^,.;\\n]+)$`), (m, own) => {
    const rest = own.slice(own.length - m[2]!.length);
    return / (?:pr[ao]s?|para) /.test(flat(rest)) ? null : `${rest} ${own.slice(0, m[1]!.length).replace(/^n[ao] /i, '')}`;
  });
  s = swap(s, new RegExp(`^(${DROP}) (${THING} [a-z]+ de ${DAY}) e (?=${THING} [a-z]+(?: de ${DAY})?$)`), (m, own) => `${own.slice(0, own.length - 3)}\n${m[1]} `);
  // "Amanhã tenho médico, então não vou pra escola": o "não vou" é do mesmo dia.
  const day = new RegExp(`^(?:n[ao] )?(${DAY}) `).exec(flat(s));
  if (day && day[1] !== 'hoje') {
    s = swap(s, new RegExp(`,?(?: e| entao| mas)*,? (nao vou (?:mais )?${PLACE} [a-z]+)$`), (m, own) => `\n${own.slice(own.length - m[1]!.length)} ${day[1]}`);
    s = swap(s, /^([^\n]*nao (?:tenho|vou|tem|vai ter) [^,.;\n]+?),?(?: e| entao)+ (?=(?:vou|tenho|quero|preciso) )/, (m, own) => `${own.slice(0, m[1]!.length)}\n${day[1]} `);
  }
  // O dia na frente do "não vou".
  s = swap(s, new RegExp(`(^|\\n|(?:,| e) )((?:n[ao] )?(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)|amanha|a noite|a tarde) (?:eu )?(nao vou (?:mais )?${PLACE} [^,.;\\n]+)`), (m, own) => {
    const at = m[1]!.length;
    return `${m[1] ? '\n' : ''}${own.slice(own.length - m[3]!.length)} ${own.slice(at, at + m[2]!.length).replace(/^n[ao] /i, '')}`;
  });
  s = cutAt(s, new RegExp(`(?<=[a-z0-9])(?:,| e|, e| mas)? (?=(?:hoje |eu )*nao vou (?:mais )?${PLACE} [a-z]+)(?<!\\b(?:que|se|porque|eu|hoje|ja|quando|como) )`));
  s = swap(s, new RegExp(`\\b(nao vou (?:mais )?)(${PLACE} [a-z]+),? (?:e )?nem (?=${PLACE} [a-z]+)`), (m, own) => `${own.slice(0, m[1]!.length + m[2]!.length)}\nnão vou `);

  return s.split('\n').map((l) => apart(l)).join('\n');
}

/** O que vem grudado no pedido, no relato e no gasto. */
function apart(l: string): string {
  let s = l;
  const order = new RegExp(`^(?:(?:e|ai|hoje|eu) )*(?:${DROP}|${MOVE}) ${THING} |^(?:(?:e|ai|hoje|eu) )*nao (?:vou (?:mais )?${PLACE}|tenho|vai ter|tem) `);
  s = cutAt(s, new RegExp(`(?<=[a-z0-9])(?<!\\b(?:eu|que|nao|e|ele|ela|se|ja|quero|pode|depois|ai|hoje|vou)),? (?=(?:${DROP}|muda|adia|remarca) ${THING} [a-z])`));
  if (order.test(flat(s))) {
    s = swap(s, /,? (?:por causa d[aeo]|pq|porque|ja que) .+$/, () => '');
    s = cutAt(s, new RegExp(`,?(?: e)?(?: depois)? (?=(?:(?:eu|hoje|amanha) )*(?:vou|tenho|quero|preciso|to|estou) )(?<!nao )`));
    s = cutAt(s, new RegExp(`(?:,| e|, e) (?=(?:eu )?${PAST}\\b)`));
    // "Adia o treino e o inglês pra amanhã": um pedido para cada.
    s = swap(s, new RegExp(`^(muda|adia|passa|remarca) (${THING} [a-z]+) e (${THING} [a-z]+) ((?:pr[ao]s?|para) .+)$`), (m, own) => {
      const a = m[1]!.length + 1;
      const b = a + m[2]!.length + 3;
      const end = own.slice(own.length - m[4]!.length);
      return `${m[1]} ${own.slice(a, a + m[2]!.length)} ${end}\n${m[1]} ${own.slice(b, b + m[3]!.length)} ${end}`;
    });
    s = swap(s, new RegExp(`^(muda|adia|passa|remarca) (${THING} [a-z]+) de (hoje|amanha) e (?:de |o de )?(hoje|amanha) ((?:pr[ao]s?|para) .+)$`), (m, own) => {
      const what = own.slice(0, m[1]!.length + 1 + m[2]!.length);
      const end = own.slice(own.length - m[5]!.length);
      return `${what} de ${m[3]} ${end}\n${what} de ${m[4]} ${end}`;
    });
    return s;
  }
  const p = flat(s);
  // "Tô feliz tirei 10": o humor é uma coisa, o que aconteceu é outra.
  s = cutAt(s, new RegExp(`(?<=^(?:eu )?(?:to|estou|tou) (?:muito |bem |super )?${FEEL}),? (?:e )?(?=(?:hoje |eu )*(?:${PAST}|nao vou)\\b)`));
  // Depois de contar o que fez, o que ainda vem é plano.
  if (new RegExp(`\\b${PAST}\\b`).test(p) || /\bme deu\b/.test(p)) {
    s = cutAt(s, /(?:,| e|, e|, mas| mas) (?=(?:a noite|a tarde|de noite|de tarde|mais tarde|amanha|depois) (?:eu )?(?:vou|tenho|quero|preciso)\b)/);
    s = cutAt(s, new RegExp(`(?: e|, e| mas) (?=(?:eu )?(?:tenho|tem) [^,.;\\n]*\\b(?:amanha|${DAY}|dia \\d|as \\d))`));
  }
  // "Gastei 10 no lanche e fui no cinema": o gasto acaba antes do "e".
  if (/^(?:(?:hoje|eu|ontem) )*(?:gastei|paguei|ganhei|recebi)\b|\bme (?:deu|deram|pagou) (?:r\$ ?)?\d/.test(p)) s = cutAt(s, new RegExp(`(?<=(?:reais|\\d| n[ao] [a-z]+| com [a-z]+))(?:,| e|, e) (?=(?:eu )?${PAST}\\b)`));
  return s;
}
