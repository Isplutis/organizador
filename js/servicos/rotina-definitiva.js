// Rotina definitiva de 2027 (v2.56.0, pedida em 29/12/2026; doc 48 do projeto). Vale a partir de 29/12: os dias de antes ficam como estavam.
// Uma vez por registro (campo aj2912, que sincroniza): rodar de novo, ou em outro aparelho, não desfaz o que você mudar depois.
import { db } from '../db.js';
import { versaoEm, hojeStr } from './rotina-servico.js';
import { rechavear } from './passos-servico.js';
import { salvarPlano, sincPasseiosRotina, CFG_PADRAO, ATIV_PASSEIO } from './lua-servico.js';

export const D = '2026-12-29', NOVO = '2026-12-15T00:00:00.000Z';
const depois = (r) => new Date((Date.parse(r?.atualizadoEm) || Date.parse(NOVO)) + 1).toISOString();
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const de = (...pares) => { const h = {}; for (const [dias, hs] of pares) for (const d of dias) h[d] = [...hs]; return h; };
const U = [1, 2, 3, 4, 5], SQ = [1, 2, 4, 5], Q = [3], S = [6], DOM = [0], T = [0, 1, 2, 3, 4, 5, 6];

// checklists: i = itens · l = a Lavinia pode fazer · a = ação do item
const LOUCA = ['Lavou a louça?', 'E a louça em cima do fogão?', 'Limpou o fogão?', 'Fechou os armários?'];
const JANELAS = 'Abriu as janelas?', CAMA = 'Arrumou a cama?', CREATINA = 'Colocou a creatina?';
const acordar = { i: ['Escovou os dentes?', JANELAS, CAMA], l: [JANELAS, CAMA] }, creatina = { i: [CREATINA], a: { [CREATINA]: 'creatina' } };
const louca = () => ({ i: LOUCA, l: LOUCA });

