import { addDays, diffDays, toDateKey } from './dates';
import { PRACTICE } from './quickParse';
import { regularPast } from './pastVerbs';
import { sayMoney } from './sayMoney';
import { DAY } from './sayTime';
import { flat, once, swap } from './swap';

/*
 * A primeira arrumação do que foi dito no "+": o QUE é (nota, ideia, frase, tarefa, hábito, objetivo, lista).
 * Só troca um jeito de falar ("minha meta é…", "cria uma tarefa de…", "anota isso aí:") pela forma que as outras regras
 * já entendem. Não inventa dia, hora nem valor. Dinheiro fica em `sayMoney.ts`; dia e hora, em `sayWhen.ts`, que vem depois.
 */
/** Um verbo no infinitivo começando a coisa a fazer. */
const INF = '(?!(?:bar|mar|lar|par|lugar|celular|mulher|colher|professor|computador|escolar|particular|familiar|popular|similar|qualquer|hamburguer|dolar|melhor|maior|amor|favor|valor|uber)\\b)(?:me )?(?:ir|ler|ver|dar|[a-z]{2,}(?:ar|er|ir)|(?:com|dis|pro|re)?por)\\b';
const WHEN = `(?:${DAY},? )`;
const WISH = '(?:(?:eu )?(?:quero|queria|vou|preciso|tenho (?:que|de)|pretendo) )';
const ending = (own: string, part: string) => own.slice(own.length - part.length);

/* ---------- Nota, ideia e frase ---------- */
function asNote(s: string): string | null {
  const p = flat(s);
  let m: RegExpExecArray | null;
  const rest = (x: RegExpExecArray) => s.slice(x[0].length).replace(/^[\s:,.]+/, '').trim();

  // "A frase do dia é…", "coloca como frase do dia…", "minha frase do dia…".
  m = /^(?:(?:coloc(?:a|ar|que)|bot(?:a|ar|e)|poe|mud(?:a|ar|e)|troca|anot(?:a|ar|e)|escrev(?:e|er|a)|adicion(?:a|ar|e)|registra|a|na|minha|como|ai) )*frase (?:do dia|de hoje)(?:\s*[:,.]| (e|vai ser|sera|para|pra)(?= ))?\s+(?=\S)/.exec(p);
  if (m && (m[1] !== 'e' || / é\s+$/i.test(s.slice(0, m[0].length)))) return `frase do dia: ${rest(m)}`;
  if ((m = /^frase(?:\s*[:,])? (?!d[oeai]s?\b|(?:comum|solta|bonita|legal|curta|longa|pronta|boa|nova)\b|em\b|que\b|pr[ao]\b|para\b|com\b|n[oa]\b|e\b|\d)(?=[a-z]+ [a-z])/.exec(p))) return `frase do dia: ${rest(m)}`;

  // "A nota da prova foi 8" é nota da escola.
  if ((m = /^(?:(?:a|minha) )?nota d([ao]) (prova|trabalho|redacao|teste|simulado) foi (\d{1,2}(?:[.,]\d{1,2})?)$/.exec(p))) return `tirei ${m[3]} n${m[1]} ${s.slice(p.indexOf(m[2]!), p.indexOf(m[2]!) + m[2]!.length)}`;

  // "Tive uma ideia pro jogo um chefe gigante", "ideia jogo de gatos".
  m = /^(?:(?:(?:eu )?(?:tive|tenho)|guarda(?: ai)?|anot(?:a|e|ar)(?: ai)?) )?(?:(?:uma|a|outra|nova|boa|minha|essa|mais uma) )*ideia(?: (?:nova|boa|legal|genial|massa))?(?=$|[\s:,.])/.exec(p);
  if (m && !/^(?:a|boa|essa) ideia (?:foi|era|e)\b/.test(p) && !/^(?:boa )?ideia[\s.!]*$/.test(p)) {
    const told = /^(?:eu )?(?:tive|tenho)/.test(p);
    const tail = s.slice(m[0].length);
    const t = flat(tail);
    const go = `(?:uma? |[oa]s? |${INF})`;
    const of = new RegExp(`^ ((?:pr[oa]s?|para(?: [oa])?|d[eoa]) (?!uma? |${INF})[a-z]+(?: (?:pr[oa]|para|d[eoa]) (?:[oa] )?[a-z]+)??)(?:\\s*[:,.]\\s*|\\s+(?=${go}))(?=\\S)`).exec(t);
    if (of) return `ideia ${tail.slice(1, 1 + of[1]!.length)}: ${tail.slice(of[0].length).trim()}`;
    if (/^ (?:pr[oa]s?|para|d[oa]s?) /.test(t)) return told ? `anota ${s}` : null;
    const body = tail.replace(/^[\s:,.]+/, '').replace(/^(?:é|de|que)\s+(?=\S)/i, '').trim();
    // "Minha ideia é ir no cinema amanhã" ainda é um plano.
    if (!body || (/^minha/.test(p) && new RegExp(`(?<![a-z])${DAY}(?![a-z])`).test(flat(body)))) return null;
    return `ideia: ${body}`;
  }

  // "Anota isso aí: …", "cria uma nota…", "pode anotar que…", "guarda essa informação…".
  const ASK = '(?:(?:por favor|opa|oi|ei|voce|pode|poderia|consegue|quero|queria|preciso|eu|da pra|hoje),? )*';
  const GAP = '(?:,? (?:ai|aqui|isso|isto|(?:pra|para) mim|(?:pra|para) (?:eu )?(?:nao (?:me )?esquecer|lembrar)|por favor|uma coisa|num papel|n[oa] (?:meu |minha )?(?:caderno|bloco(?: de notas)?)|nas (?:minhas )?notas|(?:ess[ae]|uma|a) (?:informacao|nota|anotacao|recado|lembranca)|ess[ae] recado)(?![a-z]))';
  if ((m = new RegExp(`^${ASK}(?:cri(?:a|ar|e)|faz|fazer|faca|adicion(?:a|ar|e)|coloc(?:a|ar)|bot(?:a|ar)|poe|escrev(?:e|er)|nova|tom(?:a|ar)) (?:uma )?(?:nova )?(?:nota|anotacao)(?: (?:de|que))?\\s*[:,.]?\\s+(?!(?:d[aeo]s?|n[ao]|em|alta|boa|maxima|minima|\\d)\\b)(?=\\S)`).exec(p))) return `anota ${rest(m)}`;
  if ((m = new RegExp(`^${ASK}(?:anot(?:a|e|ar)|escrev(?:e|a|er)|guard(?:a|e|ar)|salv(?:a|e|ar))(${GAP}*)(?:\\s*[:,.]| (que))?\\s+(?=\\S)`).exec(p))) {
    const head = p.slice(0, m[0].length);
    const sure = !!m[1] || !!m[2] || /[:,.]\s+$/.test(head);
    // "Anota leite" já é nota; "preciso anotar a placa" e "escrever a redação" são tarefas. "Guarda 10 reais" é dinheiro.
    if (sure && !/\bn[oa] (?:minha )?lista\b/.test(p) && !(/^guard|^salv/.test(head) && /\d/.test(p)) && !(/^anot/.test(head) && /^anota(?:r)?(?: ai)?(?: que)? $/.test(head) && !/[:,.]/.test(head))) return `anota ${rest(m)}`;
  }
  return null;
}

