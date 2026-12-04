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
  muralha: { nome: 'Muralha', custo: ['sucata', 'comida'] }
};
export const CUSTO_NIVEL = [60, 150, 300];               // de cada um dos dois recursos
export const CONSERTO = 0.3;                              // fração do custo do nível, em Sucata
// Efeitos por nível (índice 0 = sem a estrutura)
export const EFEITO = {
  horta: [0, 0.1, 0.2, 0.3], filtro: [0, 0.1, 0.2, 0.3], biblioteca: [0, 0.1, 0.2, 0.3],
  enfermaria: [0, 0.25, 0.35, 0.5], oficina: [0, 0.25, 0.5, 0.75], canil: [0, 0.02, 0.04, 0.06],
  muralha: [0, 1, 1, 2], gerador: [0, 1, 2, 3]
};

export const REGIOES = ['O Vale', 'Rodovia Morta', 'Cidade Afundada', 'Floresta Silenciosa', 'O Hospital', 'Zona Ferrugem', 'Metrô', 'Deserto de Vidro', 'Porto Cinza', 'Serra do Sinal'];
export const POSTOS_VALE = ['A Torre', 'Fogueira do Lago', 'Barco Afundado', 'Posto de Gasolina', 'Ponte Quebrada', 'Celeiro Queimado', 'Antena de Rádio', 'A Capela', 'Túnel da Serra', 'Passagem do Norte'];
export const POSTO_DIAS = [2, 3, 3, 3, 4, 3, 4, 4, 4, 5];
export const POSTO_MORAL = { base: 60, porRegiao: 2 };

export const BAU = { rotina: 0.02, passeio: 0.08, rapido: 0.05, medio: 0.10, grande: 0.25, expedicao: 1 };
export const DESCANSO_SEMANA = 1;
export const ID_PASSEIO = 'lua-passeio';
