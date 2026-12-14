// Alemão (v2.21.0): configuração (inclui o usuário do Chess.com), unidade atual do Duolingo e a voz em alemão.
import { db, uid, agora } from '../db.js';
import { hojeStr } from './rotina-servico.js';

// remove proxies do Vue antes de gravar no IndexedDB
const cru = (o) => JSON.parse(JSON.stringify(o ?? null));

// ---------- configuração ----------
export async function lerCfg() { return { chesscom: '', ...((await db.meta.get('idiomasCfg')) || {}) }; }
export async function salvarCfg(p) { const c = await lerCfg(); await db.meta.put({ ...cru(c), ...cru(p), chave: 'idiomasCfg', atualizadoEm: agora() }); }

// ---------- unidades ----------
export async function salvarUnidade(u) {
  u = cru(u);
  const base = { idioma: u.idioma || 'de', secao: +u.secao || 1, numero: +u.numero || 1, titulo: (u.titulo || '').trim(), status: u.status || 'andamento', notas: (u.notas || '').trim(), atualizadoEm: agora(), excluido: false };
  if (u.id) { await db.lUnidades.update(u.id, base); return u.id; }
  const id = uid(); await db.lUnidades.add({ id, criadoEm: agora(), inicio: hojeStr(), ...base }); return id;
}
export async function concluirUnidade(u, feita) { await db.lUnidades.update(u.id, { status: feita ? 'concluida' : 'andamento', fim: feita ? hojeStr() : null, atualizadoEm: agora() }); }
export const nomeUnidade = (u) => u ? `S${u.secao} · U${u.numero}${u.titulo ? ' — ' + u.titulo : ''}` : 'Sem unidade';

export function falar(texto, voz = 'de-DE', rate = 0.9) {
  try {
    if (!('speechSynthesis' in window) || !texto) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto); u.lang = voz; u.rate = rate;
    const v = speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith(voz.slice(0, 2).toLowerCase()));
    if (v) u.voice = v; speechSynthesis.speak(u); return true;
  } catch { return false; }
}
export const temVoz = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
