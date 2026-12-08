// NOTIFICAÇÕES (v2.5): o app monta os lembretes dos próximos 2 dias e manda a lista para o servidor (Cloudflare).
// O servidor, a cada minuto, cutuca os aparelhos inscritos; o service worker busca o texto em /push/devidos e mostra.
// Lembrete já cumprido some porque a lista é refeita ao abrir/sair do app e a cada 10 min com o app aberto.
// Configuração (meta 'notifCfg') sincroniza entre aparelhos; a inscrição é de cada aparelho (localStorage).
import { db, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';
import { DUO_IDS } from './estudos-servico.js';
import * as EH from './estudos-hub.js';
import { planoDe, proximoDiaUtil } from './trabalho-servico.js';

export const LEMBRETES = [
  { k: 'xadrez', n: 'Desafio de xadrez', s: 'só nos dias de xadrez · some se já fez', h: '21:00' },
  { k: 'alemao', n: 'Alemão e Xadrez (22h15)', s: 'se a missão ainda estiver pendente', h: '22:00' },
  { k: 'encerrar', n: 'Encerrar o dia (Trabalho)', s: 'dias úteis · se ainda não planejou amanhã', h: '20:30' },
  { k: 'chamados', n: 'Chamados pendentes', s: 'Chamados do Rádio de hoje ainda abertos', h: '19:00' },
  { k: 'revisoes', n: 'Revisões do caderno', s: 'quando houver perguntas vencendo', h: '19:30', off: true },
  { k: 'expedicao', n: 'Expedição da semana', s: 'sábado, se faltar alguma etapa', h: '10:00' },
  { k: 'datas', n: 'Data especial', s: 'no próprio dia', h: '08:00' },
  { k: 'pomodoro', n: 'Fim do Pomodoro', s: 'quando o app está em segundo plano', h: '' }
];
const PADRAO = () => ({ ativo: false, itens: Object.fromEntries(LEMBRETES.map((l) => [l.k, { on: !l.off, h: l.h }])), silencio: { on: true, de: '23:00', ate: '07:00' }, viagem: true });
export async function lerCfg() {
  const c = await db.meta.get('notifCfg'), p = PADRAO();
  return c ? { ...p, ...c, itens: { ...p.itens, ...(c.itens || {}) }, silencio: { ...p.silencio, ...(c.silencio || {}) } } : p;
}
export async function salvarCfg(c) {
  await db.meta.put({ ...JSON.parse(JSON.stringify(c)), chave: 'notifCfg', atualizadoEm: agora() });
  sincronizar(true);
}

// ---------- servidor ----------
async function servidor() { const s = await db.meta.get('onlineCfg'); return s?.url && s?.segredo ? s : null; }
async function chamar(caminho, corpo) {
  const s = await servidor(); if (!s) throw new Error('Configure o servidor em Finanças › Ajustes › Banco conectado');
  const r = await fetch(s.url + caminho, corpo ? { method: 'POST', headers: { 'X-Chave': s.segredo, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), keepalive: true } : { headers: { 'X-Chave': s.segredo } });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.erro) throw new Error(j.erro === 'rota desconhecida' ? 'Atualize o código do servidor no Cloudflare' : j.erro || 'servidor respondeu ' + r.status);
  return j;
}
export const temServidor = async () => !!(await servidor());

// ---------- este aparelho ----------
const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
export const suportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const permissao = () => (suportado() ? Notification.permission : 'indisponivel');
export const inscrito = () => !!LS('notifAparelho');
const idAparelho = () => { let x = LS('notifId'); if (!x) { x = 'ap-' + Math.random().toString(36).slice(2, 10); LS('notifId', x); } return x; };
const nomeAparelho = () => (/Android|iPhone|Mobile/i.test(navigator.userAgent) ? 'celular' : 'computador');
const b64uBytes = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
// o service worker precisa do endereço e da chave para buscar o texto do lembrete
async function guardarParaSW() { const s = await servidor(); if (s && 'caches' in window) await (await caches.open('notif')).put('./notif-cfg', new Response(JSON.stringify({ url: s.url, chave: s.segredo }))); }

export async function ativarAparelho() {
  if (!suportado()) throw new Error('Este navegador não aceita notificações');
  if (!(await servidor())) throw new Error('Configure o servidor em Finanças › Ajustes › Banco conectado');
  const p = await Notification.requestPermission();
  if (p !== 'granted') throw new Error(p === 'denied' ? 'Notificações bloqueadas: libere nas configurações do navegador para este site' : 'Permissão não concedida');
  const { publica } = await chamar('/push/chave');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && LS('notifPub') !== publica) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBytes(publica) });
  await chamar('/push/inscrever', { id: idAparelho(), nome: nomeAparelho(), sub: sub.toJSON() });
  LS('notifPub', publica); LS('notifAparelho', { id: idAparelho(), desde: hojeStr() });
  await guardarParaSW();
  const c = await lerCfg(); if (!c.ativo) await salvarCfg({ ...c, ativo: true }); else await sincronizar(true);
}
export async function desativarAparelho() {
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch { /* segue */ }
  try { await chamar('/push/sair', { id: idAparelho() }); } catch { /* servidor fora: a inscrição morre sozinha */ }
  try { localStorage.removeItem('notifAparelho'); } catch { /* */ }
}
export const testar = () => chamar('/push/teste', { id: idAparelho() });

