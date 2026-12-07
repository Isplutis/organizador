// Viagens (Fase 8): países no globo (quero ir / planejada / já fui) e viagens com roteiro, mala, orçamento e SOS.
// Tabelas: vPaises (id = código do país no mapa) e vViagens. Nada aqui é cifrado: o SOS precisa abrir sem senha.
// A pausa do jogo e da Rotina continua sendo a tabela antiga `viagens` (rotinaId liga as duas).
import { db, agora, uid } from '../db.js';
import { hojeStr, somaDias, difDias } from './rotina-servico.js';

export const STATUS = { quero: { n: 'Quero ir', cor: '#E2B6C4' }, plan: { n: 'Planejada', cor: '#6FB3C8' }, fui: { n: 'Já fui', cor: '#E0A458' } };
export const MALA_PADRAO = ['Passaporte e documentos', 'Cartões e um pouco de dinheiro local', 'Seguro-viagem impresso', 'Carregador e adaptador de tomada', 'Remédios de uso contínuo', 'Roupas para o clima', 'Casaco', 'Kit de higiene', 'Óculos de sol e protetor', 'Garrafa de água'];
const vivo = (x) => !x.excluido;

// ---------- países ----------
export async function marcarPais(id, nome, status, extra = {}) {
  const atual = await db.vPaises.get(id);
  if (!status) { if (atual) await db.vPaises.update(id, { excluido: true, atualizadoEm: agora() }); return; }
  const desde = status === 'fui' ? (extra.desde || (atual?.status === 'fui' && !atual.excluido ? atual.desde : hojeStr())) : null;
  await db.vPaises.put({ ...(atual || {}), id, nome, status, desde, nota: extra.nota ?? atual?.nota ?? '', excluido: false, atualizadoEm: agora() });
}
// status visto no globo: "já fui" ganha; país de viagem marcada (ainda não terminada) aparece como planejada
export function mapaStatus(paises, viagens, hoje = hojeStr()) {
  const m = {};
  for (const p of paises.filter(vivo)) m[p.id] = p.status;
  for (const v of viagens.filter(vivo)) if (!v.feita && (v.fim || v.inicio || hoje) >= hoje) for (const id of v.paises || []) if (m[id] !== 'fui') m[id] = 'plan';
  return m;
}

// ---------- viagens ----------
export function novaViagem() {
  return { nome: '', destino: '', paises: [], inicio: '', fim: '', comLavinia: true, pausar: true, roteiro: {}, mala: MALA_PADRAO.map((t) => ({ t, ok: false })), orcamento: { total: 0, caixinhaId: '', gastos: [] }, sos: { embaixada: '', emergencia: '', seguro: '', apolice: '', hospital: '', contatos: '', obs: '' }, notas: '' };
}
export async function salvarViagem(v) {
  const id = v.id || uid();
  const reg = JSON.parse(JSON.stringify({ ...v, id, excluido: false, atualizadoEm: agora() }));
  reg.rotinaId = await sincPausa(reg);
  await db.vViagens.put(reg);
  return { id, avisoPausa: reg._avisoPausa || '' };
}
// liga/desliga os dias de viagem na Rotina (tabela antiga `viagens`: nada conta no % e o jogo pausa)
async function sincPausa(v) {
  const ontem = somaDias(hojeStr(), -1);
  const ligado = v.rotinaId ? await db.viagens.get(v.rotinaId) : null;
  if (!v.pausar || !v.inicio || !v.fim) { if (ligado && !ligado.excluido && ligado.fim >= ontem) await db.viagens.update(ligado.id, { excluido: true, atualizadoEm: agora() }); return null; }
  if (v.fim < ontem) return ligado?.id || null; // viagem já passou: não mexe no histórico
  const inicio = ligado && ligado.inicio < ontem ? ligado.inicio : (v.inicio < ontem ? ontem : v.inicio);
  if (difDias(v.fim, inicio) > 60) { v._avisoPausa = 'A Rotina pausa no máximo 60 dias por viagem: os dias não foram marcados.'; return ligado?.id || null; }
  const outras = (await db.viagens.toArray()).filter((t) => vivo(t) && t.id !== ligado?.id && t.inicio <= v.fim && inicio <= t.fim);
  if (outras.length) { v._avisoPausa = 'Já existe outra viagem marcada na Rotina nesses dias: a pausa não foi criada.'; return ligado?.id || null; }
  const reg = { inicio, fim: v.fim, atividades: ligado?.atividades || [], atualizadoEm: agora(), excluido: false };
  if (ligado) { await db.viagens.update(ligado.id, reg); return ligado.id; }
  const nid = uid(); await db.viagens.add({ id: nid, ...reg }); return nid;
}
export async function excluirViagem(v) {
  await db.vViagens.update(v.id, { excluido: true, atualizadoEm: agora() });
  const ontem = somaDias(hojeStr(), -1);
  if (v.rotinaId) { const t = await db.viagens.get(v.rotinaId); if (t && !t.excluido && t.fim >= ontem && t.inicio >= ontem) await db.viagens.update(t.id, { excluido: true, atualizadoEm: agora() }); }
}
// Voltei: a viagem vira "feita" e os países dela viram "já fui" (data = fim da viagem)
export async function concluirViagem(v, nomes) {
  const fim = v.fim && v.fim <= hojeStr() ? v.fim : hojeStr();
  for (const id of v.paises || []) await marcarPais(id, nomes[id] || id, 'fui', { desde: fim });
  await db.vViagens.update(v.id, { feita: true, feitaEm: fim, atualizadoEm: agora() });
}
// mala pronta: guarda a data em que ficou completa (só conta se for antes da partida)
export async function marcarMala(v, i, ok) {
  const mala = JSON.parse(JSON.stringify(v.mala || [])); if (!mala[i]) return;
  mala[i].ok = ok;
  const completa = mala.length > 0 && mala.every((x) => x.ok);
  const hoje = hojeStr();
  const malaPronta = completa ? (v.malaPronta || hoje) : (v.malaPronta && v.inicio && v.inicio <= hoje ? v.malaPronta : null); // depois de partir, não desfaz
  await db.vViagens.update(v.id, { mala, malaPronta, atualizadoEm: agora() });
}
export const salvarCampo = (id, campos) => db.vViagens.update(id, { ...JSON.parse(JSON.stringify(campos)), atualizadoEm: agora() });

