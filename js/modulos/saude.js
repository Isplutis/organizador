// Módulo Saúde: Hoje, Água, Sono, Corpo e Médico (Fase 7).
import { ref, computed, provide, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { criarCalc, hojeStr, lerCfgAgua } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import { diasDeEstudo } from '../servicos/estudos-servico.js';
import Agua from './agua.js';
import Sono from './sono.js';
import { SaudeHoje, SaudeCorpo, SaudeMedico } from './saude-fase7.js';

export default {
  components: { Agua, Sono, SaudeHoje, SaudeCorpo, SaudeMedico },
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
    const aba = ref(sessionStorage.getItem('saudeAba') || 'hoje');
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('saudeAba', k); };
    return { calc, aba, irAba };
  },
  template: `
  <section class="pilha">
    <div class="abas-seg sd-abas"><button v-for="[k, n] in [['hoje','Hoje'],['agua','Água'],['sono','Sono'],['corpo','Corpo'],['medico','Médico']]" :key="k" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}</button></div>
    <SaudeHoje v-if="aba==='hoje'" @aba="irAba"></SaudeHoje>
    <Agua v-else-if="aba==='agua' && calc"></Agua>
    <Sono v-else-if="aba==='sono'"></Sono>
    <SaudeCorpo v-else-if="aba==='corpo'"></SaudeCorpo>
    <SaudeMedico v-else-if="aba==='medico'"></SaudeMedico>
  </section>`
};
