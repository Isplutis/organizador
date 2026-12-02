// Preços da lista de compras: sempre por unidade "cheia" (1 kg, 1 L, 1 un, 1 pct…), com histórico.
import { db, uid, agora } from '../db.js';
import { hojeStr } from './rotina-servico.js';

// g e ml viram kg e L; as demais unidades ficam como estão
export const base = (u) => u === 'g' ? { base: 'kg', fator: 1000 } : u === 'ml' ? { base: 'L', fator: 1000 } : { base: u || 'un', fator: 1 };
export const chave = (n) => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
// conteúdo da embalagem (ex.: 1 un = 170 g) → preço por kg/L
export const UN_CONT = ['g', 'kg', 'ml', 'L'];
export const fmtCont = (c) => (c && c.qtd > 0 ? `${String(c.qtd).replace('.', ',')} ${c.un}` : '');
export function porKg(valorPorUn, c) { if (!c || !(c.qtd > 0) || !(valorPorUn > 0)) return null; const q = c.un === 'g' || c.un === 'ml' ? c.qtd / 1000 : c.qtd; return { v: valorPorUn / q, base: c.un === 'g' || c.un === 'kg' ? 'kg' : 'L' }; }
export const fmtR = (n) => n == null || isNaN(n) ? '—' : 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function registrar({ itemId, nome, unidade, qtd, valor, data = hojeStr(), marca = '', local = '', conteudo = null }) {
  const b = base(unidade), qtdBase = qtd / b.fator;
  await db.precosMercado.add({ id: uid(), itemId: itemId || null, chave: chave(nome), nome: nome.trim(), marca: (marca || '').trim(), local: (local || '').trim(), conteudo: conteudo && conteudo.qtd > 0 ? conteudo : null, unidadeBase: b.base, valor,
    qtdBase, total: Math.round(qtdBase * valor * 100) / 100, data, atualizadoEm: agora(), excluido: false });
}
export async function excluir(id) { await db.precosMercado.update(id, { excluido: true, atualizadoEm: agora() }); }

// histórico de um produto (pelo item do estoque ou pelo nome)
export function historico(regs, { itemId, nome }) {
  const k = chave(nome);
  const h = regs.filter((r) => !r.excluido && ((itemId && r.itemId === itemId) || r.chave === k))
    .sort((a, b) => (a.data + a.atualizadoEm).localeCompare(b.data + b.atualizadoEm));
  if (!h.length) return null;
  const v = h.map((r) => r.valor);
  // comparação por marca: média e mínimo de cada uma
  const pm = {}, pk = {}; for (const r of h) { const m = r.marca || '—'; (pm[m] ||= []).push(r.valor); const k = porKg(r.valor, r.conteudo); if (k) (pk[m] ||= []).push(k); }
  const marcas = Object.entries(pm).map(([m, vs]) => ({ marca: m, n: vs.length, media: vs.reduce((a, b) => a + b, 0) / vs.length, min: Math.min(...vs), ult: vs[vs.length - 1], kg: pk[m] ? { v: pk[m].reduce((a, x) => a + x.v, 0) / pk[m].length, base: pk[m][0].base } : null })).sort((a, b) => (a.kg && b.kg ? a.kg.v - b.kg.v : a.media - b.media));
  return { marcas, regs: h, ult: v[v.length - 1], min: Math.min(...v), max: Math.max(...v), media: v.reduce((a, b) => a + b, 0) / v.length, base: h[h.length - 1].unidadeBase };
}
