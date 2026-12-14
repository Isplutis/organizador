// Estudos e Trabalho (v2.21.0): desafio diário de xadrez, bônus do jogo por aula concluída e o Pomodoro do Trabalho.
import { db } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';
import { duoIdioma } from './estudos-servico.js';

const agora = () => new Date().toISOString();

// ---------- desafio diário de xadrez ----------
export const DESAFIO_URL = 'https://www.chess.com/daily-chess-puzzle';
export async function marcarDesafio(data, feito) {
  await db.eDesafio.put({ id: data, data, atualizadoEm: agora(), excluido: !feito });
}
export const diasDesafio = (regs) => new Set(regs.filter((r) => !r.excluido).map((r) => r.id));
// v2.6.0 (13/12): o desafio vale TODO dia (chess.com e Duolingo); a sequência conta dias seguidos.
export const diaDeXadrez = (d) => duoIdioma(d) === 'Xadrez';
export function proximoDiaXadrez(hoje) { let d = somaDias(hoje, 1); for (let i = 0; i < 10 && !diaDeXadrez(d); i++) d = somaDias(d, 1); return d; }
// percorre os dias de 'ini' a 'fim' e chama f(dia, run) a cada dia marcado; run zera num dia de xadrez sem marcação
function percorrer(set, ini, fim, f) {
  let run = 0;
  for (let d = ini; d <= fim; d = somaDias(d, 1)) {
    if (set.has(d)) { run++; f && f(d, run); } else run = 0;
  }
  return run;
}
// sequência atual: conta até hoje (se feito) ou até ontem (hoje ainda dá tempo)
export function sequencia(set, hoje) {
  let d = set.has(hoje) ? hoje : somaDias(hoje, -1), n = 0;
  for (let i = 0; i < 800; i++, d = somaDias(d, -1)) { if (set.has(d)) n++; else break; }
  return n;
}
export function recordeSeq(set) {
  const L = [...set].sort(); if (!L.length) return 0; let m = 0;
  percorrer(set, L[0], L[L.length - 1], (d, run) => { m = Math.max(m, run); });
  return m;
}
export function ultimosDiasXadrez(hoje, n = 7) { const r = []; for (let i = n - 1; i >= 0; i--) r.push(somaDias(hoje, -i)); return r; }

// ---------- jogo: aulas concluídas e desafios viram bônus (só datas e contagens) ----------
export const FRAG = 10; // aulas por fragmento do Arquivo do Farol
export function bonusEstudos(aulas, desafios, hoje = hojeStr()) {
  const r = {}, add = (d, it) => (r[d] ||= []).push(it);
  const pags = aulas.filter((n) => !n.excluido && n.data < hoje).sort((a, b) => a.data.localeCompare(b.data) || (a.criadoEm || '').localeCompare(b.criadoEm || ''));
  pags.forEach((n, i) => add(n.data, { id: 'aula|' + n.id, area: 'foco', xp: 10, rec: 2, ...((i + 1) % FRAG === 0 ? { bau: true, xp: 40 } : {}) }));
  const set = diasDesafio(desafios), L = [...set].filter((x) => x < hoje).sort();
  if (L.length) percorrer(new Set(L), L[0], L[L.length - 1], (d, run) => add(d, { id: 'xdesafio|' + d, area: 'foco', xp: run % 7 === 0 ? 40 : 5, rec: run % 7 === 0 ? 15 : 1, ...(run % 7 === 0 ? { bau: true } : {}) }));
  return r;
}

