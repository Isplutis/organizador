// "Jogos de hoje" (v2.9.0): cartão no Refúgio; um jogo por vez, arraste para cima/baixo para o próximo (v2.14.0). Some em dia sem jogo.
import { ref, watch, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { vivo } from '../db.js';
import * as F from '../servicos/futebol-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { Partida } from './futebol.js';

export default {
  components: { Partida },
  emits: ['ir'],
  setup() {
    const hoje = hojeStr(), cfg = vivo(() => F.lerCfg(), null), jogos = ref([]);
    async function carregar() { if (!cfg.value) return; try { const r = await F.jogosDoDia(hoje, cfg.value.ligas, hoje); jogos.value = F.ordenar(r.jogos, cfg.value.times); } catch { /* sem sinal: cartão some */ } }
    watch(() => cfg.value?.ligas?.join(), carregar);
    let t = null;
    onMounted(() => { t = setInterval(() => { if (jogos.value.some((j) => j.estado === 'in')) carregar(); }, 60e3); });
    onUnmounted(() => clearInterval(t));
    const at = ref(0), rolou = (e) => { at.value = Math.round(e.target.scrollTop / (e.target.clientHeight || 1)); };
    return { jogos, cfg, F, at, rolou };
  },
  template: `
  <section v-if="jogos.length" class="fh">
    <div class="ar-top"><button class="ar-et" @click="$emit('ir', 'futebol')">⚽ JOGOS DE HOJE ›</button><span class="ar-tot"><b>{{ Math.min(at + 1, jogos.length) }}/{{ jogos.length }}</b>{{ jogos.some((j) => j.estado === 'in') ? ' · ao vivo' : '' }}{{ jogos.length > 1 ? ' ↕' : '' }}</span></div>
    <div class="fh-trilho" role="list" tabindex="0" aria-label="Jogos de hoje, arraste para cima ou para baixo" @scroll.passive="rolou"><Partida v-for="j in jogos" :key="j.id" role="listitem" :j="j" :fav="F.ehFav(j, cfg.times)" liga></Partida></div>
  </section>`
};
