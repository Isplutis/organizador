// Finanças › Próximos (v2.51.0): o que já está comprometido, mês a mês (contas, faturas e gastos futuros cadastrados).
import { computed, reactive, ref, nextTick } from '../../lib/vue.esm-browser.prod.js';
import { R0, mesN, mesC, Barra } from './fin-ui.js';
import { avisar } from '../ui.js';
import { marcarPago } from '../servicos/fin-servico.js';
import { LinhaAgenda } from './fin-agora.js';

export default {
  components: { Barra, LinhaAgenda },
  props: { fin: Object, anoIni: String }, emits: ['item', 'fatura'],
  setup(p) {
    const ano = ref(p.anoIni), meses = computed(() => Array.from({ length: 12 }, (_, i) => ano.value + '-' + String(i + 1).padStart(2, '0')));
    const ini = p.fin.mesHoje.startsWith(ano.value) ? p.fin.mesHoje : meses.value[0], sel = ref(ini), aberto = reactive({ [ini]: true });
    const L = computed(() => meses.value.map((m) => ({ m, L: p.fin.agenda(m), ...p.fin.totalAgenda(m) }))), mx = computed(() => Math.max(1, ...L.value.map((x) => x.total))), atual = computed(() => L.value.find((x) => x.m === sel.value) || L.value[0]);
    const mudar = (n) => { ano.value = String(+ano.value + n); sel.value = meses.value[0]; };
    async function ir(m) { sel.value = m; aberto[m] = true; await nextTick(); document.getElementById('fn-mes-' + m)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    const vencidas = (x) => x.L.filter((i) => !i.pago && !i.naFatura && i.venc < p.fin.hoje);
    async function pagarVencidas(x) { const V = vencidas(x); try { for (const i of V) await marcarPago(i, x.m, true); avisar(V.length + ' marcadas como pagas'); } catch (e) { avisar(e.message); } }
    return { vencidas, pagarVencidas, ano, sel, aberto, L, mx, atual, mudar, ir, R0, mesN, mesC };
  },
  template: `
  <div>
    <div class="fn-mes"><button aria-label="Ano anterior" @click="mudar(-1)">‹</button><b>{{ ano }}</b><button aria-label="Próximo ano" @click="mudar(1)">›</button></div>
    <section class="fn-card m"><div class="fn-t"><h2>Comprometido em {{ ano }}</h2><button class="btn primario" @click="$emit('item', null, sel)">Cadastrar</button></div><div class="fn-b"><p class="s">{{ mesN(atual.m) }}: {{ R0(atual.total) }} entre contas, faturas e gastos cadastrados. O dia a dia fica de fora.</p>
      <div class="fn-ano"><button v-for="x in L" :key="x.m" :aria-pressed="x.m === sel" :aria-label="mesN(x.m) + ', ' + R0(x.total)" @click="ir(x.m)"><b :style="{ height: x.total / mx * 118 + 'px' }"></b>{{ mesC(x.m) }}</button></div></div></section>
    <details v-for="x in L" :key="x.m" :id="'fn-mes-' + x.m" class="fn-card fn-me" :open="aberto[x.m]" @toggle="aberto[x.m] = $event.target.open"><summary class="fn-t"><h2>{{ mesN(x.m) }}</h2><span class="n">{{ R0(x.total) }}</span></summary><div class="fn-b" style="--c:#8FC27A">
      <template v-if="x.L.length"><Barra :v="x.pago" :t="x.total"/><p class="s">Pago {{ R0(x.pago) }}. Falta {{ R0(x.total - x.pago) }}.</p><button v-if="vencidas(x).length > 1" class="btn" @click="pagarVencidas(x)">Marcar as {{ vencidas(x).length }} vencidas como pagas</button><LinhaAgenda v-for="i in x.L" :key="i.id" :x="i" :mes="x.m" :hoje="fin.hoje" @abrir="$event.auto ? $emit('fatura', $event) : $emit('item', $event.item)"/></template><p v-else class="s">Nada cadastrado.</p>
      <button class="fn-link" @click="$emit('item', null, x.m)">+ Cadastrar em {{ mesN(x.m).toLowerCase() }}</button></div></details>
  </div>`
};
