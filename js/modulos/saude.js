// Módulo Saúde (v2.48.0): Hoje, Atividade, Sono, Consciência Plena, Nutrição, Informações Vitais, Corpo e Médico.
// O dia e o período escolhidos valem para todas as abas (contexto 'sv').
import { ref, computed, provide, onUnmounted, onMounted, nextTick } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { criarCalc, hojeStr, lerCfgAgua, somaDias, pd } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import { diasDeEstudo } from '../servicos/estudos-servico.js';
import * as S from '../servicos/saude-servico.js';
import * as G from '../servicos/relogio-servico.js';
import { lerMeta as lerMetaSono, META_PADRAO } from '../servicos/sono-servico.js';
import { SaudeHoje, SaudeCorpo, SaudeMedico } from './saude-fase7.js';
import { SaudeResumo, SaudeAtividade, SaudeSono, SaudeMente, SaudeNutri, SaudeVitais, Registro, Metas } from './saude-relogio.js';
import { diasAte } from './graf-saude.js';

const ABAS = [['hoje', 'Hoje'], ['ativ', 'Atividade'], ['sono', 'Sono'], ['mente', 'Consciência Plena'], ['nutri', 'Nutrição'], ['vit', 'Informações Vitais'], ['corpo', 'Corpo'], ['medico', 'Médico']];

export default {
  components: { SaudeHoje, SaudeCorpo, SaudeMedico, SaudeResumo, SaudeAtividade, SaudeSono, SaudeMente, SaudeNutri, SaudeVitais, Registro, Metas },
  setup() {
    const atividades = vivo(() => db.atividades.toArray(), []), marcacoes = vivo(() => db.marcacoes.toArray(), []), agua = vivo(() => db.agua.toArray(), []);
    const cfg = vivo(() => lerCfgAgua(), null), viagens = vivo(() => db.viagens.toArray(), []), sessoes = vivo(() => db.sessoes.toArray(), []);
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
    const hoje = ref(hojeStr()); const t = setInterval(() => { hoje.value = hojeStr(); }, 60000); onUnmounted(() => clearInterval(t));
    const casaDados = casaVivo(), planosDia = vivo(() => DS.lerPlanos(), {}), diaCfg = vivo(() => DS.lerCfg(), DS.CFG_PADRAO);
    const calc = computed(() => cfg.value && criarCalc({ casa: casaDados.value, planos: planosDia.value, diaCfg: diaCfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: cfg.value, hoje: hoje.value, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value), inicio: inicioCont.value?.data || '' }));
    // a tela de Água usa o mesmo contexto da Rotina
    provide('rot', { calc, atividades, agua, cfg, hoje, contasHoje: ref([]), editar: () => {}, abrirViagem: () => {}, irAba: () => {} });
    const guardada = sessionStorage.getItem('saudeAba'), aba = ref(ABAS.some(([k]) => k === guardada) ? guardada : 'hoje'), nav = ref(null);
    const mostrar = () => nextTick(() => nav.value?.querySelector('.ativo')?.scrollIntoView({ block: 'nearest', inline: 'center' })); onMounted(mostrar);
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('saudeAba', k); mostrar(); };
    // números do relógio, contadores, água e noites antigas, juntos por dia
    const sDia = vivo(() => db.sDia.toArray(), []), noites = vivo(() => db.sSono.toArray(), []), cfgS = vivo(() => S.lerCfg(), {}), metaSono = vivo(() => lerMetaSono(), META_PADRAO);
    const dia = ref(hoje.value), per = ref(30), janela = ref('');
    const D = computed(() => { const r = G.porDia(sDia.value, noites.value), l = {}; for (const x of agua.value) if (!x.excluido) l[x.data] = (l[x.data] || 0) + (+x.ml || 0); for (const d in l) if (l[d] > 0) (r[d] ||= {}).agua = l[d] / 1000; return r; });
    const M = computed(() => ({ ...G.METAS, ...cfgS.value?.metasRelogio, sono: metaSono.value, agua: calc.value?.cfgEm(dia.value)?.meta || 0 }));
    const ir = (d) => { if (d && d <= hoje.value) dia.value = d; }, andar = (n) => ir(somaDias(dia.value, n));
    provide('sv', { D, M, dia, per, hoje, cfg: cfgS, dias: computed(() => diasAte(dia.value, per.value)), ir, irAba, registrar: (g) => { janela.value = g; }, metas: () => { janela.value = 'metas'; } });
    const rotulo = computed(() => (dia.value === hoje.value ? 'Hoje, ' : dia.value === somaDias(hoje.value, -1) ? 'Ontem, ' : pd(dia.value).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') + ', ') + dia.value.slice(8) + '/' + dia.value.slice(5, 7));
    const comDia = computed(() => !['corpo', 'medico'].includes(aba.value));
    return { calc, aba, irAba, nav, ABAS, dia, per, hoje, ir, andar, rotulo, comDia, janela };
  },
  template: `
  <section class="pilha saude">
    <div ref="nav" class="abas-seg sd-abas"><button v-for="[k, n] in ABAS" :key="k" :class="{ ativo: aba===k }" :aria-current="aba===k ? 'page' : null" @click="irAba(k)">{{ n }}</button></div>
    <div v-if="comDia" class="rl-barra"><div class="rl-dia"><button class="btn-icone" aria-label="Dia anterior" @click="andar(-1)">‹</button><label><span>{{ rotulo }}</span><input type="date" :value="dia" :max="hoje" aria-label="Escolher o dia" @change="ir($event.target.value)"></label><button class="btn-icone" aria-label="Próximo dia" :disabled="dia >= hoje" @click="andar(1)">›</button></div>
      <button class="btn primario" @click="janela = 'tudo'">Registrar a noite</button>
      <div class="rl-per" role="group" aria-label="Período dos gráficos"><button v-for="n in [7, 30, 90]" :key="n" :aria-pressed="per === n" @click="per = n">{{ n }} dias</button></div></div>
    <template v-if="aba==='hoje'"><SaudeResumo v-if="calc"></SaudeResumo><SaudeHoje @aba="irAba"></SaudeHoje></template>
    <SaudeAtividade v-else-if="aba==='ativ'"></SaudeAtividade>
    <SaudeSono v-else-if="aba==='sono'"></SaudeSono>
    <SaudeMente v-else-if="aba==='mente'"></SaudeMente>
    <SaudeNutri v-else-if="aba==='nutri' && calc"></SaudeNutri>
    <SaudeVitais v-else-if="aba==='vit'"></SaudeVitais>
    <SaudeCorpo v-else-if="aba==='corpo'"></SaudeCorpo>
    <SaudeMedico v-else-if="aba==='medico'"></SaudeMedico>
    <Metas v-if="janela==='metas'" @fechar="janela = ''"></Metas>
    <Registro v-else-if="janela" :grupo="janela" @fechar="janela = ''"></Registro>
  </section>`
};