/* ---------- Listas ---------- */
/** Coisas de comprar, de uma palavra. */
const GOODS = '(?:pao|paes|leite|ovos?|arroz|feijao|macarrao|carne|frango|queijo|presunto|manteiga|margarina|cafe|acucar|sal|oleo|azeite|agua|sucos?|refrigerantes?|refri|bananas?|macas?|uvas?|laranjas?|limao|limoes|tomates?|alface|cebolas?|alho|batatas?|cenouras?|iogurtes?|biscoitos?|bolachas?|chocolates?|sorvetes?|sabao|detergente|shampoo|xampu|condicionador|sabonetes?|pasta|papel|pizza|farinha|requeijao|cereal|granola|peixe|frutas?|verduras?|legumes|bolo|milho|lapis|canetas?|borrachas?|regua|cola|tesoura|cartolinas?|cadernos?|apontador|canetinhas?|estojo|mochila|folhas?|pincel|tintas?|fita|durex|isopor|eva|guardanapos?|copos?|pratos?|velas?|baloes|bexigas|racao|esponja|amaciante|desodorante|escova)';
const KINDOF = '(?:higienic[oa]|integral|desnatado|ralado|moid[ao]|frances|branc[ao]|pret[ao]|azul|vermelh[ao]|verde|sulfite|frita|palha|doce|congelad[ao]|toalha|grande|pequen[ao])';
function goods(said: string): string[] | null {
  const words = said.replace(/,/g, ' ').split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let glue = false;
  for (const w of words) {
    const p = flat(w);
    if (p === 'e' && !glue) continue;
    if (glue || (out.length && new RegExp(`^(?:${KINDOF}|d[aeo]|com|sem|pr[ao]|para)$`).test(p))) out.push(`${out.pop()} ${w}`);
    else if (new RegExp(`^${GOODS}$`).test(p)) out.push(w);
    else return null;
    glue = /^(?:d[aeo]|com|sem|pr[ao]|para)$/.test(p);
  }
  return glue ? null : out;
}
const joined = (l: string[]) => `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`;

function asList(s: string): string | null {
  const p = flat(s);
  let m: RegExpExecArray | null;
  const PUT = '(?:(?:adicion|coloc|bot|inclu|anot)(?:a|e|i|ar|ir|ue|que)|poe|coloque)(?: ai)?';
  const MARKET = '(?:d[eoa] (?:compras?|mercado|supermercado|feira))';
  // "Coloca na lista de tarefas lavar a louça", "põe na minha lista arrumar o quarto": é tarefa.
  if ((m = new RegExp(`^${PUT} n[oa]s? (?:minhas? )?(?:lista(?: de (?:tarefas|afazeres|coisas (?:pra|para) fazer))?|tarefas):? (?=${INF})`).exec(p))) return s.slice(m[0].length);
  if ((m = new RegExp(`^${PUT} (${INF}.*) n[oa]s? (?:minhas? )?(?:lista(?: de (?:tarefas|afazeres))?|tarefas)$`).exec(p))) return s.slice(p.indexOf(m[1]!), p.indexOf(m[1]!) + m[1]!.length);
  // "Leite na lista do mercado", "adiciona leite e ovo na minha lista".
  if ((m = new RegExp(`^(?:${PUT} )?(.+?) na (?:minha )?lista((?: ${MARKET})?)$`).exec(p)) && (m[2] || new RegExp(`^${PUT} `).test(p)) && !new RegExp(`^(?:${INF}|tem|o que|falta|ta|esta|nao)\\b|\\b(?:filme|serie|livro|musica|jogo|video)\\b`).test(m[1]!)) {
    const at = p.indexOf(m[1]!, p.length - m[1]!.length - ` na lista${m[2]}`.length - (/ na minha /.test(p) ? 6 : 0));
    return `coloca na lista${m[2]} ${s.slice(at, at + m[1]!.length)}`;
  }
  if ((m = new RegExp(`^anota na (?:minha )?lista((?: ${MARKET})?):? (?=\\S)`).exec(p))) return `coloca na lista${m[1]} ${s.slice(m[0].length)}`;
  // "Lista de compras, leite e pão", "cria uma lista de compras com leite pão e ovos".
  if ((m = new RegExp(`^(?:(?:cri(?:a|ar)|faz|fazer|nova|uma|minha) )*lista ${MARKET}(?:\\s*[,.]| com| e|:)? (?=\\S)`).exec(p)) && !new RegExp(`^lista ${MARKET}:? (?!com |e )`).test(p)) {
    const what = s.slice(m[0].length);
    return `lista de compras ${what}`;
  }
  // "Comprar pão leite e queijo amanhã", "compras: pão, leite e ovos", "falta pão leite e ovos".
  if ((m = new RegExp(`^((?:${WHEN})?)(?:(?:${WISH})?comprar |compras?:? |mercado:? |preciso de |(?:ta )?falta(?:ndo)? )([a-z ,]+?)((?: (?:hoje|amanha|${DAY}))?)[.!]?$`).exec(p))) {
    const at = p.indexOf(m[2]!, m[0].length - m[3]!.length - m[2]!.length - 1);
    const said = s.slice(at, at + m[2]!.length);
    const l = goods(said);
    if (l && l.length > 2) return `${s.slice(0, m[1]!.length)}comprar ${joined(l)}${s.slice(at + m[2]!.length)}`;
    if (l && /^compras?[: ]|^mercado/.test(p.slice(m[1]!.length))) return `${s.slice(0, m[1]!.length)}comprar ${said}${s.slice(at + m[2]!.length)}`;
  }
  return asSteps(s);
}

