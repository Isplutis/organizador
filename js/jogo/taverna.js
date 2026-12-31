// A Taverna (v2.23.0): aba própria na barra de baixo. A cena é o fundo da aba (cena.js); aqui ficam a conversa com o Tião,
// o quadro de giz com as recompensas reais (escrever, apagar, resgatar) e a conversa do dia. Fechada no Cerco dos Ocos.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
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
    const novo = ref(''), novoPreco = ref('');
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
    const responder = (i) => T.responder(hoje, i, S.value.hojeC.ops);
    const guardarCap = (n) => T.verCapitulo(n);
    async function premio() { await J.receber(Object.fromEntries(RECURSOS.map((r) => [r, 25])), 'Rodada da casa (Tião)'); await T.marcarPremio(); avisar('Rodada da casa: +150 recursos'); }

    return { E, S, NOME: T.NOME, fechada, caro, comerciante, total, reais, proximo, divida, RN, novo, novoPreco, escrever, apagar, resgatar, responder, guardarCap, premio, REAL_POR_REAL };
  },
  template: `
  <section class="tv">
    <div class="tv-cab"><span class="tj-et">{{ proximo ? 'PRÓXIMO PRÊMIO: ' + proximo.nome.toUpperCase() + ' · FALTAM ' + (proximo.preco - total) : 'O QUADRO É TODO SEU' }}</span>
      <div class="tv-bolsa" :aria-label="'Bolsa: ' + total + ' recursos'"><small>BOLSA</small><b>{{ total }}</b></div></div>

    <section v-if="fechada" class="tv-fala principal"><h3>A Taverna está fechada</h3><b>{{ NOME }}</b><p>(pela fresta da porta) "Hoje não abro. Tem coisa lá fora. Defende a torre e amanhã a gente conversa."</p><button class="tj-btn" @click="$emit('ir', 'radio')">Defender a torre no Rádio</button></section>
    <template v-else-if="S">
      <section class="tv-fala principal">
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

    <section class="tv-quadro" aria-label="Quadro de giz: recompensas reais">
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
