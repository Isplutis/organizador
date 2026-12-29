// Estudos e Trabalho (v2.21.0): desafio diário de xadrez e bônus do jogo por aula concluída.
import { db } from '../db.js';
import { hojeStr, somaDias, marcar, XAD_IDS } from './rotina-servico.js';
import { duoIdioma } from './estudos-servico.js';

const agora = () => new Date().toISOString();

// ---------- desafio diário de xadrez ----------
export const DESAFIO_URL = 'https://www.chess.com/daily-chess-puzzle';
export async function marcarDesafio(data, feito) {
  // os desafios da Rotina (Duolingo e Chess.com) andam juntos com este
  const naRotina = (await db.atividades.bulkGet(XAD_IDS)).filter((a) => a && !a.excluido && !a.desativadoEm);
  if (naRotina.length) { for (const a of naRotina) await marcar(data, a.id, '', feito ? 'f' : null); return; }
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
