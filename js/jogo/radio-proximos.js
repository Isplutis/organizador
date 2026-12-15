// Rádio › Próximos (v2.31.0): o que vem nos próximos 30 dias, de todas as áreas, numa lista só. Toque leva à área.
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { usarPrazos, dm } from './radio-prazos.js';
import { hojeStr, somaDias, difDias } from '../servicos/rotina-servico.js';

export default {
  emits: ['ir'],
  setup() {
    const hoje = hojeStr(), fim = somaDias(hoje, 30), prazos = usarPrazos(30);
    const grupos = computed(() => {
      const g = [];
      for (const x of prazos.value.filter((p) => p.d > hoje)) { const n = difDias(x.d, hoje); const nome = n === 1 ? 'Amanhã' : n <= 7 ? 'Esta semana' : 'Até ' + dm(fim); (g.at(-1)?.n === nome ? g.at(-1) : g[g.push({ n: nome, l: [] }) - 1]).l.push(x); }
      return g;
    });
    return { grupos, dm };
  },
  template: `
  <section class="tj-radio rdx">
    <p v-if="!grupos.length" class="dica">Nada nos próximos 30 dias.</p>
    <template v-for="g in grupos" :key="g.n">
      <span class="rd-g">{{ g.n.toUpperCase() }}</span>
      <button v-for="x in g.l" :key="x.k" class="rdx-l" :style="{ '--c': x.cor }" @click="$emit('ir', x.ir)">
        <i aria-hidden="true">{{ x.ic }}</i><span><b><em class="rdx-tag">{{ x.tag }}</em>{{ x.t }}</b><small>{{ x.s }}</small></span><em class="num">{{ dm(x.d) }}</em>
      </button>
    </template>
    <p class="dica">Diárias e semanais ficam na Rotina; aqui entra o que tem prazo: Casa, Lua, Trabalho, Finanças (com o cofre aberto), Saúde e compromissos.</p>
  </section>`
};
