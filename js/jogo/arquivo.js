// ARQUIVO DO RÁDIO: transmissões liberadas pelos estudos — a voz da Anna em alemão (uma por região, decifrada no
// último posto) e os fragmentos do Arquivo do Farol (um a cada 10 aulas concluídas na Pós e nos Cursos, desde o início da jornada).
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { TRANS_DE, ARQUIVO_FAROL } from '../dados/transmissoes.js';
import { REGIOES } from './config.js';
import { decifradas } from './desafios-servico.js';
import { FRAG } from '../servicos/estudos-hub.js';
import { lerJogo } from './jogo-servico.js';
import { Falar } from '../modulos/duo-comum.js';

export default {
  components: { Falar },
  setup() {
    const regs = vivo(() => db.jRegistros.toArray(), []);
    const pags = vivo(async () => { const ini = (await lerJogo()).inicio || ''; return (await db.aulas.toArray()).filter((a) => a.concluida && !a.excluido && (a.concluidaEm || '') >= ini).length; }, 0); // aulas concluídas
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
    <div class="arq-fitas" role="tablist">
      <button v-for="f in [['anna', 'Frequência estrangeira', 'uma transmissão em alemão por região', nAnna, anna.length, '#E0C35B'], ['farol', 'Arquivo do Farol', 'um fragmento a cada 10 páginas do caderno', nFarol, farol.length, '#8FC7E8']]" :key="f[0]"
        role="tab" class="arq-fita" :class="{ on: aba === f[0] }" :style="{ '--c': f[5] }" :aria-selected="aba === f[0]" @click="aba = f[0]; aberta = null">
        <span class="arq-cas" aria-hidden="true"><i></i><i></i></span><span class="arq-ft"><b>{{ f[1] }}</b><small>{{ f[2] }}</small></span><em>{{ f[3] }}/{{ f[4] }}</em></button>
    </div>
    <div class="arq-slots" :style="{ '--c': aba === 'anna' ? '#E0C35B' : '#8FC7E8' }">
      <button v-for="(x, i) in (aba === 'anna' ? anna : farol)" :key="i" class="arq-slot" :class="{ ok: x.ok }" :disabled="!x.ok" :aria-label="x.ok ? 'Abrir ' + (x.titulo || x.t) : 'Bloqueada'" @click="aberta = (aba === 'anna' ? 'a' + x.r : 'f' + x.i); verTodas = true">
        <template v-if="x.ok">{{ i + 1 }}</template><svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3"/></svg></button>
    </div>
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
      <p class="tj-txt">O Arquivista do Farol decifra um fragmento a cada {{ 10 }} aulas que você conclui na Pós ou nos Cursos. {{ pags }} aula{{ pags === 1 ? '' : 's' }} até agora{{ nFarol < farol.length ? ' · faltam ' + faltam + ' para o próximo' : '' }}.</p>
      <div v-for="f in vis(farol)" :key="f.i" class="tj-arq-it" :class="{ ok: f.ok }">
        <button class="tj-arq-cab" :disabled="!f.ok" :aria-expanded="aberta === 'f' + f.i" @click="aberta = aberta === 'f' + f.i ? null : 'f' + f.i"><b>{{ f.ok ? f.t : '🔒 Fragmento ' + (f.i + 1) }}</b><small>Fragmento {{ f.i + 1 }} · {{ (f.i + 1) * 10 }} páginas</small></button>
        <p v-if="f.ok && aberta === 'f' + f.i" class="tj-arq-txt">"{{ f.x }}"</p>
      </div>
      <button v-if="bloqueadas(farol)" class="tj-arq-mais" @click="verTodas = !verTodas">{{ verTodas ? 'Recolher os bloqueados ▴' : '🔒 Mais ' + bloqueadas(farol) + ' fragmentos bloqueados · ver ▾' }}</button>
    </template>
  </section>`
};
