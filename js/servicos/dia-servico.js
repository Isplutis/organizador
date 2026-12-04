// Rotina adaptativa: plano do dia (hora que acordou, tipo de dia, atividades puladas) e configuração dos tipos de dia.
// Metas: 'diaCfg' e 'diaPlano-AAAA-MM-DD' (sincronizam).
import { db, agora } from '../db.js';

export const CFG_PADRAO = {
  acordar: '06:30', deslocar: true, perguntar: true, revisar: true, revisaoHora: '21:00',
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
export async function salvarPlano(dia, p) { await db.meta.put({ ...JSON.parse(JSON.stringify(p)), chave: 'diaPlano-' + dia, atualizadoEm: agora() }); }
export const tipoPadrao = (cfg, dia) => { const dow = new Date(dia + 'T12:00').getDay(); return (cfg.tipos.find((t) => (t.dias || []).includes(dow)) || cfg.tipos[0])?.id || 'normal'; };
export const min = (h) => { const [a, b] = String(h || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
export const hhmm = (m) => { m = Math.max(0, Math.min(23 * 60 + 59, m)); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
// Aplica o plano às ocorrências de um dia: remove ocultas/puladas e desloca horários pelo horário em que acordou
export function aplicarPlano(ocs, plano, cfg) {
  if (!plano) return ocs;
  // plano da manhã dispensado: ainda vale o "Trabalho estendeu"
  if (plano.dispensado) return plano.trabalhoFim ? ajustarNoite(ocs, plano.trabalhoFim).sort((x, y) => (x.hora || '99').localeCompare(y.hora || '99') || x.a.nome.localeCompare(y.a.nome, 'pt-BR')) : ocs;
  const tipo = (cfg?.tipos || []).find((t) => t.id === plano.tipo);
  const fora = new Set([...(plano.pular || []), ...(tipo?.ocultar || [])]);
  const off = cfg?.deslocar !== false && plano.acordei && cfg?.acordar ? min(plano.acordei) - min(cfg.acordar) : 0;
  const fixas = plano.horas || {};
  let r = ocs.filter((o) => !fora.has(o.a.id)).map((o) => {
    if (!o.hora) return o;
    const h = fixas[o.a.id + '|' + o.hora] || horaPlanejada(o, off);
    return h !== o.hora ? { ...o, horaOrig: o.hora, hora: h } : o;
  });
  if (plano.trabalhoFim) r = ajustarNoite(r, plano.trabalhoFim);
  return r
    .sort((x, y) => (x.hora || '99').localeCompare(y.hora || '99') || x.a.nome.localeCompare(y.a.nome, 'pt-BR'));
}
// atividades que outra pessoa pode fazer (ex.: passear com a Lua) não acompanham a hora em que acordei
export const horaPlanejada = (o, off) => (o.hora && off && !o.a.outraPessoa ? hhmm(min(o.hora) + off) : o.hora);
export const amanha = (dia) => { const d = new Date(dia + 'T12:00'); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); };
export async function lerRevisao(dia) { return db.meta.get('revisao-' + dia); }
export async function marcarRevisao(dia, v) { await db.meta.put({ chave: 'revisao-' + dia, ...v, atualizadoEm: agora() }); }
export const deslocamento = (plano, cfg) => (cfg?.deslocar !== false && plano?.acordei && cfg?.acordar ? min(plano.acordei) - min(cfg.acordar) : 0);

// "Trabalho estendeu": reorganiza a noite a partir da hora em que parou de trabalhar.
// - atividade com noite 'fim' (Encerrar o trabalho) vai para a hora em que parou
// - 'estudo' começa 10 min depois e termina no máximo às 20:30 (encolhe; abaixo de 20 min sai do dia, sem contar falha)
// - 'fogueira' (tempo com a Lavinia) começa depois do estudo e fica protegida até Apagar as luzes
export const NOITE = { limiteEstudo: '20:30', minimoEstudo: 20, folga: 10, duracaoEstudo: 60 };
export function ajustarNoite(ocs, fim) {
  const f = min(fim), lim = min(NOITE.limiteEstudo);
  let fimEstudo = null;
  const r = [];
  for (const o of ocs) {
    const papel = o.a?.noite;
    if (papel === 'fim' && o.hora) { if (min(o.hora) < f) r.push({ ...o, horaOrig: o.horaOrig ?? o.hora, hora: fim }); else r.push(o); continue; }
    if (papel === 'estudo' && o.hora) {
      const ini = Math.max(min(o.hora), f + NOITE.folga), dur = Math.min(NOITE.duracaoEstudo, lim - ini);
      if (dur < NOITE.minimoEstudo) continue; // sai do dia: não é falha
      fimEstudo = ini + dur;
      r.push(ini !== min(o.hora) || dur < NOITE.duracaoEstudo ? { ...o, horaOrig: o.horaOrig ?? o.hora, hora: hhmm(ini), nota: dur < NOITE.duracaoEstudo ? `encurtado para ${dur} min` : '' } : o);
      continue;
    }
    r.push(o);
  }
  return r.map((o) => (o.a?.noite === 'fogueira' && o.hora && fimEstudo != null && min(o.hora) < fimEstudo ? { ...o, horaOrig: o.horaOrig ?? o.hora, hora: hhmm(fimEstudo) } : o));
}
export async function trabalhoEstendeu(dia, fim) { const p = (await lerPlanos())[dia] || {}; const { chave, ...resto } = p; await salvarPlano(dia, { ...resto, trabalhoFim: fim || null }); }