// ---------- Pomodoro do Trabalho: fica no aparelho; cada bloco de foco vira horas lançadas ----------
const POMO = 'pomodoro';
// tempos preferidos do Pomodoro (ficam no aparelho)
const POMO_CFG = 'pomoCfg';
export const POMO_PADRAO = { foco: 25, pausa: 5, longa: 15, ciclos: 4 };
export const POMO_ATALHOS = [[25, 5, 15], [40, 8, 20], [50, 10, 25]];
export function lerPomoCfg() { try { return { ...POMO_PADRAO, ...(JSON.parse(localStorage.getItem(POMO_CFG)) || {}) }; } catch { return { ...POMO_PADRAO }; } }
export function salvarPomoCfg(c) { try { localStorage.setItem(POMO_CFG, JSON.stringify({ foco: +c.foco || 25, pausa: +c.pausa || 5, longa: +c.longa || 15, ciclos: +c.ciclos || 4 })); } catch { /* sem armazenamento */ } }
export function lerPomo() { try { const p = JSON.parse(localStorage.getItem(POMO)); return p?.alvo?.tipo === 'trabalho' ? p : null; } catch { return null; } } // sessões de estudo antigas (Evolução) são ignoradas
function gravarPomo(p) { try { if (p) localStorage.setItem(POMO, JSON.stringify(p)); else localStorage.removeItem(POMO); } catch { /* sem armazenamento */ } try { window.dispatchEvent(new Event('pomo-mudou')); } catch { /* */ } }
// alvo: { tipo: 'trabalho', tipoAtv, tarefaId, nome }
export function iniciarPomo({ alvo, metodoId, foco, pausa, ciclos = 4, longa = null }) {
  const p = { alvo, metodoId, foco, pausa, ciclos, longa: longa || Math.max(pausa * 3, 15), ciclo: 1, fase: 'foco', inicio: Date.now(), acum: 0, pausado: false, minFoco: 0, dia: hojeStr(), ideias: [] };
  gravarPomo(p); return p;
}
const durFase = (p) => (p.fase === 'foco' ? p.foco : (p.ciclo % 4 === 0 ? (p.longa || Math.max(p.pausa * 3, 15)) : p.pausa)) * 60;
export const segFase = (p) => (p.acum || 0) + (p.pausado || !p.inicio ? 0 : Math.floor((Date.now() - p.inicio) / 1000));
export const restante = (p) => Math.max(0, durFase(p) - segFase(p));
export const totalFase = durFase;
async function registrarFoco(p, minutos) {
  minutos = Math.round(minutos); if (minutos < 1) return;
  const { lancarHoras } = await import('./trabalho-servico.js');
  await lancarHoras({ data: p.dia || hojeStr(), tipo: p.alvo?.tipoAtv || 'analise', minutos, tarefaId: p.alvo?.tarefaId || '', origem: 'foco' });
}
// avança as fases vencidas (também depois de o app ficar fechado). Devolve { p, mudou }
export async function avancarPomo(p) {
  let mudou = false;
  while (p && !p.pausado && segFase(p) >= durFase(p)) {
    const fimFase = p.inicio + (durFase(p) - (p.acum || 0)) * 1000;
    if (p.fase === 'foco') { await registrarFoco(p, p.foco); p = { ...p, minFoco: p.minFoco + p.foco, fase: 'pausa' }; }
    else if (p.ciclo >= p.ciclos) { p = { ...p, fase: 'fim', pausado: true }; }
    else p = { ...p, fase: 'foco', ciclo: p.ciclo + 1 };
    p = { ...p, inicio: fimFase, acum: 0 }; mudou = true;
  }
  if (mudou) gravarPomo(p);
  return { p, mudou };
}
export function pausarPomo(p) { const n = { ...p, acum: segFase(p), pausado: true, inicio: null }; gravarPomo(n); return n; }
export function continuarPomo(p) { const n = { ...p, pausado: false, inicio: Date.now() }; gravarPomo(n); return n; }
export function pularPausa(p) { const n = { ...p, fase: 'foco', ciclo: p.ciclo + 1, acum: 0, inicio: Date.now(), pausado: false }; gravarPomo(n); return n; }
export function guardarIdeia(p, texto) { const n = { ...p, ideias: [...(p.ideias || []), texto] }; gravarPomo(n); return n; }
// encerra: registra o foco parcial e devolve o resumo (as ideias vão para a caixa de entrada do Trabalho)
export async function encerrarPomo(p) {
  let min = p.minFoco;
  if (p.fase === 'foco') { const parcial = Math.floor(segFase(p) / 60); await registrarFoco(p, parcial); min += parcial; }
  const { anotar } = await import('./trabalho-servico.js'); for (const t of p.ideias || []) await anotar(t);
  gravarPomo(null);
  return { minutos: min, alvo: p.alvo, metodoId: p.metodoId, ideias: (p.ideias || []).length };
}
