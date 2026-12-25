// Banco (v2.52.0): busca no servidor (Meu Pluggy, pelo Cloudflare) e grava só o que você confirma. As regras ficam em banco-conta.js.
// Sozinho, ele mexe em um número: o saldo da caixinha. Compras, contas pagas e faturas esperam um toque seu.
import { reactive, watch } from '../../lib/vue.esm-browser.prod.js';
import { versao } from '../cripto-nucleo.js';
import { db, uid, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';
import { chamar, temServidor } from './notif-servico.js';
import { mapear, conferir, faturasFechadas, guardadoNoBanco, contaDoApp } from './banco-conta.js';
import * as F from './fin-servico.js';

const CACHE = 'bancoDia', ESPERA = 6 * 36e5, JANELA = 60; // 6 h entre buscas automáticas (o Meu Pluggy atualiza uma vez por dia); olha 60 dias para trás
const INICIO = '2026-12-26'; // o plano importado já traz as faturas com as compras até 25/12
// tem: há servidor neste aparelho · dados: { em, itens, tx, faturas } da última busca
export const banco = reactive({ tem: false, ocupado: false, erro: '', dados: null });
const menor = (a, b) => (a < b ? a : b), maior = (a, b) => (a > b ? a : b);
const diaDe = (iso) => { const d = new Date(iso || NaN); return Number.isNaN(+d) ? null : new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }; // dia no horário do aparelho
watch(versao, () => { if (!F.desbloqueadoRecente()) banco.dados = null; }); // trancou: não fica nada legível na memória

export async function iniciarBanco(fin) {
  banco.tem = await temServidor(); if (!banco.tem || fin.cfg.bancoOff) return;
  const c = await db.meta.get(CACHE); if (c && !c._bloq) banco.dados = c;
  if (!banco.ocupado && !(Date.now() - Date.parse(banco.dados?.em || 0) < ESPERA)) await buscar(fin);
}
export const desdeDe = (fin) => maior(fin.cfg.bancoDesde || maior(INICIO, fin.hoje), somaDias(fin.hoje, -JANELA));
export async function buscar(fin) {
  if (banco.ocupado) return;
  banco.ocupado = true; banco.erro = '';
  try {
    if (!fin.cfg.bancoDesde) await F.salvarCfg({ bancoDesde: desdeDe(fin) });
    const { itens } = await chamar('/pluggy/contas', {}), { mapa } = mapear(itens, fin.cartoes), ids = Object.keys(mapa), cards = ids.filter((i) => mapa[i].credito);
    const [t, f] = await Promise.all([ids.length ? chamar('/pluggy/transacoes', { desde: somaDias(desdeDe(fin), -1), contas: ids }) : {}, cards.length ? chamar('/pluggy/faturas', { contas: cards }) : {}]);
    // guarda só o que as telas usam
    const tx = (t.transacoes || []).filter((x) => x.data <= hojeStr()).map(({ id, conta, data, descricao, valor, tipo, categoria, parcela }) => ({ id, conta, data, descricao, valor, tipo, categoria, parcela }));
    const dados = { chave: CACHE, em: agora(), atualizadoEm: agora(), itens, tx, faturas: f.faturas || {} };
    await db.meta.put(dados); banco.dados = dados;
    await atualizarCaixinhas(itens, fin);
  } catch (e) { banco.erro = e.name === 'TypeError' ? 'Sem resposta do servidor. Confira a internet e tente de novo.' : e.message; } finally { banco.ocupado = false; }
}
// uma caixinha só naquele banco: o saldo acompanha o banco. Com duas ou mais, não dá para saber de qual é, e continua à mão
async function atualizarCaixinhas(itens, fin) {
  for (const it of itens || []) {
    const v = it.status === 'UPDATED' ? guardadoNoBanco(it) : null, L = fin.caixinhas.filter((x) => x.contaId === contaDoApp(it)), em = menor(diaDe(it.atualizadoEm) || hojeStr(), hojeStr());
    if (v == null || L.length !== 1 || (L[0].saldoEm || '') > em || (L[0].saldoEm === em && Math.abs(L[0].saldoInicial - v) < 0.005)) continue; // saldo digitado depois do dado do banco vale mais
    await F.salvarSaldos([{ ...L[0], saldo: v }], em);
  }
}

// tudo o que o cartão do banco mostra. ign: registros 'ig' de fImport
export function resumoBanco(fin, ign) {
  const d = banco.dados; if (!d) return null;
  const { mapa, fora } = mapear(d.itens, fin.cartoes), avisos = [];
  for (const it of d.itens || []) {
    const nome = { 'c-nubank': 'Nubank', 'c-mp': 'Mercado Pago' }[contaDoApp(it)] || 'Um dos bancos', dia = diaDe(it.atualizadoEm);
    if (it.erro) avisos.push('Um dos bancos não respondeu: ' + it.erro);
    else if (it.status && !['UPDATED', 'UPDATING'].includes(it.status)) avisos.push(`${nome} pede uma nova autorização. Entre em meu.pluggy.ai e reconecte.`);
    else if (dia && dia < somaDias(fin.hoje, -3)) avisos.push(`${nome} está sem atualizar desde ${dia.slice(8)}/${dia.slice(5, 7)}. Entre em meu.pluggy.ai e atualize.`);
    if (it.consentimentoAte && it.consentimentoAte.slice(0, 10) <= somaDias(fin.hoje, 15)) avisos.push(`A autorização do ${nome} vence em ${it.consentimentoAte.slice(8, 10)}/${it.consentimentoAte.slice(5, 7)}. Renove em dashboard.pluggy.ai › Demo.`);
  }
  if (fora.length) avisos.push('Não reconheci este banco: ' + fora.join(', '));
  return { pend: conferir({ tx: d.tx, mapa, fin, ign, sempre: fin.cfg.bancoNunca, desde: desdeDe(fin) }), faturas: faturasFechadas(d.faturas, mapa, fin), avisos,
    semCaixinha: (d.itens || []).some((it) => !it.erro && it.investimentos === undefined), dataMin: (d.itens || []).map((it) => it.atualizadoEm).filter(Boolean).sort()[0] || '' };
}

// ---------- o que você confirma ----------
const marca = (x) => ({ d: x.data, v: x.v, o: x.onde, p: x.p });
// o que a janela de gasto recebe já preenchido
export const paraJanela = (x) => ({ valor: x.total, data: x.data, categoriaId: x.cat, descricao: x.nome, pag: x.onde, parc: x.parcelas, tipo: x.tipo === 'estorno' ? 'rec' : 'desp', banco: marca(x) });
export const lancarDireto = (x) => { const j = paraJanela(x), id = x.onde.slice(2); return F.lancar({ ...j, parcelas: j.parc, [x.credito ? 'cartaoId' : 'contaId']: id }); };
export const eConta = (x) => F.marcarPago(x.agenda.x, x.agenda.mes, true, { data: x.data, valor: x.v });
export const ignorar = (x) => db.fImport.put({ id: uid(), status: 'ig', conta: x.onde, data: x.data, valor: x.v, excluido: false, atualizadoEm: agora() });
export const nuncaMais = (fin, x) => F.salvarCfg({ bancoNunca: [...new Set([...(fin.cfg.bancoNunca || []), x.p])] });
export async function mostrarIgnorados() { for (const x of await db.fImport.where('status').equals('ig').toArray()) if (!x.excluido) await db.fImport.put({ ...x, excluido: true, atualizadoEm: agora() }); }
// a parte "já contratada" da fatura absorve a diferença, e o total do app passa a ser o do banco
export const usarFatura = (fin, f) => F.salvarMeses({ [f.m]: { fat: { ...fin.planoDe(f.m).fat, [f.k.id]: f.base } } });
