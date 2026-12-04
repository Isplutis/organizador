// Chamados do rádio: lista, rádio do dia, feito, troca, adiamento e lazer.
import { db, uid, agora } from '../db.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { CHAMADOS_SUGERIDOS, NEGOC, RECURSOS } from './config.js';
import { sortearRadio, segundaDe } from './radio.js';
import { loreSugerida } from './lore.js';
import { areaDe } from './fontes.js';
import { desativar, versaoEm } from '../servicos/rotina-servico.js';
import { gastar } from './jogo-servico.js';

const somaDias = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

// ---------- lista ----------
export async function salvarChamado(c) {
  c = JSON.parse(JSON.stringify(c)); // objeto reativo do Vue não pode ir direto para o banco
  const id = c.id || uid();
  await db.jChamados.put({ ativo: true, excluido: false, vezes: 1, periodo: 'semana', tamanho: 'medio', area: 'disciplina', ...c, id, atualizadoEm: agora() });
  return id;
}
export const excluirChamado = (id) => db.jChamados.update(id, { excluido: true, atualizadoEm: agora() });
export async function usarListaCombinada() {
  const atuais = await db.jChamados.toArray();
  let n = 0;
  for (const [nome, jogoNome, lore, vezes, periodo, tamanho, area, dias = []] of CHAMADOS_SUGERIDOS) {
    if (atuais.some((c) => !c.excluido && c.nome === nome)) continue;
    // id fixo por nome: dois aparelhos não duplicam
    await db.jChamados.put({ id: 'sug-' + nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-'), nome, jogoNome, lore, vezes, periodo, tamanho, area, dias, ativo: true, excluido: false, atualizadoEm: agora() });
    n++;
  }
  return n;
}

// ---------- rádio do dia ----------
const chaveRadio = (dia) => 'radio-' + dia;
export async function lerRadios() {
  const l = await db.meta.filter((m) => m.chave.startsWith('radio-')).toArray();
  return Object.fromEntries(l.map((m) => [m.chave.slice(6), m]));
}
// Gera o rádio de hoje uma única vez (fica gravado e sincroniza). Só se a jornada começou e há Chamados.
export async function garantirRadio(dia = hojeStr()) {
  const j = await db.meta.get('jogo');
  if (!j?.inicio || dia < j.inicio) return null;
  const atual = await db.meta.get(chaveRadio(dia));
  if (atual) return atual;
  const chamados = (await db.jChamados.toArray()).filter((c) => !c.excluido && c.ativo !== false);
  if (!chamados.length) return null;
  const regs = (await db.jRegistros.toArray()).filter((r) => !r.excluido);
  const feitos = regs.filter((r) => r.tipo === 'chamado').map((r) => ({ chamadoId: r.chamadoId, data: r.data }));
  const adiadosPara = [...new Set(regs.filter((r) => r.tipo === 'adiar' && r.para === dia).map((r) => r.chamadoId))].filter((id) => chamados.some((c) => c.id === id));
  const ids = sortearRadio(dia, chamados, { feitos, radios: await lerRadios(), adiadosPara });
  const reg = { chave: chaveRadio(dia), ids, geradoEm: agora(), atualizadoEm: agora() };
  await db.meta.put(reg);
  return reg;
}

// ---------- feito / desfazer ----------
async function registrar(r) { const id = uid(); await db.jRegistros.put({ excluido: false, ...r, id, atualizadoEm: agora() }); return id; }
export async function marcarChamado(dia, chamadoId, feito) {
  const regs = await db.jRegistros.where('data').equals(dia).toArray();
  const ex = regs.find((r) => r.tipo === 'chamado' && r.chamadoId === chamadoId && !r.excluido);
  if (feito && !ex) await registrar({ tipo: 'chamado', data: dia, chamadoId, ref: dia + '|' + chamadoId });
  if (!feito && ex) await db.jRegistros.update(ex.id, { excluido: true, atualizadoEm: agora() });
}

// ---------- negociação ----------
export function negociacoesUsadas(registros, dia) {
  const seg = segundaDe(dia), dom = somaDias(seg, 6);
  const neg = registros.filter((r) => !r.excluido && (r.tipo === 'troca' || r.tipo === 'adiar'));
  return { dia: neg.filter((r) => r.data === dia).length, semana: neg.filter((r) => r.data >= seg && r.data <= dom).length };
}
// Custo em Combustível; sem Combustível, paga o dobro com o recurso que mais tiver.
export function custoNegociacao(E, tipo) {
  const v = tipo === 'troca' ? NEGOC.trocar : NEGOC.adiar;
  if ((E.recursos.combustivel || 0) >= v) return { combustivel: v };
  const maior = RECURSOS.filter((r) => r !== 'combustivel').sort((a, b) => E.recursos[b] - E.recursos[a])[0];
  return (E.recursos[maior] || 0) >= v * 2 ? { [maior]: v * 2 } : null;
}
export async function trocarChamado(dia, deId, paraId, custo) {
  const r = await db.meta.get(chaveRadio(dia)); if (!r) return;
  await db.meta.put({ ...r, ids: r.ids.map((x) => (x === deId ? paraId : x)), atualizadoEm: agora() });
  await registrar({ tipo: 'troca', data: dia, de: deId, para: paraId });
  await gastar(custo, 'troca de Chamado');
}
export async function adiarChamado(dia, chamadoId, custo) {
  // se este Chamado já foi adiado uma vez para hoje, não pode adiar de novo (vira obrigatório)
  const regs = await db.jRegistros.toArray();
  if (regs.some((r) => !r.excluido && r.tipo === 'adiar' && r.chamadoId === chamadoId && r.para === dia)) return false;
  await registrar({ tipo: 'adiar', data: dia, chamadoId, para: somaDias(dia, 1) });
  await gastar(custo, 'adiar Chamado');
  return true;
}

// ---------- lazer ----------
export const registrarLazer = (sub, comLavinia = false, dia = hojeStr()) => registrar({ tipo: 'lazer', sub, comLavinia, data: dia });
export const desfazerRegistro = (id) => db.jRegistros.update(id, { excluido: true, atualizadoEm: agora() });

// ---------- aleatórias da Rotina → Chamados (decisão de 04/12) ----------
export function aleatoriasAtivas(atividades, dia = hojeStr()) {
  return atividades.filter((a) => !a.excluido && !a.desativadoEm && a.tipo === 'semanal' && versaoEm(a.versoes, dia)?.aleatoria);
}
// cria um Chamado para cada aleatória (mesma frequência) e pausa a aleatória na Rotina (o histórico continua)
export async function aleatoriasParaChamados(atividades) {
  const lista = aleatoriasAtivas(atividades); let n = 0;
  for (const a of lista) {
    const v = versaoEm(a.versoes, hojeStr()) || {};
    const L = loreSugerida(a.nome);
    await salvarChamado({ id: 'ale-' + a.id, nome: a.nome, jogoNome: a.jogoNome || L.jogoNome, lore: a.jogoLore || L.jogoLore, vezes: v.vezes || 1, periodo: 'semana', tamanho: 'medio', area: a.jogoArea || (L.jogoNome !== a.nome ? L.jogoArea : areaDe({ id: a.id, a })), dias: [], origem: a.id });
    await desativar(a.id); n++;
  }
  return n;
}
