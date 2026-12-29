// Rotina em calendário (Fase 4): Grade do dia (blocos por hora, estilo Teams), Semana e Mês (Histórico + humor + Constância).
import { ref, reactive, computed, inject, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';
import Prioridades from './prioridades.js';
import * as R from '../servicos/rotina-servico.js';
import { areaDe } from '../jogo/fontes.js';
import { AREAS } from '../jogo/config.js';
import Semana from './rotina-semana.js';
import { jogoVivo } from '../jogo/jogo-servico.js';
import { MORAL, ID_PASSEIO } from '../jogo/config.js';
import { podeConcluir } from './checar-rotina.js';
import { nomeDe, duracao } from '../servicos/passos-servico.js';
import { passeioNoHorario } from '../servicos/lua-servico.js';

const H0 = 5, PX = 64; // grade começa às 05:00; 64 px por hora (mais espaço para blocos lado a lado)
const hm = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const fmtD = (d) => { const t = new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };

function blocosDoDia(c, d) {
  return c.ocorrencias(d).filter((o) => !o.a.agua).map((o) => {
    const st = c.status(o, d), area = AREAS[areaDe(o)];
    return { o, st, feito: c.feito(st), falhou: st === 'n', nome: o.a.jogoNome || o.a.nome, real: nomeDe(o.a, o.horaOrig ?? o.hora), hora: o.hora || '', cor: area?.cor || '#F2A24A', dur: Math.max(20, duracao(o.a, o.horaOrig ?? o.hora)) };
  });
}

// ---------- Grade do dia ----------
export const RotGrade = {
  setup() {
    const r = inject('rot');
    const dia = ref(sessionStorage.getItem('rotinaDia') || r.hoje.value); sessionStorage.removeItem('rotinaDia');
    const mudar = (n) => { dia.value = R.somaDias(dia.value, n); };
    const todos = computed(() => (r.calc.value ? blocosDoDia(r.calc.value, dia.value) : []));
    // Estilo Teams (pedido de 07/12): blocos que se sobrepõem (na tela) dividem a largura lado a lado, em colunas por grupo
    const comHora = computed(() => {
      const L = todos.value.filter((b) => b.hora).sort((a, b) => a.hora.localeCompare(b.hora) || b.dur - a.dur)
        .map((b) => { const ini = hm(b.hora), top = (ini / 60 - H0) * PX, h = Math.max(40, b.dur / 60 * PX - 3); return { ...b, top, h, fim: top + h + 2 }; });
      const out = []; let grupo = [], fimGrupo = -1;
      const fechar = () => { const n = Math.max(1, ...grupo.map((x) => x.col + 1)); for (const x of grupo) out.push({ ...x, n }); grupo = []; };
      for (const b of L) {
        if (grupo.length && b.top >= fimGrupo) fechar();
        const cols = []; for (const x of grupo) if (x.fim > b.top) cols[x.col] = true; // colunas ocupadas neste ponto
        let col = 0; while (cols[col]) col++;
        grupo.push({ ...b, col }); fimGrupo = Math.max(fimGrupo, b.fim);
      }
      if (grupo.length) fechar();
      return out;
    });
    const semHora = computed(() => todos.value.filter((b) => !b.hora));
    const feitos = computed(() => todos.value.filter((b) => b.feito).length);
    const agoraTop = computed(() => { if (dia.value !== r.hoje.value) return null; const d = new Date(); return ((d.getHours() * 60 + d.getMinutes()) / 60 - H0) * PX; });
    const horas = Array.from({ length: 24 - H0 }, (_, i) => H0 + i);
    async function tocar(b) {
      if (!R.podeEditar(dia.value)) return avisar('Esse dia não pode mais ser editado');
      if (b.o.a.id === ID_PASSEIO) { if (b.feito) { sessionStorage.setItem('luaAba', 'hoje'); location.hash = 'lua'; return; } await passeioNoHorario(dia.value, b.o.horaOrig ?? b.o.hora); return avisar('✓ ' + b.real); }
      if (!b.feito && !(await podeConcluir(b.o.a.id, b.o.horaOrig ?? b.o.hora, dia.value))) return;
      await R.marcar(dia.value, b.o.a.id, b.o.horaOrig ?? b.o.hora, b.feito ? null : 'f');
      avisar(b.feito ? '↺ ' + b.real : '✓ ' + b.real);
    }
    return { dia, mudar, comHora, semHora, feitos, total: computed(() => todos.value.length), agoraTop, horas, tocar, PX, H0, fmtD, hoje: r.hoje, editar: r.editar };
  },
  template: `
  <div class="rc">
    <div class="rc-nav"><button class="btn-mini" @click="mudar(-1)" aria-label="Dia anterior">‹</button><b>{{ fmtD(dia) }}</b><button class="btn-mini" @click="mudar(1)" aria-label="Próximo dia">›</button></div>
    <div class="rc-chips"><span class="ok">{{ feitos }} de {{ total }} feitas</span><button v-if="dia !== hoje" class="rc-hoje" @click="dia = hoje">voltar para hoje</button></div>
    <div v-if="semHora.length" class="rc-sem"><span class="tj-et" style="color:var(--suave)">SEM HORÁRIO</span>
      <button v-for="b in semHora" :key="b.o.a.id" class="rc-chip" :class="{ ok: b.feito, falhou: b.falhou }" :style="{ '--c': b.cor }" @click="tocar(b)">{{ b.feito ? '✓ ' : '' }}{{ b.nome }}</button></div>
    <div class="rc-grade" :style="{ height: horas.length * PX + 'px' }">
      <div v-for="h in horas" :key="h" class="rc-h" :style="{ top: (h - H0) * PX + 'px' }"><span>{{ String(h).padStart(2, '0') }}:00</span></div>
      <button v-for="b in comHora" :key="b.o.a.id + b.hora" class="rc-bl" :class="{ ok: b.feito, falhou: b.falhou, estreito: b.n >= 3 }" :style="{ top: b.top + 'px', height: b.h + 'px', '--c': b.cor, left: 'calc(52px + (100% - 52px) * ' + b.col + ' / ' + b.n + ')', width: 'calc((100% - 52px) / ' + b.n + ' - 3px)', right: 'auto' }" @click="tocar(b)" :aria-label="b.real + ' às ' + b.hora + (b.feito ? ', feita' : '')">
        <b>{{ b.feito ? '✓ ' : '' }}{{ b.nome }}</b><small v-if="b.h > 34 && b.n < 3">{{ b.real }} · {{ b.hora }}</small><small v-else-if="b.h > 34">{{ b.hora }}</small></button>
      <div v-if="agoraTop != null && agoraTop >= 0" class="rc-agora" :style="{ top: agoraTop + 'px' }"></div>
    </div>
    <p class="dica ajuda">Toque num bloco para marcar ou desmarcar. Para editar, mudar horário ou marcar "não fiz", use a Lista. A cor é a área no jogo.</p>
  </div>`
};

// Dia = Lista (To-Do de sempre) ou Grade
// ---------- Agora e números do dia (Fase 6) ----------
export const RotAgora = {
  props: { compacto: Boolean }, // v2.18.0: no ⋯ Mais do dia mostra só os 3 números
  setup() {
    const r = inject('rot');
    const { estado: EJ, jogo } = jogoVivo(r.calc);
    const min = ref(new Date().getHours() * 60 + new Date().getMinutes()); const t = setInterval(() => { min.value = new Date().getHours() * 60 + new Date().getMinutes(); }, 60000);
    onUnmounted(() => clearInterval(t));
    const bl = computed(() => (r.calc.value ? blocosDoDia(r.calc.value, r.hoje.value) : []));
    const feitos = computed(() => bl.value.filter((b) => b.feito).length);
    const agora = computed(() => {
      const p = bl.value.filter((b) => !b.feito && !b.falhou), c = p.filter((b) => b.hora).sort((a, b) => a.hora.localeCompare(b.hora));
      const x = c.find((b) => hm(b.hora) + b.dur >= min.value) || c[c.length - 1] || p[0]; if (!x) return null;
      const d = x.hora ? hm(x.hora) - min.value : null;
      return { ...x, quando: d == null ? 'sem horário' : d > 0 ? 'em ' + (d >= 60 ? Math.floor(d / 60) + 'h' + String(d % 60).padStart(2, '0') : d + ' min') : d > -30 ? 'agora' : 'atrasada', atrasada: d != null && d < -30, foco: areaDe(x.o) === 'foco' };
    });
    const nums = computed(() => {
      const E = EJ.value, H = E?.historico || [];
      const h = H.find((x) => x.data === r.hoje.value);
      let firmes = 0; for (let i = H.length - 1; i >= 0; i--) { const x = H[i]; if (x.data >= r.hoje.value || x.descanso || x.viagem) continue; if (x.moral != null && x.moral >= MORAL.firme) firmes++; else break; }
      return { moral: h?.moral ?? null, firmes, jornada: !!jogo.value?.inicio };
    });
    async function cumprir(b) { if (b.o.a.id === ID_PASSEIO) { sessionStorage.setItem('luaAba', 'hoje'); location.hash = '#lua'; return; } if (!(await podeConcluir(b.o.a.id, b.o.horaOrig ?? b.o.hora, r.hoje.value))) return; await R.marcar(r.hoje.value, b.o.a.id, b.o.horaOrig ?? b.o.hora, 'f'); avisar('✓ ' + b.real); }
    const estudar = () => { location.hash = '#pos'; };
    return { bl, feitos, agora, nums, cumprir, estudar };
  },
  template: `
  <div class="ra">
    <div class="ra-nums"><div><b>{{ feitos }} de {{ bl.length }}</b><small>missões feitas</small></div><div><b :class="nums.moral == null ? '' : nums.moral >= 70 ? 'ok' : nums.moral >= 45 ? 'alerta' : 'neg'">{{ nums.moral ?? '–' }}</b><small>{{ nums.jornada ? 'moral prevista' : 'moral (jornada não começou)' }}</small></div><div><b>{{ nums.firmes }}</b><small>dias firmes seguidos</small></div></div>
    <section v-if="agora && !compacto" class="ra-agora" :class="{ atras: agora.atrasada }"><span class="tj-et">{{ agora.atrasada ? 'ATRASADA' : 'AGORA' }}</span>
      <b>{{ agora.nome }}</b><small>{{ agora.real !== agora.nome ? agora.real + ' · ' : '' }}{{ agora.hora ? agora.hora + ' · ' : '' }}{{ agora.quando }}</small>
      <div class="ra-bts"><button class="tj-btn" @click="cumprir(agora)">✓ Cumprir</button><button v-if="agora.foco" class="tj-btn2" @click="estudar">▶ Sessão de estudo</button></div></section>
    <section v-else-if="bl.length && !compacto" class="ra-agora feito"><span class="tj-et">TURNO COMPLETO</span><b>Tudo cumprido hoje.</b></section>
  </div>`
};

export const RotDia = {
  components: { Semana, RotGrade, RotAgora, Prioridades, Modal },
  setup() {
    const r = inject('rot');
    const modo = ref(localStorage.getItem('rotinaModoDia') || 'lista'); const ir = (m) => { modo.value = m; try { localStorage.setItem('rotinaModoDia', m); } catch { /* ok */ } };
    // 3 prioridades do dia (também no Bom dia)
    const planos = vivo(() => DS.lerPlanos(), {});
    const ocs = computed(() => (r.calc.value ? r.calc.value.ocorrencias(r.hoje.value) : []));
    const prio = computed(() => R.prioridadesDe(planos.value?.[r.hoje.value], r.hoje.value, ocs.value.filter((o) => !o.a?.agua).map((o) => o.id)));
    const pr = reactive({ aberto: false, v: [] });
    const abrirPr = () => Object.assign(pr, { aberto: true, v: [...prio.value] });
    const feitasPr = computed(() => ocs.value.filter((o) => prio.value.includes(o.id) && r.calc.value.feito(r.calc.value.status(o, r.hoje.value))).length);
    async function salvarPr() { const p = planos.value?.[r.hoje.value] || {}; const { chave, ...resto } = p; await DS.salvarPlano(r.hoje.value, { ...resto, prioridades: pr.v }); pr.aberto = false; avisar(pr.v.length === 3 ? '★ 3 prioridades escolhidas' : 'Prioridades salvas'); }
    return { modo, ir, prio, pr, abrirPr, ocs, feitasPr, salvarPr };
  },
  template: `<div class="pilha">
    <Semana v-if="modo === 'lista'" @grade="ir('grade')"><template #mais><RotAgora compacto></RotAgora>
      <button class="rc-prio" @click="abrirPr"><span>★ 3 prioridades de hoje</span><b>{{ prio.length ? feitasPr + ' de ' + prio.length + ' feitas' : 'escolher' }}</b></button></template></Semana>
    <template v-else><button class="btn-voltar" @click="ir('lista')">‹ Lista do dia</button><RotGrade></RotGrade></template>
    <Modal v-if="pr.aberto" titulo="★ 3 prioridades de hoje" @fechar="pr.aberto=false"><Prioridades :ocs="ocs" v-model="pr.v"></Prioridades>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="pr.aberto=false">Cancelar</button><button class="btn primario" @click="salvarPr">Salvar</button></div></Modal></div>`
};

// ---------- Semana ----------
