// Trabalho › Agenda (v2.26.0, pedido de 15/12): grade de horário estilo Teams, visão Dia e Semana (seg a sex).
// Toque num horário vazio cria um bloco (tarefa do quadro + começo + duração); toque no bloco edita ou tira. Cor = tipo da tarefa.
import { ref, reactive, computed, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as W from '../servicos/trabalho-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';

const H0 = 8, H1 = 20, PX = 52, DS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const segDe = (d) => somaDias(d, -((new Date(d + 'T12:00').getDay() + 6) % 7));
const durTxt = (m) => (m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''));

export default {
  components: { Modal },
  props: { tarefas: Array },
  setup(props) {
    const hoje = hojeStr();
    const blocos = vivo(() => db.wAgenda.toArray(), []);
    const modo = ref(sessionStorage.getItem('agModo') || 'dia'), dia = ref(hoje);
    const trocarModo = (m) => { modo.value = m; sessionStorage.setItem('agModo', m); };
    const mudar = (n) => { dia.value = somaDias(dia.value, modo.value === 'dia' ? n : n * 7); };
    const dias = computed(() => (modo.value === 'dia' ? [dia.value] : Array.from({ length: 5 }, (_, i) => somaDias(segDe(dia.value), i))));
    const tituloTxt = computed(() => { const f = (d) => DS[new Date(d + 'T12:00').getDay()] + ' ' + d.slice(8, 10) + '/' + d.slice(5, 7);
      return modo.value === 'dia' ? f(dia.value) + (dia.value === hoje ? ' · hoje' : '') : f(dias.value[0]) + ' – ' + f(dias.value[4]); });
    const tarefa = (id) => props.tarefas.find((t) => t.id === id);
    const doDia = (d) => blocos.value.filter((b) => !b.excluido && b.data === d && tarefa(b.tarefaId)).map((b) => { const t = tarefa(b.tarefaId);
      return { ...b, nome: t.titulo, tipo: W.TIPOS[t.tipo]?.n || '', cor: W.TIPOS[t.tipo]?.cor || '#B3AA9C', top: (b.ini / 60 - H0) * PX, h: Math.max(18, b.dur / 60 * PX - 2) }; });
    const slots = Array.from({ length: (H1 - H0) * 2 }, (_, i) => H0 * 60 + i * 30);
    const horas = Array.from({ length: H1 - H0 }, (_, i) => H0 + i);
    const agoraMin = ref(new Date().getHours() * 60 + new Date().getMinutes());
    const t = setInterval(() => { agoraMin.value = new Date().getHours() * 60 + new Date().getMinutes(); }, 60000); onUnmounted(() => clearInterval(t));
    const agoraTop = computed(() => (dias.value.includes(hoje) && agoraMin.value >= H0 * 60 && agoraMin.value < H1 * 60 ? (agoraMin.value / 60 - H0) * PX : null));

    const ed = reactive({ aberto: false, v: null });
    const abertas = computed(() => props.tarefas.filter((x) => x.status === 'afazer' || x.status === 'fazendo' || x.id === ed.v?.tarefaId));
    const novo = (d, ini) => Object.assign(ed, { aberto: true, v: { data: d, ini, dur: 60, tarefaId: '' } });
    const editar = (b) => Object.assign(ed, { aberto: true, v: { id: b.id, data: b.data, ini: b.ini, dur: b.dur, tarefaId: b.tarefaId } });
    const mover = (n) => { ed.v.ini = Math.min(H1 * 60 - ed.v.dur, Math.max(H0 * 60, ed.v.ini + n)); };
    async function salvar() { if (!ed.v.tarefaId) return avisar('Escolha a tarefa'); await W.salvarBloco(ed.v); ed.aberto = false; avisar('Agenda atualizada'); }
    async function tirar() { await W.excluirBloco(ed.v.id); ed.aberto = false; }
    return { hoje, modo, trocarModo, mudar, dias, tituloTxt, doDia, slots, horas, agoraTop, ed, abertas, novo, editar, mover, salvar, tirar, hhmm, durTxt, DS, H0, H1, PX, TIPOS: W.TIPOS };
  },
  template: `
  <div class="ag">
    <div class="ag-top"><div class="ag-seg"><button :class="{ on: modo==='dia' }" @click="trocarModo('dia')">Dia</button><button :class="{ on: modo==='sem' }" @click="trocarModo('sem')">Semana</button></div>
      <button class="ag-nav" aria-label="Anterior" @click="mudar(-1)">‹</button><b>{{ tituloTxt }}</b><button class="ag-nav" aria-label="Próximo" @click="mudar(1)">›</button></div>
    <div v-if="modo==='sem'" class="ag-wd"><span v-for="d in dias" :key="d" :class="{ hoje: d===hoje }">{{ DS[new Date(d + 'T12:00').getDay()] }} {{ d.slice(8,10) }}</span></div>
    <div class="ag-grade" :style="{ height: (H1 - H0) * PX + 'px' }">
      <div v-for="h in horas" :key="h" class="ag-h" :style="{ top: (h - H0) * PX + 'px' }"><span>{{ String(h).padStart(2,'0') }}:00</span></div>
      <div class="ag-cols">
        <div v-for="d in dias" :key="d" class="ag-col" :class="{ hoje: d===hoje && modo==='sem' }">
          <button v-for="s in slots" :key="s" class="ag-slot" :style="{ top: (s / 60 - H0) * PX + 'px', height: PX / 2 + 'px' }" :aria-label="'Novo bloco ' + hhmm(s)" @click="novo(d, s)"></button>
          <button v-for="b in doDia(d)" :key="b.id" class="ag-bl" :class="{ estreito: modo==='sem' }" :style="{ '--c': b.cor, top: b.top + 'px', height: b.h + 'px' }" :aria-label="b.nome + ' ' + hhmm(b.ini)" @click="editar(b)"><b>{{ b.nome }}</b><small>{{ hhmm(b.ini) }}–{{ hhmm(b.ini + b.dur) }} · {{ b.tipo }}</small></button>
        </div>
      </div>
      <div v-if="agoraTop != null" class="ag-agora" :style="{ top: agoraTop + 'px' }"></div>
    </div>
    <p class="dica">Toque num horário vazio para criar um bloco; toque num bloco para mudar ou tirar. Os check-ins do almoço e do fim do dia já vêm com o que estiver aqui. Agenda montada até as 09:30 (2+ blocos) vale +15 XP.</p>
    <Modal v-if="ed.aberto" :titulo="(ed.v.id ? 'Bloco' : 'Novo bloco') + ' · ' + DS[new Date(ed.v.data + 'T12:00').getDay()] + ' ' + hhmm(ed.v.ini) + '–' + hhmm(ed.v.ini + ed.v.dur)" @fechar="ed.aberto=false">
      <p v-if="!abertas.length" class="suave">Nenhuma tarefa aberta no Quadro. Crie uma com "+ Demanda".</p>
      <div class="ag-tfs"><button v-for="x in abertas" :key="x.id" class="ag-tf" :class="{ on: ed.v.tarefaId===x.id }" :aria-pressed="ed.v.tarefaId===x.id" @click="ed.v.tarefaId = x.id"><i :style="{ background: TIPOS[x.tipo] ? TIPOS[x.tipo].cor : '#B3AA9C' }"></i><span><b>{{ x.titulo }}</b><small>{{ TIPOS[x.tipo] ? TIPOS[x.tipo].n : '' }}</small></span></button></div>
      <span class="rotulo">Começa</span>
      <div class="fz-sub"><button class="chip" @click="mover(-30)">−30 min</button><b class="ag-hr">{{ hhmm(ed.v.ini) }}</b><button class="chip" @click="mover(30)">+30 min</button></div>
      <span class="rotulo">Duração</span>
      <div class="fz-sub"><button v-for="m in [30,60,90,120,180]" :key="m" class="chip" :class="{ ativo: ed.v.dur===m }" @click="ed.v.dur = m; mover(0)">{{ durTxt(m) }}</button></div>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="tirar">Tirar</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
