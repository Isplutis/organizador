// Trabalho › Agenda (v2.26.0, pedido de 15/12): grade de horário estilo Teams, visão Dia e Semana (seg a sex).
// Toque num horário vazio cria um bloco (tarefa do quadro + começo + fim, ou em aberto enquanto não terminar); toque no bloco edita ou tira. Cor = tipo da tarefa.
import { ref, reactive, computed, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as W from '../servicos/trabalho-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';

const PX = 52, DS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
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
    const agoraMin = ref(new Date().getHours() * 60 + new Date().getMinutes()), fimDe = (b) => W.fimBloco(b, hoje, agoraMin.value);
    // a grade vai das 8 às 20 e cresce se houver bloco fora disso
    const naTela = computed(() => blocos.value.filter((b) => !b.excluido && dias.value.includes(b.data) && tarefa(b.tarefaId)));
    const H0 = computed(() => Math.min(8, ...naTela.value.map((b) => Math.floor(b.ini / 60)))), H1 = computed(() => Math.max(20, ...naTela.value.map((b) => Math.ceil(fimDe(b) / 60))));
    const doDia = (d) => blocos.value.filter((b) => !b.excluido && b.data === d && tarefa(b.tarefaId)).map((b) => { const t = tarefa(b.tarefaId);
      return { ...b, nome: t.titulo, tipo: W.TIPOS[t.tipo]?.n || '', cor: W.TIPOS[t.tipo]?.cor || '#B3AA9C', fimTxt: b.aberto ? 'em aberto' : hhmm(b.ini + b.dur), top: (b.ini / 60 - H0.value) * PX, h: Math.max(18, (fimDe(b) - b.ini) / 60 * PX - 2) }; });
    const slots = computed(() => Array.from({ length: (H1.value - H0.value) * 2 }, (_, i) => H0.value * 60 + i * 30));
    const horas = computed(() => Array.from({ length: H1.value - H0.value }, (_, i) => H0.value + i));
    const t = setInterval(() => { agoraMin.value = new Date().getHours() * 60 + new Date().getMinutes(); }, 60000); onUnmounted(() => clearInterval(t));
    const agoraTop = computed(() => (dias.value.includes(hoje) && agoraMin.value >= H0.value * 60 && agoraMin.value < H1.value * 60 ? (agoraMin.value / 60 - H0.value) * PX : null));

    const ed = reactive({ aberto: false, v: null });
    const abertas = computed(() => props.tarefas.filter((x) => x.status === 'afazer' || x.status === 'fazendo' || (x.status === 'feito' && x.feitoEm >= (ed.v?.data || hoje)) || x.id === ed.v?.tarefaId));
    const novo = (d, ini) => Object.assign(ed, { aberto: true, v: { data: d, ini, fim: ini + 60, aberto: false, tarefaId: '' } });
    const editar = (b) => Object.assign(ed, { aberto: true, v: { id: b.id, data: b.data, ini: b.ini, fim: b.ini + b.dur, aberto: !!b.aberto, tarefaId: b.tarefaId } });
    const deHora = (v) => +v.slice(0, 2) * 60 + +v.slice(3, 5), limite = (m) => Math.min(24 * 60 - 1, m);
    function porIni(el) { if (!el.value) { el.value = hhmm(ed.v.ini); return; } const dur = Math.max(15, ed.v.fim - ed.v.ini), i = deHora(el.value); if (ed.v.aberto || i >= ed.v.fim) ed.v.fim = limite(i + dur); ed.v.ini = i; }
    function porFim(el) { if (!el.value) { ed.v.aberto = true; return; } ed.v.fim = deHora(el.value); ed.v.aberto = false; }
    const porDur = (m) => { ed.v.fim = limite(ed.v.ini + m); ed.v.aberto = false; };
    const podeAgora = computed(() => ed.v?.data === hoje && agoraMin.value > ed.v.ini);
    const agoraFim = () => { const d = new Date(); ed.v.fim = d.getHours() * 60 + d.getMinutes(); ed.v.aberto = false; };
    async function salvar() { if (!ed.v.tarefaId) return avisar('Escolha a tarefa'); if (ed.v.aberto && ed.v.fim <= ed.v.ini) ed.v.fim = limite(ed.v.ini + 30); if (ed.v.fim <= ed.v.ini) return avisar('O fim precisa ser depois do começo'); await W.salvarBloco({ ...ed.v, dur: ed.v.fim - ed.v.ini }); ed.aberto = false; avisar('Agenda atualizada'); }
    async function tirar() { await W.excluirBloco(ed.v.id); ed.aberto = false; }
    return { hoje, modo, trocarModo, mudar, dias, tituloTxt, doDia, slots, horas, agoraTop, ed, abertas, novo, editar, porIni, porFim, porDur, podeAgora, agoraFim, salvar, tirar, hhmm, durTxt, DS, H0, H1, PX, TIPOS: W.TIPOS };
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
          <button v-for="b in doDia(d)" :key="b.id" class="ag-bl" :class="{ estreito: modo==='sem', aberto: b.aberto }" :style="{ '--c': b.cor, top: b.top + 'px', height: b.h + 'px' }" :aria-label="b.nome + ' ' + hhmm(b.ini)" @click="editar(b)"><b>{{ b.nome }}</b><small>{{ hhmm(b.ini) }}–{{ b.fimTxt }} · {{ b.tipo }}</small></button>
        </div>
      </div>
      <div v-if="agoraTop != null" class="ag-agora" :style="{ top: agoraTop + 'px' }"></div>
    </div>
    <p class="dica">Toque num horário vazio para criar um bloco; toque num bloco para mudar ou tirar. Os check-ins do almoço e do fim do dia já vêm com o que estiver aqui. Agenda montada até as 09:30 (2+ blocos) vale +15 XP.</p>
    <Modal v-if="ed.aberto" :titulo="(ed.v.id ? 'Bloco' : 'Novo bloco') + ' · ' + DS[new Date(ed.v.data + 'T12:00').getDay()] + ' ' + hhmm(ed.v.ini) + '–' + (ed.v.aberto ? 'em aberto' : hhmm(ed.v.fim))" @fechar="ed.aberto=false">
      <p v-if="!abertas.length" class="suave">Nenhuma tarefa aberta no Quadro. Crie uma com "+ Demanda".</p>
      <div class="ag-tfs"><button v-for="x in abertas" :key="x.id" class="ag-tf" :class="{ on: ed.v.tarefaId===x.id }" :aria-pressed="ed.v.tarefaId===x.id" @click="ed.v.tarefaId = x.id"><i :style="{ background: TIPOS[x.tipo] ? TIPOS[x.tipo].cor : '#B3AA9C' }"></i><span><b>{{ x.titulo }}</b><small>{{ TIPOS[x.tipo] ? TIPOS[x.tipo].n : '' }}</small></span></button></div>
      <div class="ck-pl ag-ho"><label>Começou<input type="time" :value="hhmm(ed.v.ini)" @change="porIni($event.target)"></label><label>Terminou<input type="time" :value="ed.v.aberto ? '' : hhmm(ed.v.fim)" @change="porFim($event.target)"></label></div>
      <div class="fz-sub"><button class="chip" :class="{ ativo: ed.v.aberto }" :aria-pressed="ed.v.aberto" @click="ed.v.aberto = !ed.v.aberto">Em aberto</button><button v-if="podeAgora" class="chip" @click="agoraFim">Terminei agora</button></div>
      <p v-if="ed.v.aberto" class="suave">Ainda não terminou: hoje o bloco cresce até a hora atual. Toque nele quando acabar.</p>
      <span class="rotulo">Duração</span>
      <div class="fz-sub"><button v-for="m in [30,60,90,120,180]" :key="m" class="chip" :class="{ ativo: !ed.v.aberto && ed.v.fim - ed.v.ini===m }" @click="porDur(m)">{{ durTxt(m) }}</button></div>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="tirar">Tirar</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
