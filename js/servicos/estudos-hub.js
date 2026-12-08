// Estudos (Fase 5): métodos, tarefas de estudo, caderno com repetição espaçada, materiais, desafio diário de xadrez,
// sessões de foco (Pomodoro) e blocos da grade semanal. Tudo sincroniza; nada é apagado (exclusão = excluido: true).
import { db, uid } from '../db.js';
import { hojeStr, somaDias, inicioSemana } from './rotina-servico.js';
import { lancarTempo, duoIdioma } from './estudos-servico.js';

const agora = () => new Date().toISOString();

// ---------- métodos ----------
export const METODOS = [
  { id: 'pomodoro', nome: 'Pomodoro', ico: '⏱', cor: '#8C9EF0', foco: 25, pausa: 5, quando: 'quando é difícil começar',
    resumo: '25 min focado + 5 de pausa. Versão TDAH: 15 + 3 para destravar.',
    passos: ['Escolha uma aula ou tarefa só.', 'Celular longe, modo avião.', 'Foque até o alarme. Ideias soltas vão para o estacionamento.', 'Pausa de verdade: levante, beba água.', 'A cada 4 ciclos, pausa longa.'] },
  { id: 'recall', nome: 'Active Recall', ico: '🧠', cor: '#B49BE0', foco: 20, pausa: 5, quando: 'para fixar uma aula',
    resumo: 'Feche o material e responda de memória. Depois confira.',
    passos: ['Assista ou leia a aula uma vez.', 'Feche tudo.', 'Escreva o que lembra, sem olhar.', 'Abra e confira o que faltou.', 'Transforme o que faltou em perguntas do caderno.'] },
  { id: 'feynman', nome: 'Feynman', ico: '🗣', cor: '#F2A24A', foco: 20, pausa: 5, quando: 'para entender de verdade',
    resumo: 'Explique a aula em palavras simples, como para a Lavinia. Onde travar, volte.',
    passos: ['Escolha um conceito da aula.', 'Explique em voz alta ou por escrito, sem jargão.', 'Onde travar, volte ao material.', 'Reescreva a explicação mais simples.', 'Guarde a frase final no caderno.'] },
  { id: 'espacada', nome: 'Repetição espaçada', ico: '🔁', cor: '#6FB3C8', foco: 15, pausa: 3, quando: 'para não esquecer',
    resumo: 'As perguntas do caderno voltam no 1º, 3º, 7º, 14º e 30º dia.',
    passos: ['Crie perguntas curtas no caderno de cada aula.', 'Responda as que vencem hoje, sem olhar.', 'Acertou: ela volta mais tarde.', 'Errou: ela recomeça amanhã.', 'Poucos minutos por dia valem mais que horas de vez em quando.'] },
  { id: 'socratico', nome: 'Socrático', ico: '❓', cor: '#E2B6C4', foco: 20, pausa: 5, quando: 'para conteúdo abstrato',
    resumo: 'Responda "por quê?" e "e se?" até o conceito ficar claro.',
    passos: ['Escreva a afirmação principal da aula.', 'Pergunte: por quê?', 'Pergunte: e se fosse diferente?', 'Pergunte: qual o exemplo real?', 'Anote a resposta que mais esclareceu.'] },
  { id: 'intercalado', nome: 'Intercalado', ico: '🔀', cor: '#8FC27A', foco: 25, pausa: 5, quando: 'para exercícios e xadrez',
    resumo: 'Alterne 2 ou 3 assuntos na mesma sessão em vez de um só.',
    passos: ['Escolha 2 ou 3 assuntos parecidos.', 'Faça um pouco de cada, alternando.', 'Antes de cada exercício, diga qual técnica usar.', 'Confira os erros no fim.', 'Funciona bem para táticas de xadrez e exercícios da Pós.'] }
];
export const metodo = (id) => METODOS.find((m) => m.id === id) || METODOS[0];