// de/para: marcações de hoje feitas nos horários antigos
export const ATIVIDADES = [
  { id: 'r27-acordar', nome: 'Acordar', h: de([[1, 2, 3, 4, 5, 6], ['06:00']], [DOM, ['07:00']]), av: { '06:00': acordar, '07:00': acordar } },
  { id: 'r27-agua', nome: 'Beber 500 ml de água', h: de([[1, 2, 3, 4, 5, 6], ['06:05']], [DOM, ['07:05']]), av: { '06:05': creatina, '07:05': creatina }, x: { aguaMl: 500 }, j: ['Encher o cantil', 'Água limpa é a primeira moeda depois da Queda.', 'vigor'] },
  { id: ATIV_PASSEIO, nome: 'Passeio com a Lua', h: de([U, ['06:10', '13:00', '16:45', '19:10']], [S, ['06:10', '19:10']], [DOM, ['07:10', '19:10']]), x: { opcionais: ['16:45'], outraPessoa: 'Lavinia' }, j: ['Ronda com a Farejadora', 'A Lua fareja o perímetro e avisa quando algo se move na Névoa.', 'laco'] },
  { id: 'r27-escritorio', nome: 'Organizar o escritório para estudar', h: de([U, ['06:40']]), j: ['Mesa dos manuais', 'Mesa limpa, vela acesa, caderno aberto. O estudo começa antes da primeira página.', 'foco'] },
  { id: 'r27-pos', nome: 'Pós', h: de([U, ['07:10', '08:30']], [S, ['10:00', '11:00']]), para: { '06:30': '07:10', '07:05': '08:30' }, j: ['Manuais do Instituto', 'O Farol só abre a porta para quem terminou a formação.', 'foco'] },
  { id: 'r27-cafe', nome: 'Refeições', h: de([SQ, ['08:00', '12:30', '16:30', '20:10']], [Q, ['08:00', '12:30', '16:30', '21:45']], [S, ['09:00', '12:30']]), para: { '16:00': '16:30' },
    av: { '08:00': louca(), '09:00': louca(), '12:30': louca(), '16:30': louca(), '20:10': louca(), '21:45': louca() }, j: ['Ranchos do dia', 'Sobrevivente que come mal não aguenta a subida da serra.', 'vigor'] },
  { id: 'r27-ronda', nome: 'Ronda da casa', h: de([U, ['09:20']]), para: { '09:25': '09:20' }, av: { '09:20': { i: ['Recolheu o que estava jogado?', 'Armários e portas fechadas?'], l: ['Recolheu o que estava jogado?', 'Armários e portas fechadas?'] } }, j: ['Ronda da torre', 'Porta fechada, nada largado no chão. Um Refúgio em ordem não chama atenção.', 'engenho'] },
  { id: 'r27-prioridades', nome: 'Definir as prioridades do dia', h: de([U, ['09:25']]), av: { '09:25': { i: ['Anotar no caderninho'] } }, j: ['Três consertos', 'Três consertos por dia. O resto espera na prateleira.', 'disciplina'] },
  { id: 'r27-abrir', nome: 'Trabalho', h: de([U, ['09:30', '13:30', '17:00']]), av: { '09:30': { i: ['Está de camisa?', 'Pegou a garrafa d\'água?', 'Celular e relógio no modo Trabalho?'] },
    '17:00': { i: ['Fechou as janelas da casa?'], l: ['Fechou as janelas da casa?'] } }, j: ['Oficina aberta', 'Você conserta rádios e equipamentos para outros refúgios. Um turno de cada vez.', 'disciplina'] },
  { id: 'r27-fogueira', nome: 'Tempo livre com a Lavinia', h: de([SQ, ['20:30']]), para: { '20:00': '20:30' }, av: { '20:30': { i: ['Celular longe o tempo todo?'] } }, j: ['Hora da fogueira', 'O rádio desligado, o fogo aceso. Ninguém olha para telas.', 'laco'] },
  { id: 'r27-pia', nome: 'Garantir que a pia está limpa', h: de([SQ, ['22:00']], [Q, ['22:15']]), j: ['Última pia', 'Resto de comida chama praga, e praga chama coisa pior.', 'engenho'] },
  { id: 'r27-luzes', nome: 'Deitar para dormir', h: de([U, ['22:30']]), av: { '22:30': { i: ['Celular no chão?', 'Relógio e celular no modo Sono?'] } }, j: ['Apagar as luzes', 'Luz atrai os Ocos. Nenhuma tela acesa na torre.', 'disciplina'] },
  { id: 'r27-sairfut', nome: 'Sair para o futebol', h: de([Q, ['19:35']], [S, ['06:35']]), j: ['Chamada da milícia', 'Chuteira na mochila, portão trancado. O treino não espera atrasado.', 'vigor'] },
  { id: 'r27-futebol', nome: 'Futebol', h: de([Q, ['20:00']], [S, ['07:00']]), j: ['Treino da milícia', 'Os vizinhos treinam juntos para defender o vale.', 'vigor'] },
  { id: 'r27-xadrez', nome: 'Xadrez (30 min)', h: de([S, ['14:00']]), j: ['Partida com Seu Tomás', 'Seu Tomás só entrega mapas a quem lhe dá xeque-mate.', 'foco'] },
  { id: 'r27-financas', nome: 'Revisão das finanças', h: de([DOM, ['20:30']]), para: { '18:20': '20:30' }, j: ['Contar o Combustível', 'Quem não conta o combustível fica parado na estrada.', 'comercio'] },
  // sem horário, todo dia
  { id: 'r27-duo', nome: 'Duolingo', h: de([T, []]), para: { '13:15': '', '13:00': '' }, x: { modoHora: 'ate' }, j: ['Voz do outro lado', 'Um dia, uma voz do outro lado vai responder. É bom entender o que ela diz.', 'foco'] },
  { id: 'r27-xadduo', nome: 'Desafio diário de xadrez (Duolingo)', h: de([T, []]), x: { modoHora: 'ate' }, j: ['Lance do rádio', 'Um lance por dia, ditado pela frequência.', 'foco'] },
  { id: 'r27-xadcc', nome: 'Desafio diário de xadrez (Chess.com)', h: de([T, []]), x: { modoHora: 'ate' }, j: ['Lances do Seu Tomás', 'Cada tática vencida é um mapa mais perto.', 'foco'] },
  { id: 'r27-gastos', nome: 'Anotar os gastos do dia', h: de([T, []]), para: { '19:45': '', '19:15': '' }, x: { modoHora: 'ate' }, j: ['Conferir o tambor', 'Quem mede o combustível toda noite nunca fica parado na estrada.', 'comercio'] },
  { id: 'r27-trancar', acha: 'trancar a casa', nome: 'Trancar a casa', h: de([T, []]), para: { '22:30': '' }, av: { '': { i: ['Conferiu as janelas?', 'Conferiu a porta?'] } }, x: { modoHora: 'ate' }, j: ['Trancar a torre', 'Janela, porta, tranca. Só depois a torre dorme.', 'engenho'] },
  // acabaram: continuam pausadas até você reativar
  { id: 'r27-fruta', nome: 'Comer uma fruta', h: { ...de([[0, 1, 2, 3, 4, 5], []]), 6: ['06:30'] }, pausada: true }
];
// viraram item de outra atividade, ou saíram: ficam em Pausadas, com o histórico
const PAUSAR = ['r27-cama', 'r27-creatina', 'r27-revisao', 'r27-fechar', 'r27-ler', 'duolingo'], PAUSAR_NOME = ['abrir as janelas', 'fechar as janelas', 'encerrar o trabalho e anotar pendencias'];

