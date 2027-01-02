// Área Lavinia (v2.24.0).
// - confirmações antes de concluir itens da Rotina (sem "pular": sem marcar tudo, não conclui)
// - "Fiz uma tarefa da casa" com os últimos passos; bônus "Casa em ordem" no fechamento do dia
// - tempo juntos (1 toque) e conversas/combinados: fora do jogo
import { db, uid, agora } from '../db.js';
import { SEXTAS, RESERVA, PRESENTES, INICIO_SEXTAS } from '../dados/sextas.js';
import { ligacaoEm } from './casa-servico.js';
import { avisoDe } from './passos-servico.js';
import { hojeStr, somaDias, inicioSemana, semanalFeito, semanalDesfazer } from './rotina-servico.js';

// Tarefas extras da casa e o último passo de cada uma: lista inicial; a editada no app fica na meta 'lvTarefas' (v2.65.0)
export const TAREFAS = {
  'Louça': ['Escorredor ou armário fechado', 'Pia sem resto', 'Pano estendido'],
  'Pia e cozinha': ['Fogão limpo', 'Bancada limpa'],
  'Guardar compras': ['Armários fechados', 'Sacolas guardadas'],
  'Lixo': ['Saco reposto na lixeira', 'Tampa fechada'],
  'Banho': ['Toalha estendida', 'Roupa no cesto'],
  'Coisas pela casa': ['Recolhidas', 'Cada uma no lugar']
};
export const listaTarefas = async () => (await db.meta.get('lvTarefas'))?.lista || Object.entries(TAREFAS).map(([nome, passos]) => ({ nome, passos }));
// antes = nome atual (null = nova); passos = null exclui. O histórico guarda o nome, então não muda.
export async function salvarTipoTarefa(antes, nome, passos) {
  const lista = await listaTarefas(), i = antes ? lista.findIndex((t) => t.nome === antes) : lista.length;
  nome = String(nome || '').trim();
  if (passos) {
    if (!nome) return 'Escreva o nome da tarefa';
    if (!passos.length) return 'Escreva ao menos um passo';
    if (lista.some((t, k) => k !== i && t.nome.toLowerCase() === nome.toLowerCase())) return 'Já existe uma tarefa com esse nome';
    lista[i < 0 ? lista.length : i] = { nome, passos };
  } else if (i >= 0) lista.splice(i, 1);
  await db.meta.put({ chave: 'lvTarefas', lista, atualizadoEm: agora() });
  return '';
}
export const JUNTOS = [['30 min', 30], ['1 h', 60], ['2 h', 120], ['Noite toda', 240]];

