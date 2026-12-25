// Banco (v2.52.0): o que o banco mostra e ainda não está no app, faturas fechadas e saldo da caixinha.
// O banco confere, não lança: nada daqui grava. Só contas puras (testes/regras.mjs importa este arquivo).
import { r2, soma, mesDe, addMes, diaSeguro, noMes } from './fin-conta.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5, igual = (a, b) => Math.abs(a - b) < 0.021; // 2 centavos: arredondamento de parcela
const palavras = (s) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 3);
const RE_PARC = /[\s-]*(?:parcela\s*)?(\d{1,2})\/(\d{1,2})$/i;
// "Compra no débito|PADARIA X" e "Pix enviado Padaria X" → "Padaria X"
export const nomeDe = (s) => String(s || '').split('|').pop().replace(/^(pix enviado|pagamento com pix|pagamento efetuado|compra no d[eé]bito|transfer[eê]ncia enviada( pelo pix)?)\s+(?=\S)/i, '').replace(/^[\d•*.\-/ ]{8,}/, '').replace(RE_PARC, '').trim().slice(0, 60); // tira também o CPF que alguns Pix trazem na frente do nome
export const padraoDe = (s) => norm(nomeDe(s)).replace(/[^a-z0-9]+/g, ' ').trim();

// ---------- de quem é cada conta do banco ----------
// itens: resposta de /pluggy/contas · devolve { idDaConta: { onde: 'k:<cartão>' | 'c:<conta>', conta, credito } } e os bancos que não foram reconhecidos
export const contaDoApp = (it) => { const t = norm([it.banco, ...(it.contas || []).flatMap((c) => [c.nome, c.apelido])].join(' ')); return /mercado ?pago/.test(t) ? 'c-mp' : /nubank|nu pagamentos|\bcroma\b/.test(t) ? 'c-nubank' : null; };
export function mapear(itens, cartoes) {
  const mapa = {}, fora = [];
  for (const it of itens || []) {
    if (!it.contas?.length) continue;
    const conta = contaDoApp(it), k = cartoes.find((x) => x.contaId === conta); if (!conta) { fora.push(it.contas[0].nome || it.banco || '?'); continue; }
    for (const c of it.contas) { const credito = c.tipo === 'CREDIT'; if (!credito || k) mapa[c.id] = { onde: credito ? 'k:' + k.id : 'c:' + conta, conta, credito }; }
  }
  return { mapa, fora };
}

// ---------- o que é gasto ----------
// 'gasto' | 'estorno' | 'fatura' (pagamento do cartão) | null (dinheiro seu mudando de lugar, entrada, rendimento)
export function tipoDe(t, credito) {
  const d = norm(t.descricao), c = norm(t.categoria);
  const fatura = /credit card payment/.test(c) || /pagamento (de |da )?(fatura|cartao)|pagamento recebido/.test(d);
  if (credito) return t.tipo === 'CREDIT' ? (fatura ? null : 'estorno') : 'gasto';
  if (t.tipo !== 'DEBIT') return null;
  if (fatura) return 'fatura';
  if (/\b[rc]db\b|cofrinho|caixinha|dinheiro (reservado|retirado|guardado|resgatado)/.test(d) || /investment/.test(c) || (/same person/.test(c) && !/saque/.test(d))) return null;
  return 'gasto';
}

// categoria do banco → categoria do app. Primeiro vale o que você escolheu da última vez para o mesmo nome.
const SUGERE = [[/padaria|panific/, 'n-padaria'], [/acougue|casa de carnes/, 'mercado--2'], [/groceries/, 'mercado--0'], [/taxi|ride-hailing/, 'transporte--0'], [/bus ticket/, 'transporte--2'], [/pharmacy/, 'saude--0'],
  [/food delivery/, 'alimentacao--1'], [/eating out/, 'alimentacao--0'], [/clothing/, 'compras--0'], [/houseware/, 'compras--2'], [/mercado ?livre|ebazar|amazon|shopee|online shopping/, 'n-online']];
function categoria(t, fin) {
  const p = padraoDe(t.descricao), u = fin.lancs.filter((l) => l.banco && l.banco.p === p && l.categoriaId).sort((a, b) => b.data.localeCompare(a.data))[0], existe = (id) => (fin.cats.some((c) => c.id === id) ? id : '');
  return (u && existe(u.categoriaId)) || existe(SUGERE.find(([re]) => re.test(norm(t.descricao + ' ' + t.categoria)))?.[1]) || '';
}

