// DEPOIS DA QUEDA — Conquistas (troféus). Tudo é calculado dos seus registros a partir do início da jornada.
// Quando um troféu é alcançado, a data fica gravada (meta 'jConquistas', por jornada): ele não some se uma sequência quebrar depois.
// Recompensa: o XP do troféu entra no nível do sobrevivente.

import { PRAZOS, prazoDe } from '../servicos/pessoal-servico.js';

export const CATS_CONQ = ['Metas', 'Constância', 'Jornada', 'Rádio', 'Mente', 'Corpo', 'Laços', 'Viagens', 'Finanças'];
const somaDia = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const domingo = (s) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() - d.getDay()); return d.toISOString().slice(0, 10); };
const segunda = (s) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
// maior sequência de dias seguidos dentro de um conjunto de datas
function seqMax(datas) {
  const L = [...new Set(datas)].sort(); let m = 0, c = 0, ant = '';
  for (const d of L) { c = ant && somaDia(ant, 1) === d ? c + 1 : 1; m = Math.max(m, c); ant = d; }
  return m;
}
const firmes = (x) => x.H.filter((h) => !h.aberto && !h.descanso && !h.viagem && h.moral != null && h.moral >= 70).map((h) => h.data);

// [id, categoria, nome, critério, lore, xp, alvo, valor(ctx)]
export const CONQUISTAS = [
  ['fogueira-1', 'Constância', 'Primeira fogueira', '1 dia com moral firme', 'O primeiro dia em que o fogo durou até de manhã.', 50, 1, (x) => firmes(x).length],
  ['fogueira-7', 'Constância', 'Sete noites de fogueira', '7 dias firmes seguidos', 'Sete noites sem deixar o fogo apagar. A Lavinia gravou um risco na viga para cada uma.', 150, 7, (x) => seqMax(firmes(x))],
  ['mes-de-pe', 'Constância', 'Um mês de pé', '20 dias firmes no mesmo mês', 'Um mês inteiro em que o Refúgio não balançou.', 300, 20, (x) => { const g = {}; for (const d of firmes(x)) g[d.slice(0, 7)] = (g[d.slice(0, 7)] || 0) + 1; return Math.max(0, ...Object.values(g)); }],
  ['semana-perfeita', 'Constância', 'Semana perfeita', '7 dias seguidos com moral 90 ou mais', 'Nem a Lua lembra de uma semana assim.', 300, 7, (x) => seqMax(x.H.filter((h) => !h.aberto && h.moral >= 90).map((h) => h.data))],
  ['longe-da-nevoa', 'Constância', 'Longe da Névoa', '60 dias seguidos sem a Névoa avançar', 'A Névoa ficou lá no alto da serra, onde é o lugar dela.', 250, 60, (x) => { const ult = x.E.eventos.filter((e) => e.tipo === 'nevoa').map((e) => e.data).sort().pop() || x.inicio; return x.H.filter((h) => !h.aberto && h.data > ult).length; }],
  ['noite-tranquila', 'Constância', 'Noite tranquila', '7 dias seguidos com os Ocos em Silêncio', 'Uma semana sem um arranhão na porta. A Lua dormiu esticada no tapete.', 150, 7, (x) => seqMax((x.E.ocosHist || []).filter((h) => h.v < 25).map((h) => h.data))],
  ['resgate', 'Constância', 'O rádio reacendeu', 'recuperar um posto depois da Névoa', 'Três dias de teimosia e o rádio voltou a chiar.', 150, 1, (x) => x.E.eventos.filter((e) => e.tipo === 'resgate').length],
  ['detox-7', 'Constância', 'Uma semana limpa', '7 dias seguidos sem recair num hábito do Detox', 'Sete noites sem a luz azul. A Lavinia percebeu antes de você.', 150, 7, (x) => x.detoxRecorde],
  ['detox-30', 'Constância', 'Livre da tela', '30 dias seguidos sem recair num hábito', 'Um mês inteiro. O rádio agora é mais interessante que o celular.', 400, 30, (x) => x.detoxRecorde],
  ['cem-dias', 'Constância', 'Cem dias de jornada', '100 dias de jornada', 'Cem riscos na viga. A Lavinia parou de contar e começou a acreditar.', 400, 100, (x) => x.H.filter((h) => !h.aberto).length],
  ['posto-1', 'Jornada', 'Primeiro posto', 'conquistar a Fogueira do Lago', 'Alguém deixou peixe seco na pedra grande. Bom sinal.', 100, 1, (x) => x.postos],
  ['posto-5', 'Jornada', 'Metade do Vale', 'chegar ao posto 5', 'A ponte caiu, mas vocês passaram.', 200, 5, (x) => x.postos],
  ['vale', 'Jornada', 'Passagem do Norte', 'sair do Vale (10 postos)', 'Pela primeira vez, o Refúgio ficou para trás no horizonte.', 500, 10, (x) => x.postos],
  ['cidade', 'Jornada', 'Cidade Afundada', 'chegar à 3ª região', 'Prédios com água até o terceiro andar. Vocês aprenderam a remar.', 600, 20, (x) => x.postos],
  ['farol', 'Jornada', 'O Farol', 'chegar ao Farol', 'A luz estava acesa esse tempo todo. Esperando vocês.', 2000, 100, (x) => x.postos],
  ['construtor', 'Jornada', 'Construtor', 'erguer a 1ª estrutura', 'Uma tábua pregada. Toda torre começa assim.', 50, 1, (x) => x.construidas],
  ['refugio-de-pe', 'Jornada', 'Refúgio de pé', 'ter as 4 estruturas', 'Gerador, enfermaria, rádio e muralha. O Refúgio virou casa.', 500, 4, (x) => x.construidas],
  ['fortaleza', 'Jornada', 'Fortaleza', 'as 4 estruturas no nível máximo', 'Os Ocos olham de longe e desistem.', 1000, 12, (x) => x.niveis],
  ['chamado-1', 'Rádio', 'Primeiro Chamado', 'cumprir um Chamado do rádio', 'Alguém pediu ajuda. Você respondeu.', 50, 1, (x) => x.chamados.length],
  ['chamado-50', 'Rádio', 'Voz no rádio', 'cumprir 50 Chamados', 'Nos outros refúgios, já sabem o seu nome.', 300, 50, (x) => x.chamados.length],
  ['grandes-10', 'Rádio', 'Expedicionário', 'cumprir 10 Chamados grandes', 'As missões que ninguém queria, você trouxe de volta.', 300, 10, (x) => x.chamados.filter((r) => x.chamadoPorId[r.chamadoId]?.tamanho === 'grande').length],
  ['semana-limpa', 'Rádio', 'Semana limpa', 'cumprir todos os Chamados de uma semana', 'Nenhum pedido ficou sem resposta.', 200, 1, (x) => x.semanasLimpas],
  ['duo-30', 'Mente', 'Frequência estrangeira', '30 dias seguidos de Duolingo', 'Agora você entende metade do que o Farol transmite.', 250, 30, (x) => seqMax(x.duoDias)],
  ['duo-100', 'Mente', 'Cem transmissões', '100 dias de Duolingo', 'O alemão do rádio já não assusta.', 400, 100, (x) => x.duoDias.length],
  ['pos-4', 'Mente', 'Academia do Farol', '4 semanas seguidas com 4 h de Pós', 'Quatro semanas de lamparina acesa até tarde.', 300, 4, (x) => x.posSeq],
  ['pos-40', 'Mente', 'Quarenta horas', '40 horas de Pós', 'Quarenta horas debruçado nos manuais de antes da Queda.', 300, 2400, (x) => x.posMin],
  ['caderno-10', 'Mente', 'Arquivo do Farol', '100 aulas concluídas (Pós e Cursos)', 'Dez fragmentos decifrados. O Farol respondeu com uma frequência nova.', 200, 100, (x) => x.aulas],
  ['caderno-50', 'Mente', 'Bibliotecário do Vale', '300 aulas concluídas (Pós e Cursos)', 'Trezentas aulas. Já pedem para você explicar as coisas no Refúgio.', 500, 300, (x) => x.aulas],
  ['xadrez-30', 'Mente', 'Mente de estrategista', '30 dias seguidos com o desafio diário', 'Trinta manhãs com Seu Tomás. Ele parou de dar dicas.', 400, 30, (x) => x.desafioRecorde],
  ['pos-fim', 'Mente', 'Diploma', 'concluir a Pós', 'O velho certificado ainda vale algo neste mundo: prova que você não desistiu.', 1500, 1, (x) => (x.posConcluida ? 1 : 0)],
  ['maquina-1', 'Mente', 'Máquina desperta', 'consertar a máquina pensante (nível 1)', 'A tela piscou. Ela respondeu.', 150, 1, (x) => x.E.maquina || 0],
  ['maquina-5', 'Mente', 'A máquina fala', 'máquina pensante no nível 5', 'Ela agora prevê a Névoa melhor que Seu Tomás.', 600, 5, (x) => x.E.maquina || 0],
  ['tome', 'Mente', 'Lances do Seu Tomás', 'vencer o desafio do Seu Tomás', 'Xeque-mate. O velho riu e entregou o mapa.', 300, 1, (x) => x.desafios.filter((d) => d.sub === 'tome').length],
  ['livro-1', 'Mente', 'Páginas à luz de vela', 'terminar um livro', 'Um livro inteiro, à luz de vela, com a Lua no pé.', 100, 1, (x) => x.livros],
  ['agua-7', 'Corpo', 'Cantil cheio', 'meta de água 7 dias seguidos', 'Sete dias de cantil cheio. O corpo agradece na subida.', 150, 7, (x) => seqMax(x.aguaDias)],
  ['agua-30', 'Corpo', 'Fonte limpa', '30 dias com a meta de água', 'Você conhece cada fonte limpa do Vale.', 250, 30, (x) => x.aguaDias.length],
  ['folego', 'Corpo', 'Fôlego de batedor', '1.500 XP de Vigor', 'A serra já não parece tão alta.', 300, 1500, (x) => x.E.atributos.vigor || 0],
  ['passeios-60', 'Laços', 'Ronda da Farejadora', '60 passeios com a Lua', 'Sessenta rondas. A Lua conhece cada pedra do caminho.', 250, 60, (x) => x.passeios],
  ['treino-12', 'Corpo', 'Doze treinos', '12 treinos registrados', 'A subida da serra já não parece tão longa.', 150, 12, (x) => x.treinosN],
  ['treino-40', 'Corpo', 'Quarenta treinos', '40 treinos registrados', 'A milícia começou a te chamar para a frente da fila.', 300, 40, (x) => x.treinosN],
  ['treino-80', 'Corpo', 'Pulmão de serra', '80 treinos registrados', 'Oitenta. O shape prometido diante da fogueira chegou.', 600, 80, (x) => x.treinosN],
  ['corpo-batedor', 'Corpo', 'Corpo de batedor', '12 semanas seguidas com o peso registrado', 'Doze semanas na balança velha da enfermaria, sem faltar uma.', 250, 12, (x) => x.semanasPeso],
  ['missao-siso', 'Corpo', 'Sorriso de sobrevivente', 'concluir a missão "Tirar o siso"', 'A dor foi embora antes da subida da serra.', 300, 1, (x) => x.missao('missao-siso')],
  ['missao-tdah', 'Corpo', 'Mente mapeada', 'concluir a missão "Avaliação de TDAH"', 'Agora você tem o mapa da própria cabeça.', 400, 1, (x) => x.missao('missao-tdah')],
  ['cinema-52', 'Laços', 'Cinema no Refúgio', '52 filmes ou episódios com a Lavinia', 'Um ano de sessões. O projetor já tem lugar marcado no sofá.', 400, 52, (x) => x.comLavi],
  ['hob-desafio', 'Laços', 'Promessa do ano', 'bater um desafio do ano em Hobbies', 'Você disse que ia fazer, e fez. Escolha a capa deste troféu.', 300, 1, (x) => x.hobBatidos],
  ['sessao-a-dois', 'Laços', 'Sessão a dois', '10 filmes ou episódios com a Lavinia', 'O projetor velho, um cobertor e a Lavinia rindo das cenas.', 200, 10, (x) => x.comLavi],
  ['laco-forte', 'Laços', 'Laço forte', '1.500 XP de Laço', 'Ninguém sobrevive sozinho. Vocês três, muito menos.', 300, 1500, (x) => x.E.atributos.laco || 0],
  ['chamar-os-seus', 'Laços', 'Chamar os seus', '20 Chamados de Laço', 'Do outro lado da serra, sempre alguém atende.', 200, 20, (x) => x.chamados.filter((r) => x.chamadoPorId[r.chamadoId]?.area === 'laco').length],
  ['peao-vale', 'Mente', 'Peão do Vale', 'rating 600 no Chess.com', 'Seu Tomás parou de rir dos seus lances.', 300, 600, (x) => x.rating],
  ['torre-farol', 'Mente', 'Torre do Farol', 'rating 700 no Chess.com', 'Agora é você quem prepara as armadilhas.', 600, 700, (x) => x.rating],
  ['rei-serra', 'Mente', 'Rei da Serra', 'rating 800 no Chess.com', 'O Juramento do tabuleiro está cumprido.', 1000, 800, (x) => x.rating],
  ['guardiao-lua', 'Laços', 'Guardião da Lua', 'um mês com remédios e preventivos da Lua sem atraso', 'Nenhuma dose esquecida, nenhuma vacina vencida. A Farejadora dorme tranquila.', 250, 1, (x) => x.mesesLua],
  ['mochila-batedor', 'Viagens', 'Mochila de batedor', 'mala pronta antes de partir', 'Tudo no lugar antes do amanhecer. Batedor bom não volta para buscar nada.', 150, 1, (x) => x.malas],
  ['primeira-fronteira', 'Viagens', 'Primeira fronteira', 'visitar um país novo', 'Do outro lado da serra, o mundo continuava.', 200, 1, (x) => x.paisesN],
  ['cinco-bandeiras', 'Viagens', 'Cinco bandeiras', 'visitar 5 países novos', 'Cinco nomes novos pintados no mapa do Refúgio.', 500, 5, (x) => x.paisesN],
  ['lanc-30', 'Finanças', 'Posto de troca', '30 dias com lançamento em Finanças', 'Quem anota o combustível nunca fica parado na estrada.', 200, 30, (x) => x.lancDias],
  ['lanc-100', 'Finanças', 'Contador do Vale', '100 dias com lançamento', 'Os mercadores confiam nos seus números.', 400, 100, (x) => x.lancDias],
  ['bau-cheio', 'Finanças', 'Baú cheio', 'concluir uma meta de caixinha', 'O baú da viagem pesa. Do jeito bom.', 300, 1, (x) => x.metasCaixa]
].map(([id, cat, nome, crit, lore, xp, alvo, valor]) => ({ id, cat, nome, crit, lore, xp, alvo, valor }));

