// "Jogos de hoje" (v2.9.0): cartão no Refúgio, arrasta para o lado para ver todos os jogos do dia. Some em dia sem jogo.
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
    return { jogos, cfg, F };
  },
  template: `
  <section v-if="jogos.length" class="fh">
    <div class="ar-top"><button class="ar-et" @click="$emit('ir', 'futebol')">⚽ JOGOS DE HOJE ›</button><span class="ar-tot"><b>{{ jogos.length }}</b> jogo{{ jogos.length === 1 ? '' : 's' }}{{ jogos.some((j) => j.estado === 'in') ? ' · ao vivo' : '' }}</span></div>
    <div class="fh-trilho" role="list" aria-label="Jogos de hoje, arraste para o lado"><Partida v-for="j in jogos" :key="j.id" role="listitem" :j="j" :fav="F.ehFav(j, cfg.times)" liga></Partida></div>
  </section>`
};
