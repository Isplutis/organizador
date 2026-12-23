// Finanças · Fase 3: plano do mês, "quanto posso gastar hoje", saúde financeira, análises e investimentos.
// Regras combinadas (06/12): posso gastar hoje = (renda prevista − contas fixas − o que é para guardar − o que já saiu no dia a dia) ÷ dias que faltam.
// O saldo das caixinhas NÃO entra na conta. Limites por categoria = campo "orcamento" das categorias (alerta em 80% e ao passar).
import { db, uid, agora } from '../db.js';
import * as F from './fin-servico.js';
import { contaDoMes, usoCartao } from './fin-teto.js';

const r2 = (x) => Math.round(x * 100) / 100;
const valorFixa = (f, cot) => (f.moeda === 'USD' ? f.valor * cot : f.valor);
export const idPlano = (mes, visao) => mes + '|' + visao;

// sugestão para planejar um mês: renda = média das entradas dos 3 meses anteriores; limites = média por categoria
export function sugestao(finDe, mes) {
  const prev = [1, 2, 3].map((i) => finDe(F.addMes(mes, -i)));
  const ent = prev.map((f) => f.entradas).filter((x) => x > 0);
  const alvo = finDe(mes);
  const fixas = alvo.fixas.filter((f) => f.tipo === 'desp').reduce((a, f) => a + valorFixa(f, alvo.cot), 0);
  const media = {};
  for (const f of prev) for (const c of f.categoriasV) if (c.id !== 'sem') (media[c.id] ||= []).push(c.total);
  const cats = alvo.categoriasV.filter((c) => c.id !== 'sem').map((c) => {
    const m = (media[c.id] || []).filter((x) => x > 0); const avg = m.length ? m.reduce((a, x) => a + x, 0) / m.length : 0;
    return { id: c.id, nome: c.nome, media: r2(avg), sugerido: avg ? Math.ceil(avg / 10) * 10 : 0, atual: c.orcamento || 0 };
  });
  return { renda: ent.length ? Math.round(ent.reduce((a, x) => a + x, 0) / ent.length) : 0, fixas: r2(fixas), cats };
}

// limite do mês = renda − fixas − guardar; com teto de cartão no Plano do ano (v2.49.0), também − faturas de compras antigas + teto
const conta = (fin, plano, renda) => contaDoMes(renda, fin.fixas.filter((f) => f.tipo === 'desp').reduce((a, f) => a + valorFixa(f, fin.cot), 0), plano);
// quanto posso gastar hoje (mês corrente)
export function calcHoje(fin, plano, hoje, rendaPadrao = 0) {
  if (fin.mes !== F.mesDe(hoje)) return null;
  const renda = plano?.renda || rendaPadrao || 0;
  const { lim, v } = conta(fin, plano, renda), soma = (q) => fin.lancsMes.filter(q).reduce((a, l) => a + v(l), 0);
  const ateOntem = soma((l) => l.data < hoje), deHoje = soma((l) => l.data === hoje);
  const dia = +hoje.slice(8, 10), dias = F.diasNoMes(fin.mes), faltam = dias - dia + 1;
  const livre = lim - ateOntem;
  const porDia = Math.max(0, livre / faltam);
  const ontem = dia > 1 ? (() => { const d = fin.mes + '-' + String(dia - 1).padStart(2, '0'); return soma((l) => l.data === d); })() : null;
  const ritmoOntem = dia > 1 ? Math.max(0, (lim - (ateOntem - (ontem || 0))) / (faltam + 1)) : null;
  return { renda: r2(renda), lim: r2(lim), ateOntem: r2(ateOntem), deHoje: r2(deHoje), livre: r2(livre), porDia: r2(porDia), resta: r2(porDia - deHoje), faltam, ontem: ontem == null ? null : r2(ontem), ritmoOntem: ritmoOntem == null ? null : r2(ritmoOntem), semRenda: !renda };
}

