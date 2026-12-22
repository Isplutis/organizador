// Números do Galaxy Watch digitados à noite (v2.48.0). Ficam na sDia, que já sincroniza e entra no backup:
//   'AAAA-MM-DD|relogio'  = atividade, sono e informações vitais do dia (campo vazio não é gravado)
//   'AAAA-MM-DD|estresse' = { pct: [4], v: [144 valores de 10 em 10 min ou null], pico } lidos do print; a imagem não é guardada
// As noites de antes (sSono: deitei/levantei) não são alteradas: entram no histórico só com a duração.
import { db, agora } from '../db.js';
import { minutosEntre } from './sono-servico.js';

export const FAIXAS = {
  score: [[0, 'Precisa de atenção', '#F0803C'], [60, 'Razoável', '#F3CF45'], [75, 'Boa', '#5CC46A'], [85, 'Excelente', '#4AA8F0'], [100]],
  antiox: [[0, 'Muito baixo', '#F0803C'], [50, 'Baixo', '#F3CF45'], [75, 'Adequado', '#4AA8F0'], [100]],
  ages: [[150, 'Baixo', '#4AA8F0'], [342, 'Adequado', '#5CC46A'], [376, 'Alto', '#F3CF45'], [568, 'Muito alto', '#F0803C'], [708]]
};
export const faixa = (k, v) => (v == null ? null : FAIXAS[k].slice(0, -1).filter((f) => v >= f[0]).pop() || FAIXAS[k][0]);

// [campo, nome, 'n' número | 'm' tempo em minutos, mínimo, máximo]
export const CAMPOS = {
  ativ: ['Atividade', [['passos', 'Passos', 'n', 0, 99999], ['ativo', 'Tempo ativo', 'm', 0, 1440], ['cal', 'Calorias da atividade (kcal)', 'n', 0, 9999], ['total', 'Total de calorias gastas (kcal)', 'n', 0, 15000], ['dist', 'Distância na atividade (km)', 'n', 0, 200]]],
  sono: ['Sono', [['score', 'Pontuação (0 a 100)', 'n', 0, 100], ['real', 'Tempo real de sono', 'm', 0, 1440], ['prof', 'Sono profundo', 'm', 0, 1440], ['rem', 'Sono REM', 'm', 0, 1440], ['acord', 'Acordado', 'm', 0, 1440], ['lat', 'Latência do sono', 'm', 0, 600]]],
  vit: ['Informações Vitais', [['antiox', 'Índice antioxidante (0 a 100)', 'n', 0, 100], ['ages', 'Índice AGEs (média diária)', 'n', 150, 708]]]
};
const TODOS = Object.values(CAMPOS).flatMap(([, l]) => l);

export const hm = (m) => { if (m == null) return '–'; m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
// vazio = null · inválido = NaN
export function lerTempo(txt) {
  const t = String(txt ?? '').trim().toLowerCase(); if (!t) return null;
  let m = t.match(/^(\d+)\s*[h:]\s*(\d{1,2})?\s*(m|min)?$/); if (m) return +(m[2] || 0) > 59 ? NaN : +m[1] * 60 + +(m[2] || 0);
  m = t.match(/^(\d+)\s*(m|min)?$/); return m ? +m[1] : NaN;
}
export function lerValor(txt) { // 7152 · 7.152 · 5,29 · 5.29
  const t = String(txt ?? '').trim(); if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return +t.replace(/\./g, '').replace(',', '.');
  return /^\d+([.,]\d+)?$/.test(t) ? +t.replace(',', '.') : NaN;
}
// textos do formulário → { v: valores, erros: { campo: texto } }
export function conferir(txt) {
  const v = {}, erros = {};
  for (const [c, , u, a, b] of TODOS) {
    if (!(c in txt)) continue;
    const q = (u === 'm' ? lerTempo : lerValor)(txt[c]); v[c] = q;
    if (q != null && !(q >= a && q <= b)) erros[c] = u === 'm' ? 'Use 7h12, 7:12 ou 432' : `De ${a} a ${b.toLocaleString('pt-BR')}`;
  }
  if (!erros.real && !erros.prof && !erros.rem && (v.prof || 0) + (v.rem || 0) > (v.real || 0)) erros.real = 'Menor que profundo + REM';
  if (!erros.cal && !erros.total && v.cal != null && v.total != null && v.cal > v.total) erros.total = 'Menor que as da atividade';
  return { v, erros };
}
export const leve = (x) => (x?.prof == null || x.real == null ? null : Math.max(0, x.real - x.prof - (x.rem || 0)));

// ---------- gravar ----------
export async function salvarDia(data, valores) {
  const id = data + '|relogio', ant = await db.sDia.get(id), r = { ...(ant && !ant.excluido ? ant : {}), id, data, tipo: 'relogio' };
  for (const [c] of TODOS) if (c in valores) { if (valores[c] == null) delete r[c]; else r[c] = valores[c]; }
  await db.sDia.put({ ...r, atualizadoEm: agora(), excluido: !TODOS.some(([c]) => r[c] != null) });
}
export async function salvarEstresse(data, { pct, pontos, pico }) {
  const v = Array(144).fill(null); for (const p of pontos) v[Math.round(p.h * 6)] = p.v;
  await db.sDia.put({ id: data + '|estresse', data, tipo: 'estresse', pct, v, pico: Math.round(pico * 60) / 60, atualizadoEm: agora(), excluido: false });
}
export const excluirEstresse = (data) => db.sDia.update(data + '|estresse', { excluido: true, atualizadoEm: agora() });
export const pontosDe = (est) => (est?.v || []).map((v, i) => ({ h: i / 6, v })).filter((p) => p.v != null);

// ---------- ler ----------
// junta tudo por dia: { 'AAAA-MM-DD': { passos…, est, fruta, creatina, detox, real, antigo } }
export function porDia(sDia, noites = []) {
  const D = {}, em = (d) => (D[d] ||= {});
  for (const r of sDia) {
    if (r.excluido) continue;
    if (r.tipo === 'relogio') { for (const [c] of TODOS) if (r[c] != null) em(r.data)[c] = r[c]; }
    else if (r.tipo === 'estresse') em(r.data).est = r;
    else em(r.data)[r.tipo] = r.n;
  }
  const velhas = {};
  for (const n of noites) if (!n.excluido && n.deitou && n.levantou) { const m = minutosEntre(n.deitou, n.levantou); if (m > 0) velhas[n.levantou.slice(0, 10)] = (velhas[n.levantou.slice(0, 10)] || 0) + m; }
  for (const d in velhas) { const x = em(d); if (x.real == null && x.score == null) { x.real = velhas[d]; x.antigo = true; } }
  return D;
}
export const METAS = { passos: 7000, ativo: 60, cal: 400 };
