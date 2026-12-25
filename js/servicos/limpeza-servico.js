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
  { k: 'financas', n: 'Finanças', d: 'gastos, entradas e marcas de conta paga. O plano, os saldos e as contas cadastradas ficam; compras no cartão com fatura que vence depois da data também.', cifra: true }
];
const ehCasa = (m) => (m.atividadeId || '').startsWith('casa:');
const dataDoMeta = (k) => k.replace(/^(diaPlano|revisao)-/, '');

// compra no cartão com fatura que vence na data ou depois fica: ela ainda vai sair do bolso
function cartaoFica(l, cartoes, corte) { const k = l.cartaoId && cartoes.find((c) => c.id === l.cartaoId); return !!k && !!l.fatura && F.vencimentoDe(k, l.fatura) >= corte; }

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

// Finanças: só sai o histórico; o dinheiro guardado é conferido à parte e não depende dos lançamentos (v2.51.0)
async function limparFinancas(corte, t) {
  const cartoes = await db.fCartoes.toArray(), sai = (await db.fLanc.toArray()).filter((l) => !l.excluido && (l.data || '') < corte && !cartaoFica(l, cartoes, corte));
  for (const l of sai) await db.fLanc.put({ ...l, excluido: true, atualizadoEm: t });
  await F.bancoAPartirDe(corte);
  let n = sai.length; // movimentos do banco que você ignorou, e os importados antes da v2.51.0
  for (const x of await db.fImport.toArray()) if ((x.data || '') < corte && !x.excluido) { await db.fImport.put({ ...x, status: 'apagado', excluido: true, atualizadoEm: t }); n++; }
  return n;
}
