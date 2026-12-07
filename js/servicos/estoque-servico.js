// Regras de negócio do Estoque + Lista de compras (sem interface).
import { db, uid, agora, r3 } from '../db.js';

const TABELAS = ['categorias', 'itens', 'movimentos', 'lista'];

export async function saldoDe(itemId) {
  const movs = await db.movimentos.where('itemId').equals(itemId).toArray();
  return r3(movs.reduce((s, m) => s + (Number.isFinite(m.delta) ? m.delta : 0), 0)); // movimento inválido (NaN) é ignorado
}

export async function mapaSaldos() {
  const mapa = {};
  await db.movimentos.each((m) => { if (Number.isFinite(m.delta)) mapa[m.itemId] = (mapa[m.itemId] || 0) + m.delta; });
  for (const k in mapa) mapa[k] = r3(mapa[k]);
  return mapa;
}

async function pendenteDoItem(itemId) {
  return db.lista.where('itemId').equals(itemId)
    .filter((l) => l.status === 'pendente' && !l.excluido).first();
}

async function addMov(itemId, delta, tipo) {
  await db.movimentos.add({ id: uid(), itemId, delta: r3(delta), tipo, data: agora() });
}

// Se saldo = 0 e não está na lista -> cria entrada automática. Retorna true se criou.
async function verificarZerado(item) {
  const saldo = await saldoDe(item.id);
  if (saldo > 0 || await pendenteDoItem(item.id)) return false;
  await db.lista.add({
    id: uid(), itemId: item.id, nome: item.nome, qtd: item.qtdReposicaoPadrao || 1,
    unidade: item.unidade, origem: 'auto', status: 'pendente', atualizadoEm: agora(), excluido: false
  });
  return true;
}

async function tirarDaLista(itemId) {
  const pend = await db.lista.where('itemId').equals(itemId)
    .filter((l) => l.status === 'pendente' && !l.excluido).toArray();
  for (const l of pend) await db.lista.update(l.id, { excluido: true, atualizadoEm: agora() });
  return pend.length > 0;
}

// Baixa manual. Retorna { baixado, zerou }
export async function darBaixa(itemId, qtd) {
  return db.transaction('rw', TABELAS, async () => {
    const item = await db.itens.get(itemId);
    const saldo = await saldoDe(itemId);
    if (!item || saldo <= 0 || !(qtd > 0)) return { baixado: 0, zerou: false };
    const q = Math.min(qtd, saldo);
    await addMov(itemId, -q, 'baixa');
    const zerou = await verificarZerado(item);
    return { baixado: r3(q), zerou };
  });
}

// Reposição feita direto no estoque -> sai da lista. Retorna { saiuDaLista }
export async function repor(itemId, qtd) {
  return db.transaction('rw', TABELAS, async () => {
    if (!(qtd > 0)) return { saiuDaLista: false };
    await addMov(itemId, qtd, 'reposicao');
    return { saiuDaLista: await tirarDaLista(itemId) };
  });
}

// Marca item da lista como comprado. Retorna { precisaCadastro } para item manual.
export async function comprar(entradaId) {
  const r = await comprarTx(entradaId);
  if (!r.precisaCadastro) await listaJogo(); // jogo: lista toda comprada
  return r;
}
async function comprarTx(entradaId) {
  return db.transaction('rw', TABELAS, async () => {
    const l = await db.lista.get(entradaId);
    if (!l || l.status !== 'pendente') return { precisaCadastro: false };
    if (!l.itemId || !(await db.itens.get(l.itemId))) return { precisaCadastro: true, entrada: l };
    await addMov(l.itemId, l.qtd, 'reposicao');
    await db.lista.update(l.id, { status: 'comprado', atualizadoEm: agora() });
    return { precisaCadastro: false };
  });
}

// Item manual comprado: cadastrar no estoque (sim) ou só tirar da lista (não).
const hojeLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
async function listaJogo() { try { const J = await import('./compras-jogo.js'); await J.registrarListaCompleta(hojeLocal()); } catch { /* o jogo não bloqueia a compra */ } }
export async function resolverManual(entradaId, cadastrar, opts = {}) { await resolverManualTx(entradaId, cadastrar, opts); if (cadastrar) await listaJogo(); }
async function resolverManualTx(entradaId, cadastrar, { categoriaId = null, subId = null, unidade } = {}) {
  return db.transaction('rw', TABELAS, async () => {
    const l = await db.lista.get(entradaId);
    if (!l) return;
    if (cadastrar) {
      const id = uid();
      await db.itens.add({
        id, nome: l.nome, marca: l.marca || '', categoriaId: categoriaId || l.categoriaId || null, subId: subId || (categoriaId ? null : l.subId) || null, locais: l.locais || [], conteudo: l.conteudo || null, unidade: unidade || l.unidade, qtdReposicaoPadrao: l.qtd,
        passoBaixa: 1, atualizadoEm: agora(), excluido: false
      });
      await addMov(id, l.qtd, 'reposicao');
      await db.lista.update(l.id, { status: 'comprado', itemId: id, atualizadoEm: agora() });
    } else {
      await db.lista.update(l.id, { excluido: true, atualizadoEm: agora() });
    }
  });
}

