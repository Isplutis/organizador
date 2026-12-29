// Sextas com a Lavinia (v2.60.0): uma ideia por sexta, de 08/01 a 31/12/2027. [nome, tipo, gasto, o que deixar pronto]
// Até março nada passa de gasto baixo (meses de reserva). Ele não tem carro e joga futebol no sábado às 07:00: nada que acabe tarde.
// A partir de março ela estuda em outra cidade: viaja no domingo e volta na sexta à tarde. As sextas são sempre juntos; o que deixar pronto cabe a ele, durante a semana.
export const INICIO_SEXTAS = '2027-01-08';
export const TIPOS = { cozinha: '🍳 Cozinhar juntos', casa: '🏠 Em casa', sair: '🌙 Sair', jogo: '🎲 Jogo' };
export const GASTOS = { s: 'sem gasto', b: 'gasto baixo', m: 'gasto médio' };
export const SEXTAS = [
  // janeiro
  ['Pizza feita do zero, cada um monta a sua metade', 'cozinha', 'b', 'Comprar farinha, fermento, queijo e os recheios'],
  ['Escrever a lista de 27 coisas para fazer juntos em 2027', 'casa', 's', 'Papel, caneta e uma sobremesa'],
  ['Piquenique noturno na sala, só com luz de velas', 'casa', 'b', 'Velas, manta e petiscos'],
  ['Passeio longo com a Lua e sorvete no caminho', 'sair', 'b', 'Ver qual sorveteria fica no caminho'],
  // fevereiro
  ['Bailinho de Carnaval em casa: cada um monta metade da playlist', 'casa', 's', 'Escolher 10 músicas cada um'],
  ['Noite de hambúrguer artesanal', 'cozinha', 'b', 'Comprar pão, carne e queijo'],
  ['Campeonato de jogos de tabuleiro ou baralho, quem perde faz o café de sábado', 'jogo', 's', 'Separar 3 jogos'],
  ['Cinema em casa com pipoca de panela; ela escolhe o filme', 'casa', 's', 'Milho de pipoca e celulares longe'],
  // março
  ['Montar a caixa de fotos: escolher as 30 melhores de vocês', 'casa', 'b', 'Separar as fotos do celular durante a semana'],
  ['O jantar preferido dela pronto na mesa, como boas-vindas', 'cozinha', 'b', 'Comprar tudo até quinta e combinar o horário'],
  ['Jantar de despedida do verão num lugar que vocês já amam', 'sair', 'b', 'Escolher o lugar e ver se precisa reservar'],
  ['Sexta-feira Santa: bacalhau ou peixe assado a quatro mãos', 'cozinha', 'b', 'Comprar o peixe até quarta; bacalhau precisa dessalgar'],
  // abril
  ['Noite japonesa: temaki montado na mesa', 'cozinha', 'b', 'Comprar alga, arroz, peixe ou legumes e shoyu'],
  ['Conhecer um restaurante de um país que vocês nunca provaram', 'sair', 'm', 'Escolher e reservar até quarta'],
  ['Noite de massas: fazer o macarrão em casa', 'cozinha', 'b', 'Farinha, ovos e o molho escolhido'],
  ['Barzinho com música ao vivo, cedo', 'sair', 'm', 'Ver a programação e o horário do show'],
  ['Spa em casa: escalda-pés, máscara e massagem nos dois', 'casa', 'b', 'Comprar sais ou óleo e separar toalhas'],
  // maio
  ['Cinema de verdade, com pipoca grande', 'sair', 'm', 'Escolher a sessão mais cedo e comprar antes'],
  ['Noite mexicana: tacos e guacamole', 'cozinha', 'b', 'Tortilhas, abacate, carne ou feijão'],
  ['Pintar juntos: os dois pintam o mesmo tema e trocam os quadros', 'casa', 'b', 'Duas telas pequenas, tinta e pincel'],
  ['Feira gastronômica ou food trucks', 'sair', 'm', 'Ver se tem alguma na cidade nesta semana'],
  // junho
  ['Fondue ou caldos para abrir o frio', 'cozinha', 'b', 'Queijo ou legumes, pão e chocolate'],
  ['Véspera do Dia dos Namorados: jantar especial e uma carta escrita à mão', 'sair', 'm', 'Reservar com duas semanas e escrever a carta'],
  ['Festa junina, na rua ou em casa', 'sair', 'b', 'Procurar uma festa; sem festa, canjica e milho em casa'],
  ['Maratona de uma série nova: 3 episódios debaixo da coberta', 'casa', 's', 'Cada um indica uma série; sorteio decide'],
  // julho
  ['Boliche, sinuca ou fliperama', 'sair', 'm', 'Ver horário e preço antes'],
  ['Noite de sopas e pão caseiro', 'cozinha', 'b', 'Deixar a massa do pão pronta na véspera'],
  ['Quebra-cabeça grande com música, começar e deixar montado', 'jogo', 'b', 'Um de 500 ou 1.000 peças'],
  ['Noite de sobremesas: provar três e dar nota', 'casa', 'b', 'Comprar os doces na quinta ou na sexta de manhã'],
  ['Planejar juntos a próxima viagem no mapa', 'casa', 's', 'Mapa ou notebook e uma bebida quente'],
  // agosto
  ['Desafio da geladeira: jantar só com o que já tem em casa', 'cozinha', 's', 'Não pode comprar nada'],
  ['Teatro, stand-up ou show pequeno', 'sair', 'm', 'Comprar o ingresso com uma semana'],
  ['Karaokê em casa', 'casa', 's', 'YouTube na TV e uma lista de músicas'],
  ['Rodízio à escolha dela', 'sair', 'm', 'Ela escolhe até quarta'],
  // setembro
  ['Noite do vinho ou do suco: provar três às cegas e dar nota', 'casa', 'b', 'Três garrafas pequenas e queijo'],
  ['Recriar o primeiro encontro de vocês', 'sair', 'm', 'Combinar o lugar, a comida e a música daquele dia'],
  ['Aprender uma dança por vídeo: forró ou samba', 'casa', 's', 'Escolher uma aula de iniciante e abrir espaço na sala'],
  ['Noite de primavera: lanche num banco de praça, com a Lua', 'sair', 'b', 'Água da Lua e lanches; ver a previsão'],
  // outubro
  ['Comida de infância: cada um faz a sua receita preferida', 'cozinha', 'b', 'Pedir a receita para a família'],
  ['Concerto, exposição ou evento cultural à noite', 'sair', 'b', 'Ver a agenda cultural da semana'],
  ['Noite de videogame para dois', 'jogo', 's', 'Escolher um jogo cooperativo'],
  ['Hamburgueria ou pizzaria mais bem avaliada que ainda não conhecem', 'sair', 'm', 'Cada um indica uma; sorteio decide'],
  ['Halloween: filme de suspense, doces e luz apagada', 'casa', 'b', 'Doces e o filme escolhido'],
  // novembro
  ['Noite árabe: esfirra, homus e pão sírio', 'cozinha', 'b', 'Grão-de-bico, tahine e massa'],
  ['Noite de grelhados num lugar novo', 'sair', 'm', 'Escolher e reservar até quarta'],
  ['Escape room ou jogo de mistério', 'jogo', 'm', 'Reservar o horário; em casa, baixar um caso para imprimir'],
  ['Noite sem telas: velas, música e conversa sobre o ano', 'casa', 's', 'Celulares desligados às 20:00'],
  // dezembro
  ['Montar a decoração de Natal com música e chocolate quente', 'casa', 'b', 'Separar as caixas de enfeites'],
  ['Passeio para ver as luzes de Natal', 'sair', 'b', 'Ver quais ruas e praças estão enfeitadas'],
  ['Biscoitos de Natal decorados, para comer e para dar', 'cozinha', 'b', 'Farinha, manteiga e confeitos'],
  ['Véspera de Natal: trocar uma carta ou presente feito à mão', 'casa', 's', 'Começar a fazer duas semanas antes'],
  ['Réveillon: reler a lista das 27 coisas de 2027 e escrever a de 2028', 'casa', 's', 'Achar a lista de 15/01']
];
// para o botão "Trocar"
export const RESERVA = [
  ['Café da manhã no jantar: panqueca, ovos e frutas', 'cozinha', 'b', 'Ovos, leite, farinha e frutas'],
  ['Stop, mímica ou adivinhação, melhor de cinco', 'jogo', 's', 'Papel e caneta'],
  ['Caminhada noturna com a Lua por um caminho novo', 'sair', 's', 'Escolher uma rua iluminada'],
  ['Noite de espetinhos em casa', 'cozinha', 'b', 'Carne, legumes, queijo e palitos'],
  ['Documentário sobre um lugar que querem conhecer, com um prato de lá', 'casa', 'b', 'Escolher o lugar juntos'],
  ['Pastel e caldo de cana na feira ou na pastelaria', 'sair', 'b', 'Ver qual abre à noite'],
  ['Leitura em voz alta: um capítulo cada', 'casa', 's', 'Escolher um livro curto'],
  ['Sobremesa difícil: petit gâteau ou cheesecake', 'cozinha', 'b', 'Comprar os ingredientes'],
  ['Sessão de fotos de vocês com a Lua', 'casa', 's', 'Roupa combinando e boa luz'],
  ['Livraria ou loja de plantas: um escolhe para o outro, até R$ 30', 'sair', 'b', 'Ver se fica aberta à noite'],
  ['Quiz sobre vocês dois: 15 perguntas cada', 'jogo', 's', 'Escrever as perguntas durante a semana'],
  ['20 perguntas para se conhecer de novo, sem celular', 'casa', 's', 'Cada um escreve 10 perguntas'],
  ['Noite de crepes, salgados e doces', 'cozinha', 'b', 'Farinha, ovos, leite e recheios']
];
// Presente do mês (v2.61.0), de janeiro a dezembro de 2027: [nome, gasto, o que deixar pronto, dia de entregar se não for a última sexta]
export const PRESENTES = [
  ['Carta à mão com 10 coisas que você admira nela', 's', 'Anotar uma por dia no começo do mês'],
  ['Livro usado com uma dedicatória', 'b', 'Descobrir um que ela queira ler'],
  ['Kit para a cidade nova: caneca, foto de vocês e um bilhete para cada dia da primeira semana', 'b', 'Imprimir a foto e escrever os bilhetes'],
  ['Playlist de vocês, com o motivo de cada música', 's', 'Escolher 12 músicas'],
  ['Flores na sexta em que ela chega', 'b', 'Encomendar na véspera'],
  ['Presente do Dia dos Namorados: algo que ela citou durante o ano', 'm', 'Comprar até o começo do mês', '11'],
  ['Manta ou meia bem quente para levar', 'b', 'Escolher a cor que ela gosta'],
  ['Vale-noite: ela escolhe tudo e você organiza', 's', 'Fazer o vale à mão'],
  ['Planta pequena para o quarto de lá', 'b', 'Escolher uma fácil de cuidar e de levar'],
  ['Caixa com os doces preferidos dela para levar no domingo', 'b', 'Montar até sexta'],
  ['Fotolivro de 2027', 'm', 'Escolher as fotos até o dia 5; a impressão demora'],
  ['Presente de Natal escolhido por uma pista que ela deu', 'm', 'Anotar as pistas durante o ano', '24']
];
