// Rotina em calendário (Fase 4): Grade do dia (blocos por hora, estilo Teams), Semana e Mês (Histórico + humor + Constância).
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as R from '../servicos/rotina-servico.js';
import { areaDe } from '../jogo/fontes.js';
import { AREAS } from '../jogo/config.js';
import Semana from './rotina-semana.js';
import Historico from './rotina-historico.js';
import Falhas from './rotina-falhas.js';

const H0 = 5, PX = 52; // grade começa às 05:00; 52 px por hora
const SIG = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const hm = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const pct = (c, d) => { const x = c.dia(d, d === c.hoje); return x && x.t ? Math.round(x.f / x.t * 100) : null; };
const fmtD = (d) => { const t = new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };

function blocosDoDia(c, d) {
  return c.ocorrencias(d).filter((o) => !o.a.agua).map((o) => {
    const st = c.status(o, d), area = AREAS[areaDe(o)];
    return { o, st, feito: c.feito(st), falhou: st === 'n', nome: o.a.jogoNome || o.a.nome, real: o.a.nome, hora: o.hora || '', cor: area?.cor || '#F2A24A', dur: Math.max(20, +o.a.duracao || (o.a.noite === 'estudo' ? 60 : 30)) };
  });
}

// ---------- Grade do dia ----------
export const RotGrade = {
  setup() {
    const r = inject('rot');
    const dia = ref(sessionStorage.getItem('rotinaDia') || r.hoje.value); sessionStorage.removeItem('rotinaDia');
    const mudar = (n) => { dia.value = R.somaDias(dia.value, n); };
    const todos = computed(() => (r.calc.value ? blocosDoDia(r.calc.value, dia.value) : []));
    const comHora = computed(() => todos.value.filter((b) => b.hora).sort((a, b) => a.hora.localeCompare(b.hora)).map((b, i, L) => {
      const ini = hm(b.hora); let col = 0; // blocos que se sobrepõem vão lado a lado
      for (let j = 0; j < i; j++) if (hm(L[j].hora) + L[j].dur > ini && L[j]._col === col) col++;
      b._col = col; return { ...b, top: (ini / 60 - H0) * PX, h: Math.max(26, b.dur / 60 * PX - 3), col };
    }));
    const semHora = computed(() => todos.value.filter((b) => !b.hora));
    const feitos = computed(() => todos.value.filter((b) => b.feito).length);
    const agoraTop = computed(() => { if (dia.value !== r.hoje.value) return null; const d = new Date(); return ((d.getHours() * 60 + d.getMinutes()) / 60 - H0) * PX; });
    const horas = Array.from({ length: 24 - H0 }, (_, i) => H0 + i);
    async function tocar(b) {
      if (!R.podeEditar(dia.value)) return avisar('Esse dia não pode mais ser editado');
      await R.marcar(dia.value, b.o.a.id, b.o.horaOrig ?? b.o.hora, b.feito ? null : 'f');
      avisar(b.feito ? '↺ ' + b.real : '✓ ' + b.real);
    }
    return { dia, mudar, comHora, semHora, feitos, total: computed(() => todos.value.length), agoraTop, horas, tocar, PX, H0, fmtD, hoje: r.hoje, editar: r.editar };
  },
  template: `
  <div class="rc">
    <div class="rc-nav"><button class="btn-mini" @click="mudar(-1)" aria-label="Dia anterior">‹</button><b>{{ fmtD(dia) }}</b><button class="btn-mini" @click="mudar(1)" aria-label="Próximo dia">›</button></div>
    <div class="rc-chips"><span class="ok">{{ feitos }} de {{ total }} feitas</span><button v-if="dia !== hoje.value" class="rc-hoje" @click="dia = hoje.value">voltar para hoje</button></div>
    <div v-if="semHora.length" class="rc-sem"><span class="tj-et" style="color:var(--suave)">SEM HORÁRIO</span>
      <button v-for="b in semHora" :key="b.o.a.id" class="rc-chip" :class="{ ok: b.feito, falhou: b.falhou }" :style="{ '--c': b.cor }" @click="tocar(b)">{{ b.feito ? '✓ ' : '' }}{{ b.nome }}</button></div>
    <div class="rc-grade" :style="{ height: horas.length * PX + 'px' }">
      <div v-for="h in horas" :key="h" class="rc-h" :style="{ top: (h - H0) * PX + 'px' }"><span>{{ String(h).padStart(2, '0') }}:00</span></div>
      <button v-for="b in comHora" :key="b.o.a.id + b.hora" class="rc-bl" :class="{ ok: b.feito, falhou: b.falhou }" :style="{ top: b.top + 'px', height: b.h + 'px', '--c': b.cor, left: 'calc(52px + ' + b.col * 14 + 'px)' }" @click="tocar(b)" :aria-label="b.real + ' às ' + b.hora + (b.feito ? ', feita' : '')">
        <b>{{ b.feito ? '✓ ' : '' }}{{ b.nome }}</b><small v-if="b.h > 34">{{ b.real }} · {{ b.hora }}</small></button>
      <div v-if="agoraTop != null && agoraTop >= 0" class="rc-agora" :style="{ top: agoraTop + 'px' }"></div>
    </div>
    <p class="dica">Toque num bloco para marcar ou desmarcar. Para editar, mudar horário ou marcar "não fiz", use a Lista. A cor é a área no jogo.</p>
  </div>`
};

