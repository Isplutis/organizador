// Refúgio › cartão de Finanças: as faturas, vindas do Reconstrução, e o botão que abre o gasto lá.
import { onMounted } from '../../lib/vue.esm-browser.prod.js';
import { rec, carregar, novoGasto } from '../servicos/resumo-servico.js';
import { R } from './fin-ui.js';

export default {
  emits: ['ir'],
  setup() { onMounted(carregar); return { rec, R, lancar: () => novoGasto() }; },
  template: `
  <section class="rf-box fn fn-ref" aria-label="Finanças">
    <div class="rf-box-cab"><span class="rf-et2" style="color:#8C9EF0">POSTO DE TROCA · FINANÇAS</span><button class="tj-link" @click="$emit('ir', 'financas')">abrir ›</button></div>
    <div class="fn-rl"><div v-if="rec.dados"><span class="s">{{ rec.dados.fatura.prev > rec.dados.fatura.total ? 'Faturas devem fechar perto de' : 'Faturas em aberto' }}</span><span class="n">{{ R(rec.dados.fatura.prev / 100) }}</span></div>
      <div v-else><span class="s">{{ rec.ligado ? 'Abra Finanças com a senha para ver as faturas.' : 'Ligue ao Reconstrução em Finanças para ver as faturas aqui.' }}</span></div><button class="btn primario" @click="lancar">+ Gasto</button></div>
  </section>`
};
