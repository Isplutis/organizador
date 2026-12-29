// Rotina › Semana (v2.40.0): cumprido em cada dia, mapa de horários, hábitos, metas da semana e a Casa da semana.
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import * as R from '../servicos/rotina-servico.js';
import * as P from '../servicos/passos-servico.js';
import { areaDe } from '../jogo/fontes.js';
import { AREAS } from '../jogo/config.js';

const SG = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const HABITOS = [['r27-pos', 'Pós'], ['lua-passeio', 'Passeio da Lua'], ['r27-duo', 'Duolingo'], ['r27-gastos', 'Gastos do dia'], ['r27-luzes', 'Deitar às 22:30']];
const H0 = 330, PX = .47; // o mapa começa às 05:30; 0,47 px por minuto
const LEG = [['foco', 'Estudo'], ['laco', 'Lavinia e Lua'], ['disciplina', 'Trabalho e disciplina'], ['vigor', 'Corpo e refeições'], ['engenho', 'Casa'], ['comercio', 'Dinheiro']];

export default {
  setup() {
    const r = inject('rot'), c = computed(() => r.calc.value), ini = ref(R.inicioSemana(r.hoje.value));
    const mudar = (n) => { ini.value = R.somaDias(ini.value, n * 7); };
    const atual = computed(() => ini.value === R.inicioSemana(r.hoje.value));
    const titulo = computed(() => { const f = (d) => d.slice(8, 10) + '/' + d.slice(5, 7); return atual.value ? 'Esta semana' : f(ini.value) + ' a ' + f(R.somaDias(ini.value, 6)); });
    const dias = computed(() => SG.map((sg, i) => {
      const d = R.somaDias(ini.value, i), ocs = c.value.ocorrencias(d).map((o) => ({ o, st: c.value.status(o, d) })), fut = d > r.hoje.value;
      const v = ocs.filter((x) => x.st !== 'j'), f = v.filter((x) => c.value.feito(x.st)).length;
      const passos = P.montarPassos(ocs.filter((x) => x.o.hora).map(({ o }) => ({ k: o.id, id: o.a.id, hora: o.hora, dur: P.duracao(o.a, o.horaOrig ?? o.hora), nome: P.nomeDe(o.a, o.horaOrig ?? o.hora), cor: AREAS[areaDe(o)]?.cor })), { util: i > 0 && i < 6 })
        .map((p) => ({ ...p, top: Math.max(0, (p.ini - H0) * PX), h: Math.max(3, (p.fim - p.ini) * PX - 1), txt: p.id === 'r27-pos' && p.fim - p.ini >= 30 ? 'Pós' : p.id === 'r27-futebol' ? 'Fut.' : '' }));
      return { d, sg, fut, hoje: d === r.hoje.value, p: fut || !v.length ? null : Math.round(f / v.length * 100), ocs, passos };
    }));
    const fechados = computed(() => dias.value.filter((x) => x.p != null && !x.hoje));
    const media = computed(() => { const l = fechados.value; return l.length ? Math.round(l.reduce((a, x) => a + x.p, 0) / l.length) : null; });
    const extremos = computed(() => { const l = [...fechados.value].sort((a, b) => b.p - a.p); return l.length > 1 && l[0].p !== l[l.length - 1].p ? { mais: l[0], menos: l[l.length - 1] } : null; });
    const NOME = (x) => R.DIAS[SG.indexOf(x.sg)];
    const habitos = computed(() => HABITOS.map(([id, nome]) => ({ id, nome, cor: AREAS[areaDe({ id, a: r.atividades.value.find((a) => a.id === id) || { id } })]?.cor,
      dias: dias.value.map((x) => { const l = x.ocs.filter((y) => y.o.a.id === id && y.st !== 'j'); return !l.length ? 'na' : x.fut ? '' : l.every((y) => c.value.feito(y.st)) ? 'on' : ''; }) })).filter((h) => h.dias.some((x) => x !== 'na')));
    const metas = computed(() => { const ref7 = atual.value ? r.hoje.value : R.somaDias(ini.value, 6); return c.value.semanaisAtivas(ref7).filter((a) => a.estudo).map((a) => ({ a, ...c.value.semanaAtual(a, ref7) })); });
    const casa = computed(() => dias.value.flatMap((x) => x.ocs.filter((y) => y.o.a.casa).map((y) => ({ k: y.o.id, n: y.o.a.nome, sg: x.sg, ok: c.value.feito(y.st) }))));
    const horas = [6, 8, 10, 12, 14, 16, 18, 20, 22].map((h) => ({ h, top: (h * 60 - H0) * PX }));
    return { dias, mudar, atual, titulo, media, extremos, NOME, habitos, metas, casa, horas, AREAS, LEG, alt: (1410 - H0) * PX, irCasa: () => { location.hash = 'casa'; } };
  },
  template: `
  <div class="rs r7">
    <div class="rs-topo"><div class="r7-nav"><button class="btn-mini" @click="mudar(-1)" aria-label="Semana anterior">‹</button><h2>{{ titulo }}</h2><button class="btn-mini" @click="mudar(1)" aria-label="Próxima semana">›</button></div></div>
    <div class="rs-esq">
      <section class="pdia-cx"><div class="pdia-l"><h2>Cumprido em cada dia</h2><small v-if="media != null">média {{ media }}%</small></div>
        <div class="r7-bars"><div v-for="x in dias" :key="x.d" :class="{ mais: extremos && extremos.mais === x, menos: extremos && extremos.menos === x, hoje: x.hoje }"><b>{{ x.p == null ? '' : x.p + '%' }}</b><i :style="{ height: (x.p == null ? 0 : Math.max(2, x.p * .84)) + '%' }"></i><small>{{ x.sg }}</small></div></div>
        <p v-if="extremos">{{ NOME(extremos.mais) }} foi o dia mais forte e {{ NOME(extremos.menos).toLowerCase() }} o mais fraco. Hoje só entra na conta amanhã.</p>
        <p v-else>A comparação aparece quando houver dois dias fechados na semana.</p></section>
      <section class="pdia-cx"><h2>Mapa da semana</h2>
        <div class="r7-mapa"><span></span><small v-for="x in dias" :key="'c' + x.d">{{ x.sg }}</small>
          <div class="r7-hr"><span v-for="h in horas" :key="h.h" :style="{ top: h.top + 'px' }">{{ h.h }}h</span></div>
          <div v-for="x in dias" :key="x.d" class="r7-col" :class="{ hoje: x.hoje }" :style="{ height: alt + 'px' }"><i v-for="p in x.passos" :key="p.k" :style="{ top: p.top + 'px', height: p.h + 'px', '--c': p.livre ? '#7d756a' : p.cor }" :title="p.hora + ' ' + p.nome">{{ p.txt }}</i></div></div>
        <div class="r7-leg"><span v-for="[k, n] in LEG" :key="k"><i :style="{ '--c': AREAS[k].cor }"></i>{{ n }}</span><span><i style="--c:#7d756a"></i>Livre</span></div></section>
    </div>
    <div class="rs-dir">
      <section v-if="habitos.length" class="pdia-cx"><h2>Hábitos da semana</h2>
        <div class="r7-hab"><span></span><small v-for="x in dias" :key="x.d">{{ x.sg[0] }}</small>
          <template v-for="h in habitos" :key="h.id"><span>{{ h.nome }}</span><i v-for="(v, i) in h.dias" :key="i" :class="v" :style="{ '--c': h.cor }" :aria-label="dias[i].sg + ': ' + (v === 'on' ? 'feito' : v === 'na' ? 'não é dia' : 'não feito')"></i></template></div>
        <p>Espaço vazio: não é dia desse hábito.</p></section>
      <section v-if="metas.length" class="pdia-cx"><h2>Metas da semana</h2>
        <div v-for="w in metas" :key="w.a.id" class="pdia-l"><span>{{ w.a.nome }}</span><b class="pdia-n">{{ w.feitos }}/{{ w.meta }}</b></div></section>
      <section class="pdia-cx"><div class="pdia-l"><h2>Casa nesta semana</h2><button class="btn-mini r7-ir" @click="irCasa">abrir ›</button></div>
        <p v-if="!casa.length">Nada da casa vence nesta semana.</p>
        <div v-for="x in casa" :key="x.k" class="pdia-l"><span>{{ x.ok ? '✓ ' : '' }}{{ x.n }}</span><small>{{ x.sg }}</small></div></section>
    </div>
  </div>`
};
