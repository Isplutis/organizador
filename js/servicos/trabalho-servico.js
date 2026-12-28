// Trabalho (Fase 11 · "Oficina do Posto"): quadro de tarefas e caixa de entrada, missões do dia (escolhidas na noite anterior),
// horas por tipo de atividade e revisão da semana. Tabelas claras (sincronizam); não entra na Rotina.
import { db, uid, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';
import { ehUtil } from './folgas.js';

const vivo = (x) => x && !x.excluido;
export const PRIORIDADES = { urgente: { n: 'Urgente', cor: '#E8695C' }, importante: { n: 'Importante', cor: '#F2A24A' }, espera: { n: 'Pode esperar', cor: '#B3AA9C' } };
export const STATUS = { afazer: 'A fazer', fazendo: 'Fazendo', feito: 'Feito' };
export const TIPOS = { analise: { n: 'Análise', cor: '#C9A27A' }, dev: { n: 'Desenvolvimento', cor: '#6FB3C8' }, reuniao: { n: 'Reuniões', cor: '#E2B6C4' }, comunicacao: { n: 'Comunicação', cor: '#8FC27A' }, outro: { n: 'Outro', cor: '#B3AA9C' } };
export const ORIGENS = { superior: 'Superior', email: 'E-mail', teams: 'Teams', reuniao: 'Reunião', eu: 'Eu' };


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

// vencem até o próximo dia útil (na sexta, inclui o fim de semana e a segunda)
export const prazosDeAmanha = (tarefas, hoje = hojeStr()) => tarefas.filter((t) => vivo(t) && !['feito', 'caixa'].includes(t.status) && t.prazo > hoje && t.prazo <= proximoDiaUtil(hoje)).sort((a, b) => a.prazo.localeCompare(b.prazo));

// ---------- missões do dia: as 3 escolhidas no "Encerrar o dia" anterior ----------
export const planoDe = (planos, dia) => planos.find((p) => vivo(p) && p.id === dia) || null;
export async function planejarAmanha({ ids, ondeParei = '', paraHoje = false }, hoje = hojeStr()) {
  const dia = paraHoje ? hoje : proximoDiaUtil(hoje);
  // trocar de manhã não apaga que o plano foi feito na véspera: o encerramento de ontem continua valendo
  const p = paraHoje ? await db.wPlanos.get(dia) : null, vespera = !!p && !p.excluido && !!p.definidoDia && p.definidoDia < dia, ja = new Date().toISOString();
  await db.wPlanos.put({ id: dia, ids: ids.slice(0, 3), definidoEm: vespera ? p.definidoEm : ja, definidoDia: vespera ? p.definidoDia : hoje, trocadoEm: vespera ? ja : null, ondeParei: ondeParei.trim() || (vespera ? p.ondeParei || '' : ''), excluido: false, atualizadoEm: agora() });
  return dia;
}
export function proximoDiaUtil(d) { let x = somaDias(d, 1); while (!ehUtil(x)) x = somaDias(x, 1); return x; }
const horaLocal = (iso) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
// valem XP: escolhidas na véspera ou trocadas de manhã, até as 11h (v2.23.0)
export const TROCA_ATE = 11 * 60;
export const valeXpPlano = (p) => !!p?.definidoDia && (p.trocadoEm ? horaLocal(p.trocadoEm) < TROCA_ATE : p.definidoDia < p.id || (p.definidoDia === p.id && horaLocal(p.definidoEm) < TROCA_ATE));
export function missoesStatus(plano, tarefas) {
  if (!plano) return null;
  const its = plano.ids.map((id) => tarefas.find((t) => t.id === id)).filter(Boolean);
  return { its, feitas: its.filter((t) => t.status === 'feito').length, total: plano.ids.length };
}

// ---------- horas ----------
export async function lancarHoras({ data = hojeStr(), tipo = 'analise', minutos, tarefaId = '', origem = 'manual', nota = '', periodos = null }) {
  const m = Math.round(+minutos || 0); if (m < 1) return null;
  const id = uid(); await db.wHoras.put({ id, data, tipo, minutos: m, tarefaId, origem, nota, ...(periodos ? { periodos } : {}), excluido: false, atualizadoEm: agora() }); return id;
}
// grava os períodos editados na tarefa (v2.53.3). linhas: { hid, data, ini, fim, min }; sem hid = lançamento novo. Só mexe no que mudou
export async function salvarPeriodos(tarefaId, tipo, linhas, antes) {
  for (const h of antes) {
    const ls = linhas.filter((l) => l.hid === h.id); if (!ls.length) { await db.wHoras.update(h.id, { excluido: true, atualizadoEm: agora() }); continue; }
    const novo = { data: ls[0].data, minutos: ls.reduce((a, l) => a + l.min, 0), periodos: ls.every((l) => l.ini != null) ? ls.map((l) => [l.ini, l.fim]) : null };
    if (novo.data !== h.data || novo.minutos !== h.minutos || JSON.stringify(novo.periodos) !== JSON.stringify(h.periodos || null)) await db.wHoras.update(h.id, { ...novo, atualizadoEm: agora() });
  }
  for (const l of linhas.filter((x) => !x.hid)) await lancarHoras({ data: l.data, tipo, minutos: l.min, tarefaId, periodos: l.ini != null ? [[l.ini, l.fim]] : null });
}
export function horasPorTipo(horas, de, ate) { const r = {}; for (const h of horas.filter((x) => vivo(x) && x.data >= de && x.data <= ate)) r[h.tipo] = (r[h.tipo] || 0) + h.minutos; return r; }


// ---------- agenda (v2.26.0): blocos na grade, ini/dur em minutos ----------
export async function salvarBloco(b) {
  const id = b.id || uid(), atual = b.id ? await db.wAgenda.get(b.id) : null;
  await db.wAgenda.put({ ...(atual || {}), id, data: b.data, ini: +b.ini, dur: +b.dur, aberto: !!b.aberto, tarefaId: b.tarefaId, criadoEm: atual?.criadoEm || agora(), excluido: false, atualizadoEm: agora() });
}
export const excluirBloco = (id) => db.wAgenda.update(id, { excluido: true, atualizadoEm: agora() });
// fim do bloco em minutos (v2.53.3). Em aberto: vai até agora; se for de outro dia (ou ainda não começou), fica com a duração guardada
export const fimBloco = (b, hoje, agoraMin) => (b.aberto && b.data === hoje && agoraMin > b.ini ? agoraMin : b.ini + b.dur);
// períodos planejados por tarefa num trecho do dia (a0..a1 em minutos): { tarefaId: [[ini, fim]] }
export function planejadoNo(blocos, dia, a0, a1) {
  const r = {}; for (const b of blocos) if (vivo(b) && b.data === dia && b.ini < a1 && b.ini + b.dur > a0) (r[b.tarefaId] ||= []).push([Math.max(b.ini, a0), Math.min(b.ini + b.dur, a1)]);
  return r;
}
// ---------- check-ins (v2.26.0): almoço registra a manhã; encerrar registra a tarde ----------
export const PERIODOS = { manha: { n: 'de manhã', ini: 9 * 60 + 30, fim: 12 * 60 + 30 }, tarde: { n: 'à tarde', ini: 13 * 60 + 30, fim: null } };
export const checkinFeito = (horas, dia, per) => horas.some((h) => vivo(h) && h.data === dia && h.origem === 'checkin-' + per);
export async function registrarCheckin(dia, per, itens) { for (const x of itens) await lancarHoras({ data: dia, tipo: x.tipo, minutos: x.minutos, tarefaId: x.tarefaId, origem: 'checkin-' + per, periodos: x.periodos }); }
// divide o tempo livre de a0 a a1 (fora dos períodos fixos) em n partes iguais e seguidas; cada parte é uma lista de [ini, fim] em minutos
export function repartir(a0, a1, fixos, n) {
  const livres = []; let c = a0;
  for (const [i, f] of fixos.filter(([i, f]) => f > a0 && i < a1).sort((x, y) => x[0] - y[0])) { if (i > c) livres.push([c, i]); c = Math.max(c, f); }
  if (c < a1) livres.push([c, a1]);
  const tot = livres.reduce((a, [i, f]) => a + f - i, 0);
  return Array.from({ length: n }, (_, k) => { const de = Math.round(tot * k / n), ate = Math.round(tot * (k + 1) / n), r = []; let p = 0;
    for (const [i, f] of livres) { const x = Math.max(de, p), y = Math.min(ate, p + f - i); if (y > x) r.push([i + x - p, i + y - p]); p += f - i; } return r; });
}
export function sobrepostos(periodos) { const o = [...periodos].sort((a, b) => a[0] - b[0]); let fim = -1; for (const [i, f] of o) { if (i < fim) return true; fim = Math.max(fim, f); } return false; }
// urgência: troca uma missão por outra sem mexer em quando o plano foi escolhido (o XP continua valendo)
export async function trocarMissao(plano, saiId, entraId) {
  await db.wPlanos.put({ ...plano, ids: plano.ids.map((id) => (id === saiId ? entraId : id)), trocasUrgentes: (plano.trocasUrgentes || 0) + 1, atualizadoEm: agora() });
}

// ---------- revisão da semana (sexta) ----------
export const sextaDe = (d) => { const dow = new Date(d + 'T12:00').getDay(); return somaDias(d, (5 - dow + 7) % 7 - (dow === 6 ? 7 : 0)); };
export async function salvarRevisao(v, hoje = hojeStr()) { const id = sextaDe(hoje); await db.wRevisao.put({ ...JSON.parse(JSON.stringify(v)), id, feitoEm: hoje, excluido: false, atualizadoEm: agora() }); return id; }

// ---------- jogo ----------
// missões do dia cumpridas: +60 XP de Disciplina (sexta: baú) · revisão da semana: baú
// encerrar o dia até as 21h (dias úteis): missão do Turno (pesa na moral, a partir do primeiro planejamento)
// v2.26.0: check-in da manhã e da tarde +10 XP cada · dia planejado na agenda (2+ blocos criados até as 09:30) +15 XP Foco ·
// semana com os 10 check-ins dos dias úteis: baú na sexta
export function bonusTrabalho({ tarefas = [], planos = [], horas = [], revisoes = [], agenda = [] }, inicio = '', hoje = hojeStr()) {
  const r = {}, add = (d, it) => { if (d && d < hoje && (!inicio || d >= inicio)) (r[d] ||= []).push(it); };
  const chk = {}; for (const h of horas.filter((x) => vivo(x) && /^checkin-/.test(x.origem || ''))) (chk[h.data] ||= new Set()).add(h.origem);
  for (const [d, s] of Object.entries(chk)) add(d, { id: 'trabchk|' + d, area: 'disciplina', xp: 10 * s.size, rec: 2 * s.size });
  const ag = {}; for (const b of agenda.filter((x) => vivo(x) && x.criadoEm && new Date(x.criadoEm) <= new Date(x.data + 'T09:30'))) ag[b.data] = (ag[b.data] || 0) + 1;
  for (const [d, n] of Object.entries(ag)) if (n >= 2) add(d, { id: 'trabagenda|' + d, area: 'foco', xp: 15, rec: 3 });
  for (const d of Object.keys(chk)) { if (new Date(d + 'T12:00').getDay() !== 5) continue; let ok = true; for (let i = 0; i < 5; i++) if (ehUtil(somaDias(d, -i)) && (chk[somaDias(d, -i)]?.size || 0) < 2) ok = false; if (ok) add(d, { id: 'trabsemchk|' + d, area: 'disciplina', xp: 30, rec: 10, bau: true }); }
  for (const p of planos.filter(vivo)) {
    if (!valeXpPlano(p)) continue; // só vale o que foi escolhido na véspera ou até as 11h do dia
    const st = missoesStatus(p, tarefas); if (!st || !st.total) continue;
    const ok = st.its.length === st.total && st.its.every((t) => t.status === 'feito' && t.feitoEm && t.feitoEm <= p.id);
    if (ok) add(p.id, { id: 'trabmis|' + p.id, area: 'disciplina', xp: 60, rec: 12, bau: new Date(p.id + 'T12:00').getDay() === 5 });
  }
  for (const v of revisoes.filter(vivo)) add(v.feitoEm, { id: 'trabrev|' + v.id, area: 'disciplina', xp: 40, rec: 10, bau: true });
  // encerrar o dia como missão (dias úteis desde o primeiro planejamento)
  const vivos = planos.filter(vivo); if (vivos.length) {
    const prim = vivos.map((p) => p.definidoDia || p.id).sort()[0];
    for (let d = prim; d < hoje; d = somaDias(d, 1)) {
      if (!ehUtil(d)) continue;
      const p = vivos.find((x) => x.definidoDia === d);
      add(d, { id: 'trabenc|' + d, area: 'disciplina', bonus: false, feito: !!p && horaLocal(p.definidoEm) <= 21 * 60 });
    }
  }
  return r;
}
