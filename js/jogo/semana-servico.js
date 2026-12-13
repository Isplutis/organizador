// DEPOIS DA QUEDA — a semana no Vale (aprovado em 07/12/2026): Evento da semana, Expedição, Desafio do pilar fraco e 3 prioridades do dia.
// Tudo calculado dos registros (sorteios por hash: igual em qualquer aparelho). A semana vai de domingo a sábado.
// Recompensas entram como bônus no dia em que a meta foi batida (dia já fechado, como os outros bônus).
import { AREAS, XP } from './config.js';
import { somaDias, prioridadesDe } from '../servicos/rotina-servico.js';

function hashNum(t) { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
export const domingoDe = (d) => somaDias(d, -new Date(d + 'T12:00').getDay());
const diasDa = (dom) => Array.from({ length: 7 }, (_, i) => somaDias(dom, i));

// ---------- Evento da semana ----------
export const EVENTOS = {
  calma: { nome: 'Semana calma', ic: '🌤', cor: '#B3AA9C', txt: 'Nenhum sinal estranho no rádio. Uma semana comum no Vale.' },
  horda: { nome: 'Horda', ic: '🧟', cor: '#E8695C', txt: 'Chamado não cumprido perde o dobro. Cumprir todos os Chamados da semana: baú.' },
  tempestade: { nome: 'Tempestade de cinzas', ic: '🌪', cor: '#6FB7E0', txt: 'A rotina de Vigor (água, sono, remédio, treino) rende o dobro de Água.' },
  comerciante: { nome: 'Comerciante viajante', ic: '🛒', cor: '#8FC27A', txt: 'Mercador com 25% de desconto e um item exclusivo (sem desconto se o limite de Finanças estourar).' },
  ferido: { nome: 'Sobrevivente ferido', ic: '🩹', cor: '#E2B6C4', txt: '5 dias com a meta de água cumprida: +30 Laço e baú.' },
  sinal: { nome: 'Sinal fraco', ic: '📡', cor: '#B08AD8', txt: 'Para decifrar o rádio, o estudo vale mais: XP de Foco em dobro.' }
};
const ROLETA = ['horda', 'tempestade', 'comerciante', 'ferido', 'sinal'];
const memoEv = new Map();
export function eventoDaSemana(dom) {
  if (memoEv.has(dom)) return memoEv.get(dom);
  const ant = dom > '2026-11-01' ? eventoDaSemana(somaDias(dom, -7)) : null;
  let k = 'calma';
  if (hashNum('calma|' + dom) >= 0.25) { const op = ROLETA.filter((x) => x !== ant); k = op[Math.floor(hashNum('evento|' + dom) * op.length)]; }
  memoEv.set(dom, k); return k;
}
export const eventoEm = (d) => eventoDaSemana(domingoDe(d));

// ---------- Expedição da semana: 3 etapas ----------
// ctx: { dias (diasDoJogo), aguaDias:Set, posMin(d):min, diarioDias:Set, focoTrab:{dia:n}, listas:{dia:true} }
const feitos = (dias, f) => dias.reduce((a, d) => a + d.itens.filter((i) => i.feito && f(i)).length, 0);
export const ETAPAS = {
  rotina80: { nome: 'Dias com 80% da Rotina', alvo: 4, conta: (ds) => ds.filter((d) => { const L = d.itens.filter((i) => !i.bonus && !i.chamado); return L.length && L.filter((i) => i.feito).length / L.length >= 0.8; }).length },
  chamados: { nome: 'Chamados cumpridos', alvo: 2, conta: (ds) => feitos(ds, (i) => i.chamado) },
  pos: { nome: 'Horas de Pós', alvo: 5, un: 'h', conta: (ds, c) => Math.floor(ds.reduce((a, d) => a + (c.posMin?.(d.data) || 0), 0) / 60) },
  treinos: { nome: 'Treinos', alvo: 3, conta: (ds) => feitos(ds, (i) => i.treino) },
  passeios: { nome: 'Passeios com a Lua', alvo: 4, conta: (ds) => feitos(ds, (i) => i.passeio) },
  diario: { nome: 'Dias com o Diário', alvo: 5, conta: (ds, c) => ds.filter((d) => c.diarioDias?.has(d.data)).length },
  foco: { nome: 'Blocos de foco no trabalho', alvo: 3, conta: (ds, c) => ds.reduce((a, d) => a + (c.focoTrab?.[d.data] || 0), 0) },
  lista: { nome: 'Lista de compras toda comprada', alvo: 1, conta: (ds, c) => ds.filter((d) => c.listas?.[d.data]).length },
  agua: { nome: 'Dias com a meta de água', alvo: 5, conta: (ds, c) => ds.filter((d) => c.aguaDias?.has(d.data)).length }
};
const memoEx = new Map();
export function expedicaoDaSemana(dom) {
  if (memoEx.has(dom)) return memoEx.get(dom);
  const ant = dom > '2026-11-01' ? expedicaoDaSemana(somaDias(dom, -7)) : [];
  const op = Object.keys(ETAPAS).filter((k) => !ant.includes(k)).sort((a, b) => hashNum('exp|' + dom + a) - hashNum('exp|' + dom + b));
  const r = op.slice(0, 3); memoEx.set(dom, r); return r;
}
// progresso de cada etapa até o dia 'ate' (inclusive) e o dia em que bateu a meta
export function progressoExpedicao(dom, ctx, ate) {
  const L = (ctx.dias || []).filter((d) => d.data >= dom && d.data <= somaDias(dom, 6) && d.data <= ate && !d.viagem);
  return expedicaoDaSemana(dom).map((k) => {
    const e = ETAPAS[k]; let bateu = null;
    for (let i = 0; i < L.length && !bateu; i++) if (e.conta(L.slice(0, i + 1), ctx) >= e.alvo) bateu = L[i].data;
    return { k, nome: e.nome, alvo: e.alvo, un: e.un || '', feito: Math.min(e.alvo, e.conta(L, ctx)), bateu };
  });
}

// ---------- Desafio do pilar fraco ----------
const xpItem = (i) => i.xp ?? (i.chamado ? XP.chamado[i.chamado] * (i.urgente ? XP.urgente : 1) : XP.rotina);
export function xpPorPilar(dias, ini, fim) {
  const r = Object.fromEntries(Object.keys(AREAS).map((k) => [k, 0]));
  for (const d of dias || []) if (d.data >= ini && d.data <= fim) for (const i of d.itens) if (i.feito && !i.semana) r[AREAS[i.area] ? i.area : 'disciplina'] += xpItem(i);
  return r;
}
export function desafioDaSemana(dom, dias) {
  const ant = xpPorPilar(dias, somaDias(dom, -7), somaDias(dom, -1));
  const temAnt = (dias || []).some((d) => d.data < dom && d.data >= somaDias(dom, -7));
  if (!temAnt) return null; // primeira semana da jornada: sem histórico para comparar
  // pilar com menos XP entre os que tiveram algum XP na semana anterior (um pilar zerado é uma área que você ainda não usa: a meta seria impossível)
  const ks = Object.keys(ant).filter((x) => ant[x] > 0); if (!ks.length) return null;
  const k = ks.sort((a, b) => ant[a] - ant[b] || a.localeCompare(b))[0];
  return { area: k, nome: AREAS[k].nome, base: ant[k], alvo: Math.max(150, ant[k] + 100) };
}
export const DICAS_PILAR = {
  disciplina: 'missões da Rotina, Encerrar o dia, 3 prioridades',
  vigor: 'água, sono, remédios, treinos, consultas',
  foco: 'Pós, cursos, caderno, Alemão, Xadrez, leitura',
  engenho: 'tarefas da Casa, repor a despensa',
  laco: 'passeios e cuidados da Lua, tempo com a Lavinia, viagens',
  comercio: 'Finanças em dia, faturas pagas, lista de compras'
};

// ---------- 3 prioridades do dia ----------
// planos: { dia: { prioridades: [ids de ocorrência] } }
export function statusPrioridades(dia, planos, d) {
  if (!d) { const ids = planos?.[dia]?.prioridades || []; return { ids, feitas: 0, total: ids.length }; }
  const ids = prioridadesDe(planos?.[dia], dia, d.itens.filter((i) => i.rot).map((i) => i.id));
  if (!ids.length) return { ids, feitas: 0, total: 0 };
  const set = new Set(ids), its = d.itens.filter((i) => set.has(i.id));
  return { ids, feitas: its.filter((i) => i.feito).length, total: ids.length };
}

// ---------- bônus da semana (entram nos dias do jogo) ----------
export function bonusSemana(dias, ctx, hoje) {
  const r = {}, add = (d, it) => { if (d < hoje) (r[d] ||= []).push({ ...it, semana: true }); };
  const porDia = Object.fromEntries((dias || []).map((d) => [d.data, d]));
  const doms = [...new Set((dias || []).map((d) => domingoDe(d.data)))];
  for (const dom of doms) {
    const fim = somaDias(dom, 6);
    // Expedição: +60 XP por etapa; as 3 = +300 XP e baú
    const pr = progressoExpedicao(dom, ctx, somaDias(hoje, -1));
    for (const e of pr) if (e.bateu) add(e.bateu, { id: 'expet|' + dom + '|' + e.k, area: 'disciplina', xp: 60, rec: 10 });
    if (pr.every((e) => e.bateu)) add(pr.map((e) => e.bateu).sort().pop(), { id: 'expedicao|' + dom, area: 'disciplina', xp: XP.expedicao, rec: 30, bau: true });
    // Desafio do pilar fraco
    const ds = desafioDaSemana(dom, dias);
    if (ds) {
      let acc = 0;
      for (let d = dom; d <= fim && d < hoje; d = somaDias(d, 1)) { acc += xpPorPilar([porDia[d]].filter(Boolean), d, d)[ds.area]; if (acc >= ds.alvo) { add(d, { id: 'pilar|' + dom, area: ds.area, xp: 100, rec: 20, bau: true }); break; } }
    }
    // Eventos com recompensa
    const ev = eventoDaSemana(dom);
    if (ev === 'ferido') {
      let n = 0;
      for (let d = dom; d <= fim && d < hoje; d = somaDias(d, 1)) if (ctx.aguaDias?.has(d) && ++n === 5) { add(d, { id: 'ferido|' + dom, area: 'laco', xp: 40, rec: 30, bau: true }); break; }
    }
    if (ev === 'horda' && fim < hoje) {
      const chs = diasDa(dom).flatMap((d) => (porDia[d]?.itens || []).filter((i) => i.chamado && !i.semana));
      if (chs.length && chs.every((i) => i.feito)) add(fim, { id: 'horda|' + dom, area: 'disciplina', xp: 50, rec: 15, bau: true });
    }
  }
  // 3 prioridades: as 3 cumpridas = +30 XP de Disciplina; 7 dias seguidos = baú
  let seq = 0;
  for (const d of dias || []) {
    const st = statusPrioridades(d.data, ctx.planos, d);
    if (st.total === 3 && st.feitas === 3) { seq++; add(d.data, { id: 'prio|' + d.data, area: 'disciplina', xp: 30, rec: 5, ...(seq % 7 === 0 ? { bau: true } : {}) }); }
    else if (d.data < hoje && !d.viagem && !d.descanso) seq = 0;
  }
  return r;
}
export function juntarNosDias(dias, bonus) {
  for (const d of dias) for (const b of bonus[d.data] || []) d.itens.push({ feito: true, bonus: true, ...b });
  return dias;
}
