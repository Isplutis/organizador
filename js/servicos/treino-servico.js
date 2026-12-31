// Treino: natação e futebol com os números do Galaxy Watch (campo rel) e outros treinos. As fichas de musculação saíram da tela, mas continuam na tFichas.
import { db, uid } from '../db.js';
import { hojeStr, somaDias, inicioSemana } from './rotina-servico.js';
import { marcarChamado } from '../jogo/chamados-servico.js';

const agora = () => new Date().toISOString();
export const TIPOS = { ficha: ['🏋️', 'Treino da ficha'], futebol: ['⚽', 'Futebol'], natacao: ['🏊', 'Natação'], caminhada: ['🚶', 'Caminhada'], academia: ['🏋️', 'Academia'], outro: ['✨', 'Outro'] };
export const INTENS = { leve: 'Leve', media: 'Média', forte: 'Forte' };
export const META_SEMANA_MIN = 150;

export const CFG = { nat: 2, piscina: 25 }; // natações por semana e piscina que já vem preenchida
export const salvarCfg = (c) => db.meta.put({ chave: 'treinoCfg', valor: { nat: c.nat, piscina: c.piscina }, atualizadoEm: agora() });

// registra o treino; o futebol cumpre o Chamado do futebol e os demais o do treino, se estiverem no rádio de hoje
export async function salvarTreino(t) {
  // futebol já registrado pela Rotina e ainda sem números: registrar pelo Treino completa o mesmo, sem duplicar
  const daRot = !t.id && t.tipo === 'futebol' && await db.tTreinos.get(idRotina(t.data || hojeStr()));
  const reg = { id: t.id || (daRot && !daRot.excluido && semNumeros(daRot) ? daRot.id : uid()), data: t.data || hojeStr(), tipo: t.tipo, fichaId: t.fichaId || '', nome: t.nome || '', minutos: Math.max(1, Math.round(+t.minutos || 0)), intensidade: t.intensidade || 'media',
    exercicios: JSON.parse(JSON.stringify(t.exercicios || [])), rel: JSON.parse(JSON.stringify(t.rel || {})), obs: (t.obs || '').trim(), atualizadoEm: agora(), excluido: false };
  await db.tTreinos.put(reg);
  if (reg.data === hojeStr()) await cumprirChamados(reg).catch(() => {});
  return reg;
}
export async function excluirTreino(id) { await db.tTreinos.update(id, { excluido: true, atualizadoEm: agora() }); }
// Futebol marcado na Rotina = treino de 90 min (a duração da Rotina), que depois aceita os números do relógio
const idRotina = (d) => 'fut|' + d, semNumeros = (t) => !Object.keys(t.rel || {}).length && !t.obs;
export async function futebolDaRotina(d, feito) {
  const t = await db.tTreinos.get(idRotina(d));
  if (!feito) { if (t && !t.excluido && semNumeros(t)) await excluirTreino(t.id); return; } // com números digitados, fica
  if ((await db.tTreinos.where('data').equals(d).toArray()).some((x) => !x.excluido && x.tipo === 'futebol')) return;
  await salvarTreino({ minutos: 90, intensidade: 'forte', ...t, id: idRotina(d), tipo: 'futebol', data: d });
}
async function cumprirChamados(t) {
  const radio = await db.meta.get('radio-' + t.data); if (!radio?.ids?.length) return;
  const chs = (await db.jChamados.toArray()).filter((c) => !c.excluido && radio.ids.includes(c.id));
  const re = t.tipo === 'futebol' ? /futebol|mil[ií]cia/i : /treino|fortalecer|academia|nata[cç][aã]o|caminhada/i;
  for (const c of chs) if (re.test((c.nome || '') + ' ' + (c.jogoNome || '')) && !(t.tipo !== 'futebol' && /futebol|mil[ií]cia/i.test((c.nome || '') + ' ' + (c.jogoNome || '')))) await marcarChamado(t.data, c.id, true);
}

// ---------- números ----------
export function resumo(treinos, hoje = hojeStr()) {
  const L = treinos.filter((t) => !t.excluido), ano = hoje.slice(0, 4), ini = inicioSemana(hoje), fim = somaDias(ini, 6);
  const noAno = L.filter((t) => t.data.startsWith(ano)).length;
  const semMin = L.filter((t) => t.data >= ini && t.data <= fim).reduce((a, t) => a + t.minutos, 0);
  let seq = 0; for (let s = somaDias(ini, -7); ; s = somaDias(s, -7)) { const n = L.filter((t) => t.data >= s && t.data <= somaDias(s, 6)).length; if (n >= 1) seq++; else break; if (seq > 200) break; }
  if (L.some((t) => t.data >= ini && t.data <= fim)) seq++;
  return { noAno, semMin, seq, semana: Array.from({ length: 7 }, (_, i) => { const d = somaDias(ini, i); return { d, ts: L.filter((t) => t.data === d), hoje: d === hoje }; }) };
}
export function porSemana(treinos, hoje = hojeStr(), n = 8) {
  const ini = inicioSemana(hoje); return Array.from({ length: n }, (_, i) => { const s = somaDias(ini, -7 * (n - 1 - i)); return { s, min: treinos.filter((t) => !t.excluido && t.data >= s && t.data <= somaDias(s, 6)).reduce((a, t) => a + t.minutos, 0) }; });
}

// ---------- jogo ----------
export function bonusTreino(treinos, hoje = hojeStr()) {
  const r = {}, add = (d, it) => { if (d < hoje) (r[d] ||= []).push(it); };
  const L = treinos.filter((t) => !t.excluido).sort((a, b) => a.data.localeCompare(b.data) || (a.atualizadoEm || '').localeCompare(b.atualizadoEm || ''));
  const porSem = {};
  for (const t of L) {
    add(t.data, { id: 'treino|' + t.id, area: 'vigor', xp: 40, rec: 20, treino: true });
    const s = inicioSemana(t.data); porSem[s] = (porSem[s] || { n: 0, min: 0 }); porSem[s].n++; porSem[s].min += t.minutos;
    if (porSem[s].n === 3) add(t.data, { id: 'treino3|' + s, area: 'vigor', xp: 30, rec: 10, bau: true });
  }
  // semana com 150 min: +5 de moral no domingo seguinte
  for (const [s, v] of Object.entries(porSem)) if (v.min >= META_SEMANA_MIN) add(somaDias(s, 7), { id: 'treino150|' + s, area: 'vigor', xp: 20, rec: 5, moral: 5 });
  return r;
}
