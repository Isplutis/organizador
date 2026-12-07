// Compras no jogo (Fase 12, aprovado em 07/12): só datas e contagens do estoque viram bônus.
// - item zerado reposto em até 3 dias: +10 XP de Engenho (Lar) por item;
// - domingo sem nenhum item zerado: baú;
// - lista toda comprada (o último item pendente marcado como comprado): +Combustível (Comércio).
import { db, agora } from '../db.js';
import { somaDias } from './rotina-servico.js';

const dia = (iso) => String(iso || '').slice(0, 10);
const difDias = (a, b) => (new Date(b) - new Date(a)) / 864e5;

// chamado pelo estoque depois de cada compra da lista: guarda o dia em que a lista ficou vazia
export async function registrarListaCompleta(hoje) {
  const pend = await db.lista.filter((l) => l.status === 'pendente' && !l.excluido).count();
  if (pend) return false;
  const m = (await db.meta.get('compJogo')) || { chave: 'compJogo', listas: {} };
  if (m.listas?.[hoje]) return false;
  await db.meta.put({ ...m, listas: { ...(m.listas || {}), [hoje]: true }, atualizadoEm: agora() });
  return true;
}

export function bonusCompras({ itens = [], movimentos = [], compJogo = null }, inicio, hoje) {
  const r = {}, add = (d, it) => { if (d >= (inicio || '') && d < hoje) (r[d] ||= []).push(it); };
  const vivos = new Set(itens.filter((i) => !i.excluido).map((i) => i.id));
  const porItem = {};
  for (const m of movimentos) if (vivos.has(m.itemId) && Number.isFinite(m.delta)) (porItem[m.itemId] ||= []).push(m);
  const primeiro = {};
  for (const [id, L] of Object.entries(porItem)) {
    L.sort((a, b) => String(a.data).localeCompare(String(b.data)));
    primeiro[id] = dia(L[0].data);
    let s = 0, zerouEm = null;
    for (const m of L) {
      const antes = s; s += m.delta;
      if (antes > 0 && s <= 0) zerouEm = m.data;
      else if (antes <= 0 && s > 0 && zerouEm) { if (difDias(zerouEm, m.data) <= 3) add(dia(m.data), { id: 'compz|' + id + '|' + dia(m.data), area: 'engenho', xp: 10, rec: 2 }); zerouEm = null; }
    }
  }
  // domingos sem nada zerado (foto do fim do domingo, só itens que já tinham movimento)
  let d = inicio || hoje; while (new Date(d + 'T12:00').getDay() !== 0) d = somaDias(d, 1);
  for (; d < hoje; d = somaDias(d, 7)) {
    const ids = Object.keys(porItem).filter((id) => primeiro[id] <= d);
    if (!ids.length) continue;
    const zerado = ids.some((id) => porItem[id].filter((m) => dia(m.data) <= d).reduce((a, m) => a + m.delta, 0) <= 0);
    if (!zerado) add(d, { id: 'compdom|' + d, area: 'engenho', xp: 20, rec: 5, bau: true });
  }
  for (const k of Object.keys(compJogo?.listas || {})) add(k, { id: 'complista|' + k, area: 'comercio', xp: 15, rec: 8 });
  return r;
}