// sugestão pelo horário e pela energia do Diário (1 a 5; null = sem registro)
export function sugerirMetodo({ hora = new Date().getHours(), energia = null, revisoes = 0 } = {}) {
  if (revisoes >= 5) return { id: 'espacada', foco: 15, pausa: 3, motivo: `há ${revisoes} perguntas para revisar hoje` };
  if (energia != null && energia <= 2) return { id: 'pomodoro', foco: 15, pausa: 3, motivo: 'energia baixa: um Pomodoro curto destrava' };
  if (hora >= 21) return { id: 'recall', foco: 15, pausa: 3, motivo: 'fim do dia: relembrar rende mais que conteúdo novo' };
  if (hora < 12) return { id: 'feynman', foco: 25, pausa: 5, motivo: 'manhã: boa hora para entender conteúdo novo' };
  return { id: 'pomodoro', foco: 25, pausa: 5, motivo: 'um ciclo de cada vez' };
}

// ---------- tarefas de estudo ----------
export async function salvarTarefa(t) {
  const reg = { id: t.id || uid(), titulo: (t.titulo || '').trim(), trilha: t.trilha || 'outro', data: t.data || hojeStr(), feita: !!t.feita, feitaEm: t.feitaEm || null, criadoEm: t.criadoEm || agora(), atualizadoEm: agora(), excluido: false };
  if (!reg.titulo) return null;
  await db.eTarefas.put(reg); return reg;
}
export async function alternarTarefa(t) { await db.eTarefas.update(t.id, { feita: !t.feita, feitaEm: t.feita ? null : hojeStr(), atualizadoEm: agora() }); }
export async function excluirTarefa(id) { await db.eTarefas.update(id, { excluido: true, atualizadoEm: agora() }); }
// tarefas que aparecem hoje: as de hoje, as atrasadas não feitas e as feitas hoje
export const tarefasDoDia = (lista, hoje) => lista.filter((t) => !t.excluido && (t.feita ? t.feitaEm === hoje : t.data <= hoje))
  .sort((a, b) => Number(a.feita) - Number(b.feita) || a.data.localeCompare(b.data) || (a.criadoEm || '').localeCompare(b.criadoEm || ''));

// ---------- caderno e repetição espaçada ----------
export const INTERVALOS = [1, 3, 7, 14, 30];
export function novaPergunta(t, data = hojeStr()) { return { id: uid(), t: t.trim(), r: '', n: 0, prox: somaDias(data, INTERVALOS[0]) }; }
export async function salvarNota(n) {
  const reg = { id: n.id || uid(), data: n.data || hojeStr(), cursoId: n.cursoId || '', disciplinaId: n.disciplinaId || '', aulaId: n.aulaId || '', trilha: n.trilha || (n.cursoId ? 'curso' : 'outro'),
    titulo: (n.titulo || '').trim() || 'Sem título', frase: (n.frase || '').trim(), texto: n.texto || '',
    perguntas: (n.perguntas || []).filter((p) => p.t && p.t.trim()).map((p) => ({ ...p, t: p.t.trim() })), metodo: n.metodo || '', minutos: n.minutos || 0,
    criadoEm: n.criadoEm || agora(), atualizadoEm: agora(), excluido: false };
  await db.eNotas.put(reg); return reg;
}
export async function excluirNota(id) { await db.eNotas.update(id, { excluido: true, atualizadoEm: agora() }); }
export function devidas(notas, hoje) {
  const r = [];
  for (const n of notas) if (!n.excluido) for (const p of n.perguntas || []) if (p.prox && p.prox <= hoje && p.n < INTERVALOS.length) r.push({ nota: n, p });
  return r.sort((a, b) => a.p.prox.localeCompare(b.p.prox));
}
// acertou: avança um degrau (depois do 30º dia a pergunta é dada como aprendida); errou: recomeça amanhã
export async function revisar(notaId, perguntaId, acertou, hoje = hojeStr()) {
  const n = await db.eNotas.get(notaId); if (!n) return;
  const perguntas = (n.perguntas || []).map((p) => {
    if (p.id !== perguntaId) return p;
    const nv = acertou ? p.n + 1 : 0;
    return { ...p, n: nv, prox: nv >= INTERVALOS.length ? null : somaDias(hoje, acertou ? INTERVALOS[nv] : 1), ult: hoje };
  });
  await db.eNotas.update(notaId, { perguntas, atualizadoEm: agora() });
}

