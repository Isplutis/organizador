// Histórico de compras: cada "Comprei" entra no carrinho aberto (compra com status 'aberta');
// "Finalizar compra" fecha com local, data e total. Locais usados ficam em meta 'cmLocais' (sincroniza).
import { db, uid, agora } from '../db.js';
import { hojeStr } from './rotina-servico.js';

export async function lerLocais() { const m = await db.meta.get('cmLocais'); return { lista: [], atual: '', ...(m || {}) }; }
export async function salvarLocais(v) { await db.meta.put({ ...JSON.parse(JSON.stringify(v)), chave: 'cmLocais', atualizadoEm: agora() }); }
export async function usarLocal(nome) {
  const l = await lerLocais(); nome = (nome || '').trim();
  const lista = nome && !l.lista.some((x) => x.toLowerCase() === nome.toLowerCase()) ? [...l.lista, nome].sort((a, b) => a.localeCompare(b, 'pt-BR')) : l.lista;
  await salvarLocais({ lista, atual: nome });
}
export const aberta = async () => (await db.cmCompras.filter((c) => c.status === 'aberta' && !c.excluido).toArray()).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))[0] || null;

// item: { entradaId, itemId, nome, marca, qtd, unidade, base, fator, valor (por unidade-base), local }
export async function adicionarAoCarrinho(item) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const it = { ...item, subtotal: r2(item.qtd / (item.fator || 1) * item.valor) };
  let c = await aberta();
  if (!c) { c = { id: uid(), status: 'aberta', data: hojeStr(), local: item.local || '', itens: [], total: 0, criadoEm: agora(), excluido: false }; }
  const itens = [...(c.itens || []).filter((x) => !x.entradaId || x.entradaId !== it.entradaId), it];
  await db.cmCompras.put({ ...c, local: c.local || item.local || '', itens, total: r2(itens.reduce((a, x) => a + (x.subtotal || 0), 0)), atualizadoEm: agora() });
}
export async function finalizar(id, { local, data, itens }) {
  const total = Math.round(itens.reduce((a, x) => a + (x.subtotal || 0), 0) * 100) / 100;
  await db.cmCompras.update(id, { status: 'fechada', local: (local || '').trim(), data, itens: JSON.parse(JSON.stringify(itens)), total, fechadaEm: agora(), atualizadoEm: agora() });
  if (local) await usarLocal(local);
}
export async function editar(id, campos) { await db.cmCompras.update(id, { ...JSON.parse(JSON.stringify(campos)), atualizadoEm: agora() }); }
export const excluir = (id) => db.cmCompras.update(id, { excluido: true, atualizadoEm: agora() });
