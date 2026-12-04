// Lore das atividades da Rotina (DEPOIS DA QUEDA). Regra do Bernardo: toda atividade, mesmo a menor, tem nome e lore.
import { sorte } from './motor.js';

// '^texto' = o nome começa com o texto; senão, contém
const casa = (n, p) => (p.startsWith('^') ? n.startsWith(p.slice(1)) : n.includes(p));
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const W = [1, 2, 3, 4, 5], TODOS = [0, 1, 2, 3, 4, 5, 6];

// Rotina combinada para 2027 (doc 09). horas: { dias[]: [horários] } · desde: quando entra (entrada gradual)
// noite: 'estudo' (encolhe se o trabalho estender) · 'fogueira' (protegido) · 'fim' (acompanha a hora em que parou)
export const ROTINA_2027 = [
  { k: 'acordar', nome: 'Acordar', modo: 'as', horas: [[[1, 2, 3, 4, 5, 6], ['06:30']], [[0], ['07:30']]], jn: 'Render da guarda', lore: 'Quem acorda cedo vê a Névoa recuar do vale.', area: 'vigor', parecidos: ['^acordar', '^levantar'] },
  { k: 'cama', nome: 'Arrumar a cama', horas: [[TODOS, ['06:40']]], jn: 'Arrumar o catre', lore: 'Um catre arrumado é um Refúgio que ainda não desistiu.', area: 'disciplina', parecidos: ['cama'] },
  { k: 'agua', nome: 'Beber 500 ml de água ao acordar', horas: [[TODOS, ['06:45']]], aguaMl: 500, jn: 'Encher o cantil', lore: 'Água limpa é a primeira moeda depois da Queda.', area: 'vigor', parecidos: ['500', 'ao acordar'] },
  { k: 'cafe', nome: 'Café da manhã', horas: [[TODOS, ['06:50']]], jn: 'Rancho da alvorada', lore: 'Ninguém sobe a serra de estômago vazio.', area: 'vigor', parecidos: ['cafe da manha'] },
  { k: 'coracao', nome: 'Remédio do coração da Lua', modo: 'as', horas: [[TODOS, ['07:00', '19:00']]], jn: 'Tônico do coração', lore: 'Desde a Febre Cinza o coração dela é fraco. A receita do curandeiro do Porto Cinza a mantém de pé. Não pule um dia.', area: 'laco', parecidos: ['coracao'] },
  { k: 'lixo', nome: 'Levar o lixo no passeio', horas: [[[1, 3, 5], ['07:05']]], jn: 'Queimar o lixo longe da torre', lore: 'O cheiro atrai os Ocos. Leve na ronda da manhã.', area: 'engenho', parecidos: ['lixo'] },
  { k: 'pos', nome: 'Estudar a Pós (manhã)', modo: 'as', horas: [[W, ['07:30', '08:05']]], jn: 'Manuais do Instituto', lore: 'O Farol só abre a porta para quem terminou a formação. Dois blocos de 30 minutos, com a pausa da Lua no meio.', area: 'foco', parecidos: ['estudar a pos'] },
  { k: 'pressao', nome: 'Remédio da pressão e refeição da Lua', modo: 'as', horas: [[TODOS, ['08:00', '20:00']]], jn: 'Ração e o pó amargo', lore: 'Ela odeia o pó amargo. Esconda na ração.', area: 'laco', parecidos: ['pressao', 'refeicao da lua', 'racao'] },
  { k: 'abrir', nome: 'Começar o trabalho e escolher 3 prioridades', modo: 'as', horas: [[W, ['09:00']]], jn: 'Abrir a oficina', lore: 'Você conserta rádios e equipamentos para outros refúgios. Três consertos por dia; o resto espera.', area: 'disciplina', desde: '2027-01-15' },
  { k: 'foco', nome: 'Blocos de foco no trabalho', horas: [[W, ['10:30', '12:30']]], jn: 'Vigília de foco', lore: 'Porta fechada, rádio desligado, só a bancada.', area: 'foco', desde: '2027-02-01' },
  { k: 'almoco', nome: 'Almoço de verdade (proteína e verdura)', horas: [[W, ['13:00']]], jn: 'Rancho do meio-dia', lore: 'Sobrevivente que come mal não aguenta a subida da serra.', area: 'vigor', desde: '2027-01-15', parecidos: ['almoco'] },
  { k: 'patrulha', nome: 'Caminhada curta depois do almoço (no lugar do cochilo)', horas: [[W, ['13:40']]], jn: 'Patrulha do meio-dia', lore: 'O sono da tarde é como a Névoa: chega devagar e engole o dia.', area: 'vigor', desde: '2027-02-01' },
  { k: 'fruta', nome: 'Comer uma fruta', horas: [[TODOS, []]], jn: 'Colheita da horta', lore: 'O que nasce na horta não precisa ser saqueado.', area: 'vigor', desde: '2027-01-15', parecidos: ['fruta'] },
  { k: 'fechar', nome: 'Encerrar o trabalho e anotar pendências', modo: 'as', horas: [[W, ['18:30']]], jn: 'Fechar a oficina', lore: 'Quem não fecha a oficina leva o trabalho para a fogueira.', area: 'disciplina', noite: 'fim', desde: '2027-01-15' },
  { k: 'noite', nome: 'Estudo da noite', modo: 'as', horas: [[W, ['18:45']]], jn: 'Segundo turno de estudos', lore: 'Seg e qua: manuais do Instituto. Ter: consertar a máquina pensante. Qui: ensinar a máquina a falar. Sex: reparos do que ficou para trás.', area: 'foco', noite: 'estudo' },
  { k: 'fogueira', nome: 'Tempo com a Lavinia sem celular', modo: 'as', horas: [[TODOS, ['20:00']]], jn: 'Hora da fogueira', lore: 'O rádio desligado, o fogo aceso. Ninguém olha para telas.', area: 'laco', noite: 'fogueira', parecidos: ['lavinia'] },
  { k: 'futebol', nome: 'Futebol', modo: 'as', horas: [[[3], ['20:00']], [[6], ['07:00']]], jn: 'Treino da milícia', lore: 'Os vizinhos treinam juntos para defender o vale.', area: 'vigor', parecidos: ['futebol'] },
  { k: 'possab', nome: 'Estudar a Pós (sábado)', modo: 'as', horas: [[[6], ['09:30']]], jn: 'Manuais do Instituto', lore: 'Uma hora e meia de manual no sábado mantém a formação em dia.', area: 'foco' },
  { k: 'xadrez', nome: 'Xadrez (30 min)', modo: 'as', horas: [[[6], ['11:00']]], jn: 'Partida com o velho Tomé', lore: 'O velho Tomé, do Posto de Gasolina, só entrega mapas a quem lhe dá xeque-mate.', area: 'foco', parecidos: ['xadrez'] },
  { k: 'mapa', nome: 'Planejar a semana', modo: 'as', horas: [[[0], ['18:00']]], jn: 'Mapa da semana', lore: 'Antes de sair do Refúgio, todo batedor estuda o mapa: agenda, Expedição e cronograma da Pós.', area: 'disciplina', parecidos: ['planejar a semana'] },
  { k: 'separarlixo', nome: 'Deixar o lixo perto da porta', horas: [[[0, 2, 4], ['21:45']]], jn: 'Separar o lixo da ronda', lore: 'Deixe pronto à noite; de manhã a ronda já leva.', area: 'engenho' },
  { k: 'duo', nome: 'Duolingo alemão (10 min)', horas: [[TODOS, ['22:15']]], jn: 'Frequência estrangeira', lore: 'O Farol também transmite em alemão, de um posto além-mar. Cada palavra é uma pista que os outros não ouvem.', area: 'foco', parecidos: ['duolingo', 'alemao'] },
  { k: 'luzes', nome: 'Apagar as luzes (celular fora do quarto)', modo: 'as', horas: [[TODOS, ['22:30']]], jn: 'Apagar as luzes', lore: 'Luz atrai os Ocos. Nenhuma tela acesa na torre.', area: 'disciplina', parecidos: ['celular fora', 'apagar as luzes'] },
  { k: 'ler', nome: 'Ler na cama', horas: [[TODOS, ['22:35']]], jn: 'Páginas à luz de vela', lore: 'Os livros que sobraram da biblioteca da cidade.', area: 'foco', parecidos: ['ler', 'leitura'] }
];

