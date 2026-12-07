// Fase 10 · Alemão e Xadrez: imersão, Score do Duolingo, marcos de vocabulário, táticas seguidas, análise → caderno.
// Tabelas novas (claras, sincronizam): lImersao (registro de minutos em alemão) e lScore (Score do Duolingo por data).
import { db, uid, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';
import { salvarNota, novaPergunta } from './estudos-hub.js';

const vivo = (x) => x && !x.excluido;
export const TIPOS_IMERSAO = { podcast: '🎧 Podcast', serie: '📺 Série ou filme', musica: '🎵 Música', leitura: '📖 Leitura', conversa: '🗣️ Conversa', outro: '✨ Outro' };

// ---------- imersão ----------
export async function salvarImersao(v) { const id = v.id || uid(); await db.lImersao.put({ ...JSON.parse(JSON.stringify(v)), id, minutos: Math.max(1, Math.round(+v.minutos || 0)), excluido: false, atualizadoEm: agora() }); return id; }
export const excluirImersao = (id) => db.lImersao.update(id, { excluido: true, atualizadoEm: agora() });
export function minutosPorDia(imersao) { const m = {}; for (const x of imersao.filter(vivo)) m[x.data] = (m[x.data] || 0) + (+x.minutos || 0); return m; }

// ---------- Score do Duolingo ----------
export async function salvarScore(valor, data = hojeStr()) { const v = Math.round(+String(valor).replace(',', '.') * 10) / 10; if (!(v >= 0)) throw new Error('Score inválido'); await db.lScore.put({ id: 'sc-' + data, data, valor: v, excluido: false, atualizadoEm: agora() }); return v; }
export const scoreAtual = (scores) => { const l = scores.filter(vivo).sort((a, b) => a.data.localeCompare(b.data)); return l.length ? l[l.length - 1] : null; };
// ritmo para chegar ao alvo (padrão 30) até a data-alvo (padrão 31/10/2027)
export function planoScore(scores, alvo = 30, ate = '2027-10-31', hoje = hojeStr()) {
  const at = scoreAtual(scores)?.valor ?? null; if (at == null) return null;
  const meses = Math.max(1, (new Date(ate) - new Date(hoje)) / (30.4 * 864e5));
  const l = scores.filter(vivo).sort((a, b) => a.data.localeCompare(b.data)), ini = l.find((x) => x.data >= somaDias(hoje, -90)) || l[0];
  const dm = ini && ini.data < hoje ? (at - ini.valor) / Math.max(1, (new Date(hoje) - new Date(ini.data)) / (30.4 * 864e5)) : null;
  const precisa = Math.max(0, (alvo - at) / meses);
  return { atual: at, pct: Math.min(100, Math.round(at / alvo * 100)), precisa: Math.round(precisa * 10) / 10, ritmo: dm == null ? null : Math.round(dm * 10) / 10, noRitmo: dm == null ? null : dm >= precisa };
}

// ---------- marcos de vocabulário (25 palavras dominadas = baú) ----------
// a data em que cada marco foi alcançado fica gravada ao abrir o Alemão (meta 'aleMarcos'), como as metas concluídas
export async function registrarMarcosVocab(dominadas, hoje = hojeStr()) {
  const m = (await db.meta.get('aleMarcos')) || { chave: 'aleMarcos', marcos: {} };
  let mudou = false;
  for (let k = 25; k <= dominadas; k += 25) if (!m.marcos[k]) { m.marcos[k] = hoje; mudou = true; }
  if (mudou) await db.meta.put({ ...m, chave: 'aleMarcos', atualizadoEm: agora() });
}

// ---------- análise de partida → pergunta no caderno ----------
export async function licaoNoCaderno(p) {
  if (!p?.licao) return null;
  const dd = p.data.split('-').reverse().slice(0, 2).join('/');
  const ex = await db.eNotas.get('xl-' + p.id);
  return salvarNota({ ...(ex && !ex.excluido ? ex : {}), id: 'xl-' + p.id, data: ex?.data || p.data, trilha: 'xadrez', titulo: `Xadrez · partida de ${dd}${p.abertura ? ' (' + p.abertura + ')' : ''}`, frase: p.licao,
    perguntas: ex && !ex.excluido && ex.perguntas?.length ? ex.perguntas.map((q) => ({ ...q, r: p.licao })) : [{ ...novaPergunta(`Partida de ${dd}${p.abertura ? ' · ' + p.abertura : ''}: qual foi o erro e o que fazer da próxima vez?`), r: p.licao }] });
}

// ---------- jogo ----------
export function diasTaticas(treinos) { const m = {}; for (const t of treinos.filter(vivo)) if (t.tipo === 'padrao') m[t.data] = (m[t.data] || 0) + 1; return m; }
// bônus: imersão (cada 30 min no dia = +20 XP de Foco), marcos de vocabulário (baú + Conhecimento), 7 dias seguidos com 10 táticas (baú)
export function bonusFrentes({ imersao = [], marcos = {}, treinos = [] }, inicio = '', hoje = hojeStr()) {
  const r = {}, add = (d, it) => { if (d && d < hoje && (!inicio || d >= inicio)) (r[d] ||= []).push(it); };
  for (const [d, min] of Object.entries(minutosPorDia(imersao))) { const n = Math.min(4, Math.floor(min / 30)); if (n) add(d, { id: 'imersao|' + d, area: 'foco', xp: 20 * n, rec: 4 * n }); }
  for (const [k, d] of Object.entries(marcos || {})) add(d, { id: 'vocab|' + k, area: 'foco', xp: 80, rec: 15, bau: true });
  const dt = diasTaticas(treinos); let seq = 0;
  const dias = Object.keys(dt).sort(); if (dias.length) for (let d = dias[0]; d < hoje; d = somaDias(d, 1)) { if ((dt[d] || 0) >= 10) { seq++; if (seq % 7 === 0) add(d, { id: 'taticas7|' + d, area: 'foco', xp: 60, rec: 10, bau: true }); } else seq = 0; }
  return r;
}
export const horasImersaoAno = (imersao, ano) => imersao.filter((x) => vivo(x) && String(x.data).startsWith(ano)).reduce((a, x) => a + (+x.minutos || 0), 0) / 60;
