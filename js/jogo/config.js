import { NOMES_REGIOES_3A10 } from '../dados/lore-regioes.js';
// DEPOIS DA QUEDA — todos os números do jogo (balanceamento aprovado em 04/12/2026).
// Ajustar aqui muda o jogo inteiro; o estado é recalculado a partir dos registros do app.

export const AREAS = {
  disciplina: { nome: 'Disciplina', recurso: 'comida', rnome: 'Comida', cor: '#F2A24A' },
  vigor: { nome: 'Vigor', recurso: 'agua', rnome: 'Água', cor: '#6FB7E0' },
  foco: { nome: 'Foco', recurso: 'conhecimento', rnome: 'Conhecimento', cor: '#B08AD8' },
  engenho: { nome: 'Engenho', recurso: 'sucata', rnome: 'Sucata', cor: '#C9A27A' },
  laco: { nome: 'Laço', recurso: 'laco', rnome: 'Laço', cor: '#E2B6C4' },
  comercio: { nome: 'Comércio', recurso: 'combustivel', rnome: 'Combustível', cor: '#8FC27A' }
};
export const RECURSOS = Object.values(AREAS).map((a) => a.recurso);

export const XP = { rotina: 10, chamado: { rapido: 25, medio: 50, grande: 100 }, urgente: 1.5, expedicao: 300, posto: 150, diaFirme: 20 };
export const NIVEL = { base: 200, passo: 100 };          // nível n → n+1 custa base + passo × (n − 1)
export const ATRIB = { passo: 150, teto: 20 };           // atributo n → n+1 custa passo × n
export const REC = { rotina: 5, chamado: { rapido: 15, medio: 30, grande: 60 }, passeio: 8 };

export const MORAL = { pesoRotina: 0.7, firme: 70, abalada: 45, nevoaDias: 3, resgateDias: 3, resgateMin: 60 };
export const faixaMoral = (m) => (m == null ? null : m >= MORAL.firme ? 'firme' : m >= MORAL.abalada ? 'abalada' : 'critica');

export const NEGOC = { dia: 1, semana: 4, trocar: 10, adiar: 20, radio2: 2, radio4: 3, bonusFirmeMax: 3 };
export const FALHA = { rapido: { perda: 10, dano: 0 }, medio: { perda: 20, dano: 0.25 }, grande: { perda: 40, dano: 1 }, urgente: 2 };

export const ESTRUTURAS = {
  horta: { nome: 'Horta', custo: ['comida', 'agua'] },
  filtro: { nome: 'Filtro de água', custo: ['agua', 'sucata'] },
  gerador: { nome: 'Gerador', custo: ['sucata', 'combustivel'] },
  enfermaria: { nome: 'Enfermaria', custo: ['agua', 'conhecimento'] },
  oficina: { nome: 'Oficina', custo: ['sucata', 'conhecimento'] },
  radio: { nome: 'Rádio', custo: ['sucata', 'conhecimento'] },
  biblioteca: { nome: 'Biblioteca', custo: ['conhecimento', 'comida'] },
  canil: { nome: 'Canil da Lua', custo: ['laco', 'sucata'] },
  muralha: { nome: 'Muralha', custo: ['sucata', 'comida'] },
  campo: { nome: 'Campo de treino', custo: ['agua', 'sucata'] }, // Fase 7: cada treino rende mais
  arquivo: { nome: 'Sala do Arquivo', custo: ['conhecimento', 'sucata'], requer: 'disciplina' } // Fase 6: liberada por disciplina da Pós aprovada (60%+)
};
export const CUSTO_NIVEL = [60, 150, 300];
// Fase 7: com a ficha médica completa (Saúde › Médico), a Enfermaria custa 25% menos
export const custoEstrutura = (E, k, n) => Math.round(CUSTO_NIVEL[n] * (k === 'enfermaria' && E?.fichaCompleta ? 0.75 : 1));               // de cada um dos dois recursos
export const CONSERTO = 0.3;                              // fração do custo do nível, em Sucata
// Efeitos por nível (índice 0 = sem a estrutura)
export const EFEITO = {
  horta: [0, 0.1, 0.2, 0.3], filtro: [0, 0.1, 0.2, 0.3], biblioteca: [0, 0.1, 0.2, 0.3],
  enfermaria: [0, 0.25, 0.35, 0.5], oficina: [0, 0.25, 0.5, 0.75], canil: [0, 0.02, 0.04, 0.06],
  muralha: [0, 1, 1, 2], gerador: [0, 1, 2, 3], arquivo: [0, 0.5, 1, 1.5], campo: [0, 0.1, 0.2, 0.3]
};

