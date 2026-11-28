// Rotina > Constância: % cumprido por atividade, em grupos, com tendência, dia da semana e sequência.
// (arquivo mantém o nome antigo "falhas" para não mudar a chave da aba)
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import * as R from '../servicos/rotina-servico.js';

const DOW = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const ART = ['aos', 'às', 'às', 'às', 'às', 'às', 'aos'];
const SIG = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const GRUPOS = [['aten', 'Precisa de atenção', '< 50%', '⚠'], ['cam', 'No caminho', '50–89%', '↗'], ['emdia', 'Em dia', '≥ 90%', '✓']];
const grupoDe = (p) => (p < 50 ? 'aten' : p < 90 ? 'cam' : 'emdia');
const tom = (p) => (p == null ? 'vz' : p >= 90 ? 't4' : p >= 70 ? 't3' : p >= 50 ? 't2' : 't1');

export default {
  setup() {
    const r = inject('rot');
    const c = computed(() => r.calc.value);
    const hoje = computed(() => r.hoje.value);
    const ontem = computed(() => R.somaDias(hoje.value, -1));
    const per = ref(sessionStorage.getItem('rotConstPer') || '30');
    const escolher = (k) => { per.value = k; sessionStorage.setItem('rotConstPer', k); };
    const periodos = [['7', '7 dias'], ['30', '30 dias'], ['90', '3 meses'], ['tudo', 'Tudo']];
    const aberto = ref(null);
    const emTeste = computed(() => c.value.antesDoInicio(hoje.value));
    const fmtIni = computed(() => (c.value.inicio ? R.pd(c.value.inicio).toLocaleDateString('pt-BR') : ''));
    const base = computed(() => c.value.inicioDados());
    const ini = computed(() => { if (per.value === 'tudo') return base.value; const x = R.somaDias(hoje.value, -Number(per.value)); return x < base.value ? base.value : x; });

    const lista = computed(() => {
      const atual = c.value.constancia(ini.value);
      // período anterior de mesmo tamanho (não existe em "Tudo")
      let ant = {};
      if (per.value !== 'tudo') {
        const n = Number(per.value), pFim = R.somaDias(ini.value, -1), pIni = R.somaDias(ini.value, -n);
        if (pFim >= base.value) for (const x of c.value.constancia(pIni < base.value ? base.value : pIni, pFim)) ant[x.id] = x;
      }
      return atual.filter((x) => x.t).map((x) => {
        const a = ant[x.id];
        return { ...x, grupo: grupoDe(x.p), tom: tom(x.p), dif: a && a.t ? x.p - a.p : null,
          unid: x.semanal ? (x.t === 1 ? ' semana' : ' semanas') : '',
          dowT: x.dow.map((p, i) => ({ i, s: SIG[i], tom: tom(p), tip: `${DOW[i]}: ${p == null ? 'sem ocorrências' : p + '%'}` })),
          piorTxt: x.piorDow != null && (100 - x.dow[x.piorDow]) >= 30 && (100 - x.dow[x.piorDow]) - (100 - x.p) >= 15 ? `falha mais ${ART[x.piorDow]} ${DOW[x.piorDow]}` : '' };
      }).sort((a, b) => a.p - b.p || b.n - a.n);
    });
    const grupos = computed(() => GRUPOS.map(([k, nome, faixa, ico]) => { const itens = lista.value.filter((x) => x.grupo === k); const t = itens.reduce((a, x) => a + x.t, 0), f = itens.reduce((a, x) => a + x.f, 0); return { k, nome, faixa, ico, itens, media: t ? Math.round(f / t * 100) : 0 }; }).filter((g) => g.itens.length));
    const emDiaAberto = ref(sessionStorage.getItem('rotConstEmDia') === '1');
    const alternarEmDia = () => { emDiaAberto.value = !emDiaAberto.value; sessionStorage.setItem('rotConstEmDia', emDiaAberto.value ? '1' : '0'); };
    const geral = computed(() => { const t = lista.value.reduce((s, x) => s + x.t, 0), f = lista.value.reduce((s, x) => s + x.f, 0); return t ? Math.round(f / t * 100) : null; });

    // detalhe: últimos 30 dias (ou 12 semanas) da atividade
    function quadros(x) {
      const out = [];
      if (x.semanal) {
        for (let i = 11; i >= 0; i--) { const seg = R.somaDias(R.inicioSemana(hoje.value), -7 * (i + 1)); const d = x.dias[seg]; out.push({ k: seg, cl: d ? (d.f ? 'ok' : 'n') : 'vz', tip: 'semana de ' + R.pd(seg).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) }); }
      } else {
        for (let i = 29; i >= 0; i--) { const s = R.somaDias(ontem.value, -i); const d = x.dias[s]; out.push({ k: s, cl: !d ? (c.value.viagemEm(s) ? 'vg' : 'vz') : d.f === d.t ? 'ok' : d.f ? 'parc' : 'n', tip: R.pd(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + (d ? ` · ${d.f}/${d.t}` : '') }); }
      }
      return out;
    }
    const det = computed(() => { const x = lista.value.find((y) => y.id === aberto.value); return x ? { q: quadros(x) } : null; });
    const alternar = (id) => { aberto.value = aberto.value === id ? null : id; };
    return { emDiaAberto, alternarEmDia, per, escolher, periodos, grupos, geral, emTeste, fmtIni, aberto, alternar, det, lista };
  },
  template: `
  <div class="pilha rc">
    <div class="rc-topo">
      <div class="chips"><button v-for="[k, n] in periodos" :key="k" class="chip" :class="{ ativo: per===k }" @click="escolher(k)">{{ n }}</button></div>
      <span v-if="geral != null" class="suave rc-geral">Geral <b class="num">{{ geral }}%</b></span>
    </div>
    <div v-if="emTeste && !lista.length" class="caixa rc-aviso">A Constância começa a contar em <b>{{ fmtIni }}</b>. Até lá, os dias são de teste e não entram na análise.</div>
    <p v-else-if="!lista.length" class="vazio">Sem dados no período (conta até ontem).</p>

    <section v-for="g in grupos" :key="g.k" class="rc-grupo" :class="g.k">
      <button class="rc-faixa" :class="g.k" @click="g.k==='emdia' && alternarEmDia()" :disabled="g.k!=='emdia'">
        <span class="rc-ico-g">{{ g.ico }}</span>
        <span class="cresce"><b>{{ g.nome }}</b><small>{{ g.faixa }} · {{ g.itens.length }} atividade{{ g.itens.length > 1 ? 's' : '' }}</small></span>
        <b class="num">{{ g.media }}%</b>
        <span v-if="g.k==='emdia'" class="rc-seta">{{ emDiaAberto ? '▴' : '▾' }}</span>
      </button>
      <div v-if="g.k==='emdia' && !emDiaAberto" class="rc-resumo-emdia" @click="alternarEmDia">
        <span v-for="x in g.itens" :key="x.id">✓ {{ x.nome }} <b class="num">{{ x.p }}%</b></span>
      </div>
      <div v-else class="rc-grade">
        <div v-for="x in g.itens" :key="x.id" class="rc-card" :class="[g.k, { aberto: aberto===x.id }]">
          <button class="rc-cab" @click="alternar(x.id)">
            <div class="rc-nome"><b>{{ x.nome }}</b>
              <small class="suave">feito {{ x.f }} de {{ x.t }}{{ x.unid }}<template v-if="x.atual >= 2"> · 🔥 {{ x.atual }} seguid{{ x.semanal ? 'as' : 'os' }}</template></small>
            </div>
            <div class="rc-pct"><b class="num">{{ g.k==='emdia' ? '✓ ' : '' }}{{ x.p }}%</b>
              <small v-if="x.dif != null" :class="x.dif > 0 ? 'sobe' : x.dif < 0 ? 'desce' : 'suave'">{{ x.dif > 0 ? '▲' : x.dif < 0 ? '▼' : '=' }} {{ Math.abs(x.dif) }} pts</small>
            </div>
          </button>
          <span class="rc-barra"><i :style="{ width: x.p + '%' }"></i></span>
          <div v-if="!x.semanal" class="rc-dow">
            <span v-for="d in x.dowT" :key="d.i" :class="d.tom" :data-tip="d.tip">{{ d.s }}</span>
            <small v-if="x.piorTxt" class="suave">{{ x.piorTxt }}</small>
          </div>
          <div v-for="s in x.sub" :key="s.hora" class="rc-sub">
            <span>{{ s.hora || 'sem horário' }}</span><span class="rc-barra fina cresce" :class="s.p >= 50 ? 't3' : 't1'"><i :style="{ width: s.p + '%' }"></i></span><span class="num">{{ s.p }}%</span>
          </div>
          <div v-if="aberto===x.id && det" class="rc-det">
            <small class="suave">{{ x.semanal ? 'Últimas 12 semanas' : 'Últimos 30 dias' }} · melhor sequência: {{ x.melhor }}</small>
            <div class="rc-quad" :class="{ sem: x.semanal }"><i v-for="q in det.q" :key="q.k" :class="q.cl" :data-tip="q.tip"></i></div>
          </div>
        </div>
      </div>
    </section>
    <p v-if="lista.length" class="dica">Considera até ontem; viagens e dias de teste ficam fora. ▲▼ comparam com o período anterior do mesmo tamanho. Toque numa atividade para ver os últimos dias.</p>
  </div>`
};
