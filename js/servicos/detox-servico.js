// Detox (Fase 4): hábitos a abandonar com contador desde a última recaída, tempo de tela por dia e Ocorrências.
// Hábitos, recaídas e tempo de tela ficam em claro (o jogo usa: baú a cada 7 dias limpos). Ocorrências são cifradas.
import { db, uid, agora } from '../db.js';
import { hojeStr, somaDias } from './rotina-servico.js';

export const HABITOS_INICIAIS = ['Celular na cama', 'Celular com a Lavinia', 'Redes sociais depois das 22h'];
export const TIPOS_OCORR = ['Episódio de TDAH', 'Discussão com a Lavinia', 'Crise de ansiedade', 'Impulso de compra'];
export const GATILHOS = ['sono ruim', 'cansaço', 'fome', 'muitas abas abertas', 'celular', 'barulho', 'prazo apertado', 'dia sem pausa', 'cobrança', 'tédio'];

export async function garantirHabitos() {
  if (await db.meta.get('mig-detox-1')) return;
  const hoje = hojeStr(), ja = await db.dHabitos.toArray();
  for (const n of HABITOS_INICIAIS) if (!ja.some((h) => h.nome === n)) await db.dHabitos.put({ id: uid(), nome: n, inicio: hoje, ativo: true, excluido: false, atualizadoEm: agora() });
  await db.meta.put({ chave: 'mig-detox-1', valor: true, atualizadoEm: agora() });
}
export const novoHabito = (nome) => db.dHabitos.put({ id: uid(), nome: nome.trim(), inicio: hojeStr(), ativo: true, excluido: false, atualizadoEm: agora() });
export const excluirHabito = (id) => db.dHabitos.update(id, { excluido: true, atualizadoEm: agora() });
export async function recair(habitoId, data = hojeStr(), nota = '') {
  const id = habitoId + '|' + data; // no máximo uma recaída por dia por hábito
  await db.dRecaidas.put({ id, habitoId, data, nota, excluido: false, atualizadoEm: agora() });
}
export const desfazerRecaida = (habitoId, data) => db.dRecaidas.update(habitoId + '|' + data, { excluido: true, atualizadoEm: agora() });

// estado de um hábito: dias limpos atuais, recorde, últimos 14 dias, ano (para a grade)
export function estadoHabito(h, recaidas, hoje = hojeStr()) {
  const rs = new Set(recaidas.filter((r) => !r.excluido && r.habitoId === h.id).map((r) => r.data));
  const ini = h.inicio || hoje;
  let atual = 0; for (let d = hoje; d >= ini && !rs.has(d); d = somaDias(d, -1)) atual++;
  if (rs.has(hoje)) atual = 0;
  let rec = 0, c = 0; for (let d = ini; d <= hoje; d = somaDias(d, 1)) { c = rs.has(d) ? 0 : c + 1; rec = Math.max(rec, c); }
  const ult14 = Array.from({ length: 14 }, (_, i) => { const d = somaDias(hoje, i - 13); return { d, st: d < ini ? 'vazio' : rs.has(d) ? 'recaida' : d === hoje ? 'hoje' : 'limpo' }; });
  return { atual, recorde: rec, novoRecorde: atual > 0 && atual === rec && rec >= 3, recaiuHoje: rs.has(hoje), ult14, rs, ini };
}
export function gradeAno(h, rs, ano, hoje = hojeStr()) {
  const ini = new Date(+ano, 0, 1), off = (ini.getDay() + 6) % 7, dias = [];
  for (let i = 0; i < off; i++) dias.push({ st: 'fora' });
  for (let d = new Date(ini); d.getFullYear() === +ano; d.setDate(d.getDate() + 1)) {
    const s = d.toISOString().slice(0, 10);
    dias.push({ d: s, st: s > hoje || s < (h.inicio || hoje) ? 'vazio' : rs.has(s) ? 'recaida' : 'limpo' });
  }
  return { dias, limpos: dias.filter((x) => x.st === 'limpo').length, recaidas: dias.filter((x) => x.st === 'recaida').length };
}
// tempo de tela (minutos)
export const salvarTela = (data, celular, redes) => db.dTela.put({ id: data, data, celular: +celular || 0, redes: +redes || 0, excluido: false, atualizadoEm: agora() });
export const META_TELA = { celular: 180, redes: 90 };
// ocorrências (cifradas)
export async function salvarOcorr(v) { const x = JSON.parse(JSON.stringify(v)); await db.dOcorr.put({ ...x, id: x.id || uid(), excluido: false, atualizadoEm: agora() }); }
export const excluirOcorr = (id) => db.dOcorr.update(id, { excluido: true, atualizadoEm: agora() });
export function padroes(lista, telas, diario, hoje = hojeStr()) {
  const desde = somaDias(hoje, -29), L = lista.filter((o) => !o.excluido && !o._bloq && o.data >= desde);
  const gat = {}, aj = {}; let sonoRuim = 0, tarde = 0, noite = 0;
  for (const o of L) {
    for (const g of o.gatilhos || []) gat[g] = (gat[g] || 0) + 1;
    if (o.ajudou) aj[o.ajudou.toLowerCase()] = (aj[o.ajudou.toLowerCase()] || 0) + 1;
    const h = +(o.hora || '12').slice(0, 2); if (h >= 14 && h < 18) tarde++; if (h >= 22 || h < 5) noite++;
    const dd = diario.find((x) => x.data === o.data); if (dd && dd.sonoQ && dd.sonoQ <= 2) sonoRuim++;
  }
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
  return { n: L.length, gat: top(gat), aj: top(aj), sonoRuim, tarde, noite };
}
// para o jogo: dias em que cada hábito completou um múltiplo de 7 dias limpos (baú)
export function marcosDetox(habitos, recaidas, hoje = hojeStr()) {
  const r = {};
  for (const h of habitos.filter((x) => !x.excluido)) {
    const rs = new Set(recaidas.filter((x) => !x.excluido && x.habitoId === h.id).map((x) => x.data));
    let c = 0; for (let d = h.inicio || hoje; d < hoje; d = somaDias(d, 1)) { c = rs.has(d) ? 0 : c + 1; if (c > 0 && c % 7 === 0) (r[d] ||= []).push({ id: 'detox|' + h.id + '|' + d, area: 'disciplina', xp: 40, rec: 15, bau: true }); }
  }
  return r;
}
