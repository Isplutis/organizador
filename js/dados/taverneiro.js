// Tião Retrovisor, o taverneiro (v2.23.0). Conteúdo da história: não mostrar fora do jogo.
// Perguntas: [pergunta, [[resposta sua, sincera (s: 1|0; o que dá para conferir nos registros é conferido em taverneiro.js), rumo do arco (-1 balcão · +1 estrada), fala dele]]]
export const PERGUNTAS = [
  ['Você é do tipo que olha pra frente ou pelo retrovisor?', [
    ['Pra frente. O que passou, passou.', 1, 1, 'Bom. Mas um olho no espelho nunca matou ninguém.'],
    ['Pelo retrovisor. Gosto de saber o que vem atrás.', 1, -1, 'Ha. Então a gente se entende.'],
    ['Depende do dia.', 0, 0, 'Resposta de quem não quer responder. Tudo bem.']]],
  ['Dormiu quantas horas essa noite? E não mente pra mim.', [
    ['Menos do que devia.', 1, 0, 'Dá pra ver na sua cara. Hoje deita cedo.'],
    ['O suficiente.', 1, 0, 'Se você diz.']]],
  ['O que te fez levantar hoje?', [
    ['A Lavinia.', 1, -1, 'Motivo melhor não existe. Cuida dela.'],
    ['O caminho até o Farol.', 1, 1, 'A estrada chama. Eu sei como é.'],
    ['O despertador, só isso.', 0, 0, 'Já é alguma coisa. Tem dia que nem isso.']]],
  ['Se eu te desse um caminhão cheio de diesel agora, você ia pra onde?', [
    ['Pro mar, direto.', 1, 1, 'Direto não dá. Mas gostei da pressa.'],
    ['Buscava mantimento e voltava.', 1, -1, 'Ajuizado. Pena que diesel não aparece mais.'],
    ['Ficava parado ouvindo o motor.', 0, 0, 'Também já fiz isso. Acalma.']]],
  ['Qual foi a última coisa que você adiou?', [
    ['Uma tarefa que eu sabia que era chata.', 1, 0, 'A chata cresce quando você não olha. Faz amanhã cedo.'],
    ['Nada, hoje não.', 1, 0, 'Hm. Vou fingir que acredito.']]],
  ['Você confia no rádio? Naquela voz do Farol?', [
    ['Confio. É o que me move.', 1, 1, 'Então não para de andar.'],
    ['Desconfio. Mas sigo.', 1, 0, 'Desconfiar e seguir. Isso é estrada.'],
    ['Prefiro confiar em quem eu vejo.', 1, -1, 'Justo. Eu tô aqui, ó.']]],
  ['A Lua comeu hoje?', [
    ['Comeu e pediu mais.', 1, 0, 'Cachorro esperto. Vive melhor que a gente.'],
    ['Ainda não, vou ver.', 1, 0, 'Vai lá. Eu espero.']]],
  ['Me diz uma coisa que deu certo hoje. Uma só.', [
    ['Consegui terminar o que eu comecei.', 1, 0, 'Viu? Uma coisa puxa a outra.'],
    ['Ainda estou procurando.', 1, 0, 'Ainda tem dia. Procura com calma.']]],
  ['Já pensou em parar de andar? Montar um balcão que nem eu?', [
    ['Às vezes. Cansa.', 1, -1, 'Cansa. E balcão também cansa, só que parado.'],
    ['Não. Parar é deixar a Névoa chegar.', 1, 1, 'Fala como quem já viu ela chegar.']]],
  ['Quanto você gastou essa semana? De verdade.', [
    ['Mais do que devia.', 1, 0, 'Pelo menos sabe. A maioria nem olha.'],
    ['Dentro do combinado.', 1, 0, 'Então a próxima rodada é por sua conta.']]],
  ['O que você faria se eu sumisse um dia?', [
    ['Ia atrás de você.', 1, 1, 'Não vai precisar. Mas obrigado.'],
    ['Cuidava do balcão até você voltar.', 1, -1, 'Já ia te ensinar a tirar chope.'],
    ['Pedia a conta.', 0, 0, 'Ha! Fiado não tem pra quem fala assim.']]],
  ['Você estudou hoje ou só pensou em estudar?', [
    ['Estudei.', 1, 0, 'Bom. Cabeça parada enferruja.'],
    ['Só pensei.', 1, 0, 'Pensar conta pouco. Meia hora resolve.']]],
  ['Tem gente que anda pra fugir. Tem gente que anda pra chegar. Você?', [
    ['Pra chegar.', 1, 1, 'Então anda olhando o mapa, não o chão.'],
    ['Pra fugir, às vezes.', 1, -1, 'Eu também. A gente não é tão diferente.']]],
  ['Bebeu água hoje ou só café?', [
    ['Água, juro.', 1, 0, 'Vou cobrar.'],
    ['Mais café que água.', 1, 0, 'Toma um copo agora. Daqui eu fiscalizo.']]],
  ['Se o Farol não existir, valeu a pena?', [
    ['Valeu. A estrada já mudou a gente.', 1, 1, 'Pensa assim que nenhum caminho é perdido.'],
    ['Não sei. Prefiro não pensar.', 1, -1, 'Eu também não penso. Sirvo outra.']]],
  ['Qual a coisa mais pesada que você carrega?', [
    ['Cobrança. Minha mesmo.', 1, 0, 'Essa é a pior bagagem. Não tem onde despachar.'],
    ['A mochila, só.', 0, 0, 'Então anda leve.']]],
  ['Você sabe por que me chamam de Retrovisor?', [
    ['Porque você vê tudo que vem atrás.', 0, 0, 'Também. Mas não é só isso.'],
    ['Me conta.', 1, 0, 'Outro dia. Quando a gente tiver mais estrada junto.']]],
  ['Um dia ruim desfaz uma semana boa?', [
    ['Não. Amanhã a gente segue.', 1, 1, 'Isso. Um buraco não fecha a rodovia.'],
    ['Às vezes parece que sim.', 1, -1, 'Parece. Mas não desfaz.']]],
  ['Quem cuida de você quando você cuida de todo mundo?', [
    ['A Lavinia.', 1, -1, 'Então você é mais sortudo que eu.'],
    ['Ninguém. E tudo bem.', 1, 1, 'Não tá tudo bem não. Senta aí.'],
    ['Você, pelo visto.', 0, 0, 'Não espalha. Tenho fama a zelar.']]],
  ['Se tivesse que deixar uma coisa pra trás pra chegar ao mar, o que seria?', [
    ['O medo.', 1, 1, 'Deixa ele aqui no balcão. Eu guardo.'],
    ['Nada. Ou vai tudo, ou não vou.', 1, -1, 'Teimoso. Gosto disso.']]]
];

