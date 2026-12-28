// Módulo Finanças (v2.55.0): só o resumo do Reconstrução, a segurança do cofre e Compras, que mora aqui e funciona com o cofre fechado.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import * as C from '../servicos/cripto-servico.js';
import Resumo from './fin-resumo.js';
import Senha from './fin-senha.js';
import Seguranca from './fin-seguranca.js';
import Estoque from './estoque.js';
import { AjCab } from './aj-ui.js';

const lerS = (k, apaga) => { try { const v = sessionStorage.getItem(k); if (apaga) sessionStorage.removeItem(k); return v; } catch { return null; } };
export default {
  emits: ['ir'],
  components: { Resumo, Senha, Seguranca, Estoque, AjCab },
  setup(_, { emit }) {
    const liberado = computed(() => C.estado.carregado && C.estado.ativo && C.estado.aberto);
    const compras = ref(lerS('finAba', true) === 'compras'), irCompras = (v) => { compras.value = v; window.scrollTo(0, 0); }; // lido uma vez: senão Finanças abriria em Compras depois
    const ajustes = ref(lerS('finAjAberto', true) === '1'), deAj = ref(lerS('ajDe') === 'financas'); if (deAj.value) lerS('ajDe', true);
    const sairAj = () => { ajustes.value = false; if (deAj.value) { deAj.value = false; emit('ir', 'mais'); } };
    return { liberado, compras, irCompras, ajustes, deAj, sairAj };
  },
  template: `
  <section v-if="compras" class="pilha"><div class="fn fn-volta"><button class="btn" @click="irCompras(false)">‹ Finanças</button></div><Estoque @ir="$emit('ir', $event)"></Estoque></section>
  <template v-else-if="!liberado"><Senha></Senha><p class="fn fn-c"><button class="fn-link" @click="irCompras(true)">Abrir Compras (lista e despensa) sem senha</button></p></template>
  <div v-else-if="ajustes" class="ap fn"><AjCab :voltar="deAj ? 'Ajustes' : 'Finanças'" area="POSTO DE TROCA" titulo="Finanças" sub="Senha, digital e bloqueio. O resto se ajusta no Reconstrução." @voltar="sairAj"></AjCab><section class="ap-sec"><h3>Segurança</h3><Seguranca/></section></div>
  <section v-else class="fn"><div class="fn-topo"><button class="btn" @click="irCompras(true)">Compras</button><button class="btn" @click="ajustes = true">Ajustes</button></div><Resumo></Resumo></section>`
};
