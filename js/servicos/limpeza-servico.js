// Apagar histórico (Configurações › Início e limpeza): apaga o que ACONTECEU antes de uma data, por aba.
// Cadastros (atividades, tarefas, itens, categorias, contas, cartões, perfil e planos da Lua, cursos, metas) nunca são apagados.
// Exclusões por marca (excluido / valor nulo) para irem ao Drive e aos outros aparelhos na sincronização.
import { db, dbCru, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';
import * as E from './estudos-servico.js';
import * as F from './fin-servico.js';
import { feitasPor, vencimento } from './casa-servico.js';

export const GRUPOS = [
  { k: 'rotina', n: 'Rotina', d: 'marcações das atividades, atividades fora da rotina (não repetidas), viagens, Bom dia e Revisão da noite. A ofensiva atual do Duolingo é mantida.' },
  { k: 'casa', n: 'Casa', d: 'tarefas marcadas como feitas. O próximo prazo de cada tarefa é mantido.' },
  { k: 'saude', n: 'Saúde', d: 'registros de água, sono, atividade, estresse e informações vitais.' },
  { k: 'evolucao', n: 'Estudos', d: 'sessões de estudo da Pós e dos Cursos, rating do Duolingo e partidas do Chess.com.' },
  { k: 'lua', n: 'Lua', d: 'passeios e refeições. Vacinas, remédios, banhos e consultas ficam.' },
  { k: 'compras', n: 'Compras', d: 'preços anotados, itens já comprados, compras finalizadas e o consumo médio dos itens.' },
  { k: 'financas', n: 'Finanças', d: 'lançamentos e movimentações do banco. Os saldos das contas e caixinhas continuam iguais; faturas de cartão que vencem depois da data ficam.', cifra: true }
];
const ehCasa = (m) => (m.atividadeId || '').startsWith('casa:');
const dataDoMeta = (k) => k.replace(/^(diaPlano|revisao)-/, '');

// lançamentos de cartão (compra ou pagamento) de fatura que vence na data ou depois ficam
function cartaoFica(l, cartoes, corte) {
  const ref = l.cartaoId ? { id: l.cartaoId, fat: l.fatura } : l.para?.cartaoId ? { id: l.para.cartaoId, fat: l.para.fatura } : null;
  if (!ref) return false;
  const k = cartoes.find((c) => c.id === ref.id);
  if (!k || !ref.fat) return false;
  return F.vencimentoDe(k, ref.fat) >= corte;
}

const doRelogio = (x) => !x.excluido && (x.tipo === 'relogio' || x.tipo === 'estresse'); // números do Galaxy Watch (v2.48.0)
export async function contar(corte) {
  const antes = (x) => (x.data || '') < corte, ate = [corte, somaDias(hojeStr(), -1)].sort()[0];
  const n = {};
  n.rotina = await db.marcacoes.filter((m) => antes(m) && m.valor != null && !ehCasa(m)).count()
    + await db.aCompromissos.filter((c) => !c.excluido && !c.repete && antes(c)).count()
    + await db.viagens.filter((v) => !v.excluido && (v.fim || '') < corte).count()
    + await db.meta.filter((m) => /^(diaPlano|revisao)-/.test(m.chave) && !m.apagado && dataDoMeta(m.chave) < ate).count();
  n.casa = await db.marcacoes.filter((m) => antes(m) && m.valor != null && ehCasa(m)).count();
  n.saude = await db.agua.filter((x) => antes(x) && !x.excluido).count() + await db.sSono.filter((x) => antes(x) && !x.excluido).count() + await db.sCochilos.filter((x) => antes(x) && !x.excluido).count() + await db.sDia.filter((x) => antes(x) && doRelogio(x)).count();
  n.evolucao = 0;
  for (const t of ['sessoes', 'duoRating', 'xPartidas']) n.evolucao += await db.table(t).filter((x) => antes(x) && !x.excluido).count();
  n.lua = await db.luaReg.filter((r) => antes(r) && !r.excluido && (r.tipo === 'passeio' || r.tipo === 'refeicao')).count();
  n.compras = await db.precosMercado.filter((x) => antes(x) && !x.excluido).count() + await db.lista.filter((l) => l.status === 'comprado' && !l.excluido).count()
    + await db.cmCompras.filter((c) => !c.excluido && c.status !== 'aberta' && antes(c)).count();
  n.financas = await dbCru.fLanc.filter((x) => antes(x) && !x.excluido).count() + await dbCru.fImport.filter((x) => antes(x) && !x.excluido && x.status !== 'apagado').count();
  return n;
}

export async function limpar(corte, grupos) {
  const t = agora(), antes = (x) => (x.data || '') < corte, G = new Set(grupos), feito = {};
  if (G.has('financas') && !F.desbloqueadoRecente()) throw new Error('Desbloqueie Finanças (senha) antes de apagar Finanças.');
  if (G.has('rotina')) {
    // a ofensiva do Duolingo é guardada antes de apagar os dias marcados
    const marcDuo = await db.marcacoes.where('atividadeId').anyOf('duolingo', 'r27-duo', E.DUO_GELO).toArray(), hoje = hojeStr();
    const ok = marcDuo.filter((m) => m.valor === 'f' || m.valor === 'o');
    const dias = new Set(ok.filter((m) => m.atividadeId !== E.DUO_GELO).map((m) => m.data)), gelo = new Set(ok.filter((m) => m.atividadeId === E.DUO_GELO).map((m) => m.data));
    await E.corrigirOfensiva(E.ofensiva(await db.meta.get('duoBase'), dias, hoje, gelo), dias.has(hoje));
    const ate = [corte, somaDias(hoje, -1)].sort()[0];
    feito.rotina = await db.marcacoes.filter((m) => antes(m) && m.valor != null && !ehCasa(m)).modify({ valor: null, atualizadoEm: t });
    feito.rotina += await db.aCompromissos.filter((c) => !c.excluido && !c.repete && antes(c)).modify({ excluido: true, atualizadoEm: t });
    for (const c of await db.aCompromissos.filter((c) => !c.excluido && !!c.repete).toArray()) {
      const f = Object.fromEntries(Object.entries(c.feitos || {}).filter(([d]) => d >= corte));
      if (Object.keys(f).length !== Object.keys(c.feitos || {}).length) await db.aCompromissos.update(c.id, { feitos: f, atualizadoEm: t });
    }
    feito.rotina += await db.viagens.filter((v) => !v.excluido && (v.fim || '') < corte).modify({ excluido: true, atualizadoEm: t });
    for (const m of await db.meta.filter((m) => /^(diaPlano|revisao)-/.test(m.chave) && !m.apagado && dataDoMeta(m.chave) < ate).toArray()) { await db.meta.put({ chave: m.chave, apagado: true, dispensado: true, feita: true, atualizadoEm: t }); feito.rotina++; }
  }
  if (G.has('casa')) {
    // guarda o próximo prazo das tarefas por intervalo (ele vem da última vez feita, que vai ser apagada)
    const feitas = feitasPor(await db.marcacoes.toArray());
    for (const tf of await db.casaTarefas.toArray()) {
      if (tf.excluido || tf.freq === 'diaria' || tf.freq === 'semanal') continue;
      const f = (feitas[tf.id] || []).filter((x) => x.data < corte);
      if (f.length) await db.casaTarefas.update(tf.id, { inicio: vencimento(tf, f, corte), atualizadoEm: t });
    }
    feito.casa = await db.marcacoes.filter((m) => antes(m) && m.valor != null && ehCasa(m)).modify({ valor: null, atualizadoEm: t });
  }
  if (G.has('saude')) { feito.saude = 0; for (const tb of [db.agua, db.sSono, db.sCochilos]) feito.saude += await tb.filter((x) => antes(x) && !x.excluido).modify({ excluido: true, atualizadoEm: t }); }
  if (G.has('saude')) feito.saude += await db.sDia.filter((x) => antes(x) && doRelogio(x)).modify({ excluido: true, atualizadoEm: t });
  if (G.has('evolucao')) { feito.evolucao = 0; for (const tb of ['sessoes', 'duoRating', 'xPartidas']) feito.evolucao += await db.table(tb).filter((x) => antes(x) && !x.excluido).modify({ excluido: true, atualizadoEm: t }); }
  if (G.has('lua')) feito.lua = await db.luaReg.filter((r) => antes(r) && !r.excluido && (r.tipo === 'passeio' || r.tipo === 'refeicao')).modify({ excluido: true, atualizadoEm: t });
  if (G.has('compras')) {
    feito.compras = await db.precosMercado.filter((x) => antes(x) && !x.excluido).modify({ excluido: true, atualizadoEm: t });
    feito.compras += await db.lista.filter((l) => l.status === 'comprado' && !l.excluido).modify({ excluido: true, atualizadoEm: t });
    feito.compras += await db.cmCompras.filter((c) => !c.excluido && c.status !== 'aberta' && antes(c)).modify({ excluido: true, atualizadoEm: t });
    await db.itens.toCollection().modify({ consumoDesde: t, atualizadoEm: t });
  }
  if (G.has('financas')) feito.financas = await limparFinancas(corte, t);
  return feito;
}

// Finanças: o efeito dos lançamentos apagados entra no saldo inicial de cada conta/caixinha, para os saldos não mudarem
async function limparFinancas(corte, t) {
  const inicio = (await db.meta.get('finInicio'))?.data || F.INICIO_PADRAO;
  const [contas, caixinhas, cartoes, lancs] = await Promise.all([db.fContas.toArray(), db.fCaixinhas.toArray(), db.fCartoes.toArray(), db.fLanc.toArray()]);
  const sai = lancs.filter((l) => !l.excluido && (l.data || '') < corte && !cartaoFica(l, cartoes, corte));
  const dc = {}, dx = {};
  const somaC = (id, moeda, v) => { if (!id) return; dc[id] = dc[id] || { BRL: 0, USD: 0 }; dc[id][moeda || 'BRL'] += v; };
  const somaX = (id, v) => { if (id) dx[id] = (dx[id] || 0) + v; };
  for (const l of sai) {
    if ((l.data || '') < inicio) continue; // já não contava no saldo
    if (l.tipo === 'transf') {
      somaC(l.de?.contaId, l.de?.moeda, -(l.valorDe || 0)); somaX(l.de?.caixinhaId, -(l.valorDe || 0));
      somaC(l.para?.contaId, l.para?.moeda, l.valorPara || 0); somaX(l.para?.caixinhaId, l.valorPara || 0);
    } else if (l.cartaoId) { /* compra no cartão não mexe no saldo da conta */ }
    else if (l.caixinhaId) somaX(l.caixinhaId, (l.tipo === 'rec' ? 1 : -1) * (l.valorBRL ?? l.valor ?? 0));
    else somaC(l.contaId, l.moeda, (l.tipo === 'rec' ? 1 : -1) * (l.valor || 0));
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  for (const c of contas) if (dc[c.id]) await db.fContas.put({ ...c, saldoInicial: { BRL: r2((c.saldoInicial?.BRL || 0) + dc[c.id].BRL), USD: r2((c.saldoInicial?.USD || 0) + dc[c.id].USD) }, atualizadoEm: t });
  for (const x of caixinhas) if (dx[x.id]) await db.fCaixinhas.put({ ...x, saldoInicial: r2((x.saldoInicial || 0) + dx[x.id]), atualizadoEm: t });
  for (const l of sai) await db.fLanc.put({ ...l, excluido: true, atualizadoEm: t });
  let n = sai.length;
  for (const x of await db.fImport.toArray()) if ((x.data || '') < corte && !x.excluido && x.status !== 'apagado') { await db.fImport.put({ ...x, status: 'apagado', excluido: true, atualizadoEm: t }); n++; }
  // o banco só volta a importar a partir da data da limpeza
  const ant = (await db.meta.get('finCorte'))?.data || '';
  if (corte > ant) await db.meta.put({ chave: 'finCorte', data: corte, atualizadoEm: t });
  return n;
}
