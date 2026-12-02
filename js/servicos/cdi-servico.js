// CDI diário (Banco Central, série SGS 12: taxa % ao dia). Guardado em meta 'cdiCache' { fatores: {AAAA-MM-DD: taxa}, ate, buscadoEm }.
// Busca no máximo 1x por dia; se falhar (sem internet), segue com o último conhecido.
import { db, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';

export async function lerCDI() { return (await db.meta.get('cdiCache')) || { fatores: {}, ate: null, buscadoEm: null }; }
const br = (s) => s.split('-').reverse().join('/'), iso = (s) => s.split('/').reverse().join('-');

export async function atualizarCDI(desde) {
  const c = await lerCDI(), hoje = hojeStr();
  if (c.buscadoEm && c.buscadoEm.slice(0, 10) === hoje && (!desde || Object.keys(c.fatores).some((d) => d <= desde))) return c;
  const ini = [desde || somaDias(hoje, -400), c.ate ? somaDias(c.ate, -5) : null].filter(Boolean).sort()[0];
  const inicio = Object.keys(c.fatores).length && c.ate && (!desde || Object.keys(c.fatores).sort()[0] <= desde) ? somaDias(c.ate, -5) : ini;
  try {
    const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=${br(inicio)}&dataFinal=${br(hoje)}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const lista = await r.json();
    const fatores = { ...c.fatores };
    for (const x of lista) fatores[iso(x.data)] = parseFloat(String(x.valor).replace(',', '.'));
    const ate = Object.keys(fatores).sort().pop() || null;
    const novo = { fatores, ate, buscadoEm: agora() };
    await db.meta.put({ chave: 'cdiCache', ...novo, atualizadoEm: agora() });
    return novo;
  } catch (e) { console.warn('CDI indisponível', e.message); return c; }
}
// CDI anualizado do último dia conhecido (para exibir "CDI 14,90% a.a.")
export function cdiAnual(c) { const t = c?.ate ? c.fatores[c.ate] : null; return t != null ? (Math.pow(1 + t / 100, 252) - 1) * 100 : null; }
