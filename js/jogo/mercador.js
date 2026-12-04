// Tela do Mercador: itens simbólicos (títulos, Lua, equipamento) e recompensas reais criadas por você.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { MERCADOR, TIPOS_MERCADOR, AREAS, REAL_POR_REAL } from './config.js';
import * as J from './jogo-servico.js';

const RN = Object.fromEntries(Object.values(AREAS).map((a) => [a.recurso, a.rnome]));
const precoTxt = (p) => Object.entries(p).map(([r, v]) => `${v} ${RN[r]}`).join(' + ') || 'grátis';
export default {
  components: { Modal },
  props: { E: Object, livro: Array, jogo: Object },
  setup(props) {
    const aba = ref('simb');
    const meus = computed(() => J.itensComprados(props.livro));
    const titulo = computed(() => props.jogo?.titulo || 'Batedor do Vale');
    const grupos = computed(() => Object.entries(TIPOS_MERCADOR).map(([t, nome]) => ({ t, nome, itens: MERCADOR.filter((i) => i.tipo === t).map((i) => ({ ...i, txt: precoTxt(i.preco), tem: !Object.keys(i.preco).length || meus.value.has(i.id), pode: J.podePagar(props.E, i.preco) })) })));
    async function comprar(i) {
      if (!i.pode) return avisar('Faltam recursos');
      if (!(await confirmar({ titulo: `Trocar por ${i.nome}?`, texto: `Custa ${i.txt}.`, ok: 'Trocar' }))) return;
      await J.comprarItem(i); avisar(`${i.nome} é seu`);
    }
    const equipar = async (i) => { await J.equiparTitulo(i.nome); avisar(`Título: ${i.nome}`); };
    // recompensas reais
    const merc = vivo(() => J.lerMercador(), { reais: [] });
    const reais = computed(() => (merc.value?.reais || []).filter((r) => !r.excluido).map((r) => ({ ...r, custo: J.custoTotal(props.E, r.preco), vezes: props.livro.filter((l) => !l.excluido && String(l.item || '').startsWith('real:' + r.id + ':')).length })));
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
      if (!r.custo) return avisar(`Faltam ${r.preco - total.value} recursos`);
      if (!(await confirmar({ titulo: `Resgatar "${r.nome}"?`, texto: `Custa ${r.preco} recursos: ${precoTxt(r.custo)}.${r.valor ? ` Lembre de separar R$ ${r.valor.toFixed(2).replace('.', ',')} em Finanças.` : ''}`, ok: 'Resgatar' }))) return;
      await J.comprarReal(r, r.custo); avisar(`Aproveite: ${r.nome}!`);
    }
    return { aba, grupos, titulo, comprar, equipar, reais, total, ed, novo, sugerido, salvar, excluir, resgatar, REAL_POR_REAL };
  },
  template: `
  <div class="tl-pg">
    <section class="tl-hero"><span class="tj-et">POSTO DE TROCA · O MERCADOR</span><h2>Mercador</h2>
      <p class="tj-txt">"Tenho o que você precisa, sobrevivente. Se tiver com o que pagar." Título atual: <b>{{ titulo }}</b>.</p></section>
    <div class="seg-visao"><button :class="{ ativo: aba === 'simb' }" @click="aba = 'simb'">Simbólicas</button><button :class="{ ativo: aba === 'reais' }" @click="aba = 'reais'">Reais</button></div>
    <template v-if="aba === 'simb'">
      <section v-for="g in grupos" :key="g.t" class="tl-sec"><span class="tj-et">{{ g.nome.toUpperCase() }}</span>
        <div class="tl-grade">
          <div v-for="i in g.itens" :key="i.id" class="tl-card" :class="{ tem: i.tem }">
            <b>{{ i.nome }}</b><em class="tl-lore">"{{ i.lore }}"</em>
            <small class="tl-sub">{{ i.tem ? 'Seu' : i.txt }}</small>
            <button v-if="!i.tem" class="tj-btn2" :disabled="!i.pode" @click="comprar(i)">Trocar</button>
            <button v-else-if="i.tipo === 'titulo'" class="tj-btn2" :disabled="titulo === i.nome" @click="equipar(i)">{{ titulo === i.nome ? 'Em uso' : 'Usar título' }}</button>
          </div>
        </div>
      </section>
    </template>
    <template v-else>
      <p class="tj-txt">Prêmios de verdade que você mesmo cria (pizza, jogo novo, tarde livre). O preço sai dos recursos que você tem mais. Referência: R$ 1 ≈ {{ REAL_POR_REAL }} recursos. Você tem {{ total }} recursos.</p>
      <div class="tl-grade">
        <div v-for="r in reais" :key="r.id" class="tl-card">
          <div class="entre"><b>{{ r.nome }}</b><button class="tj-mais" :aria-label="'Editar ' + r.nome" @click="ed = { ...r }">⋯</button></div>
          <small class="tl-sub">{{ r.preco }} recursos{{ r.valor ? ' · R$ ' + r.valor.toFixed(2).replace('.', ',') : '' }}{{ r.vezes ? ' · resgatada ' + r.vezes + 'x' : '' }}</small>
          <button class="tj-btn2" :disabled="!r.custo" @click="resgatar(r)">{{ r.custo ? 'Resgatar' : 'Faltam ' + (r.preco - total) }}</button>
        </div>
      </div>
      <button class="tj-btn" @click="novo">+ Nova recompensa real</button>
    </template>
    <Modal v-if="ed" :titulo="ed.id ? 'Editar recompensa' : 'Nova recompensa real'" @fechar="ed = null">
      <label class="campo">O que é <input v-model="ed.nome" placeholder="Ex.: Pizza no sábado"></label>
      <label class="campo">Quanto custa em dinheiro (opcional, R$) <input v-model="ed.valor" inputmode="decimal" placeholder="60"></label>
      <label class="campo">Preço em recursos <input v-model="ed.preco" inputmode="numeric" :placeholder="sugerido ? 'sugestão: ' + sugerido : 'Ex.: 120'"></label>
      <div class="acoes"><button v-if="ed.id" class="btn" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
