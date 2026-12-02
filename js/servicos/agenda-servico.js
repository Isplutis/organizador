// Compromissos do dia (extras do Bom dia/Revisão e aniversários já cadastrados): aparecem no To-Do, não contam no %.
import { db, uid, agora } from '../db.js';
import { difDias, pd } from './rotina-servico.js';

const diaSeg = (m, d) => { const [a, mm] = m.split('-').map(Number), ult = new Date(a, mm, 0).getDate(); return `${m}-${String(Math.min(d, ult)).padStart(2, '0')}`; };

export async function salvarCompromisso(c) {
  const base = { tipo: c.tipo, titulo: c.titulo.trim(), data: c.data, hora: c.tipo === 'aniv' ? '' : (c.hora || ''), repete: c.tipo === 'aniv' ? 'anual' : (c.repete || ''),
    anoNasc: c.tipo === 'aniv' ? (c.anoNasc || null) : null, local: (c.local || '').trim(), obs: (c.obs || '').trim(), atualizadoEm: agora(), excluido: false };
  if (c.id) { await db.aCompromissos.update(c.id, base); return c.id; }
  const id = uid(); await db.aCompromissos.add({ id, feitos: {}, criadoEm: agora(), ...base }); return id;
}
export async function marcarFeito(c, dia, feito) {
  const feitos = { ...(c.feitos || {}) }; if (feito) feitos[dia] = true; else delete feitos[dia];
  await db.aCompromissos.update(c.id, { feitos, atualizadoEm: agora() });
}

function ocorre(c, s) {
  if (s < c.data && c.tipo !== 'aniv') return false;
  if (!c.repete) return c.data === s;
  if (c.repete === 'semanal') return difDias(s, c.data) % 7 === 0;
  if (c.repete === 'mensal') return diaSeg(s.slice(0, 7), +c.data.slice(8, 10)) === s;
  if (c.repete === 'anual') return c.data.slice(5) === s.slice(5) || (c.data.slice(5) === '02-29' && s.slice(5) === '02-28' && new Date(+s.slice(0, 4), 1, 29).getMonth() !== 1);
  return false;
}

// Monta os itens de um dia. ctx traz os dados já carregados (Finanças entra só com nomes, sem valores).
export function itensDoDia(s, ctx) {
  const out = [];
  for (const c of ctx.compromissos) {
    if (c.excluido || !ocorre(c, s)) continue;
    if (c.tipo === 'aniv') { const idade = c.anoNasc ? +s.slice(0, 4) - c.anoNasc : null; out.push({ k: 'c' + c.id + s, cor: 'aniv', hora: '', titulo: `🎂 ${c.titulo}${idade ? ' faz ' + idade + ' anos' : ''}`, sub: c.obs, comp: c }); }
    else out.push({ k: 'c' + c.id + s, cor: 'comp', hora: c.hora, titulo: c.titulo, sub: [c.local, c.obs].filter(Boolean).join(' · '), comp: c, feito: !!c.feitos?.[s], podeFeito: true });
  }
  return out.sort((a, b) => (a.hora || '99:99').localeCompare(b.hora || '99:99') || (a.cor === 'rotina') - (b.cor === 'rotina'));
}

export { pd };