// Pedidos: algo real para o dia de hoje (conferido quando o dia fecha)
export const PEDIDOS = [
  { min: 70, txt: 'Faz o seguinte: fecha o dia de hoje firme. Moral 70 pra cima. Amanhã você me conta.', ok: 'Fechou firme. Palavra é palavra.', nao: 'Não deu ontem. Tudo bem, a estrada continua.' },
  { min: 85, txt: 'Hoje eu quero ver você forte. Moral 85 ou mais. Topa?', ok: 'Forte mesmo. Toma, essa é por conta da casa.', nao: 'Ficou no quase. Quase também é caminho.' }
];
export const PEDIDO_OPS = [['Topo.', 'Combinado. Vou ficar de olho.'], ['Hoje não.', 'Sem problema. Outro dia.']];

// Lembranças: cada pedido cumprido rende uma, na ordem
export const LEMBRANCAS = [
  'O primeiro caminhão que eu dirigi não tinha freio de mão. Eu estacionava de ré num barranco. Aprendi cedo que parar também é técnica.',
  'A Neca cantava errado todas as músicas do rádio. De propósito. Dizia que estrada boa é a que tem risada.',
  'Eu manco por causa de um pneu que estourou na serra. Ela me puxou da cabine. Eu devia uma pra ela. Devo até hoje.',
  'O apelido veio dela. "Tião, você vive no retrovisor." Era pra ser bronca. Virou nome.',
  'Toda taverna que eu abro tem uma caneca a mais no balcão. Ninguém usa. É dela.',
  'Se um dia você vir um boné vermelho no caminho, não me conta. Me leva até ele.'
];

