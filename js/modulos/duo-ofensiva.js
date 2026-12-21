// Ofensiva do Duolingo (v2.5.5): um cálculo só, usado no Refúgio, Alemão, Xadrez e Evolução, com edição.
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import * as E from '../servicos/estudos-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';

export function usarOfensiva() {
  const hoje = hojeStr();
  const marc = vivo(() => db.marcacoes.where('atividadeId').anyOf([...E.DUO_IDS, E.DUO_GELO]).toArray(), []);
  const base = vivo(() => db.meta.get('duoBase'), null);
  const dias = (gelado) => new Set(marc.value.filter((m) => (m.valor === 'f' || m.valor === 'o') && (m.atividadeId === E.DUO_GELO) === gelado).map((m) => m.data));
  const feitos = computed(() => dias(false)), gelo = computed(() => dias(true));
  const feitoHoje = computed(() => feitos.value.has(hoje));
  const ofen = computed(() => E.ofensiva(base.value, feitos.value, hoje, gelo.value));
  const recorde = computed(() => { let m = 0, run = 0, ant = null; for (const x of [...new Set([...feitos.value, ...gelo.value])].sort()) { const n = feitos.value.has(x) ? 1 : 0; run = ant && somaDias(ant, 1) === x ? run + n : n; m = Math.max(m, run); ant = x; } return Math.max(m, ofen.value); });
  return { ofen, recorde, feitoHoje, feitos, gelo };
}
