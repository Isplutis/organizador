// Finanças 2027 (v2.49.0): teto do cartão, essencial × supérfluo e plano do ano. Só contas puras, sem banco (testes/regras.mjs importa este arquivo).
// Teto = compras NOVAS no crédito no mês. Contas fixas e parcelas de compras antigas ficam fora; compra parcelada conta pelo total no mês da compra.
const r2 = (x) => Math.round(x * 100) / 100;
export const idAno = (mes) => 'ano|' + mes.slice(0, 4);

// quanto um lançamento pesa no dia a dia do mês (0 = não conta; estorno no cartão devolve)
export function valorNovo(l) {
  const v = l.valorBRL ?? l.valor;
  if (l.excluido || l.fixaId) return 0;
  if (l.tipo === 'rec') return l.cartaoId ? -v : 0;
  if (l.tipo !== 'desp') return 0;
  const p = l.parcela || l.parcBanco; // parcBanco: parcela que veio do banco como lançamento avulso
  if (!p) return v;
  return p.n > 1 ? 0 : p.totalValor || r2(v * p.total);
}
export const usoCartao = (lancs) => r2(lancs.filter((l) => l.cartaoId).reduce((a, l) => a + valorNovo(l), 0));
// teto 0 = nenhuma compra no cartão: qualquer valor já passou
export function nivelTeto(uso, teto) {
  const pct = teto > 0 ? Math.floor(uso / teto * 100 + 1e-9) : uso > 0 ? Infinity : 0;
  const [cls, txt] = uso > teto + 0.004 ? ['neg', 'passou do teto'] : pct >= 90 ? ['neg', 'passou de 90%'] : pct >= 70 ? ['alerta', 'passou de 70%'] : ['ok', 'dentro do teto'];
  return { pct, cls, txt, larg: Math.max(0, Math.min(100, pct)) };
}
// compras de antes (ou parcelas) cujas faturas vencem no mês; o que é compra nova do próprio mês já conta no dia a dia.
// Vale também para compras de antes do início dos registros, como na tela de Faturas: a conta chega do mesmo jeito.
export function faturasAntigas(lancs, cartoes, mes, vencimentoDe) {
  const K = Object.fromEntries(cartoes.filter((k) => !k.excluido).map((k) => [k.id, k]));
  return r2(lancs.reduce((a, l) => {
    const k = K[l.cartaoId];
    if (!k || l.excluido || l.fixaId || l.tipo === 'transf' || !l.fatura || vencimentoDe(k, l.fatura).slice(0, 7) !== mes) return a;
    if (l.data.slice(0, 7) === mes && valorNovo(l) !== 0) return a;
    return a + (l.tipo === 'rec' ? -1 : 1) * (l.valorBRL ?? l.valor);
  }, 0));
}
// plano do mês + o que vem do Plano do ano. Sem teto cadastrado para o mês, a conta continua a de antes.
export function planoDoMes(planos, mes, idMes, faturasAuto) {
  const m = planos.find((p) => p.id === idMes) || null, ano = planos.find((p) => p.id === idAno(mes)), teto = ano?.teto?.[mes];
  if (teto == null) return m;
  return { ...(m || { guardar: ano.aporte?.[mes] || 0 }), teto, faturas: m?.faturas ?? faturasAuto };
}
// limite do mês e o peso de cada lançamento
export function contaDoMes(renda, fixas, plano) {
  const guardar = +plano?.guardar || 0;
  if (plano?.teto == null) return { lim: r2(renda - fixas - guardar), v: (l) => (l.tipo === 'desp' && !l.fixaId ? l.valorBRL ?? l.valor : 0) };
  return { lim: r2(renda - fixas - guardar - (+plano.faturas || 0) + plano.teto), v: valorNovo };
}

// essencial (e) × supérfluo (s): o gasto manda; depois a categoria; depois o padrão
const SUP = new Set(['alimentacao', 'lazer', 'assinaturas', 'compras', 'outros-d']);
export const tipoCat = (c) => c?.ess || (!c || SUP.has(c.id) || /\bfora\b|delivery|restaurante|lazer|assinatura|^compras|^outros|presente|viage/i.test(c.nome || '') ? 's' : 'e');
export const tipoDe = (l, topo) => l.ess || tipoCat(topo(l.categoriaId));
export const gastosNovos = (lancs) => lancs.filter((l) => l.tipo === 'desp' && valorNovo(l) > 0);
export function dividir(lancs, topo) {
  const t = { e: 0, s: 0 };
  for (const l of gastosNovos(lancs)) t[tipoDe(l, topo)] += valorNovo(l);
  const total = t.e + t.s;
  return { e: r2(t.e), s: r2(t.s), total: r2(total), pct: total ? Math.round(t.s / total * 100) : 0 };
}

// combinado da semana: 10% abaixo da semana que passou, sem passar do que resta no teto
export function sugerirCombinado(superfluo, livreTeto, diasRestantes) {
  const lim = livreTeto == null ? Infinity : Math.max(0, livreTeto) / Math.max(1, diasRestantes) * 7;
  return Math.max(0, Math.floor(Math.min(superfluo * 0.9, lim) / 10) * 10);
}
// total guardado mês a mês: o que há hoje + o que falta aportar neste mês + os próximos aportes
export function projetar(ano, aporte, guardado, mesAtual, jaGuardouNoMes = 0) {
  let tot = guardado;
  return Array.from({ length: 12 }, (_, i) => {
    const m = ano + '-' + String(i + 1).padStart(2, '0'), ap = +aporte?.[m] || 0;
    if (m < mesAtual) return { m, ap, total: null };
    tot += m === mesAtual ? Math.max(0, ap - Math.max(0, jaGuardouNoMes)) : ap;
    return { m, ap, total: r2(tot) };
  });
}
