/**
 * Os verbos no passado de "eu", tirados do dicionário. A regra "termina em ei" não separa "procurei" (passado)
 * de "comprarei" (futuro), nem sabe que "transmiti" é verbo e "sushi" não é.
 */
const REI = new Set((
  'mascar abeir aceler aclar acucar admir adulter aglomer aligeir alter ampar apar apoder aspir assever atir azar beir cheir colabor compar conglomer consider ' +
  'conspir cooper declar degener deliber delir depar depauper desampar desconsider desesper desmascar desoner desvair dilacer dispar empoleir encar ' +
  'encarcer encer entrincheir enumer equipar escancar esmer esper espir estir exager exar exasper exoner expir exuber ger gir imper inspir inteir iter ' +
  'joeir liber lider maneir mir moder numer obliter oner oper pair paquer par peneir persever pir ponder prepar preponder prolifer prosper recuper ' +
  'redispar refriger regener reiter remuner renumer repar respir retemper retir reverber revir sar separ super suspir temper tir toler transpir vener vir ' +
  'vocifer zer '
).trim().split(' '));
const IR = new Set((
  'orei consegui segui persegui prossegui distingui extingui ergui ' +
  'abasteci abati aboli aborreci abrangi abri absolvi absorvi acendi acolhi acometi aconteci acorri acresci acudi acupremi aderi admiti adoeci ' +
  'adormeci adquiri adstringi adverti aferi afligi agi agradeci agredi aguerri aludi alvoreci amadureci amanheci amoleci amorteci anoiteci antecedi ' +
  'antevi apareci apendi apercebi apeteci aplaudi apodreci apreendi aprendi aqueci aquiesci arboresci ardi arrefeci arremeti arrependi ascendi aspergi ' +
  'assenti assisti assumi atendi atingi atrevi aturdi auferi bani bati bebi benzi biparti brami brandi buli careci carpi cedi cerni cerzi chovi ' +
  'cindi cingi circunscrevi coagi coalesci cobri coexisti coibi coincidi colhi colidi colori combali combati comedi cometi comi comovi compadeci ' +
  'compareci compeli competi compreendi comprimi comprometi concebi concedi concorri condescendi conduzi conferi confundi conheci consenti consisti ' +
  'constrangi constringi consumi contendi contorci contundi convalesci convenci convergi converti convivi correspondi corri corrigi corrompi cosi cozi ' +
  'cresci cumpri curti cuspi debati decidi decorri decresci deduzi defendi deferi defini degluti demiti demoli denegri dependi depreendi deprimi ' +
  'derreti desapareci desci descobri descolori descomedi descomprimi desconheci descrevi descri descumpri desentendi desentupi desenvolvi desfaleci ' +
  'desferi desguarneci desiludi desimpedi desisti desmedi desmenti desobedeci desoprimi desparzi despedi despendi despercebi despi desprendi desprotegi ' +
  'desservi desuni desvali desvaneci devi devolvi diferi difundi digeri dirigi dirimi discerni discorri discuti dissolvi dissuadi distendi distorci ' +
  'divergi diverti dividi dormi efervesci efloresci elegi emagreci embati embebi embeveci embranqueci embraveci embruteci emergi emiti empalideci ' +
  'empederni empequeneci empobreci empreendi emudeci enalteci encareci enchi encobri encolhi endoideci endureci enegreci enfraqueci enfureci engoli ' +
  'engrandeci enlouqueci enobreci enraiveci enrijeci enriqueci enrubesci ensoberbeci entardeci entendi entorpeci entreabri entreluzi entreouvi entreteci ' +
  'entrevi entristeci entumesci entupi envaideci envelheci envileci envolvi equivali erigi erodi esbafori escapuli escarneci esclareci escolhi escondi ' +
  'escorri escrevi esculpi escureci esmoreci espaireci espargi esparzi espavori espremi esqueci estabeleci estendi estremeci esvaeci esvaneci evadi ' +
  'evolvi exauri excedi exerci exibi exigi eximi existi expandi expedi expeli explodi exprimi faleci fali favoreci fedi fendi feri fervi fingi floresci ' +
  'flori foragi forneci fortaleci fosforesci franzi fremi fugi fulgi fundi garanti gemi guarneci hauri iludi imergi impedi impeli impingi ' +
  'imprimi incidi incorri incumbi incuti indeferi independi induzi inexisti inferi infligi infringi infundi ingeri inibi inqueri inquiri inscrevi inseri ' +
  'insisti insurgi interagi intercedi interferi interrompi intervi introduzi intrometi intumesci invadi inverti investi irrompi jazi lambi lati li ' +
  'medi menti mereci meti mexi mordi morri movi mugi nasci nutri obedeci obscureci ocorri ofendi ofereci omiti oprimi ouvi padeci pareci parti pedi ' +
  'pendi percebi percorri percuti perdi pereci permaneci permiti persisti persuadi pertenci perverti precavi precedi preenchi preestabeleci preferi ' +
  'premi prendi prescindi prescrevi presidi pressenti presumi pretendi preteri prevaleci preveni previ procedi produzi proferi progredi proibi prometi ' +
  'promovi prorrompi protegi provi puni rangi reabasteci reabri readmiti reagi reapareci reassumi rebati recebi recobri recolhi reconduzi reconheci ' +
  'recorri recrudesci redefini redescobri redigi redimi rediscuti reduzi referi refervi refleti refloresci regi regredi reincidi reinvesti rejuvenesci ' +
  'reli remanesci remeti remexi removi renasci rendi renhi reouvi reparti repeli repercuti repeti repreendi reprimi reproduzi requeri residi resisti ' +
  'resolvi resplandeci respondi ressarci resservi ressurgi restabeleci restringi resumi retini retorci retransmiti retroagi retrocedi reuni revendi ' +
  'reverti revesti revi revivesci revivi revolvi ri robusteci rompi rugi sacudi seduzi senti servi sobrescrevi sobrevivi socorri sofri sorri sorti sorvi ' +
  'subdividi subentendi subi submergi submeti subscrevi subsisti subterfugi subverti sucedi sucumbi sugeri sumi superaqueci superintendi supri suprimi ' +
  'surgi surpreendi suspendi tangi teci temi tendi tingi tolhi torci tossi traduzi transcendi transcorri transcrevi transferi transfundi transgredi ' +
  'transi transigi transmiti transpareci tremi tresli umedeci ungi urdi vali varri venci vendi verti vesti vi volvi zumbi zuni '
).trim().split(' '));
/** Terminam como verbo no passado, mas são nomes. */
const NAMES = new Set(
  'sei lei rei hei volei futevolei hoquei ponei joquei jersei trolei nissei sansei issei brunei galilei unifei sidnei ednei vanderlei wanderlei andrei arlei odirlei zwei'.split(' '),
);

