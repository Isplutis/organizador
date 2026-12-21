// Ajustes únicos pedidos pelo Bernardo (07/12/2026). Idempotentes e com ids fixos: rodar de novo, ou em outro aparelho, não duplica nada.
// Rodam ao abrir o app e depois de cada sincronização (os dados podem chegar do Drive depois).
import { db, agora } from '../db.js';
import { ROTINA_2027 } from '../jogo/lore.js';
import { usarMetasCombinadas } from './pessoal-servico.js';
import { versaoEm, hojeStr, somaDias } from './rotina-servico.js';

const ENSAIO = '2026-12-07';
export const INICIO_2027 = '2027-01-01'; // a jornada de verdade (o que vem antes é ensaio) // Rotina 2027 em ensaio desde esta data (antes valia só a partir de 01/01/2027)

const REAIS_PADRAO = [['rp-doce', 'Açaí, sorvete ou doce favorito', 150], ['rp-game', '1 h de videogame num dia de semana', 120], ['rp-lua', 'Petisco ou brinquedo novo para a Lua', 300],
  ['rp-delivery', 'Delivery (pizza, hambúrguer)', 700], ['rp-cinema', 'Cinema a dois', 800], ['rp-galo-bar', 'Jogo do Galo num bar', 600], ['rp-jogo-livro', 'Jogo ou livro novo', 2500],
  ['rp-jantar', 'Jantar especial com a Lavinia', 3000], ['rp-galo-arena', 'Ingresso para jogo do Galo na Arena MRV', 3500], ['rp-roupa', 'Tênis ou roupa nova', 8000], ['rp-viagem', 'Fim de semana fora', 12000]];
