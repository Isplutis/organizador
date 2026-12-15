// Finanças › Contas do mês (v2.30.0): contas fixas e assinaturas numa lista só, com o status do mês; o cadastro continua em Ajustes › Contas fixas.
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import * as F from '../servicos/fin-servico.js';
import Assinaturas from './fin-assinaturas.js';

const ddmm = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');
export default {
  components: { Assinaturas },
  setup() {
    const { fin, abrirConfig } = inject('fin');
    const filtro = ref('todas');
    const lista = computed(() => (fin.value?.fixas || []).filter((f) => !f.excluido && (filtro.value === 'todas' || (filtro.value === 'assin') === !!f.assinatura))
      .map((f) => ({ ...f, brl: f.moeda === 'USD' ? f.valor * fin.value.cot : f.valor, st: f.pago ? 'pago' : f.naFatura ? 'no cartão' : f.atrasada ? 'atrasada' : f.hoje ? 'vence hoje' : 'a vencer' }))
      .sort((a, b) => (a.venc || '').localeCompare(b.venc || '')));
    const total = computed(() => lista.value.filter((f) => f.tipo !== 'rec').reduce((a, f) => a + f.brl, 0));
    const editar = () => { sessionStorage.setItem('finAjSec', 'fixas'); abrirConfig(); };
    return { filtro, lista, total, editar, ddmm, R: (n) => F.fmtR(n, 2) };
  },
  template: `
  <div class="f3">
    <div class="f5-seg" role="tablist"><button v-for="[k, n] in [['todas','Todas'],['fixas','Fixas'],['assin','Assinaturas']]" :key="k" :class="{ on: filtro===k }" :aria-selected="filtro===k" @click="filtro = k">{{ n }}</button></div>
    <section class="f3-card">
      <p v-if="!lista.length" class="dica">Nada cadastrado aqui. Cadastre em "Editar contas fixas".</p>
      <div v-for="f in lista" :key="f.id" class="f4-fat"><span class="f4-t"><b>{{ f.nome }}</b><small>{{ f.venc ? 'dia ' + ddmm(f.venc) : '' }}{{ f.assinatura ? ' · assinatura' : '' }}{{ f.tipo === 'rec' ? ' · entrada' : '' }}</small></span>
        <span class="f4-v">{{ f.tipo === 'rec' ? '+' : '' }}{{ R(f.brl) }}<small :class="f.st === 'atrasada' ? 'passou' : f.st === 'vence hoje' ? 'alerta' : f.st === 'pago' ? 'ok' : ''">{{ f.st }}</small></span></div>
      <div v-if="lista.length" class="f4-leg" style="margin-top:8px"><span>Total de saídas no mês</span><b>{{ R(total) }}</b></div>
    </section>
    <button class="btn largo" @click="editar">Editar contas fixas</button>
    <template v-if="filtro !== 'fixas'"><div class="f4-rot"><span>Assinaturas</span></div><Assinaturas></Assinaturas></template>
  </div>`
};
