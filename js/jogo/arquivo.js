// ARQUIVO DO RÁDIO: transmissões liberadas pelos estudos — a voz da Anna em alemão (uma por região, decifrada no
// último posto) e os fragmentos do Arquivo do Farol (um a cada 10 páginas do caderno).
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { TRANS_DE, ARQUIVO_FAROL } from '../dados/transmissoes.js';
import { REGIOES } from './config.js';
import { decifradas } from './desafios-servico.js';
import { FRAG } from '../servicos/estudos-hub.js';
import { Falar } from '../modulos/duo-comum.js';

export default {
  components: { Falar },
  setup() {
    const regs = vivo(() => db.jRegistros.toArray(), []);
    const pags = vivo(async () => (await db.eNotas.toArray()).filter((n) => !n.excluido).length, 0);
    const aba = ref('anna'), aberta = ref(null), trad = ref({});
    const anna = computed(() => { const ok = new Set(decifradas(regs.value)); return TRANS_DE.map((t, r) => ({ ...t, r, ok: ok.has(r), regiao: REGIOES[r], prox: REGIOES[r + 1] || 'o Farol' })); });
    const nAnna = computed(() => anna.value.filter((t) => t.ok).length);
    const farol = computed(() => { const n = Math.floor(pags.value / FRAG); return ARQUIVO_FAROL.map(([t, x], i) => ({ i, t, x, ok: i < n })); });
    const nFarol = computed(() => farol.value.filter((f) => f.ok).length);
    const faltam = computed(() => FRAG - (pags.value % FRAG));
    // v2.5: mostra as liberadas e só a próxima bloqueada; o resto fica recolhido
    const verTodas = ref(false);
    const vis = (L) => { const i = L.findIndex((x) => !x.ok); return verTodas.value ? L : L.filter((x, j) => x.ok || j === i); };
    const bloqueadas = (L) => Math.max(0, L.filter((x) => !x.ok).length - 1);
    return { aba, aberta, trad, anna, nAnna, farol, nFarol, faltam, pags, verTodas, vis, bloqueadas };
  },
  template: `
  <section class="tj-arq">
    <div class="tj-rd-cab"><span class="tj-et">ARQUIVO DO RÁDIO</span><small>{{ nAnna + nFarol }} de {{ anna.length + farol.length }}</small></div>
    <div class="tj-arq-abas" role="tablist"><button role="tab" :aria-selected="aba === 'anna'" :class="{ ativo: aba === 'anna' }" @click="aba = 'anna'">Frequência estrangeira · {{ nAnna }}/{{ anna.length }}</button><button role="tab" :aria-selected="aba === 'farol'" :class="{ ativo: aba === 'farol' }" @click="aba = 'farol'">Arquivo do Farol · {{ nFarol }}/{{ farol.length }}</button></div>
    <template v-if="aba === 'anna'">
      <p class="tj-txt">A Anna transmite do Farol, só em alemão. Uma mensagem por região: decifre no último posto (junto com o mapa do Seu Tomás) para abrir a próxima zona.</p>
      <div v-for="t in vis(anna)" :key="t.r" class="tj-arq-it" :class="{ ok: t.ok }">
        <button class="tj-arq-cab" :disabled="!t.ok" :aria-expanded="aberta === 'a' + t.r" @click="aberta = aberta === 'a' + t.r ? null : 'a' + t.r"><b>{{ t.ok ? t.titulo : '🔒 Transmissão ' + (t.r + 1) }}</b><small>{{ t.regiao }} → {{ t.prox }} · {{ t.nivel }}</small></button>
        <div v-if="t.ok && aberta === 'a' + t.r" class="tj-arq-txt">
          <p class="tj-arq-de">{{ t.de.join(' ') }} <Falar :texto="t.de.join(' ')"></Falar></p>
          <button class="tj-link" @click="trad[t.r] = !trad[t.r]">{{ trad[t.r] ? 'esconder tradução' : 'ver tradução' }}</button>
          <p v-if="trad[t.r]">{{ t.pt.join(' ') }}</p></div>
        <small v-if="!t.ok" class="tj-arq-dica">Último posto de {{ t.regiao }}.</small>
      </div>
      <button v-if="bloqueadas(anna)" class="tj-arq-mais" @click="verTodas = !verTodas">{{ verTodas ? 'Recolher as bloqueadas ▴' : '🔒 Mais ' + bloqueadas(anna) + ' transmissões bloqueadas · ver ▾' }}</button>
    </template>
    <template v-else>
      <p class="tj-txt">O Arquivista do Farol decifra um fragmento a cada {{ 10 }} páginas que você escreve no caderno de estudos. {{ pags }} página{{ pags === 1 ? '' : 's' }} até agora{{ nFarol < farol.length ? ' · faltam ' + faltam + ' para o próximo' : '' }}.</p>
      <div v-for="f in vis(farol)" :key="f.i" class="tj-arq-it" :class="{ ok: f.ok }">
        <button class="tj-arq-cab" :disabled="!f.ok" :aria-expanded="aberta === 'f' + f.i" @click="aberta = aberta === 'f' + f.i ? null : 'f' + f.i"><b>{{ f.ok ? f.t : '🔒 Fragmento ' + (f.i + 1) }}</b><small>Fragmento {{ f.i + 1 }} · {{ (f.i + 1) * 10 }} páginas</small></button>
        <p v-if="f.ok && aberta === 'f' + f.i" class="tj-arq-txt">"{{ f.x }}"</p>
      </div>
      <button v-if="bloqueadas(farol)" class="tj-arq-mais" @click="verTodas = !verTodas">{{ verTodas ? 'Recolher os bloqueados ▴' : '🔒 Mais ' + bloqueadas(farol) + ' fragmentos bloqueados · ver ▾' }}</button>
    </template>
  </section>`
};