export const REGIOES = ['O Vale', 'Rodovia Morta', 'Cidade Afundada', 'Floresta Silenciosa', 'O Hospital', 'Zona Ferrugem', 'Metrô', 'Deserto de Vidro', 'Porto Cinza', 'Serra do Sinal'];
export const POSTOS_VALE = ['A Torre', 'Fogueira do Lago', 'Barco Afundado', 'Posto de Gasolina', 'Ponte Quebrada', 'Celeiro Queimado', 'Antena de Rádio', 'A Capela', 'Túnel da Serra', 'Passagem do Norte'];
export const POSTOS_RODOVIA = ['Pedágio Abandonado', 'Engarrafamento Eterno', 'Posto Saqueado', 'Ônibus Escolar', 'Viaduto Partido', 'Motel Beira-Estrada', 'Caminhão-Tanque', 'Barreira Militar', 'Parada dos Caminhoneiros', 'Saída para a Cidade Afundada'];
export const NOMES_POSTOS = [POSTOS_VALE, POSTOS_RODOVIA, ...NOMES_REGIOES_3A10];
export const POSTO_DIAS = [2, 3, 3, 3, 4, 3, 4, 4, 4, 5];
export const POSTO_MORAL = { base: 60, porRegiao: 2 };

export const BAU = { rotina: 0.02, passeio: 0.08, rapido: 0.05, medio: 0.10, grande: 0.25, expedicao: 1 };
export const DESCANSO_SEMANA = 1;
export const ID_PASSEIO = 'lua-passeio';

// Lazer (bônus: dá XP e recurso, não pesa na moral)
export const LAZER = {
  filme: { nome: 'Sessão do projetor', xp: 15, rec: 5, max: 2 },
  episodio: { nome: 'Rolos do projetor', xp: 5, rec: 2, max: 3 },
  livro: { nome: 'Páginas à luz de vela', xp: 10, rec: 5, max: 3 },
  livroFim: { nome: 'Livro terminado', xp: 100, rec: 30, max: 1, bau: true },
  serieFim: { nome: 'Série terminada', xp: 50, rec: 15, max: 2, bau: true }
};
// Rádio do dia: quantos Chamados por dia (dias úteis / fim de semana) e teto
export const RADIO = { util: 2, fimSemana: 2, max: 3 }; // 06/12: dias úteis de 1 para 2 (aprovado)
export const TAMANHOS = { rapido: 'Rápido (5 min)', medio: 'Médio (15–30 min)', grande: 'Grande (1 h+)' };