/** "Trabalho de história: capa, texto e mapa": o trabalho e os passos dele, na forma "trabalho com a, b e c". */
function asSteps(s: string): string | null {
  const p = flat(s);
  const WORK = '(?:(?:fazer |tenho |preciso fazer )?(?:um |uma |o |a )?(?:trabalho|projeto|apresentacao|seminario|maquete|video)\\b[^,:.]*?)';
  const m = new RegExp(`^(${WORK})(?:\\s*:\\s*|, (?:tem que ter |que tem )?| (?:em (?:\\d|duas|tres|quatro|cinco) partes:?|com|que tem|tem que ter) )([a-z ,]+?)((?: (?:pr[ao] |para |n[ao] |ate )?${DAY})?)$`).exec(p);
  if (!m || (!/,/.test(m[2]!) && !/^[a-z]{3,} [a-z]{3,} e [a-z]{3,}$/.test(m[2]!)) || /\b(?:preciso|quero|vou|tenho)\b/.test(m[2]!)) return null;
  const at = p.length - m[3]!.length - m[2]!.length;
  const body = s.slice(at, at + m[2]!.length);
  if (/\p{Lu}/u.test(body)) return null;
  const l = body.includes(',') ? body.split(/\s*,\s*(?:e\s+)?|\s+e\s+/).filter(Boolean) : body.split(/\s+e\s+|\s+/);
  if (l.length < 3) return null;
  return `${s.slice(0, m[1]!.length).replace(/^(?:fazer|tenho|preciso fazer)\s+/i, '').replace(/^(?:um|uma|o|a)\s+/i, '')}${s.slice(at + m[2]!.length)} com ${joined(l)}`;
}

/* ---------- Objetivo ---------- */
/** O que se mede ou se alcança: com "este ano" ou "este mês", é objetivo com prazo. */
const AIM = '(?:ler|aprender|terminar|acabar|juntar|guardar|economizar|poupar|zerar|correr|nadar|perder|emagrecer|chegar|conseguir|fazer \\d|tirar|passar|melhorar|escrever|criar|desenvolver|montar)\\b';
function until(said: string, today: string): string {
  const [y, mo] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  if (/semestre/.test(said)) return mo <= 6 ? 'até dia 30/6' : 'até dia 31/12';
  if (/semana/.test(said)) return 'até o fim da semana';
  return /mes/.test(said) ? 'até o fim do mês' : /ano/.test(said) || said.includes(String(y)) ? 'até o fim do ano' : '';
}
function asGoal(s: string, today: string): string {
  const p = flat(s);
  const year = today.slice(0, 4);
  const TIME = `(?:(?:n|d)?(?:ess[ae]|est[ae]) (?:ano|mes|semana|semestre)|em ${year})`;
  // "Minha meta do mês é ler 2 livros", "cria um objetivo de…", "tenho como meta…", "nova meta:…".
  const m = new RegExp(`^(?:(?:cri(?:a|ar)|adicion(?:a|ar)|coloc(?:a|ar)|bot(?:a|ar)|novo|nova|tenho|quero|um|uma|[oa]|minha|meu|como|ter) )*(?:objetivo|meta)(?: de longo prazo| principal| nov[oa])?(?: ((?:(?:pra|para|d[aeo]) )?${TIME}|d[oa] (?:ano|mes|semana|semestre|dia)|(?:de|pra|para) hoje))?(?:\\s*[:,]| (?:e|de|que e|sera|vai ser)(?= ))?\\s+(?=(?:${INF}|[a-z]))`).exec(p);
  if (m && (m[1] || !/^(?:objetivo|meta)(?: de| e)?:? /.test(p) || /^(?:objetivo|meta) (?:de longo prazo|principal|nov[oa])/.test(p)) && !/^(?:[oa] )?(?:objetivo|meta) d[oa] (?!ano|mes|semana|dia|semestre)/.test(p)) {
    const rest = s.slice(m[0].length);
    if (/dia$|hoje$/.test(m[1] ?? '')) return `${rest} hoje`;
    if (/^(?:foi|era|esta|ta|nao|que|dentro|d[oa]s?)\b/.test(flat(rest))) return s;
    const end = m[1] ? until(m[1], today) : '';
    return asGoal(`objetivo ${rest}${end && !/\bate\b/.test(flat(rest)) ? ` ${end}` : ''}`, today);
  }
  // "Ler 5 livros é minha meta".
  s = once(s, new RegExp(`^(${INF}.+?) e (?:uma |minha |meu )(?:meta|objetivo)[.!]?$`), (x, own) => (/ é (?:uma |minha |meu )/i.test(own) ? `objetivo ${own.slice(0, x[1]!.length)}` : null));
  // "Este ano quero ler 5 livros", "ler 5 livros este mês".
  const A = `(?:(?:eu )?(?:quero |queria |vou |preciso |pretendo )|(?:objetivo|meta):? )?${AIM}`;
  s = once(s, new RegExp(`^(${TIME}),? ((?:eu )?${A}(?!.*\\bate\\b).+)$`), (x, own) => `${ending(own, x[2]!)} ${until(x[1]!, today)}`);
  s = once(s, new RegExp(`^(${A}(?!.*\\bate\\b).+?),? (${TIME})$`), (x, own) => `${own.slice(0, x[1]!.length)} ${until(x[2]!, today)}`);
  s = once(s, new RegExp(`^(${A}(?!.*\\bate\\b).+?),? (${TIME}) e (?=${INF})`), (x, own) => `${own.slice(0, x[1]!.length)} ${until(x[2]!, today)}\n${/^(?:eu )?quero/.test(x[1]!) ? 'quero ' : ''}`);
  s = once(s, /^((?:eu )?quero .+?) n[ao]s ferias$/, (x, own) => `objetivo ${own.slice(0, x[1]!.length).replace(/^(?:eu )?quero /i, '')} até o fim das férias`);
  const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  return swap(s, new RegExp(`\\bantes de (${MONTHS.join('|')})$`), (x) => {
    const i = MONTHS.indexOf(x[1]!);
    const first = `${i + 1 > Number(today.slice(5, 7)) ? year : Number(year) + 1}-${String(i + 1).padStart(2, '0')}-01`;
    const d = addDays(first, -1);
    return diffDays(d, today) > 0 ? `até dia ${+d.slice(8)}/${+d.slice(5, 7)}` : null;
  });
}

