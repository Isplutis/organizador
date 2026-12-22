// Lavinia (v2.24.0, 15/12): controle pessoal do Bernardo para melhorar como noivo. Ela não usa esta área.
// - confirmações antes de concluir itens da Rotina (sem "pular": sem marcar tudo, não conclui)
// - "Fiz uma tarefa da casa" com os últimos passos; bônus "Casa em ordem" no fechamento do dia
// - tempo juntos (1 toque) e conversas/combinados: fora do jogo
import { db, uid, agora } from '../db.js';
import { avisoDe } from './passos-servico.js';
import { hojeStr, somaDias, inicioSemana, pd, semanalFeito, semanalDesfazer } from './rotina-servico.js';

// Tarefas extras da casa e o último passo de cada uma (lista aprovada em 15/12)
export const TAREFAS = {
  'Louça': ['Escorredor ou armário fechado', 'Pia sem resto', 'Pano estendido'],
  'Pia e cozinha': ['Fogão limpo', 'Bancada limpa'],
  'Guardar compras': ['Armários fechados', 'Sacolas guardadas'],
  'Lixo': ['Saco reposto na lixeira', 'Tampa fechada'],
  'Banho': ['Toalha estendida', 'Roupa no cesto'],
  'Coisas pela casa': ['Recolhidas', 'Cada uma no lugar']
};
export const JUNTOS = [['30 min', 30], ['1 h', 60], ['2 h', 120], ['Noite toda', 240]];

// Perguntas obrigatórias antes de concluir um item da Rotina (só para "feito por mim"; "Lavinia fez" não pergunta)
const fds = (s) => [0, 6].includes(pd(s).getDay());
export function perguntasDe(atividadeId, hora, data) {
  const h = hora || '';
  switch (atividadeId) {
    case 'r27-lixo3': return { titulo: 'Levar o lixo', perguntas: ['Repôs o saco na lixeira?'] };
    case 'r27-ronda': return { titulo: 'Ronda da casa', perguntas: ['Recolheu o que estava jogado?', 'Armários e portas fechados?'] };
    case 'r27-fogueira': return { titulo: 'Tempo com a Lavinia', perguntas: ['O celular ficou longe o tempo todo?'] };
    case 'r27-abrir': return h && h < '12:00'
      ? { titulo: 'Começar o trabalho', perguntas: ['Está de camisa?'] }
      : { titulo: 'Encerrar o trabalho', perguntas: ['O celular ficou fora do quarto o expediente todo?'] };
    case 'r27-cafe': // Refeições: só o café da manhã (antes das 10h) pergunta
      if (!h || h >= '10:00') return null;
      return fds(data) ? { titulo: 'Café com a Lavinia', perguntas: ['O celular ficou longe durante o café?', 'Lavou e guardou o que usou?'] }
        : { titulo: 'Café com a Lavinia', perguntas: ['Lavou e guardou o que usou?', 'Fechou os armários?'] };
    default: return null;
  }
}
// Checklist de um remédio ou refeição da Lua. Sem nada salvo, a refeição da noite já vem com o ômega 3 (dá para trocar ou remover)
export function avisoLua(item) {
  const L = item?.lua; if (!L || !['dose', 'refeicao'].includes(L.acao)) return null;
  const av = L.acao === 'dose' ? L.plano.avisos : L.avisos, k = L.hora || '';
  return av?.[k] ? avisoDe(av, k) : L.acao === 'refeicao' && k >= '17:00' ? { i: ['Colocar o ômega 3'] } : null;
}
export const alvoLua = (item) => { const L = item?.lua; return L?.acao === 'dose' ? { tabela: 'luaPlanos', id: L.plano.id, hora: L.hora } : L?.acao === 'refeicao' ? { tabela: 'luaCfg', hora: L.hora } : null; };

// ---------- Gravação (tabela lvReg: tipo 'tarefa' | 'juntos' | 'conversa') ----------
const hhmm = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
export async function registrarTarefa(nome) {
  await db.lvReg.add({ id: uid(), tipo: 'tarefa', data: hojeStr(), hora: hhmm(), nome, atualizadoEm: agora(), excluido: false });
}
export async function desfazerTarefa(id) { await db.lvReg.update(id, { excluido: true, atualizadoEm: agora() }); }
// um registro por dia (id fixo): tocar de novo no mesmo valor desmarca
export async function marcarJuntos(min) {
  const id = 'juntos|' + hojeStr(), atual = await db.lvReg.get(id);
  const desfaz = atual && !atual.excluido && atual.min === min;
  await db.lvReg.put({ id, tipo: 'juntos', data: hojeStr(), min, atualizadoEm: agora(), excluido: !!desfaz });
}
export async function salvarConversa({ id, assunto, combinado, rever }) {
  const reg = { tipo: 'conversa', assunto: String(assunto || '').trim(), combinado: String(combinado || '').trim(), rever: rever || '', atualizadoEm: agora(), excluido: false };
  if (id) await db.lvReg.update(id, reg); else await db.lvReg.add({ id: uid(), data: hojeStr(), revisado: '', ...reg });
}
export async function conversaRevisada(id) { await db.lvReg.update(id, { revisado: hojeStr(), atualizadoEm: agora() }); }
export async function excluirConversa(id) { await db.lvReg.update(id, { excluido: true, atualizadoEm: agora() }); }