// Lista combinada em 04/12/2026 (doc 09). Só entra no app se o usuário tocar em "Usar a lista combinada".
export const CHAMADOS_SUGERIDOS = [
  ['Ligar para a família', 'Chamar os seus no rádio', 'Do outro lado da serra, alguém espera o seu sinal.', 2, 'semana', 'rapido', 'laco'],
  ['Arrumar o escritório', 'Bancada da oficina', 'Ferramenta perdida é conserto que não sai.', 1, 'semana', 'medio', 'engenho', [6]],
  ['Atualizar a lista de compras', 'Inventário da despensa', 'Despensa sem inventário é fome na semana que vem.', 2, 'semana', 'rapido', 'comercio'],
  ['Revisar os gastos da semana', 'Contar o Combustível', 'Quem não conta o combustível fica parado na estrada.', 1, 'semana', 'medio', 'comercio', [0]],
  ['Separar dinheiro da lua de mel', 'Baú da viagem ao mar', 'Você e a Lavinia juraram ver o mar quando o mundo acalmar.', 1, 'mes', 'medio', 'comercio'],
  ['Investir', 'Plantar sementes', 'O que se planta hoje alimenta o inverno.', 1, 'mes', 'medio', 'comercio'],
  ['Presente para a Lavinia', 'Achado para a Guardiã', 'Nas expedições, você sempre guarda algo para ela.', 1, 'mes', 'medio', 'laco'],
  ['Puzzles de xadrez', 'Lances do velho Tomé', 'O velho Tomé só entrega mapas a quem lhe dá xeque-mate. Cada tática vencida é um mapa mais perto.', 3, 'semana', 'rapido', 'foco'],
  ['Treino em casa (15 min)', 'Fortalecer o corpo', 'A subida da serra cobra pernas e pulmão.', 3, 'semana', 'medio', 'vigor'],
  ['Jogar PC com os amigos', 'Noite no posto de troca', 'Rádios cruzados, conversa fiada, risada. Ninguém sobrevive sozinho.', 1, 'semana', 'medio', 'laco', [5, 6]],
  ['Melhoria da casa', 'Reforçar o Refúgio', 'Toda torre começou com uma tábua pregada.', 2, 'mes', 'grande', 'engenho'],
  ['Anotar conquistas do trabalho', 'Diário do mecânico', 'Quem anota o que consertou sabe quanto vale.', 1, 'semana', 'rapido', 'comercio', [5]],
  ['Sair com a Lavinia', 'Expedição a dois', 'Até no fim do mundo, há lugares para ver juntos.', 2, 'mes', 'grande', 'laco', [5, 6, 0]],
  ['Pesquisar natação', 'Encontrar o lago limpo', 'Dizem que há um lago sem Névoa perto da serra.', 1, 'mes', 'grande', 'vigor']
];
// Chamados novos (06/12). vezesDepois: sobe sozinho depois de 4 semanas seguidas cumprindo a frequência atual.
export const CHAMADOS_NOVOS = [
  { id: 'sug-colorir', nome: 'Colorir', jogoNome: 'Mapas a lápis', lore: 'Colorir os mapas velhos acalma a cabeça. E um mapa colorido é um mapa que ninguém esquece.', vezes: 1, vezesDepois: 2, periodo: 'semana', tamanho: 'rapido', area: 'foco', dias: [] },
  { id: 'sug-ler', nome: 'Ler', jogoNome: 'Páginas à luz de vela', lore: 'Cada página salva da cidade é um pedaço do mundo que não se perdeu.', vezes: 2, vezesDepois: 3, periodo: 'semana', tamanho: 'rapido', area: 'foco', dias: [] },
  { id: 'sug-cafeteira', nome: 'Limpar a cafeteira', jogoNome: 'Café sem ferrugem', lore: 'Café de verdade é luxo. Máquina limpa, café sem gosto de ferrugem.', vezes: 1, periodo: 'semana', tamanho: 'rapido', area: 'engenho', dias: [6, 0] },
  { id: 'sug-aspirador', nome: 'Limpar o aspirador', jogoNome: 'Respiro do motor', lore: 'Motor entupido puxa menos. Filtro limpo, casa limpa.', vezes: 1, periodo: 'semana', tamanho: 'rapido', area: 'engenho', dias: [6, 0] },
  { id: 'sug-roupa-de-cama', nome: 'Trocar lençóis, fronhas e toalhas', jogoNome: 'Roupa de cama limpa', lore: 'Lençol limpo era luxo de antes da Queda. Aqui, é escolha.', vezes: 1, periodo: 'semana', tamanho: 'medio', area: 'engenho', dias: [1] }
];

// Desafios de conhecimento por posto (índice dentro da região, 0–9)
// último posto de cada região: mapa do Tomé + Pós em dia + transmissão da Anna (alemão) decifrada
export const DESAFIO_POSTO = { 3: ['alemao'], 6: ['alemao'], 9: ['tome', 'pos', 'decifrar'] };
export const DESAFIO = {
  alemao: { nome: 'Transmissão em alemão', perguntas: 5, acertos: 4 },
  tome: { nome: 'Partida com o velho Tomé', puzzles: 3 },
  decifrar: { nome: 'Transmissão da Anna (alemão)', perguntas: 5, acertos: 4 },
  pos: { nome: 'Manuais do Instituto em dia', semanas: 2, minutosSemana: 300 },
  maquina: { perguntas: 5, acertos: 4 }
};
// puzzles do Tomé por região: 'm1' = mate em 1, 'm2' = mate em 2
export const TOME_REGIAO = (r) => (r < 3 ? ['m1', 'm1', 'm1'] : r < 6 ? ['m1', 'm1', 'm2'] : ['m1', 'm2', 'm2']);

