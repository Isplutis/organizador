// A Taverna (v2.23.0): aba própria na barra de baixo. Cena em camadas (2.5D) com o Tião Retrovisor no balcão,
// o quadro de giz com as recompensas reais (escrever, apagar, resgatar) e a conversa do dia. Fechada no Cerco dos Ocos.
import { ref, computed, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar } from '../ui.js';
import { AREAS, REAL_POR_REAL, MERCADOR_CARO, RECURSOS } from './config.js';
import { eventoEm } from './semana-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as J from './jogo-servico.js';
import * as T from './taverneiro.js';

const RN = Object.fromEntries(Object.values(AREAS).map((a) => [a.recurso, a.rnome]));
const precoTxt = (p) => Object.entries(p).map(([r, v]) => `${v} ${RN[r] || r}`).join(' + ');

export default {
  emits: ['ir'],
  setup() {
    const { estado: E, livro } = J.jogoVivo(), hoje = hojeStr();
    const tav = vivo(() => T.lerTaverna(), null);
    const S = computed(() => (E.value && tav.value ? T.estadoTaverna(tav.value, E.value, hoje) : null));
    const fechada = computed(() => !!E.value?.ocosHoje?.cerco);
    // preços: limite de Finanças estourado = 25% mais caro; comerciante viajante = 25% mais barato
    const finJogo = vivo(() => db.meta.get('finJogo'), null);
    const caro = computed(() => !!finJogo.value?.estouro?.[hoje.slice(0, 7)]);
    const comerciante = eventoEm(hoje) === 'comerciante';
    const mult = computed(() => (caro.value ? MERCADOR_CARO : comerciante ? 0.75 : 1));
    const merc = vivo(() => J.lerMercador(), { reais: [] });
    const total = computed(() => (E.value ? Object.values(E.value.recursos).reduce((a, b) => a + b, 0) : 0));
    const reais = computed(() => !E.value ? [] : (merc.value?.reais || []).filter((r) => !r.excluido).map((r) => {
      const preco = Math.ceil(r.preco * mult.value), custo = J.custoTotal(E.value, preco), fiado = !custo && S.value?.fiado ? J.custoFiado(E.value, preco) : null;
      return { ...r, preco, custo, fiado, vezes: livro.value.filter((l) => !l.excluido && String(l.item || '').startsWith('real:' + r.id + ':')).length };
    }).sort((a, b) => a.preco - b.preco));
    const proximo = computed(() => reais.value.find((r) => !r.custo) || null);
    const divida = computed(() => Object.entries(E.value?.divida || {}).filter(([, v]) => v > 0));

    // quadro de giz: escrever e apagar
    const quadro = ref(true), novo = ref(''), novoPreco = ref('');
    async function escrever() {
      const nome = novo.value.trim(); if (!nome) return avisar('Escreva o que é o prêmio');
      const preco = Math.round(+String(novoPreco.value).replace(',', '.')); if (!(preco > 0)) return avisar(`Defina o preço em recursos (R$ 1 ≈ ${REAL_POR_REAL})`);
      await J.salvarReal({ nome, preco }); novo.value = ''; novoPreco.value = ''; avisar('Escrito no quadro');
    }
    async function apagar(r) { if (await confirmar({ titulo: 'Apagar do quadro?', texto: r.nome, ok: 'Apagar' })) await J.excluirReal(r.id); }
    async function resgatar(r) {
      if (fechada.value) return avisar('A Taverna está fechada: os Ocos cercam a torre');
      const custo = r.custo || r.fiado; if (!custo) return avisar(`Faltam ${r.preco - total.value} recursos`);
      if (!(await confirmar({ titulo: `Resgatar "${r.nome}"?`, texto: `${r.preco} recursos: ${precoTxt(custo)}.${r.fiado ? ` Fiado: ${r.preco - total.value} ficam pendurados e saem do que você ganhar depois.` : ''}${r.valor ? ` Separe R$ ${r.valor.toFixed(2).replace('.', ',')} em Finanças.` : ''}`, ok: 'Resgatar' }))) return;
      await J.comprarReal(r, custo); avisar(`Aproveite: ${r.nome}!`);
    }
    // conversa e arco
    const responder = (i) => T.responder(hoje, i);
    const guardarCap = (n) => T.verCapitulo(n);
    async function premio() { await J.receber(Object.fromEntries(RECURSOS.map((r) => [r, 25])), 'Rodada da casa (Tião)'); await T.marcarPremio(); avisar('Rodada da casa: +150 recursos'); }

    // camadas: arrastar o dedo ou inclinar o celular
    const px = ref(0), py = ref(0);
    const mover = (e) => { const r = e.currentTarget.getBoundingClientRect(); px.value = ((e.clientX - r.left) / r.width - 0.5) * -2; py.value = ((e.clientY - r.top) / r.height - 0.5) * -2; };
    const soltar = () => { px.value = 0; py.value = 0; };
    const inclinar = (e) => { if (e.gamma == null) return; px.value = Math.max(-1, Math.min(1, -e.gamma / 25)); py.value = Math.max(-1, Math.min(1, -(e.beta - 45) / 30)); };
    const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
    onMounted(() => { if (!reduz) window.addEventListener('deviceorientation', inclinar); });
    onUnmounted(() => window.removeEventListener('deviceorientation', inclinar));
    const palco = computed(() => ({ '--px': px.value, '--py': py.value }));
    return { E, S, NOME: T.NOME, fechada, caro, comerciante, total, reais, proximo, divida, RN, quadro, novo, novoPreco, escrever, apagar, resgatar, responder, guardarCap, premio, palco, mover, soltar, REAL_POR_REAL };
  },
  template: `
  <section class="tv">
    <div class="tv-cab"><span class="tj-et">{{ proximo ? 'PRÓXIMO PRÊMIO: ' + proximo.nome.toUpperCase() + ' · FALTAM ' + (proximo.preco - total) : 'O QUADRO É TODO SEU' }}</span>
      <div class="tv-bolsa" :aria-label="'Bolsa: ' + total + ' recursos'"><small>BOLSA</small><b>{{ total }}</b></div></div>

    <div class="tv-cena" :class="{ fechada }" :style="palco" @pointermove="mover" @pointerleave="soltar">
      <div class="tv-c tv-parede"></div>
      <div class="tv-c tv-prat" aria-hidden="true">
        <div><svg width="120" height="34" viewBox="0 0 120 34"><rect x="8" y="6" width="9" height="28" rx="3" fill="#2f6b4f"/><rect x="22" y="12" width="10" height="22" rx="3" fill="#7a3b22"/><rect x="38" y="2" width="8" height="32" rx="3" fill="#c9a24a" opacity=".85"/><rect x="54" y="14" width="18" height="20" rx="4" fill="#9b8a6e"/><rect x="80" y="8" width="9" height="26" rx="3" fill="#3d5a7a"/><rect x="95" y="16" width="14" height="18" rx="3" fill="#6b2f2f"/></svg></div>
        <div><svg width="120" height="30" viewBox="0 0 120 30"><circle cx="18" cy="18" r="12" fill="#8a6a3e"/><rect x="38" y="6" width="10" height="24" rx="3" fill="#2f6b4f"/><rect x="54" y="10" width="26" height="20" rx="3" fill="#a08c6a"/><rect x="88" y="4" width="9" height="26" rx="3" fill="#c9a24a" opacity=".85"/></svg></div></div>
      <div class="tv-c tv-espelho" aria-hidden="true"><span></span></div>
      <button class="tv-c tv-giz" :aria-expanded="quadro" aria-label="Quadro de giz: mostrar ou esconder o cardápio" @click="quadro = !quadro">
        <b>Cardápio</b><span v-for="r in reais.slice(0, 3)" :key="r.id">{{ r.nome.slice(0, 14) }} … {{ r.preco }}</span></button>
      <div class="tv-c tv-lareira" aria-hidden="true"><div><i></i></div></div>
      <div class="tv-c tv-brilho" aria-hidden="true"></div>
      <div class="tv-c tv-tiao">
        <svg width="170" height="240" viewBox="0 0 170 240" role="img" :aria-label="NOME + ' atrás do balcão, limpando uma caneca'">
          <path d="M40 240 C40 170 50 140 85 132 C120 140 130 170 130 240Z" fill="#4a3a5a"/>
          <path d="M60 150 L110 150 L116 240 L54 240Z" fill="#cbb791"/>
          <rect x="74" y="112" width="22" height="22" rx="6" fill="#98704f"/>
          <ellipse cx="85" cy="86" rx="30" ry="34" fill="#a87a58"/>
          <path d="M55 88 C56 122 72 132 85 132 C98 132 114 122 115 88 C108 110 96 116 85 116 C74 116 62 110 55 88Z" fill="#d8d4cc"/>
          <path d="M53 74 C55 50 70 44 85 44 C102 44 116 52 117 74 C104 64 66 64 53 74Z" fill="#6a6a6a"/>
          <rect x="52" y="66" width="66" height="10" rx="5" fill="#2f5a7a"/><path d="M116 70 l14 6 l-12 6z" fill="#2f5a7a"/>
          <ellipse cx="74" cy="88" rx="3" ry="3.4" fill="#2a1a10"/><ellipse cx="96" cy="88" rx="3" ry="3.4" fill="#2a1a10"/>
          <path d="M68 80 l12 -2 M90 78 l12 2" stroke="#4a4a4a" stroke-width="3" stroke-linecap="round"/>
          <path d="M77 104 q8 5 16 0" stroke="#5a3a2a" stroke-width="3" fill="none" stroke-linecap="round"/>
          <g class="tv-pano"><rect x="112" y="150" width="34" height="40" rx="6" fill="#d8c9a6" stroke="#8a7a5c" stroke-width="2"/><path d="M146 160 q10 6 0 18" stroke="#8a7a5c" stroke-width="4" fill="none"/><path d="M104 176 q18 -14 30 4" stroke="#efe6d2" stroke-width="9" fill="none" stroke-linecap="round"/></g>
        </svg></div>
      <div class="tv-c tv-balcao" aria-hidden="true"><svg width="80" height="46" viewBox="0 0 80 46"><rect x="6" y="10" width="26" height="34" rx="5" fill="#c9a24a" opacity=".9"/><rect x="6" y="6" width="26" height="8" rx="4" fill="#f4efe3"/><path d="M32 18 q12 4 0 16" stroke="#c9a24a" stroke-width="5" fill="none"/><circle cx="60" cy="38" r="7" fill="#d9b25a"/><circle cx="68" cy="40" r="6" fill="#c99a3e"/></svg></div>
      <div class="tv-c tv-frente" aria-hidden="true"></div>
      <div v-if="fechada" class="tv-porta"><b>FECHADO</b><small>Os Ocos cercam a torre.</small></div>
    </div>

    <section v-if="fechada" class="tv-fala"><b>{{ NOME }}</b><p>(pela fresta da porta) "Hoje não abro. Tem coisa lá fora. Defende a torre e amanhã a gente conversa."</p></section>
    <template v-else-if="S">
      <section class="tv-fala">
        <div class="tv-nome"><b>{{ NOME }}</b><span class="tv-canecas" :aria-label="'Confiança: ' + S.canecas + ' de 5 canecas'"><i v-for="n in 5" :key="n" :class="{ on: n <= S.canecas }"></i></span></div>
        <p>"{{ S.fala }}"</p>
        <p v-if="S.pedOntem" class="tv-ped">"{{ S.pedOntem.ok ? S.pedOntem.p.ok : S.pedOntem.p.nao }}"</p>
        <template v-if="!S.respondeu">
          <p class="tv-perg">"{{ S.hojeC.txt }}"</p>
          <div class="tv-ops"><button v-for="(o, i) in S.hojeC.ops" :key="i" @click="responder(i)">{{ o.t }}</button></div>
        </template>
        <p v-else class="tv-resp"><small>Você: {{ S.resp.t }}</small>"{{ S.resp.fala }}"</p>
        <small class="tv-dica">{{ S.canecas >= 5 ? 'Confiança máxima.' : 'Uma conversa por dia. Respostas sinceras e pedidos cumpridos enchem as canecas; sumir por muitos dias esvazia.' }}</small>
      </section>
      <section v-if="S.novo" class="tv-cap"><span class="tj-et">{{ NOME.toUpperCase() }} CONTOU</span><p>"{{ S.novo.txt }}"</p><button class="tj-btn2" @click="guardarCap(S.novo.n)">Guardar na memória</button></section>
      <section v-if="S.premio" class="tv-cap"><span class="tj-et">CINCO CANECAS</span><p>"Essa é por conta da casa. Você mereceu."</p><button class="tj-btn" @click="premio">Aceitar a rodada (+150 recursos)</button></section>
    </template>

    <section v-if="quadro" class="tv-quadro" aria-label="Quadro de giz: recompensas reais">
      <p v-if="comerciante && !caro" class="tv-aviso">Comerciante viajante no Vale: tudo 25% mais barato esta semana.</p>
      <p v-if="caro" class="tv-aviso ruim">Um limite de Finanças estourou: tudo 25% mais caro este mês.</p>
      <div v-for="r in reais" :key="r.id" class="tv-it" :class="{ pode: r.custo || r.fiado }">
        <button class="tv-it-n" :disabled="fechada" @click="resgatar(r)"><span>{{ r.nome }}</span><small>{{ r.custo ? 'resgatar' : r.fiado ? 'no fiado' : 'faltam ' + (r.preco - total) }}{{ r.vezes ? ' · ' + r.vezes + 'x' : '' }}</small></button>
        <b>{{ r.preco }}</b>
        <button class="tv-x" :aria-label="'Apagar ' + r.nome + ' do quadro'" @click="apagar(r)">✕</button>
      </div>
      <p v-if="!reais.length" class="tv-vazio">Quadro limpo. Escreva o primeiro prêmio.</p>
      <div class="tv-novo">
        <label><span class="sr">Novo prêmio</span><input v-model="novo" placeholder="Escrever no quadro…" @keyup.enter="escrever"></label>
        <label><span class="sr">Preço em recursos</span><input v-model="novoPreco" inputmode="numeric" placeholder="preço" @keyup.enter="escrever"></label>
        <button @click="escrever">Escrever</button>
      </div>
      <small class="tv-dica">Toque no prêmio para resgatar. R$ 1 ≈ {{ REAL_POR_REAL }} recursos.{{ S && S.fiado ? ' Com 4 canecas o Tião deixa pendurar até 10%.' : '' }}</small>
    </section>

    <section v-if="divida.length" class="tv-fala"><span class="tj-et">CONTAS PENDURADAS</span><p>{{ divida.map(([r, v]) => v + ' ' + RN[r]).join(' · ') }}: saem do que você ganhar.</p></section>
    <details v-if="S && (S.lidos.length || S.lembrancas.length)" class="tv-mem"><summary>O que o Tião já contou</summary>
      <p v-for="c in S.lidos" :key="c.n">"{{ c.txt }}"</p>
      <p v-for="(l, i) in S.lembrancas" :key="'l' + i" class="tv-lemb">"{{ l }}"</p>
    </details>
  </section>`
};
