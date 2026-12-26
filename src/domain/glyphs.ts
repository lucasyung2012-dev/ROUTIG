import { plain, type RouteIcon } from './routeIcons';

/*
 * O desenho de cada coisa, pelas palavras: "joguei videogame" é um controle, "fui dormir" é uma lua.
 * Só muda o que se vê; o assunto (`RouteIcon`) continua mandando nas ligações entre objetivos e hábitos.
 *
 * Uma linha por desenho: `nome: palavra, palavra`. "abc*" vale para qualquer final; "abc?" é palavra fraca
 * (verbo, pessoa ou lugar), usada só quando nada mais específico aparece, e "abc??" é mais fraca ainda. O plural é automático.
 */
const TABLE = `
#game
gamepad-2: videogame, video game, game*, jogo?, jogar?, joguei?, jogando?, jogatina, roblox, fortnite, fifa, nintendo, switch, zelda, mario, steam, colisao, valorant, free fire, play games
joystick: joystick, fliperama, arcade, playstation, ps5, ps4, xbox
pickaxe: minecraft, minerar, mining
dices: tabuleiro, dado, banco imobiliario, rpg, board game, dice, ludo, monopoly
spade: baralho, cartas, uno, poker, truco, buraco, card game
crown: xadrez, chess, dama, rei, rainha, king, queen
puzzle: quebra-cabeca, quebra cabeca, puzzle, lego, enigma, cubo magico
swords: rpg de luta, batalha, duelo, battle, boss, chefao
trophy: campeonato, torneio, trofeu, ganhar, venci, tournament, trophy, championship
ghost: halloween, fantasma, terror, ghost, horror
wand-sparkles: magica, truque, magic, harry potter
#code
code-xml: aplicativo*, app, programar, programei, programando, codigo, codar, coding, code, site, website, desenvolver, desenvolvi, develop*, routig, script, frontend, html, css, javascript, python
bug: bug, corrigir bug, erro do, debug
bot: robo, claude, chatgpt, gpt, ia?, inteligencia artificial, robot*, ai, bot, gemini, automacao
database: banco de dados, database, planilha de dados, sql, firebase
git-branch: github, git, commit, pull request
server: servidor, server, cloudflare
cpu: processador, hardware, placa de video, arduino, chip
laptop: notebook, laptop, macbook, computador?, computer?
monitor: monitor, pc, desktop
keyboard: digitar, digitacao, teclar, typing
smartphone: celular, telefone, tela, phone, screen*, iphone, tiktok, instagram, redes sociais, social media
tablet: ipad, tablet
wifi: wifi, wi-fi, internet, roteador
hard-drive: hd, backup, pendrive, armazenamento, storage
cloud-upload: publicar, publiquei, subir para, upload, deploy, publish
printer: imprimir, imprimi, impressora, print
battery-charging: carregar o, bateria do celular, carregador, charge
qr-code: qr code, pix?
mouse-pointer-click: mouse, clicar
rocket: lancar, lancei, lancamento, foguete, launch, rocket
wrench: consertar, consertei, conserto, manutencao, oficina, arrumar o carro, repair, fix
hammer: martelo, marcenaria, construir, construi, build
settings: configurar, configurei, configuracao, setup, settings
#sleep
moon: dormir, dormi, sono, sleep*, slept, deitar, deitei, ir pra cama, bedtime
alarm-clock: acordar, acordei, levantar, levantei, despertador, wake*, woke, alarm
bed-double: arrumar meu quarto, arrumar o quarto, arrumei meu quarto, arrumei o quarto, cama, quarto?, bed, bedroom?, lencol
bed-single: cochilo, soneca, cochilei, descansar?, descansei?, nap, rest?
armchair: relaxar, relaxei, relax*, sofa, nao fazer nada, chill, poltrona
#food
utensils: almoco*, almocar, almocei, jantar, jantei, janta, comer?, comi?, refeicao, restaurante, lunch, dinner, eat?, meal, restaurant
coffee: cafe, cafezinho, cappuccino, cafeteria, coffee, cafe da manha, breakfast, brunch
pizza: pizza*
barbecue: churrasqueira, grelha, churrasco com, grill
pancakes: panqueca, pancake
waffle: waffle
toast: torrada, tapioca, toast
pie: empada, empadao, pie
onion: cebola, onion
garlic: alho, garlic
pumpkin: abobora, pumpkin
lemon: limao, limonada, lemon*
peach: pessego, peach
pear: pera, pear
coconut: coco, agua de coco, coconut
pineapple-ring: abacaxi, pineapple
hamburger: hamburguer, burger, mcdonald*, burger king, x-burguer, hamburg*
hot-dog: cachorro-quente, cachorro quente, hot dog, salsicha
beef: churrasco, carne, bife, picanha, barbecue, steak, meat
fish: peixe, sushi de peixe, pescar, pesca, pescaria, aquario, fish*
sushi: sushi, temaki, comida japonesa, japa
drumstick: frango, galinha, chicken, coxinha
ham: presunto, ham
egg-fried: ovo, omelete, egg
sandwich: sanduiche, lanche*, lanchar, lanchei, misto quente, sandwich, snack
soup: sopa, caldo, ramen, lamen, miojo, macarrao, massa, soup, pasta, noodle, espaguete
salad: salada, salad, comer saudavel, dieta, diet
croissant: croissant, pao*, padaria, bread, bakery
cake-slice: bolo, torta, sobremesa, doce, cake, dessert, pudim
cookie: biscoito, bolacha, cookie
donut: donut, rosquinha
candy: bala, chiclete, pirulito, candy, acucar, sugar
bean: chocolate, feijao, feijoada, bean, cacau
ice-cream-cone: sorvete, gelato, ice cream, sorveteria, acai
popcorn: pipoca, popcorn
apple: fruta, maca, fruit, apple
banana: banana, vitamina de banana
cherry: cereja, cherry
grape: uva, grape
citrus: laranja, tangerina, mexerica, orange
strawberry: morango, strawberr*
watermelon: melancia, watermelon
carrot: cenoura, legume, verdura, vegetable, carrot
milk: leite, milk, iogurte, yogurt
glass-water: agua, water, beber, bebi, litro, litros, copo, copos, hidratar, hidratacao
cup-soda: refrigerante, coca, coca-cola, suco, soda, juice, milkshake, guarana
cup-bubble-tea: bubble tea, cha gelado
mug-teabag: cha, tea, chimarrao
wine: vinho, wine, toast to
chef-hat: cozinhar, cozinhei, receita, culinaria, cook*, recipe
cooking-pot: panela, fazer comida, fazer o almoco, fazer o jantar, brigadeiro
microwave: esquentar, micro-ondas, microondas, microwave
refrigerator: geladeira, fridge
#sport
dumbbell: academia, treino, treinar, treinei, musculacao, gym, workout, exercicio?, exercise?, malhar, malhei, peso
biceps-flexed: flexao, flexoes, barra fixa, abdominal, prancha abdominal, forca, push-up, pushup, calistenia, muscle, strength
soccer-ball: futebol, futsal, bola?, joguei bola, jogar bola, soccer, football, flamengo, corinthians, palmeiras, sao paulo fc, copa do mundo
goal-net: gol, goleiro, penalti
tennis-racket: tenis, beach tennis, tennis, padel, badminton, squash, ping pong, tenis de mesa, raquete, frescobol
dribbble: basquete, basketball, nba, basket
volleyball: volei*, volleyball, queimada
rugby: rugby, futebol americano, nfl
hockey: hoquei, hockey
cricket-ball: beisebol, baseball, taco, cricket
waves-ladder: natacao, nadar, nadei, piscina, swim*, pool
flippers: mergulho, mergulhar, snorkel, dive, diving
surfboard: surf*, bodyboard
ship-wheel: remo, vela, iate, sailing, rowing
bike: bike, bicicleta, pedalar, pedalei, ciclismo, cycling, bicycle
sneaker: correr, corri, corrida, run, running, ran, jogging, maratona, comprar tenis, sneaker
footprints: caminhar, caminhei, caminhada, andar?, andei?, passos, passear?, passeei?, walk*, steps, trilha, hike, hiking
skis: esqui*, ski*
snowboard: snowboard
snowflake: neve, patinacao, patinar, patins, frio, snow, skating, frozen
golf-driver: golfe, golf
target: arco e flecha, mira, tiro ao alvo, archery, meta?, goal?
shield: luta, lutar, judo, karate, jiu-jitsu, jiu jitsu, boxe, muay thai, capoeira, taekwondo, boxing, defesa pessoal
person-standing: alongar, alongamento, alonguei, postura, stretch*, pilates, ginastica, danca, dancar, dancei, dance, ballet
flower-lotus: yoga, ioga, meditar, meditei, meditacao, meditat*, mindfulness
timer: cronometro, pomodoro, timer, foco, focus
medal: medalha, medal, competicao, competition
flag: linha de chegada, bandeira, corrida de carro, formula 1, f1
motor-racing-helmet: kart, automobilismo, moto gp
#music
guitar: violao, guitarra, ukulele, cavaquinho, baixo, guitar, bass
piano: piano, teclado, orgao, keyboard lesson
drum: bateria, percussao, tambor, cajon, drum*
mic-vocal: cantar, cantei, canto, coral, karaoke, sing*, choir, voz
music: musica, violino, flauta, saxofone, violoncelo, music, song, violin, flute, instrumento, orquestra, banda
headphones: ouvir, ouvi, escutar, escutei, fone, spotify, listen*, playlist, album
podcast: podcast
radio: radio
disc-3: vinil, dj, disco, mixar, beat
audio-lines: gravar, gravei, gravacao de voz, audio, record
#language
languages: idioma, lingua, alemao, frances, espanhol, italiano, ingles, coreano, japones, german, english, french, spanish, language, duolingo, vocabulario, traduzir, traducao
chinese-character: chines, mandarim, chinese, mandarin, ideograma
speech: conversacao, pronuncia, falar em publico, oratoria, speaking
#study
graduation-cap: estudar?, estudei?, estudo?, aula?, study?, class?, faculdade, vestibular, enem, formatura, universidade, college, curso
backpack: mochila, arrumar a mochila, arrumar minha mochila, arrumei a mochila, arrumei minha mochila, backpack
school: escola?, colegio?, school?, volta as aulas
file-pen: prova, simulado, redacao, exam, test, essay, quiz
notebook-pen: licao, licao de casa, dever de casa, tarefa de casa, homework, exercicios, caderno, trabalho de escola, resumo
calculator: matematica, kumon, conta de, contas de, calculo, algebra, math*, calculator, fracao
triangle-right: geometria, trigonometria, geometry
atom: fisica, physics, quantica
flask-conical: feira de ciencias, science fair, quimica, chemistry, laboratorio, experimento, lab, experiment
microscope: biologia, celula, ciencia, biology, science, microscopio
dna: genetica, dna, evolucao
earth: geografia, mapa mundi, geography, planeta, meio ambiente
landmark: historia, museu, history, museum, roma, governo, politica
scale: direito, advogado, justica, filosofia, sociologia, law, tribunal, philosophy
brain: memorizar, decorar, cerebro, psicologia, aprender?, learn?, flashcard, revisar, revisao, revisei, review
lightbulb: ideia, brainstorm, inventar, idea
presentation: apresentacao, seminario, slides, apresentar, presentation, palestra
library: biblioteca, estante, library
search: pesquisar, pesquisa, pesquisei, procurar, procurei, research, search
telescope: astronomia, telescopio, estrelas, astronomy, espaco
#book
book-open: ler, li, leitura, livro, capitulo, read*, book, chapter, pagina, harry, romance, hunger games, em chamas, catching fire
book-marked: biblia, bible, devocional
newspaper: jornal, noticia, news*, revista, magazine
scroll-text: poema, poesia, contrato, poem
swatch-book: quadrinho, manga, gibi, hq, comic
#home
house: casa?, home?, mudanca de casa
washing-machine: lavar roupa, lavei roupa, roupa suja, maquina de lavar, laundry
dress: vestido, dress
trousers: calca, jeans, bermuda, trousers, pants
socks: meias, socks
hat-baseball: bone, chapeu, cap, hat
tie: gravata, terno, tie
watch: relogio, watch
pillow: travesseiro, pillow
bucket: balde, lavar o carro, bucket
toolbox-2: ferramenta, caixa de ferramentas, toolbox, tools
shirt: me trocar, me troquei, trocar de roupa, me arrumar, me arrumei, me vestir, roupa, uniforme, camisa, camiseta, clothes, uniform, guarda-roupa, vestir
iron: passar roupa, ferro de passar, ironing
dishwasher: louca, lavar a louca, lavar louca, prato, dish*
brush-cleaning: limpar, limpei, limpeza, faxina, varrer, varri, aspirar, passar pano, clean*, sweep, vacuum
sofa: sala de estar, moveis, movel, sala, furniture
package: encomenda, entrega?, pacote, correio, amazon, package, delivery, caixa
trash-2: lixo, jogar fora, garbage, trash
recycle: reciclar, reciclagem, recycl*
archive: organizar?, organizei?, arrumar?, arrumei?, arrumacao, guardar?, organize?, tidy
lamp-desk: lampada, luminaria, luz, lamp
paint-roller: parede, pintar a casa, pintar o quarto, reforma
key-round: chave, key, senha, password
door-open: sair de casa, chegar em casa, cheguei em casa, voltei?, voltamos?, voltou?
air-vent: ar-condicionado, ar condicionado
flower-2: jardim, jardinagem, flor*, garden*, flower
cactus: cacto, suculenta, cactus
sprout: planta, plantar, regar, horta, plant*, mudinha
#health
heart-pulse: medico, medica, consulta?, exame, exame de sangue, doctor, check-up, cardiologista
tooth: dentista, dente, aparelho, ortodontista, dentist, teeth, tooth, escovar, escovei, fio dental, floss
hospital: hospital, pronto-socorro, internar, emergencia, emergency
stethoscope: clinica, pediatra, oculista, dermatologista, fisioterapia, fisio, ortopedista, clinic
pill: remedio, vitamina, antibiotico, medicine, vitamin, pill, creatina, suplemento
syringe: vacina, injecao, vaccin*, vaccine
bandage: machuquei, machucado, curativo, bandage, injury
thermometer: febre, gripe, doente, fever, sick, flu, resfriado
eye: olho, colirio, eye
glasses: oculos, lente de contato, glasses
ear: ouvido, ear, otorrino
hand-heart: terapia, psicologo, psicologa, therapy, ajudar, ajudei, voluntari*, doar, doacao, help, volunteer
shower-head: banho, tomar banho, shower, chuveiro
bath: banheira, bathtub, spa
droplets: lavar o rosto, rosto, hidratante, skincare, face wash, creme
soap-bar: lavar as maos, sabonete, soap
scissors: cabelo, cabeleireiro, barbeiro, corte de cabelo, cortar, haircut, barber, salao, unha
razor: barba, barbear, depilar, shave
wind: respirar, respiracao, respirei, breath*, vento, wind
toilet: banheiro, toilet
cigarette-off: parar de fumar, cigarro, smoking
weight: me pesar, emagrecer, balanca, weigh
sun-medium: protetor solar, tomar sol, tomei sol, sunscreen, sol, sun
#trip
plane: viagem, viajar, viajei, voo, aeroporto, aviao, trip, flight, travel, airport
luggage: mala, fazer a mala, arrumar a mala, bagagem, pack*, luggage, hotel, pousada
car: carro, dirigir, dirigi, estrada, uber, taxi, carona, car, drive
bus: transporte, passagem, onibus, busao, excursao, bus
train-front: trem, metro, train, subway
ship: navio, cruzeiro, barco, balsa, ship, boat
fuel: gasolina, posto, abastecer, gas station
traffic-cone: transito, traffic
tree-palm: praia, ilha, beach, litoral, ferias, vacation, holiday, caribe
tent-tree: acampar, acampamento, barraca, camp*
mountain: montanha, escalar, escalada, cachoeira, climb*, mountain
map: mapa, roteiro, city tour, map
map-pin: endereco, encontro em, visitar?, visitei?, visit?, visita?
compass: explorar, aventura, escoteiro, explore, adventure
ferris-wheel: parque de diversao, parque de diversoes, roda gigante, amusement park, disney
roller-coaster: montanha-russa, montanha russa, roller coaster, hopi hari, beto carrero
trees: parque, floresta, natureza, park, forest, nature, sitio, fazenda, ibirapuera
building-2: predio, cidade, apartamento, building, city
castle: castelo, castle
anchor: porto, marina, ancora, anchor
binoculars: safari, observar passaros, binoculars
ufo: disco voador, extraterrestre, alien, ufo
#party
cake: aniversario, birthday, parabens
party-popper: festa, party, comemorar, comemoracao, celebrate, ano novo, ano-novo, reveillon, new year
tree-pine: natal, christmas, arvore de natal
gift: presente, gift, amigo secreto, lembrancinha
egg: pascoa, ovo de pascoa, easter
gem-ring: casamento, noivado, wedding
clapperboard: cinema, filme, movie, gravar video, filmar, editar video
tv: assistir?, assisti?, serie, netflix, televisao, tv, anime, series, watch?, youtube, novela, desenho animado
theater: teatro, peca de teatro, theater, atuar
ticket: ingresso, show, concerto, concert, festival, ticket, estadio, circo
venetian-mask: carnaval, fantasia, carnival
heart: namorar, namorada, namorado, dia dos namorados, valentine, love, encontro romantico
users: familia, amigos, amigo?, amiga?, reuniao de familia, turma?, primo?, prima?, grupo?, family, friend?, churrasco com
user: mae?, mom?, avo?, vovo?, vo?, grandma?, pai?, irmao?, irma?, tio?, tia?, dad?, brother?, sister?
handshake: conhecer, conheci, encontrar?, encontrei?, reuniao, meeting, entrevista, interview
baby: bebe, baby, nascimento
church: igreja, missa, culto, church, velorio, enterro, rezar, orar, rezei, orei, pray*
#animal
bat: morcego, batman, bat
dog: cachorro, dog, cao, filhote, passear com o cachorro, pet, puppy
cat: gato, cat, gatinho, kitten
bird: passaro, passarinho, calopsita, papagaio, bird
rabbit: coelho, rabbit, bunny
turtle: tartaruga, turtle, jabuti
rat: hamster, rato, ramster, mouse de estimacao
horse-head: cavalo, hipismo, equitacao, horse*
paw-print: veterinario, racao, zoologico, zoo, vet, petshop, pet shop, animais, animal
butterfly: borboleta, butterfly
bee: abelha, mel, bee
spider: aranha, spider, homem-aranha
owl: coruja, owl
penguin: pinguim, penguin
frog-face: sapo, frog
shark: tubarao, shark
whale: baleia, golfinho, whale, dolphin
crab: caranguejo, siri, crab
elephant: elefante, elephant
pig: porco, pig
cow-head: vaca, boi, cow
squirrel: esquilo, squirrel
#money
wallet: dinheiro, mesada, carteira, money, allowance, gasto*, gastar, gastei
banknote: pagar, paguei, pagamento, salario, pay*, salary, bill
piggy-bank: economizar, poupar, poupanca, guardar dinheiro, cofrinho, save money, savings
credit-card: cartao, credito, card, assinatura
vault: banco, bank
trending-up: investir, investimento, acoes, bolsa de valores, invest*, stocks
shopping-cart: mercado, supermercado, feira, comprar?, comprei?, compras, groceries, supermarket, buy?, shopping list
shopping-bag: shopping, loja, store, mall
store: vender, vendi, lojinha, sell
receipt: conta de luz, boleto, imposto, nota fiscal, invoice, taxes
#art
palette: pintar, pintei, pintura, arte, artes, aquarela, paint*, art, watercolor
pencil: desenhar, desenhei, desenho, draw*, sketch, rascunho
pen-line: escrever, escrevi, diario, journal, write, writing, carta, gratidao, gratitude, assinar
camera: foto, fotografia, fotografar, camera, photo*, fotos
video: video, youtube video, live, videoaula, chamada de video, zoom, video call
image: imagem, papel de parede, wallpaper, poster, cartaz
origami: origami, dobradura, papercraft
yarn-ball: croche, trico, crochet, knit*
scissors-line-dashed: costura, costurar, recortar, sew*, artesanato, craft
box: 3d, impressao 3d, blender, modelagem, modelar
drafting-compass: arquitetura, projeto de design, planta baixa, engenharia, design
sparkles: melhorar, melhorei, caprichar, polish, polir, improve
#talk
phone: ligar para, ligar pra, telefonar, telefonema, liguei, call
mail: email, e-mail, responder email, inbox
message-circle: mensagem, whatsapp, conversar, conversei, conversa, message, text, chat, discord, responder, desculpa
send: enviar, mandar?, mandei?, send?
megaphone: anuncio, divulgar, avisar, announce
#work
briefcase: trabalhar??, trabalhei??, trabalhando??, trabalho?, emprego, estagio, escritorio, work??, job, office
list-checks: lista, planejar, planejei, planejamento, checklist, plan*, tarefas
calendar-days: agenda, calendario, calendar, agendar, marcar?
file-text: documento, formulario, relatorio, curriculo, document, report, form, resume
id-card: rg, passaporte, identidade, carteirinha, passport, matricula
folder: pasta, arquivo, folder
check-check: terminar??, terminei??, acabar??, finalizar??, finish??, finished??, concluir??, entregar??, entreguei??
play: comecar??, comecei??, start??, iniciar??
hourglass: esperar, esperei, fila, wait*
clock: hora, atraso, horario
shield-check: seguranca, bloquear, security
#nature
snowman: boneco de neve, snowman
cloud-rain: chuva, choveu, chovendo, rain*
sunrise: nascer do sol, manha?, sunrise, morning?
sunset: por do sol, tarde?, sunset
flame: fogueira, vela acesa, streak, sequencia, fire
leaf: folha, vegano, vegetariano, vegan, sustentavel
umbrella: guarda-chuva, guarda-sol, umbrella
star: estrela
smile: feliz, sorrir, piada, happy, brincar, brinquei, brincadeira
`;

