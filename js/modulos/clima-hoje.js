// "Céu de hoje" (v2.10.0): cartão do clima no Refúgio com os avisos do rádio (Lua, futebol, chuva).
import { onMounted } from '../../lib/vue.esm-browser.prod.js';
import { usarClima } from './clima.js';

export default {
  emits: ['ir'],
  setup() { const cl = usarClima(); onMounted(() => cl.carregar()); return cl; },
  template: `
  <section v-if="agora" class="ch">
    <div class="ar-top"><button class="ar-et" @click="$emit('ir', 'clima')">CÉU DE HOJE ›</button><span class="ar-tot">{{ local && local.nome }}</span></div>
    <div class="ch-l"><span class="ch-ico" aria-hidden="true">{{ agora.i }}</span><b class="ch-temp">{{ agora.temp }}°</b>
      <span class="ch-txt"><b>{{ agora.jn }}</b><small>{{ agora.t }}{{ dia ? ' · ↑ ' + dia.max + '° ↓ ' + dia.min + '° · ☔ ' + dia.pct + '%' : '' }}</small></span></div>
    <small v-if="chuvaHoje" class="ch-av">🌧️ Chuva a partir das {{ chuvaHoje.de }} ({{ chuvaHoje.pct }}%)</small>
    <button v-for="(a, i) in avisos" :key="i" class="ch-av" @click="$emit('ir', a.ir)">{{ a.ico }} {{ a.txt }}</button>
  </section>`
};
