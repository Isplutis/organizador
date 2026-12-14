// Trabalho (Fase 11 · "Oficina do Posto"): quadro de tarefas e caixa de entrada, missões do dia (escolhidas na noite anterior),
// horas por tipo de atividade, blocos de foco, distrações e revisão da semana. Tabelas claras (sincronizam); não entra na Rotina.
import { db, uid, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';

const vivo = (x) => x && !x.excluido;
export const PRIORIDADES = { urgente: { n: 'Urgente', cor: '#E8695C' }, importante: { n: 'Importante', cor: '#F2A24A' }, espera: { n: 'Pode esperar', cor: '#B3AA9C' } };
export const STATUS = { afazer: 'A fazer', fazendo: 'Fazendo', feito: 'Feito' };
export const TIPOS = { analise: { n: 'Análise', cor: '#C9A27A' }, dev: { n: 'Desenvolvimento', cor: '#6FB3C8' }, reuniao: { n: 'Reuniões', cor: '#E2B6C4' }, comunicacao: { n: 'Comunicação', cor: '#8FC27A' }, outro: { n: 'Outro', cor: '#B3AA9C' } };
export const DISTRACOES = ['Celular', 'Mensagem', 'Ideia de outra tarefa', 'Fome ou sede', 'Barulho', 'Outra'];

// ---------- tarefas e caixa de entrada (status 'caixa') ----------
export async function salvarTarefa(t) {
  const id = t.id || uid(), atual = t.id ? await db.wTarefas.get(t.id) : null;
  const status = t.status || 'afazer';
  const feitoEm = status === 'feito' ? (atual?.status === 'feito' ? atual.feitoEm : hojeStr()) : null;
  await db.wTarefas.put({ ...(atual || {}), ...JSON.parse(JSON.stringify(t)), id, titulo: (t.titulo || '').trim(), prioridade: t.prioridade || atual?.prioridade || 'importante', tipo: t.tipo || atual?.tipo || 'outro', status, feitoEm, criadoEm: atual?.criadoEm || hojeStr(), excluido: false, atualizadoEm: agora() });
  return id;
}
export const anotar = (texto) => salvarTarefa({ titulo: texto, status: 'caixa', prioridade: 'importante' });
export const moverTarefa = async (t, status) => salvarTarefa({ ...t, status });
export const excluirTarefa = (id) => db.wTarefas.update(id, { excluido: true, atualizadoEm: agora() });
export const replanejar = (t, prazo) => salvarTarefa({ ...t, prazo, replanejadaEm: hojeStr(), vezesReplanejada: (t.vezesReplanejada || 0) + 1 });
export const atrasadas = (tarefas, hoje = hojeStr()) => tarefas.filter((t) => vivo(t) && t.status !== 'feito' && t.status !== 'caixa' && t.prazo && t.prazo < hoje).sort((a, b) => a.prazo.localeCompare(b.prazo));

// ---------- missões do dia: as 3 escolhidas no "Encerrar o dia" anterior ----------
export const planoDe = (planos, dia) => planos.find((p) => vivo(p) && p.id === dia) || null;
export async function planejarAmanha({ ids, ondeParei = '', paraHoje = false }, hoje = hojeStr()) {
  const dia = paraHoje ? hoje : proximoDiaUtil(hoje);
  await db.wPlanos.put({ id: dia, ids: ids.slice(0, 3), definidoEm: new Date().toISOString(), definidoDia: hoje, ondeParei: ondeParei.trim(), excluido: false, atualizadoEm: agora() });
  return dia;
}
export function proximoDiaUtil(d) { let x = somaDias(d, 1); while ([0, 6].includes(new Date(x + 'T12:00').getDay())) x = somaDias(x, 1); return x; }
const horaLocal = (iso) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
// valem XP: escolhidas na véspera ou trocadas de manhã, até as 11h (v2.23.0)
export const TROCA_ATE = 11 * 60;
export const valeXpPlano = (p) => !!p && !!p.definidoDia && (p.definidoDia < p.id || (p.definidoDia === p.id && horaLocal(p.definidoEm) < TROCA_ATE));
export function missoesStatus(plano, tarefas) {
  if (!plano) return null;
  const its = plano.ids.map((id) => tarefas.find((t) => t.id === id)).filter(Boolean);
  return { its, feitas: its.filter((t) => t.status === 'feito').length, total: plano.ids.length };
}

// ---------- horas e blocos de foco ----------
export async function lancarHoras({ data = hojeStr(), tipo = 'analise', minutos, tarefaId = '', origem = 'manual', nota = '' }) {
  const m = Math.round(+minutos || 0); if (m < 1) return null;
  const id = uid(); await db.wHoras.put({ id, data, tipo, minutos: m, tarefaId, origem, nota, excluido: false, atualizadoEm: agora() }); return id;
}
export function horasPorTipo(horas, de, ate) { const r = {}; for (const h of horas.filter((x) => vivo(x) && x.data >= de && x.data <= ate)) r[h.tipo] = (r[h.tipo] || 0) + h.minutos; return r; }
export const registrarDistracao = (tipo, texto = '') => db.wDistr.put({ id: uid(), data: hojeStr(), tipo, texto, excluido: false, atualizadoEm: agora() });

// ---------- revisão da semana (sexta) ----------
export const sextaDe = (d) => { const dow = new Date(d + 'T12:00').getDay(); return somaDias(d, (5 - dow + 7) % 7 - (dow === 6 ? 7 : 0)); };
export async function salvarRevisao(v, hoje = hojeStr()) { const id = sextaDe(hoje); await db.wRevisao.put({ ...JSON.parse(JSON.stringify(v)), id, feitoEm: hoje, excluido: false, atualizadoEm: agora() }); return id; }

// ---------- jogo ----------
// missões do dia cumpridas: +60 XP de Disciplina (sexta: baú) · bloco de foco: +15 XP (4 no dia: baú) · revisão da semana: baú
// encerrar o dia até as 21h (dias úteis): missão do Turno (pesa na moral, a partir do primeiro planejamento)
export function bonusTrabalho({ tarefas = [], planos = [], horas = [], revisoes = [] }, inicio = '', hoje = hojeStr()) {
  const r = {}, add = (d, it) => { if (d && d < hoje && (!inicio || d >= inicio)) (r[d] ||= []).push(it); };
  for (const p of planos.filter(vivo)) {
    if (!valeXpPlano(p)) continue; // só vale o que foi escolhido na véspera ou até as 11h do dia
    const st = missoesStatus(p, tarefas); if (!st || !st.total) continue;
    const ok = st.its.length === st.total && st.its.every((t) => t.status === 'feito' && t.feitoEm && t.feitoEm <= p.id);
    if (ok) add(p.id, { id: 'trabmis|' + p.id, area: 'disciplina', xp: 60, rec: 12, bau: new Date(p.id + 'T12:00').getDay() === 5 });
  }
  const blocos = {}; for (const h of horas.filter((x) => vivo(x) && x.origem === 'foco')) blocos[h.data] = (blocos[h.data] || 0) + 1;
  for (const [d, n] of Object.entries(blocos)) add(d, { id: 'trabfoco|' + d, area: 'disciplina', xp: 15 * Math.min(n, 8), rec: 3 * Math.min(n, 8), bau: n >= 4 });
  for (const v of revisoes.filter(vivo)) add(v.feitoEm, { id: 'trabrev|' + v.id, area: 'disciplina', xp: 40, rec: 10, bau: true });
  // encerrar o dia como missão (dias úteis desde o primeiro planejamento)
  const vivos = planos.filter(vivo); if (vivos.length) {
    const prim = vivos.map((p) => p.definidoDia || p.id).sort()[0];
    for (let d = prim; d < hoje; d = somaDias(d, 1)) {
      if ([0, 6].includes(new Date(d + 'T12:00').getDay())) continue;
      const p = vivos.find((x) => x.definidoDia === d);
      add(d, { id: 'trabenc|' + d, area: 'disciplina', bonus: false, feito: !!p && horaLocal(p.definidoEm) <= 21 * 60 });
    }
  }
  return r;
}