// ---------- Refúgio: lore e descrição dos efeitos ----------
export const ESTRUTURA_INFO = {
  campo: { lore: 'Um terreno limpo atrás da torre, com troncos para levantar e cordas para pular. A milícia treina aqui.', efeito: (n) => `+${[0, 10, 20, 30][n]}% de XP e Água por treino` },
  arquivo: { lore: 'Prateleiras com os manuais do Instituto que você já domina. Só abre para quem passou na prova.', efeito: (n) => `+${[0, 50, 100, 150][n]}% de Conhecimento por página do caderno` },
  horta: { lore: 'Terra boa ao pé da torre. O que nasce aqui não precisa ser saqueado.', efeito: (n) => `+${[0, 10, 20, 30][n]}% de Comida` },
  filtro: { lore: 'Areia, carvão e paciência: água limpa todo dia.', efeito: (n) => `+${[0, 10, 20, 30][n]}% de Água` },
  gerador: { lore: 'Um motor velho que ainda gira. Energia é tempo livre.', efeito: (n) => `+${n} dia(s) de descanso extra por mês` },
  enfermaria: { lore: 'Gaze, álcool e remédios contados. Ninguém fica para trás.', efeito: (n) => `−${[0, 25, 35, 50][n]}% nas perdas quando os Ocos chegam` },
  oficina: { lore: 'Ferramentas no lugar certo consertam o que os Ocos quebram.', efeito: (n) => `consertos ${[0, 25, 50, 75][n]}% mais baratos` },
  radio: { lore: 'Mais alcance, mais vozes, mais acordos com os outros refúgios.', efeito: (n) => (n >= 3 ? '3 negociações de Chamado por dia' : n >= 2 ? '2 negociações de Chamado por dia' : 'antena montada (nível 2 libera mais negociações)') },
  biblioteca: { lore: 'Livros salvos da cidade. Cada um ensina algo que o mundo esqueceu.', efeito: (n) => `+${[0, 10, 20, 30][n]}% de XP de Foco` },
  canil: { lore: 'Um canto quente para a Lua. Farejadora descansada acha mais coisas.', efeito: (n) => `+${[0, 2, 4, 6][n]} pontos de chance de baú nos passeios` },
  muralha: { lore: 'Tábuas, sucata e arame. Os Ocos batem e voltam.', efeito: (n) => `segura ${[0, 1, 1, 2][n]} dano(s) por semana` }
};

