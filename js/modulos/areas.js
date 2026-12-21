// Mochila: grade com as áreas do app (fora do jogo). Toque para abrir; "Organizar" esconde as que você não usa.
import { ref, computed, nextTick } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import { AjCab, salvo } from './aj-ui.js';

// [rota, nome, cor, aviso, grupo]  grupo: d = todo dia, s = toda semana, v = às vezes (v2.21.0)
export const AREAS_APP = [
  ['rotina', 'Rotina', '#7FCB9B', '', 'd'], ['trabalho', 'Trabalho', '#C9A27A', '', 'd'], ['lua', 'Lua', '#E2B6C4', '', 'd'], ['lavinia', 'Lavinia', '#E8A0B4', '', 'd'], ['saude', 'Saúde', '#E58A80', '', 'd'],
  ['financas', 'Finanças', '#E6B85A', '', 'd'], ['pos', 'Pós', '#8C9EF0', '', 'd'], ['alemao', 'Alemão', '#E0C35B', '', 'd'], ['xadrez', 'Xadrez', '#C9C2B3', '', 'd'],
  ['casa', 'Casa', '#F5C542', 'manutenção', 's'], ['metas', 'Metas', '#B49BE0', '', 's'], ['treino', 'Treino', '#6FB3C8', '', 's'], ['detox', 'Detox', '#A8C97A', '', 's'],
  ['cursos', 'Cursos', '#7FA8E0', '', 'v'], ['hobbies', 'Hobbies', '#E0A458', '', 'v'], ['viagens', 'Viagens', '#5BC0BE', '', 'v'], ['futebol', 'Futebol', '#7FCB9B', '', 'v'],
  ['clima', 'Clima', '#8FC7E8', '', 'v'], ['lore', 'Lore', '#C9B48A', '', 'v'], ['mais', 'Ajustes', '#A9A193', '', 'v']
];
const GRUPOS = [['d', 'Todo dia'], ['s', 'Toda semana'], ['v', 'Às vezes']];
const simples = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export default {
  emits: ['ir'],
  components: { AjCab },
  setup(props, { emit }) {
    const pref = vivo(() => db.meta.get('areasOcultas'), null);
    const ocultas = computed(() => new Set(pref.value?.lista || []));
    const deAj = sessionStorage.getItem('arOrg') === '1'; const org = ref(deAj); sessionStorage.removeItem('arOrg'); // aberto por Ajustes
    const fechar = () => { org.value = false; if (deAj) emit('ir', 'mais'); };
    const lista = computed(() => AREAS_APP.filter(([k]) => org.value || !ocultas.value.has(k)).map(([k, n, c, av, g]) => ({ k, n, c, av, g, oculta: ocultas.value.has(k) })));
    const q = ref(''), buscando = ref(false), campo = ref(null);
    const alternarBusca = () => { buscando.value = !buscando.value; q.value = ''; if (buscando.value) nextTick(() => campo.value?.focus()); };
    const grupos = computed(() => GRUPOS.map(([g, n]) => ({ g, n, itens: lista.value.filter((a) => a.g === g && simples(a.n).includes(simples(q.value.trim()))) })).filter((x) => x.itens.length));
    async function alternar(a) {
      if (a.k === 'mais') return avisar('Ajustes não pode ser escondido');
      const s = new Set(ocultas.value); s.has(a.k) ? s.delete(a.k) : s.add(a.k);
      await db.meta.put({ chave: 'areasOcultas', lista: [...s], atualizadoEm: new Date().toISOString() }); salvo();
    }
    return { q, buscando, campo, alternarBusca, lista, grupos, org, fechar, deAj, alternar, nOcultas: computed(() => ocultas.value.size) };
  },
  template: `
  <section v-if="org" class="ap">
    <AjCab :voltar="deAj ? 'Ajustes' : 'Mochila'" area="FORA DO JOGO" titulo="Mochila" sub="Quais áreas aparecem na Mochila." @voltar="fechar"></AjCab>
    <section class="ap-sec"><h3>Áreas visíveis · {{ lista.length - nOcultas }} de {{ lista.length }}</h3><div class="ap-card">
      <label v-for="a in lista" :key="a.k" class="ap-l" :class="{ off: a.oculta }">
        <span class="ap-ic" :style="{ color: a.c, background: 'color-mix(in srgb, ' + a.c + ' 14%, transparent)' }"><span class="pxi" :class="'ia-' + a.k" aria-hidden="true"></span></span>
        <span class="ap-t"><b>{{ a.n }}</b><small v-if="a.k === 'mais'">sempre visível</small></span>
        <span class="ap-sw"><input type="checkbox" :checked="!a.oculta" :disabled="a.k === 'mais'" @change="alternar(a)" :aria-label="'Mostrar ' + a.n"><i></i></span>
      </label>
    </div><p class="ap-nota">Esconder só tira a área da Mochila; nada é apagado.</p></section>
  </section>
  <section v-else class="ar">
    <div class="ar-busca"><label v-if="buscando"><span class="sr">Buscar área</span><input ref="campo" v-model="q" placeholder="Buscar área…" @keyup.esc="alternarBusca" @keyup.enter="grupos.length && $emit('ir', grupos[0].itens[0].k)"></label>
      <span v-else>{{ lista.length }} áreas{{ nOcultas ? ' · ' + nOcultas + ' escondida' + (nOcultas > 1 ? 's' : '') : '' }}</span>
      <button class="btn" :aria-label="buscando ? 'Fechar busca' : 'Buscar área'" @click="alternarBusca"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="M15 15l6 6"/></svg></button></div>
    <div v-if="!grupos.length" class="cartao vz"><img src="img/lua/curiosa.webp" alt=""><b>Nada com esse nome</b><span>Nenhuma área encontrada na Mochila.</span></div>
    <section v-for="gr in grupos" :key="gr.g" class="ar-g" :class="gr.g"><header><h2>{{ gr.n }}</h2><small>{{ gr.itens.length }} {{ gr.itens.length === 1 ? 'área' : 'áreas' }}</small></header>
      <div class="ar-grade"><button v-for="a in gr.itens" :key="a.k" class="tile" :aria-label="'Abrir ' + a.n" @click="$emit('ir', a.k)"><span class="pxi" :class="'ia-' + a.k" :style="{ color: a.c }" aria-hidden="true"></span><span>{{ a.n }}</span><small v-if="a.av">{{ a.av }}</small></button></div></section>
    <button class="btn" @click="org = true">Organizar áreas</button>
  </section>`
};
