// "Como vai ser seu dia?" passo a passo: acordei → tipo → extras → ajustes (opcional).
// Abre na primeira abertura do dia (4h–15h), para confirmar o plano feito na revisão da noite, e pelo botão do To-Do.
import { ref, reactive, watch, computed, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';
import { hojeStr, prioridadesDe } from '../servicos/rotina-servico.js';
import { salvarCompromisso } from '../servicos/extras-servico.js';
import PlanoCampos from './plano-campos.js';
import Passos from './passos.js';
import Prioridades from './prioridades.js';
import { calcProprio } from '../jogo/jogo-servico.js';

const agoraHM = () => { const d = new Date(); const m = Math.round((d.getHours() * 60 + d.getMinutes()) / 5) * 5; return DS.hhmm(Math.min(m, 23 * 60 + 55)); };
const PARTES = ['acordar', 'tipo', 'extras', 'ajustes'];

export default {
  components: { PlanoCampos, Passos, Prioridades },
  setup() {
    const cfg = vivo(() => DS.lerCfg(), null), planos = vivo(() => DS.lerPlanos(), null);
    const aberto = ref(false), dia = ref(hojeStr()), previsto = ref(false), passo = ref(1);
    const f = reactive({ acordei: '', tipo: 'normal', pular: [], horas: {}, extras: [], nome: '', hora: '', prio: [] });
    const calc = calcProprio(); const ocsHoje = computed(() => { try { return calc.value ? calc.value.ocorrencias(dia.value) : []; } catch { return []; } });
    function abrir() {
      dia.value = hojeStr(); const p = planos.value?.[dia.value]; const usar = p && !p.dispensado ? p : null;
      previsto.value = !!usar?.previsto; passo.value = 1;
      Object.assign(f, { acordei: usar?.acordei || agoraHM(), tipo: usar?.tipo || DS.tipoPadrao(cfg.value || DS.CFG_PADRAO, dia.value), pular: [...(usar?.pular || [])], horas: { ...(usar?.horas || {}) }, extras: [], nome: '', hora: '', prio: [...prioridadesDe(p, dia.value, ocsHoje.value.filter((o) => !o.a?.agua).map((o) => o.id))] });
      aberto.value = true;
    }
    async function salvar() {
      if (f.nome.trim()) { f.extras.push({ nome: f.nome.trim(), hora: f.hora }); f.nome = ''; }
      await DS.salvarPlano(dia.value, { acordei: f.acordei, tipo: f.tipo, pular: f.pular, horas: f.horas, prioridades: f.prio, dispensado: false, previsto: false });
      for (const x of f.extras) await salvarCompromisso({ tipo: 'comp', titulo: x.nome, data: dia.value, hora: x.hora || '' });
      const d = DS.deslocamento({ acordei: f.acordei }, cfg.value, DS.acordarDe(ocsHoje.value, cfg.value));
      aberto.value = false; avisar('Bom dia! ' + (d ? `Horários ${d > 0 ? '+' : '−'}${Math.abs(d)} min` : 'Dia planejado'));
    }
    async function agoraNao() {
      const p = planos.value?.[dia.value];
      if (!p) await DS.salvarPlano(dia.value, { dispensado: true });
      else if (p.previsto) await DS.salvarPlano(dia.value, { ...p, previsto: false }); // mantém o que foi planejado à noite
      aberto.value = false;
    }
    // abertura=true: na tela de abertura pergunta de novo enquanto o dia não for planejado de fato (pulado conta como pendente)
    const conferir = (abertura = false) => {
      const h = new Date().getHours(); if (!cfg.value || !planos.value || cfg.value.perguntar === false || h < 4 || h >= 15 || aberto.value) return;
      const p = planos.value[hojeStr()]; if (!p || p.previsto || (abertura && p.dispensado)) abrir();
    };
    // avisa a tela de abertura (que espera o questionário terminar para seguir ao Início)
    watch(aberto, (v) => window.dispatchEvent(new CustomEvent('questionario', { detail: { aberto: v, tipo: 'plano' } })));
    let t = null; const ev = () => abrir(), evc = (e) => conferir(!!e?.detail?.abertura);
    onMounted(() => { t = setInterval(() => conferir(), 30000); setTimeout(() => conferir(), 1500); window.addEventListener('abrir-plano-dia', ev); window.addEventListener('conferir-questionario', evc); });
    onUnmounted(() => { clearInterval(t); window.removeEventListener('abrir-plano-dia', ev); window.removeEventListener('conferir-questionario', evc); });
    return { cfg, aberto, f, dia, previsto, passo, PARTES, salvar, agoraNao, ocsHoje };
  },
  template: `
  <Passos v-if="aberto && cfg" titulo="☀️ Bom dia!" :total="5" v-model:passo="passo" :fechar="previsto ? 'Manter plano' : 'Agora não'" concluir="Começar o dia" @fechar="agoraNao" @concluir="salvar">
    <p v-if="previsto && passo===1" class="pz-nota">🌙 Você planejou ontem à noite. Confira e siga.</p>
    <PlanoCampos v-if="passo <= 4" :f="f" :dia="dia" :cfg="cfg" :parte="PARTES[passo-1]"></PlanoCampos>
    <template v-else><h3 class="pz-tit">★ As 3 prioridades de hoje</h3><Prioridades :ocs="ocsHoje" v-model="f.prio"></Prioridades></template>
  </Passos>`
};