// ---------- materiais e links ----------
const SEMENTE_MAT = [
  { trilha: 'alemao', nome: 'Duolingo', desc: 'lição diária', url: 'https://www.duolingo.com/learn' },
  { trilha: 'alemao', nome: 'Nicos Weg (DW)', desc: 'curso em vídeo A1, gratuito', url: 'https://learngerman.dw.com/pt-br/nicos-weg/c-47993645' },
  { trilha: 'xadrez', nome: 'Desafio diário', desc: 'chess.com · 1 problema por dia', url: 'https://www.chess.com/daily-chess-puzzle' },
  { trilha: 'xadrez', nome: 'Táticas', desc: 'Lichess · treino de problemas', url: 'https://lichess.org/training' }
];
export async function garantirMateriais() {
  if (await db.meta.get('mig-eMat-1')) return;
  if (!(await db.eMat.count())) for (let i = 0; i < SEMENTE_MAT.length; i++) await db.eMat.put({ id: uid(), ...SEMENTE_MAT[i], ordem: i, atualizadoEm: '2026-12-06T00:00:00Z', excluido: false });
  await db.meta.put({ chave: 'mig-eMat-1', valor: true });
}
export const urlValida = (u) => /^https?:\/\/[^\s]+$/i.test((u || '').trim());
export async function salvarMat(m) {
  const url = (m.url || '').trim();
  const reg = { id: m.id || uid(), trilha: m.trilha, nome: (m.nome || '').trim(), desc: (m.desc || '').trim(), url: urlValida(url) ? url : '', ordem: m.ordem ?? Date.now(), atualizadoEm: agora(), excluido: false };
  if (!reg.nome) return null;
  await db.eMat.put(reg); return reg;
}
export async function excluirMat(id) { await db.eMat.update(id, { excluido: true, atualizadoEm: agora() }); }

// ---------- desafio diário de xadrez ----------
export const DESAFIO_URL = 'https://www.chess.com/daily-chess-puzzle';
export async function marcarDesafio(data, feito) {
  await db.eDesafio.put({ id: data, data, atualizadoEm: agora(), excluido: !feito });
}
export const diasDesafio = (regs) => new Set(regs.filter((r) => !r.excluido).map((r) => r.id));
// O desafio só aparece nos dias em que o Duolingo é Xadrez (pedido de 07/12): a sequência conta dias de xadrez seguidos;
// dia de Alemão não quebra nem soma (se marcado mesmo assim, soma).
export const diaDeXadrez = (d) => duoIdioma(d) === 'Xadrez';
export function proximoDiaXadrez(hoje) { let d = somaDias(hoje, 1); for (let i = 0; i < 10 && !diaDeXadrez(d); i++) d = somaDias(d, 1); return d; }
// percorre os dias de 'ini' a 'fim' e chama f(dia, run) a cada dia marcado; run zera num dia de xadrez sem marcação
function percorrer(set, ini, fim, f) {
  let run = 0;
  for (let d = ini; d <= fim; d = somaDias(d, 1)) {
    if (set.has(d)) { run++; f && f(d, run); } else if (diaDeXadrez(d)) run = 0;
  }
  return run;
}
// sequência atual: conta até hoje (se feito) ou até ontem (hoje ainda dá tempo)
export function sequencia(set, hoje) {
  let d = set.has(hoje) ? hoje : somaDias(hoje, -1), n = 0;
  for (let i = 0; i < 800; i++, d = somaDias(d, -1)) { if (set.has(d)) n++; else if (diaDeXadrez(d)) break; }
  return n;
}
export function recordeSeq(set) {
  const L = [...set].sort(); if (!L.length) return 0; let m = 0;
  percorrer(set, L[0], L[L.length - 1], (d, run) => { m = Math.max(m, run); });
  return m;
}
export function ultimosDiasXadrez(hoje, n = 7) { const r = []; let d = hoje; for (let i = 0; i < 60 && r.length < n; i++, d = somaDias(d, -1)) if (diaDeXadrez(d)) r.unshift(d); return r; }