// Dia = Lista (To-Do de sempre) ou Grade
export const RotDia = {
  components: { Semana, RotGrade },
  setup() { const modo = ref(localStorage.getItem('rotinaModoDia') || 'lista'); const ir = (m) => { modo.value = m; try { localStorage.setItem('rotinaModoDia', m); } catch { /* ok */ } }; return { modo, ir }; },
  template: `<div class="pilha"><div class="seg-visao rc-modo"><button :class="{ ativo: modo === 'lista' }" @click="ir('lista')">Lista</button><button :class="{ ativo: modo === 'grade' }" @click="ir('grade')">Grade por hora</button></div>
    <Semana v-if="modo === 'lista'"></Semana><RotGrade v-else></RotGrade></div>`
};

// ---------- Semana ----------
export const RotSemana7 = {
  setup() {
    const r = inject('rot');
    const seg = ref(R.segundaDe(r.hoje.value));
    const dias = computed(() => Array.from({ length: 7 }, (_, i) => R.somaDias(seg.value, i)));
    const cols = computed(() => { const c = r.calc.value; if (!c) return [];
      return dias.value.map((d) => ({ d, sig: SIG[new Date(d + 'T12:00').getDay()], n: +d.slice(8, 10), p: d <= r.hoje.value ? pct(c, d) : null, hoje: d === r.hoje.value,
        bl: blocosDoDia(c, d).filter((b) => b.hora).map((b) => ({ top: (hm(b.hora) / 60 - H0) * 16, h: Math.max(5, b.dur / 60 * 16 - 1), cor: b.cor, ok: b.feito })) })); });
    const abrir = (d) => { sessionStorage.setItem('rotinaDia', d); try { localStorage.setItem('rotinaModoDia', 'grade'); } catch { /* ok */ } r.irAba('semana'); };
    const titulo = computed(() => { const a = dias.value[0], b = dias.value[6]; return +a.slice(8, 10) + ' a ' + new Date(b + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }); });
    return { seg, cols, abrir, titulo, mudar: (n) => { seg.value = R.somaDias(seg.value, 7 * n); }, alt: (24 - H0) * 16 };
  },
  template: `
  <div class="rc">
    <div class="rc-nav"><button class="btn-mini" @click="mudar(-1)" aria-label="Semana anterior">‹</button><b>{{ titulo }}</b><button class="btn-mini" @click="mudar(1)" aria-label="Próxima semana">›</button></div>
    <div class="rc-sem7">
      <button v-for="c in cols" :key="c.d" class="rc-col" :class="{ hoje: c.hoje }" @click="abrir(c.d)" :aria-label="'Abrir ' + c.sig + ' ' + c.n">
        <b>{{ c.sig.slice(0, 1) }}<br>{{ c.n }}</b>
        <span class="rc-col-g" :style="{ height: alt + 'px' }"><i v-for="(x, i) in c.bl" :key="i" :class="{ ok: x.ok }" :style="{ top: x.top + 'px', height: x.h + 'px', background: x.cor }"></i></span>
        <small :class="c.p == null ? '' : c.p >= 80 ? 'ok' : c.p >= 60 ? 'alerta' : 'neg'">{{ c.p == null ? '' : c.p + '%' }}</small>
      </button>
    </div>
    <p class="dica">Toque num dia para abrir a grade dele. A porcentagem é quanto da rotina foi cumprido.</p>
  </div>`
};