// limites do mês (categorias com orçamento)
export const limites = (fin) => fin.categoriasV.filter((c) => c.orcamento > 0).map((c) => ({ id: c.id, nome: c.nome, usado: c.total, limite: c.orcamento, pct: c.pct, nivel: c.pct >= 100 ? 'passou' : c.pct >= 80 ? 'alerta' : 'ok' })).sort((a, b) => b.pct - a.pct);

// saúde financeira 0–100: 5 partes de 0–20
export function saude({ fin, finAnt, invest, lancs, hoje }) {
  const L = limites(fin);
  const noPlano = L.length ? Math.round(20 * L.filter((x) => x.pct <= 100).length / L.length) : 10;
  const tx = finAnt && finAnt.entradas > 0 ? (finAnt.entradas - finAnt.despesas) / finAnt.entradas : 0;
  const poupanca = Math.round(20 * Math.max(0, Math.min(1, tx / 0.2)));
  const reservaV = invest.filter((i) => !i.excluido && i.tipo === 'reserva').reduce((a, i) => a + (+i.saldo || 0), 0)
    + fin.caixinhas.filter((x) => /reserva|emerg/i.test(x.nome || '')).reduce((a, x) => a + (x.saldo || 0), 0);
  const meses = fin.mediaDesp > 0 ? reservaV / fin.mediaDesp : 0;
  const reserva = Math.round(20 * Math.min(1, meses / 6));
  const atrasadas = fin.fixas.filter((f) => f.atrasada).length;
  const usoMax = Math.max(0, ...fin.cartoes.map((k) => k.pct || 0));
  const cartao = Math.max(0, 20 - 6 * atrasadas - (usoMax >= 90 ? 6 : usoMax >= 80 ? 3 : 0));
  const d30 = new Set(lancs.filter((l) => !l.excluido && l.data <= hoje && l.data >= somaDiasL(hoje, -29)).map((l) => l.data)).size;
  const organizacao = Math.round(20 * Math.min(1, d30 / 20));
  const partes = [['No plano', noPlano, L.length ? L.filter((x) => x.pct > 100).length + ' categoria(s) passaram do limite' : 'defina limites em Planejar'], ['Poupança', poupanca, 'guardou ' + Math.round(tx * 100) + '% da renda no mês passado'],
    ['Reserva', reserva, meses.toFixed(1).replace('.', ',') + ' de 6 meses de gastos'], ['Cartão', cartao, atrasadas ? atrasadas + ' conta(s) atrasada(s)' : usoMax >= 80 ? 'cartão com ' + usoMax + '% do limite' : 'contas em dia'],
    ['Organização', organizacao, d30 + ' dias com lançamento nos últimos 30']];
  const total = partes.reduce((a, p) => a + p[1], 0);
  const fraco = [...partes].sort((a, b) => a[1] - b[1])[0];
  return { total, partes, fraco, faixa: total >= 80 ? 'Ótima' : total >= 60 ? 'Boa' : total >= 40 ? 'Atenção' : 'Frágil', meses };
}
function somaDiasL(s, n) { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

// análises
export function analiseMes(finDe, fin) {
  const prev = [1, 2, 3].map((i) => finDe(F.addMes(fin.mes, -i)));
  const media = {};
  for (const f of prev) for (const c of f.categoriasV) (media[c.id] ||= { nome: c.nome, v: [] }).v.push(c.total);
  const vari = fin.categoriasV.map((c) => { const m = media[c.id]?.v || []; const avg = m.length ? m.reduce((a, x) => a + x, 0) / 3 : 0; return { nome: c.nome, antes: r2(avg), agora: c.total, dif: avg > 0 ? Math.round((c.total - avg) / avg * 100) : null }; })
    .filter((x) => x.antes > 0 || x.agora > 0).sort((a, b) => Math.abs(b.agora - b.antes) - Math.abs(a.agora - a.antes)).slice(0, 6);
  return { seis: fin.seis, vari };
}
export function analiseAno(finDe, ano) {
  const meses = Array.from({ length: 12 }, (_, i) => finDe(ano + '-' + String(i + 1).padStart(2, '0')));
  const porCat = {};
  for (const f of meses) for (const c of f.categoriasV) (porCat[c.nome] ||= 0), porCat[c.nome] += c.total;
  const rec = meses.reduce((a, f) => a + f.entradas, 0), desp = meses.reduce((a, f) => a + f.despesas, 0);
  const top = Object.entries(porCat).sort((a, b) => b[1] - a[1])[0];
  const caro = [...meses].sort((a, b) => b.despesas - a.despesas)[0];
  return { meses: meses.map((f) => ({ m: f.mes, rec: f.entradas, desp: f.despesas })), rec: r2(rec), desp: r2(desp), guardou: r2(rec - desp), pct: rec > 0 ? Math.round((rec - desp) / rec * 100) : 0,
    top: top && top[1] > 0 ? { nome: top[0], v: r2(top[1]), pct: desp > 0 ? Math.round(top[1] / desp * 100) : 0 } : null, caro: caro?.despesas > 0 ? caro.mes : null };
}

// investimentos (cadastro manual)
export const TIPOS_INV = [['reserva', 'Reserva de emergência'], ['meta', 'Meta com data'], ['longo', 'Longo prazo']];
export async function salvarInvest(v) { const x = JSON.parse(JSON.stringify(v)); await db.fInvest.put({ aportes: [], ...x, id: x.id || uid(), saldo: +x.saldo || 0, atualizadoEm: agora(), excluido: false }); }
export async function aportar(inv, valor, data) { const x = JSON.parse(JSON.stringify(inv)); x.aportes = [...(x.aportes || []), { data, valor: +valor }]; x.saldo = r2((+x.saldo || 0) + +valor); x.saldoEm = data; await salvarInvest(x); }
export const excluirInvest = (id) => db.fInvest.update(id, { excluido: true, atualizadoEm: agora() });
export function resumoInvest(lista, mes) {
  const L = lista.filter((i) => !i.excluido).map((i) => { const ap = (i.aportes || []).reduce((a, x) => a + x.valor, 0) + (+i.inicial || 0); return { ...i, investido: r2(ap), rend: r2((+i.saldo || 0) - ap) }; });
  return { lista: L, total: r2(L.reduce((a, i) => a + (+i.saldo || 0), 0)), aportesMes: r2(L.reduce((a, i) => a + (i.aportes || []).filter((x) => x.data.startsWith(mes)).reduce((b, x) => b + x.valor, 0), 0)), rend: r2(L.reduce((a, i) => a + i.rend, 0)) };
}

// plano: salvar (renda do mês; limites vão para as categorias) e marcar em claro só QUE o mês tem plano (para o lembrete)
export async function salvarPlano({ mes, visao, renda, guardar, faturas = null, limites: lim }) {
  await db.fPlanos.put({ id: idPlano(mes, visao), mes, visao, renda: +renda || 0, guardar: +guardar || 0, faturas, atualizadoEm: agora(), excluido: false });
  for (const [id, v] of Object.entries(lim || {})) { const c = await db.fCategorias.get(id); if (c && (c.orcamento || 0) !== (+v || 0)) await db.fCategorias.put({ ...c, orcamento: +v || 0, atualizadoEm: agora() }); }
  const m = (await db.meta.get('finPlanos')) || { chave: 'finPlanos', meses: [] };
  if (!m.meses.includes(mes)) m.meses = [...m.meses, mes].sort().slice(-24);
  await db.meta.put({ ...m, chave: 'finPlanos', atualizadoEm: agora() });
}

// o jogo só enxerga se cada dia/mês ficou dentro do "posso gastar" (sem valores): meta 'finJogo' em claro
export async function registrarJogo(fin, plano, hoje, rendaPadrao) {
  const renda = plano?.renda || rendaPadrao; if (fin.mes !== F.mesDe(hoje)) return;
  const dias = F.diasNoMes(fin.mes), { lim, v } = conta(fin, plano, renda);
  const m = (await db.meta.get('finJogo')) || { chave: 'finJogo', dias: {}, meses: {} };
  let acum = 0, mudou = false;
  for (let d = 1; renda && d < +hoje.slice(8, 10); d++) {
    const s = fin.mes + '-' + String(d).padStart(2, '0'), gasto = fin.lancsMes.filter((l) => l.data === s).reduce((a, l) => a + v(l), 0);
    const porDia = Math.max(0, (lim - acum) / (dias - d + 1)); acum += gasto;
    const ok = gasto <= porDia; if (m.dias[s] !== ok) { m.dias[s] = ok; mudou = true; }
  }
  // Fase 6: algum limite do mês estourado deixa o Mercador do jogo mais caro (o jogo só recebe sim/não)
  const est = limites(fin).some((x) => x.pct > 100); m.estouro ||= {};
  if (!!m.estouro[fin.mes] !== est) { m.estouro[fin.mes] = est; mudou = true; }
  // 07/12: fatura do cartão paga até o vencimento (o jogo só recebe a data do pagamento)
  m.faturas ||= {};
  for (const k of fin.cartoes || []) {
    if (!k.configurado || !k.anteriorPagaEm || !k.vencAnterior || k.anteriorPagaEm > k.vencAnterior) continue;
    const ch = k.id + '|' + k.faturaAnterior; if (m.faturas[ch] !== k.anteriorPagaEm) { m.faturas[ch] = k.anteriorPagaEm; mudou = true; }
  }
  if (mudou) await db.meta.put({ ...m, chave: 'finJogo', atualizadoEm: agora() });
}
// mês anterior fechado dentro do plano (todas as categorias com limite abaixo de 100% e gasto total ≤ renda − fixas)
export async function registrarMes(finAnt, plano, saudeMes = null) {
  if (!finAnt) return;
  const m = (await db.meta.get('finJogo')) || { chave: 'finJogo', dias: {}, meses: {} };
  let mudou = false;
  // v2.29.0: mês fechado com depósito em todas as metas (caixinhas com valor-alvo) = baú (o jogo só recebe sim/não)
  const alvo = (finAnt.metas || []).filter((x) => !x.excluido && x.meta > 0);
  if (alvo.length) { const dep = new Set(finAnt.lancsMes.filter((l) => l.tipo === 'transf' && l.para?.caixinhaId).map((l) => l.para.caixinhaId)), okM = alvo.every((x) => dep.has(x.id));
    m.metasMes ||= {}; if (!!m.metasMes[finAnt.mes] !== okM) { m.metasMes[finAnt.mes] = okM; mudou = true; } }
  if (!plano?.renda) { if (mudou) await db.meta.put({ ...m, chave: 'finJogo', atualizadoEm: agora() }); return; }
  const c = conta(finAnt, plano, plano.renda), noLimite = plano.teto == null ? finAnt.despesas <= plano.renda - (+plano.guardar || 0)
    : finAnt.lancsMes.reduce((a, l) => a + c.v(l), 0) <= c.lim && usoCartao(finAnt.lancsMes) <= plano.teto;
  const ok = limites(finAnt).every((x) => x.pct <= 100) && noLimite;
  if (m.meses[finAnt.mes] !== ok) { m.meses[finAnt.mes] = ok; mudou = true; }
  // Fase 6: saúde financeira 70+ no mês fechado = bônus de moral no 1º dia do mês seguinte (o jogo só recebe sim/não)
  if (saudeMes) { m.saude70 ||= {}; const s70 = saudeMes >= 70; if (!!m.saude70[finAnt.mes] !== s70) { m.saude70[finAnt.mes] = s70; mudou = true; } }
  if (mudou) await db.meta.put({ ...m, chave: 'finJogo', atualizadoEm: agora() });
}