// ctx: { E, inicio, hoje, registros, chamados, radios, lancDatas, sessoesPos, posSemanas, posConcluida, leituras, luaRegs, metas, duoDias, aguaDias, desafios }
export function avaliarConquistas(c) {
  const ini = c.inicio, E = c.E, depois = (d) => d && d >= ini && d <= c.hoje;
  const regs = c.registros.filter((r) => !r.excluido && depois(r.data));
  const chamados = regs.filter((r) => r.tipo === 'chamado');
  const chamadoPorId = Object.fromEntries(c.chamados.map((x) => [x.id, x]));
  // semanas fechadas em que todos os Chamados sorteados foram cumpridos (pelo menos 3)
  const feitos = new Set(chamados.map((r) => r.data + '|' + r.chamadoId)); const sem = {};
  for (const [d, r] of Object.entries(c.radios || {})) { if (!depois(d) || segunda(d) === segunda(c.hoje)) continue; const s = (sem[segunda(d)] ||= { t: 0, f: 0 }); for (const id of r.ids || []) { s.t++; if (feitos.has(d + '|' + id)) s.f++; } }
  const posS = Object.entries(c.posSemanas || {}).filter(([s]) => s >= domingo(ini)).sort(); // semanas da Pós: domingo a sábado
  let posSeq = 0, cur = 0, ant = ''; for (const [s, m] of posS) { cur = m >= 240 && (!ant || somaDia(ant, 7) === s) ? cur + 1 : m >= 240 ? 1 : 0; ant = s; posSeq = Math.max(posSeq, cur); }
  const x = {
    E, inicio: ini, H: E.historico.filter((h) => depois(h.data)),
    postos: E.eventos.filter((e) => e.tipo === 'posto').length,
    construidas: Object.values(E.estruturas).filter((s) => s.nivel > 0).length,
    niveis: Object.values(E.estruturas).reduce((a, s) => a + s.nivel, 0),
    chamados, chamadoPorId, semanasLimpas: Object.values(sem).filter((s) => s.t >= 3 && s.f === s.t).length,
    duoDias: c.duoDias.filter(depois), aguaDias: c.aguaDias.filter(depois),
    posSeq, posMin: c.sessoesPos.filter((s) => depois(s.data)).reduce((a, s) => a + (s.minutos || 0), 0), posConcluida: c.posConcluida,
    desafios: c.desafios.filter((d) => depois(d.data)),
    livros: c.leituras.filter((l) => !l.excluido && l.tipo === 'livro' && l.status === 'concluido' && depois(l.fim)).length,
    passeios: c.luaRegs.filter((r) => !r.excluido && r.tipo === 'passeio' && depois(r.data)).length,
    comLavi: regs.filter((r) => r.tipo === 'lazer' && r.comLavinia && (r.sub === 'filme' || r.sub === 'episodio')).length + c.leituras.filter((l) => !l.excluido && l.comLavinia && l.tipo !== 'livro' && l.status === 'concluido' && depois(l.fim)).length,
    lancDias: new Set(c.lancDatas.filter(depois)).size,
    detoxRecorde: c.detoxRecorde || 0,
    aulas: (c.aulasDatas || []).filter(depois).length,
    treinosN: (c.treinos || []).filter((t) => !t.excluido && depois(t.data)).length, semanasPeso: c.semanasPeso || 0,
    missao: (id) => ((c.missoesSaude || []).some((m) => m.id === id && !m.excluido && m.concluidaEm && depois(m.concluidaEm)) ? 1 : 0),
    hobBatidos: (c.hobDesafios || []).filter((d) => c.leituras.filter((l) => !l.excluido && l.status === 'concluido' && (l.fim || '').startsWith(d.ano) && depois(l.fim) && (!d.tipo || l.tipo === d.tipo) && (!d.comLavinia || l.comLavinia)).length >= d.alvo).length, desafioRecorde: c.desafioRecorde || 0,
    rating: c.ratingMax || 0,
    malas: (c.viagens || []).filter((v) => !v.excluido && v.malaPronta && v.inicio && v.malaPronta <= v.inicio && depois(v.malaPronta)).length,
    paisesN: (c.paises || []).filter((p) => !p.excluido && p.status === 'fui' && depois(p.desde)).length, mesesLua: (c.luaGuardiao || []).filter(depois).length,
    metasCaixa: c.metas.filter((m) => !m.excluido && m.fonte === 'caixinha' && depois(m.concluidaEm)).length
  };
  // v2.32.0: metas viram troféus (marcos de 25/50/75% e a meta concluída). Só entram depois de conquistados;
  // xp 0 aqui porque o XP delas já entra pelo dia (fontes.js); `premio` é o que a tela mostra.
  const deMetas = [];
  for (const m of c.metas) {
    if (m.excluido) continue;
    const P = PRAZOS[prazoDe(m)], tipo = P.nome.slice(0, -1);
    for (const [p, d] of Object.entries(m.marcos || {})) if (depois(d)) deMetas.push({ id: 'meta-' + m.id + '-' + p, metaId: m.id, cat: 'Metas', nome: m.nome + ' · ' + p + '%', crit: 'marco de ' + p + '% · ' + tipo, lore: P.lore, xp: 0, premio: '+' + Math.round(P.xp * 0.1) + ' XP', alvo: 1, v: 1, pct: 1, data: d });
    if (depois(m.concluidaEm)) deMetas.push({ id: 'meta-' + m.id, metaId: m.id, cat: 'Metas', nome: m.nome, crit: 'meta concluída · ' + tipo, lore: P.lore, xp: 0, premio: '+' + P.xp + ' XP, +' + P.rec + ' e baú', alvo: 1, v: 1, pct: 1, data: m.concluidaEm });
  }
  return [...CONQUISTAS.map((k) => { let v = 0; try { v = k.valor(x) || 0; } catch { v = 0; } return { ...k, v, pct: Math.min(1, v / k.alvo) }; }), ...deMetas];
}
