// Futebol · "Rádio esportivo do Vale" (v2.9.0): Jogos (ontem → 6 dias à frente) | Tabelas | Ajustes (campeonatos).
// Ao vivo pela ESPN; "Onde assistir" abre uma busca no Google (nenhuma fonte grátis traz os canais do Brasil).
import { ref, computed, watch, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as F from '../servicos/futebol-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';

const fdia = (s, hoje) => { const d = new Date(s + 'T12:00'); const dd = Math.round((d - new Date(hoje + 'T12:00')) / 864e5); return dd === 0 ? 'Hoje' : dd === -1 ? 'Ontem' : dd === 1 ? 'Amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', ''); };

export const Partida = {
  props: { j: Object, fav: Boolean, liga: Boolean },
  setup() { return { F }; },
  template: `
  <div class="fut-j" :class="{ fav, vivo: j.estado === 'in', fim: j.estado === 'post' }">
    <small v-if="liga" class="fut-lg">{{ F.nomeLiga(j.lg) }}</small>
    <div class="fut-l"><img v-if="j.casa.logo" :src="j.casa.logo" alt="" loading="lazy"><span :class="{ v: j.casa.venceu }">{{ j.casa.nome }}</span><b v-if="j.estado !== 'pre'">{{ j.casa.gols }}</b></div>
    <div class="fut-l"><img v-if="j.fora.logo" :src="j.fora.logo" alt="" loading="lazy"><span :class="{ v: j.fora.venceu }">{{ j.fora.nome }}</span><b v-if="j.estado !== 'pre'">{{ j.fora.gols }}</b></div>
    <div class="fut-rod"><span class="fut-st">{{ j.estado === 'pre' ? F.horaLocal(j.data) : j.estado === 'in' ? '● ' + (j.detalhe || 'ao vivo') : 'Encerrado' }}</span>
      <a v-if="j.estado !== 'post'" class="fut-onde" :href="F.ondeAssistir(j)" target="_blank" rel="noopener noreferrer">Onde assistir ›</a></div>
  </div>`
};

