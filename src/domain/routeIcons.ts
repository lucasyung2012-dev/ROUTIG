/** Desenho de cada parada da rota, adivinhado pelo nome (sem perguntar nada). */
export const ROUTE_ICONS = ['food', 'health', 'trip', 'party', 'sport', 'music', 'language', 'game', 'code', 'book', 'study', 'task', 'habit', 'star'] as const;
export type RouteIcon = (typeof ROUTE_ICONS)[number];

/** Minúsculas e sem acento, para comparar palavras. */
export const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const WORDS: Array<[RouteIcon, RegExp]> = [
  ['health', /\b(dentista|medic[oa]|consulta|exame de|vacina|terapia|psicolog|oculista|hospital|doctor|dentist)/],
  ['food', /\b(almoc[oae]|lanchar|lanchei|jantar|cafe da manha|churrasco|pizza|lanche|restaurante|brunch|lunch|dinner|breakfast)/],
  ['trip', /\b(viagem|viaj[a-z]+|praia|voo|aeroporto|acampar|acampamento|hotel\b|hoteis\b|pousada|resort|hostel|chale\b|airbnb|sitio\b|chacara|trips?\b|flight|travel)/],
  ['party', /\b(festa|comemora|reveillon|aniversario|casamento|shows?\b|cinema|natal|ano novo|ano-novo|passeio|familia|amigos|party|birthday|movie)/],
  ['sport', /\b(academia|treino|treinar|esporte|futebol|tenis|natacao|corrida|correr|basquete|volei|bike|luta|gym|workout|run(?:s|ning)?\b)/],
  ['music', /\b(violao|guitarra|piano|musica|cantar|bateria|ukulele|guitar|music)/],
  ['language', /\b(alemao|chines|mandarim|ingles|espanhol|frances|japones|coreano|italiano|idioma|german|chinese|english|spanish|french)/],
  ['book', /\b(ler|leitura|livro|capitulo|read(?:s|ing)?\b|book)/],
  ['game', /\b(jogo|game|colisao)/],
  ['code', /\b(apps?\b|aplicativo|site|programar|codigo|desenvolver|code)/],
  ['study', /\b(prova|estudar|trabalho de|escola|aula|licao|redacao|matematica|fisica|quimica|historia|geografia|study|exam|class|homework)/],
];

export function iconFor(text: string, fallback: RouteIcon = 'star'): RouteIcon {
  const p = plain(text);
  return WORDS.find(([, re]) => re.test(p))?.[0] ?? fallback;
}
