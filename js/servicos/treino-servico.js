// Treino (Fase 7): treinos registrados (ficha, futebol, natação, caminhada, academia), fichas com progressão e marcos.
import { db, uid } from '../db.js';
import { hojeStr, somaDias, inicioSemana } from './rotina-servico.js';
import { marcarChamado } from '../jogo/chamados-servico.js';

const agora = () => new Date().toISOString();
export const TIPOS = { ficha: ['🏋️', 'Treino da ficha'], futebol: ['⚽', 'Futebol'], natacao: ['🏊', 'Natação'], caminhada: ['🚶', 'Caminhada'], academia: ['🏋️', 'Academia'], outro: ['✨', 'Outro'] };
export const INTENS = { leve: 'Leve', media: 'Média', forte: 'Forte' };
export const META_ANO = 80, META_SEMANA_MIN = 150;

export const FICHAS_PADRAO = [
  { id: 'ficha-casa-a', nome: 'Casa A · pernas e core', dias: [1, 4], exercicios: [['Agachamento', 3, 15, 'reps'], ['Afundo alternado', 3, 12, 'reps'], ['Prancha', 3, 30, 's'], ['Ponte de glúteo', 3, 15, 'reps'], ['Abdominal bicicleta', 3, 20, 'reps']] },
  { id: 'ficha-casa-b', nome: 'Casa B · braços e costas', dias: [2, 5], exercicios: [['Flexão (joelho)', 3, 10, 'reps'], ['Remada com mochila', 3, 12, 'reps'], ['Tríceps no banco', 3, 10, 'reps'], ['Superman', 3, 12, 'reps'], ['Prancha lateral', 3, 20, 's']] }
];
export async function garantirFichas() {
  if (await db.meta.get('mig-tFichas-1')) return;
  if (!(await db.tFichas.count())) for (const f of FICHAS_PADRAO) await db.tFichas.put({ id: f.id, nome: f.nome, dias: f.dias, exercicios: f.exercicios.map(([nome, series, reps, unidade], i) => ({ id: f.id + '-x' + i, nome, series, reps, unidade, carga: null })), atualizadoEm: '2026-12-07T00:00:00Z', excluido: false });
  await db.meta.put({ chave: 'mig-tFichas-1', valor: true });
}
export async function salvarFicha(f) { f = JSON.parse(JSON.stringify(f)); await db.tFichas.put({ ...f, id: f.id || uid(), exercicios: (f.exercicios || []).filter((x) => x.nome && x.nome.trim()).map((x) => ({ ...x, id: x.id || uid() })), atualizadoEm: agora(), excluido: false }); }
export async function excluirFicha(id) { await db.tFichas.update(id, { excluido: true, atualizadoEm: agora() }); }

// registra o treino; o futebol cumpre o Chamado do futebol e os demais o do treino, se estiverem no rádio de hoje
export async function salvarTreino(t) {
  const reg = { id: t.id || uid(), data: t.data || hojeStr(), tipo: t.tipo, fichaId: t.fichaId || '', nome: t.nome || '', minutos: Math.max(1, Math.round(+t.minutos || 0)), intensidade: t.intensidade || 'media',
    exercicios: JSON.parse(JSON.stringify(t.exercicios || [])), obs: (t.obs || '').trim(), atualizadoEm: agora(), excluido: false };
  await db.tTreinos.put(reg);
  if (reg.data === hojeStr()) await cumprirChamados(reg).catch(() => {});
  // progressão: exercício fechado em todas as séries 2 vezes seguidas = sugestão de subir
  return reg;
}
export async function excluirTreino(id) { await db.tTreinos.update(id, { excluido: true, atualizadoEm: agora() }); }
async function cumprirChamados(t) {
  const radio = await db.meta.get('radio-' + t.data); if (!radio?.ids?.length) return;
  const chs = (await db.jChamados.toArray()).filter((c) => !c.excluido && radio.ids.includes(c.id));
  const re = t.tipo === 'futebol' ? /futebol|mil[ií]cia/i : /treino|fortalecer|academia|nata[cç][aã]o|caminhada/i;
  for (const c of chs) if (re.test((c.nome || '') + ' ' + (c.jogoNome || '')) && !(t.tipo !== 'futebol' && /futebol|mil[ií]cia/i.test((c.nome || '') + ' ' + (c.jogoNome || '')))) await marcarChamado(t.data, c.id, true);
}
// sugestão de progressão para cada exercício da ficha (fechou tudo nas 2 últimas vezes)
export function sugestoes(ficha, treinos) {
  const L = treinos.filter((t) => !t.excluido && t.fichaId === ficha.id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 2);
  if (L.length < 2) return {};
  const r = {}; for (const x of ficha.exercicios) if (L.every((t) => t.exercicios?.find((e) => e.id === x.id)?.feito)) r[x.id] = x.unidade === 's' ? `${x.reps} → ${x.reps + 10} s` : x.carga ? `carga ${x.carga} → ${Math.round(x.carga * 1.05 * 2) / 2} kg` : `${x.reps} → ${x.reps + 2}`;
  return r;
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
export const treinosNoAno = (treinos, ano) => treinos.filter((t) => !t.excluido && t.data.startsWith(ano)).length;