export async function rotinaDefinitiva() {
  const usa = await db.atividades.get('r27-abrir');
  if (!usa || usa.excluido) return; // só para quem usa a rotina combinada
  const todas = (await db.atividades.toArray()).filter((a) => !a.excluido), marcas = await db.marcacoes.where('data').equals(D).toArray();
  const feita = (a) => marcas.find((m) => m.atividadeId === a.id && ['f', 'o'].includes(m.valor));
  // o que você já tinha feito em 29/12 e virou item continua marcado
  const itens = [];
  for (const a of todas) {
    const n = norm(a.nome); if (a.aj2912 || !(PAUSAR.includes(a.id) || (PAUSAR_NOME.includes(n) && a.criadoEm < D))) continue;
    if (a.desativadoEm) { await db.atividades.update(a.id, { aj2912: true, atualizadoEm: depois(a) }); continue; } // já pausada: só não repetir se você reativar
    const it = { 'r27-cama': ['r27-acordar|06:00', CAMA], 'r27-creatina': ['r27-agua|06:05', CREATINA] }[a.id] || (n === 'abrir as janelas' ? ['r27-acordar|06:00', JANELAS] : null), m = it && feita(a);
    if (m) itens.push([...it, m.valor]);
    await db.atividades.update(a.id, { desativadoEm: D, aj2912: true, atualizadoEm: depois(a) });
  }
  if (itens.length) {
    const k = 'itens-' + D, x = (await db.meta.get(k)) || { chave: k, m: {} }, m = { ...x.m };
    for (const [ch, t, v] of itens) m['atividades:' + ch] = [...new Set([...(m['atividades:' + ch] || []), t, ...(v === 'o' ? ['L:' + t] : [])])];
    await db.meta.put({ ...x, m, atualizadoEm: depois(x) });
  }
  for (const n of ATIVIDADES) {
    const a = (n.acha && todas.find((x) => norm(x.nome) === n.acha)) || await db.atividades.get(n.id);
    if (a?.aj2912 || (n.pausada && (!a || a.excluido))) continue;
    const [jogoNome, jogoLore, jogoArea] = n.j || [], jogo = n.j ? { jogoNome, jogoLore, jogoArea } : {};
    const nova = { nome: n.nome, modoHora: 'as', ...jogo, noite: '', ...(n.x || {}), avisos: n.av || {}, aj2912: true, excluido: false };
    const versao = { desde: D, horarios: n.h };
    if (!a) { await db.atividades.put({ id: n.id, tipo: 'fixo', agua: false, outraPessoa: '', aguaMl: 0, ...nova, versoes: [versao], criadoEm: D, desativadoEm: null, atualizadoEm: NOVO }); continue; }
    const volta = a.desativadoEm && !n.pausada ? { desativadoEm: null, pausas: a.desativadoEm < D ? [...(a.pausas || []), { de: a.desativadoEm, ate: D }] : a.pausas || [] } : {};
    await db.atividades.update(a.id, { ...nova, ...volta, versoes: [...(a.versoes || []).filter((v) => v.desde < D), versao], atualizadoEm: depois(a) });
    for (const m of marcas) { // marcações de 29/12 nos horários antigos passam para os novos
      const h = n.para?.[m.hora]; if (h == null || m.atividadeId !== a.id || !m.valor) continue;
      await db.marcacoes.put({ ...m, id: `${D}|${a.id}|${h}`, hora: h, atualizadoEm: depois(m) });
      await db.marcacoes.update(m.id, { valor: null, atualizadoEm: depois(m) });
    }
  }
  // desafio de xadrez já feito em 29/12: os dois itens novos nascem marcados
  const des = await db.eDesafio.get(D);
  if (des && !des.excluido) for (const id of ['r27-xadduo', 'r27-xadcc']) { const k = `${D}|${id}|`; if (!(await db.marcacoes.get(k))) await db.marcacoes.put({ id: k, data: D, atividadeId: id, hora: '', valor: 'f', quem: null, motivo: '', atualizadoEm: NOVO }); }

  // ---------- Lua: passeios (3 nos dias úteis + 1 opcional, 2 no fim de semana), refeições 08:00 e 20:00, remédios 07:00/19:00 e 08:00/20:00 ----------
  const lua = await db.meta.get('luaCfg');
  if (!lua?.aj2912) {
    const ps = { ...CFG_PADRAO.passeios, ...(lua?.passeios || {}) }, rf = { ...CFG_PADRAO.refeicoes, ...(lua?.refeicoes || {}) }, hs = ['08:00', '20:00'];
    const mudou = JSON.stringify(rf.horarios) !== JSON.stringify(hs);
    await db.meta.put({ ...(lua || {}), chave: 'luaCfg', aj2912: true, passeiosAntes: { ...ps, ate: D },
      passeios: { ...ps, meta: 3, horarios: [], porDia: { ...Object.fromEntries(T.map((d) => [d, { ...(ps.porDia?.[d] || {}), meta: 3 }])), 0: { ...(ps.porDia?.[0] || {}), meta: 2 }, 6: { ...(ps.porDia?.[6] || {}), meta: 2 } } },
      refeicoes: mudou ? { ...rf, horarios: hs, horariosAntes: [...(rf.horariosAntes || []), { ate: D, horarios: rf.horarios }], ...(rf.avisos ? { avisos: rechavear(rf.avisos, rf.horarios, hs) } : {}) } : rf, atualizadoEm: depois(lua) });
    // só acrescenta o segundo horário quando não há dúvida de qual remédio é; nunca tira nem troca um horário
    const rem = (await db.luaPlanos.toArray()).filter((p) => !p.excluido && p.ativo !== false && p.cat === 'remedio' && (!p.fim || p.fim >= hojeStr()));
    for (const [manha, noite] of [['07:00', '19:00'], ['08:00', '20:00']]) {
      const l = rem.filter((p) => (p.horarios || []).includes(manha));
      if (l.length === 1 && !rem.some((p) => (p.horarios || []).includes(noite))) await salvarPlano({ id: l[0].id, horarios: [...l[0].horarios, noite].sort() });
    }
    const velha = marcas.find((m) => m.atividadeId === ATIV_PASSEIO && !m.hora && m.valor); if (velha) await db.marcacoes.update(velha.id, { valor: null, atualizadoEm: depois(velha) });
    await sincPasseiosRotina(D);
  }

  // ---------- Metas da semana (Rádio) e Ler ----------
  const mas = await db.atividades.get('r27-massagem');
  if (mas && !mas.aj2912) await db.atividades.update(mas.id, { aj2912: true, versoes: [...(mas.versoes || []).filter((v) => v.desde < D), { desde: D, vezes: 3, aleatoria: false }], atualizadoEm: depois(mas) });
  const ler = await db.jChamados.get('sug-ler'); // Ler saiu da Rotina e virou Chamado: 2x por semana, sem subir para 3x
  if (ler && !ler.excluido && !ler.aj2912) await db.jChamados.update(ler.id, { aj2912: true, ativo: true, vezes: 2, vezesDepois: null, atualizadoEm: depois(ler) });

  // ---------- lembretes, água, fruta e metas ----------
  const nt = await db.meta.get('notifCfg');
  if (nt?.itens && !nt.aj2912) {
    const it = { ...nt.itens }; for (const [k, a, b] of [['cafe', '16:00', '16:30'], ['encerrar', '19:30', '18:30']]) if (it[k]?.h === a) it[k] = { ...it[k], h: b };
    await db.meta.put({ ...nt, itens: it, aj2912: true, atualizadoEm: depois(nt) });
  }
  const ag = await db.meta.get('agua'); if (ag && !ag.aj2912) await db.meta.put({ ...ag, aj2912: true, ...(ag.dorme === '22:00' ? { dorme: '22:30' } : {}), atualizadoEm: depois(ag) });
  const fr = await db.meta.get('frutaMeta'); if (!fr?.aj2912) await db.meta.put({ chave: 'frutaMeta', valor: 1, aj2912: true, atualizadoEm: depois(fr) });
  for (const [id, muda] of [['meta27-enc-luzes', { nome: '20 noites de semana com o celular no chão', ref: 'Deitar para dormir' }], ['meta27-enc-fruta', { nome: '1 fruta por dia', ref: 'Comer uma fruta' }], ['meta27-con-diario', { excluido: true }]]) {
    const m = await db.pMetas.get(id); if (m && !m.excluido && !m.aj2912) await db.pMetas.update(id, { ...muda, aj2912: true, atualizadoEm: depois(m) });
  }
}

