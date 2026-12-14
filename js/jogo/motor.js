// DEPOIS DA QUEDA — motor do jogo. Puro e determinístico: o mesmo histórico gera o mesmo estado em qualquer aparelho.
// Entrada: dias (de fontes.js) + livro (eventos exclusivos do jogo: gastos, construções, consertos, descansos).
import { AREAS, RECURSOS, XP, NIVEL, ATRIB, REC, MORAL, faixaMoral, NEGOC, FALHA, ESTRUTURAS, CUSTO_NIVEL, custoEstrutura, CONSERTO, EFEITO,
  diasPosto, desafiosPosto, POSTO_MORAL, BAU, DESCANSO_SEMANA, REGIOES, NOMES_POSTOS, DESAFIO, OCOS, nivelOcos } from './config.js';

// Número 0–1 estável a partir de um texto (mesmo sorteio em qualquer aparelho)
export function sorte(t) { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
const segunda = (s) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

// ---------- Nível ----------
export const custoNivel = (n) => NIVEL.base + NIVEL.passo * (n - 1);
export function nivel(xp) {
  let n = 1, resto = Math.max(0, Math.floor(xp));
  while (resto >= custoNivel(n)) { resto -= custoNivel(n); n++; }
  return { nivel: n, xpNoNivel: resto, xpProx: custoNivel(n), pct: Math.round(resto / custoNivel(n) * 100) };
}
export function nivelAtributo(xp) {
  let n = 1, resto = Math.max(0, Math.floor(xp));
  while (n < ATRIB.teto && resto >= ATRIB.passo * n) { resto -= ATRIB.passo * n; n++; }
  return { nivel: n, xpNoNivel: resto, xpProx: n >= ATRIB.teto ? 0 : ATRIB.passo * n };
}

// ---------- Moral do dia ----------
export function moralDia(itens, { soMarcadas = false } = {}) {
  const vale = (i) => !i.bonus && !(soMarcadas && i.pendente);
  const rot = itens.filter((i) => !i.chamado && vale(i)), ch = itens.filter((i) => i.chamado && vale(i));
  const pr = rot.length ? rot.filter((i) => i.feito).length / rot.length : null;
  const pc = ch.length ? ch.filter((i) => i.feito).length / ch.length : null;
  if (pr == null && pc == null) return null;
  const m = pr == null ? pc : pc == null ? pr : MORAL.pesoRotina * pr + (1 - MORAL.pesoRotina) * pc;
  return Math.round(m * 100);
}

// ---------- Posto atual ----------
export function infoPosto(p) {
  const regiao = Math.min(9, Math.floor(p / 10)), idx = p % 10;
  return {
    global: p, regiao, idx, chegou: p >= 100,
    regiaoNome: REGIOES[regiao], nome: NOMES_POSTOS[regiao]?.[idx] || `Posto ${idx + 1}`,
    dias: diasPosto(regiao, idx), limite: POSTO_MORAL.base + POSTO_MORAL.porRegiao * regiao
  };
}

// ---------- Simulação ----------
const domingoDe = (s) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() - d.getDay()); return d.toISOString().slice(0, 10); };
// opcoes: { desafios: [{ posto, sub, data }], posSemanas: { 'domingo AAAA-MM-DD': minutos } | null, maquina: [{ nivel, data }] }
export function simular(dias, livro = [], opcoes = {}) {
  const { desafios = [], posSemanas = null, maquina = [], posConcluida = false, fichaCompleta = false, evento = null } = opcoes; // evento(dia): Evento da semana
  const E = { fichaCompleta,
    xp: 0, atributos: Object.fromEntries(Object.keys(AREAS).map((k) => [k, 0])),
    recursos: Object.fromEntries(RECURSOS.map((r) => [r, 0])),
    estruturas: Object.fromEntries(Object.keys(ESTRUTURAS).map((k) => [k, { nivel: 0, danificada: false }])),
    posto: 0, progresso: 0, nevoa: false, seqCritica: 0, seqResgate: 0,
    baus: [], historico: [], eventos: [], descansosUsados: {}, murDanos: {}, gastos: 0,
    ocos: OCOS.inicio, ocosHist: [], seqCalma: 0, divida: {}
  };
  const ev = (data, tipo, texto, extra = {}) => E.eventos.push({ data, tipo, texto, ...extra });
  // desafios: o que falta para conquistar o posto atual (até a data)
  const resolvido = (posto, sub, data) => desafios.some((d) => d.posto === posto && d.sub === sub && d.data <= data);
  const posOk = (data) => {
    if (!posSemanas || posConcluida) return true; // sem dados da Pós ou Pós concluída: não bloqueia
    const seg = domingoDe(data); let ok = 0; // semanas da Pós: domingo a sábado
    for (let i = 1; i <= DESAFIO.pos.semanas; i++) { const d = new Date(seg + 'T12:00'); d.setDate(d.getDate() - 7 * i); if ((posSemanas[d.toISOString().slice(0, 10)] || 0) >= DESAFIO.pos.minutosSemana) ok++; }
    return ok >= DESAFIO.pos.semanas;
  };
  const faltando = (P, data) => desafiosPosto(P.regiao, P.idx).filter((sub) => (sub === 'pos' ? !posOk(data) : !resolvido(P.global, sub, data)));
  let xpConquista = 0;
  const tentarConquistar = (data) => {
    if (E.posto >= 100 || E.nevoa) return;
    const P = infoPosto(E.posto);
    if (E.progresso < P.dias) return;
    const f = faltando(P, data);
    if (f.length) { E.bloqueio = { posto: E.posto, faltam: f }; return; }
    E.bloqueio = null; xpConquista += XP.posto; ev(data, 'posto', `Posto conquistado: ${P.nome}`, { posto: E.posto }); E.posto++; E.progresso = 0;
  };
  let recDia = null; // v2.5.7: recursos ganhos/perdidos no dia (resumo "Ontem no Vale")
  // fiado da Taverna: o que você ganha paga primeiro a dívida daquele recurso
  const ganhar = (rec, v) => { if (v > 0 && E.divida[rec]) { const p = Math.min(v, E.divida[rec]); E.divida[rec] -= p; v -= p; } E.recursos[rec] = Math.max(0, E.recursos[rec] + v); if (recDia && v) recDia[rec] = (recDia[rec] || 0) + v; };
  const nv = (k) => (E.estruturas[k].danificada ? 0 : E.estruturas[k].nivel);
  const ef = (k) => EFEITO[k]?.[nv(k)] || 0;

  const livroPorDia = {};
  for (const l of livro) if (!l.excluido) (livroPorDia[l.data] ||= []).push(l);
  for (const k in livroPorDia) livroPorDia[k].sort((a, b) => String(a.atualizadoEm || '').localeCompare(String(b.atualizadoEm || '')));

  // eventos do livro de antes do início da jornada são ignorados (reiniciar a jornada começa do zero)
  const primeiro = dias[0]?.data;
  for (const d of Object.keys(livroPorDia)) if (!primeiro || d < primeiro) delete livroPorDia[d];
  const aplicarLivro = (l) => {
    if (l.tipo === 'gasto') { for (const [r, v] of Object.entries(l.recursos || {})) { const tem = E.recursos[r] || 0; ganhar(r, -v); if (v > tem) E.divida[r] = (E.divida[r] || 0) + v - tem; } E.gastos++; }
    else if (l.tipo === 'ganho') for (const [r, v] of Object.entries(l.recursos || {})) ganhar(r, v);
    else if (l.tipo === 'construir' && ESTRUTURAS[l.estrutura]) {
      const st = E.estruturas[l.estrutura]; if (st.nivel >= 3) return;
      const c = custoEstrutura(E, l.estrutura, st.nivel); for (const r of ESTRUTURAS[l.estrutura].custo) ganhar(r, -c);
      st.nivel++; ev(l.data, 'construcao', `${ESTRUTURAS[l.estrutura].nome} nível ${st.nivel}`);
    } else if (l.tipo === 'consertar' && ESTRUTURAS[l.estrutura]) {
      const st = E.estruturas[l.estrutura]; if (!st.danificada) return;
      ganhar('sucata', -Math.round(CUSTO_NIVEL[st.nivel - 1] * CONSERTO));
      st.danificada = false; ev(l.data, 'conserto', `${ESTRUTURAS[l.estrutura].nome} consertada`);
    }
  };

  // o livro de cada dia entra no FIM do dia (gasta-se o que já foi ganho; estruturas valem a partir do dia seguinte)
  for (const dia of dias) {
    if (dia.viagem) { E.historico.push({ data: dia.data, moral: null, viagem: true }); (livroPorDia[dia.data] || []).forEach(aplicarLivro); continue; }

    // descanso: no máximo DESCANSO_SEMANA (+ Gerador) por semana
    const sem = segunda(dia.data);
    let descanso = false;
    if (dia.descanso) {
      // 1 por semana; o Gerador dá descansos extras por MÊS (+1/+2/+3 conforme o nível)
      const mes = 'm' + dia.data.slice(0, 7);
      if ((E.descansosUsados[sem] || 0) < DESCANSO_SEMANA) { descanso = true; E.descansosUsados[sem] = (E.descansosUsados[sem] || 0) + 1; }
      else if ((E.descansosUsados[mes] || 0) < ef('gerador')) { descanso = true; E.descansosUsados[mes] = (E.descansosUsados[mes] || 0) + 1; }
    }

    // ganhos das ações feitas
    recDia = {};
    let xpDia = 0; const areaDia = {}; // XP por pilar no dia (linha do tempo, retrospectiva)
    const evDia = evento ? evento(dia.data) : null;
    for (const i of dia.itens) {
      if (!i.feito) continue;
      const area = AREAS[i.area] ? i.area : 'disciplina', rec = AREAS[area].recurso;
      let x = i.xp ?? (i.chamado ? XP.chamado[i.chamado] * (i.urgente ? XP.urgente : 1) : XP.rotina);
      if (area === 'foco' && evDia === 'sinal') x *= 2; // Sinal fraco
      let r = i.rec ?? (i.chamado ? REC.chamado[i.chamado] : i.passeio ? REC.passeio : REC.rotina);
      if (area === 'vigor' && evDia === 'tempestade') r *= 2; // Tempestade de cinzas
      x = Math.round(x); r = Math.round(r);
      xpDia += x; E.atributos[area] += x; ganhar(rec, r); areaDia[area] = (areaDia[area] || 0) + x;
      const chance = i.bau ? 1 : i.chamado ? BAU[i.chamado] : i.passeio ? BAU.passeio : BAU.rotina;
      if (sorte('bau|' + i.id) < chance) {
        const s2 = sorte('conteudo|' + i.id), tipo = s2 < 0.7 ? 'recursos' : s2 < 0.95 ? 'item' : 'lore';
        const recB = RECURSOS[Math.floor(sorte('rec|' + i.id) * RECURSOS.length)];
        if (tipo === 'recursos') ganhar(recB, 20);
        E.baus.push({ data: dia.data, id: i.id, tipo, recurso: tipo === 'recursos' ? recB : null });
      }
    }

    const fechado = dia.fechado !== false;
    const m0 = moralDia(dia.itens); // hoje: o pendente conta como ainda não feito (a moral sobe ao longo do dia)
    const bonusMoral = dia.itens.reduce((a, i) => a + (i.feito && i.moral ? i.moral : 0), 0); // ex.: saúde financeira 70+ no mês anterior
    const moral = m0 == null ? m0 : Math.min(100, m0 + bonusMoral);
    E.historico.push({ data: dia.data, moral, descanso, aberto: !fechado, areas: areaDia, rec: recDia, feitos: dia.itens.filter((i) => i.feito).length, total: dia.itens.length });

    if (fechado) {
      const o0 = E.ocos; // ameaça no começo do dia
      // falhas de Chamado: os Ocos chegam (Rondando: perda +50%)
      for (const i of dia.itens) {
        if (!i.chamado || i.feito || descanso) continue;
        const f = FALHA[i.chamado], mult = i.urgente ? FALHA.urgente : 1, rec = AREAS[i.area]?.recurso || 'comida';
        const perda = Math.round(f.perda * mult * (evDia === 'horda' ? 2 : 1) * (o0 >= OCOS.rondando ? OCOS.perdaRondando : 1) * (1 - ef('enfermaria'))); // Horda: perda em dobro
        ganhar(rec, -perda);
        let dano = i.urgente ? 1 : f.dano;
        if (dano && sorte('dano|' + i.id) < dano) {
          const usadas = E.murDanos[sem] || 0;
          if (usadas < ef('muralha')) { E.murDanos[sem] = usadas + 1; ev(dia.data, 'muralha', 'A Muralha segurou os Ocos'); }
          else {
            const alvos = Object.keys(E.estruturas).filter((k) => E.estruturas[k].nivel > 0 && !E.estruturas[k].danificada);
            if (alvos.length) { const k = alvos[Math.floor(sorte('alvo|' + i.id) * alvos.length)]; E.estruturas[k].danificada = true; ev(dia.data, 'dano', `Os Ocos danificaram: ${ESTRUTURAS[k].nome}`); }
          }
        }
        ev(dia.data, 'falha', `Chamado perdido: −${perda} ${AREAS[i.area]?.rnome || 'Comida'}`, { perda, recurso: rec });
      }

      // ameaça dos Ocos: sobe com atrasos, cai quando você cumpre
      { const S = OCOS.sobe, D = OCOS.desce, ch = dia.itens.filter((i) => i.chamado && !i.bonus); let sobe = 0, desce = 0;
        for (const i of ch) { if (i.feito) desce += D.chamado; else if (!descanso) sobe += S.perdido + (i.urgente ? S.atrasado : 0); }
        if (!descanso && moral != null && moral < MORAL.abalada) sobe += S.critica;
        if (!descanso && dia.itens.some((i) => i.ocos && !i.feito)) sobe += S.lixo;
        if (moral != null && moral >= MORAL.firme) desce += D.firme;
        if (dia.itens.some((i) => i.passeio && i.feito)) desce += D.passeio;
        desce += D.muralha * nv('muralha');
        if (evDia === 'horda') sobe *= 2;
        if (o0 >= OCOS.cerco) { // Cerco: "Defender a torre" = todos os Chamados do dia e moral firme
          if (!descanso && moral != null && moral >= MORAL.firme && ch.every((i) => i.feito)) { desce += D.defesa; ev(dia.data, 'defesa', 'Você defendeu a torre: os Ocos recuaram'); }
          else { const alvos = Object.keys(E.estruturas).filter((k) => E.estruturas[k].nivel > 0 && !E.estruturas[k].danificada);
            if (alvos.length) { const k = alvos[Math.floor(sorte('cerco|' + dia.data) * alvos.length)]; E.estruturas[k].danificada = true; ev(dia.data, 'dano', `O Cerco derrubou: ${ESTRUTURAS[k].nome}`); }
            else ev(dia.data, 'cerco', 'Os Ocos cercaram a torre a noite toda'); }
        }
        E.ocos = Math.max(0, Math.min(100, o0 + sobe - desce));
        E.ocosHist.push({ data: dia.data, v: E.ocos, sobe, desce });
        // Noite tranquila: 7 dias seguidos em Silêncio rendem um baú
        E.seqCalma = E.ocos < OCOS.niveis[1][0] ? E.seqCalma + 1 : 0;
        if (E.seqCalma >= OCOS.calma) { E.seqCalma = 0; const r = RECURSOS[Math.floor(sorte('calma|' + dia.data) * RECURSOS.length)]; ganhar(r, 20); E.baus.push({ data: dia.data, id: 'calma|' + dia.data, tipo: 'recursos', recurso: r }); ev(dia.data, 'calma', 'Noite tranquila: uma semana em silêncio'); }
      }

      if (!descanso && moral != null) {
        if (moral >= MORAL.firme) xpDia += XP.diaFirme;
        // Névoa e resgate
        if (E.nevoa) {
          E.seqResgate = moral >= MORAL.resgateMin ? E.seqResgate + 1 : 0;
          if (E.seqResgate >= MORAL.resgateDias) { E.nevoa = false; E.seqResgate = 0; E.seqCritica = 0; E.posto = E.postoAntesNevoa; ev(dia.data, 'resgate', 'O rádio reacendeu: posto recuperado'); }
        } else {
          E.seqCritica = moral < MORAL.abalada ? E.seqCritica + 1 : 0;
          if (E.seqCritica >= MORAL.nevoaDias) {
            E.nevoa = true; E.seqCritica = 0; E.seqResgate = 0; E.postoAntesNevoa = E.posto; E.progresso = 0;
            const ini = Math.floor(E.posto / 10) * 10; E.posto = Math.max(ini, E.posto - 1);
            ev(dia.data, 'nevoa', 'A Névoa avançou: você recuou um posto');
          } else if (E.posto < 100) {
            // progresso do posto (dias não precisam ser seguidos); com desafio pendente, fica esperando no máximo
            const P = infoPosto(E.posto);
            if (moral >= P.limite && E.progresso < P.dias) E.progresso++;
          }
        }
      }
    }
    tentarConquistar(dia.data); // vale também no dia de hoje (desafio resolvido agora conquista na hora)
    xpDia += xpConquista; xpConquista = 0;
    E.xp += xpDia; { const h = E.historico[E.historico.length - 1]; if (h && h.data === dia.data) { h.xp = xpDia; h.xpTotal = E.xp; h.posto = E.posto; } }
    E.historico[E.historico.length - 1].xp = xpDia;
    recDia = null; // gastos do livro (Mercador, estruturas) não entram no resumo
    (livroPorDia[dia.data] || []).forEach(aplicarLivro);
  }
  // eventos do livro depois do último dia simulado (não deveria acontecer, mas não se perdem)
  const ultimo = dias[dias.length - 1]?.data;
  for (const [d, ls] of Object.entries(livroPorDia)) if (ultimo && d > ultimo) ls.forEach(aplicarLivro);

  // resumo
  // moral da semana: só dias fechados (o dia de hoje em andamento não derruba a média)
  const contam = E.historico.filter((h) => h.moral != null && !h.descanso && !h.viagem && !h.aberto);
  const ult7 = contam.slice(-7);
  E.moralSemana = ult7.length ? Math.round(ult7.reduce((s, h) => s + h.moral, 0) / ult7.length) : null;
  E.faixaSemana = faixaMoral(E.moralSemana);
  const hojeH = E.historico[E.historico.length - 1];
  E.moralHoje = hojeH?.moral ?? null;
  E.nivel = nivel(E.xp);
  E.atrib = Object.fromEntries(Object.entries(E.atributos).map(([k, v]) => [k, { xp: v, ...nivelAtributo(v) }]));
  const PI = infoPosto(E.posto);
  E.postoInfo = { ...PI, progresso: E.progresso, desafios: desafiosPosto(PI.regiao, PI.idx), faltam: E.posto < 100 ? faltando(PI, dias[dias.length - 1]?.data || '9999') : [] };
  // ameaça de hoje: o valor do último dia fechado; no Cerco, a defesa de hoje em andamento
  { const v = E.ocos, n = nivelOcos(v), ult = E.ocosHist[E.ocosHist.length - 1], hj = dias[dias.length - 1];
    const ch = hj && hj.fechado === false ? hj.itens.filter((i) => i.chamado && !i.bonus) : [];
    E.ocosHoje = { v, ...n, cerco: v >= OCOS.cerco, ult, defesa: { feitos: ch.filter((i) => i.feito).length, total: ch.length, moral: E.moralHoje } }; }
  E.maquina = maquina.reduce((m, x) => Math.max(m, x.nivel || 0), 0);
  E.negociacao = limitesNegociacao(E);
  E.luaHumor = E.nevoa ? 'abatida' : E.faixaSemana === 'firme' ? 'animada' : E.faixaSemana === 'critica' ? 'preocupada' : 'tranquila';
  return E;
}

// ---------- Negociação de Chamados ----------
export function limitesNegociacao(E) {
  const radio = E.estruturas?.radio?.danificada ? 0 : (E.estruturas?.radio?.nivel || 0);
  let dia = radio >= 3 ? NEGOC.radio4 : radio >= 2 ? NEGOC.radio2 : NEGOC.dia;
  // semanas fechadas (segunda a domingo) a partir do histórico
  const semanas = {};
  for (const h of E.historico || []) if (h.moral != null && !h.descanso && !h.aberto) (semanas[segunda(h.data)] ||= []).push(h.moral);
  const faixas = Object.keys(semanas).sort().map((k) => faixaMoral(Math.round(semanas[k].reduce((a, b) => a + b, 0) / semanas[k].length)));
  if (faixas[faixas.length - 1] === 'critica') dia = Math.max(0, dia - 1);
  let firmes = 0; for (let i = faixas.length - 1; i >= 0 && faixas[i] === 'firme'; i--) firmes++;
  const semana = NEGOC.semana + Math.min(NEGOC.bonusFirmeMax, Math.floor(firmes / 2));
  return { dia, semana, trocar: NEGOC.trocar, adiar: NEGOC.adiar };
}
