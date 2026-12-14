// Tela do Mercador (v2.22.0): só recompensas reais, criadas por você e pagas com recursos.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { AREAS, REAL_POR_REAL, MERCADOR_CARO } from './config.js';
import { eventoEm } from './semana-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as J from './jogo-servico.js';

const RN = Object.fromEntries(Object.values(AREAS).map((a) => [a.recurso, a.rnome]));
const precoTxt = (p) => Object.entries(p).map(([r, v]) => `${v} ${RN[r]}`).join(' + ') || 'grátis';
export default {
  components: { Modal },
  props: { E: Object, livro: Array },
  setup(props) {
    // limite estourado em Finanças neste mês = Mercador 25% mais caro; semana do comerciante viajante = 25% mais barato
    const finJogo = vivo(() => db.meta.get('finJogo'), null);
    const caro = computed(() => !!finJogo.value?.estouro?.[hojeStr().slice(0, 7)]);
    const comerciante = eventoEm(hojeStr()) === 'comerciante';
    const mult = computed(() => (caro.value ? MERCADOR_CARO : comerciante ? 0.75 : 1));
    // recompensas reais
    const merc = vivo(() => J.lerMercador(), { reais: [] });
    const reais = computed(() => (merc.value?.reais || []).filter((r) => !r.excluido).map((r) => ({ ...r, custo: J.custoTotal(props.E, Math.ceil(r.preco * mult.value)), precoAtual: Math.ceil(r.preco * mult.value), vezes: props.livro.filter((l) => !l.excluido && String(l.item || '').startsWith('real:' + r.id + ':')).length })));
    const total = computed(() => Object.values(props.E.recursos).reduce((a, b) => a + b, 0));
    const ed = ref(null);
    const novo = () => { ed.value = { nome: '', valor: '', preco: '' }; };
    const sugerido = computed(() => (ed.value && Number(ed.value.valor) > 0 ? Math.round(Number(ed.value.valor) * REAL_POR_REAL) : null));
    async function salvar() {
      const x = ed.value; if (!x.nome.trim()) return avisar('Dê um nome');
      if (!x.preco && sugerido.value) x.preco = sugerido.value; if (!(Number(x.preco) > 0)) return avisar('Defina o preço em recursos');
      await J.salvarReal(x); ed.value = null; avisar('Recompensa criada');
    }
    async function excluir() { if (!(await confirmar({ titulo: 'Excluir recompensa?', texto: ed.value.nome, ok: 'Excluir' }))) return; await J.excluirReal(ed.value.id); ed.value = null; }
    async function resgatar(r) {
      if (!r.custo) return avisar(`Faltam ${r.precoAtual - total.value} recursos`);
      if (!(await confirmar({ titulo: `Resgatar "${r.nome}"?`, texto: `Custa ${r.precoAtual} recursos: ${precoTxt(r.custo)}.${r.valor ? ` Lembre de separar R$ ${r.valor.toFixed(2).replace('.', ',')} em Finanças.` : ''}`, ok: 'Resgatar' }))) return;
      await J.comprarReal(r, r.custo); avisar(`Aproveite: ${r.nome}!`);
    }
    return { comerciante, caro, reais, total, ed, novo, sugerido, salvar, excluir, resgatar, REAL_POR_REAL };
  },
  template: `
  <div class="tl-pg">
    <section class="tl-hero"><span class="tj-et">POSTO DE TROCA · O MERCADOR</span><h2>Mercador</h2>
      <p class="tj-txt">"Tenho o que você precisa, sobrevivente. Se tiver com o que pagar." Prêmios de verdade que você mesmo cria. O preço sai dos recursos que você tem mais. Você tem {{ total }} recursos.</p>
      <p v-if="comerciante && !caro" class="tj-txt" style="color:#B9E3A6">Um comerciante viajante passou pelo Vale: tudo 25% mais barato esta semana.</p>
      <p v-if="caro" class="tj-txt" style="color:#F3A39A">"Ouvi dizer que você anda gastando além da conta. Este mês, tudo 25% mais caro." (um limite de Finanças estourou)</p></section>
    <div class="tl-grade">
      <div v-for="r in reais" :key="r.id" class="tl-card">
        <div class="entre"><b>{{ r.nome }}</b><button class="tj-mais" :aria-label="'Editar ' + r.nome" @click="ed = { ...r }">⋯</button></div>
        <small class="tl-sub">{{ r.precoAtual }} recursos{{ r.valor ? ' · R$ ' + r.valor.toFixed(2).replace('.', ',') : '' }}{{ r.vezes ? ' · resgatada ' + r.vezes + 'x' : '' }}</small>
        <button class="tj-btn2" :disabled="!r.custo" @click="resgatar(r)">{{ r.custo ? 'Resgatar' : 'Faltam ' + (r.precoAtual - total) }}</button>
      </div>
    </div>
    <button class="tj-btn" @click="novo">+ Nova recompensa</button>
    <Modal v-if="ed" :titulo="ed.id ? 'Editar recompensa' : 'Nova recompensa real'" @fechar="ed = null">
      <label class="campo">O que é <input v-model="ed.nome" placeholder="Ex.: Pizza no sábado"></label>
      <label class="campo">Quanto custa em dinheiro (opcional, R$) <input v-model="ed.valor" inputmode="decimal" placeholder="60"></label>
      <label class="campo">Preço em recursos <input v-model="ed.preco" inputmode="numeric" :placeholder="sugerido ? 'sugestão: ' + sugerido : 'Ex.: 120'"></label>
      <div class="acoes"><button v-if="ed.id" class="btn" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
