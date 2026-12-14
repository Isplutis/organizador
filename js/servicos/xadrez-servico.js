// Xadrez (v2.21.0): só o Chess.com. Lê o rating e as partidas dos últimos 3 meses (metas de partidas e troféus de rating).
import { db, agora } from '../db.js';
import { lerCfg } from './idiomas-servico.js';

// ---------- Chess.com (API pública, somente leitura, sem chave) ----------
const API = 'https://api.chess.com/pub/player/';
async function getJSON(caminho) {
  try { const r = await fetch(API + caminho); if (r.ok) return r.json(); if (r.status === 404) throw new Error('Usuário não encontrado no Chess.com'); } catch (e) { if (/não encontrado/.test(e.message)) throw e; }
  // plano B: via seu Worker do Cloudflare (se o navegador bloquear a chamada direta)
  const cfg = await db.meta.get('onlineCfg');
  if (!cfg?.url) throw new Error('Não consegui falar com o Chess.com');
  const r = await fetch(cfg.url.replace(/\/$/, '') + '/chesscom?p=' + encodeURIComponent(caminho), { headers: { 'X-Chave': cfg.chave || '' } });
  if (!r.ok) throw new Error('Chess.com indisponível (' + r.status + ')');
  return r.json();
}
const resultado = (r) => r === 'win' ? 'v' : ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'].includes(r) ? 'e' : 'd';
export async function atualizarChesscom() {
  const { chesscom } = await lerCfg(); const u = (chesscom || '').trim().toLowerCase();
  if (!u) throw new Error('Informe seu usuário do Chess.com');
  const stats = await getJSON(encodeURIComponent(u) + '/stats');
  const arq = await getJSON(encodeURIComponent(u) + '/games/archives');
  const meses = (arq.archives || []).slice(-3);
  let novas = 0;
  for (const url of meses) {
    const m = url.match(/games\/(\d{4})\/(\d{2})$/); if (!m) continue;
    const d = await getJSON(`${encodeURIComponent(u)}/games/${m[1]}/${m[2]}`);
    for (const g of d.games || []) {
      const eu = g.white?.username?.toLowerCase() === u ? 'white' : 'black', ele = eu === 'white' ? 'black' : 'white';
      const id = 'cc:' + (g.uuid || g.url);
      if (await db.xPartidas.get(id)) continue;
      await db.xPartidas.put({ id, criadoEm: agora(), atualizadoEm: agora(), excluido: false, data: new Date((g.end_time || 0) * 1000).toLocaleDateString('sv-SE'), cor: eu === 'white' ? 'w' : 'b', resultado: resultado(g[eu]?.result), adversario: g[ele]?.username, ratingAdv: g[ele]?.rating, meuRating: g[eu]?.rating,
        link: g.url, ritmo: g.time_class || '', origem: 'chesscom' });
      novas++;
    }
  }
  const r = (k) => stats[k]?.last?.rating ?? null;
  const resumo = { quando: agora(), rapida: r('chess_rapid'), blitz: r('chess_blitz'), bullet: r('chess_bullet'), diaria: r('chess_daily'), problemas: stats.tactics?.highest?.rating ?? null };
  await db.meta.put({ chave: 'chesscomCache', ...resumo, atualizadoEm: agora() });
  return { novas, resumo };
}