export interface Glyph {
  name: string;
  group: string;
}
interface Entry extends Glyph {
  /** Mais alto manda mais: expressão, palavra, palavra fraca. */
  weight: number;
}

const exact = new Map<string, Entry>();
const starts: Array<[string, Entry]> = [];
export const GLYPHS: Glyph[] = [];
let longest = 1;
{
  let group = '';
  for (const line of TABLE.trim().split('\n')) {
    if (line.startsWith('#')) {
      group = line.slice(1);
      continue;
    }
    const cut = line.indexOf(':');
    const name = line.slice(0, cut);
    GLYPHS.push({ name, group });
    for (const raw of line.slice(cut + 1).split(',')) {
      const weak = raw.endsWith('??') ? 0.5 : raw.endsWith('?') ? 1 : 0;
      const word = raw.replace(/[?*]+$/, '').replace(/-/g, ' ').trim();
      const size = word.split(' ').length;
      longest = Math.max(longest, size);
      const entry: Entry = { name, group, weight: weak || (size > 1 ? 3 : 2) };
      if (raw.endsWith('*')) starts.push([word, entry]);
      else if (!exact.has(word)) exact.set(word, entry);
    }
  }
}
const lookup = (w: string): Entry | undefined => {
  const hit = exact.get(w) ?? (w.length > 3 ? (exact.get(w.replace(/s$/, '')) ?? exact.get(w.replace(/es$/, '')) ?? exact.get(w.replace(/oes$/, 'ao'))) : undefined);
  return hit ?? starts.find(([s]) => w.startsWith(s))?.[1];
};

const memo = new Map<string, Glyph | null>();
/** O desenho que mais parece com o texto. Na dúvida, o que foi dito primeiro. */
export function glyphFor(text: string): Glyph | null {
  const had = memo.get(text);
  if (had !== undefined) return had;
  const words = plain(text).split(/[^a-z0-9]+/).filter(Boolean);
  let best: Entry | null = null;
  for (let i = 0; i < words.length; i++)
    for (let n = Math.min(longest, words.length - i); n > 0; n--) {
      const e = lookup(words.slice(i, i + n).join(' '));
      if (e && e.weight > (best?.weight ?? 0)) best = e;
    }
  if (memo.size > 2000) memo.clear();
  const out = best && { name: best.name, group: best.group };
  memo.set(text, out);
  return out;
}

/** Num livro, o título engana ("Jogos Vorazes" não é videogame): fica o desenho de livro. */
export const glyphOf = (text: string, icon: RouteIcon): Glyph | null => (icon === 'book' ? null : glyphFor(text));
