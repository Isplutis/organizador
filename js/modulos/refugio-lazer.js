// Refúgio (v2.23.1): os dois cartões pequenos de lazer do protótipo — Rádio esportivo (primeiro jogo de hoje) e Céu do Vale.
import { ref, computed, watch, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { vivo } from '../db.js';
import * as F from '../servicos/futebol-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { usarClima } from './clima.js';

export default {
  emits: ['ir'],
  setup() {
    const hoje = hojeStr(), cfg = vivo(() => F.lerCfg(), null), jogos = ref([]);
    watch(() => cfg.value?.ligas?.join(), async () => { if (!cfg.value) return; try { jogos.value = F.ordenar((await F.jogosDoDia(hoje, cfg.value.ligas, hoje)).jogos, cfg.value.times); } catch { /* sem sinal */ } });
    const cl = usarClima(); onMounted(() => cl.carregar());
    const jogo = computed(() => {
      const j = jogos.value[0]; if (!j) return { t: 'Sem jogos hoje', s: 'abrir o futebol' };
      return { t: j.casa.nome + ' x ' + j.fora.nome, s: j.estado === 'in' ? 'ao vivo · ' + j.casa.gols + ' x ' + j.fora.gols : j.estado === 'post' ? 'fim · ' + j.casa.gols + ' x ' + j.fora.gols : 'hoje · ' + F.horaLocal(j.data) };
    });
    const ceu = computed(() => {
      const a = cl.agora.value, ch = cl.chuvaHoje.value; if (!a) return { t: 'Sem previsão', s: 'abrir o clima' };
      return { t: a.temp + '° · ' + (ch ? 'chuva às ' + ch.de : a.t.toLowerCase()), s: ch ? 'passeio da Lua antes' : 'bom para o passeio da Lua' };
    });
    return { jogo, ceu };
  },
  template: `
  <section class="rf-lazer">
    <button class="rf-mini" @click="$emit('ir', 'futebol')"><span class="rf-et2" style="color:#7FCB9B">RÁDIO ESPORTIVO</span><b>{{ jogo.t }}</b><small>{{ jogo.s }}</small></button>
    <button class="rf-mini" @click="$emit('ir', 'clima')"><span class="rf-et2" style="color:#8FC7E8">CÉU DO VALE</span><b>{{ ceu.t }}</b><small>{{ ceu.s }}</small></button>
  </section>`
};