// ---------- Mercador: itens simbólicos ----------
export const MERCADOR = [
  { id: 't-batedor', tipo: 'titulo', nome: 'Batedor do Vale', preco: {}, lore: 'Quem sai primeiro e volta por último.' },
  { id: 't-insone', tipo: 'titulo', nome: 'Insone', preco: { conhecimento: 25 }, lore: 'Lê à luz de vela quando todos dormem.' },
  { id: 't-fogueira', tipo: 'titulo', nome: 'Guardião da Fogueira', preco: { laco: 40 }, lore: 'O fogo nunca apagou no seu turno.' },
  { id: 't-mecanico', tipo: 'titulo', nome: 'Mecânico de Rádio', preco: { sucata: 40 }, lore: 'Todo chiado tem conserto.' },
  { id: 't-leitor', tipo: 'titulo', nome: 'Leitor das Ruínas', preco: { conhecimento: 50 }, lore: 'Entende os manuais de antes da Queda.' },
  { id: 't-serra', tipo: 'titulo', nome: 'Corredor da Serra', preco: { agua: 50 }, lore: 'Sobe a trilha sem parar para respirar.' },
  { id: 't-negociante', tipo: 'titulo', nome: 'Negociante do Posto', preco: { combustivel: 60 }, lore: 'Ninguém sai perdendo numa troca com você.' },
  { id: 'l-coleira', tipo: 'lua', nome: 'Coleira de couro para a Lua', preco: { laco: 40 }, lore: 'Com a plaquinha "LUA MARIA" polida.' },
  { id: 'l-cobertor', tipo: 'lua', nome: 'Cobertor de lã para a Lua', preco: { laco: 30, sucata: 10 }, lore: 'As noites na torre são frias.' },
  { id: 'l-osso', tipo: 'lua', nome: 'Osso de verdade', preco: { comida: 25 }, lore: 'Ela vai enterrar no canto da horta.' },
  { id: 'e-lanterna', tipo: 'equip', nome: 'Lanterna do batedor', preco: { combustivel: 45 }, lore: 'Luz curta e baixa, para não chamar os Ocos.' },
  { id: 'e-mochila', tipo: 'equip', nome: 'Mochila reforçada', preco: { sucata: 60 }, lore: 'Cabe o mapa, o cantil e a ração da Lua.' },
  { id: 'e-binoculo', tipo: 'equip', nome: 'Binóculo da torre', preco: { conhecimento: 30, sucata: 30 }, lore: 'Dá para ver a Névoa chegando.' },
  // trazidos pelos comerciantes quando você estuda marketing (curso de tráfego/marketing com pelo menos uma aula feita)
  { id: 'm-megafone', tipo: 'equip', nome: 'Megafone do pregoeiro', preco: { combustivel: 40, sucata: 20 }, lore: 'Os comerciantes ouvem de longe que o Refúgio está aberto.', requer: 'marketing' },
  { id: 'm-placa', tipo: 'equip', nome: 'Placa pintada do Refúgio', preco: { sucata: 35, laco: 15 }, lore: 'Letras grandes na estrada: "TROCAS AQUI".', requer: 'marketing' },
  { id: 'm-t-pregoeiro', tipo: 'titulo', nome: 'Pregoeiro do Posto', preco: { combustivel: 70 }, lore: 'Sabe vender até chuva no deserto de vidro.', requer: 'marketing' }
];
// Comerciante viajante (Evento da semana): item exclusivo só nessas semanas
MERCADOR.push({ id: 'e-mapa-velho', tipo: 'equip', nome: 'Mapa rabiscado do comerciante', preco: { combustivel: 40, sucata: 20 }, lore: 'Comprado de um viajante que nunca diz de onde vem.', evento: 'comerciante' });
// Títulos de nível (v2.1): a cada 10 níveis, um título novo (aparece na Ficha e no momento do marco)
export const TITULOS_NIVEL = { 10: 'Rastreador', 20: 'Guia de estrada', 30: 'Batedor veterano', 40: 'Mestre de travessia', 50: 'Sentinela da Névoa', 60: 'Guardião de rotas', 70: 'Lenda do rádio', 80: 'Voz do Farol', 90: 'Lanterna da serra', 100: 'Aquele que chegou' };
export const tituloNivel = (n) => { let t = 'Sobrevivente'; for (const k of Object.keys(TITULOS_NIVEL).map(Number).sort((a, b) => a - b)) if (n >= k) t = TITULOS_NIVEL[k]; return t; };
export const MERCADOR_CARO = 1.25; // limite de gasto estourado em Finanças no mês: Mercador 25% mais caro até o mês virar
export const TIPOS_MERCADOR = { titulo: 'Títulos', lua: 'Para a Lua', equip: 'Equipamento' };
// recompensas reais: preço em recursos (qualquer tipo); referência R$ 1 ≈ 2 recursos
export const REAL_POR_REAL = 2;

// v2.4 (07/12): cada região tem o próprio ritmo — dias por posto (35 por região) e travas do alemão em postos diferentes.
// O último posto de cada região continua sendo a passagem (mapa do Tomé + Pós em dia + transmissão decifrada), porque é ele que abre a próxima zona.
export const DIAS_REGIAO = [
  [2, 3, 3, 4, 3, 3, 4, 4, 4, 5], [3, 2, 4, 3, 3, 5, 3, 4, 3, 5], [2, 4, 3, 3, 5, 3, 3, 4, 4, 4], [3, 3, 2, 5, 3, 4, 3, 3, 4, 5], [2, 3, 5, 3, 3, 4, 4, 3, 3, 5],
  [4, 2, 3, 4, 3, 3, 5, 3, 3, 5], [2, 3, 3, 3, 6, 2, 4, 4, 3, 5], [3, 4, 2, 3, 4, 4, 3, 5, 2, 5], [2, 3, 4, 4, 3, 3, 3, 4, 4, 5], [3, 3, 3, 4, 4, 3, 4, 3, 2, 6]];
export const ALEMAO_REGIAO = [[2, 6], [4, 7], [1, 5], [3, 8], [2, 7], [4, 6], [1, 8], [3, 5], [2, 8], [5, 7]]; // índices (0 = posto 1)
export const diasPosto = (r, i) => DIAS_REGIAO[Math.min(9, r)]?.[i] ?? POSTO_DIAS[i];
export const desafiosPosto = (r, i) => (i === 9 ? ['tome', 'pos', 'decifrar'] : (ALEMAO_REGIAO[Math.min(9, r)] || []).includes(i) ? ['alemao'] : []);
