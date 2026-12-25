// Contas de Finanças (v2.51.0): ritmo, tetos, agenda, faturas, plano do ano e gasto sem controle.
// Só contas puras, sem banco nem tela (testes/regras.mjs importa este arquivo).
export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const soma = (a) => a.reduce((x, y) => x + y, 0);
// "1.500" é mil e quinhentos; "12,5" e "12.50" são doze e cinquenta. Qualquer outra coisa é NaN.
export function lerValor(txt) {
  let s = String(txt ?? '').replace(/R\$|\s/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(s) && +s <= 1e7 ? +s : NaN;
}
export const mesDe = (s) => String(s || '').slice(0, 7);
export const addMes = (m, n) => { const t = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
export const difMes = (a, b) => (+a.slice(0, 4) - +b.slice(0, 4)) * 12 + +a.slice(5, 7) - +b.slice(5, 7);
export const diasNoMes = (m) => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
export const diaSeguro = (m, dia) => `${m}-${String(Math.min(Math.max(1, +dia || 1), diasNoMes(m))).padStart(2, '0')}`;

// ---------- cartão: em qual fatura cai uma compra e quando ela vence ----------
// Compra até o dia anterior ao fechamento → fatura que fecha neste mês; no dia do fechamento ou depois → próxima.
export function faturaDe(cartao, data) { return +data.slice(8, 10) >= (cartao.fechamento || 1) ? addMes(mesDe(data), 1) : mesDe(data); }
export function vencimentoDe(cartao, fatura) { const f = cartao.fechamento || 1, v = cartao.vencimento || 10; return diaSeguro(v > f ? fatura : addMes(fatura, 1), v); }

// ---------- agenda: contas e gastos futuros (fFixas) ----------
// periodo: 'unica' | 'mensal' | 'semestral' | 'anual' · inicio e fim em 'AAAA-MM' (cadastro antigo não tem inicio: vale sempre)
export function noMes(f, mes) {
  if (f.inicio && mes < f.inicio) return false;
  if (f.fim && mes > f.fim) return false;
  if (f.periodo === 'unica') return mes === f.inicio;
  if (f.periodo === 'semestral') return !!f.inicio && difMes(mes, f.inicio) % 6 === 0;
  if (f.periodo === 'anual') return +mes.slice(5, 7) === +(f.inicio ? f.inicio.slice(5, 7) : f.mesAnual || 1);
  return true;
}
// marca de pago com id fixo: dois aparelhos (ou dois toques) nunca viram dois pagamentos
export const idPago = (id, mes) => `pg|${id}|${mes}`;
export const foiPago = (id, mes, lancs) => lancs.some((l) => !l.excluido && l.id === idPago(id, mes));

// ---------- quanto um lançamento pesa no dia a dia ----------
// compra parcelada conta pelo total no mês da compra; conta da agenda não pesa; estorno no cartão devolve
export function valorNovo(l) {
  const v = l.valorBRL ?? l.valor;
  if (l.excluido || l._bloq || l.fixaId) return 0;
  if (l.tipo === 'rec') return l.cartaoId ? -v : 0;
  if (l.tipo !== 'desp') return 0;
  const p = l.parcela || l.parcBanco;
  if (!p) return v;
  return p.n > 1 ? 0 : p.totalValor || r2(v * p.total);
}

// dias em que algo foi lançado (jogo). Compra parcelada conta só no dia da compra; funciona com o cofre fechado (data e grupoId ficam em claro)
export function diasComLanc(lancs) {
  const pri = {}; for (const l of lancs) if (l.grupoId && l.data && (!pri[l.grupoId] || l.data < pri[l.grupoId])) pri[l.grupoId] = l.data;
  return [...new Set(lancs.filter((l) => !l.excluido && l.data && (!l.grupoId || l.data === pri[l.grupoId])).map((l) => l.data))].sort();
}

// ---------- ritmo: o mesmo padrão de Metas e Água (estado, onde deveria estar hoje e a diferença) ----------
export function ritmo(gasto, teto, frac) {
  const esp = teto * frac;
  if (gasto > teto + 0.004) return { k: 'r', n: teto ? 'Estourou' : 'Fora do teto', esp };
  if (!teto) return { k: 'z', n: 'Sem teto', esp };
  return gasto > esp + 0.004 ? { k: 'r', n: 'Acima do ritmo', esp } : { k: '', n: 'No ritmo', esp };
}

// parte "sem controle" de cada gasto: tudo, se foi por impulso; senão, só o que passou do teto da categoria
export function semControle(gastos, tetoDe) {
  const ja = {}, out = {};
  for (const x of [...gastos].sort((a, b) => a.data.localeCompare(b.data) || String(a.id).localeCompare(String(b.id)))) {
    const antes = ja[x.categoriaId] || 0; ja[x.categoriaId] = antes + x.v;
    out[x.id] = x.v <= 0 ? 0 : r2(x.imp ? x.v : Math.min(x.v, Math.max(0, ja[x.categoriaId] - Math.max(antes, tetoDe(x.categoriaId)))));
  }
  return out;
}

export const GRUPOS = ['mercado', 'transporte', 'lua', 'saude', 'alimentacao', 'compras', 'lazer'];
const VAZIO = { renda: 0, casa: 0, bolsa: 0, gl: 0, certo: false, credito: false, tetos: {}, fat: {} };

// D: { categorias, lancs, fixas, cartoes, caixinhas, planos } (como estão no banco) · hoje: 'AAAA-MM-DD'
export function criarFin(D, hoje) {
  const vivo = (x) => !x.excluido && !x._bloq, mesHoje = mesDe(hoje);
  const catPor = Object.fromEntries((D.categorias || []).map((c) => [c.id, c]));
  const cats = (D.categorias || []).filter((c) => vivo(c) && c.tipo !== 'rec' && GRUPOS.includes(c.paiId)).sort((a, b) => GRUPOS.indexOf(a.paiId) - GRUPOS.indexOf(b.paiId) || (a.ordem ?? 99) - (b.ordem ?? 99) || String(a.nome).localeCompare(String(b.nome)));
  // categoria que saiu ou não existe mais: o gasto continua contando, em "Lazer e outros"
  const grupoDe = (id) => { const g = catPor[id]?.paiId || id; return GRUPOS.includes(g) ? g : 'lazer'; };
  const ordemC = Object.fromEntries((D.contas || []).map((c) => [c.id, c.ordem ?? 9]));
  const lancs = (D.lancs || []).filter(vivo), fixas = (D.fixas || []).filter((f) => vivo(f) && f.tipo !== 'rec'), daConta = (a, b) => (ordemC[a.contaId] ?? 9) - (ordemC[b.contaId] ?? 9), cartoes = (D.cartoes || []).filter(vivo).sort(daConta), caixinhas = (D.caixinhas || []).filter(vivo).sort(daConta);
  const pagos = new Set(lancs.map((l) => l.id).filter((id) => String(id).startsWith('pg|')));
  const guardado = r2(soma(caixinhas.map((x) => +x.saldoInicial || 0)));

  // ---------- plano de cada mês (fPlanos 'mes|AAAA-MM'); sem plano, vale o do último mês planejado antes dele ----------
  const P = Object.fromEntries((D.planos || []).filter((p) => vivo(p) && /^mes\|/.test(p.id)).map((p) => [p.id.slice(4), p])), chaves = Object.keys(P).sort();
  const cfg = (D.planos || []).find((p) => vivo(p) && p.id === 'cfg|fin') || {}, meta = +cfg.meta || 0;
  function planoDe(mes) {
    if (P[mes]) return { ...VAZIO, ...P[mes] };
    const k = chaves.filter((x) => x < mes).pop();
    return k ? { ...VAZIO, ...P[k], certo: false, credito: false, fat: {}, herdado: k } : { ...VAZIO, vazio: true };
  }
  const tetosDe = (mes) => { const t = planoDe(mes).tetos || {}; return (id) => +t[id] || 0; };
  const tetoMes = (mes) => { const t = tetosDe(mes); return r2(soma(cats.map((c) => t(c.id)))); };

  const memG = {};
  const gastos = (mes) => (memG[mes] ||= lancs.filter((l) => mesDe(l.data) === mes).map((l) => ({ ...l, v: valorNovo(l) })).filter((l) => l.v !== 0));
  const totalGasto = (mes) => r2(soma(gastos(mes).map((l) => l.v)));
  const entradas = (mes) => lancs.filter((l) => l.tipo === 'rec' && !l.cartaoId && !l.caixinhaId && l.data && mesDe(l.data) === mes);
  const TIPO_ENT = { 'n-salario': 'sal', 'n-bolsa': 'bol' }, recebido = (mes, k) => { const e = entradas(mes).filter((l) => (TIPO_ENT[l.categoriaId] || 'out') === k); return { n: e.length, v: r2(soma(e.map((l) => l.valorBRL ?? l.valor))) }; };
  const sem = (mes) => semControle(gastos(mes), tetosDe(mes));

  // ---------- grupos e categorias do mês ----------
  const frac = (mes) => (mes < mesHoje ? 1 : mes > mesHoje ? 0 : +hoje.slice(8, 10) / diasNoMes(mes));
  function grupos(mes) {
    const t = tetosDe(mes), G = gastos(mes), f = frac(mes);
    return GRUPOS.map((g) => {
      const itens = cats.filter((c) => c.paiId === g).map((c) => ({ id: c.id, nome: c.nome, teto: t(c.id), gasto: r2(soma(G.filter((l) => l.categoriaId === c.id).map((l) => l.v))) }));
      const gasto = r2(soma(G.filter((l) => grupoDe(l.categoriaId) === g).map((l) => l.v))), teto = r2(soma(itens.map((c) => c.teto)));
      const solto = r2(gasto - soma(itens.map((c) => c.gasto))); if (Math.abs(solto) > 0.004) itens.push({ id: '', nome: 'Categoria apagada', teto: 0, gasto: solto });
      return { id: g, itens, gasto, teto, rit: ritmo(gasto, teto, f) };
    });
  }

  // ---------- faturas: o que já estava nela + assinaturas do cartão + compras lançadas aqui ----------
  function fatura(mes, k) {
    const cai = (fat) => mesDe(vencimentoDe(k, fat)) === mes;
    const itens = soma(fixas.filter((f) => f.cartaoId === k.id).map((f) => soma([0, -1, -2].map((n) => addMes(mes, n)).filter((m) => noMes(f, m) && cai(faturaDe(k, diaSeguro(m, f.dia)))).map(() => +f.valor || 0))));
    const novas = soma(lancs.filter((l) => l.cartaoId === k.id && !l.fixaId && l.fatura && cai(l.fatura)).map((l) => (l.tipo === 'rec' ? -1 : 1) * (l.valorBRL ?? l.valor)));
    const base = +planoDe(mes).fat?.[k.id] || 0;
    return { base: r2(base), itens: r2(itens), novas: r2(novas), total: r2(base + itens + novas), venc: diaSeguro(mes, k.vencimento || 10) };
  }

  // ---------- o que vem aí ----------
  function agenda(mes) {
    const r = fixas.filter((f) => noMes(f, mes)).map((f) => {
      const venc = diaSeguro(mes, f.dia), k = f.cartaoId && cartoes.find((x) => x.id === f.cartaoId);
      return { id: f.id, item: f, nome: f.nome, valor: r2(f.valor), venc, naFatura: k ? mesDe(vencimentoDe(k, faturaDe(k, venc))) : null, pago: pagos.has(idPago(f.id, mes)) };
    });
    for (const k of cartoes) {
      const id = 'fat-' + k.id, pg = lancs.find((l) => l.id === idPago(id, mes)), f = fatura(mes, k), valor = pg ? r2(pg.valor) : f.total;
      if (valor > 0) r.push({ id, auto: true, cartaoId: k.id, nome: 'Fatura ' + k.nome, valor, venc: f.venc, naFatura: null, pago: !!pg });
    }
    return r.sort((a, b) => a.venc.localeCompare(b.venc) || String(a.nome).localeCompare(String(b.nome)));
  }
  const totalAgenda = (mes) => { const L = agenda(mes).filter((x) => !x.naFatura); return { total: r2(soma(L.map((x) => x.valor))), pago: r2(soma(L.filter((x) => x.pago).map((x) => x.valor))) }; };

  // ---------- plano do ano ----------
  // base: { m, valor } = quanto havia guardado no começo do mês m. Sem base salva, parte do saldo de hoje.
  const memA = {};
  function plano(ano) {
    if (memA[ano]) return memA[ano];
    const b = (D.planos || []).find((p) => vivo(p) && p.id === 'base|' + ano), base = b?.m ? { m: b.m, valor: +b.valor || 0 } : ano > hoje.slice(0, 4) ? { m: ano + '-01', valor: plano(String(+ano - 1)).meses[11].total ?? guardado, auto: true } : { m: ano === hoje.slice(0, 4) ? mesHoje : ano + '-12', valor: guardado, auto: true };
    let extraAnt = 0, total = base.valor, dela = 0;
    const meses = Array.from({ length: 12 }, (_, i) => {
      const m = `${ano}-${String(i + 1).padStart(2, '0')}`, pl = planoDe(m), sal = recebido(m, 'sal'), out = recebido(m, 'out'), bol = recebido(m, 'bol');
      const renda = r2((sal.n ? sal.v : +pl.renda || 0) + out.v), bolsa = bol.n ? bol.v : +pl.bolsa || 0, gl = +pl.gl || 0;
      const doGrupo = (g) => soma(fixas.filter((f) => !f.cartaoId && noMes(f, m) && (f.grupo || 'casa') === g).map((f) => +f.valor || 0));
      const casa = r2(Math.max(+pl.casa || 0, doGrupo('casa'))), fixo = r2(doGrupo('fixo')), extra = r2(doGrupo('avulso'));
      const F = cartoes.map((k) => fatura(m, k)), fat = r2(soma(F.map((f) => f.base + f.itens))), novas = soma(F.map((f) => f.novas));
      const real = totalGasto(m), teto = tetoMes(m), dia = m < mesHoje ? real || teto : Math.max(teto, real); // mês fechado: vale o que foi gasto
      const credito = soma(gastos(m).filter((l) => l.cartaoId).map((l) => l.v)); // compras deste mês no crédito: pesam no dia a dia, mas só saem do bolso na fatura
      const ajuda = r2(Math.max(0, gl - bolsa)), junta = r2(Math.max(0, bolsa - gl));
      const sai = r2(casa + fixo + extra + fat + novas + extraAnt + dia + ajuda), sobra = r2(renda - sai);
      const combinado = pl.credito ? r2(Math.max(0, sai - dia + teto - renda)) : 0; // quanto o mês pode usar do crédito para fechar; estourar o teto não aumenta isso
      const ainda = pl.credito && m >= mesHoje ? Math.max(0, combinado - credito) : 0; // parte do combinado ainda não usada: entra na fatura seguinte
      const guarda = r2(sobra + credito + ainda + junta), paga = r2(novas + extraAnt);
      extraAnt = ainda;
      const conta = m >= base.m && !pl.vazio; if (conta) { total = r2(total + guarda); dela = r2(dela + junta); }
      return { m, certo: !!pl.certo, herdado: pl.herdado || null, vazio: !!pl.vazio, renda, prevista: +pl.renda || 0, casa, fixo, extra, fat, credAnt: paga, dia, teto, ajuda, junta, sai, sobra, combinado, guarda, mostra: pl.credito && sobra < 0 ? r2(sobra + junta) : guarda, total: conta ? total : null, dela, sal, bol, out };
    });
    return (memA[ano] = { ano, base, meses, bate: meta ? meses.find((x) => x.total != null && x.total >= meta)?.m || null : null });
  }
  const mesPlano = (m) => plano(m.slice(0, 4)).meses[+m.slice(5, 7) - 1];

  // reserva: onde o guardado deveria estar hoje (o que se guarda no mês entra aos poucos)
  function reserva() {
    const x = mesPlano(mesHoje); if (x.total == null) return { guardado, meta, esp: null, dif: 0, fim: null };
    const ini = r2(x.total - x.guarda), esp = r2(ini + x.guarda * frac(mesHoje));
    return { guardado, meta, esp, dif: r2(guardado - esp), fim: x.total };
  }
  return { hoje, mesHoje, cfg, cats, catPor, grupoDe, cartoes, caixinhas, fixas, lancs, guardado, meta, planoDe, tetosDe, tetoMes, gastos, totalGasto, entradas, recebido, sem, frac, grupos, fatura, agenda, totalAgenda, plano, mesPlano, reserva, temPlano: chaves.length > 0 };
}

// ---------- jogo: só recebe sim/não e datas, nunca valores ----------
// devolve o novo 'finJogo'. Avalia o mês atual e o anterior (antes, o último dia de cada mês nunca era avaliado).
export function resumoJogo(fin, ant = {}) {
  const r = { ...ant, dias: { ...ant.dias }, meses: { ...ant.meses }, estouro: { ...ant.estouro }, saude70: { ...ant.saude70 }, metasMes: { ...ant.metasMes }, faturas: { ...ant.faturas } };
  const { hoje, mesHoje } = fin, prev = addMes(mesHoje, -1);
  for (const m of [prev, mesHoje]) {
    for (const k of fin.cartoes) { const l = fin.lancs.find((x) => x.id === idPago('fat-' + k.id, m)), ch = k.id + '|' + m; if (l && l.data <= fin.fatura(m, k).venc) r.faturas[ch] = l.data; else delete r.faturas[ch]; }
    const lim = fin.tetoMes(m), pl = fin.planoDe(m); if (!lim || (pl.herdado && m < mesHoje)) continue; // sem plano próprio não há o que julgar
    const G = fin.gastos(m), dias = diasNoMes(m); let acum = 0;
    for (let d = 1; d <= dias; d++) {
      const s = diaSeguro(m, d); if (s >= hoje) break;
      const g = soma(G.filter((l) => l.data === s).map((l) => l.v)), porDia = Math.max(0, (lim - acum) / (dias - d + 1)); acum += g;
      r.dias[s] = g <= porDia + 0.004;
    }
    r.estouro[m] = fin.grupos(m).some((g) => g.gasto > g.teto + 0.004);
    if (m === prev && G.length) {
      const x = fin.mesPlano(m), cred = soma(G.filter((l) => l.cartaoId).map((l) => l.v)), s = fin.sem(m), t = fin.totalGasto(m);
      r.meses[m] = t <= lim + 0.004 && !r.estouro[m] && cred <= x.combinado + 0.004;
      r.saude70[m] = t > 0 && soma(Object.values(s)) <= t * 0.1 + 0.004;
      const em = fin.caixinhas.map((c) => c.saldoEm || '').sort()[0] || '';
      if (!r.metasMes[m] && em >= mesHoje + '-01' && +hoje.slice(8, 10) <= 10 && x.total != null) r.metasMes[m] = fin.guardado >= x.total - 1;
    }
  }
  return r;
}

// ---------- arquivo do plano (os valores não ficam no código, que é público) ----------
const MES = /^20\d\d-(0[1-9]|1[0-2])$/, ID = /^[\w-]{1,40}$/, num = (v, max = 1e7) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
export function lerArquivoPlano(txt) {
  let j; try { j = JSON.parse(txt); } catch { throw new Error('Este arquivo não é um plano (JSON inválido)'); }
  const ruim = (o) => { throw new Error('Plano com erro em ' + o); };
  if (!j || j.tipo !== 'plano-financas' || j.v !== 1) throw new Error('Este arquivo não é um plano de Finanças');
  const obj = (o) => o && typeof o === 'object' && !Array.isArray(o), valores = (o, onde) => { if (!obj(o)) ruim(onde); for (const [k, v] of Object.entries(o)) if (!ID.test(k) || !num(v)) ruim(onde + ' › ' + k); return { ...o }; };
  const r = { cartoes: [], caixinhas: [], itens: [], meses: {}, base: null, meta: null };
  for (const k of j.cartoes || []) { if (!ID.test(k.id) || ![k.fechamento, k.vencimento].every((d) => Number.isInteger(d) && d >= 1 && d <= 31)) ruim('cartões'); r.cartoes.push({ id: k.id, fechamento: k.fechamento, vencimento: k.vencimento }); }
  for (const x of j.caixinhas || []) { if (!ID.test(x.contaId) || !num(x.saldo) || !String(x.nome || '').trim()) ruim('caixinhas'); r.caixinhas.push({ contaId: x.contaId, nome: String(x.nome).trim().slice(0, 40), saldo: r2(x.saldo) }); }
  for (const f of j.itens || []) {
    const ok = ID.test(f.id) && String(f.nome || '').trim() && num(f.valor) && f.valor > 0 && Number.isInteger(f.dia) && f.dia >= 1 && f.dia <= 31 && ['unica', 'mensal', 'semestral', 'anual'].includes(f.periodo) && MES.test(f.inicio) && (f.fim == null || (MES.test(f.fim) && f.fim >= f.inicio)) && ['casa', 'fixo', 'avulso'].includes(f.grupo) && (f.cartaoId == null || ID.test(f.cartaoId));
    if (!ok) ruim('gastos futuros › ' + String(f?.nome || f?.id || '?').slice(0, 40));
    r.itens.push({ id: f.id, nome: String(f.nome).trim().slice(0, 60), valor: r2(f.valor), dia: f.dia, periodo: f.periodo, inicio: f.inicio, fim: f.fim ?? null, grupo: f.grupo, cartaoId: f.cartaoId ?? null });
  }
  if (!obj(j.meses) || !Object.keys(j.meses).length) ruim('meses');
  for (const [m, p] of Object.entries(j.meses)) {
    if (!MES.test(m) || !obj(p) || ![p.renda, p.casa, p.bolsa ?? 0, p.gl ?? 0].every((v) => num(v))) ruim('mês ' + m);
    r.meses[m] = { renda: p.renda, casa: p.casa, bolsa: p.bolsa ?? 0, gl: p.gl ?? 0, certo: p.certo === true, credito: p.credito === true, tetos: valores(p.tetos || {}, m + ' › tetos'), fat: valores(p.fat || {}, m + ' › faturas') };
  }
  if (j.base != null) { if (!MES.test(j.base.m) || !num(j.base.valor)) ruim('ponto de partida'); r.base = { m: j.base.m, valor: r2(j.base.valor) }; }
  if (j.meta != null) { if (!num(j.meta)) ruim('meta da reserva'); r.meta = j.meta; }
  return r;
}