export async function ajustesUnicos() {
  try {
    // 1) Rotina 2027 começa já: atividades r27-* que começavam em 01/01/2027 passam a valer desde 07/12 (as de entrada gradual mantêm a data delas)
    for (const a of await db.atividades.toArray()) {
      if (a.excluido || !String(a.id).startsWith('r27-') || a.criadoEm !== '2027-01-01') continue;
      const versoes = (a.versoes || []).map((v) => (v.desde === '2027-01-01' ? { ...v, desde: ENSAIO } : v));
      await db.atividades.update(a.id, { criadoEm: ENSAIO, versoes, atualizadoEm: agora() });
    }
    // 2) Chamado: fazer a barba toda sexta (se foi excluído de propósito, não volta)
    if (!(await db.jChamados.get('ch-barba'))) {
      await db.jChamados.put({ id: 'ch-barba', nome: 'Fazer a barba', jogoNome: 'Navalha do batedor', lore: 'Rosto limpo, máscara que veda. No posto, quem cuida de si aguenta mais um inverno.', vezes: 1, periodo: 'semana', tamanho: 'rapido', area: 'vigor', dias: [5], ativo: true, excluido: false, atualizadoEm: agora() });
    }
    // 3) Detox: parar de dormir com vídeo no YouTube
    if (!(await db.dHabitos.get('dh-youtube'))) {
      await db.dHabitos.put({ id: 'dh-youtube', nome: 'Dormir com vídeo no YouTube', inicio: ENSAIO, ativo: true, excluido: false, atualizadoEm: agora() });
    }
    // 4) Casa de volta na Rotina: tarefas que a triagem de 06/12 pausou para virar Chamado do rádio voltam para a Rotina
    //    (continuam valendo como Chamado ao serem marcadas); a cópia no rádio sai do sorteio. Reserva (Lavinia/Depois) não muda.
    for (const t of await db.casaTarefas.toArray()) {
      if (t.excluido || !t.noRadio || !t.pausadaEm || t.reserva) continue;
      await db.casaTarefas.update(t.id, { pausadaEm: null, atualizadoEm: agora() });
      const ch = await db.jChamados.get('casa-' + t.id);
      if (ch && !ch.excluido && ch.ativo !== false) await db.jChamados.update(ch.id, { ativo: false, atualizadoEm: agora() });
    }
    // 5) Detox: celular no horário de trabalho (só para marcar no app)
    if (!(await db.dHabitos.get('dh-celular-trabalho'))) {
      await db.dHabitos.put({ id: 'dh-celular-trabalho', nome: 'Celular no horário de trabalho (só vale para marcar no app)', inicio: '2026-12-07', ativo: true, excluido: false, atualizadoEm: agora() });
    }
    // 6) Juramento do alemão passa a contar sozinho pelo Score do Duolingo (Fase 10, aprovado em 07/12)
    const ja = await db.pMetas.get('meta27-jur-alemao');
    if (ja && !ja.excluido && ja.tipo === 'manual' && !ja.migScore) {
      // o último Score que você informou na meta vira o primeiro registro do histórico (se ainda não houver nenhum)
      if (+ja.progresso > 0 && !(await db.lScore.count())) await db.lScore.put({ id: 'sc-' + String(ja.atualizadoEm || '2026-12-04').slice(0, 10), data: String(ja.atualizadoEm || '2026-12-04').slice(0, 10), valor: +ja.progresso, excluido: false, atualizadoEm: agora() });
      await db.pMetas.update(ja.id, { tipo: 'auto', fonte: 'duoScore', unidade: 'score', migScore: true, atualizadoEm: agora() });
    }
    // 7) Rotina 2027: "Duolingo alemão (10 min)" vira "Alemão e Xadrez (10 min)" (o dia alterna; pedido de 07/12). Só se o nome ainda for o original.
    const duo = await db.atividades.get('r27-duo');
    if (duo && !duo.excluido && duo.nome === 'Duolingo alemão (10 min)') await db.atividades.update('r27-duo', { nome: 'Alemão e Xadrez (10 min)', atualizadoEm: agora() });
    // 8) Duolingo duplicado na Rotina: fica só a missão das 22h15 (r27-duo); a antiga "duolingo" (sem horário) é desativada, não apagada
    const velho = await db.atividades.get('duolingo'), novo = await db.atividades.get('r27-duo');
    if (velho && !velho.excluido && !velho.desativadoEm && novo && !novo.excluido && !novo.desativadoEm) {
      const h = new Date(), hoje = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
      await db.atividades.update('duolingo', { desativadoEm: hoje, atualizadoEm: agora() });
    }
    // 9) A jornada de verdade começa em 01/01/2027 (decisão de 07/12): o que vier antes é ensaio. Na primeira abertura a partir de 01/01,
    //    o início passa para 01/01/2027 (nível, recursos, postos e troféus recomeçam; registros do app e o livro ficam guardados). Só uma vez.
    {
      const h = new Date(), hoje = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
      const j = await db.meta.get('jogo');
      if (hoje >= INICIO_2027 && j && j.inicio && j.inicio < INICIO_2027 && !j.zerado2027) await db.meta.put({ ...j, inicio: INICIO_2027, ensaioDesde: j.inicio, zerado2027: true, atualizadoEm: agora() });
    }
    // 10) "Puzzles de xadrez" sai do sorteio do Rádio (08/12): repetia o desafio diário, que só aparece nos dias de xadrez. Histórico fica.
    for (const c of await db.jChamados.toArray()) if (!c.excluido && c.ativo !== false && /^puzzles de xadrez$/i.test(c.nome || '')) await db.jChamados.update(c.id, { ativo: false, atualizadoEm: agora() });
    // 11) Alemão e Xadrez (08/12): nome e lore no jogo falavam só de xadrez. Troca só se ainda for o texto automático.
    for (const id of ['r27-duo', 'duolingo']) {
      const a = await db.atividades.get(id);
      if (a && !a.excluido && (!a.jogoNome || /tom[eéá]|partida|frequ[eê]ncia estrangeira/i.test(a.jogoNome))) await db.atividades.update(id, { jogoNome: 'Frequência e tabuleiro', jogoLore: 'Um dia, a frequência estrangeira em alemão; no outro, uma partida com Seu Tomás. Dez minutos que abrem os caminhos do Vale.', atualizadoEm: agora() });
    }
    // 12) Pedidos de 13/12 (v2.6.0), valendo a partir de 14/12: trabalho na Rotina (seg a sex 09:30 e 18:30), as 4 refeições todo dia
    //     e "Comer 3 porções de fruta" (marcada sozinha pelo contador de Saúde). Uma vez por atividade (campo aj1312); excluída por você não volta.
    {
      const DESDE = '2026-12-14', W = [1, 2, 3, 4, 5], T = [0, 1, 2, 3, 4, 5, 6];
      const novas = [
        ['abrir', W, ['09:30']], ['fechar', W, ['18:30']], ['cafe', T, ['06:50']], ['almoco', T, ['13:00'], 'Almoço'],
        ['lanche', T, ['16:00'], 'Café da tarde', 'Rancho da tarde', 'Um pedaço de pão e café quente seguram até a noite.'],
        ['janta', T, ['20:00'], 'Janta', 'Rancho da noite', 'A última refeição do dia, ao pé da fogueira.'],
        ['fruta', T, [], 'Comer 3 porções de fruta']
      ];
      for (const [k, dias, hs, nome, jn, lore] of novas) {
        const id = 'r27-' + k, base = ROTINA_2027.find((x) => x.k === k), a = await db.atividades.get(id);
        if (a?.excluido || a?.aj1312 || (k === 'cafe' && a)) continue; // café da manhã: só cria se faltar (o horário pode ser seu)
        const horarios = Object.fromEntries(dias.map((d) => [d, [...hs]]));
        const versoes = [...(a?.versoes || []).filter((v) => v.desde < DESDE), { desde: DESDE, horarios }];
        const jogo = { jogoNome: jn || base?.jn || nome, jogoLore: lore || base?.lore || '', jogoArea: base?.area || 'vigor', noite: base?.noite || '' };
        if (a) await db.atividades.update(id, { ...(nome ? { nome } : {}), versoes, desativadoEm: null, aj1312: true, atualizadoEm: agora() });
        else await db.atividades.put({ id, nome: nome || base.nome, tipo: 'fixo', modoHora: base?.modo || 'ate', agua: false, outraPessoa: '', aguaMl: 0,
          versoes, criadoEm: DESDE, desativadoEm: null, aj1312: true, atualizadoEm: agora(), excluido: false, ...jogo });
      }
      // meta nova "3 porções de fruta por dia" para quem já usa as metas combinadas de 2027 (as excluídas não voltam)
      if (await db.pMetas.get('meta27-enc-duo')) await usarMetasCombinadas();
    }
    // 13) v2.7.0 (13/12): creatina e suco detox na Rotina, 1× ao dia sem horário, a partir de 14/12; marcadas sozinhas por Saúde › Hoje
    for (const [id, nome, jn, lore] of [['r27-creatina', 'Tomar creatina', 'Ração do batedor', 'Um punhado de pó branco que a enfermaria jura que deixa o braço mais firme.'],
      ['r27-detox', 'Suco detox', 'Garrafa verde', 'O que a horta dá de verde vai para a garrafa. A enfermaria aprova.']]) {
      if (await db.atividades.get(id)) continue; // já existe (ou foi excluída por você)
      await db.atividades.put({ id, nome, tipo: 'fixo', modoHora: 'ate', agua: false, outraPessoa: '', aguaMl: 0, versoes: [{ desde: '2026-12-14', horarios: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, []])) }],
        criadoEm: '2026-12-14', desativadoEm: null, atualizadoEm: agora(), excluido: false, jogoNome: jn, jogoLore: lore, jogoArea: 'vigor', noite: '' });
    }
    // 14) v2.14.0 (13/12): passeios da Lua sem horário fixo — 1 item por dia na Rotina, feito quando a meta do dia é batida
    { const a = await db.atividades.get('lua-passeio');
      if (a && !a.excluido && !a.semHora1312) { const { garantirPasseio } = await import('./lua-servico.js'); await garantirPasseio(); await db.atividades.update('lua-passeio', { semHora1312: true }); } }
    // 15) v2.15.0 (13/12): hábitos reorganizados — itens que eram vários viram um, com contador (vale a partir de 14/12; o histórico antigo fica)
    { const DESDE = '2026-12-14';
      const juntar = async (id, outros, nome, jn) => {
        const a = await db.atividades.get(id);
        if (!a || a.excluido || a.desativadoEm || a.junta1312) return;
        const hs = {}, somar = (x) => { const v = versaoEm(x.versoes, DESDE) || x.versoes[x.versoes.length - 1]; for (const [d, l] of Object.entries(v?.horarios || {})) hs[d] = [...new Set([...(hs[d] || []), ...l])].sort(); };
        somar(a);
        for (const o of outros) { const b = await db.atividades.get(o); if (b && !b.excluido && !b.desativadoEm) { somar(b); await db.atividades.update(o, { desativadoEm: DESDE, atualizadoEm: agora() }); } }
        await db.atividades.update(id, { nome, jogoNome: jn || a.jogoNome, versoes: [...a.versoes.filter((v) => v.desde < DESDE), { desde: DESDE, horarios: hs }], junta1312: true, atualizadoEm: agora() });
      };
      await juntar('r27-cafe', ['r27-almoco', 'r27-lanche', 'r27-janta'], 'Refeições', 'Ranchos do dia');
      await juntar('r27-abrir', ['r27-fechar'], 'Trabalho: abrir e fechar', 'Abrir e fechar a oficina');
      await juntar('r27-pos', ['r27-possab'], 'Pós', 'Manuais do Instituto');
      await juntar('r27-lixo', ['r27-separarlixo'], 'Lixo', 'Lixo da ronda');
      // "500 ml ao acordar" entra no contador de Água
      for (const id of ['r27-agua', 'beber-500-acordar']) { const ag = await db.atividades.get(id); if (ag && !ag.excluido && !ag.desativadoEm) await db.atividades.update(id, { desativadoEm: DESDE, atualizadoEm: agora() }); } }
    // 16) v2.24.0 (15/12): rotina refeita com o Bernardo, valendo a partir de 16/12 (o histórico antigo fica). Uma vez por atividade (campo aj1512).
    { const DESDE = '2026-12-16', U = [1, 2, 3, 4, 5], T = [0, 1, 2, 3, 4, 5, 6];
      const de = (...pares) => { const h = {}; for (const [dias, hs] of pares) for (const d of dias) h[d] = [...hs]; return h; };
      const horas = async (id, horarios) => {
        const a = await db.atividades.get(id);
        if (!a || a.excluido || a.desativadoEm || a.aj1512) return;
        const hs = typeof horarios === 'function' ? horarios(versaoEm(a.versoes, DESDE)?.horarios || {}) : horarios;
        await db.atividades.update(id, { versoes: [...a.versoes.filter((v) => v.desde < DESDE), { desde: DESDE, horarios: hs }], aj1512: true, atualizadoEm: agora() });
      };
      await horas('r27-acordar', de([[1, 2, 3, 4, 5, 6], ['06:00']], [[0], ['07:00']]));
      await horas('r27-pos', de([U, ['07:05', '08:20']], [[6], ['10:00']]));
      // Refeições: o café da manhã (o 1º horário antes das 10h) passa para 08:00 (sábado 08:45, depois do futebol); os outros ficam
      await horas('r27-cafe', (h) => Object.fromEntries(T.map((d) => [d, [...new Set([d === 6 ? '08:45' : '08:00', ...(h[d] || []).filter((x) => x >= '10:00')])].sort()])));
      await horas('r27-duo', de([T, ['13:00']])); // sai das 22:15: a noite com a Lavinia fica sem celular
      await horas('r27-xadrez', de([[6], ['13:30']]));
      await horas('r27-fogueira', de([[0, 1, 2, 4, 5, 6], ['20:00']], [[3], ['21:45']])); // quarta: futebol às 20:00
      await horas('r27-futebol', de([[3], ['20:00']], [[6], ['07:00']]));
      for (const id of ['r27-noite', 'r27-lixo']) { const a = await db.atividades.get(id); if (a && !a.excluido && !a.desativadoEm) await db.atividades.update(id, { desativadoEm: DESDE, aj1512: true, atualizadoEm: agora() }); }
      // lixo: 3 vezes por semana, em qualquer dia; ronda da casa: 2 por dia útil, 1 no fim de semana
      if (!(await db.atividades.get('r27-lixo3'))) await db.atividades.put({ id: 'r27-lixo3', nome: 'Levar o lixo', tipo: 'semanal', modoHora: 'ate', agua: false, outraPessoa: '', aguaMl: 0,
        versoes: [{ desde: DESDE, vezes: 3, aleatoria: false }], criadoEm: DESDE, desativadoEm: null, atualizadoEm: agora(), excluido: false,
        jogoNome: 'Lixo da ronda', jogoLore: 'O cheiro atrai os Ocos. Três vezes por semana, longe da torre.', jogoArea: 'engenho', noite: '' });
      if (!(await db.atividades.get('r27-ronda'))) await db.atividades.put({ id: 'r27-ronda', nome: 'Ronda da casa (5 min)', tipo: 'fixo', modoHora: 'as', agua: false, outraPessoa: '', aguaMl: 0,
        versoes: [{ desde: DESDE, horarios: de([U, ['09:05', '18:35']], [[0, 6], []]) }], criadoEm: DESDE, desativadoEm: null, atualizadoEm: agora(), excluido: false,
        jogoNome: 'Ronda da torre', jogoLore: 'Porta fechada, nada largado no chão. Um Refúgio em ordem não chama atenção.', jogoArea: 'engenho', noite: '' }); }
    // 17) v2.25.0 (15/12): recomeço pedido pelo Bernardo para testar os últimos dias do ensaio 100% focado. Uma vez só (campo recomeco1512, sincroniza).
    //     Jornada (nível, recursos, postos, Ocos, troféus) e % da Rotina contam a partir de 15/12; Taverna volta a zero. Nenhum registro do app é apagado.
    //     Em 01/01/2027 a jornada zera de novo (item 9).
    { const j = await db.meta.get('jogo');
      if (j?.inicio && !j.recomeco1512) {
        await db.meta.put({ ...j, inicio: '2026-12-15', descansos: (j.descansos || []).filter((d) => d >= '2026-12-15'), recomeco1512: true, atualizadoEm: agora() });
        await db.meta.put({ chave: 'inicioContagem', data: '2026-12-15', atualizadoEm: agora() });
        await db.meta.put({ chave: 'taverna', conversas: {}, vistos: [], atualizadoEm: agora() });
        try { localStorage.removeItem('mapa3dVisto'); } catch { /* ok */ }
      } }
    // 18) v2.25.1 (15/12): "começar 100% do zero" — apaga o HISTÓRICO gravado até CORTE (o que for gravado depois fica, inclusive vindo de outro aparelho).
    //     Apagar = marcar excluido (ou valor nulo nas marcações), como o resto do app: assim a exclusão sincroniza e não volta do Drive.
    //     Ficam: cadastros (atividades, cursos, aulas da Pós e o tempo de estudo da Pós, remédios e vacinas da Lua, contas, itens e saldo do estoque),
    //     registros médicos (consultas, exames, sintomas, peso e medidas) e ratings importados (Duolingo, Chess.com).
    await apagarHistorico1512();
    // 19) v2.28.0 (15/12): massagem na Lavinia, 4x por semana em qualquer dia, cronometrada na aba Lavinia.
    //     Semanal não aleatória: entra no % da Rotina pela semana fechada e fica fora do jogo (sem XP), como pedido.
    if (!(await db.atividades.get('r27-massagem'))) await db.atividades.put({ id: 'r27-massagem', nome: 'Massagem na Lavinia', tipo: 'semanal', modoHora: 'ate', agua: false, outraPessoa: '', aguaMl: 0,
      versoes: [{ desde: '2026-12-15', vezes: 4, aleatoria: false }], criadoEm: '2026-12-15', desativadoEm: null, atualizadoEm: agora(), excluido: false, noite: '' });
    // 20) v2.31.0 (15/12): Casa vira "Manutenção do Refúgio" e o Rádio só sorteia lazer. Uma vez (meta casa1512).
    //     Tarefas antigas da Casa ficam pausadas (histórico guardado); entram as 5 manutenções e a lista "Lavinia fora" (desligada).
    if (!(await db.meta.get('casa1512'))) {
      await (await import('./casa-servico.js')).garantirCasa(); // banco novo: a semente vem antes, para ser pausada aqui
      const hoje = hojeStr(), em = (n) => somaDias(hoje, n);
      for (const t of await db.casaTarefas.toArray()) if (!t.excluido && !t.pausadaEm && !/^(mt|fora)-/.test(t.id)) await db.casaTarefas.update(t.id, { pausadaEm: hoje, atualizadoEm: agora() });
      const base = { pessoas: [], rotina: true, hora: '', desde: hoje, excluido: false, cada: 0, dias: [] };
      const novas = [
        { id: 'mt-geladeira', nome: 'Limpar a geladeira', ic: '🧊', freq: 'mensal', inicio: em(19), quem: 'lavinia', quemFora: 'eu' },
        { id: 'mt-aspiradores', nome: 'Limpar os aspiradores', ic: '🌀', freq: 'cada', cada: 15, inicio: em(7), quem: 'eu' },
        { id: 'mt-filtro-maquina', nome: 'Limpar o filtro da máquina de lavar', ic: '🫧', freq: 'mensal', inicio: em(3), quem: 'eu' },
        { id: 'mt-escritorio', nome: 'Organizar o escritório', ic: '🗂️', freq: 'semanal', dias: [6], quem: 'eu' },
        { id: 'mt-guarda-roupa', nome: 'Organizar o guarda-roupa', ic: '👕', freq: 'bimestral', inicio: em(26), quem: 'nos' },
        { id: 'fora-louca', nome: 'Lavar a louça', ic: '🍽️', freq: 'diaria', hora: '21:00', fora: true, quem: 'eu' },
        { id: 'fora-roupa', nome: 'Lavar e estender roupa', ic: '🧺', freq: 'semanal', dias: [2, 5], fora: true, quem: 'eu' },
        { id: 'fora-varrer', nome: 'Varrer e aspirar', ic: '🧹', freq: 'semanal', dias: [1, 4], fora: true, quem: 'eu' },
        { id: 'fora-banheiro', nome: 'Limpar o banheiro', ic: '🚽', freq: 'semanal', dias: [6], fora: true, quem: 'eu' },
        { id: 'fora-cama', nome: 'Trocar a roupa de cama', ic: '🛏️', freq: 'cada', cada: 15, inicio: em(15), fora: true, quem: 'eu' },
        { id: 'fora-cozinhar', nome: 'Cozinhar e fazer marmitas', ic: '🍳', freq: 'semanal', dias: [0, 3], fora: true, quem: 'eu' }];
      for (const t of novas) if (!(await db.casaTarefas.get(t.id))) await db.casaTarefas.put({ ...base, ...t, noRadio: t.quem !== 'lavinia' && !t.fora, ordem: novas.indexOf(t), atualizadoEm: agora() });
      const cfg = (await db.meta.get('casaCfg')) || { chave: 'casaCfg', pessoas: [] };
      await db.meta.put({ ...cfg, chave: 'casaCfg', fora: cfg.fora || { on: false, modo: 'uteis' }, atualizadoEm: agora() });
      await db.meta.put({ chave: 'casaTriagem', valor: true, atualizadoEm: agora() }); // a triagem saiu
      // Rádio: só o lazer (Colorir e Ler) continua sorteado
      for (const c of await db.jChamados.toArray()) if (!c.excluido && c.ativo !== false && !['sug-colorir', 'sug-ler'].includes(c.id)) await db.jChamados.update(c.id, { ativo: false, atualizadoEm: agora() });
      const { CHAMADOS_NOVOS } = await import('../jogo/config.js');
      for (const c of CHAMADOS_NOVOS.filter((x) => ['sug-colorir', 'sug-ler'].includes(x.id))) { const e = await db.jChamados.get(c.id); if (!e || e.excluido || e.ativo === false) await db.jChamados.put({ ...c, ...(e || {}), ativo: true, excluido: false, atualizadoEm: agora() }); }
      await db.meta.put({ chave: 'mig-chamadosNovos-1', valor: true, atualizadoEm: agora() }); // não recria a lista antiga
      const rh = await db.meta.get('radio-' + hoje); if (rh) { const ids = (rh.ids || []).filter((x) => ['sug-colorir', 'sug-ler'].includes(x)); await db.meta.put({ ...rh, ids, atualizadoEm: agora() }); } // sem delete: o sync recriaria
      await db.meta.put({ chave: 'casa1512', valor: true, atualizadoEm: agora() });
    }
    // 21) v2.31.2: Chamado de lazer "Filme sem celular" (escolhido em 15/12), sorteado junto com Colorir e Ler
    if (!(await db.meta.get('filme1512'))) {
      const { CHAMADOS_NOVOS } = await import('../jogo/config.js'), c = CHAMADOS_NOVOS.find((x) => x.id === 'sug-filme');
      if (!(await db.jChamados.get(c.id))) await db.jChamados.put({ ...c, ativo: true, excluido: false, atualizadoEm: agora() });
      await db.meta.put({ chave: 'filme1512', valor: true, atualizadoEm: agora() });
    }
    // 14/12 (v2.22.0): recompensas reais combinadas com o Bernardo; ids fixos, então cada uma entra uma vez só
    // (apagar uma no Mercador vale para sempre: fica marcada como excluída e não volta)
    { const m = (await db.meta.get('jogoMercador')) || { chave: 'jogoMercador', reais: [] }, ids = new Set((m.reais || []).map((r) => r.id));
      const novas = REAIS_PADRAO.filter(([id]) => !ids.has(id)).map(([id, nome, preco]) => ({ id, nome, valor: 0, preco, excluido: false }));
      if (novas.length) await db.meta.put({ ...m, chave: 'jogoMercador', reais: [...(m.reais || []), ...novas], atualizadoEm: agora() }); }
    // 21/12 (v2.39.0): a atividade única de cada unidade da Pós vira item (dá para ter várias, em seções e subseções)
    await (await import('./estudos-servico.js')).migrarAtividadesUnidade();
    // 21/12 (v2.40.0): rotina por dia da semana (docs do projeto, 29). Vale a partir de AMANHÃ: o que já foi marcado hoje fica nos horários de hoje.
    { const DESDE = somaDias(hojeStr(), 1), U = [1, 2, 3, 4, 5], T = [0, 1, 2, 3, 4, 5, 6];
      const de = (...pares) => { const h = {}; for (const [dias, hs] of pares) for (const d of dias) h[d] = [...hs]; return h; };
      const mudar = async (id, horarios, nome) => {
        const a = await db.atividades.get(id);
        if (!a || a.excluido || a.desativadoEm || a.aj2112) return;
        const hs = typeof horarios === 'function' ? horarios(versaoEm(a.versoes, DESDE)?.horarios || {}) : horarios;
        await db.atividades.update(id, { ...(nome ? { nome } : {}), versoes: [...a.versoes.filter((v) => v.desde < DESDE), { desde: DESDE, horarios: hs }], aj2112: true, atualizadoEm: agora() });
      };
      const nova = async (id, nome, versao, jogoNome, jogoLore, jogoArea) => { if (!(await db.atividades.get(id))) await db.atividades.put({ id, nome, tipo: versao.vezes ? 'semanal' : 'fixo', modoHora: versao.vezes ? 'ate' : 'as', agua: false, outraPessoa: '', aguaMl: 0,
        versoes: [{ desde: DESDE, ...versao }], criadoEm: DESDE, desativadoEm: null, atualizadoEm: agora(), excluido: false, jogoNome, jogoLore, jogoArea, noite: '' }); };
      // só para quem usa a rotina combinada (o r27-abrir é dela)
      const usa = await db.atividades.get('r27-abrir');
      if (usa && !usa.excluido) {
        await mudar('r27-acordar', de([U, ['06:00']], [[6], ['06:15']], [[0], ['07:00']]));
        await mudar('r27-cama', de([T, []]));
        await mudar('r27-pos', de([U, ['06:30', '07:05']], [[6], ['10:00']]));
        await mudar('r27-cafe', Object.fromEntries(T.map((d) => [d, [d === 6 ? '08:45' : '08:00', '12:30', '16:00']]))); // o jantar passa a ser o tempo com a Lavinia
        await mudar('r27-fogueira', (h) => h, 'Jantar e tempo com a Lavinia');
        await mudar('r27-ronda', de([U, ['09:25']], [[0, 6], []])); // a da noite saiu
        await mudar('r27-duo', de([T, ['13:15']]));
        await mudar('r27-abrir', de([[1, 2, 4, 5], ['09:30', '19:30']], [[3], ['09:30', '19:00']])); // quarta: futebol às 20:00
        await nova('r27-gastos', 'Anotar os gastos do dia', { horarios: de([[0, 1, 2, 4, 5, 6], ['19:45']], [[3], ['19:15']]) }, 'Conferir o tambor', 'Quem mede o combustível toda noite nunca fica parado na estrada.', 'comercio');
        await nova('r27-financas', 'Revisão das finanças', { horarios: de([[0], ['18:20']]) }, 'Contar o Combustível', 'Quem não conta o combustível fica parado na estrada.', 'comercio');
        await nova('r27-revisao', 'Revisão da semana', { horarios: de([[5], ['20:30']]) }, 'Balanço da oficina', 'Quem anota o que consertou sabe quanto vale.', 'disciplina');
        await nova('r27-amigos', 'Noite com os amigos', { vezes: 1, aleatoria: false }, 'Noite no posto de troca', 'Rádios cruzados, conversa fiada, risada.', 'laco');
      }
      // lembretes que ainda estavam no horário antigo de fábrica
      const n = await db.meta.get('notifCfg');
      if (n?.itens && !n.aj2112) {
        const it = { ...n.itens };
        if (it.checkin?.h === '13:05') it.checkin = { ...it.checkin, h: '12:30' };
        if (it.encerrar?.h === '20:30') it.encerrar = { ...it.encerrar, h: '19:30' };
        await db.meta.put({ ...n, itens: it, aj2112: true, atualizadoEm: agora() });
      } }
  } catch (e) { console.error('ajustesUnicos', e); }
}