// ---------- Mês: Histórico (mapa do mês/ano) + humor do Diário + Constância ----------
export const RotMes = {
  components: { Historico, Falhas },
  setup() {
    const r = inject('rot');
    const verConst = ref(false);
    // humor do Diário (cifrado: só aparece com Finanças/Diário aberto)
    const humor = vivo(async () => { try { return Object.fromEntries((await db.diario.toArray()).filter((x) => !x.excluido && !x._bloq && x.humor).map((x) => [x.data, x.humor])); } catch { return {}; } }, {});
    // Constância: as 3 atividades mais fracas dos últimos 30 dias, com o dia da semana em que mais falha
    const fracas = computed(() => { const c = r.calc.value; if (!c) return []; const m = {};
      for (let i = 1; i <= 30; i++) { const d = R.somaDias(r.hoje.value, -i);
        for (const o of c.ocorrencias(d)) { if (o.a.agua || o.a.casa) continue; const st = c.status(o, d); const x = (m[o.a.id] ||= { nome: o.a.nome, t: 0, f: 0, falhaDia: Array(7).fill(0) }); x.t++; if (c.feito(st)) x.f++; else x.falhaDia[new Date(d + 'T12:00').getDay()]++; } }
      return Object.values(m).filter((x) => x.t >= 4).map((x) => { const mx = Math.max(...x.falhaDia); return { ...x, p: Math.round(x.f / x.t * 100), dia: mx > 1 ? SIG[x.falhaDia.indexOf(mx)].toLowerCase() : '' }; }).sort((a, b) => a.p - b.p).slice(0, 3); });
    const media = computed(() => { const v = Object.entries(humor.value).filter(([d]) => d.slice(0, 7) === r.hoje.value.slice(0, 7)).map(([, h]) => h); return v.length ? (v.reduce((a, x) => a + x, 0) / v.length).toFixed(1).replace('.', ',') : null; });
    return { verConst, fracas, media, humor };
  },
  template: `
  <div class="pilha">
    <template v-if="verConst"><button class="btn-voltar" @click="verConst = false">‹ Mês</button><Falhas></Falhas></template>
    <template v-else>
      <Historico :humor="humor"></Historico>
      <section v-if="media" class="f3-card"><span class="tj-et">HUMOR DO MÊS</span><small>Média do Diário: {{ media }} de 5. As carinhas aparecem nos dias do calendário.</small></section>
      <section class="f3-card"><div class="f3-cab"><span class="tj-et">CONSTÂNCIA · 30 DIAS</span><button class="fc-link" @click="verConst = true">Ver todas</button></div>
        <p v-if="!fracas.length" class="dica">Ainda não há dias suficientes para comparar.</p>
        <div v-for="x in fracas" :key="x.nome" class="f3-linha"><span><b>{{ x.nome }}</b><small>{{ x.f }} de {{ x.t }} dias{{ x.dia ? ' · falha mais às ' + x.dia + 's' : '' }}</small></span><b :class="x.p >= 80 ? 'ok' : x.p >= 60 ? 'alerta' : 'neg'">{{ x.p }}%</b></div>
      </section>
    </template>
  </div>`
};
