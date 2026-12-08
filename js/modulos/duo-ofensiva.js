// Ofensiva do Duolingo (v2.5.5): um cálculo só, usado no Refúgio, Alemão, Xadrez e Evolução, com edição.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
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

export default {
  components: { Modal },
  props: { cor: { type: String, default: 'ale' } },
  setup() {
    const o = usarOfensiva(), ed = ref(null);
    const hora = new Date().getHours();
    async function salvar() {
      const n = parseInt(ed.value, 10); if (!(n >= 0)) return avisar('Número inválido');
      await E.corrigirOfensiva(n, o.feitoHoje.value); ed.value = null; avisar('Ofensiva atualizada');
    }
    return { ...o, ed, salvar, noite: hora >= 20 };
  },
  template: `
  <section class="fz-card of-card">
    <div class="fz-tl"><span class="tj-et" :class="cor">OFENSIVA DO DUOLINGO</span><button class="tj-link" @click="ed = String(ofen)">Editar</button></div>
    <div class="of-l"><span class="of-n">🔥 {{ ofen }}</span><span><b>{{ ofen === 1 ? 'dia seguido' : 'dias seguidos' }}</b><small>recorde {{ recorde }} · {{ feitoHoje ? 'feito hoje ✓' : noite ? 'ainda não feito hoje: não perca a sequência' : 'ainda não feito hoje' }}</small></span></div>
    <Modal v-if="ed !== null" titulo="Editar ofensiva" @fechar="ed = null">
      <label class="campo">Ofensiva atual (como aparece no Duolingo) <input v-model="ed" inputmode="numeric" autofocus @keyup.enter="salvar"></label>
      <p class="dica">Daqui para frente o app soma 1 a cada dia marcado. Hoje {{ feitoHoje ? 'já está marcado e conta neste número.' : 'ainda não está marcado: ao marcar, soma 1.' }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </section>`
};
