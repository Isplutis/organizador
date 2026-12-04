// Tela do Refúgio: construir, melhorar e consertar as estruturas (gasta recursos; efeito vale a partir de amanhã).
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar, confirmar } from '../ui.js';
import { ESTRUTURAS, ESTRUTURA_INFO, CUSTO_NIVEL, AREAS } from './config.js';
import * as J from './jogo-servico.js';

const RN = Object.fromEntries(Object.values(AREAS).map((a) => [a.recurso, a.rnome]));
export default {
  props: { E: Object },
  setup(props) {
    const lista = computed(() => Object.entries(ESTRUTURAS).map(([k, x]) => {
      const st = props.E.estruturas[k], n = st.nivel, prox = n < 3 ? CUSTO_NIVEL[n] : null;
      return { k, nome: x.nome, n, danificada: st.danificada, lore: ESTRUTURA_INFO[k].lore, agora: n ? ESTRUTURA_INFO[k].efeito(n) : 'ainda não construída', depois: n < 3 ? ESTRUTURA_INFO[k].efeito(n + 1) : null,
        custo: prox ? x.custo.map((r) => ({ r, nome: RN[r], v: prox, falta: Math.max(0, prox - props.E.recursos[r]) })) : [], pode: J.podeConstruir(props.E, k), conserto: J.custoConserto(props.E, k) };
    }));
    const construidas = computed(() => lista.value.filter((x) => x.n > 0).length);
    async function construir(x) {
      if (!x.pode) return avisar('Faltam recursos');
      const txt = x.custo.map((c) => `${c.v} ${c.nome}`).join(' + ');
      if (!(await confirmar({ titulo: `${x.n ? 'Melhorar' : 'Construir'} ${x.nome}?`, texto: `Custa ${txt}. ${x.depois} (vale a partir de amanhã).`, ok: x.n ? 'Melhorar' : 'Construir' }))) return;
      await J.construir(x.k); avisar(`${x.nome} nível ${x.n + 1}`);
    }
    async function consertar(x) {
      if ((props.E.recursos.sucata || 0) < x.conserto) return avisar(`Faltam ${x.conserto - props.E.recursos.sucata} de Sucata`);
      await J.consertar(x.k); avisar(`${x.nome} consertada`);
    }
    return { lista, construidas, construir, consertar };
  },
  template: `
  <div class="tl-pg">
    <section class="tl-hero"><span class="tj-et">O REFÚGIO · A TORRE DO VALE</span><h2>Refúgio</h2>
      <p class="tj-txt">{{ construidas }} de 9 estruturas de pé. Cada uma dá um benefício real no jogo. Os Ocos podem danificar o que foi construído: conserte com Sucata.</p></section>
    <div class="tl-grade">
      <section v-for="x in lista" :key="x.k" class="tl-card" :class="{ dano: x.danificada, zero: !x.n }">
        <div class="entre"><b>{{ x.nome }}</b><span class="tl-pips" :aria-label="'Nível ' + x.n + ' de 3'"><i v-for="i in 3" :key="i" :class="{ on: i <= x.n }"></i></span></div>
        <em class="tl-lore">"{{ x.lore }}"</em>
        <small :class="x.danificada ? 'tl-alerta' : x.n ? 'tl-ef' : 'tl-sub'">{{ x.danificada ? 'Danificada pelos Ocos: sem efeito até consertar' : 'Agora: ' + x.agora }}</small>
        <small v-if="x.depois" class="tl-sub">Próximo nível: {{ x.depois }}</small>
        <div v-if="x.custo.length" class="tl-custo"><span v-for="c in x.custo" :key="c.r" :class="{ falta: c.falta }">{{ c.v }} {{ c.nome }}{{ c.falta ? ' (faltam ' + c.falta + ')' : '' }}</span></div>
        <button v-if="x.danificada" class="tj-btn2" @click="consertar(x)">Consertar ({{ x.conserto }} Sucata)</button>
        <button v-else-if="x.n < 3" class="tj-btn2" :disabled="!x.pode" @click="construir(x)">{{ x.n ? 'Melhorar' : 'Construir' }}</button>
        <small v-else class="tl-max">Nível máximo</small>
      </section>
    </div>
  </div>`
};