/* ---------- Hábito ---------- */
const WD = '(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?';
function asHabit(s: string): string {
  const NEW = '(?:(?:quero|queria|vou|preciso|eu|tenho que|comecar|comecei|criar|cria|pegar|ter|adquirir|novo|o|um|meu|minha|adiciona|adicionar) )*';
  // "Hábitos: beber água, ler e meditar", "criar hábitos …", "hábito beber água e hábito arrumar a cama".
  s = once(s, new RegExp(`^${NEW}habitos(?: d[eo])?\\s*[:,]?\\s+(?=${INF})(.+)$`), (m, own) => ending(own, m[1]!).split(/\s*,\s*(?:e\s+)?|\s+e\s+/).filter(Boolean).map((x) => `hábito ${x}`).join('\n'));
  s = swap(s, /(?<=^(?:novo )?habito .+) e (?:o )?(?=habito )/, () => '\n');
  // "Quero ter o hábito de ler", "meu novo hábito é ler", "hábito novo ler". "Não quero mais o hábito" é outra coisa.
  s = once(s, new RegExp(`^${NEW}habito(?: novo)?(?: (?:de|e|sera|vai ser))?\\s*:?\\s+(?=${INF})`), (_, own) => (/^h[áa]bito(?: de)?:? $/i.test(own) ? null : 'hábito '));
  // "Beber água, arrumar a cama e ler todo dia": cada um é de todo dia.
  const ALL = '(?:todos os dias|todo dia|diariamente)';
  const all = new RegExp(`^(?:${ALL},? (?:${WISH})?(${INF}[^,]*,.+)|(?:${WISH})?(${INF}[^,]*,.+?) ${ALL})$`).exec(flat(s));
  if (all) {
    const at = flat(s).indexOf((all[1] ?? all[2])!);
    const l = s.slice(at, at + (all[1] ?? all[2])!.length).split(/\s*,\s*(?:e\s+)?|\s+e\s+/).filter(Boolean);
    if (l.length > 2 && l.every((x) => new RegExp(`^${INF}`).test(flat(x)))) return l.map((x) => `${x} todo dia`).join('\n');
  }
  s = once(s, /^(habito .+?) (?:toda semana|todas as semanas|semanalmente|a cada semana)$/, (m, own) => `${own.slice(0, m[1]!.length)} 1 vez por semana`);
  // "Hábito correr terça e quinta" é de toda semana. Sem "hábito" nem "toda", são os dois próximos dias, um de cada.
  s = once(s, new RegExp(`^((?:${WISH})?(?:habito )(?:correr|nadar|treinar|caminhar|malhar|pedalar|meditar)(?: (?!tod[oa]s?\\b|n?[ao]s?\\b|${WD}\\b)[a-z]+)?) (?:n?[ao]s? )?(${WD} e (?:n?[ao]s? )?${WD})$`), (m, own) => `${own.slice(0, m[1]!.length)} toda ${ending(own, m[2]!)}`);
  const p = flat(s);
  if (/^habito/.test(p)) return s;
  const today = new RegExp(`(?<![a-z])(?:${DAY}|amanha|agora|ontem|ate)(?![a-z])|\\bas \\d`).test(p);
  // "A partir de hoje", "de hoje em diante" com "todo dia": começa já.
  if (/\b(?:tod[oa]s?|por (?:dia|semana))\b/.test(p)) s = once(s, /^(?:(?:a partir|apartir) de hoje|(?:de |a partir de )?(?:hoje|agora) em diante|de hoje (?:pra|para) frente),? (?:eu )?/, () => '');
  if (today) return s;
  // "Vou parar de roer unha", "comer menos doce", "ficar sem refrigerante", "não falar palavrão": é de todo dia.
  s = once(s, new RegExp(`^(?:${WISH})?(?=(?:parar de (?!(?:${INF})?$)[a-z]|(?:ficar sem|evitar) (?!(?:nada|fazer nada|tempo|luz|internet)\\b)[a-z]|(?:comer|beber|tomar|usar|jogar|gastar|ver|assistir|mexer|dormir) (?:no celular )?(?:menos|mais) (?![a-z]+ (?:no|na|para|pra) )(?!(?:uma?|cedo|tarde|tempo|\\d)\\b)[a-z]|nao (?:falar palavrao|falar palavroes|procrastinar|comer|beber|tomar|mexer|usar|jogar|gastar|roer|brigar|gritar|xingar)\\b(?!.* (?:durante a semana|nos dias de semana)$)))`), () => 'hábito ');
  // "Dormir 8 horas por noite", "no máximo 1 hora de celular por dia": é quanto, e não a que horas.
  const MUCH = '(?:\\d{1,2}|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) horas?';
  const DAILY = '(?:(?:por|ao) (?:dia|noite)|tod[oa]s? (?:[oa]s? )?(?:dias?|noites?))';
  s = once(s, new RegExp(`^(?:${WISH})?(dormir (?:pelo menos |no minimo |umas )?(${MUCH}))(?: ${DAILY})?$`), (m, own) => {
    const at = flat(own).indexOf(m[1]!);
    return `hábito ${own.slice(at, at + m[1]!.length)}`;
  });
  s = once(s, new RegExp(`^(?:${WISH})?((?:${INF} )?(?:[a-z ]+ )?(?:so|no maximo|pelo menos|ate|menos de|apenas) ${MUCH}(?: [a-z ]+?)?|ficar ${MUCH} sem [a-z ]+?) ${DAILY}$`), (m, own) => {
    const at = flat(own).indexOf(m[1]!);
    return `hábito ${own.slice(at, at + m[1]!.length)}`;
  });
  /* "Toda semana", "nos fins de semana", "três dias na semana", "sempre". */
  s = swap(s, /\b(\d|uma|duas|dois|tres|quatro|cinco|seis)(?: ?x| vez(?:es)?) (?:semana(?:l|is)?)$/, (m) => `${m[1]}${/^\d/.test(m[1]!) ? 'x' : ' vezes'} por semana`);
  if (!s.includes(':')) s = swap(s, /\b(dois|tres|quatro|cinco|seis|\d) dias (?=(?:(?:na|por) semana\b|da semana$))/, (m) => `${{ dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 }[m[1]!] ?? m[1]} dias `);
  s = swap(s, /\b(?:pelo menos|no minimo) (?=(?:\d|uma|duas|tres|quatro|cinco|seis) ?(?:x|vez(?:es)?|dias) (?:por|na) semana\b)/, () => '');
  s = swap(s, /(?<=[a-z]) (?:em todos os |n?os |aos |todos os |todo )(?:fins|final|finais|fim) de semana$/, () => ' todo sábado e domingo');
  const ONCE = '(?:toda semana|todas as semanas|semanalmente|a cada semana|cada semana)';
  s = once(s, new RegExp(`^(?:${WISH})?(?:habito )?(${INF}[^,]*?) ${ONCE}$`), (m, own) => {
    const at = flat(own).indexOf(m[1]!);
    return `hábito ${own.slice(at, at + m[1]!.length)} 1 vez por semana`;
  });
  s = once(s, new RegExp(`^${ONCE},? (?:eu )?(?:${WISH})?(${INF}[^,]*)$`), (m, own) => `hábito ${ending(own, m[1]!)} 1 vez por semana`);
  return once(s, new RegExp(`^(?:${WISH})?(${INF}(?! a pena)[^,]*?) sempre$`), (m, own) => (/\b(?:se|quando|que|como|nao|quase)\b/.test(m[1]!) ? null : `hábito ${own.slice(flat(own).indexOf(m[1]!), flat(own).indexOf(m[1]!) + m[1]!.length)}`));
}

