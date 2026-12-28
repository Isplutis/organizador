// Refúgio › cartão de Finanças (v2.51.0): quanto dá para gastar por dia e o botão de lançar na hora do gasto.
import { computed, ref, watch, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { Modal } from '../ui.js';
import * as C from '../servicos/cripto-servico.js';
import * as F from '../servicos/fin-servico.js';
import { Cadeado } from './cadeado.js';
import { JanelaGasto } from './fin-janelas.js';
import { rec, carregar, RECONSTRUCAO } from '../servicos/resumo-servico.js';
import { doMes } from './fin-agora.js';
import { R0, mesL, Tag, Barra } from './fin-ui.js';

export default {
  components: { Modal, Cadeado, JanelaGasto, Tag, Barra }, emits: ['ir'],
  setup(_, { emit }) {
    const { fin, contas } = F.usarFin(), T = computed(() => (fin.value ? doMes(fin.value) : null)), vazio = computed(() => !fin.value || fin.value.planoDe(fin.value.mesHoje).vazio);
    const aberto = computed(() => C.estado.ativo && C.estado.aberto), janela = ref(false), cofre = ref(false);
    onMounted(carregar);
    async function lancar() {
      if (rec.marca()) return void window.open(RECONSTRUCAO + '#novo', '_blank', 'noopener'); // ligado: o gasto é lançado lá
      if (!C.estado.ativo) return emit('ir', 'financas'); // sem senha criada: a tela de Finanças cuida disso
      if (aberto.value) return (janela.value = true);
      if (C.temDigital()) try { await C.desbloquearDigital(); return (janela.value = true); } catch { /* cancelou ou falhou: oferece a senha */ }
      cofre.value = true;
    }
    watch(aberto, (v) => { if (v && cofre.value) { cofre.value = false; janela.value = true; } if (!v) janela.value = false; });
    return { fin, contas, T, vazio, aberto, janela, cofre, lancar, R0, mesL, rec };
  },
  template: `
  <section class="rf-box fn fn-ref" aria-label="Finanças">
    <div class="rf-box-cab"><span class="rf-et2" style="color:#8C9EF0">POSTO DE TROCA · FINANÇAS</span><button class="tj-link" @click="$emit('ir', 'financas')">abrir ›</button></div>
    <div v-if="rec.dados" class="fn-rl"><div><span class="s">{{ rec.dados.fatura.prev > rec.dados.fatura.total ? 'Faturas devem fechar perto de' : 'Faturas em aberto' }}</span><span class="n">{{ R0(rec.dados.fatura.prev / 100) }}</span></div><button class="btn primario" @click="lancar">+ Gasto</button></div>
    <div v-else class="fn-rl"><div v-if="aberto && T && !vazio"><span class="s">Livre por dia</span><span class="n">{{ R0(T.porDia) }}</span></div><div v-else><span class="s">{{ !aberto ? 'Cofre trancado. O gasto pede a digital ou a senha.' : T && T.gasto ? R0(T.gasto) + ' em ' + mesL(T.m) + ', fora do plano.' : 'Lance o gasto na hora em que ele acontece.' }}</span></div>
      <Tag v-if="aberto && T && !vazio" :r="T.r"/><button class="btn primario" @click="lancar">+ Gasto</button></div>
    <template v-if="!rec.dados && aberto && T && !vazio"><Barra :v="T.gasto" :t="T.teto" :m="T.fr"/><span class="s">{{ R0(T.gasto) }} de {{ R0(T.teto) }} em {{ mesL(T.m) }}</span></template>
    <Modal v-if="cofre" titulo="Abrir o cofre" @fechar="cofre = false"><Cadeado titulo="Finanças trancada"></Cadeado><div class="acoes"><span class="espaco"></span><button class="btn" @click="cofre = false">Cancelar</button></div></Modal>
    <JanelaGasto v-if="janela && fin" :fin="fin" :contas="contas" :inicial="null" @fechar="janela = false"></JanelaGasto>
  </section>`
};