// Arco: um capítulo por região alcançada (com a confiança mínima de cada um) e o final no Farol
export const ARCO = [
  [0, 'Antes da Queda eu fazia a linha do litoral. Doze anos de boleia, sempre com o mesmo retrovisor torto. Quando tudo caiu, arranquei ele do caminhão. É a única coisa que eu trouxe de lá.'],
  [1, 'Conheço essa rodovia de olhos fechados. Na noite da Queda, eu puxei um comboio de onze carros por ela. Cheguei com dez. Não me pergunta do décimo primeiro hoje.'],
  [1, 'O décimo primeiro carro era da Neca. Minha parceira de estrada, doze anos dirigindo juntos. Ela ficou presa num engarrafamento. Eu vi pelo retrovisor. E não voltei.'],
  [2, 'Na floresta a gente aprende a andar sem barulho. Foi ali que eu parei de mancar só da perna e comecei a mancar da cabeça também. Saudade pesa mais que joelho.'],
  [2, 'Me trataram num hospital igual a esse. Uma enfermeira disse que tinha visto uma mulher de boné vermelho seguindo para o norte. A Neca usava boné vermelho.'],
  [3, 'Montei a primeira taverna numa oficina, com peça de caminhão. Achei que, parado num lugar só, quem estivesse me procurando ia me achar. Ninguém achou.'],
  [3, 'Lá embaixo o rádio mal pega. Foi a única vez que fiquei feliz de quase não ouvir o Farol. Toda vez que ouço, penso que pode ser ela do outro lado.'],
  [4, 'No vidro você enxerga a própria cara o tempo todo. Eu vi a minha e não gostei. Homem que olha tanto pra trás esquece de olhar pra si.'],
  [4, 'Sinto cheiro de mar. Se a Neca chegou, foi por aqui. Tem um boné vermelho pintado no cais. Pode ser coincidência. Pode não ser.'],
  [5, 'Daqui dá pra ver a luz do Farol. Eu podia ir embora agora, sozinho. Mas aprendi com você que não se larga ninguém na estrada.']
];
export const FINAIS = {
  estrada: 'Ele fechou o balcão, pendurou o retrovisor no seu cinto e subiu a serra com vocês. No Farol, uma mulher de boné vermelho desbotado consertava a antena. Ele não disse nada. Ela também não. Não precisou.',
  balcao: 'Ele ficou. "Alguém tem que servir quem vem atrás de vocês." Te deu o retrovisor: "Agora é seu. Olha pra trás só pra ver quanto você andou." Semanas depois, o rádio do Farol chamou por um tal de Tião. Era a voz da Neca.',
  curto: 'Ele apertou sua mão e disse que um dia contava o resto. Algumas histórias só se contam para quem fica até fechar a taverna.'
};

// Abertura do dia: comenta o seu último dia de verdade
export function abertura({ nome, canecas, ontem, ocos, aviso }) {
  const quem = canecas >= 1 ? nome : 'forasteiro';
  let t;
  if (!ontem) t = `Senta aí, ${quem}. Primeira rodada é por conta da casa.`;
  else if (ontem.moral == null) t = `Ontem você sumiu do mapa, ${quem}. Acontece.`;
  else if (ontem.moral >= 85) t = `${ontem.feitos} de ${ontem.total} ontem. Dia de respeito, ${quem}.`;
  else if (ontem.moral >= 70) t = `${ontem.feitos} de ${ontem.total} ontem. Nada mal, ${quem}.`;
  else if (ontem.moral >= 45) t = `${ontem.feitos} de ${ontem.total} ontem. Meio dia, meia caneca.`;
  else t = `Ontem foi pesado, né? ${ontem.feitos} de ${ontem.total}. Senta aí, ${quem}.`;
  if (aviso) t += ' E escuta: amanhã eles apertam. Vi pelo espelho.';
  else if (ocos >= 50) t += ' Tem pegada nova perto da cerca.';
  return t;
}