// ---------- Massagem (v2.28.0): r27-massagem, 4x por semana em qualquer dia, sem mínimo, fora do jogo ----------
// Cronômetro pela hora de início (localStorage): continua certo com a tela bloqueada ou o app fechado.
export const ID_MASSAGEM = 'r27-massagem';
const CRON_M = 'lvMassagem', ZERO = { inicio: null, acumulado: 0 };
export function lerCronM() { try { return JSON.parse(localStorage.getItem(CRON_M)) || { ...ZERO }; } catch { return { ...ZERO }; } }
const gravarCronM = (c) => { try { localStorage.setItem(CRON_M, JSON.stringify(c)); } catch { /* sem armazenamento */ } };
export const decorridoM = (c, t = Date.now()) => (c.acumulado || 0) + (c.inicio ? t - c.inicio : 0);
export function iniciarM() { const c = lerCronM(); if (!c.inicio) gravarCronM({ ...c, inicio: Date.now() }); return lerCronM(); }
export function pausarM() { const c = lerCronM(); if (c.inicio) gravarCronM({ inicio: null, acumulado: decorridoM(c) }); return lerCronM(); }
export function descartarM() { gravarCronM({ ...ZERO }); return lerCronM(); }
// grava os minutos (mínimo 1) e marca a Rotina; o cronômetro só zera depois de gravar
export async function encerrarM() {
  const min = Math.max(1, Math.round(decorridoM(lerCronM()) / 60000)), data = hojeStr();
  await db.lvReg.add({ id: uid(), tipo: 'massagem', data, hora: hhmm(), min, atualizadoEm: agora(), excluido: false });
  await semanalFeito(data, ID_MASSAGEM);
  descartarM(); return min;
}
export async function desfazerMassagem(r) {
  await db.lvReg.update(r.id, { excluido: true, atualizadoEm: agora() });
  await semanalDesfazer(r.data, ID_MASSAGEM); // só hoje ou ontem (podeEditar)
}

// ---------- Bônus no jogo (dias fechados) ----------
export const bonusCasa = (n) => (n <= 0 ? 0 : 20 + 10 * (Math.min(n, 3) - 1));
export function bonusLavinia({ regs = [], marcacoes = [] }, inicio = '', hoje = hojeStr()) {
  const r = {}, add = (d, it) => { if (d && d < hoje && (!inicio || d >= inicio)) (r[d] ||= []).push(it); };
  const porDia = {};
  for (const x of regs) if (!x.excluido && x.tipo === 'tarefa') porDia[x.data] = (porDia[x.data] || 0) + 1;
  for (const [d, n] of Object.entries(porDia)) add(d, { id: 'casaordem|' + d, area: 'engenho', xp: bonusCasa(n), rec: 4 * Math.min(n, 3) });
  // celular fora do quarto o expediente todo (confirmado ao encerrar o trabalho)
  for (const m of marcacoes) if (m.atividadeId === 'r27-abrir' && m.valor === 'f' && m.hora >= '12:00') add(m.data, { id: 'celtrab|' + m.data, area: 'foco', xp: 15, rec: 3 });
  return r;
}

// ---------- Números da semana (domingo a sábado) ----------
export function semana({ regs = [], marcacoes = [] }, hoje = hojeStr()) {
  const ini = inicioSemana(hoje), fim = somaDias(ini, 6), dentro = (d) => d >= ini && d <= fim;
  const vivos = regs.filter((x) => !x.excluido && dentro(x.data));
  const ok = (id, f) => new Set(marcacoes.filter((m) => m.atividadeId === id && m.valor === 'f' && dentro(m.data) && f(m)).map((m) => m.data)).size;
  let uteis = 0; for (let d = ini; d <= fim && d <= hoje; d = somaDias(d, 1)) if (!fds(d)) uteis++;
  let dias = 0; for (let d = ini; d <= fim && d <= hoje; d = somaDias(d, 1)) dias++;
  return {
    celTrab: ok('r27-abrir', (m) => m.hora >= '12:00'), uteis,
    noites: ok('r27-fogueira', () => true), dias,
    tarefas: vivos.filter((x) => x.tipo === 'tarefa').length,
    juntosMin: vivos.filter((x) => x.tipo === 'juntos').reduce((a, x) => a + (x.min || 0), 0),
    massagens: vivos.filter((x) => x.tipo === 'massagem').length,
    massagemMin: vivos.filter((x) => x.tipo === 'massagem').reduce((a, x) => a + (x.min || 0), 0)
  };
}
