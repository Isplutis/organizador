// Rotina adaptativa: plano do dia (hora que acordou, tipo de dia, atividades puladas) e configuração dos tipos de dia.
// Metas: 'diaCfg' e 'diaPlano-AAAA-MM-DD' (sincronizam).
import { db, agora } from '../db.js';
import { ehFolga } from './folgas.js';

export const CFG_PADRAO = {
  acordar: '06:30', perguntar: true, revisar: true, revisaoHora: '21:00',
  tipos: [
    { id: 'normal', nome: 'Normal', ic: '☀️', ocultar: [], dias: [1, 2, 3, 4, 5] },
    { id: 'home', nome: 'Home office', ic: '🏠', ocultar: [], dias: [] },
    { id: 'folga', nome: 'Folga', ic: '🌴', ocultar: [], dias: [0, 6] },
    { id: 'doente', nome: 'Doente', ic: '🤒', ocultar: [], dias: [] }
  ]
};
export async function lerCfg() { const c = await db.meta.get('diaCfg'); return { ...CFG_PADRAO, ...(c || {}), tipos: c?.tipos?.length ? c.tipos : CFG_PADRAO.tipos }; }
export async function salvarCfg(c) { await db.meta.put({ ...JSON.parse(JSON.stringify(c)), chave: 'diaCfg', atualizadoEm: agora() }); }
export async function lerPlanos() { const l = await db.meta.filter((m) => m.chave.startsWith('diaPlano-')).toArray(); return Object.fromEntries(l.map((m) => [m.chave.slice(9), m])); }
export async function salvarPlano(dia, p, quando = agora()) { await db.meta.put({ ...JSON.parse(JSON.stringify(p)), chave: 'diaPlano-' + dia, atualizadoEm: quando }); }
export const tipoPadrao = (cfg, dia) => { if (ehFolga(dia) && cfg.tipos.some((t) => t.id === 'folga')) return 'folga'; const dow = new Date(dia + 'T12:00').getDay(); return (cfg.tipos.find((t) => (t.dias || []).includes(dow)) || cfg.tipos[0])?.id || 'normal'; };
export const min = (h) => { const [a, b] = String(h || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
export const hhmm = (m) => { m = Math.max(0, Math.min(23 * 60 + 59, m)); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
// hora de acordar daquele dia: a de "Acordar" na Rotina (muda por dia da semana); sem ela, a de Ajustes
export const acordarDe = (ocs, cfg) => { const o = (ocs || []).find((x) => x.a?.id === 'r27-acordar' && x.hora); return o ? o.horaOrig ?? o.hora : cfg?.acordar || ''; };
// Aplica o plano às ocorrências de um dia: tira as ocultas/puladas ('id' ou 'id|hora') e troca os horários mudados à mão.
// v2.56.0: nenhum horário muda sozinho (nem por acordar tarde, nem por o trabalho estender)
export function aplicarPlano(ocs, plano, cfg) {
  if (!plano) return ocs;
  const tipo = plano.dispensado ? null : (cfg?.tipos || []).find((t) => t.id === plano.tipo);
  const fora = new Set(plano.dispensado ? [] : [...(plano.pular || []), ...(tipo?.ocultar || [])]), horas = plano.horas || {};
  return ocs.filter((o) => !fora.has(o.a.id) && !fora.has(o.a.id + '|' + o.hora)).map((o) => {
    if (!o.hora) return o;
    const k = o.a.id + '|' + o.hora, h = horas[k] || o.hora, fim = horas[k + '|fim'];
    return h !== o.hora || fim ? { ...o, horaOrig: o.hora, hora: h, ...(fim ? { fim } : {}) } : o;
  }).sort((x, y) => (x.hora || '99').localeCompare(y.hora || '99') || x.a.nome.localeCompare(y.a.nome, 'pt-BR'));
}
// horário (ou término, lado 'fim') de uma atividade só naquele dia; vazio volta ao normal
export async function mudarHora(dia, id, hora, novo, lado = '') {
  const p = (await db.meta.get('diaPlano-' + dia)) || { previsto: true, pular: [] }, horas = { ...(p.horas || {}) }, k = id + '|' + hora + (lado ? '|' + lado : '');
  if (novo && (lado || novo !== hora)) horas[k] = novo; else delete horas[k];
  await salvarPlano(dia, { ...p, horas });
}
export const amanha = (dia) => { const d = new Date(dia + 'T12:00'); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); };
export async function lerRevisao(dia) { return db.meta.get('revisao-' + dia); }
export async function marcarRevisao(dia, v) { await db.meta.put({ chave: 'revisao-' + dia, ...v, atualizadoEm: agora() }); }
