// Futebol · "Rádio esportivo do Vale" (v2.9.0, pedido de 13/12/2026). Sem XP (decisão dele).
// Fonte: placar público da ESPN (grátis, ao vivo, sem conta; CORS liberado no github.io, testado em 13/12).
// shortcut: API não oficial da ESPN — se mudar ou bloquear, a aba mostra o erro e o resto do app segue; trocar de fonte só aqui.
import { db, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';

const BASE = 'https://site.api.espn.com/apis';
export const LIGAS = [
  { k: 'bra.1', n: 'Brasileirão' }, { k: 'eng.1', n: 'Premier League' }, { k: 'esp.1', n: 'La Liga' }, { k: 'uefa.champions', n: 'Champions League' },
  { k: 'conmebol.libertadores', n: 'Libertadores' }, { k: 'conmebol.sudamericana', n: 'Sul-Americana' }, { k: 'bra.copa_do_brazil', n: 'Copa do Brasil' }, { k: 'bra.camp.mineiro', n: 'Campeonato Mineiro' }
];
export const nomeLiga = (k) => LIGAS.find((l) => l.k === k)?.n || k;
const CFG_PADRAO = { ligas: LIGAS.map((l) => l.k), times: ['7632'] }; // 7632 = Atlético-MG na ESPN

export async function lerCfg() { const c = await db.meta.get('futCfg'); return { ...CFG_PADRAO, ...(c || {}) }; }
export async function salvarCfg(c) { await db.meta.put({ ligas: c.ligas, times: c.times, chave: 'futCfg', atualizadoEm: agora() }); }

// cache no aparelho: ao vivo/hoje 1 min, futuro 30 min, passado 6 h (a ESPN não tem limite publicado; isso evita excesso)
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* cheio: segue sem cache */ } };
async function buscar(url, ttlMs) {
  const k = 'fut|' + url, c = ler(k);
  if (c && Date.now() - c.t < ttlMs) return c.d;
  try {
    const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json(); gravar(k, { t: Date.now(), d }); return d;
  } catch (e) { if (c) return c.d; throw e; } // sem internet: usa o último que tinha
}

const time = (c) => ({ id: c.team?.id, nome: c.team?.shortDisplayName || c.team?.displayName || '?', abrev: c.team?.abbreviation || '', logo: c.team?.logo || '', gols: c.score ?? '', venceu: !!c.winner });
export function lerEvento(e, lg) {
  const comp = e.competitions?.[0] || {}, cs = comp.competitors || [], st = comp.status?.type || e.status?.type || {};
  return {
    id: e.id, lg, data: e.date, estado: st.state || 'pre', // pre | in | post
    detalhe: comp.status?.displayClock && st.state === 'in' ? (st.shortDetail || comp.status.displayClock) : st.shortDetail || '',
    casa: time(cs.find((c) => c.homeAway === 'home') || cs[0] || {}), fora: time(cs.find((c) => c.homeAway === 'away') || cs[1] || {}),
    local: comp.venue?.fullName || ''
  };
}
// jogos de um dia ('AAAA-MM-DD') nas ligas escolhidas. Devolve { jogos, erros: [ligas que falharam] }
// shortcut: usa o dia da ESPN (horário dos EUA); um jogo depois da meia-noite de Brasília pode aparecer no dia anterior
export async function jogosDoDia(dia, ligas, hoje = hojeStr()) {
  const ttl = dia === hoje ? 60e3 : dia > hoje ? 30 * 60e3 : 6 * 3600e3, jogos = [], erros = [];
  await Promise.all(ligas.map(async (lg) => {
    try { const d = await buscar(`${BASE}/site/v2/sports/soccer/${lg}/scoreboard?dates=${dia.replace(/-/g, '')}`, ttl); for (const e of d.events || []) jogos.push(lerEvento(e, lg)); }
    catch { erros.push(lg); }
  }));
  return { jogos, erros };
}
// ordem: seus times primeiro, depois ao vivo, depois pelo horário
export function ordenar(jogos, times = []) {
  const fav = (j) => (times.includes(j.casa.id) || times.includes(j.fora.id) ? 0 : 1), vivo = (j) => (j.estado === 'in' ? 0 : 1);
  return [...jogos].sort((a, b) => fav(a) - fav(b) || vivo(a) - vivo(b) || a.data.localeCompare(b.data));
}
export const ehFav = (j, times) => times.includes(j.casa.id) || times.includes(j.fora.id);
export const horaLocal = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const ondeAssistir = (j) => 'https://www.google.com/search?q=' + encodeURIComponent(`onde assistir ${j.casa.nome} x ${j.fora.nome} ${new Date(j.data).toLocaleDateString('pt-BR')}`);

export async function tabela(lg) {
  const d = await buscar(`${BASE}/v2/sports/soccer/${lg}/standings`, 3600e3);
  const grupos = (d.children?.length ? d.children : [d]).map((g) => ({
    nome: g.name || '',
    linhas: (g.standings?.entries || []).map((en) => {
      const s = Object.fromEntries((en.stats || []).map((x) => [x.name, x.displayValue ?? x.value]));
      return { id: en.team?.id, nome: en.team?.shortDisplayName || en.team?.displayName, logo: en.team?.logos?.[0]?.href || '', pos: +s.rank || 0, pts: s.points, j: s.gamesPlayed, v: s.wins, e: s.ties, d: s.losses, sg: s.pointDifferential };
    }).sort((a, b) => a.pos - b.pos)
  }));
  return grupos.filter((g) => g.linhas.length);
}
// dias para escolher: ontem, hoje e os próximos 6
export const diasAgenda = (hoje = hojeStr()) => Array.from({ length: 8 }, (_, i) => somaDias(hoje, i - 1));
