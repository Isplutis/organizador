// Finanças › "+ Gasto" (v2.29.0): valor no teclado, categoria (as mais usadas primeiro) e a última conta ou cartão usado. 2 toques.
import { ref, computed, inject, watch } from '../../lib/vue.esm-browser.prod.js';
import { avisar, Modal } from '../ui.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';
import { emojiCat } from './fin-catpicker.js';
import { tipoCat } from '../servicos/fin-teto.js';
import { PreviaTeto, Tipo } from './fin-2027.js';

const LS = 'finUltOrigem';
export default {
  components: { Modal, PreviaTeto, Tipo },
  emits: ['fechar', 'completo'],
  setup(props, { emit }) {
    const { D, fin } = inject('fin');
    const cents = ref(''), cat = ref(null), parcelas = ref(1), ess = ref(null);
    const padrao = computed(() => tipoCat(fin.value.topo(cat.value))), tipo = computed(() => ess.value || padrao.value);
    watch(cat, () => { ess.value = null; });
    const valor = computed(() => (+cents.value || 0) / 100);
    const tecla = (k) => { if (k === '⌫') cents.value = cents.value.slice(0, -1); else if (k !== '') cents.value = (cents.value + k).replace(/^0+/, '').slice(0, 8); };
    const cats = computed(() => {
      const vivas = D.categorias.value.filter((c) => !c.excluido), uso = {}, desde = somaDias(hojeStr(), -90);
      for (const l of D.lancs.value) if (!l.excluido && l.tipo === 'desp' && l.categoriaId && l.data >= desde) uso[l.categoriaId] = (uso[l.categoriaId] || 0) + 1;
      const usadas = vivas.filter((c) => uso[c.id]).sort((a, b) => uso[b.id] - uso[a.id]);
      const resto = vivas.filter((c) => !c.paiId && !uso[c.id]);
      return [...usadas, ...resto].slice(0, 10).map((c) => ({ id: c.id, nome: c.nome, emo: emojiCat(c, vivas) }));
    });
    const origens = computed(() => [
      ...D.contas.value.filter((c) => !c.excluido).sort((a, b) => (a.pessoa === 'PJ') - (b.pessoa === 'PJ') || (a.ordem ?? 0) - (b.ordem ?? 0)).map((c) => ({ k: 'c:' + c.id, n: c.nome + (c.pessoa === 'PJ' ? ' (PJ)' : '') })), // pessoais primeiro
      ...D.cartoes.value.filter((k) => !k.excluido).map((k) => ({ k: 'k:' + k.id, n: k.nome + ' (crédito)' }))]);
    const origem = ref((() => { try { return localStorage.getItem(LS) || ''; } catch { return ''; } })());
    if (!origens.value.some((o) => o.k === origem.value)) origem.value = origens.value[0]?.k || '';
    async function lancar() {
      if (!(valor.value > 0)) return avisar('Digite o valor');
      if (!cat.value) return avisar('Escolha a categoria');
      if (!origem.value) return avisar('Cadastre uma conta em Ajustes');
      const [t, id] = origem.value.split(':'), c = cats.value.find((x) => x.id === cat.value);
      await F.lancar({ tipo: 'desp', data: hojeStr(), descricao: c?.nome || 'Gasto', obs: '', valor: valor.value, moeda: 'BRL', cotacao: null, categoriaId: cat.value,
        contaId: t === 'c' ? id : null, cartaoId: t === 'k' ? id : null, parcelas: t === 'k' ? parcelas.value : 1, fixaId: null, fatura: null, ess: ess.value === padrao.value ? null : ess.value });
      try { localStorage.setItem(LS, origem.value); } catch { /* ok */ }
      avisar('Lançado ' + F.fmtR(valor.value, 2)); emit('fechar');
    }
    const completo = () => { const [t, id] = origem.value.split(':'); emit('completo', { tipo: 'desp', valor: valor.value || null, categoriaId: cat.value || null, contaId: t === 'c' ? id : null, cartaoId: t === 'k' ? id : null, moeda: 'BRL', ess: ess.value, parcelas: t === 'k' ? parcelas.value : 1 }); };
    return { parcelas, ess, tipo, ehCartao: computed(() => origem.value.startsWith('k:')), valor, tecla, cats, cat, origens, origem, lancar, completo, R: (n) => F.fmtR(n, 2) };
  },
  template: `
  <Modal titulo="Novo gasto" @fechar="$emit('fechar')">
    <div class="fg-visor" aria-live="polite">{{ R(valor) }}</div>
    <PreviaTeto v-if="ehCartao" :valor="valor" :parcelas="parcelas"></PreviaTeto>
    <div class="fg-tecl"><button v-for="k in ['1','2','3','4','5','6','7','8','9','','0','⌫']" :key="k" :disabled="k===''" :aria-label="k==='⌫' ? 'Apagar' : k" @click="tecla(k)">{{ k }}</button></div>
    <span class="rotulo">Categoria</span>
    <div class="fz-sub"><button v-for="c in cats" :key="c.id" class="chip" :class="{ ativo: cat===c.id }" :aria-pressed="cat===c.id" @click="cat = c.id">{{ c.emo }} {{ c.nome }}</button></div>
    <span class="rotulo">Conta ou cartão</span>
    <div class="fz-sub"><button v-for="o in origens" :key="o.k" class="chip" :class="{ ativo: origem===o.k }" :aria-pressed="origem===o.k" @click="origem = o.k">{{ o.n }}</button></div>
    <label v-if="ehCartao" class="t7-lin"><span>Parcelas</span><select v-model.number="parcelas"><option v-for="n in [1,2,3,4,5,6,7,8,9,10,11,12]" :key="n" :value="n">{{ n === 1 ? 'À vista' : n + 'x' }}</option></select></label>
    <Tipo v-if="cat" :v="tipo" @muda="ess = $event"></Tipo>
    <div class="acoes"><button class="btn" @click="completo">Mais opções</button><span class="espaco"></span><button class="btn primario" :disabled="!(valor > 0) || !cat" @click="lancar">Lançar {{ R(valor) }}</button></div>
  </Modal>`
};
