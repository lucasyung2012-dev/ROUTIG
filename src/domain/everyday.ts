import { plain } from './routeIcons';

/*
 * O que a pessoa faz todo dia, anotando ou não: banho, dente, refeição, dormir. O dia sem "Tomei banho" escrito
 * também teve banho (ele faz parte de se preparar para dormir), então comparar por isso só dá conclusão falsa.
 */
const WHEN = '(?: (?:de novo|cedo|tarde|bem|rapido|agora|logo|antes|depois|sozinh[oa]|em casa|de manha|a tarde|a noite|hoje))*';
const MEAL = '(?:cafe(?: da manha| da tarde)?|almoco|jantar|janta|lanche(?: da tarde)?)';
const BASIC = new RegExp(
  `^(?:${[
    '(?:tomar|tomei|tomando|tomamos) (?:um |uma |meu |o )?(?:banho|ducha|chuveirada|agua|remedio)',
    `(?:tomar|tomei|tomamos|comer|comi|comemos|fazer|fiz) (?:um |o |meu )?${MEAL}`,
    'banho|ducha|dentes?|cafe(?: da manha)?|almoco|jantar|janta|lanche',
    '(?:escovar|escovei|escovando|passar|passei) (?:os? |meus? )?(?:dentes?|fio dental)(?: e passei fio dental)?',
    '(?:lavar|lavei) (?:o |meu |as |minhas )?(?:rosto|cabelo|maos)',
    '(?:almocar|almocei|almocamos|jantar|jantei|jantamos|lanchar|lanchei|lanchamos)',
    '(?:beber|bebi) (?:mais )?agua',
    '(?:acordar|acordei|levantar|levantei|dormir|dormi|deitar|deitei)',
    '(?:ir|fui|irei) (?:dormir|deitar|para a cama|pra cama|ao banheiro|no banheiro)',
    '(?:me )?(?:preparar|preparei|arrumar|arrumei|aprontar|aprontei|vestir|vesti|trocar|troquei|colocar|coloquei)(?:-me)?(?: tudo| de roupa| o pijama)?(?: (?:pra|para) (?:dormir|deitar|a cama|cama|sair|(?:a )?escola|(?:a )?aula))?',
    '(?:chegar|cheguei|chegamos|voltar|voltei|voltamos|ficar|fiquei|ficamos)(?: (?:em|para|pra) casa)?',
    'rotina (?:da noite|da manha|de dormir)',
    '(?:(?:take|took) (?:a )?)?(?:shower|bath)|(?:went|go|going) to bed|bedtime|(?:ate|eat) (?:breakfast|lunch|dinner)|(?:brush(?:ed)? )(?:my )?teeth|wake up|woke up|sleep|slept|(?:had |have )?(?:breakfast|lunch|dinner)|(?:drink|drank) water|(?:got |get )ready for bed',
  ].join('|')})${WHEN}$`,
);
/** O que vem antes e depois e não muda o que foi feito: "Já", "Fui", "Hora de"; "quente", "às 22h". */
const LEAD = /^(?:(?:ja|eu|vou|fui|ir|hora de) )+(?=(?:tomar|tomei|almocar|almocei|jantar|jantei|lanchar|lanchei|dormir|dormi|deitar|deitei|escovar|escovei|acordei)\b)/;
const TAIL = /(?: (?:bem )?(?:quente|fri[oa]|gelad[oa]|demorad[oa]|rapid[oa]|mais (?:cedo|tarde)|de noite|da noite|com leite)| (?:as|at) \d{1,2}(?:(?:h|:)\d{0,2}| ?[ap]m)?(?: da (?:manha|noite))?)+$/;
const basic = (x: string) => BASIC.test(x) || BASIC.test(x.replace(LEAD, '').replace(TAIL, '').replace(/^(take|took|had) an? (?:hot|cold|quick|long) /, '$1 a '));
/** Só o básico. "Jantei com a minha avó" e "Almocei no shopping" contam uma história, e ficam. */
export function everyday(title: string): boolean {
  const parts = plain(title).replace(/[.!]/g, '').split(/\s*,\s*(?:e\s+)?|\s+e\s+|\s+and\s+/).map((x) => x.trim()).filter(Boolean);
  return parts.length > 0 && parts.every(basic);
}
