// Bom dia, no diário de campo: acordei → tipo → extras → ajustes → 3 prioridades → carimbo (salva).
// Abre na primeira abertura do dia (4h–15h), para confirmar o plano feito na revisão da noite, e pelo botão do To-Do.
import { ref, reactive, watch, computed, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';
import { hojeStr, prioridadesDe } from '../servicos/rotina-servico.js';
import { nomeDe } from '../servicos/passos-servico.js';
import { salvarCompromisso } from '../servicos/extras-servico.js';
import PlanoCampos from './plano-campos.js';
import Passos, { ic, rascunho } from './passos.js';
import Prioridades from './prioridades.js';
import { calcProprio } from '../jogo/jogo-servico.js';

const agora = () => new Date().toTimeString().slice(0, 5);
const agoraHM = () => { const d = new Date(); const m = Math.round((d.getHours() * 60 + d.getMinutes()) / 5) * 5; return DS.hhmm(Math.min(m, 23 * 60 + 55)); };
const PARTES = [['acordar', 'Acordar', 'rel'], ['tipo', 'Tipo', 'sol'], ['extras', 'Extras', 'pena'], ['ajustes', 'Ajustes', 'corta'], ['prio', 'Foco', 'est'], ['fecho', 'Carimbo', 'selo']].map(([k, aba, i]) => ({ k, aba, ic: i }));

export default {
  components: { PlanoCampos, Passos, Prioridades },
  setup() {
    const cfg = vivo(() => DS.lerCfg(), null), planos = vivo(() => DS.lerPlanos(), null);
    const aberto = ref(false), dia = ref(hojeStr()), previsto = ref(false), passo = ref(0), selo = ref('');
    const f = reactive({ acordei: '', tipo: 'normal', pular: [], horas: {}, extras: [], nome: '', hora: '', prio: [] });
    const calc = calcProprio(); const ocsHoje = computed(() => { try { return calc.value ? calc.value.ocorrencias(dia.value) : []; } catch { return []; } });
    function abrir() {
      dia.value = hojeStr(); const p = planos.value?.[dia.value]; const usar = p && !p.dispensado ? p : null;
      previsto.value = !!usar?.previsto; passo.value = 0; selo.value = '';
      Object.assign(f, { acordei: usar?.acordei || agoraHM(), tipo: usar?.tipo || DS.tipoPadrao(cfg.value || DS.CFG_PADRAO, dia.value), pular: [...(usar?.pular || [])], horas: { ...(usar?.horas || {}) }, extras: [], nome: '', hora: '', prio: [...prioridadesDe(p, dia.value, ocsHoje.value.filter((o) => !o.a?.agua).map((o) => o.id))] });
      inicial = JSON.stringify(f); const r = rascunho.ler('plano', dia.value); if (r) Object.assign(f, r);
      aberto.value = true;
    }
    let inicial = '';
    watch(f, () => { if (aberto.value && !selo.value && JSON.stringify(f) !== inicial) rascunho.gravar('plano', dia.value, f); });
    const linhas = computed(() => { const nomes = (ids) => ocsHoje.value.filter((o) => ids(o)).map((o) => (o.a && nomeDe(o.a, o.horaOrig ?? o.hora)) || o.t?.nome || 'Atividade'), n = Object.keys(f.horas).length;
      return [f.acordei, cfg.value?.tipos.find((t) => t.id === f.tipo)?.nome || '', f.extras.map((x) => x.nome).join(', ') || f.nome.trim() || 'nada anotado', [f.pular.length ? 'pular ' + f.pular.length : '', n ? n + (n > 1 ? ' horários' : ' horário') : ''].filter(Boolean).join(', ') || 'sem mudanças', nomes((o) => f.prio.includes(o.id)).join(', ') || 'nenhuma']; });
    async function salvar() {
      if (selo.value) return; selo.value = agora();
      try { await gravar(); } catch (e) { selo.value = ''; avisar('Não salvou: ' + (e?.message || e) + '. Tente de novo.'); return; }
      rascunho.apagar('plano'); setTimeout(() => { if (selo.value) aberto.value = false; }, 1300);
    }
    async function gravar() {
      if (f.nome.trim()) { f.extras.push({ nome: f.nome.trim(), hora: f.hora }); f.nome = ''; }
      await DS.salvarPlano(dia.value, { acordei: f.acordei, tipo: f.tipo, pular: f.pular, horas: f.horas, prioridades: f.prio, dispensado: false, previsto: false });
      while (f.extras.length) { const x = f.extras[0]; await salvarCompromisso({ tipo: 'comp', titulo: x.nome, data: dia.value, hora: x.hora || '' }); f.extras.shift(); } // sai da lista ao salvar: repetir depois de um erro não duplica
      avisar('Bom dia! Dia planejado');
    }
    async function agoraNao() {
      const p = planos.value?.[dia.value];
      // fechar sem responder não é edição: mantém a data antiga para não vencer o plano feito em outro aparelho
      if (!p) await DS.salvarPlano(dia.value, { dispensado: true }, '');
      else if (p.previsto) await DS.salvarPlano(dia.value, { ...p, previsto: false }, p.atualizadoEm); // mantém o que foi planejado à noite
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
    return { ic, selo, linhas, hojeTxt: () => new Date().toLocaleDateString('pt-BR'), cfg, aberto, f, dia, previsto, passo, PARTES, salvar, agoraNao, ocsHoje };
  },
  template: `
  <Passos v-if="aberto && cfg" livro="manha" titulo="Bom dia" etiqueta="Um passo de cada vez." :partes="PARTES" v-model:passo="passo" :fechar="previsto ? 'Manter plano' : 'Agora não'" @fechar="agoraNao" v-slot="{ k }">
    <template v-if="k==='prio'"><h2>As 3 prioridades</h2><p class="dc-mao dc-sub">{{ f.prio.length < 3 ? 'pode escolher mais ' + (3 - f.prio.length) : 'para trocar, desmarque uma' }}</p><Prioridades :ocs="ocsHoje" v-model="f.prio"></Prioridades></template>
    <template v-else-if="k==='fecho'"><h2>Começar o dia</h2><p class="dc-mao dc-sub">confira e carimbe</p><img class="dc-des baixa" src="img/diario/a-metas.webp" alt="">
      <button v-for="(t, i) in linhas" :key="i" class="dc-res" @click="passo = i"><span v-html="ic(PARTES[i].ic)"></span><span>{{ PARTES[i].aba }}</span><span class="dc-mao">{{ t }}</span></button>
      <button class="dc-lugar" :class="{ posto: selo }" :disabled="!!selo" @click="salvar"><span v-if="selo" class="dc-carimbo">Dia planejado<small>{{ hojeTxt() }}, {{ selo }}</small></span><template v-else>Toque para carimbar</template></button></template>
    <template v-else><PlanoCampos :f="f" :dia="dia" :cfg="cfg" :parte="k"></PlanoCampos>
      <p v-if="previsto && k==='acordar'" class="dc-bil fita">Você planejou ontem à noite. Confira e siga.</p>
      <img v-if="k==='acordar'" class="dc-des" src="img/diario/a-rotina.webp" alt=""><img v-if="k==='tipo'" class="dc-des" src="img/diario/a-viagens.webp" alt="">
      <img v-if="k==='extras'" class="dc-des dc-lua" src="img/diario/l-correndo.webp" alt=""></template>
  </Passos>`
};