// v2.58.0 (29/12, doc 49 do projeto): Chamados de 20 para 5 (3 ligados), barba vira Meta da semana, cafeteira vira Casa e as repetidas da Casa se juntam.
// Uma vez (meta rc2912, que sincroniza). Pelo nome: parte das tarefas foi criada por ele, com id aleatório.
const SAI_RADIO = ['pos (noite)', 'puzzles de xadrez', 'revisar os gastos da semana', 'jogar pc com os amigos', 'arrumar o escritorio', 'limpar o aspirador', 'trocar lencois, fronhas e toalhas', 'investir',
  'separar dinheiro da lua de mel', 'atualizar a lista de compras', 'anotar conquistas do trabalho', 'pesquisar natacao', 'colorir', 'fazer a barba', 'limpar a cafeteira'];
const mexe = (tab, r, m) => r && db[tab].update(r.id, { ...m, atualizadoEm: depois(r) });
export async function radioECasa() {
  const usa = await db.atividades.get('r27-abrir');
  if (!usa || usa.excluido || await db.meta.get('rc2912')) return;
  for (const c of await db.jChamados.toArray()) {
    if (c.excluido) continue;
    if (SAI_RADIO.includes(norm(c.nome))) await mexe('jChamados', c, { excluido: true });
    else if (norm(c.nome) === 'ligar para a familia') await mexe('jChamados', c, { ativo: true, vezes: 1, periodo: 'semana' });
  }
  if (!(await db.atividades.get('r27-barba'))) await db.atividades.put({ id: 'r27-barba', nome: 'Fazer a barba', tipo: 'semanal', modoHora: 'ate', agua: false, outraPessoa: '', aguaMl: 0, versoes: [{ desde: D, vezes: 1, aleatoria: false }],
    criadoEm: D, desativadoEm: null, atualizadoEm: NOVO, excluido: false, jogoNome: 'Navalha do batedor', jogoLore: 'Rosto limpo, máscara que veda. No posto, quem cuida de si aguenta mais um inverno.', jogoArea: 'vigor', noite: '' });

  const T = (await db.casaTarefas.toArray()).filter((t) => !t.excluido && !t.pausadaEm), acha = (n) => T.find((t) => norm(t.nome) === n), sai = (t) => mexe('casaTarefas', t, { excluido: true });
  const lencol = acha('trocar lencois e fronhas'); if (lencol) { await mexe('casaTarefas', lencol, { nome: 'Trocar lençóis, fronhas e toalhas' }); await sai(acha('trocar toalhas')); }
  const sab = acha('limpar aspiradores'), quinze = acha('limpar os aspiradores'), todoSab = { nome: 'Limpar os aspiradores', freq: 'semanal', dias: [6] };
  if (sab) { await mexe('casaTarefas', sab, todoSab); await sai(quinze); } else await mexe('casaTarefas', quinze, { ...todoSab, desde: D });
  if (acha('limpar o filtro da maquina de lavar')) await sai(acha('filtro da maquina de lavar'));
  for (const id of ['fora-louca', 'fora-cama']) await sai(T.find((t) => t.id === id));
  if (!(await db.casaTarefas.get('mt-cafeteira'))) await db.casaTarefas.put({ id: 'mt-cafeteira', nome: 'Limpar a cafeteira', ic: '☕', freq: 'semanal', dias: [6], cada: 0, hora: '', quem: 'eu', quemFora: '', fora: false, noRadio: true, pessoas: [], rotina: true, ordem: 99, desde: D, pausadaEm: D, excluido: false, atualizadoEm: NOVO }); // parada até ele comprar cápsulas

  // cópias de atividades que ele passou para o dia seguinte e depois pausou (apareciam como "Compromisso")
  const paradas = new Set((await db.atividades.toArray()).filter((a) => !a.excluido && a.desativadoEm).map((a) => norm(a.nome)));
  for (const c of await db.aCompromissos.where('data').aboveOrEqual(D).toArray()) if (!c.excluido && !c.repete && paradas.has(norm(c.titulo))) await mexe('aCompromissos', c, { excluido: true });
  await db.meta.put({ chave: 'rc2912', valor: true, atualizadoEm: NOVO });
}