/** "Arrumarei" é futuro; "comprei", "tirei" e "procurei" são passado. */
export const isFuture = (w: string): boolean => /^[a-z]+(?:ar|er|ir)ei$/.test(w) && !REI.has(w.slice(0, -2));
/** O verbo regular no passado, sem acento: "nadei", "procurei", "transmiti". */
export const regularPast = (w: string): boolean =>
  !NAMES.has(w) && ((/^(?:[a-z]+[^raeio]|[a-z]+[eio]|[a-z]+[^aei]r)ei$/.test(w) && !/^(?:com|pro|im|su|ex|dis|re|o|de|trans)?porei$/.test(w)) || (w.endsWith('rei') && REI.has(w.slice(0, -2))) || IR.has(w));

/** Terminam como verbo no passado de "ele", mas não são. */
const THINGS = new Set('sou vou dou estou show meu teu seu ceu eu deu pneu museu europeu judeu chapeu trofeu liceu ateneu breu reu veu ateu museu mausoleu camafeu romeu tadeu bartolomeu mateu pigmeu hebreu plebeu fariseu galileu'.split(' '));
/** O que outra pessoa fez, sem acento: "gostou", "comeu", "saiu", "gostaram". */
export const theirPast = (w: string): boolean =>
  !THINGS.has(w) && (/^[a-z]{2,}(?:[^aeio]|[eio])ou$/.test(w) || (/[ei]u$/.test(w) && IR.has(`${w.slice(0, -2)}i`)) || (/^[a-z]+[ei]ram$/.test(w) && IR.has(`${w.slice(0, -4)}i`)) || /^[a-z]{3,}aram$/.test(w) || /^(?:caiu|saiu|fez|foi|deu|veio|teve|disse|trouxe|ficou|quis|soube|viu|leu|foram|fizeram|vieram|deram|disseram|trouxeram|sairam|cairam)$/.test(w));

const ODD_ME = /^(?:fui|fiz|li|vi|ri|tive|estive|dei|pus|trouxe|quis|sai|cai|soube|pude|disse)$/;
/** O que "eu" fiz, sem acento, com os irregulares. */
export const myPast = (w: string): boolean => ODD_ME.test(w) || (regularPast(w) && !isFuture(w));

const ODD_WE: Record<string, string> = { foi: 'fomos', fez: 'fizemos', teve: 'tivemos', deu: 'demos', veio: 'viemos', trouxe: 'trouxemos', quis: 'quisemos', esteve: 'estivemos', disse: 'dissemos', pos: 'pusemos', viu: 'vimos', leu: 'lemos', riu: 'rimos', saiu: 'saímos', caiu: 'caímos', soube: 'soubemos', pode: 'pudemos' };
/** "A gente jogou, comeu e saiu" → "jogamos", "comemos", "saímos". `null` se não é verbo no passado. */
export function toWe(w: string): string | null {
  if (ODD_WE[w]) return ODD_WE[w]!;
  if (!theirPast(w) || /ram$/.test(w)) return null;
  return w.endsWith('ou') ? `${w.slice(0, -2)}amos` : w.endsWith('eu') ? `${w.slice(0, -2)}emos` : w.endsWith('iu') ? `${w.slice(0, -2)}imos` : null;
}
const NOT_WE = /^(?:vamos|temos|estamos|somos|precisamos|devemos|podemos|queremos|iremos|fazemos|moramos|gostamos|achamos|ramos|amamos|lemos|combinamos|marcamos|esperamos|informamos|comunicamos|avisamos|lembramos|convidamos|solicitamos|agradecemos|pedimos|desejamos)$/;
/** "Dirigimos", "embarcamos", "visitamos": o que "nós" fizemos. */
export function wePast(w: string): boolean {
  if (NOT_WE.test(w)) return false;
  if (/^(?:fomos|fizemos|tivemos|demos|viemos|trouxemos|quisemos|estivemos|dissemos|pusemos|vimos|saimos|caimos|rimos|soubemos|pudemos)$/.test(w)) return true;
  if (/^[a-z]{2,}amos$/.test(w)) return regularPast(`${w.slice(0, -4).replace(/c$/, 'qu').replace(/g$/, 'gu')}ei`) || regularPast(`${w.slice(0, -4)}ei`);
  return /^[a-z]+[ei]mos$/.test(w) && IR.has(`${w.slice(0, -4)}i`);
}