// ---------- planejamento ----------
const quando = (d, h) => new Date(d + 'T' + h + ':00').getTime();
const noSilencio = (ms, s) => {
  if (!s?.on) return false;
  const d = new Date(ms), m = d.getHours() * 60 + d.getMinutes(), de = +s.de.slice(0, 2) * 60 + +s.de.slice(3), ate = +s.ate.slice(0, 2) * 60 + +s.ate.slice(3);
  return de <= ate ? m >= de && m < ate : m >= de || m < ate;
};
const DIAUTIL = (d) => ![0, 6].includes(new Date(d + 'T12:00').getDay());
export async function planejar(cfg) {
  cfg ||= await lerCfg();
  const hoje = hojeStr(), dias = [hoje, somaDias(hoje, 1)], agoraMs = Date.now(), I = cfg.itens, r = [];
  const [viagens, desafios, notas, planos, tarefasW, datas, marc] = await Promise.all([
    db.viagens.toArray(), db.eDesafio.toArray(), db.eNotas.toArray(), db.wPlanos.toArray(), db.wTarefas.count(),
    db.meta.get('datasEspeciais'), db.marcacoes.where('data').equals(hoje).toArray()]);
  const feitosDesafio = EH.diasDesafio(desafios), jogo = LS('notifJogo') || {};
  const emViagem = (d) => viagens.some((v) => !v.excluido && v.inicio <= d && d <= v.fim);
  const add = (k, d, titulo, corpo, url) => { if (!I[k]?.on || !I[k].h) return; const q = quando(d, I[k].h); if (q > agoraMs) r.push({ id: k + '|' + d, quando: q, titulo, corpo, url }); };
  for (const d of dias) {
    if (cfg.viagem && emViagem(d)) continue;
    const eHoje = d === hoje;
    if (EH.diaDeXadrez(d) && !feitosDesafio.has(d)) add('xadrez', d, 'Desafio de xadrez', 'Hoje é dia de xadrez: o desafio diário ainda está aberto.', 'xadrez');
    if (!eHoje || !marc.some((m) => DUO_IDS.includes(m.atividadeId) && m.valor === 'f')) add('alemao', d, 'Alemão e Xadrez', 'A missão das 22h15 ainda está pendente.', 'rotina');
    if (tarefasW && DIAUTIL(d) && !planoDe(planos, proximoDiaUtil(d))) add('encerrar', d, 'Encerrar o dia', 'Escolha as 3 missões de amanhã na Oficina antes de dormir.', 'trabalho');
    if (eHoje && jogo.data === hoje && jogo.radioPend > 0) add('chamados', d, 'Chamados no rádio', jogo.radioPend === 1 ? '1 Chamado de hoje ainda está aberto.' : jogo.radioPend + ' Chamados de hoje ainda estão abertos.', 'radio');
    const nRev = EH.devidas(notas, d).length; if (nRev) add('revisoes', d, 'Revisões do caderno', nRev === 1 ? '1 pergunta para revisar hoje.' : nRev + ' perguntas para revisar hoje.', 'evolucao');
    if (new Date(d + 'T12:00').getDay() === 6 && !(jogo.expDom === somaDias(d, -6) && jogo.expFalta === 0)) add('expedicao', d, 'Expedição da semana', 'Último dia útil da expedição: confira as etapas que faltam no Rádio.', 'radio');
    for (const x of datas?.lista || []) if (!x.excluido && x.md === d.slice(5)) add('datas', d, 'Data especial', 'Hoje: ' + x.nome + '.', 'refugio');
  }
  const p = EH.lerPomo();
  if (I.pomodoro?.on && p && !p.pausado && p.inicio) { const fim = agoraMs + EH.restante(p) * 1000; if (fim > agoraMs + 20e3) r.push({ id: 'pomo|' + p.inicio + '|' + p.fase + p.ciclo, quando: fim, titulo: p.fase === 'foco' ? 'Fim do foco' : 'Fim da pausa', corpo: p.fase === 'foco' ? 'Bloco de foco concluído. Hora da pausa.' : 'Pausa encerrada. Bora para o próximo bloco.', url: p.alvo?.tipo === 'trabalho' ? 'trabalho' : 'evolucao' }); }
  return r.filter((x) => !noSilencio(x.quando, cfg.silencio)).sort((a, b) => a.quando - b.quando);
}

// envia a lista ao servidor só quando mudou (poupa o limite gratuito do Cloudflare)
let ocupado = false;
export async function sincronizar(forcar = false) {
  if (ocupado) return; ocupado = true;
  try {
    const cfg = await lerCfg(); if (!(await servidor())) return;
    const itens = cfg.ativo ? await planejar(cfg) : [];
    const assin = JSON.stringify(itens);
    if (!forcar && LS('notifEnviado') === assin) return;
    await chamar('/push/plano', { itens }); LS('notifEnviado', assin);
    if (inscrito()) await guardarParaSW();
  } catch { /* sem internet: tenta na próxima */ } finally { ocupado = false; }
}
export function iniciarNotificacoes() {
  setTimeout(() => sincronizar(), 6000);
  setInterval(() => { if (document.visibilityState === 'visible') sincronizar(); }, 10 * 60e3);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sincronizar(); });
  window.addEventListener('pomo-mudou', () => setTimeout(() => sincronizar(), 300));
}
