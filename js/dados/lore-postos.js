import { LORE_REGIOES_3A10 } from './lore-regioes.js';
// Lore dos postos (DEPOIS DA QUEDA): página de diário e transmissão de rádio liberadas ao conquistar cada posto.
// x, y: posição no mapa ilustrado (viewBox 354 × 620). trad: tradução quando a transmissão vem em alemão.
export const VALE = [
  { x: 286, y: 566, diario: 'Dia 1. A torre range com o vento, mas é seca. A Lavinia acendeu o fogo e a Lua não saiu de perto dela. Aqui vai ser o nosso Refúgio.', radio: '…aqui é o Farol. Zona segura no topo da Serra do Sinal. Se você ouve isso, ainda dá tempo…' },
  { x: 214, y: 560, diario: 'Restos de uma fogueira na beira do lago. Alguém passou por aqui há pouco. A Lua farejou e abanou o rabo: gente boa, eu espero.', radio: '…quem acendeu a fogueira do lago: deixamos peixe seco na pedra grande. Boa sorte…' },
  { x: 62, y: 548, diario: 'O barco afundou até a cabine. Dentro, uma caixa de ferramentas e um mapa molhado do Vale. Metade das trilhas está riscada.', radio: '…atenção, quem estiver no Vale: a água do lago é boa, mas ferva antes de beber…' },
  { x: 70, y: 404, diario: 'Bombas secas, prateleiras vazias. No escritório, um rádio velho com um adesivo: "frequência 7". Guardei.', radio: '…Hier ist der Leuchtturm. Wir haben Wasser und Brot…', trad: 'Aqui é o Farol. Temos água e pão.' },
  { x: 150, y: 350, diario: 'A ponte caiu no meio. Atravessamos pelas pedras com a Lua no colo. A Lavinia riu de mim pela primeira vez em semanas.', radio: '…a ponte do Vale caiu na última cheia. Atravessem pelas pedras ao sul…' },
  { x: 250, y: 318, diario: 'Cinzas e um cheiro doce de milho queimado. Alguém tentou viver aqui. Deixou um caderno com as contas da colheita, letra caprichada.', radio: '…se encontrar o celeiro, não durma lá. Os Ocos voltam para onde houve fogo…' },
  { x: 292, y: 248, diario: 'A antena ainda está de pé. Com a peça do posto de gasolina, o rádio pegou de novo a segunda voz, a que fala outra língua.', radio: '…Der Nebel kommt am Abend. Bleib im Turm…', trad: 'A névoa chega à noite. Fique na torre.' },
  { x: 196, y: 196, diario: 'A Névoa cobria a capela quando chegamos. Esperamos o sol. Lá dentro, velas e nomes escritos na parede. Escrevi os nossos três.', radio: '…a quem chegou à capela: vocês não estão sozinhos. Somos onze no Farol…' },
  { x: 100, y: 140, diario: 'O túnel é escuro e úmido. A Lua foi na frente, sem medo. Do outro lado, a estrada: carros parados até onde a vista alcança.', radio: '…a Rodovia Morta está cheia de carros, mas ainda há combustível nos tanques. Cuidado com o barulho…' },
  { x: 176, y: 66, diario: 'Seu Tomás apertou minha mão depois do xeque-mate. "Você pensa antes de mexer. É raro." Me deu o mapa da Rodovia. Amanhã a gente parte.', radio: '…aqui é o Farol. Recebemos o sinal do Vale. Continuem para o norte. Estamos esperando…' }
];
// Rodovia Morta (região 2, escrita em 07/12/2026): mesma estrutura do Vale. Postos 4 e 7: a segunda voz do rádio, em alemão (com tradução).
export const RODOVIA = [
  { x: 180, y: 590, diario: 'O pedágio ainda tem as cancelas abaixadas, como se alguém fosse cobrar a passagem. A Lua passou por baixo e voltou com uma luva de criança na boca.', radio: '…estrada aberta até o quilômetro quarenta. Depois disso, ninguém responde…' },
  { x: 92, y: 530, diario: 'Carros parados em quatro faixas, portas abertas, malas pela metade. Andamos pelo teto deles para não fazer barulho. Ninguém fala aqui.', radio: '…se você está na rodovia, ande de dia. À noite, as buzinas tocam sozinhas…' },
  { x: 250, y: 470, diario: 'O posto foi saqueado mais de uma vez. Achei um galão esquecido atrás do balcão e um bilhete: "voltamos para buscar". Ninguém voltou.', radio: '…troca-se combustível por remédio no posto do quilômetro doze. Pergunte pela mulher do chapéu…' },
  { x: 120, y: 410, diario: 'Um ônibus escolar atravessado na pista. Os desenhos ainda estão colados nas janelas. A Lavinia ficou um tempo olhando para eles.', radio: 'Hier spricht die zweite Stimme. Die Straße ist nicht leer. Bleibt zusammen.', trad: 'Aqui fala a segunda voz. A estrada não está vazia. Fiquem juntos.' },
  { x: 236, y: 350, diario: 'O viaduto partiu ao meio. Descemos pela ribanceira com cordas. A Lua desceu no meu colo, tremendo, e lambeu meu queixo quando chegamos lá embaixo.', radio: '…o viaduto caiu na segunda noite. Quem estava em cima, ficou…' },
  { x: 96, y: 292, diario: 'Um motel de beira de estrada com a placa ainda piscando, ligada a um painel solar. Dormimos no quarto 7, com a cômoda na porta.', radio: '…luzes na estrada atraem coisas. Apague tudo antes de dormir…' },
  { x: 214, y: 232, diario: 'O caminhão-tanque tombado vazou anos atrás e o asfalto ao redor ficou preto e brilhante. O rádio pegou a segunda voz de novo, mais clara.', radio: 'Wir haben Wasser und Licht. Wer uns hört, soll nicht aufgeben.', trad: 'Temos água e luz. Quem nos ouve não deve desistir.' },
  { x: 120, y: 172, diario: 'Uma barreira militar com sacos de areia e uma placa: "zona de quarentena". Do outro lado, só mais estrada. Ninguém guarda a barreira há muito tempo.', radio: '…não confie em barreiras. Elas só dizem onde alguém teve medo…' },
  { x: 232, y: 112, diario: 'A parada dos caminhoneiros tem um mural com centenas de recados. Escrevi o nosso também: três nomes e uma pata desenhada.', radio: '…se encontrar o mural da parada, deixe seu nome. Alguém sempre lê…' },
  { x: 168, y: 46, diario: 'No fim da rodovia, a estrada desce e some na água. Ao longe, prédios saindo do lago como dentes. Vamos precisar de um barco.', radio: '…a cidade ainda está lá, só que embaixo d’água…' }
];

export const LORES = () => [VALE, RODOVIA, ...LORE_REGIOES_3A10]; // as 10 regiões, na ordem

export const REGIOES_LORE = [
  'O Refúgio, a torre, o lago. Ponto de partida.',
  'Engarrafamento eterno, carros vazios, postos de gasolina saqueados.',
  'Prédios com água até o terceiro andar; travessia de barco.',
  'A natureza engoliu um bairro inteiro; Ocos entre as árvores.',
  'Remédios, arquivos sobre a Febre Cinza, o lugar mais perigoso do mapa.',
  'Indústria abandonada, sucata e máquinas.',
  'Túneis escuros, passagem curta e arriscada.',
  'O interior queimado; calor e falta d\'água.',
  'Navios encalhados, comerciantes, rumores do Farol.',
  'Névoa constante, a subida final até o Farol.'
];
