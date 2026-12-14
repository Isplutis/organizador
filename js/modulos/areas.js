// Mochila: grade com as áreas do app (fora do jogo). Toque para abrir; "Organizar" esconde as que você não usa.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import { AjCab, salvo } from './aj-ui.js';

const I = {
  resumo: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/>',
  rotina: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M9 15l2 2 4-4"/>',
  pos: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  cursos: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 8h6"/>',
  alemao: '<path d="M4 5h9M8.5 3v2M6 5c0 4 3 7 6 8M11 5c-1 4-4 7-7 8"/><path d="M13 21l4-9 4 9M14.5 18h5"/>',
  xadrez: '<path d="M9 21h6M8 18h8l-1-6h-6z"/><path d="M10 12V9l-2-2 2-1V4h4v2l2 1-2 2v3"/>',
  metas: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  financas: '<path d="M12 3v18M16 7c-1-1-2.5-1.5-4-1.5-2.5 0-4 1.2-4 3s1.6 2.6 4 3 4 1.2 4 3-1.5 3-4 3c-1.6 0-3.2-.6-4.2-1.6"/>',
  compras: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6"/>',
  saude: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  treino: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  lua: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6.5" r="2"/><circle cx="17" cy="9" r="2"/><path d="M12 12c-3 0-5.5 3-5.5 5.2 0 1.6 1.3 2.3 2.8 2.3 1.1 0 1.8-.6 2.7-.6s1.6.6 2.7.6c1.5 0 2.8-.7 2.8-2.3C17.5 15 15 12 12 12z"/>',
  hobbies: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  viagens: '<path d="M10 14l-6-2 1-2 7 0 4-6h2l-2 7 5 1v2l-5 1 2 7h-2l-4-6z"/>',
  futebol: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/><path d="M12 3v4M21 10l-5 0M3 10h5M16 20l-1.5-5.5M8 20l1.5-5.5"/>',
  clima: '<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/>',
  lore: '<path d="M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z"/><path d="M9 8h6M9 12h6"/>',
  trabalho: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  diario: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19l8-8"/>',
  evolucao: '<path d="M4 20V4M4 20h16"/><path d="M8 16l4-5 3 3 5-7"/>',
  casa: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
  mais: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'
};
// [rota, nome, cor, aviso]  (aviso: o que muda em fase futura)
export const AREAS_APP = [
  ['rotina', 'Rotina', '#7FCB9B'], ['diario', 'Diário', '#A8C97A'], ['metas', 'Metas', '#B49BE0'],
  ['evolucao', 'Evolução', '#C9A27A'], ['pos', 'Pós', '#8C9EF0'], ['cursos', 'Cursos', '#7FA8E0'], ['alemao', 'Alemão', '#E0C35B'],
  ['xadrez', 'Xadrez', '#C9C2B3'], ['hobbies', 'Hobbies', '#E0A458'], ['saude', 'Saúde', '#E58A80'], ['treino', 'Treino', '#6FB3C8'],
  ['financas', 'Finanças', '#E6B85A'], ['lua', 'Lua', '#E2B6C4'], ['viagens', 'Viagens', '#5BC0BE'], ['trabalho', 'Trabalho', '#C9A27A'], ['futebol', 'Futebol', '#7FCB9B'], ['clima', 'Clima', '#8FC7E8'], ['lore', 'Lore', '#C9B48A'],
  ['casa', 'Casa', '#F5C542', 'fazer a triagem'], ['mais', 'Ajustes', '#A9A193']
];