// v2.59.0 (29/12, doc 50): o Trabalho saiu. Tira dos checklists os itens que abriam a aba, o hábito do Detox e duas tarefas antigas da Casa já cobertas pela Rotina.
// Sem trava: depois da primeira vez não sobra nada para tirar.
const ACOES_TRAB = ['missoes', 'manha', 'cafe', 'noite'];
export function semTrabalho(avisos) {
  const r = {};
  for (const [h, v] of Object.entries(avisos || {})) {
    const sai = Object.entries(v.a || {}).filter(([, x]) => ACOES_TRAB.includes(x)).map(([t]) => t);
    if (!sai.length) { r[h] = v; continue; }
    const { a, ...resto } = v, fica = Object.fromEntries(Object.entries(a).filter(([t]) => !sai.includes(t)));
    const i = (v.i || []).filter((t) => !sai.includes(t)); if (i.length) r[h] = { ...resto, i, ...(Object.keys(fica).length ? { a: fica } : {}) };
  }
  return r;
}
export async function tirarTrabalho() {
  for (const a of await db.atividades.toArray()) if (Object.values(a.avisos || {}).some((v) => Object.values(v?.a || {}).some((x) => ACOES_TRAB.includes(x)))) await mexe('atividades', a, { avisos: semTrabalho(a.avisos) });
  const h = await db.dHabitos.get('dh-celular-trabalho'); if (h && !h.excluido) await mexe('dHabitos', h, { excluido: true });
  for (const t of await db.casaTarefas.toArray()) if (!t.excluido && t.pausadaEm && ['organizacao geral: escritorio', 'tirar o lixo'].includes(norm(t.nome))) await mexe('casaTarefas', t, { excluido: true });
}

