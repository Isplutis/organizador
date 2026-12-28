// Resumo do Reconstrução (v2.54.0): o outro app grava um arquivo cifrado no Drive (e neste navegador); aqui só se lê.
// A chave vem no código que a pessoa cola uma vez. Fica cifrada em meta 'eloRec' e vale nos outros aparelhos.
import { reactive, watch } from '../../lib/vue.esm-browser.prod.js';
import { versao, deB64 } from '../cripto-nucleo.js';
import { db, agora } from '../db.js';
import { lerDoDrive } from '../sync.js';

export const RECONSTRUCAO = '../reconstrucao/', ARQUIVO = 'reconstrucao-resumo.json';
const LS = 'recResumo', ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };
// marca: este aparelho sabe que está ligado, mesmo com o cofre trancado · dados: o resumo aberto, só na memória
export const rec = reactive({ dados: null, em: '', erro: '', ligado: ls('recLigado') === '1', marca() { return this.ligado; } });
const marcar = (v) => { rec.ligado = v; ls('recLigado', v ? '1' : null); };

// o Reconstrução neste mesmo navegador. Só abre se o banco dele existir: abrir um que não existe criaria um vazio
async function daqui() {
  try {
    if (!(await indexedDB.databases()).some((d) => d.name === 'reconstrucao')) return null;
    return await new Promise((ok) => { const q = indexedDB.open('reconstrucao'); q.onerror = () => ok(null); q.onsuccess = () => { const d = q.result; if (!d.objectStoreNames.contains('c')) { d.close(); return ok(null); } const r = d.transaction('c').objectStore('c').get('resumo'); r.onsuccess = () => { d.close(); ok(r.result || null); }; r.onerror = () => { d.close(); ok(null); }; }; });
  } catch { return null; }
}
const guardado = () => { try { return JSON.parse(ls(LS) || 'null'); } catch { return null; } };
async function abrir(env, k) {
  if (!env?.ct || !env.iv) return null;
  try { const chave = await crypto.subtle.importKey('raw', deB64(k), 'AES-GCM', false, ['decrypt']), x = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(env.iv) }, chave, deB64(env.ct)))); return x?.v === 1 && x.fatura ? x : null; } catch { return null; }
}
async function maisNovo(k, envs) { for (const env of envs.filter(Boolean).sort((a, b) => String(b.em).localeCompare(String(a.em)))) { const x = await abrir(env, k); if (x) return { env, x }; } return null; }

// Jogo e Rotina leem 'finJogo', que fica em claro e por isso só guarda sim/não e datas (vale com o cofre trancado). Metas e Viagens guardam o id da caixinha.
async function espalhar(x, em) {
  if (!x.jogo) return;
  const bancos = Object.fromEntries((x.caixas || []).map((c) => [{ Nubank: 'c-nubank', 'Mercado Pago': 'c-mp' }[c.banco], c.id]));
  await db.transaction('rw', ['meta', 'fCaixinhas', 'pMetas', 'vViagens'], async () => {
    const a = (await db.meta.get('finJogo')) || {}, j = x.jogo; if ((a.em || '') >= em) return; // outro aparelho já trouxe um mais novo
    const n = { ...a, chave: 'finJogo', em, lanc: j.lanc, vence: [...new Set((x.vence || []).map((v) => v.data))], atualizadoEm: agora() };
    for (const k of ['dias', 'meses', 'estouro', 'saude70', 'conferido']) n[k] = { ...a[k], ...j[k] };
    n.metasMes = { ...j.metasMes, ...Object.fromEntries(Object.entries(a.metasMes || {}).filter((e) => e[1])) }; // só é avaliado até o dia 10: o que foi ganho fica
    n.faturas = { ...Object.fromEntries(Object.entries(a.faturas || {}).filter(([k]) => !(k.split('|')[1] in j.estouro))), ...j.faturas }; // desmarcar uma fatura recente tira o ponto
    await db.meta.put(n);
    for (const c of await db.fCaixinhas.toArray()) { const novo = bancos[c.contaId]; if (!novo || novo === c.id) continue; // ligação com a caixinha antiga passa para a do Reconstrução
      for (const m of await db.pMetas.filter((m) => m.caixinhaId === c.id).toArray()) await db.pMetas.update(m.id, { caixinhaId: novo, atualizadoEm: agora() });
      for (const v of await db.vViagens.filter((v) => v.orcamento?.caixinhaId === c.id).toArray()) await db.vViagens.update(v.id, { orcamento: { ...v.orcamento, caixinhaId: novo }, atualizadoEm: agora() }); }
  });
}
// { id: { saldo, nome } } em reais, ou null sem resumo aberto
export const saldosCaixinhas = () => rec.dados?.caixas ? Object.fromEntries(rec.dados.caixas.map((c) => [c.id, { saldo: c.v / 100, nome: c.nome }])) : null;
// Abre o Reconstrução no gasto já preenchido. O pedido passa pelo navegador, não pelo endereço: valor não fica no histórico
export function novoGasto({ valor, ...g } = {}) {
  ls('reconstrucao.novo', valor > 0 ? JSON.stringify({ ...g, v: Math.round(valor * 100) }) : null);
  const u = RECONSTRUCAO + '#novo'; if (!window.open(u, '_blank')) location.href = u; // janela bloqueada: abre aqui mesmo
}

let vez = 0;
export async function carregar() {
  const eu = ++vez, e = await db.meta.get('eloRec'); if (e?._bloq) { rec.dados = null; return; } // cofre trancado: nada aberto na memória
  marcar(!!e?.k); if (!e?.k) { rec.dados = null; return; }
  const por = (r) => { if (eu !== vez || !r) return; rec.dados = r.x; rec.em = r.env.em; rec.erro = ''; ls(LS, JSON.stringify(r.env)); espalhar(r.x, r.env.em).catch((x) => console.error('[resumo]', x)); };
  const perto = [await daqui(), guardado()]; por(await maisNovo(e.k, perto));
  try { const d = await lerDoDrive(ARQUIVO); if (d) por(await maisNovo(e.k, [...perto, d])); } catch (x) { console.warn('[resumo]', x); }
  if (eu === vez && !rec.dados) rec.erro = 'Ainda não achei o resumo. Abra o Reconstrução, em Dados, e toque em Sincronizar.';
}
export async function ligar(codigo) {
  const m = /REC-([\w-]{43})/.exec(String(codigo).trim()); if (!m) throw new Error('O código começa com REC- e tem 47 caracteres. Copie de novo no Reconstrução.');
  const k = m[1].replace(/-/g, '+').replace(/_/g, '/') + '=', drive = await lerDoDrive(ARQUIVO).catch(() => null);
  if (!(await maisNovo(k, [await daqui(), drive]))) throw new Error('Não achei um resumo que abra com este código. No Reconstrução, em Dados, sincronize e copie o código de novo.');
  await db.meta.put({ chave: 'eloRec', k, atualizadoEm: agora() }); await carregar();
}
export async function desligar() { await db.meta.put({ chave: 'eloRec', k: '', atualizadoEm: agora() }); ls(LS, null); await carregar(); }
watch(versao, carregar); // abriu ou trancou o cofre
document.addEventListener('visibilitychange', () => { if (!document.hidden && rec.ligado) carregar(); }); // voltou do Reconstrução