// Regras para sugerir nome e lore a qualquer atividade (a primeira que casar com o nome vence)
const REGRAS = [
  ...ROTINA_2027.filter((r) => r.parecidos).map((r) => ({ p: r.parecidos, algum: true, jn: r.jn, lore: r.lore, area: r.area })),
  { p: ['passe', 'lua'], jn: 'Ronda com a Farejadora', lore: 'A Lua fareja o perímetro e avisa quando algo se move na Névoa.', area: 'laco' },
  { p: ['remedio', 'vitamina'], jn: 'Dose do curandeiro', lore: 'Remédio é raro depois da Queda. Quem tem, não desperdiça um dia.', area: 'vigor' },
  { p: ['agua'], jn: 'Encher o cantil', lore: 'Água limpa é a primeira moeda depois da Queda.', area: 'vigor' },
  { p: ['treino', 'academia', 'corr', 'caminh', 'natac', 'alonga'], jn: 'Fortalecer o corpo', lore: 'A subida da serra cobra pernas e pulmão.', area: 'vigor' },
  { p: ['estud', 'curso', 'aula'], jn: 'Decifrar os manuais', lore: 'Cada manual decifrado é uma peça do caminho até o Farol.', area: 'foco' },
  { p: ['dormir', 'sono', 'deitar'], jn: 'Recolher para a vigília', lore: 'Quem dorme cedo acorda antes da Névoa.', area: 'vigor' },
  { p: ['limp', 'lav', 'arrum', 'organiz', 'casa'], jn: 'Manter o Refúgio', lore: 'Um Refúgio sujo atrai pragas, e pragas atraem coisa pior.', area: 'engenho' },
  { p: ['compra', 'mercado', 'lista'], jn: 'Inventário da despensa', lore: 'Despensa sem inventário é fome na semana que vem.', area: 'comercio' },
  { p: ['conta', 'pagar', 'finan', 'gasto'], jn: 'Contar o Combustível', lore: 'Quem não conta o combustível fica parado na estrada.', area: 'comercio' },
  { p: ['ligar', 'familia', 'mae', 'pai'], jn: 'Chamar os seus no rádio', lore: 'Do outro lado da serra, alguém espera o seu sinal.', area: 'laco' },
  { p: ['comer', 'refeic', 'jantar', 'almoc', 'cafe'], jn: 'Rancho do Refúgio', lore: 'Sobrevivente que come mal não aguenta a serra.', area: 'vigor' }
];
const GENERICAS = {
  disciplina: ['Pequenas tarefas mantêm a torre de pé. É assim que se sobrevive: um dia de cada vez.', 'O rádio chiou e repetiu o pedido. Alguém precisa disso feito.'],
  vigor: ['O corpo é o primeiro abrigo. Sem ele, não há caminho até o Farol.'],
  foco: ['Quem entende o mundo antigo sabe consertar o novo.'],
  engenho: ['Toda torre começou com uma tábua pregada.'],
  laco: ['Ninguém sobrevive sozinho. O grupo é a muralha mais forte.'],
  comercio: ['No posto de troca, quem se organiza negocia melhor.']
};

export function loreSugerida(nome, areaPadrao = null) {
  const n = norm(nome);
  const r = REGRAS.find((x) => (x.algum ? x.p.some((p) => casa(n, p)) : x.p.every((p) => casa(n, p)))) || REGRAS.find((x) => x.p.some((p) => p.length >= 3 && casa(n, p)));
  if (r) return { jogoNome: r.jn, jogoLore: r.lore, jogoArea: r.area };
  const area = areaPadrao || 'disciplina';
  const g = GENERICAS[area];
  return { jogoNome: nome, jogoLore: g[Math.floor(sorte('lore|' + n) * g.length)], jogoArea: area };
}

// Atividades já existentes que parecem ser a mesma coisa (para não duplicar)
export function parecidaCom(item, atividades) {
  const ps = item.parecidos || [norm(item.nome)];
  return atividades.find((a) => !a.excluido && !a.desativadoEm && ps.some((p) => casa(norm(a.nome), p))) || null;
}
