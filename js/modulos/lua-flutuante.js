// Passeio da Lua em qualquer tela: a pílula do cronômetro (fora da Lua) e o registro "Voltei / já saí", que abre sem trocar de página.
import { ref, reactive, computed, watch, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { vivo } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as L from '../servicos/lua-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import { passeio, registro, abrirPasseio, pararPasseio } from './lua-estado.js';
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export default {
  props: { pilula: Boolean },
  components: { Modal },
  setup() {
    const cfg = vivo(() => L.lerCfg(), L.CFG_PADRAO), pessoas = computed(() => (cfg.value.pessoas?.length ? cfg.value.pessoas : ['Eu']));
    const agora = ref(Date.now()); const t = setInterval(() => { agora.value = Date.now(); }, 1000); onUnmounted(() => clearInterval(t));
    const txt = computed(() => { if (!passeio.value) return ''; const s = Math.max(0, Math.floor((agora.value - new Date(passeio.value.inicio)) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; });
    const ps = reactive({ crono: false, slot: '', data: '', inicio: '', min: '', xixi: true, coco: false, quem: 'Eu', obs: '' });
    watch(registro, (r) => {
      if (!r) return; const d = new Date(); let ini = hm(d), min = '';
      if (r.crono) { const i = new Date(passeio.value.inicio); ini = hm(i); min = String(Math.max(1, Math.round((d - i) / 60000))); }
      Object.assign(ps, { crono: r.crono, slot: r.slot || (r.crono && passeio.value.slot) || '', data: r.data || hojeStr(), inicio: !r.crono && r.slot ? r.slot : ini, min, xixi: true, coco: false, quem: pessoas.value[0], obs: '' });
    });
    const fechar = () => { registro.value = null; };
    async function salvar() {
      // v2.7.0: quando outra pessoa leva, a duração é opcional (0 = sem tempo)
      const min = String(ps.min).trim() === '' && ps.quem !== 'Eu' ? 0 : parseInt(ps.min, 10); if (!(min > 0) && min !== 0) return avisar('Informe a duração em minutos');
      if (ps.data < somaDias(hojeStr(), -60)) return avisar('Data muito antiga');
      await L.registrarPasseio({ data: ps.data, inicio: ps.inicio, ...(ps.slot ? { slot: ps.slot } : {}), min, xixi: ps.xixi, coco: ps.coco, quem: ps.quem, obs: ps.obs.trim() });
      if (ps.crono) pararPasseio(); fechar(); avisar('Passeio registrado 🐾');
    }
    async function descartar() { if (await confirmar({ titulo: 'Descartar passeio', texto: 'Parar o cronômetro sem registrar?', ok: 'Descartar', perigo: true })) { pararPasseio(); fechar(); } }
    return { passeio, registro, abrirPasseio, pessoas, txt, ps, fechar, salvar, descartar };
  },
  template: `<button v-if="passeio && pilula && !registro" class="lua-flut" @click="abrirPasseio(true)" aria-label="Passeio da Lua em andamento: toque para encerrar">🐾 Passeio {{ txt }} · Voltei</button>
    <Modal v-if="registro" :titulo="ps.crono ? 'Voltei do passeio' : 'Registrar passeio'" @fechar="fechar">
      <div class="grade-2"><label class="campo">Data <input type="date" v-model="ps.data"></label><label class="campo">Saída <input type="time" v-model="ps.inicio"></label></div>
      <label class="campo">Duração (min){{ ps.quem !== 'Eu' ? ' · opcional' : '' }} <input v-model="ps.min" inputmode="numeric" autofocus></label>
      <div class="lua-tg"><button :class="{ on: ps.xixi }" @click="ps.xixi=!ps.xixi">💧 xixi</button><button :class="{ on: ps.coco }" @click="ps.coco=!ps.coco">💩 cocô</button></div>
      <div class="lua-tg"><button v-for="q in pessoas" :key="q" :class="{ on: ps.quem===q }" @click="ps.quem=q">{{ q }}</button></div>
      <label class="campo">Observação <input v-model="ps.obs" placeholder="Ex.: encontrou outro cachorro, puxou muito…"></label>
      <div class="acoes"><button v-if="ps.crono" class="btn perigo" @click="descartar">Descartar</button><span class="espaco"></span><button class="btn" @click="fechar">{{ ps.crono ? 'Continuar passeando' : 'Cancelar' }}</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>`
};