// Pergunta fixa do lixo; o resto virou checklist da atividade na v2.56.0 (só para "feito por mim"; "Lavinia fez" não pergunta)
export function perguntasDe(atividadeId, hora, data) {
  const h = hora || '';
  switch (atividadeId) {
    case 'r27-lixo3': return { titulo: 'Levar o lixo', perguntas: ['Repôs o saco na lixeira?'] };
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

// ---------- Gravação (tabela lvReg: tipo 'tarefa' | 'juntos' | 'conversa' | 'massagem' | 'sexta' | 'presente') ----------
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

// ---------- Sextas (v2.60.0): a sugestão vem de dados/sextas.js; só o que foi mudado ou feito é gravado (tipo 'sexta', um por data) ----------
const obj = ([nome, tipo, gasto, prep]) => ({ nome, tipo, gasto, prep });
export function sextaDe(d) { const s = d < INICIO_SEXTAS ? INICIO_SEXTAS : d; return somaDias(s, (5 - new Date(s + 'T12:00').getDay() + 7) % 7); }
export const sextasDoAno = (ano) => { const l = []; for (let d = sextaDe(ano + '-01-01'); d.startsWith(ano); d = somaDias(d, 7)) l.push(d); return l; };
export function ideiaDe(data, regs) {
  const i = Math.round((new Date(data + 'T12:00') - new Date(INICIO_SEXTAS + 'T12:00')) / 6048e5), r = regs.find((x) => x.id === 'sexta|' + data && !x.excluido);
  return { ...obj(SEXTAS[i % SEXTAS.length]), ...(r ? { nome: r.nome, tipo: r.ideiaTipo, gasto: r.gasto, prep: r.prep } : {}), data, feito: !!r?.feito, nota: r?.nota || '', mudada: !!r };
}
export function outraIdeia(atual, regs) {
  const l = RESERVA, usadas = new Set(regs.filter((x) => x.tipo === 'sexta' && !x.excluido).map((x) => x.nome)), p = l.findIndex(([n]) => n === atual), fila = l.map((_, k) => l[(p + 1 + k) % l.length]);
  return obj(fila.find(([n]) => !usadas.has(n)) || fila[0]);
}
// Presente do mês (v2.61.0): mesmo registro das sextas, um por mês
export function presenteDe(mes, regs) {
  const [nome, gasto, prep, dia] = PRESENTES[+mes.slice(5) - 1], ini = new Date(mes + '-01T12:00'), ultimo = new Date(ini.getFullYear(), ini.getMonth() + 1, 0, 12), r = regs.find((x) => x.id === 'presente|' + mes && !x.excluido);
  ultimo.setDate(ultimo.getDate() - (ultimo.getDay() + 2) % 7);
  return { mes, data: mes + '-' + (dia || String(ultimo.getDate()).padStart(2, '0')), nome: r?.nome || nome, gasto: r?.gasto || gasto, prep: r ? r.prep : prep, feito: !!r?.feito, nota: r?.nota || '', mudada: !!r };
}
export async function salvarPresente(p) {
  await salvarSexta(p);
  const m = await db.pMetas.get('meta27-enc-presente'); // a meta de janeiro acompanha
  if (m && !m.excluido && m.inicio?.slice(0, 7) === p.mes) await db.pMetas.update(m.id, { progresso: p.feito ? 1 : 0, atualizadoEm: agora() });
}
export async function salvarSexta({ data, mes, nome, tipo, gasto, prep, feito, nota }) {
  await db.lvReg.put({ id: mes ? 'presente|' + mes : 'sexta|' + data, tipo: mes ? 'presente' : 'sexta', data, nome: nome.trim(), ideiaTipo: tipo || '', gasto, prep: (prep || '').trim(), feito: !!feito, nota: (nota || '').trim(), atualizadoEm: agora(), excluido: false });
}
export async function voltarSexta({ data, mes }) { await db.lvReg.update(mes ? 'presente|' + mes : 'sexta|' + data, { excluido: true, atualizadoEm: agora() }); }

// ---------- Massagem (v2.28.0): r27-massagem, 3x por semana (Metas da semana, no Rádio) em qualquer dia, sem mínimo, fora do jogo ----------
// Cronômetro pela hora de início (localStorage): continua certo com a tela bloqueada ou o app fechado.
export const ID_MASSAGEM = 'r27-massagem';
const CRON_M = 'lvMassagem', ZERO = { inicio: null, acumulado: 0 };
export function lerCronM() { try { return JSON.parse(localStorage.getItem(CRON_M)) || { ...ZERO }; } catch { return { ...ZERO }; } }
const gravarCronM = (c) => { try { localStorage.setItem(CRON_M, JSON.stringify(c)); } catch { /* sem armazenamento */ } };
export const decorridoM = (c, t = Date.now()) => (c.acumulado || 0) + (c.inicio ? t - c.inicio : 0);
export function iniciarM() { const c = lerCronM(); if (!c.inicio) gravarCronM({ ...c, inicio: Date.now() }); return lerCronM(); }
export function pausarM() { const c = lerCronM(); if (c.inicio) gravarCronM({ inicio: null, acumulado: decorridoM(c) }); return lerCronM(); }
export function descartarM() { gravarCronM({ ...ZERO }); return lerCronM(); }
// grava os minutos (mínimo 1) e conta nas Metas da semana; o cronômetro só zera depois de gravar
export async function encerrarM() {
  const min = Math.max(1, Math.round(decorridoM(lerCronM()) / 60000));
  await registrarMassagem({ data: hojeStr(), hora: hhmm(), min });
  descartarM(); return min;
}
export async function registrarMassagem({ data, hora, min }) {
  await db.lvReg.add({ id: uid(), tipo: 'massagem', data, hora, min, atualizadoEm: agora(), excluido: false });
  await semanalFeito(data, ID_MASSAGEM);
}
// minutos entre 'HH:MM' e 'HH:MM'; fim menor que o início = passou da meia-noite
export function minutosEntre(ini, fim) {
  const m = (h) => +h.slice(0, 2) * 60 + +h.slice(3);
  return (m(fim) - m(ini) + 1440) % 1440;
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
  // celular fora do quarto o expediente todo: bônus retirado em 29/12; os dias de antes mantêm o XP
  for (const m of marcacoes) if (m.atividadeId === 'r27-abrir' && m.valor === 'f' && m.hora >= '12:00' && m.data < '2026-12-29') add(m.data, { id: 'celtrab|' + m.data, area: 'foco', xp: 15, rec: 3 });
  return r;
}

// ---------- Números da semana (domingo a sábado) ----------
export function semana({ regs = [], marcacoes = [], fora = [] }, hoje = hojeStr()) {
  const ini = inicioSemana(hoje), fim = somaDias(ini, 6), dentro = (d) => d >= ini && d <= fim;
  const vivos = regs.filter((x) => !x.excluido && dentro(x.data));
  const ok = (id, f) => new Set(marcacoes.filter((m) => m.atividadeId === id && m.valor === 'f' && dentro(m.data) && f(m)).map((m) => m.data)).size;
  return {
    noites: ok('r27-fogueira', (m) => !ligacaoEm(fora, m.data)),
    tarefas: vivos.filter((x) => x.tipo === 'tarefa').length,
    juntosMin: vivos.filter((x) => x.tipo === 'juntos').reduce((a, x) => a + (x.min || 0), 0),
    massagens: vivos.filter((x) => x.tipo === 'massagem').length,
    massagemMin: vivos.filter((x) => x.tipo === 'massagem').reduce((a, x) => a + (x.min || 0), 0)
  };
}