// ---------- jogo: páginas do caderno e desafios viram bônus (só datas e contagens) ----------
export const FRAG = 10; // fragmentos do Arquivo do Farol por transmissão
export function bonusEstudos(notas, desafios, hoje = hojeStr(), treinos = []) {
  const r = {}, add = (d, it) => (r[d] ||= []).push(it);
  const pags = notas.filter((n) => !n.excluido && n.data < hoje).sort((a, b) => a.data.localeCompare(b.data) || (a.criadoEm || '').localeCompare(b.criadoEm || ''));
  pags.forEach((n, i) => add(n.data, { id: 'caderno|' + n.id, area: 'foco', xp: 10, rec: 2, ...((i + 1) % FRAG === 0 ? { bau: true, xp: 40 } : {}) }));
  const set = diasDesafio(desafios), L = [...set].filter((x) => x < hoje).sort();
  if (L.length) percorrer(new Set(L), L[0], L[L.length - 1], (d, run) => add(d, { id: 'xdesafio|' + d, area: 'foco', xp: run % 7 === 0 ? 40 : 5, rec: run % 7 === 0 ? 15 : 1, ...(run % 7 === 0 ? { bau: true } : {}) }));
  // aberturas de xadrez revisadas (Fase 6): dia com treino de abertura vale Sucata (pilar Engenho)
  for (const d of new Set(treinos.filter((t) => !t.excluido && t.tipo === 'abertura' && t.data < hoje).map((t) => t.data))) add(d, { id: 'xabertura|' + d, area: 'engenho', xp: 8, rec: 3 });
  return r;
}

// ---------- sessão de foco (Pomodoro): fica no aparelho; o tempo de cada bloco vai para as sessões do curso ----------
const POMO = 'pomodoro';
// tempos preferidos do Pomodoro (07/12: valem para todos os Pomodoros, estudo e trabalho; ficam no aparelho)
const POMO_CFG = 'pomoCfg';
export const POMO_PADRAO = { foco: 25, pausa: 5, longa: 15, ciclos: 4 };
export const POMO_ATALHOS = [[25, 5, 15], [40, 8, 20], [50, 10, 25]];
export function lerPomoCfg() { try { return { ...POMO_PADRAO, ...(JSON.parse(localStorage.getItem(POMO_CFG)) || {}) }; } catch { return { ...POMO_PADRAO }; } }
export function salvarPomoCfg(c) { try { localStorage.setItem(POMO_CFG, JSON.stringify({ foco: +c.foco || 25, pausa: +c.pausa || 5, longa: +c.longa || 15, ciclos: +c.ciclos || 4 })); } catch { /* sem armazenamento */ } }
export function lerPomo() { try { return JSON.parse(localStorage.getItem(POMO)) || null; } catch { return null; } }
function gravarPomo(p) { try { if (p) localStorage.setItem(POMO, JSON.stringify(p)); else localStorage.removeItem(POMO); } catch { /* sem armazenamento */ } try { window.dispatchEvent(new Event('pomo-mudou')); } catch { /* */ } }
// alvo: { tipo: 'curso', cursoId, disciplinaId, nome } | { tipo: 'livre', trilha, nome }
export function iniciarPomo({ alvo, metodoId, foco, pausa, ciclos = 4, longa = null }) {
  const p = { alvo, metodoId, foco, pausa, ciclos, longa: longa || Math.max(pausa * 3, 15), ciclo: 1, fase: 'foco', inicio: Date.now(), acum: 0, pausado: false, minFoco: 0, dia: hojeStr(), ideias: [] };
  gravarPomo(p); return p;
}
const durFase = (p) => (p.fase === 'foco' ? p.foco : (p.ciclo % 4 === 0 ? (p.longa || Math.max(p.pausa * 3, 15)) : p.pausa)) * 60;
export const segFase = (p) => (p.acum || 0) + (p.pausado || !p.inicio ? 0 : Math.floor((Date.now() - p.inicio) / 1000));
export const restante = (p) => Math.max(0, durFase(p) - segFase(p));
export const totalFase = durFase;
async function registrarFoco(p, minutos) {
  minutos = Math.round(minutos); if (minutos < 1) return;
  const data = p.dia || hojeStr();
  if (p.alvo?.tipo === 'trabalho') { const { lancarHoras } = await import('./trabalho-servico.js'); await lancarHoras({ data, tipo: p.alvo.tipoAtv || 'analise', minutos, tarefaId: p.alvo.tarefaId || '', origem: 'foco' }); return; }
  if (p.alvo?.tipo === 'curso' && p.alvo.disciplinaId) await lancarTempo({ cursoId: p.alvo.cursoId, disciplinaId: p.alvo.disciplinaId, data, minutos });
  await db.eFoco.put({ id: uid(), data, minutos, metodo: p.metodoId, trilha: p.alvo?.trilha || (p.alvo?.cursoId === 'pos-puc' ? 'pos' : p.alvo?.cursoId ? 'curso' : 'outro'),
    cursoId: p.alvo?.tipo === 'curso' ? p.alvo.cursoId : '', nome: p.alvo?.nome || '', atualizadoEm: agora(), excluido: false });
}
// avança as fases vencidas (também depois de o app ficar fechado). Devolve { p, mudou }
export async function avancarPomo(p) {
  let mudou = false;
  while (p && !p.pausado && segFase(p) >= durFase(p)) {
    const fimFase = p.inicio + (durFase(p) - (p.acum || 0)) * 1000;
    if (p.fase === 'foco') { await registrarFoco(p, p.foco); p = { ...p, minFoco: p.minFoco + p.foco, fase: 'pausa' }; }
    else if (p.ciclo >= p.ciclos) { p = { ...p, fase: 'fim', pausado: true }; }
    else p = { ...p, fase: 'foco', ciclo: p.ciclo + 1 };
    p = { ...p, inicio: fimFase, acum: 0 }; mudou = true;
  }
  if (mudou) gravarPomo(p);
  return { p, mudou };
}
export function pausarPomo(p) { const n = { ...p, acum: segFase(p), pausado: true, inicio: null }; gravarPomo(n); return n; }
export function continuarPomo(p) { const n = { ...p, pausado: false, inicio: Date.now() }; gravarPomo(n); return n; }
export function pularPausa(p) { const n = { ...p, fase: 'foco', ciclo: p.ciclo + 1, acum: 0, inicio: Date.now(), pausado: false }; gravarPomo(n); return n; }
export function guardarIdeia(p, texto) { const n = { ...p, ideias: [...(p.ideias || []), texto] }; gravarPomo(n); return n; }
// encerra: registra o foco parcial e devolve o resumo (as ideias viram tarefas de estudo)
export async function encerrarPomo(p) {
  let min = p.minFoco;
  if (p.fase === 'foco') { const parcial = Math.floor(segFase(p) / 60); await registrarFoco(p, parcial); min += parcial; }
  if (p.alvo?.tipo === 'trabalho') { const { anotar } = await import('./trabalho-servico.js'); for (const t of p.ideias || []) await anotar(t); }
  else for (const t of p.ideias || []) await salvarTarefa({ titulo: t, trilha: 'outro' });
  gravarPomo(null);
  return { minutos: min, alvo: p.alvo, metodoId: p.metodoId, ideias: (p.ideias || []).length };
}

