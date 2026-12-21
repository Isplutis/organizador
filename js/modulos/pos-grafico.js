// v2.39.0: tempo estudado da Pós (ou curso) na semana, no mês e no ano, com a linha da meta e o tempo por disciplina.
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { inicioSemana, somaDias } from '../servicos/rotina-servico.js';
import * as E from '../servicos/estudos-servico.js';

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const z = (n) => String(n).padStart(2, '0');
const fimMes = (a, m) => `${a}-${z(m)}-${z(new Date(a, m, 0).getDate())}`;

export default {
  props: { c: Object },
  setup(props) {
    const est = inject('est');
    const per = ref('semana');
    const metaSem = computed(() => props.c.plano?.metaSem || props.c.metaDia * E.DIAS_ESTUDO);
    // minutos por dia do curso, com a sessão aberta no dia de hoje
    const porDia = computed(() => {
      const m = {};
      for (const s of est.dados.sessoes.value) if (s.cursoId === props.c.curso.id && !s.excluido) m[s.data] = (m[s.data] || 0) + s.minutos;
      const cr = est.cron.value;
      if ((cr.inicio || cr.acumulado) && props.c.discs.some((d) => d.id === cr.disciplinaId)) m[est.hoje.value] = (m[est.hoje.value] || 0) + est.cronSeg.value / 60;
      return m;
    });
    const soma = (de, ate) => Object.entries(porDia.value).reduce((t, [d, v]) => (d >= de && d <= ate ? t + v : t), 0);
    const serie = computed(() => {
      const hoje = est.hoje.value, [a, mm] = hoje.split('-').map(Number);
      if (per.value === 'semana') {
        const ini = inicioSemana(hoje);
        return { un: 'dia', meta: props.c.metaDia, de: ini, ate: somaDias(ini, 6), b: DIAS.map((r, i) => { const d = somaDias(ini, i); return { r, v: soma(d, d), fut: d > hoje }; }) };
      }
      if (per.value === 'mes') {
        const de = `${a}-${z(mm)}-01`, ate = fimMes(a, mm), b = [];
        for (let w = inicioSemana(de); w <= ate; w = somaDias(w, 7)) { const i = w < de ? de : w, f = somaDias(w, 6) > ate ? ate : somaDias(w, 6); b.push({ r: i.slice(8) + '–' + f.slice(8), v: soma(i, f), fut: i > hoje }); }
        return { un: 'semana', meta: metaSem.value, de, ate, b };
      }
      return { un: 'mês', meta: metaSem.value * 4.35, de: `${a}-01-01`, ate: `${a}-12-31`, b: MESES.map((r, i) => ({ r, v: soma(`${a}-${z(i + 1)}-01`, fimMes(a, i + 1)), fut: `${a}-${z(i + 1)}-01` > hoje })) };
    });
    const vis = computed(() => {
      const s = serie.value, max = Math.max(s.meta * 1.15, ...s.b.map((x) => x.v), 1), passados = s.b.filter((x) => !x.fut);
      const tot = s.b.reduce((t, x) => t + x.v, 0);
      return { ...s, max, tot, media: passados.length ? tot / passados.length : 0, bateu: s.meta > 0 ? passados.filter((x) => x.v >= s.meta).length : 0, n: passados.length,
        barras: s.b.map((x) => ({ ...x, h: x.v / max * 100, ok: s.meta > 0 && x.v >= s.meta })), linha: s.meta / max * 100 };
    });
    const porDisc = computed(() => {
      const s = serie.value, m = {};
      for (const x of est.dados.sessoes.value) if (x.cursoId === props.c.curso.id && !x.excluido && x.data >= s.de && x.data <= s.ate) m[x.disciplinaId] = (m[x.disciplinaId] || 0) + x.minutos;
      const tot = Object.values(m).reduce((a, b) => a + b, 0) || 1;
      return props.c.discs.filter((d) => m[d.id]).map((d) => ({ id: d.id, n: d.ordem + '. ' + d.nome, v: m[d.id], p: m[d.id] / tot * 100 })).sort((a, b) => b.v - a.v);
    });
    const PER = { semana: 'Semana', mes: 'Mês', ano: 'Ano' };
    return { per, PER, vis, porDisc, hm: E.hm };
  },
  template: `
  <div class="caixa pilha pg">
    <div class="entre"><b>Tempo estudado</b><small class="suave">{{ hm(vis.tot) }}{{ vis.meta > 0 ? ' · meta ' + hm(vis.meta) + '/' + vis.un : '' }}</small></div>
    <div class="pg-seg" role="group" aria-label="Período"><button v-for="(n, k) in PER" :key="k" :class="{ a: per===k }" :aria-pressed="per===k" @click="per=k">{{ n }}</button></div>
    <div class="pg-cols">
      <div v-for="(b, i) in vis.barras" :key="i" class="pg-col" :class="{ fut: b.fut }"><small>{{ b.v >= 1 ? hm(b.v) : '' }}</small><i :class="{ ok: b.ok }" :style="{ height: b.h + '%' }"></i></div>
      <span v-if="vis.meta > 0" class="pg-meta" :style="{ bottom: vis.linha + '%' }"></span>
    </div>
    <div class="pg-rot"><span v-for="(b, i) in vis.barras" :key="i">{{ b.r }}</span></div>
    <div class="pg-nums"><div><b>{{ hm(vis.tot) }}</b><small>no período</small></div><div><b>{{ hm(vis.media) }}</b><small>média por {{ vis.un }}</small></div><div><b>{{ vis.meta > 0 ? vis.bateu + '/' + vis.n : '—' }}</b><small>bateram a meta</small></div></div>
    <template v-if="porDisc.length > 1"><small class="suave">Por disciplina</small>
      <div v-for="d in porDisc" :key="d.id" class="pg-disc"><div class="entre"><span class="curto-txt">{{ d.n }}</span><span class="suave">{{ hm(d.v) }}</span></div><span class="pg-b"><i :style="{ width: d.p + '%' }"></i></span></div></template>
  </div>`
};
