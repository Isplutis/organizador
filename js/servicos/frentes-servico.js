// Alemão (v2.21.0): Score do Duolingo (tabela lScore) e o ritmo até o Score 30.
import { db, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';

const vivo = (x) => x && !x.excluido;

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