// ---------- grade semanal: blocos de estudo são atividades da Rotina com horário ----------
export const TRILHAS = { pos: { nome: 'Pós', cor: '#F2A24A' }, curso: { nome: 'Cursos', cor: '#C9A27A' }, alemao: { nome: 'Alemão', cor: '#6FB3C8' }, xadrez: { nome: 'Xadrez', cor: '#8FC27A' }, outro: { nome: 'Outro estudo', cor: '#8C9EF0' } };
export function trilhaDe(a) {
  if (a.estudoTrilha) return a.estudoTrilha;
  if (a.estudo === 'pos-puc' || /p[oó]s\b|p[oó]s-|puc/i.test(a.nome || '')) return 'pos';
  if (a.duo || /alem[aã]o|duolingo/i.test(a.nome || '')) return 'alemao';
  if (/xadrez|chess/i.test(a.nome || '')) return 'xadrez';
  if (a.estudo || /curso|aula/i.test(a.nome || '')) return 'curso';
  return 'outro';
}
// dados: { nome, trilha, dias: [0..6], hora: 'HH:MM', duracao }
export async function criarBloco(dados) {
  const horarios = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, dados.dias.includes(d) ? [dados.hora] : []]));
  const hoje = hojeStr();
  await db.atividades.add({ id: uid(), nome: dados.nome.trim(), tipo: 'fixo', modoHora: 'as', agua: false, outraPessoa: '', aguaMl: 0, versoes: [{ desde: hoje, horarios }],
    criadoEm: hoje, desativadoEm: null, duracao: Math.max(10, +dados.duracao || 30), estudoTrilha: dados.trilha, jogoArea: 'foco', atualizadoEm: agora(), excluido: false });
}
export const semanaDe = (hoje) => { const ini = inicioSemana(hoje); return Array.from({ length: 7 }, (_, i) => somaDias(ini, i)); };
