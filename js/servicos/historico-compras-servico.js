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

// Registrar uma compra já feita (nota/recibo), interligada: estoque (repõe e cadastra itens novos), lista (tira os comprados),
// histórico de preços e histórico de compras. linhas: [{ itemId?, nome, marca, qtd, unidade, pago (total da linha), conteudo?, categoriaId?, subId? }]
export async function registrarCompra({ local, data, linhas }) {
  const S = await import('./estoque-servico.js'), PR = await import('./precos-servico.js');
  const norm = (t) => String(t || '').trim().toLowerCase();
  const itensCompra = [];
  for (const l of linhas) {
    const qtd = +l.qtd, pago = +l.pago; if (!l.nome?.trim() || !(qtd > 0)) continue;
    let it = l.itemId ? await db.itens.get(l.itemId) : await db.itens.filter((i) => !i.excluido && norm(i.nome) === norm(l.nome)).first();
    if (!it) { // item novo → cadastra no estoque com saldo 0 (a reposição abaixo soma a quantidade)
      const id = await S.salvarItem({ nome: l.nome.trim(), marca: l.marca || '', conteudo: l.conteudo || null, categoriaId: l.categoriaId || null, subId: l.subId || null, unidade: l.unidade || 'un', saldo: 0, qtdReposicaoPadrao: qtd, passoBaixa: 1 });
      it = await db.itens.get(id);
    } else if (!it.marca && l.marca) await db.itens.update(it.id, { marca: l.marca, atualizadoEm: agora() });
    const un = it.unidade || l.unidade || 'un';
    await S.repor(it.id, qtd); // estoque + tira da lista os pendentes do item
    for (const p of await db.lista.filter((x) => !x.excluido && x.status === 'pendente' && !x.itemId && norm(x.nome) === norm(l.nome)).toArray()) await db.lista.update(p.id, { excluido: true, atualizadoEm: agora() });
    const b = PR.base(un), valor = pago > 0 ? Math.round(pago / (qtd / b.fator) * 100) / 100 : null;
    if (valor) await PR.registrar({ itemId: it.id, nome: it.nome, unidade: un, qtd, valor, data, marca: l.marca || '', local, conteudo: l.conteudo || null });
    itensCompra.push({ itemId: it.id, nome: it.nome, marca: l.marca || '', qtd, unidade: un, base: b.base, fator: b.fator, valor: valor || 0, subtotal: Math.round((pago || 0) * 100) / 100, conteudo: l.conteudo || null, categoriaId: it.categoriaId || l.categoriaId || null, subId: it.subId || l.subId || null });
  }
  if (!itensCompra.length) throw new Error('Adicione ao menos um item com quantidade');
  const total = Math.round(itensCompra.reduce((a, x) => a + x.subtotal, 0) * 100) / 100;
  await db.cmCompras.put({ id: uid(), status: 'fechada', data, local: (local || '').trim(), itens: itensCompra, total, origem: 'registro', criadoEm: agora(), fechadaEm: agora(), atualizadoEm: agora(), excluido: false });
  if (local) await usarLocal(local);
  return { total, n: itensCompra.length };
}