/* ---------- Tarefa: o jeito de pedir ---------- */
const I_DO: Record<string, string> = { faco: 'fazer', leio: 'ler', vejo: 'ver', corrijo: 'corrigir', escrevo: 'escrever', corro: 'correr', respondo: 'responder', devolvo: 'devolver', resolvo: 'resolver', imprimo: 'imprimir', busco: 'buscar', pego: 'pegar', ligo: 'ligar', pago: 'pagar' };
const I_AR = /^(?:entreg|arrum|compr|lav|lev|estud|termin|limp|mand|treino?|toc|jog|guard|organiz|revis|prepar|cozinh|separ|dobr|apresent|acab|comec)o$/;
function asTask(s: string): string {
  s = swap(s, /,? sem falta(?=$|[.!,]| (?=ate|hoje|amanha))/, () => '');
  s = once(s, /^(?:sem falta,? |por favor,? )(?=[a-z])/, () => '');
  // "Tarefa: arrumar o quarto", "cria um lembrete pra…". "Tarefa de matemática" é a lição, e fica como está.
  const made = '(?:(?:cri(?:a|ar|e)|adicion(?:a|ar|e)|coloc(?:a|ar)|bot(?:a|ar)|poe|nova|novo|mais|um|uma|minha|ai) )*';
  const label = new RegExp(`^${made}(?:tarefa|lembrete|lembrar|nao (?:posso )?esquecer)(?:(?: de| (?:pra|para)(?: eu)?)?\\s*:? (?=${INF})|: (?=[a-z]))`).exec(flat(s));
  if (label) {
    const rest = s.slice(label[0].length);
    // "Tarefa estudar inglês": a pessoa disse que é tarefa.
    return asTask(/^(?:nao|lembra)/.test(label[0]) ? `preciso ${rest}` : rest) + (/tarefa/.test(label[0]) && PRACTICE.test(flat(rest)) ? ', é uma tarefa' : '');
  }
  s = once(s, new RegExp(`^(?:nao (?:me )?deixa(?: eu)? (?:me )?esquecer(?: d[eo])? )(${INF})?`), (m, own) => (m[1] ? `preciso ${ending(own, m[1])}` : ''));
  s = once(s, new RegExp(`^(${WHEN})(?:eu )?nao posso (?:me )?esquecer d[eoa] (${INF})?`), (m, own) => `${own.slice(0, m[1]!.length)}${m[2] ? ending(own, m[2]) : ''}`);
  // "Devia arrumar o quarto", "é pra…", "preciso muito…", "ainda falta…": é preciso fazer.
  if (!/\b(?:mas|nao|ontem)\b/.test(flat(s))) {
    s = once(s, new RegExp(`^((?:${WHEN})?)(?:(?:ainda )?(?:so )?(?:falta|ta faltando|esta faltando|ficou faltando)(?: so)?(?: eu)?|so falta(?: eu)?|(?:eu )?(?:devia|deveria|gostaria de)|(?:seria|era|e) bom|(?:bota|coloca) ai (?:pra|para) mim|(?:era |e )?(?:pra|para) (?:eu|mim)|e (?:pra|para)|(?:eu )?tenho (?:q|e que|e de)|(?:a gente )?precisa|(?:nos )?precisamos|(?:eu )?preciso (?:muito|logo|mesmo|ainda|so)|(?:eu )?queria) (?=${INF})`), (m, own) => (/^e (?:bom|pra|para)/.test(m[0].slice(m[1]!.length)) && !/^é/i.test(own.slice(m[1]!.length)) ? null : `${own.slice(0, m[1]!.length)}preciso `));
    s = once(s, /^(?:ficou|ta|esta) pendente (?=[a-z])/, () => '');
  }
  /* "A professora pediu pra gente levar cartolina", "esqueci que amanhã tem que…". */
  s = once(s, new RegExp(`^(?:(?:a |o )?(?:professora?|prof|treinadora?|diretora?|coordenadora?)|(?:a )?escola) (?:me )?(?:pediu|mandou|falou|disse) (?:(?:que e )?(?:pra|para) )?(?:(?:a )?gente |eu |mim |nos |todo mundo )?(?!(?:tocar|treinar|praticar|cantar|relaxar|respirar|ter|ser|ficar)\\b)(?=(${INF}))`), (m) => (/ (?:falou|disse) /.test(m[0]) && !/^(?:levar|trazer|entregar|ler|fazer|estudar|comprar|terminar|copiar|imprimir)/.test(m[1]!) ? null : 'preciso '));
  s = once(s, /^(?:(?:a |o )?(?:professora?|prof)) passou (?:uma |a |o )?(?!.*\bfiz\b)(?=(?:licao|dever|tarefa|trabalho|redacao|exercicios?|pesquisa)\b)/, () => 'tenho ');
  s = once(s, /^(?:eu )?quase (?:me )?esqueci,? (?:que )?(?=(?:eu )?(?:preciso|tenho|amanha|hoje))/, () => '');
  s = once(s, new RegExp(`^(?:eu )?(?:me )?esqueci que (?=${WHEN}(?:eu )?(?:tenho|tem|preciso)\\b)`), () => '');
  s = once(s, new RegExp(`^${INF}[^,]*?,? nao,? quer dizer,? (?=${INF})`), () => '');
  s = swap(s, new RegExp(`\\bate ${DAY},? (?:nao,? )?(?:quer dizer,? )?(?=ate ${DAY})`), () => '');
  s = once(s, /^(me (?:lembra|avisa)(?: de)? .+) em (\d{1,3}) (?=(?:minutos?|min|horas?)$)/, (m, own) => `${own.slice(0, m[1]!.length)} daqui a ${m[2]} `);
  s = once(s, /^me avisa quando (?:for|forem|der) (?=(?:\d{1,2}|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?::| ?h|$| horas))/, () => 'me avisa às ');
  /* ---------- Prazo e dia dito antes ---------- */
  // "Pra sexta eu preciso…", "a redação é pra amanhã", "o boleto que vence dia 20".
  s = once(s, new RegExp(`^(?:pr[ao]|para) (?=${WHEN}(?:eu )?(?:preciso|tenho|tem|${INF}))`), () => '');
  s = once(s, new RegExp(`^(${DAY},?) (?:eu )?(?:tenho|tem) (?=(?:redacao|licao|dever|trabalho)\\b)`), (m, own) => `${own.slice(0, m[1]!.length)} `);
  s = once(s, new RegExp(`^((?:[oa]s? |minha |meu )?(?:licao|redacao|trabalho|dever|tarefa|projeto|resumo|pesquisa|relatorio)\\b[^,]*?) e (?:pra|para) entregar (?:n[ao] )?(${DAY}.*)$`), (m, own) => (/ é (?:pra|para) /i.test(own) ? `entregar ${own.charAt(0).toLowerCase()}${own.slice(1, m[1]!.length)} ${ending(own, m[2]!)}` : null));
  s = once(s, new RegExp(`^((?:[oa]s? |minha |meu )?(?:licao|redacao|trabalho|dever|tarefa|projeto|resumo|pesquisa|apresentacao|relatorio|exercicios?)\\b[^,]*?) e (?=(?:(?:pra|para)(?: entregar)?(?: n?[ao])?) ${DAY})`), (m, own) => (/ é $/i.test(own) ? `${own.slice(0, m[1]!.length)} ` : null));
  s = swap(s, new RegExp(`(?<=^(?:${WISH})?pagar .+?),? (?:que )?vence (?:n[ao] )?(?=${DAY})`), () => ' até ');
  const first = (w: string) => I_DO[w] ?? (I_AR.test(w) ? `${w.slice(0, -1)}ar` : null);
  s = once(s, new RegExp(`^((?:n[ao] )?${DAY},? |depois )eu ([a-z]+o) (?=[a-z])`), (m) => {
    const v = first(m[2]!);
    return v ? `${/^depois/.test(m[1]!) ? 'preciso ' : m[1]!.replace(/^n[ao] /, '').replace('amanha', 'amanhã').replace('sabado', 'sábado').replace('terca', 'terça')}${v.replace('comecar', 'começar')} ` : null;
  });
  const DAYS = '(?:(dois|tres|quatro|cinco|seis|\\d{1,2}) dias|(uma|duas|tres|\\d) semanas?)';
  const many = (m: RegExpExecArray, at: number) => `daqui a ${m[at] ? `${{ dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 }[m[at]!] ?? m[at]} dias` : `${{ uma: 1, duas: 2, tres: 3 }[m[at + 1]!] ?? m[at + 1]} semanas`}`;
  s = once(s, new RegExp(`^(?:eu )?(?:so )?tenho ${DAYS} (?:pra|para) (${INF}.*)$`), (m, own) => `${ending(own, m[3]!)} ${many(m, 1)}`);
  s = once(s, new RegExp(`^((?:${WISH})?(?:entregar|devolver|pagar|apresentar|mandar|enviar) .+?) (?:em|dentro de) ${DAYS}$`), (m, own) => `${own.slice(0, m[1]!.length)} ${many(m, 2)}`);
  s = swap(s, /\bantes do (?:fim|final) do mes\b/, () => 'até o fim do mês');
  s = swap(s, /\bantes do (?:fim|final) de semana\b/, () => 'até sexta');
  s = once(s, new RegExp(`^((?:${WISH})?(?:entregar|terminar|acabar|pagar|devolver) .+?) no (?:fim|final) da semana$`), (m, own) => `${own.slice(0, m[1]!.length)} até o fim da semana`);
  return s;
}

