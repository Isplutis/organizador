// MAPA DA JORNADA: o Vale ilustrado com os 10 postos. Toque num posto para ver a história, a transmissão e o desafio.
import { ref, computed, watch } from '../../lib/vue.esm-browser.prod.js';
import { jogoVivo } from './jogo-servico.js';
import { POSTOS_VALE, POSTO_DIAS, POSTO_MORAL, DESAFIO_POSTO, DESAFIO, REGIOES, MORAL } from './config.js';
import { VALE, REGIOES_LORE } from '../dados/lore-postos.js';

const COR_REG = ['#C9B48A', '#8C8270', '#5D8794', '#4E6B3A', '#B05A50', '#A0603A', '#5A5A66', '#C8A86A', '#7A8A92', '#AEBDBA'];

export default {
  emits: ['ir'],
  setup() {
    const { estado: E, jogo } = jogoVivo();
    const P = computed(() => E.value?.postoInfo || null);
    const noVale = computed(() => !P.value || P.value.regiao === 0);
    const atual = computed(() => (noVale.value ? (P.value?.idx ?? 0) : 10)); // fora do Vale: todos conquistados
    const postos = computed(() => VALE.map((v, i) => ({ i, nome: POSTOS_VALE[i], x: v.x / 354 * 100, y: v.y / 620 * 100, st: i < atual.value ? 'feito' : i === atual.value ? 'atual' : 'bloq' })));
    const sel = ref(null);
    watch(atual, (a) => { if (sel.value == null) sel.value = Math.min(a, 9); }, { immediate: true });
    const info = computed(() => {
      const i = sel.value ?? 0, p = postos.value[i], v = VALE[i], aberto = p.st !== 'bloq';
      const extras = (DESAFIO_POSTO[i] || []).map((s) => DESAFIO[s]?.nome).filter(Boolean);
      const dias = POSTO_DIAS[i], lim = POSTO_MORAL.base; // no Vale (região 1) o limite é o da base
      return {
        ...p, aberto, diario: aberto ? v.diario : 'Ainda não explorado. Conquiste o posto anterior para chegar até aqui.',
        radio: aberto ? v.radio : '', trad: aberto ? v.trad : '',
        desafio: `${dias} dias com moral ${lim} ou mais (não precisam ser seguidos)` + (extras.length ? ' + ' + extras.join(' e ') : ''),
        estado: p.st === 'feito' ? 'CONQUISTADO' : p.st === 'atual' ? 'VOCÊ ESTÁ AQUI' : 'A EXPLORAR',
        cor: p.st === 'feito' ? '#F2A24A' : p.st === 'atual' ? '#FFE2A0' : '#B3AA9C',
        prog: p.st === 'atual' && E.value ? { n: E.value.postoInfo.progresso, t: dias } : null
      };
    });
    const regioes = computed(() => REGIOES.map((n, i) => ({ n, i, cor: COR_REG[i], atual: (P.value?.regiao ?? 0) === i, aberta: i <= (P.value?.regiao ?? 0), lore: REGIOES_LORE[i] })));
    const faixa = computed(() => { const m = E.value?.moralSemana; return m == null ? null : m >= MORAL.firme ? ['Firme', '#8FC27A'] : m >= MORAL.abalada ? ['Abalada', '#F2C14A'] : ['Crítica', '#E8695C']; });
    return { E, jogo, P, postos, sel, info, regioes, faixa, noVale, MORAL };
  },
  template: `
  <section class="mp">
    <p v-if="jogo && !jogo.inicio" class="vazio">O mapa abre quando a jornada começa (Refúgio › Começar a jornada).</p>
    <template v-else>
    <header class="mp-cab">
      <div><span class="tj-et">REGIÃO {{ (P?.regiao ?? 0) + 1 }} DE 10</span><h2>{{ P?.regiaoNome || 'O Vale' }}</h2>
        <small>{{ P ? (P.chegou ? 'Você chegou ao Farol' : 'Posto ' + (P.idx + 1) + ' de 10') : '' }}</small></div>
      <span v-if="faixa" class="mp-moral" :style="{ color: faixa[1] }">{{ faixa[0].toUpperCase() }} · {{ E.moralSemana }}</span>
    </header>
    <div v-if="E && E.nevoa" class="tj-nevoa"><b>A Névoa avançou.</b> Você recuou um posto. Faça {{ MORAL.resgateDias }} dias seguidos com moral {{ MORAL.resgateMin }} ou mais para recuperar.</div>
    <div class="mp-mapa">
      <img src="img/jogo/mapa-vale.webp" alt="Mapa ilustrado do Vale: a torre ao sul, o lago, a estrada, a vila em ruínas, a antena e a serra coberta pela Névoa ao norte">
      <button v-for="p in postos" :key="p.i" class="mp-pt" :class="[p.st, { sel: sel === p.i }]" :style="{ left: p.x + '%', top: p.y + '%' }"
        :aria-label="'Posto ' + (p.i + 1) + ': ' + p.nome" :aria-pressed="sel === p.i" @click="sel = p.i">
        <span v-if="p.st === 'atual'" class="mp-grupo"><img src="img/jogo/lavinia.webp" alt=""><img src="img/jogo/lua.webp" alt=""></span><span v-else>{{ p.i + 1 }}</span>
      </button>
    </div>
    <div class="mp-leg"><span><i class="feito"></i>Conquistado</span><span><i class="atual"></i>Você, Lavinia e a Lua</span><span><i class="bloq"></i>A explorar</span></div>
    <section class="mp-info">
      <div class="fc-cab"><span class="tj-et" :style="{ color: info.cor }">POSTO {{ info.i + 1 }} · {{ info.estado }}</span><small>toque nos postos</small></div>
      <h3>{{ info.nome }}</h3>
      <p class="mp-diario">"{{ info.diario }}"</p>
      <p v-if="info.radio" class="mp-radio">📻 {{ info.radio }}<small v-if="info.trad">Tradução: {{ info.trad }}</small></p>
      <div class="mp-des"><span class="tj-et" style="color:#B3AA9C">DESAFIO</span><b>{{ info.desafio }}</b>
        <template v-if="info.prog"><div class="tj-pts"><i v-for="n in info.prog.t" :key="n" :class="{ on: n <= info.prog.n }"></i></div><small>{{ info.prog.n }} de {{ info.prog.t }} dias</small></template></div>
    </section>
    <h3 class="mp-tit">A jornada até o Farol</h3>
    <div class="mp-reg">
      <div v-for="r in regioes" :key="r.i" class="mp-r" :class="{ atual: r.atual, off: !r.aberta }">
        <span class="mp-r-img" :style="{ background: 'linear-gradient(160deg,' + r.cor + '66,#15181A)' }">{{ r.aberta ? '' : '🔒' }}</span>
        <small>REGIÃO {{ String(r.i + 1).padStart(2, '0') }}</small><b>{{ r.n }}</b><em v-if="r.aberta">{{ r.lore }}</em>
      </div>
    </div>
    </template>
  </section>`
};