// dias de cada viagem (para o roteiro e o calendário)
export function diasDe(v) { const out = []; if (!v.inicio || !v.fim || v.fim < v.inicio) return out; for (let d = v.inicio, n = 0; d <= v.fim && n < 120; d = somaDias(d, 1), n++) out.push(d); return out; }
export function contagem(v, hoje = hojeStr()) {
  if (!v.inicio) return { txt: 'sem data', n: null, fase: 'sem' };
  if (v.feita || (v.fim && v.fim < hoje)) return { txt: 'feita', n: null, fase: 'feita' };
  if (v.inicio <= hoje) return { txt: 'em viagem · dia ' + (difDias(hoje, v.inicio) + 1), n: 0, fase: 'agora' };
  const n = difDias(v.inicio, hoje); return { txt: n === 1 ? 'amanhã' : 'faltam ' + n + ' dias', n, fase: 'futura' };
}
// orçamento: quanto falta por mês até a partida (o guardado vem da caixinha, se Finanças estiver aberta)
export function orcamento(v, guardado, hoje = hojeStr()) {
  const total = +v.orcamento?.total || 0, gastos = (v.orcamento?.gastos || []).reduce((a, g) => a + (+g.valor || 0), 0);
  const falta = Math.max(0, total - (guardado || 0));
  const meses = v.inicio && v.inicio > hoje ? Math.max(1, Math.ceil(difDias(v.inicio, hoje) / 30)) : 1;
  return { total, guardado: guardado ?? null, falta, porMes: falta / meses, meses, gastos, pct: total ? Math.min(100, Math.round((guardado || 0) / total * 100)) : 0 };
}

// ---------- jogo ----------
// país novo visitado: +XP de Laço e baú no dia (só países marcados como "já fui" depois do início do jogo)
// mala pronta antes da partida: +XP de Disciplina
export function bonusViagens({ paises = [], viagens = [] }, inicio = '', hoje = hojeStr()) {
  const r = {}, add = (d, it) => { if (d && d < hoje && (!inicio || d >= inicio)) (r[d] ||= []).push(it); };
  for (const p of paises.filter((x) => vivo(x) && x.status === 'fui' && x.desde)) add(p.desde, { id: 'pais|' + p.id, area: 'laco', xp: 120, rec: 30, bau: true });
  for (const v of viagens.filter((x) => vivo(x) && x.malaPronta && x.inicio && x.malaPronta <= x.inicio)) add(v.malaPronta, { id: 'mala|' + v.id, area: 'disciplina', xp: 60, rec: 15 });
  return r;
}
export const malasProntas = (viagens, depois) => viagens.filter((v) => vivo(v) && v.malaPronta && v.inicio && v.malaPronta <= v.inicio && depois(v.malaPronta)).length;
export const paisesNovos = (paises, depois) => paises.filter((p) => vivo(p) && p.status === 'fui' && depois(p.desde)).length;
// capítulo do Diário do Vale para cada país novo (texto fixo por país: o mesmo em qualquer aparelho)
const CAP = [
  (n) => `Cruzei a fronteira de ${n}. Do outro lado, ninguém tinha ouvido falar dos Ocos, e o céu parecia mais largo.`,
  (n) => `${n}: anotei o nome no mapa do Refúgio com tinta nova. A Lavinia guardou uma pedra do caminho para a estante.`,
  (n) => `Em ${n} as pessoas ainda contam histórias de antes da Queda. Voltei com a mochila mais leve e a cabeça cheia.`,
  (n) => `Chegamos a ${n} pela estrada velha. Cada placa enferrujada virou uma lembrança que o Vale não tem.`
];
export function capituloPais(p) { let h = 0; for (const c of String(p.id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return CAP[h % CAP.length](p.nome || 'um país novo'); }
