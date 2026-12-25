// NOTIFICAÇÕES (v2.5): o app monta os lembretes dos próximos 2 dias e manda a lista para o servidor (Cloudflare).
// O servidor, a cada minuto, cutuca os aparelhos inscritos; o service worker busca o texto em /push/devidos e mostra.
// Lembrete já cumprido some porque a lista é refeita ao abrir/sair do app e a cada 10 min com o app aberto.
// Configuração (meta 'notifCfg') sincroniza entre aparelhos; a inscrição é de cada aparelho (localStorage).
import { db, agora } from '../db.js';
import { hojeStr, somaDias, criarCalc, lerCfgAgua, versaoEm } from './rotina-servico.js';
import * as DS from './dia-servico.js';
import { lerCfg as lerCfgCasa, paraRotina } from './casa-servico.js';
import { cuidadosVencidos, itensRotina, lerCfg as lerCfgLua } from './lua-servico.js';
import { avisoLua } from './lavinia-servico.js';
import { avisoDe, nomeDe } from './passos-servico.js';
import { DUO_IDS } from './estudos-servico.js';
import * as EH from './estudos-hub.js';
import { planoDe, proximoDiaUtil, prazosDeAmanha } from './trabalho-servico.js';
import { ultimaPrevisao, horasDeChuva } from './clima-servico.js';
import { ehUtil } from './folgas.js';
import { sync } from '../sync.js';

export const LEMBRETES = [
  { k: 'xadrez', n: 'Desafio diário de xadrez', s: 'todo dia · chess.com e Duolingo · some se já fez', h: '21:00' },
  { k: 'alemao', n: 'Alemão e Xadrez', s: 'se a missão ainda estiver pendente', h: '22:00' },
  // v2.40.0: o dia de trabalho por hora (também ligados e desligados em Trabalho › Hoje)
  { k: 'missoes', n: 'Confirmar as 3 missões', s: 'Trabalho · dias úteis · some se já começou', h: '09:25' },
  { k: 'checkin', n: 'Check-in da manhã', s: 'Trabalho · dias úteis · some se já registrou', h: '12:30' }, // v2.26.0
  { k: 'cafe', n: 'Café e "a missão 1 andou?"', s: 'Trabalho · dias úteis', h: '16:00' },
  { k: 'prazos', n: 'Prazos que vencem amanhã', s: 'Trabalho · só se houver algum', h: '17:00' },
  { k: 'encerrar', n: 'Check-in da tarde e planejar amanhã', s: 'Trabalho · quarta às 19:00, por causa do futebol', h: '19:30' },
  { k: 'revisao', n: 'Revisão da semana', s: 'Trabalho · sexta · some se já fez', h: '20:30' },
  { k: 'gastos', n: 'Anotar os gastos do dia', s: 'todo dia · quarta às 19:15 · some se já marcou', h: '19:45' },
  { k: 'chamados', n: 'Chamados pendentes', s: 'Chamados do Rádio de hoje ainda abertos', h: '19:00' },
  { k: 'ocos', n: 'Defender a torre', s: 'Ocos em Cerco e a defesa de hoje ainda aberta', h: '19:00' }, // v2.23.0
  { k: 'expedicao', n: 'Expedição da semana', s: 'sábado, se faltar alguma etapa', h: '10:00' },
  { k: 'datas', n: 'Data especial', s: 'no próprio dia', h: '08:00' },
  // v2.5.2
  { k: 'agua', n: 'Água', s: 'antes de ficar abaixo do ritmo · repete a cada 1 h enquanto estiver abaixo', h: '', min: 15, minTxt: 'antes' },
  { k: 'rotina', n: 'Atividades da Rotina com horário', s: '"às": depois do horário · "até": antes do prazo · só se não marcou', h: '', min: 10, minTxt: 'depois/antes' },
  { k: 'dormir', n: 'Hora de dormir', s: 'antes do horário de dormir (o mesmo da Água)', h: '', min: 30, minTxt: 'antes' },
  { k: 'tela', n: 'Tempo de tela', s: 'se ainda não registrou o do dia no Detox', h: '21:30' }, // v2.21.0: no lugar do Diário
  { k: 'chuva', n: 'Chuva no dia', s: 'de manhã, se a previsão der chuva (pela localização do celular)', h: '07:00' }, // v2.10.0
  { k: 'luaDia', n: 'Remédios e refeições da Lua', s: 'depois do horário · só se não marcou', h: '', min: 10, minTxt: 'depois' }, // v2.40.0
  { k: 'lua', n: 'Cuidados da Lua', s: 'vacina, vermífugo e afins no dia em que vencem', h: '09:00' }
];
// horário do lembrete no dia (d = 'AAAA-MM-DD'): na quarta, os do fim do dia vêm antes do futebol das 20:00
const QUARTA = { encerrar: ['19:30', '19:00'], gastos: ['19:45', '19:15'] };
export const horaNoDia = (k, h, d) => (new Date(d + 'T12:00').getDay() === 3 && QUARTA[k]?.[0] === h ? QUARTA[k][1] : h);
export const MINUTOS = [0, 5, 10, 15, 30, 45, 60];
const PADRAO = () => ({ ativo: false, itens: Object.fromEntries(LEMBRETES.map((l) => [l.k, { on: !l.off, h: l.h, ...(l.min != null ? { min: l.min } : {}) }])), silencio: { on: true, de: '23:00', ate: '06:00' }, viagem: true });
export async function lerCfg() {
  const c = await db.meta.get('notifCfg'), p = PADRAO();
  return c ? { ...p, ...c, itens: Object.fromEntries(Object.entries(p.itens).map(([k, v]) => [k, { ...v, ...(c.itens?.[k] || {}) }])), silencio: { ...p.silencio, ...(c.silencio || {}) } } : p;
}
export async function salvarCfg(c) {
  await db.meta.put({ ...JSON.parse(JSON.stringify(c)), chave: 'notifCfg', atualizadoEm: agora() });
  sincronizar(true);
}

