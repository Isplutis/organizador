// Finanças (v2.51.0): o que lê e grava no banco. As contas ficam em fin-conta.js (puro, testado em testes/regras.mjs).
// Tudo aqui é cifrado no aparelho, no Drive e no backup (cripto-nucleo.js). Valores do plano nunca entram no código: o repositório é público.
import { computed, watch } from '../../lib/vue.esm-browser.prod.js';
import { temChave, criptoAtivo, versao } from '../cripto-nucleo.js';
import { db, vivo, uid, agora } from '../db.js';
import { hojeStr } from './rotina-servico.js';
import { r2, mesDe, addMes, diaSeguro, noMes, faturaDe, vencimentoDe, foiPago, idPago, valorNovo, criarFin, resumoJogo, lerArquivoPlano } from './fin-conta.js';

export { valorNovo, lerArquivoPlano };
export const fmtR = (n, dec = 2) => { const x = Number((Number(n) || 0).toFixed(dec)) || 0; return (x < 0 ? '−' : '') + 'R$ ' + Math.abs(x).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
export const desbloqueadoRecente = () => temChave() || !criptoAtivo();

// ---------- cadastros de fábrica (ids fixos: iguais em todos os aparelhos) ----------
const CONTAS = [['c-nubank', 'Nubank', 'roxo'], ['c-mp', 'Mercado Pago', 'azul']];
const CARTOES = [['k-nubank', 'Nubank', 'c-nubank', 'roxo'], ['k-mp', 'Mercado Pago', 'c-mp', 'azul']];
export const CATEGORIAS = [
  ['mercado', [['mercado--0', 'Supermercado'], ['n-padaria', 'Padaria'], ['mercado--2', 'Açougue']]],
  ['transporte', [['transporte--0', '99 e Uber'], ['transporte--2', 'Ônibus de viagem']]],
  ['lua', [['lua--1', 'Remédios da Lua'], ['lua--0', 'Ração e petiscos'], ['lua--2', 'Veterinário e banho']]],
  ['saude', [['saude--0', 'Farmácia']]],
  ['alimentacao', [['alimentacao--1', 'Delivery'], ['alimentacao--0', 'Restaurante'], ['alimentacao--2', 'Lanches']]],
  ['compras', [['n-online', 'Compras online'], ['compras--0', 'Roupas'], ['compras--2', 'Coisas da casa'], ['n-beleza', 'Beleza e cabelo'], ['n-presentes', 'Presentes']]],
  ['lazer', [['n-lazer', 'Lazer'], ['n-estudos', 'Estudos'], ['n-imprevistos', 'Imprevistos']]]
];
export const ENTRADAS = [['n-salario', 'Salário'], ['n-bolsa', 'Bolsa da Lavinia'], ['n-outra', 'Outra entrada']];
const MIGRADO = '2026-12-25T18:00:00.000Z'; // data fixa e no passado: dois aparelhos migram igual e qualquer edição posterior vence
const ANTIGA = /^(moradia|mercado|alimentacao|transporte|saude|lua|educacao|lazer|assinaturas|compras|taxas|empresa|outros-d|consultoria|outros-trab|rendimentos|reembolsos|outros-r)(--\d)?$/;

const NOVAS = new Set([...CATEGORIAS.flatMap(([, L]) => L.map((c) => c[0])), ...ENTRADAS.map((e) => e[0])]);
const sobrou = (c) => !c.excluido && ANTIGA.test(c.id) && !NOVAS.has(c.id); // cadastro da estrutura antiga ainda na lista

// Cria o cadastro novo e tira o antigo da lista (sem apagar nenhum lançamento). Repete se dados antigos chegarem depois, pelo Drive ou por um backup.
export async function garantirFinancas() {
  if (!desbloqueadoRecente()) return; // bloqueada: nada a criar
  const pronto = async () => { const C = await db.fCategorias.toArray(); return C.some((c) => c.id === 'n-imprevistos') && !C.some(sobrou); };
  if (await pronto()) return;
  await db.transaction('rw', ['fContas', 'fCartoes', 'fCategorias', 'fCaixinhas', 'fLanc', 'meta'], async () => {
    if (await pronto()) return; // duas telas abertas ao mesmo tempo
    const depois = (x) => ((x?.atualizadoEm || '') >= MIGRADO ? agora() : MIGRADO), primeira = !(await db.fCategorias.get('n-imprevistos')); let ordem = 0;
    for (const [i, [id, nome, estilo]] of CONTAS.entries()) if (!(await db.fContas.get(id))) await db.fContas.put({ id, nome, pessoa: 'PF', estilo, ordem: i, excluido: false, atualizadoEm: MIGRADO });
    for (const [id, nome, contaId, estilo] of CARTOES) if (!(await db.fCartoes.get(id))) await db.fCartoes.put({ id, nome, contaId, fechamento: null, vencimento: null, estilo, excluido: false, atualizadoEm: MIGRADO });
    // na primeira vez ajusta nome e grupo; depois só cria o que faltar, para não desfazer o que você mudou
    const grava = async (id, nome, tipo, paiId) => { const x = await db.fCategorias.get(id), o = ordem++; if (primeira || !x) await db.fCategorias.put({ ...x, id, nome, tipo, paiId, ordem: o, excluido: false, atualizadoEm: depois(x) }); };
    for (const [g, L] of CATEGORIAS) for (const [id, nome] of L) await grava(id, nome, 'desp', g);
    for (const [id, nome] of ENTRADAS) await grava(id, nome, 'rec', null);
    for (const c of await db.fCategorias.toArray()) if (sobrou(c)) await db.fCategorias.put({ ...c, excluido: true, atualizadoEm: depois(c) });
    const usadas = new Set([...(await db.fLanc.toArray()).filter((l) => !l.excluido).flatMap((l) => [l.contaId, l.de?.contaId, l.para?.contaId]), ...(await db.fCaixinhas.toArray()).filter((x) => !x.excluido).map((x) => x.contaId)]);
    for (const id of ['c-wise-pf', 'c-c6', 'c-wise-pj']) { const c = await db.fContas.get(id); if (c && !c.excluido && !usadas.has(id)) await db.fContas.put({ ...c, excluido: true, atualizadoEm: depois(c) }); }
    await db.meta.bulkDelete(['pluggyCfg', 'cdiCache']); // conexão com o banco e CDI saíram na v2.51.0
  });
}

// ---------- leitura viva: { D, fin } · fin é null enquanto carrega ou com o cofre fechado ----------
const TAB = { categorias: 'fCategorias', lancs: 'fLanc', fixas: 'fFixas', cartoes: 'fCartoes', contas: 'fContas', caixinhas: 'fCaixinhas', planos: 'fPlanos' };
export function usarFin() {
  watch(versao, () => { garantirFinancas().catch((e) => console.error('[finanças]', e)); }, { immediate: true });
  const D = Object.fromEntries(Object.entries(TAB).map(([k, t]) => [k, vivo(async () => { const v = versao.value, aberto = desbloqueadoRecente(), r = await db[t].toArray(); return { v, aberto, r }; }, null)]));
  const fin = computed(() => {
    const L = Object.values(D).map((x) => x.value), v = versao.value;
    if (L.some((x) => !x || !x.aberto || x.v !== v)) return null; // todas lidas depois da última abertura do cofre
    return criarFin(Object.fromEntries(Object.entries(D).map(([k, x]) => [k, x.value.r])), hojeStr());
  });
  const contas = computed(() => (D.contas.value?.r || []).filter((c) => !c.excluido && !c._bloq).sort((a, b) => (a.ordem ?? 9) - (b.ordem ?? 9)));
  watch(fin, (f) => { if (f) registrarJogo(f).catch((e) => console.error('[finanças · jogo]', e)); }, { immediate: true });
  return { fin, contas };
}
async function registrarJogo(fin) {
  await db.transaction('rw', 'meta', async () => {
    const ant = (await db.meta.get('finJogo')) || { chave: 'finJogo' }, novo = resumoJogo(fin, ant);
    if (Object.keys(novo).some((k) => JSON.stringify(novo[k]) !== JSON.stringify(ant[k]))) await db.meta.put({ ...novo, chave: 'finJogo', atualizadoEm: agora() });
  });
}

// ---------- gastos e entradas ----------
const DATA = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
// d: { tipo: 'desp'|'rec', data, valor, categoriaId, contaId | cartaoId, parcelas, descricao, imp, banco } · antigo: o lançamento que está sendo corrigido
// banco: { d, v, o, p } = o movimento que deu origem ao gasto (data, valor, onde, nome); assim corrigir valor ou dia não o faz voltar para a lista do banco
export async function lancar(d, antigo = null) {
  const valor = r2(d.valor), n = d.cartaoId ? Math.min(24, Math.max(1, parseInt(d.parcelas || 1, 10) || 1)) : 1;
  if (!(valor > 0)) throw new Error('Digite o valor');
  if (!DATA.test(d.data || '') || +d.data.slice(8) > +diaSeguro(mesDe(d.data), 31).slice(8)) throw new Error('Essa data não existe');
  if (!d.contaId && !d.cartaoId) throw new Error('Escolha como pagou');
  return db.transaction('rw', ['fLanc', 'fCartoes'], async () => {
    const base = { tipo: d.tipo, descricao: String(d.descricao || '').trim().slice(0, 80), categoriaId: d.categoriaId || null, imp: !!d.imp, moeda: 'BRL', excluido: false, atualizadoEm: agora(), ...(d.banco || antigo?.banco ? { banco: d.banco || antigo.banco } : {}) };
    const mesmoId = antigo && !antigo.parcela && n === 1 ? antigo.id : null; // corrigir mantém o registro; parcelado é refeito
    if (antigo && !mesmoId) await excluirLanc(antigo);
    if (!d.cartaoId) { const id = mesmoId || uid(); await db.fLanc.put({ ...base, id, data: d.data, valor, valorBRL: valor, contaId: d.contaId }); return id; }
    const k = await db.fCartoes.get(d.cartaoId); if (!k || k.excluido) throw new Error('Esse cartão não existe mais');
    const grupoId = uid(), parc = r2(valor / n), ids = [];
    for (let i = 0; i < n; i++) {
      const v = i === n - 1 ? r2(valor - parc * (n - 1)) : parc, id = mesmoId || uid(); ids.push(id); // a última parcela ajusta os centavos
      await db.fLanc.put({ ...base, id, data: i ? diaSeguro(addMes(mesDe(d.data), i), +d.data.slice(8)) : d.data, valor: v, valorBRL: v, cartaoId: k.id, fatura: addMes(faturaDe(k, d.data), i),
        ...(n > 1 ? { grupoId, parcela: { n: i + 1, total: n, grupoId, totalValor: valor } } : {}) });
    }
    return ids[0];
  });
}
export async function excluirLanc(l) {
  const L = l.parcela?.grupoId ? await db.fLanc.where('grupoId').equals(l.parcela.grupoId).toArray() : [{ id: l.id }];
  for (const x of L) await db.fLanc.update(x.id, { excluido: true, atualizadoEm: agora() });
}
// x: item de fin.agenda(mes) · real: { data, valor } do banco, quando a marca vem de lá
export async function marcarPago(x, mes, sim, real = {}) {
  const id = idPago(x.id, mes);
  if (!sim) return db.fLanc.update(id, { excluido: true, atualizadoEm: agora() });
  await db.fLanc.put({ id, tipo: 'pg', fixaId: x.id, data: real.data || hojeStr(), descricao: x.nome, valor: real.valor ?? x.valor, valorBRL: real.valor ?? x.valor, excluido: false, atualizadoEm: agora() });
}

// ---------- agenda, categorias, cartões e saldos ----------
export async function salvarItem(f) {
  const ant = f.id ? await db.fFixas.get(f.id) : null;
  await db.fFixas.put({ ...ant, ...f, id: f.id || uid(), tipo: 'desp', fim: f.periodo === 'unica' ? f.inicio : f.fim || null, excluido: false, atualizadoEm: agora() });
}
export async function salvarCategoria({ id, nome, grupo }) {
  const ant = id ? await db.fCategorias.get(id) : null, nid = id || uid();
  await db.fCategorias.put({ ...ant, id: nid, nome: nome.trim().slice(0, 24), paiId: grupo, tipo: 'desp', ordem: ant?.ordem ?? 90, excluido: false, atualizadoEm: agora() });
  return nid;
}
export const excluir = (tabela, id) => db.table(tabela).update(id, { excluido: true, atualizadoEm: agora() });
export const salvarCartao = (id, c) => db.fCartoes.update(id, { nome: c.nome.trim().slice(0, 30), fechamento: c.fechamento, vencimento: c.vencimento, atualizadoEm: agora() });

// lista: [{ id, contaId, nome, saldo }] · conferir no domingo vale XP (o jogo só recebe a data) · em: dia do saldo que veio sozinho do banco (não vale XP)
export async function salvarSaldos(lista, em = null) {
  const hoje = hojeStr(), mes = mesDe(hoje), t = agora();
  await db.transaction('rw', ['fCaixinhas', 'fPlanos', 'meta'], async () => {
    for (const x of lista) await db.fCaixinhas.put({ ...(await db.fCaixinhas.get(x.id)), id: x.id, contaId: x.contaId, nome: x.nome.trim().slice(0, 40), saldoInicial: r2(x.saldo), saldoEm: em || hoje, excluido: false, atualizadoEm: t });
    const total = r2((await db.fCaixinhas.toArray()).filter((x) => !x.excluido).reduce((a, x) => a + (+x.saldoInicial || 0), 0));
    await acertarBase(total, mes);
    if (!em && new Date(hoje + 'T12:00').getDay() === 0) { const m = (await db.meta.get('finJogo')) || {}; await db.meta.put({ ...m, chave: 'finJogo', conferido: { ...m.conferido, [hoje]: true }, atualizadoEm: t }); }
  });
}
// ponto de partida do plano: até o ano planejado começar, acompanha o saldo; depois fica parado para dar para comparar
async function acertarBase(total, mes) {
  for (const p of await db.fPlanos.toArray()) if (/^base\|/.test(p.id) && !p.excluido && mes < p.m) await db.fPlanos.put({ ...p, valor: total, atualizadoEm: agora() });
  const id = 'base|' + mes.slice(0, 4), b = await db.fPlanos.get(id);
  if (!b || b.excluido) await db.fPlanos.put({ id, m: mes, valor: total, excluido: false, atualizadoEm: agora() });
}

// a vida andou diferente do plano: a projeção passa a partir do que existe hoje
export const partirDeHoje = (fin) => db.fPlanos.put({ id: 'base|' + fin.mesHoje.slice(0, 4), m: fin.mesHoje, valor: fin.guardado, excluido: false, atualizadoEm: agora() });

// ---------- plano ----------
const CAMPOS_MES = ['renda', 'casa', 'bolsa', 'gl', 'tetos'];
const soCampos = (x) => Object.fromEntries(CAMPOS_MES.map((k) => [k, x[k] ?? (k === 'tetos' ? {} : 0)]));
// meses: { 'AAAA-MM': campos } · grava só o que mudou por cima do que existe
export async function salvarMeses(meses) {
  await db.transaction('rw', ['fPlanos', 'meta'], async () => {
    for (const [m, campos] of Object.entries(meses)) await db.fPlanos.put({ ...(await db.fPlanos.get('mes|' + m)), ...JSON.parse(JSON.stringify(campos)), id: 'mes|' + m, excluido: false, atualizadoEm: agora() });
    const certos = (await db.fPlanos.toArray()).filter((p) => !p.excluido && p.certo && /^mes\|/.test(p.id)).map((p) => p.id.slice(4)).sort(), ant = (await db.meta.get('finPlanos'))?.meses || [];
    if (certos.join() !== ant.join()) await db.meta.put({ chave: 'finPlanos', meses: certos, atualizadoEm: agora() }); // em claro: só QUAIS meses estão certos, para o lembrete do Refúgio
  });
}
// um mês do plano pronto para editar (sem plano próprio, parte do último planejado)
export const campos = (fin, mes) => { const p = fin.planoDe(mes); return { ...soCampos(p), certo: !!p.certo, credito: !!p.credito, fat: { ...p.fat } }; };
export async function repetirNosProvisorios(fin, mes, c) {
  const muda = {};
  for (let m = addMes(mes, 1); m.slice(0, 4) === mes.slice(0, 4); m = addMes(m, 1)) if (!fin.planoDe(m).certo) muda[m] = soCampos(c);
  await salvarMeses(muda); return Object.keys(muda).length;
}
// 'cfg|fin': { meta, bancoDesde, bancoOff, bancoNunca }
export const salvarCfg = async (c) => db.fPlanos.put({ ...(await db.fPlanos.get('cfg|fin')), ...c, id: 'cfg|fin', excluido: false, atualizadoEm: agora() });
export const salvarMeta = (meta) => salvarCfg({ meta: r2(meta) });
// quando o histórico é apagado até uma data, o banco não pode oferecer de novo os gastos de antes dela
export async function bancoAPartirDe(data) { const c = await db.fPlanos.get('cfg|fin'); if (c?.bancoDesde && c.bancoDesde < data) await salvarCfg({ bancoDesde: data }); }

// p: resultado de lerArquivoPlano. Troca cartões, saldos, gastos futuros e meses que estão no arquivo; gastos lançados não mudam.
export async function importarPlano(p) {
  const hoje = hojeStr();
  await db.transaction('rw', ['fCartoes', 'fCaixinhas', 'fFixas', 'fPlanos', 'meta'], async () => {
    for (const k of p.cartoes) { const c = await db.fCartoes.get(k.id); if (!c) throw new Error('O cartão ' + k.id + ' não existe no app'); await db.fCartoes.put({ ...c, ...k, excluido: false, atualizadoEm: agora() }); }
    const cx = (await db.fCaixinhas.toArray()).filter((x) => !x.excluido);
    for (const x of p.caixinhas) { const c = cx.find((y) => y.contaId === x.contaId); await db.fCaixinhas.put({ ...c, id: c?.id || 'cx-' + x.contaId, contaId: x.contaId, nome: c?.nome || x.nome, saldoInicial: x.saldo, saldoEm: hoje, excluido: false, atualizadoEm: agora() }); }
    for (const f of await db.fFixas.toArray()) if (!f.excluido && !f.inicio) await db.fFixas.put({ ...f, excluido: true, atualizadoEm: agora() }); // contas do cadastro antigo, sem período
    for (const f of p.itens) await db.fFixas.put({ ...f, tipo: 'desp', excluido: false, atualizadoEm: agora() });
    if (p.base) await db.fPlanos.put({ id: 'base|' + p.base.m.slice(0, 4), ...p.base, excluido: false, atualizadoEm: agora() });
    if (p.meta != null) await salvarMeta(p.meta);
    await salvarMeses(Object.fromEntries(Object.entries(p.meses).map(([m, x]) => [m, { ...x, orig: soCampos(x) }])));
  });
}
export async function voltarAoAprovado(ano) {
  const P = (await db.fPlanos.toArray()).filter((p) => !p.excluido && p.orig && p.id.startsWith('mes|' + ano));
  await salvarMeses(Object.fromEntries(P.map((p) => [p.id.slice(4), p.orig])));
}

// ---------- para as outras áreas ----------
// Metas e Viagens: { id: { saldo, nome } }, ou null com o cofre fechado
export async function saldosCaixinhas() {
  if (!desbloqueadoRecente()) return null;
  return Object.fromEntries((await db.fCaixinhas.toArray()).filter((x) => !x.excluido && !x._bloq).map((x) => [x.id, { saldo: +x.saldoInicial || 0, nome: x.nome }]));
}
// tudo o que o cálculo precisa, de uma vez (Rádio); null com o cofre fechado
export async function lerFin() {
  if (!desbloqueadoRecente()) return null;
  const D = {}; for (const [k, t] of Object.entries(TAB)) D[k] = await db[t].toArray();
  return criarFin(D, hojeStr());
}
// contas que vencem hoje e ainda não foram pagas (Rotina). Funciona com o cofre fechado: usa só campos em claro.
export function fixasDeHoje(fixas, lancs, hoje = hojeStr()) {
  const m = mesDe(hoje);
  return fixas.filter((f) => !f.excluido && !f.cartaoId && f.tipo !== 'rec' && noMes(f, m) && diaSeguro(m, f.dia) === hoje && !foiPago(f.id, m, lancs));
}
export { vencimentoDe };