/** "É urgente…", "prioridade alta…", "…, muito importante": a prioridade vai para a frente. */
function asPriority(s: string): string {
  const p = flat(s);
  const pick = (w: string) => (/urg|maxima|rapido/.test(w) ? 'urgente' : 'importante');
  const WORD = '(?:(?:muito |super |bem |mega )?(?:urgente|importante)|urgentissimo|importantissimo|(?:com )?prioridade(?: alta| maxima| total)?|com (?:muita )?urgencia)';
  let m = new RegExp(`^(?:isso )?(e )?(?:tarefa |(?:uma )?coisa )?(${WORD})\\s*[:,!.-]?\\s+(?!(?:e|que|pra|para|foi|era|n[ao]|sao|do|da|de|d[oa]s|mais|demais)\\b)(?=[a-z])`).exec(p);
  if (m && !(m[1] && !/^(?:isso )?é/i.test(s)) && !/^(?:urgente|importante)[:,!]/.test(p)) return `${pick(m[2]!)}: ${s.slice(m[0].length)}`;
  if ((m = new RegExp(`^(?:eu )?(?:preciso|tenho que) (?:urgentemente|urgente|com (?:muita )?urgencia) (?=${INF})`).exec(p))) return `urgente: ${s.slice(m[0].length)}`;
  const start = `^((?:${WHEN})?(?:${WISH})?(?:${INF}|redacao|licao|trabalho).*?)`;
  m = new RegExp(`${start}(?:,|\\.)? (?:(?:isso |que )?(e) )?(${WORD}|o mais rapido possivel|o quanto antes)[.!]?$`).exec(p);
  if (!m || ((!m[2] && /^(?:urgente|importante)$/.test(m[3]!)) && /\b(?:parte|coisa|coisas|trabalho|prova|assunto|algo|mais|e|pouco|menos|jogo|reuniao|ponto|compromisso|foi|era|ser|parece|dia|tema|materia|livro|texto|filme|aviso|pessoa|documento|email|papel|o|a|do|da|tao|nao|ou|recado|noticia)$/.test(m[1]!)) || /\b(?:foi|era|nao|mais|e)$/.test(m[1]!) || (m[2] && !/ é /i.test(s.slice(m[1]!.length)))) return s;
  return `${pick(m[3]!)}: ${s.slice(0, m[1]!.length)}`;
}