// Adiciona item manual. Se o nome bater com um item do estoque, vincula a ele.
export async function addManual(nome, qtd, unidade, precoEst = null, marca = '', categoriaId = null, subId = null) {
  nome = nome.trim();
  const existente = await db.itens.filter((i) => !i.excluido && i.nome.toLowerCase() === nome.toLowerCase()).first();
  if (existente) { const pend = await pendenteDoItem(existente.id); if (pend) { if ((marca || '').trim()) await db.lista.update(pend.id, { marca: marca.trim(), atualizadoEm: agora() }); return { duplicado: true, marcou: !!(marca || '').trim() }; } }
  await db.lista.add({
    id: uid(), itemId: existente?.id || null, nome: existente?.nome || nome, qtd,
    unidade: existente?.unidade || unidade || 'un', origem: 'manual', status: 'pendente', precoEst, marca: (marca || '').trim(), categoriaId: existente ? null : categoriaId, subId: existente ? null : subId,
    atualizadoEm: agora(), excluido: false
  });
  return { vinculado: !!existente };
}

export async function editarEntrada(id, campos) {
  await db.lista.update(id, { ...campos, atualizadoEm: agora() });
}

// Cria ou edita item. "saldo" informado gera movimento de ajuste pela diferença.
export async function salvarItem(dados) {
  return db.transaction('rw', TABELAS, async () => {
    const base = {
      nome: dados.nome.trim(), marca: (dados.marca || '').trim(), locais: dados.locais || [], conteudo: dados.conteudo && dados.conteudo.qtd > 0 ? dados.conteudo : null, categoriaId: dados.categoriaId || null, subId: dados.subId || null, unidade: dados.unidade.trim(),
      qtdReposicaoPadrao: dados.qtdReposicaoPadrao, passoBaixa: dados.passoBaixa,
      atualizadoEm: agora(), excluido: false
    };
    let id = dados.id;
    if (id) await db.itens.update(id, base);
    else { id = uid(); await db.itens.add({ id, ...base }); }
    const atual = await saldoDe(id);
    const dif = dados.saldo == null || isNaN(dados.saldo) ? 0 : r3(dados.saldo - atual); // sem saldo informado: não mexe
    if (dif !== 0 && !isNaN(dif)) await addMov(id, dif, 'ajuste');
    const item = await db.itens.get(id);
    if (dados.saldo > 0) await tirarDaLista(id);
    else await verificarZerado(item);
    // mantém nome/unidade da lista em dia
    const pend = await pendenteDoItem(id);
    if (pend) await db.lista.update(pend.id, { nome: item.nome, unidade: item.unidade, atualizadoEm: agora() });
    return id;
  });
}

export async function excluirItem(id) {
  return db.transaction('rw', TABELAS, async () => {
    await db.itens.update(id, { excluido: true, atualizadoEm: agora() });
    await tirarDaLista(id);
  });
}

// extra: { paiId, emoji, hue } (subcategoria = categoria com paiId)
export async function salvarCategoria(id, nome, extra = {}) {
  nome = nome.trim();
  const campos = { nome, atualizadoEm: agora() };
  for (const k of ['paiId', 'emoji', 'hue']) if (k in extra) campos[k] = extra[k];
  if (id) { await db.categorias.update(id, campos); return id; }
  const novo = uid(); await db.categorias.add({ id: novo, paiId: null, emoji: null, hue: null, ...campos, excluido: false }); return novo;
}

// Só exclui se não houver itens ativos na categoria.
export async function excluirCategoria(id) {
  const emUso = await db.itens.filter((i) => !i.excluido && (i.categoriaId === id || i.subId === id)).count();
  if (emUso) return { emUso };
  const subs = await db.categorias.filter((c) => !c.excluido && c.paiId === id).count();
  if (subs) return { emUso: 0, subs };
  await db.categorias.update(id, { excluido: true, atualizadoEm: agora() });
  return { emUso: 0 };
}