export default {
  components: { Partida },
  setup() {
    const hoje = hojeStr();
    const aba = ref(sessionStorage.getItem('futAba') || 'jogos'); const irAba = (k) => { aba.value = k; sessionStorage.setItem('futAba', k); };
    const cfg = vivo(() => F.lerCfg(), null);
    // ---------- jogos ----------
    const dias = F.diasAgenda(hoje), dia = ref(hoje), carregando = ref(false), res = ref({ jogos: [], erros: [] });
    async function carregar() {
      if (!cfg.value) return; carregando.value = true;
      try { res.value = await F.jogosDoDia(dia.value, cfg.value.ligas, hoje); } finally { carregando.value = false; }
    }
    const grupos = computed(() => {
      const t = cfg.value?.times || [], js = F.ordenar(res.value.jogos, t), out = [];
      const meus = js.filter((j) => F.ehFav(j, t)); if (meus.length) out.push({ k: 'fav', n: '★ Seus times', js: meus });
      for (const l of F.LIGAS) { const x = js.filter((j) => j.lg === l.k && !F.ehFav(j, t)); if (x.length) out.push({ k: l.k, n: l.n, js: x }); }
      return out;
    });
    watch([dia, () => cfg.value?.ligas?.join()], carregar);
    let t = null;
    onMounted(() => { t = setInterval(() => { if (dia.value === hoje && res.value.jogos.some((j) => j.estado === 'in')) carregar(); }, 60e3); });
    onUnmounted(() => clearInterval(t));
    // ---------- tabelas ----------
    const ligaTab = ref('bra.1'), tab = ref(null), tabErro = ref(''), tabCarr = ref(false);
    async function carregarTab() { tabCarr.value = true; tabErro.value = ''; try { tab.value = await F.tabela(ligaTab.value); } catch { tab.value = null; tabErro.value = 'Sem conexão com o placar agora. Tente de novo mais tarde.'; } tabCarr.value = false; }
    watch([aba, ligaTab], () => { if (aba.value === 'tabelas') carregarTab(); }, { immediate: true });
    // ---------- ajustes ----------
    async function alternarLiga(k) { const l = cfg.value.ligas.includes(k) ? cfg.value.ligas.filter((x) => x !== k) : [...cfg.value.ligas, k]; if (!l.length) return avisar('Deixe pelo menos um campeonato'); await F.salvarCfg({ ...cfg.value, ligas: l }); }
    return { hoje, aba, irAba, cfg, dias, dia, carregando, res, grupos, carregar, ligaTab, tab, tabErro, tabCarr, alternarLiga, F, fdia };
  },
  template: `
  <section class="pilha fut">
    <div class="fut-cab"><small class="suave">Nas noites de jogo, o rádio do posto pega a frequência dos estádios que restaram. O Vale inteiro para para ouvir.</small></div>
    <div class="abas-seg"><button v-for="[k, n] in [['jogos','Jogos'],['tabelas','Tabelas'],['ajustes','Campeonatos']]" :key="k" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}</button></div>

    <template v-if="aba==='jogos'">
      <div class="rt-dias"><button v-for="d in dias" :key="d" :aria-pressed="String(dia === d)" @click="dia = d">{{ fdia(d, hoje) }}</button></div>
      <p v-if="carregando && !res.jogos.length" class="suave">Sintonizando…</p>
      <p v-else-if="!res.jogos.length && !res.erros.length" class="suave">Nenhum jogo dos seus campeonatos neste dia.</p>
      <p v-if="res.erros.length" class="suave pequeno">Sem sinal de: {{ res.erros.map(F.nomeLiga).join(', ') }}. <button class="fc-link" @click="carregar">tentar de novo</button></p>
      <div v-for="g in grupos" :key="g.k" class="pilha-p"><h3 class="rotulo">{{ g.n }}</h3>
        <div class="fut-lista"><Partida v-for="j in g.js" :key="j.id" :j="j" :fav="g.k === 'fav'" :liga="g.k === 'fav'"></Partida></div></div>
      <small class="suave pequeno">Placar da ESPN, atualizado a cada minuto com jogo ao vivo.</small>
    </template>

    <template v-else-if="aba==='tabelas'">
      <div class="rt-dias"><button v-for="l in F.LIGAS" :key="l.k" :aria-pressed="String(ligaTab === l.k)" @click="ligaTab = l.k">{{ l.n }}</button></div>
      <p v-if="tabCarr && !tab" class="suave">Sintonizando…</p>
      <p v-if="tabErro" class="suave">{{ tabErro }}</p>
      <p v-else-if="tab && !tab.length" class="suave">Sem tabela para este campeonato agora (fora de temporada ou só mata-mata).</p>
      <div v-for="g in tab || []" :key="g.nome" class="vg-card fut-tab"><b v-if="tab.length > 1">{{ g.nome }}</b>
        <table><thead><tr><th>#</th><th class="fut-tn">Time</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr></thead>
          <tbody><tr v-for="x in g.linhas" :key="x.id" :class="{ fav: cfg && cfg.times.includes(x.id) }"><td>{{ x.pos }}</td><td class="fut-tn"><img v-if="x.logo" :src="x.logo" alt="" loading="lazy">{{ x.nome }}</td><td><b>{{ x.pts }}</b></td><td>{{ x.j }}</td><td>{{ x.v }}</td><td>{{ x.e }}</td><td>{{ x.d }}</td><td>{{ x.sg }}</td></tr></tbody></table></div>
    </template>

    <template v-else>
      <div class="vg-card"><span class="vg-et">Campeonatos que o rádio sintoniza</span>
        <label v-for="l in F.LIGAS" :key="l.k" class="rt-sug"><input type="checkbox" :checked="cfg && cfg.ligas.includes(l.k)" @change="alternarLiga(l.k)"> <span>{{ l.n }}</span></label>
        <small class="suave">Seu time em destaque: Atlético-MG.</small></div>
    </template>
  </section>`
};