/** "Minhas tarefas de hoje são lavar a louça e estudar", "tenho duas coisas pra fazer…": o que vale é a lista. */
function asChores(s: string): string {
  const N = '(?:\\d|duas|tres|quatro|cinco|varias|muitas|algumas|umas|um monte de|um montao de)';
  s = once(s, new RegExp(`^((?:${WHEN})?)(?:eu )?(?:(?:tenho|preciso|vou|quero)(?: que| de)? )?(?:fazer )?(?:(?:minhas|as) tarefas?|tarefas|${N} (?:tarefas|coisas?))(?: d[eo] (hoje|amanha))?(?: (?:pra|para) fazer)?(?: (hoje|amanha))?(?: sao)?\\s*[:,.]? (?=${INF})`), (m, own) => {
    const day = m[2] ?? m[3];
    return `${own.slice(0, m[1]!.length)}${day ? `${day === 'amanha' ? 'amanhã' : 'hoje'} ` : ''}preciso `;
  });
  // "Lavar a louça e também tirar o lixo", "lavar a louça mais estudar".
  if (new RegExp(`^(?:${WHEN})?(?:${WISH})?${INF}`).test(flat(s))) {
    s = swap(s, new RegExp(`(?<=[a-z]),? e (?:tambem|depois tambem) (?=${INF})`), () => ' e ');
    s = swap(s, /(?<=^(?:lavar|arrumar|limpar|tirar|fazer|terminar|comprar|varrer) [a-z ]+) mais (?=(?:lavar|arrumar|limpar|tirar|fazer|terminar|comprar|varrer|estudar|ler)\b)/, () => ' e ');
  }
  // "Arrumar o quarto e amanhã entregar o trabalho", "amanhã tenho prova e preciso estudar": cada uma com o seu dia.
  s = once(s, new RegExp(`^((?:${WISH})${INF}(?:(?! e |,)[^\\d])*?),? e (?=(?:hoje|amanha|depois de amanha) ${INF})`), (m, own) => (new RegExp(`(?<![a-z])${DAY}(?![a-z])`).test(m[1]!) ? null : `${own.slice(0, m[1]!.length)}\n`));
  return once(s, new RegExp(`^(${DAY},? (?:eu )?(?:tenho|tem) (?!que |de )(?:(?! e |,)[^\\d])+?),? e (?:eu )?(?:preciso|tenho que|tenho de) (?=(${INF}))`), (m, own) => `${own.slice(0, m[1]!.length)}\n${/^(?:levar|entregar|apresentar|chegar|acordar|sair)/.test(m[2]!) ? `${own.slice(0, new RegExp(`^${DAY}`).exec(m[1]!)![0].length)} ` : 'preciso '}`);
}