// Previsão de consumo (automática, pelas baixas já feitas): consumo médio por dia nos últimos 60 dias.
// Só mostra com 3+ baixas espalhadas por 3+ dias. Retorna { [itemId]: { porDia, dias } }.
export function previsoes(movs, saldos, agoraMs = Date.now()) {
  const desde = agoraMs - 60 * 864e5, por = {};
  for (const m of movs) {
    if (m.tipo !== 'baixa' || !(m.delta < 0)) continue;
    const t = Date.parse(m.data); if (!(t >= desde)) continue;
    const p = (por[m.itemId] ||= { soma: 0, n: 0, ini: t });
    p.soma += -m.delta; p.n++; if (t < p.ini) p.ini = t;
  }
  const out = {};
  for (const [id, p] of Object.entries(por)) {
    const dias = (agoraMs - p.ini) / 864e5;
    if (p.n < 3 || dias < 3) continue;
    const porDia = p.soma / dias, saldo = saldos[id] || 0;
    out[id] = { porDia, dias: saldo > 0 ? Math.floor(saldo / porDia) : 0 };
  }
  return out;
}
export const textoPrevisao = (p) => !p ? '' : p.dias <= 0 ? 'acaba hoje' : p.dias === 1 ? 'acaba em ~1 dia' : `acaba em ~${p.dias} dias`;

// Move itens para outra categoria/subcategoria
export async function moverItens(ids, categoriaId, subId = null) {
  for (const id of ids) await db.itens.update(id, { categoriaId: categoriaId || null, subId: subId || null, atualizadoEm: agora() });
}

// Categorias sugeridas (o usuário edita tudo antes de confirmar)
export const SUGERIDAS = [
  ['🍚', 'Mercearia', 40, ['Grãos e cereais', 'Massas', 'Farinhas', 'Óleos e azeites', 'Açúcar e adoçantes', 'Temperos e molhos', 'Enlatados e conservas']],
  ['🥬', 'Hortifrúti', 120, ['Frutas', 'Verduras', 'Legumes', 'Ovos']],
  ['🥩', 'Carnes e congelados', 0, ['Carne bovina', 'Frango', 'Peixes', 'Embutidos', 'Congelados prontos']],
  ['🧀', 'Laticínios e frios', 60, ['Leite', 'Iogurtes', 'Queijos', 'Manteiga e requeijão', 'Frios']],
  ['☕', 'Café da manhã e padaria', 20, ['Pães', 'Café', 'Cereais matinais', 'Geleias e pastas']],
  ['🥤', 'Bebidas', 200, ['Água', 'Sucos', 'Refrigerantes', 'Alcoólicas']],
  ['🍫', 'Lanches e doces', 320, ['Biscoitos', 'Chocolates', 'Snacks']],
  ['🧴', 'Limpeza', 175, ['Louça', 'Roupa', 'Banheiro e casa', 'Descartáveis']],
  ['🪥', 'Higiene pessoal', 280, ['Banho', 'Cabelo', 'Bucal', 'Papel higiênico', 'Desodorante']],
  ['🐶', 'Pet (Lua)', 90, ['Ração', 'Petiscos', 'Higiene', 'Remédios']],
  ['💊', 'Farmácia', 230, ['Uso contínuo', 'Primeiros socorros', 'Vitaminas']],
  ['🔧', 'Utilidades do lar', 145, ['Pilhas e lâmpadas', 'Papel-toalha e filmes', 'Outros']]
];
const nk = (t) => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// arvore: [{ emoji, nome, hue, subs: [nome] }] já filtrada/editada pelo usuário. Reaproveita nomes existentes.
export async function aplicarSugeridas(arvore) {
  const todas = await db.categorias.filter((c) => !c.excluido).toArray();
  let novasC = 0, novasS = 0;
  for (const c of arvore) {
    let top = todas.find((x) => !x.paiId && nk(x.nome) === nk(c.nome));
    let topId = top?.id;
    if (!top) { topId = await salvarCategoria(null, c.nome, { paiId: null, emoji: c.emoji || null, hue: c.hue ?? null }); novasC++; }
    else if (!top.emoji && c.emoji) await salvarCategoria(top.id, top.nome, { emoji: c.emoji, hue: top.hue ?? c.hue ?? null });
    for (const sn of c.subs) {
      if (!sn.trim()) continue;
      if (todas.some((x) => x.paiId === topId && nk(x.nome) === nk(sn))) continue;
      await salvarCategoria(null, sn, { paiId: topId }); novasS++;
    }
  }
  return { novasC, novasS };
}

// Ignora o histórico de consumo de um item até agora (usado para apagar testes). O saldo não muda.
export async function zerarHistoricoConsumo(itemId) { await db.itens.update(itemId, { consumoDesde: agora(), atualizadoEm: agora() }); }
export const filtrarConsumo = (movs, itens) => { const c = Object.fromEntries((itens || []).filter((i) => i.consumoDesde).map((i) => [i.id, i.consumoDesde])); return movs.filter((m) => !c[m.itemId] || (m.data || '') >= c[m.itemId]); };
