// Datas de Finanças (o cálculo mora no Reconstrução desde a v2.55.0). Só contas puras, testadas em testes/regras.mjs.
const addMes = (m, n) => { const t = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const diaSeguro = (m, dia) => `${m}-${String(Math.min(Math.max(1, +dia || 1), new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate())).padStart(2, '0')}`;
export function vencimentoDe(cartao, fatura) { const f = cartao.fechamento || 1, v = cartao.vencimento || 10; return diaSeguro(v > f ? fatura : addMes(fatura, 1), v); }

// dias com gasto em dia (jogo): os das telas antigas mais os que o Reconstrução manda. Compra parcelada antiga conta só no dia da compra; funciona com o cofre fechado
export function diasComLanc(lancs, finJogo = null) {
  const pri = {}; for (const l of lancs) if (l.grupoId && l.data && (!pri[l.grupoId] || l.data < pri[l.grupoId])) pri[l.grupoId] = l.data;
  return [...new Set([...lancs.filter((l) => !l.excluido && l.data && (!l.grupoId || l.data === pri[l.grupoId])).map((l) => l.data), ...(finJogo?.lanc || [])])].sort();
}
