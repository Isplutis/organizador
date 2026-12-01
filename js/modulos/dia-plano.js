// "Como vai ser seu dia?": aparece na primeira abertura do dia (4h–15h), confirma o plano feito na revisão da noite, e pelo botão do To-Do.
import { ref, reactive, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { salvarCompromisso } from '../servicos/agenda-servico.js';
import PlanoCampos from './plano-campos.js';

const agoraHM = () => { const d = new Date(); const m = Math.round((d.getHours() * 60 + d.getMinutes()) / 5) * 5; return DS.hhmm(Math.min(m, 23 * 60 + 55)); };

export default {
  components: { Modal, PlanoCampos },
  setup() {
    const cfg = vivo(() => DS.lerCfg(), null), planos = vivo(() => DS.lerPlanos(), null);
    const aberto = ref(false), dia = ref(hojeStr()), previsto = ref(false);
    const f = reactive({ acordei: '', tipo: 'normal', pular: [], horas: {}, extras: [], nome: '', hora: '' });
    function abrir() {
      dia.value = hojeStr(); const p = planos.value?.[dia.value]; const usar = p && !p.dispensado ? p : null;
      previsto.value = !!usar?.previsto;
      Object.assign(f, { acordei: usar?.acordei || agoraHM(), tipo: usar?.tipo || DS.tipoPadrao(cfg.value || DS.CFG_PADRAO, dia.value), pular: [...(usar?.pular || [])], horas: { ...(usar?.horas || {}) }, extras: [], nome: '', hora: '' });
      aberto.value = true;
    }
    async function salvar() {
      if (f.nome.trim()) { f.extras.push({ nome: f.nome.trim(), hora: f.hora }); f.nome = ''; }
      await DS.salvarPlano(dia.value, { acordei: f.acordei, tipo: f.tipo, pular: f.pular, horas: f.horas, dispensado: false, previsto: false });
      for (const x of f.extras) await salvarCompromisso({ tipo: 'comp', titulo: x.nome, data: dia.value, hora: x.hora || '' });
      const d = DS.deslocamento({ acordei: f.acordei }, cfg.value);
      aberto.value = false; avisar('Dia planejado' + (d ? ` · horários ${d > 0 ? '+' : '−'}${Math.abs(d)} min` : ''));
    }
    async function agoraNao() {
      const p = planos.value?.[dia.value];
      if (!p) await DS.salvarPlano(dia.value, { dispensado: true });
      else if (p.previsto) await DS.salvarPlano(dia.value, { ...p, previsto: false }); // mantém o que foi planejado à noite
      aberto.value = false;
    }
    // abre sozinho na primeira vez do dia (ou para confirmar o plano da noite)
    const conferir = () => {
      const h = new Date().getHours(); if (!cfg.value || !planos.value || cfg.value.perguntar === false || h < 4 || h >= 15 || aberto.value) return;
      const p = planos.value[hojeStr()]; if (!p || p.previsto) abrir();
    };
    let t = null; const ev = () => abrir();
    onMounted(() => { t = setInterval(conferir, 30000); setTimeout(conferir, 1500); window.addEventListener('abrir-plano-dia', ev); });
    onUnmounted(() => { clearInterval(t); window.removeEventListener('abrir-plano-dia', ev); });
    return { cfg, aberto, f, dia, previsto, salvar, agoraNao };
  },
  template: `
  <Modal v-if="aberto && cfg" titulo="☀️ Como vai ser seu dia?" @fechar="agoraNao">
    <p v-if="previsto" class="dica dp-prev">🌙 Planejado ontem à noite. Confira a hora em que acordou e confirme.</p>
    <PlanoCampos :f="f" :dia="dia" :cfg="cfg"></PlanoCampos>
    <div class="acoes"><button class="btn" @click="agoraNao">{{ previsto ? 'Manter plano' : 'Agora não' }}</button><span class="espaco"></span><button class="btn primario" @click="salvar">Começar o dia</button></div>
  </Modal>`
};