// Item 18 de ajustesUnicos. Uma parte por vez, com marca no aparelho; Finanças espera a senha se estiver bloqueada.
async function apagarHistorico1512() {
  // corte = momento da primeira execução (guardado no meta "jogo", que sincroniza): o que for gravado depois nunca é apagado
  const j = await db.meta.get('jogo');
  if (!j) return;
  const CORTE_1512 = j.apagado1512Em || agora();
  if (!j.apagado1512Em) await db.meta.put({ ...j, apagado1512Em: CORTE_1512, atualizadoEm: agora() });
  const { criptoAtivo, temChave } = await import('../cripto-nucleo.js');
  const feito = (k) => { try { return localStorage.getItem('apagado1512-' + k) === '1'; } catch { return false; } };
  const marcar = (k) => { try { localStorage.setItem('apagado1512-' + k, '1'); } catch { /* ok */ } };
  const antigo = (r) => !r.excluido && (r.atualizadoEm || '') < CORTE_1512;
  const excluir = async (t, filtro = () => true) => { for (const r of await db.table(t).toArray()) if (antigo(r) && filtro(r)) await db.table(t).put({ ...r, excluido: true, atualizadoEm: agora() }); };
  const partes = {
    rotina: async () => {
      for (const m of await db.marcacoes.toArray()) if (m.valor && (m.atualizadoEm || '') < CORTE_1512) await db.marcacoes.put({ ...m, valor: null, atualizadoEm: agora() });
      await excluir('agua');
    },
    jogo: async () => { for (const t of ['jRegistros', 'jLivro', 'eDesafio']) await excluir(t); },
    vida: async () => {
      for (const t of ['sDia', 'sSono', 'sCochilos', 'tTreinos', 'wHoras', 'wDistr', 'wRevisao', 'wPlanos', 'dRecaidas', 'dTela', 'lvReg', 'cmCompras']) await excluir(t);
      await excluir('luaReg', (r) => ['passeio', 'dose', 'refeicao', 'escovacao'].includes(r.tipo));
      await excluir('sessoes', (r) => r.cursoId !== 'pos-puc'); // o tempo de estudo da Pós fica
      const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
      for (const h of await db.dHabitos.toArray()) if (antigo(h)) await db.dHabitos.put({ ...h, inicio: hoje, atualizadoEm: agora() }); // contagem "sem recair" recomeça
    },
    financas: async () => { for (const t of ['fLanc', 'fImport']) await excluir(t); }
  };
  for (const [k, fn] of Object.entries(partes)) {
    if (feito(k)) continue;
    if (k === 'financas' && criptoAtivo() && !temChave()) continue; // bloqueada: tenta de novo depois de digitar a senha
    try { await fn(); marcar(k); } catch (e) { console.error('apagarHistorico1512', k, e); }
  }
}