// ---------- conferência ----------
// tx: transações do servidor · ign: [{ conta: onde, data, valor }] · sempre: nomes (padraoDe) que nunca são gasto
// devolve o que está no banco e não está no app, do mais novo para o mais antigo
export function conferir({ tx, mapa, fin, ign = [], sempre = [], desde }) {
  // o seu nome aparece nas transferências entre contas suas: Pix para "seu nome + empresa" também não é gasto
  const eu = [...new Set((tx || []).filter((t) => /same person/.test(norm(t.categoria))).map((t) => padraoDe(t.descricao)).filter((p) => p.split(' ').length > 2))];
  const L = [], nunca = new Set(sempre), parc = (t) => t.parcela || (([, n, total] = []) => (total > 1 ? { n: +n, total: +total } : null))(RE_PARC.exec(t.descricao || '') || undefined);
  for (const t of tx || []) {
    const m = mapa[t.conta]; if (!m || !(t.data >= desde) || t.data > fin.hoje) continue; // parcelas futuras vêm com data futura
    const tipo = tipoDe(t, m.credito), v = r2(Math.abs(t.valor)), pa = m.credito ? parc(t) : null;
    if (!tipo || !v || pa?.n > 1) continue; // da segunda parcela em diante, a compra já foi contada
    const p = padraoDe(t.descricao); if (nunca.has(p) || (!m.credito && eu.some((n) => p.startsWith(n)))) continue;
    L.push({ id: t.id, tipo, ...m, data: t.data, v, parcelas: pa?.total || 1, total: pa ? r2(pa.totalValor || v * pa.total) : v, nome: nomeDe(t.descricao), p, t });
  }
  // o que já explica um movimento, cada um uma vez só: lançamentos, ignorados, contas pagas e assinaturas do cartão
  const O = [];
  for (const l of fin.lancs) {
    if (l.tipo === 'pg') { O.push({ data: l.data, ok: (x) => x.tipo !== 'estorno' && !x.credito && igual(x.v, l.valor) }); continue; }
    const est = l.tipo === 'rec' && l.cartaoId; if ((l.tipo !== 'desp' && !est) || l.parcela?.n > 1) continue;
    const onde = l.cartaoId ? 'k:' + l.cartaoId : 'c:' + l.contaId, b = l.banco, v = b?.v ?? l.valorBRL ?? l.valor;
    O.push({ data: b?.d || l.data, ok: (x) => x.onde === (b?.o || onde) && (x.tipo === 'estorno') === !!est && igual(x.v, v) });
  }
  for (const i of ign) O.push({ data: i.data, ok: (x) => x.onde === i.conta && igual(x.v, i.valor) });
  for (const f of fin.fixas) if (f.cartaoId) {
    const pal = palavras(f.nome); // assinatura: pelo nome, em qualquer dia do mês (o preço muda um pouco); sem o nome, só valor igual e dia próximo
    for (const m of [0, -1, -2].map((n) => addMes(fin.mesHoje, n))) if (noMes(f, m)) { const dia = diaSeguro(m, f.dia); O.push({ data: dia, folga: 31, ok: (x) => x.onde === 'k:' + f.cartaoId && x.tipo === 'gasto' && ((mesDe(x.data) === m && Math.abs(x.v - f.valor) <= f.valor * 0.4 && pal.some((w) => norm(x.nome).includes(w))) || (igual(x.v, f.valor) && dias(x.data, dia) <= 6)) }); }
  }
  const pares = []; L.forEach((x, i) => O.forEach((o, j) => { const d = dias(x.data, o.data); if (d <= (o.folga || 3) && o.ok(x)) pares.push([d, i, j]); }));
  const usadoL = new Set(), usadoO = new Set(); for (const [, i, j] of pares.sort((a, b) => a[0] - b[0])) if (!usadoL.has(i) && !usadoO.has(j)) { usadoL.add(i); usadoO.add(j); }
  return L.filter((_, i) => !usadoL.has(i)).map((x) => ({ ...x, cat: x.tipo === 'fatura' ? '' : categoria(x.t, fin), agenda: x.credito ? null : daAgenda(x, fin) })).filter((x) => x.tipo !== 'fatura' || x.agenda).sort((a, b) => b.data.localeCompare(a.data) || b.v - a.v);
}
// conta de Próximos ainda não paga que combina com o movimento (só sugere; quem confirma é você)
function daAgenda(x, fin) {
  let r = null; const nome = norm(x.nome);
  for (const m of [-1, 0, 1].map((n) => addMes(mesDe(x.data), n))) for (const a of fin.agenda(m)) {
    if (a.pago || a.naFatura || !!a.auto !== (x.tipo === 'fatura')) continue;
    const d = dias(x.data, a.venc), dif = Math.abs(a.valor - x.v);
    if (a.auto ? fin.cartoes.find((k) => k.id === a.cartaoId)?.contaId !== x.conta || d > 12 : !(d <= 15 && (igual(a.valor, x.v) || (dif <= a.valor * 0.25 && palavras(a.nome).some((w) => nome.includes(w)))))) continue;
    if (!r || dif + d / 100 < r.nota) r = { x: a, mes: m, nota: dif + d / 100 };
  }
  return r;
}

// ---------- fatura fechada: o total oficial do banco contra o que o app calculou ----------
// contas: resposta de /pluggy/faturas ({ idDaConta: [{ vencimento, total }] })
export function faturasFechadas(contas, mapa, fin) {
  const r = [];
  for (const [id, L] of Object.entries(contas || {})) {
    const k = fin.cartoes.find((x) => 'k:' + x.id === mapa[id]?.onde); if (!k || !Array.isArray(L)) continue;
    for (const b of L) {
      if (!(b.total > 0) || !b.vencimento || b.vencimento < fin.hoje) continue;
      // o vencimento anda alguns dias em feriado e fim de semana: vale o mês mais próximo
      const m = [mesDe(b.vencimento), addMes(mesDe(b.vencimento), -1)].sort((a, c) => dias(b.vencimento, diaSeguro(a, k.vencimento || 10)) - dias(b.vencimento, diaSeguro(c, k.vencimento || 10)))[0], pl = fin.planoDe(m), f = fin.fatura(m, k);
      if (pl.vazio || pl.herdado || Math.abs(f.total - b.total) < 0.5) continue; // sem plano próprio do mês não há onde guardar
      r.push({ k, m, banco: r2(b.total), app: f.total, base: r2(b.total - f.itens - f.novas) }); // base negativa: o app tem compra a mais nessa fatura
    }
  }
  return r;
}

// dinheiro guardado em caixinhas (vem como investimento). null = o servidor não mandou ou não há nada: não mexe no saldo
export function guardadoNoBanco(it) { const L = Array.isArray(it?.investimentos) ? it.investimentos.filter((x) => x.status === 'ACTIVE' && x.saldo > 0) : []; return L.length ? r2(soma(L.map((x) => x.saldo))) : null; }