// ---------- servidor ----------
// endereço e chave do app (meta 'onlineCfg'): ficam só neste aparelho, fora do Drive e do backup. O Xadrez usa o mesmo servidor.
export const lerServidor = async () => (await db.meta.get('onlineCfg')) || { url: '', segredo: '' };
async function servidor() { const s = await lerServidor(); return s.url && s.segredo ? s : null; }
export async function salvarServidor(url, segredo) {
  url = String(url || '').trim().replace(/\/+$/, ''); segredo = String(segredo || '').trim();
  let u; try { u = new URL(url); } catch { /* inválido */ }
  if (u?.protocol !== 'https:') throw new Error('O endereço deve começar com https://');
  if (segredo.length < 12) throw new Error('A chave deve ter pelo menos 12 caracteres');
  await db.meta.put({ chave: 'onlineCfg', url, segredo, atualizadoEm: agora() });
  return chamar('/status');
}
export async function chamar(caminho, corpo) { // também usado pela conferência do banco
  const s = await servidor(); if (!s) throw new Error('Configure o servidor em Ajustes › Notificações');
  const r = await fetch(s.url + caminho, corpo ? { method: 'POST', headers: { 'X-Chave': s.segredo, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), keepalive: caminho.startsWith('/push/') } : { headers: { 'X-Chave': s.segredo } });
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
  if (!(await servidor())) throw new Error('Configure o servidor em Ajustes › Notificações');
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
// Diagnóstico (v2.5.6): o que o servidor sabe (Cron rodando? lista de lembretes guardada? aparelhos?)
export const estadoServidor = () => chamar('/push/estado');
export async function reenviar() { const c = await lerCfg(); if (!c.ativo) await salvarCfg({ ...c, ativo: true }); await sincronizar(true); }

// ---------- planejamento ----------
const quando = (d, h) => new Date(d + 'T' + h + ':00').getTime();
const noSilencio = (ms, s) => {
  if (!s?.on) return false;
  const d = new Date(ms), m = d.getHours() * 60 + d.getMinutes(), de = +s.de.slice(0, 2) * 60 + +s.de.slice(3), ate = +s.ate.slice(0, 2) * 60 + +s.ate.slice(3);
  return de <= ate ? m >= de && m < ate : m >= de || m < ate;
};
const PROPRIOS = ['r27-abrir', 'r27-gastos', 'r27-revisao']; // já têm lembrete próprio acima
export async function planejar(cfg) {
  cfg ||= await lerCfg();
  const hoje = hojeStr(), dias = [hoje, somaDias(hoje, 1)], agoraMs = Date.now(), I = cfg.itens, r = [];
  const [viagens, desafios, telaHoje, planos, tarefasW, datas, marc, horasHoje] = await Promise.all([
    db.viagens.toArray(), db.eDesafio.toArray(), db.dTela.get(hoje), db.wPlanos.toArray(), db.wTarefas.toArray(),
    db.meta.get('datasEspeciais'), db.marcacoes.where('data').equals(hoje).toArray(), db.wHoras.where('data').equals(hoje).toArray()]);
  const feitaHoje = (id) => marc.some((m) => m.atividadeId === id && m.valor), revisoesW = await db.wRevisao.toArray();
  const feitosDesafio = EH.diasDesafio(desafios), jogo = LS('notifJogo') || {};
  const emViagem = (d) => viagens.some((v) => !v.excluido && v.inicio <= d && d <= v.fim);
  const add = (k, d, titulo, corpo, url) => { if (!I[k]?.on || !I[k].h) return; const q = quando(d, horaNoDia(k, I[k].h, d)); if (q > agoraMs) r.push({ id: k + '|' + d, quando: q, titulo, corpo, url }); };
  for (const d of dias) {
    if (cfg.viagem && emViagem(d)) continue;
    const eHoje = d === hoje;
    if (!feitosDesafio.has(d)) add('xadrez', d, 'Desafio diário de xadrez', 'chess.com e Duolingo: o desafio de hoje ainda está aberto.', 'xadrez');
    if (!eHoje || !marc.some((m) => DUO_IDS.includes(m.atividadeId) && m.valor === 'f')) add('alemao', d, 'Alemão e Xadrez', 'A de hoje ainda está pendente.', 'rotina');
    if (ehUtil(d) && !(d === hoje && horasHoje.some((h) => !h.excluido && h.origem === 'checkin-manha'))) add('checkin', d, 'Check-in da manhã', 'O que você fez de manhã? 1 minuto no Trabalho.', 'trabalho');
    if (tarefasW.length && ehUtil(d) && !planoDe(planos, proximoDiaUtil(d))) add('encerrar', d, 'Fechar o dia', 'Diga o que fez à tarde e escolha as 3 missões de amanhã.', 'trabalho');
    if (ehUtil(d)) {
      const mis = (planoDe(planos, d)?.ids || []).map((id) => tarefasW.find((t) => t.id === id && !t.excluido && t.status !== 'feito')).filter(Boolean);
      if (!eHoje || !feitaHoje('r27-abrir')) add('missoes', d, 'As 3 missões de hoje', mis.length ? mis.map((t) => t.titulo).join(' · ') : 'Nenhuma escolhida ainda: escolha antes de começar.', 'trabalho');
      add('cafe', d, 'Pausa para o café', mis.length ? 'A missão andou? ' + mis[0].titulo : 'Levante da cadeira um pouco.', 'trabalho');
      const pz = prazosDeAmanha(tarefasW, d); if (pz.length) add('prazos', d, pz.length === 1 ? '1 prazo vence amanhã' : pz.length + ' prazos vencem amanhã', pz.map((t) => t.titulo).join(' · '), 'trabalho');
      if (new Date(d + 'T12:00').getDay() === 5 && !revisoesW.some((x) => !x.excluido && x.id === d)) add('revisao', d, 'Revisão da semana', '5 minutos: o que entregou, o que travou e o que vem.', 'trabalho');
    }
    if (!eHoje || !feitaHoje('r27-gastos')) add('gastos', d, 'Gastos do dia', 'Anote o que gastou hoje. 2 minutos.', 'financas');
    if (eHoje && jogo.data === hoje && jogo.radioPend > 0) add('chamados', d, 'Chamados no rádio', jogo.radioPend === 1 ? '1 Chamado de hoje ainda está aberto.' : jogo.radioPend + ' Chamados de hoje ainda estão abertos.', 'radio');
    if (eHoje && jogo.data === hoje && jogo.cerco && jogo.radioPend > 0) add('ocos', d, 'Os Ocos cercam a torre', 'Cumpra os Chamados de hoje e feche o dia firme para defender a torre.', 'refugio');
    if (new Date(d + 'T12:00').getDay() === 6 && !(jogo.expDom === somaDias(d, -6) && jogo.expFalta === 0)) add('expedicao', d, 'Expedição da semana', 'Último dia útil da expedição: confira as etapas que faltam no Rádio.', 'radio');
    for (const x of datas?.lista || []) if (!x.excluido && x.md === d.slice(5)) add('datas', d, 'Data especial', 'Hoje: ' + x.nome + '.', 'refugio');
    { const ch = horasDeChuva(ultimaPrevisao(), d, '07:00'); if (ch.length) add('chuva', d, '🌧️ Chuva hoje', `A partir das ${ch[0].t.slice(11, 13)}h (até ${Math.max(...ch.map((x) => x.pct))}%). Leve guarda-chuva e veja os passeios da Lua.`, 'clima'); }
  }
  // ----- v2.5.2: água, atividades com horário, dormir, diário, Lua -----
  const addEm = (k, d, min, titulo, corpo, url, sufixo = '') => { const q = new Date(d + 'T00:00:00').getTime() + Math.round(min) * 60e3; if (I[k]?.on && q > agoraMs) r.push({ id: k + '|' + d + sufixo, quando: q, titulo, corpo, url }); };
  const hm = (h) => { const [a, b] = String(h || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
  const cfgA = await lerCfgAgua(), ini = hm(cfgA.acorda || '06:00'), fimA = hm(cfgA.dorme || '22:00'), dur = Math.max(60, fimA - ini);
  const rec = cfgA.recipientes?.[0] || { nome: 'Garrafa', ml: 500 }, agoraMin = new Date().getHours() * 60 + new Date().getMinutes();
  const aguaHoje = (await db.agua.where('data').equals(hoje).toArray()).filter((x) => !x.excluido).reduce((a, x) => a + (+x.ml || 0), 0) / 1000;
  const fmtL = (l) => String(Math.round(l * 10) / 10).replace('.', ',');
  const precisaCalc = I.rotina?.on, cfgCasa = await lerCfgCasa(); // paraRotina: sem as tarefas de "Lavinia fora" quando ela está em casa
  const calc = precisaCalc ? criarCalc({ atividades: await db.atividades.toArray(), marcacoes: await db.marcacoes.where('data').anyOf(dias).toArray(), agua: await db.agua.where('data').anyOf(dias).toArray(),
    cfg: cfgA, hoje, viagens, planos: await DS.lerPlanos(), diaCfg: await DS.lerCfg(), casa: { tarefas: paraRotina(await db.casaTarefas.toArray(), cfgCasa), pessoas: cfgCasa.pessoas || [] } }) : null;
  const luaPlanos = I.lua?.on || I.luaDia?.on ? await db.luaPlanos.toArray() : [], luaRegs = I.luaDia?.on ? await db.luaReg.where('data').anyOf(dias).toArray() : [], cfgLua = await lerCfgLua();
  for (const d of dias) {
    if (cfg.viagem && emViagem(d)) continue;
    const eHoje = d === hoje;
    // Água: avisa antes do momento em que ficaria 0,1 L abaixo do esperado; repete a cada 1 h até a hora de dormir
    const meta = versaoEm(cfgA.versoes, d)?.meta || 3, total = eHoje ? aguaHoje : 0;
    if (I.agua?.on && total < meta) {
      let t = ini + (total + 0.1) / meta * dur - (I.agua.min ?? 15);
      if (eHoje && t < agoraMin + 5) t = agoraMin + 5;
      for (let n = 0; t < fimA && n < 16; n++, t += 60)
        addEm('agua', d, t, 'Água', n === 0 ? `Hora de beber água: ${rec.nome.toLowerCase()} de ${rec.ml} ml, para não ficar abaixo do ritmo. Faltam ${fmtL(meta - total)} L hoje.` : `Você está abaixo do ritmo da água. Faltam ${fmtL(meta - total)} L hoje.`, 'saude', '|' + n);
    }
    // Atividades da Rotina com horário ainda não marcadas
    if (calc) for (const o of calc.ocorrencias(d)) {
      if (!o.hora || o.a.agua || DUO_IDS.includes(o.a.id) || PROPRIOS.includes(o.a.id)) continue;
      const st = calc.status(o, d); if (eHoje ? st !== 'p' : st !== 'x') continue;
      const ate = o.a.modoHora === 'ate', m = I.rotina.min ?? 10;
      const av = avisoDe(o.a.avisos, o.horaOrig ?? o.hora);
      addEm('rotina', d, hm(o.hora) + (ate ? -m : m), nomeDe(o.a, o.horaOrig ?? o.hora).replace(/\s*[\u{1F300}-\u{1FAFF}\u2600-\u27BF]+/gu, '').trim() || o.a.nome, (ate ? `Prazo às ${o.hora} e ainda não foi marcada.` : m ? `Era às ${o.hora} e ainda não foi marcada.` : `Hora marcada: ${o.hora}.`) + (av ? ' ☐ ' + av.i.join(', ') : ''), 'rotina', '|' + o.a.id + '|' + o.hora);
    }
    // Remédios e refeições da Lua (v2.40.0)
    const naoFiz = I.luaDia?.on ? await db.meta.get('itens-' + d) : null; // marcado "não fiz" não lembra
    if (I.luaDia?.on) for (const x of itensRotina(d, { regs: luaRegs, planos: luaPlanos, cfg: cfgLua, hoje })) {
      if (!x.hora || x.feito || naoFiz?.m?.['nf:' + x.k]?.length || !['dose', 'refeicao'].includes(x.lua?.acao)) continue;
      const av = avisoLua(x), m = I.luaDia.min ?? 10;
      addEm('luaDia', d, hm(x.hora) + m, x.titulo, (m ? `Era às ${x.hora} e ainda não foi marcado.` : `Hora marcada: ${x.hora}.`) + (av ? ' ☐ ' + av.i.join(', ') : ''), 'rotina', '|' + x.k);
    }
    // Hora de dormir
    if (I.dormir?.on) addEm('dormir', d, fimA - (I.dormir.min ?? 30), 'Hora de dormir', `Dormir às ${cfgA.dorme || '22:00'}. Hora de desacelerar e largar as telas.`, 'saude');
    // Tempo de tela (Detox): só se o do dia ainda não foi registrado
    if (!eHoje || !telaHoje || telaHoje.excluido) add('tela', d, 'Tempo de tela', 'Copie o tempo de tela de hoje do Bem-estar digital para o Detox.', 'detox');
    // Cuidados da Lua vencendo no dia (ou já vencidos, hoje)
    if (I.lua?.on) {
      const L = cuidadosVencidos(luaPlanos, somaDias(d, 1)).filter((x) => eHoje || x.proxima === d);
      if (L.length) add('lua', d, 'Cuidados da Lua', L.length === 1 ? (L[0].proxima < d ? 'Atrasado: ' : 'Hoje: ') + L[0].nome + ' da Lua.' : L.length + ' cuidados da Lua para hoje: ' + L.map((x) => x.nome).join(', ') + '.', 'lua');
    }
  }
  return r.filter((x) => !noSilencio(x.quando, cfg.silencio)).sort((a, b) => a.quando - b.quando);
}

// envia a lista ao servidor só quando mudou (poupa o limite gratuito do Cloudflare)
// os envios entram em fila (um pedido não é mais descartado se outro estiver em andamento)
let fila = Promise.resolve();
export function sincronizar(forcar = false) { fila = fila.then(() => enviarPlano(forcar)); return fila; }
async function enviarPlano(forcar) {
  try {
    const cfg = await lerCfg(); if (!(await servidor())) return;
    // a lista é uma só para todos os aparelhos: quem não recebe notificações só a atualiza se estiver com os dados em dia
    if (!forcar && !inscrito() && !(cfg.ativo && sync.estado === 'ok')) return;
    const itens = cfg.ativo ? await planejar(cfg) : [];
    const assin = JSON.stringify(itens);
    if (!forcar && LS('notifEnviado') === assin) return;
    const r = await chamar('/push/plano', { itens }); LS('notifEnviado', assin);
    LS('notifUltimo', { em: Date.now(), itens: r.itens ?? itens.length, erro: null });
    if (inscrito()) await guardarParaSW();
  } catch (e) { LS('notifUltimo', { em: Date.now(), itens: null, erro: String(e.message || e).slice(0, 160) }); }
}
export const ultimoEnvio = () => LS('notifUltimo');
export function iniciarNotificacoes() {
  setTimeout(() => sincronizar(), 6000);
  setInterval(() => { if (document.visibilityState === 'visible') sincronizar(); }, 10 * 60e3);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sincronizar(); });
}
