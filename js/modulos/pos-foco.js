// v2.39.0: janela de foco da Pós. Flip clock grande, progressivo ou regressivo, preto e branco ou paleta do jogo.
// Usa o mesmo cronômetro da Pós (lerCron/iniciarCron): fechar a janela não para a contagem.
import { ref, reactive, computed, watch, inject, onUnmounted, Teleport } from '../../lib/vue.esm-browser.prod.js';
import { avisar } from '../ui.js';
import * as E from '../servicos/estudos-servico.js';

// um dígito: a metade de cima do número velho cai, a de baixo do novo desce por cima
const Digito = {
  props: { v: String },
  setup(props) {
    const baixo = ref(props.v), velho = ref(props.v), k = ref(0), vira = ref(false);
    let t = null;
    watch(() => props.v, (novo, antigo) => {
      clearTimeout(t); velho.value = antigo; vira.value = true; k.value++;
      t = setTimeout(() => { baixo.value = novo; vira.value = false; }, 580);
    });
    onUnmounted(() => clearTimeout(t));
    return { baixo, velho, k, vira };
  },
  template: `<span class="pf-d"><span class="pf-h up"><i>{{ v }}</i></span><span class="pf-h dn"><i>{{ baixo }}</i></span>
    <template v-if="vira"><span :key="'a' + k" class="pf-h up fu"><i>{{ velho }}</i></span><span :key="'b' + k" class="pf-h dn fd"><i>{{ v }}</i></span></template></span>`
};

const PREF = 'posFoco';
const lerPref = () => { try { return { modo: 'prog', tema: 'pb', alvo: 25, ...JSON.parse(localStorage.getItem(PREF) || '{}') }; } catch { return { modo: 'prog', tema: 'pb', alvo: 25 }; } };

export default {
  components: { Teleport, Digito },
  props: { cursoId: String, disciplinaId: String },
  emits: ['fechar'],
  setup(props, { emit }) {
    const est = inject('est');
    const p = reactive(lerPref());
    watch(p, () => { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch { /* sem armazenamento */ } });
    const c = computed(() => est.calcDe(props.cursoId));
    const discId = computed(() => est.cron.value.disciplinaId || props.disciplinaId || c.value?.atual?.id);
    const disc = computed(() => c.value?.discs.find((d) => d.id === discId.value));
    const rodando = computed(() => !!est.cron.value.inicio);
    const seg = computed(() => est.cronSeg.value);
    const mostra = computed(() => (p.modo === 'reg' ? Math.max(0, p.alvo * 60 - seg.value) : seg.value));
    const digitos = computed(() => { const s = Math.floor(mostra.value), z = (n) => String(n).padStart(2, '0'); return (z(Math.floor(s / 3600)) + z(Math.floor(s / 60) % 60) + z(s % 60)).split(''); });
    const formato = 'horas : minutos : segundos';
    // regressivo chegou a zero: pausa (o tempo fica na sessão aberta, para concluir)
    watch(mostra, (v) => { if (p.modo === 'reg' && v <= 0 && rodando.value) { est.cron.value = E.pausarCron(); avisar('⏰ Tempo! Conclua a sessão ou continue no progressivo.'); } });
    function alternar() {
      if (!discId.value) return avisar('Cadastre uma disciplina primeiro');
      if (!rodando.value && p.modo === 'reg' && mostra.value <= 0) return avisar('O tempo já acabou: troque o tempo ou conclua a sessão');
      est.cron.value = rodando.value ? E.pausarCron() : E.iniciarCron(discId.value);
    }
    async function concluir() {
      const min = await E.encerrarCron(props.cursoId); est.cron.value = E.lerCron();
      avisar(min >= 1 ? `Sessão salva: ${E.hm(min)}` : 'Sessão menor que 1 minuto não foi salva');
    }
    const caixa = ref(null);
    function telaCheia() {
      Promise.resolve().then(() => (document.fullscreenElement ? document.exitFullscreen() : caixa.value.requestFullscreen())).catch(() => avisar('Tela cheia não disponível aqui'));
    }
    function fechar() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); emit('fechar'); }
    const tecla = (e) => { if (e.key === 'Escape' && !document.fullscreenElement) fechar(); };
    addEventListener('keydown', tecla); onUnmounted(() => removeEventListener('keydown', tecla));
    return { p, disc, rodando, seg, digitos, formato, alternar, concluir, caixa, telaCheia, fechar };
  },
  template: `
  <Teleport to="body">
    <div ref="caixa" class="pf" :class="p.tema" role="dialog" aria-label="Cronômetro de foco">
      <button class="pf-b pf-x" aria-label="Fechar (o cronômetro continua)" @click="fechar">✕</button>
      <div class="pf-l"><button class="pf-b" :class="{ sel: p.modo==='prog' }" :aria-pressed="p.modo==='prog'" @click="p.modo='prog'">Progressivo</button><button class="pf-b" :class="{ sel: p.modo==='reg' }" :aria-pressed="p.modo==='reg'" @click="p.modo='reg'">Regressivo</button></div>
      <div class="pf-l" :style="{ visibility: p.modo==='reg' ? 'visible' : 'hidden' }"><button v-for="m in [25, 50, 90]" :key="m" class="pf-b mini" :class="{ sel: p.alvo===m }" :aria-pressed="p.alvo===m" @click="p.alvo=m">{{ m }} min</button></div>
      <div class="pf-flip" aria-hidden="true"><Digito :v="digitos[0]"></Digito><Digito :v="digitos[1]"></Digito><span class="pf-sep">:</span><Digito :v="digitos[2]"></Digito><Digito :v="digitos[3]"></Digito><span class="pf-sep">:</span><Digito :v="digitos[4]"></Digito><Digito :v="digitos[5]"></Digito></div>
      <p class="pf-info">{{ disc ? disc.ordem + '. ' + disc.nome : 'Pós' }} · {{ formato }}{{ p.modo==='reg' ? ' · faltam' : '' }}{{ rodando ? '' : ' · pausado' }}</p>
      <div class="pf-l"><button class="pf-b pri" @click="alternar">{{ rodando ? 'Pausar' : seg ? 'Continuar' : 'Iniciar' }}</button><button class="pf-b" :disabled="!seg" @click="concluir">Concluir sessão</button></div>
      <div class="pf-l"><button class="pf-b mini" :class="{ sel: p.tema==='pb' }" @click="p.tema='pb'">Preto e branco</button><button class="pf-b mini" :class="{ sel: p.tema==='jg' }" @click="p.tema='jg'">Paleta do jogo</button><button class="pf-b mini" @click="telaCheia">Tela cheia</button></div>
      <p class="pf-dica">Fechar não para o cronômetro. O regressivo conta a sessão aberta.</p>
    </div>
  </Teleport>`
};