export function sayWhat(line: string, now: Date): string {
  // "Ok, amanhã tenho dentista", "beleza, preciso estudar": a resposta no começo não é parte do nome.
  let s = once(line.replace(/\s+/g, ' ').trim(), /^(?:ok|okay|beleza|blz|ta bom|ta certo)(?:, |[.!] | (?=(?:eu|hoje|amanha|depois|entao|tenho|preciso|vou|quero|me lembra|lembra|anota|cancela|apaga|muda|passa)\b))(?=[a-z])/, () => '');
  // "A partir de segunda quero correr 3 vezes por semana": o começo vai para o fim da frase.
  s = once(s, new RegExp(`^(?:a partir|apartir) d[eao] (${DAY}),? (.*(?:\\d|uma|duas|tres|quatro|cinco) (?:vez|vezes) (?:por|na) semana)$`), (m, own) => `${ending(own, m[2]!)} a partir de ${s.slice(flat(s).indexOf(m[1]!), flat(s).indexOf(m[1]!) + m[1]!.length)}`);
  const p = flat(s);
  const same = s === line.trim() ? line : s;
  if (!/ /.test(s) || /\?\s*$/.test(s) || /^(?:quant[oa]s?|qual|quais|quem|onde|quando|como|o que|que (?:dia|horas?)) /.test(p)) return same;
  const kept = asNote(s);
  if (kept) return kept;
  if (/^(?:anot|nota\b|nova nota|frase\b|ideia\b)/.test(p) && !/^anota (?:um |o )?(?:gasto|despesa|\d)|^anota na (?:minha )?lista|^anota .* na (?:minha )?lista/.test(p)) return same;
  const list = asList(s);
  if (list) return list;
  const today = toDateKey(now);
  // "Marca que eu tomei banho": o que vale é o que fez.
  const told = once(s, /^(?:marc(?:a|ar|que)|coloc(?:a|ar)|registra|bota|poe)(?: ai)? que (?:eu )?(?:ja )?(?=([a-z]+))/, (m) => (regularPast(m[1]!) || /^(?:fiz|fui|li|vi|comi|bebi|sai|corri)$/.test(m[1]!) ? '' : null));
  const done = once(told, /^marca (?:o )?habito (?:de )?(?=[a-z])(?!.* como )(.+)$/, (m, own) => `marca ${ending(own, m[1]!)} como feito`);
  // "Banho tomado", "cama arrumada", "lição de matemática feita": já fez.
  const DID: Record<string, string> = { tomad: 'tomei', arrumad: 'arrumei', lavad: 'lavei', feit: 'fiz', escovad: 'escovei', terminad: 'terminei', entregue: 'entreguei', varrid: 'varri', limp: 'limpei' };
  const over = new RegExp('^(?:(?:ja|pronto|ta|esta),? )?((?:[oa]s? |minha |meu )?(?:banho|remedio|cama|quarto|mochila|louca|roupa|uniforme|tenis|dentes?|licao|dever|tarefa|redacao|trabalho|resumo|exercicios?|projeto|leitura|cozinha|sala|mesa|banheiro)(?: d[aeo] (?:casa|[a-z]+))?) (?:ja )?(?:(?:ta|esta|foi) )?(?:todo |toda )?(tomad|arrumad|lavad|feit|escovad|terminad|varrid|limp|entregue)(?:[oa]s?|s)?[.!]?$').exec(p);
  if (over && !/^(?:[oa]s? )?(?:roupa|uniforme|tenis).*limp/.test(`${over[1]} ${over[2]}`)) {
    const thing = s.slice(p.indexOf(over[1]!), p.indexOf(over[1]!) + over[1]!.length);
    const word = over[1]!.split(' ')[0]!;
    const art = /^(?:[oa]s?|minha|meu|banho|remedio|tenis)$/.test(word) ? '' : /s$/.test(word) ? 'os ' : /(?:a|cao)$/.test(word) ? 'a ' : 'o ';
    return `${DID[over[2]!]} ${art}${thing.charAt(0).toLowerCase()}${thing.slice(1)}`;
  }
  // "Gastei duas horas na lição" é tempo, e não às duas.
  const timed = once(done, /^(?:eu )?gastei (uma|duas|tres|quatro) horas? (?=(?:n[oa]|em|com|pr[ao]|para) )/, (m) => `gastei ${{ uma: 1, duas: 2, tres: 3, quatro: 4 }[m[1]!]}h `);
  const money = sayMoney(timed);
  if (/\b(?:gastei|paguei|ganhei|recebi|comprei|vendi)\b/.test(flat(money))) return money === s ? same : money;
  let out = asPriority(done);
  const pr = /^(urgente|importante): /.exec(out)?.[0] ?? '';
  const first = flat(out.slice(pr.length));
  // O que já aconteceu não é pedido.
  if (new RegExp('^(?:(?:hoje|ontem|eu|ja) )*([a-z]+)').exec(first)?.[1] && regularPast(new RegExp('^(?:(?:hoje|ontem|eu|ja) )*([a-z]+)').exec(first)![1]!) && !/^(?:eu )?(?:quase )?esqueci/.test(first)) return out === s ? same : out;
  out = pr + asTask(out.slice(pr.length));
  if (!pr) out = asChores(asHabit(asGoal(out, today)));
  return out === s ? same : out;
}