export default {
  emits: ['ir'],
  components: { AjCab },
  setup(props, { emit }) {
    const pref = vivo(() => db.meta.get('areasOcultas'), null);
    const triagem = vivo(async () => !!(await db.meta.get('casaTriagem')), false); // depois da triagem, a Casa sai da Mochila (histórico: Rádio › Reserva)
    const ocultas = computed(() => new Set(pref.value?.lista || []));
    const deAj = sessionStorage.getItem('arOrg') === '1'; const org = ref(deAj); sessionStorage.removeItem('arOrg'); // aberto por Ajustes
    const fechar = () => { org.value = false; if (deAj) emit('ir', 'mais'); };
    const lista = computed(() => AREAS_APP.filter(([k]) => !(k === 'casa' && triagem.value)).filter(([k]) => org.value || !ocultas.value.has(k)).map(([k, n, c, av]) => ({ k, n, c, av, oculta: ocultas.value.has(k), ic: I[k] })));
    async function alternar(a) {
      if (a.k === 'mais') return avisar('Ajustes não pode ser escondido');
      const s = new Set(ocultas.value); s.has(a.k) ? s.delete(a.k) : s.add(a.k);
      await db.meta.put({ chave: 'areasOcultas', lista: [...s], atualizadoEm: new Date().toISOString() }); salvo();
    }
    return { lista, org, fechar, deAj, alternar, nOcultas: computed(() => ocultas.value.size) };
  },
  template: `
  <section v-if="org" class="ap">
    <AjCab :voltar="deAj ? 'Ajustes' : 'Mochila'" area="FORA DO JOGO" titulo="Mochila" sub="Quais áreas aparecem na Mochila." @voltar="fechar"></AjCab>
    <section class="ap-sec"><h3>Áreas visíveis · {{ lista.length - nOcultas }} de {{ lista.length }}</h3><div class="ap-card">
      <label v-for="a in lista" :key="a.k" class="ap-l" :class="{ off: a.oculta }">
        <span class="ap-ic" :style="{ color: a.c, background: 'color-mix(in srgb, ' + a.c + ' 14%, transparent)' }"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="a.ic"></svg></span>
        <span class="ap-t"><b>{{ a.n }}</b><small v-if="a.k === 'mais'">sempre visível</small></span>
        <span class="ap-sw"><input type="checkbox" :checked="!a.oculta" :disabled="a.k === 'mais'" @change="alternar(a)" :aria-label="'Mostrar ' + a.n"><i></i></span>
      </label>
    </div><p class="ap-nota">Esconder só tira a área da Mochila; nada é apagado.</p></section>
  </section>
  <section v-else class="ar">
    <header class="ar-cab"><span class="ar-et">{{ lista.length }} ÁREAS NA MOCHILA</span><h2>Tudo o que move<br>o seu dia</h2>
      <p>{{ org ? 'Toque numa área para esconder ou mostrar.' : 'Toque numa área para abrir.' }}</p></header>
    <div class="ar-grade">
      <button v-for="a in lista" :key="a.k" class="ar-it" :class="{ off: org && a.oculta }" :style="{ '--c': a.c }"
        :aria-label="org ? (a.oculta ? 'Mostrar ' : 'Esconder ') + a.n : a.n" @click="org ? alternar(a) : $emit('ir', a.k === 'casa' ? 'triagem' : a.k)">
        <span class="ar-ic"><svg viewBox="0 0 24 24" aria-hidden="true" v-html="a.ic"></svg><i v-if="org" class="ar-olho">{{ a.oculta ? '+' : '–' }}</i></span>
        <b>{{ a.n }}</b><small v-if="a.av">{{ a.av }}</small>
      </button>
    </div>
    <button class="ar-org" @click="org = true">{{ 'Organizar áreas' + (nOcultas ? ' · ' + nOcultas + ' escondida' + (nOcultas > 1 ? 's' : '') : '') }}</button>
  </section>`
};

// Áreas que chegam em fases futuras (Treino na Fase 7, Viagens na Fase 8)
const FUTURO = {
  treino: { fase: 7, txt: 'Fichas de treino, séries e cargas, frequência na semana e evolução. Cada treino rende Água (Vigor) no jogo.', ir: ['saude', 'Enquanto isso, água e sono ficam em Saúde'] },
  viagens: { fase: 8, txt: 'Quero conhecer e já conheci, roteiro dia a dia com contagem regressiva, mala, orçamento e cartão SOS. A primeira: lua de mel no Chile.', ir: ['rotina', 'Dias de viagem continuam na Rotina (menu do dia › Marcar viagem)'] }
};
export const EmBreve = (k) => ({
  emits: ['ir'],
  setup() { return { f: FUTURO[k] }; },
  template: `<section class="ar-breve"><span class="ar-et">CHEGA NA FASE {{ f.fase }}</span><p>{{ f.txt }}</p>
    <button class="btn" @click="$emit('ir', f.ir[0])">{{ f.ir[1] }}</button></section>`
});
