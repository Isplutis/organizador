// Ofensiva do Duolingo (v2.5.5): um cálculo só, usado no Refúgio, Alemão, Xadrez e Evolução, com edição.
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import * as E from '../servicos/estudos-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';

export function usarOfensiva() {
  const hoje = hojeStr();
  const marc = vivo(() => db.marcacoes.where('atividadeId').anyOf(E.DUO_IDS).toArray(), []);
  const base = vivo(() => db.meta.get('duoBase'), null);
  const feitos = computed(() => new Set(marc.value.filter((m) => m.valor === 'f' || m.valor === 'o').map((m) => m.data)));
  const feitoHoje = computed(() => feitos.value.has(hoje));
  const ofen = computed(() => E.ofensiva(base.value, feitos.value, hoje));
  const recorde = computed(() => { let m = 0, run = 0, ant = null; for (const x of [...feitos.value].sort()) { run = ant && somaDias(ant, 1) === x ? run + 1 : 1; m = Math.max(m, run); ant = x; } return Math.max(m, ofen.value); });
  return { ofen, recorde, feitoHoje };
}