// v2.60.0 (29/12): os blocos de Trabalho não apareciam na Rotina dele. Uma vez (campo tr2912 na atividade): desfaz tudo o que esconde só essa atividade.
// Pausa, horários vazios, "pular" (o formato antigo tirava os três blocos de uma vez) e tipo de dia que a oculta. Depois disso, o que ele mudar vale.
export async function mostrarTrabalho() {
  // v2.60.1: as de entrada gradual (Trabalho, Fruta) nasceram com início em 15/01/2027 e as migrações só trocavam os horários: ficavam fora até lá.
  for (const { id } of ATIVIDADES) { const x = await db.atividades.get(id); if (x?.criadoEm > D) await mexe('atividades', x, { criadoEm: D }); }
  const ID = 'r27-abrir', a = await db.atividades.get(ID); if (!a || a.tr2912) return;
  const cfg = await db.meta.get('diaCfg');
  if (cfg?.tipos?.some((t) => t.ocultar?.includes(ID))) await db.meta.put({ ...cfg, tipos: cfg.tipos.map((t) => ({ ...t, ocultar: (t.ocultar || []).filter((x) => x !== ID) })), atualizadoEm: depois(cfg) });
  for (const p of await db.meta.where('chave').startsWith('diaPlano-').toArray()) {
    if (p.chave.slice(9) < D || !p.pular?.some((x) => x.split('|')[0] === ID)) continue;
    await db.meta.put({ ...p, pular: p.pular.filter((x) => x.split('|')[0] !== ID), atualizadoEm: depois(p) });
  }
  const h = versaoEm(a.versoes || [], hojeStr())?.horarios, vazio = ![1, 2, 3, 4, 5].every((d) => h?.[d]?.length);
  await mexe('atividades', a, { tr2912: true, excluido: false, desativadoEm: null, pausas: (a.pausas || []).filter((p) => p.ate <= D),
    ...(vazio ? { versoes: [...(a.versoes || []).filter((v) => v.desde < D), { desde: D, horarios: ATIVIDADES.find((x) => x.id === ID).h }] } : {}) });
}

// v2.61.0: os dois Chamados desligados viraram as sextas e o presente do mês, na aba Lavinia
export async function tirarChamadosLavinia() {
  for (const c of await db.jChamados.toArray()) if (!c.excluido && c.ativo === false && ['sair com a lavinia', 'presente para a lavinia'].includes(norm(c.nome))) await mexe('jChamados', c, { excluido: true });
}

// v2.62.0: tarefas de "Lavinia fora" na semana do mestrado. Uma vez por tarefa (campo f6200, que sincroniza).
const FORA_TAREFAS = { 'fora-cozinhar': { freq: 'semanal', dias: [0], quem: 'nos' }, 'fora-roupa': { freq: 'semanal', dias: [0, 3] }, 'fora-varrer': { freq: 'diaria', dias: [] }, 'fora-banheiro': { freq: 'semanal', dias: [4] } };
export async function semanaMestrado() {
  for (const [id, m] of Object.entries(FORA_TAREFAS)) { const t = await db.casaTarefas.get(id); if (t && !t.excluido && !t.f6200) await mexe('casaTarefas', t, { ...m, f6200: true }); }
}
