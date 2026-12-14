// Rotina › Mês (painel) e Rotina › Semanas (v2.15.0): anéis, linha do progresso diário, grade do mês com a cor de cada hábito,
// Rotina › Mês: anéis, linha do progresso, grade do mês (com o sono), progresso por hábito, top hábitos e ofensivas.
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import * as R from '../servicos/rotina-servico.js';

const SEMCOR = ['#7FB8D8', '#8FC7A0', '#B49BE0', '#E0C35B', '#E58A80'];
const feito = (st) => st === 'f' || st === 'o';
const pctDe = (f, t) => (t ? Math.round(f / t * 100) : null);
// agrupa as ocorrências de um dia por hábito (as tarefas da Casa viram um só) → { id: { a, f, t } } (força maior e futuro fora)
function porHabito(c, s) {
  const g = {};
  for (const o of c.ocorrencias(s)) {
    const st = c.status(o, s); if (st === 'j' || st === 'x') continue;
    const id = o.a.casa ? 'casa' : o.a.id, x = (g[id] ||= { a: o.a.casa ? { id: 'casa', nome: 'Casa', casa: true, jogoArea: 'engenho' } : o.a, f: 0, t: 0 });
    x.t++; if (feito(st)) x.f++;
  }
  return g;
}

const Anel = {
  props: { p: Number, cor: String, n: String },
  template: `<div class="rp-anel"><svg viewBox="0 0 66 66" aria-hidden="true"><circle cx="33" cy="33" r="29" fill="none" stroke="rgba(236,230,220,.10)" stroke-width="6"/>
    <circle cx="33" cy="33" r="29" fill="none" :stroke="cor" stroke-width="6" stroke-linecap="round" :stroke-dasharray="((p || 0) * 1.822).toFixed(1) + ' 183'" transform="rotate(-90 33 33)"/></svg>
    <b>{{ p == null ? '–' : p + '%' }}</b><small>{{ n }}</small></div>`
};
const Barras = {
  props: { lista: Array, larg: { type: Number, default: 120 } },
  template: `<div class="rp-barras"><div v-for="x in lista" :key="x.n" class="rp-barra"><span :style="{ width: larg + 'px' }">{{ x.n }}</span><i><i :style="{ width: Math.min(100, x.pct) + '%', background: x.cor }"></i></i><b :style="{ color: x.cor }">{{ x.txt }}</b></div></div>`
};

export const Painel = {
  components: { Anel, Barras },
  setup() {
    const r = inject('rot'), c = computed(() => r.calc.value), hoje = computed(() => r.hoje.value);
    const mes = ref(hoje.value.slice(0, 7));
    const ini = computed(() => mes.value + '-01'), nDias = computed(() => new Date(+mes.value.slice(0, 4), +mes.value.slice(5, 7), 0).getDate());
    const fim = computed(() => mes.value + '-' + String(nDias.value).padStart(2, '0'));
    const mover = (n) => { const d = new Date(+mes.value.slice(0, 4), +mes.value.slice(5, 7) - 1 + n, 1); const m = R.ds(d).slice(0, 7); if (m <= hoje.value.slice(0, 7)) mes.value = m; };
    const titulo = computed(() => R.pd(ini.value).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).toUpperCase());
    const ontem = computed(() => R.somaDias(hoje.value, -1));
    const ate = (f) => (f > ontem.value ? ontem.value : f);
    const per = (a, b) => (b < a ? null : c.value.periodo(a, b));

    const dados = computed(() => {
      const dias = [], hab = {};
      for (let d = 1; d <= nDias.value; d++) {
        const s = mes.value + '-' + String(d).padStart(2, '0'), fut = s > hoje.value, viagem = !!c.value.viagemEm(s), antes = c.value.antesDoInicio(s);
        const g = fut || viagem ? {} : porHabito(c.value, s);
        for (const [id, x] of Object.entries(g)) { const h = (hab[id] ||= { a: x.a, f: 0, t: 0, dias: {} }); h.f += x.f; h.t += x.t; h.dias[d] = x.f / x.t; }
        const f = Object.values(g).reduce((n, x) => n + x.f, 0), t = Object.values(g).reduce((n, x) => n + x.t, 0);
        dias.push({ d, s, fut, viagem, antes, pct: fut || viagem || !t ? null : Math.round(f / t * 100), sem: Math.min(4, Math.floor((d - 1) / 7)), dow: 'DSTQQSS'[R.pd(s).getDay()], hoje: s === hoje.value });
      }
      const lista = Object.entries(hab).map(([id, h]) => ({ id, ...h, cor: R.corDe(h.a), pct: pctDe(h.f, h.t) })).sort((x, y) => (x.a.ordem ?? 9999) - (y.a.ordem ?? 9999) || x.a.nome.localeCompare(y.a.nome, 'pt-BR'));
      return { dias, lista };
    });
    // previstos do mês inteiro (inclui dias que ainda vão chegar), para "faltam"
    const previstos = computed(() => { let t = 0; for (const d of dados.value.dias) if (!d.viagem) t += c.value.ocorrencias(d.s).length; return t; });
    const feitosMes = computed(() => dados.value.lista.reduce((n, h) => n + h.f, 0));
    const hojePct = computed(() => { const g = porHabito(c.value, hoje.value); const f = Object.values(g).reduce((n, x) => n + x.f, 0), t = Object.values(g).reduce((n, x) => n + x.t, 0); return pctDe(f, t); });
    const aneis = computed(() => [
      { n: 'RITMO 7 DIAS', p: per(R.somaDias(hoje.value, -7), ontem.value), cor: '#8FC7E8' },
      { n: 'HOJE', p: hojePct.value, cor: '#F2A24A' },
      { n: 'SEMANA', p: per(R.inicioSemana(hoje.value), ontem.value), cor: '#B49BE0' },
      { n: 'MÊS', p: per(ini.value, ate(fim.value)), cor: '#7FCB9B' }
    ]);
    const restantes = computed(() => Math.max(0, R.difDias(fim.value, hoje.value)));
    // linha do progresso diário
    const linha = computed(() => {
      const W = 332, H = 120, n = nDias.value, sx = (d) => 8 + (d - 1) * (W - 16) / (n - 1), sy = (p) => H - 14 - p / 100 * (H - 26);
      const pts = dados.value.dias.filter((d) => d.pct != null).map((d) => [sx(d.d), sy(d.pct)]);
      const dd = pts.length ? 'M' + pts.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join(' L') : '';
      return { W, H, dd, area: pts.length > 1 ? dd + ` L${pts[pts.length - 1][0].toFixed(1)} ${H - 14} L${pts[0][0].toFixed(1)} ${H - 14}Z` : '', pts,
        grade: [25, 50, 75, 100].map(sy), rotulos: [1, 6, 11, 16, 21, 26, n].map((d) => ({ d, x: sx(d) })), media: (() => { const v = dados.value.dias.filter((d) => d.pct != null && !d.hoje); return v.length ? Math.round(v.reduce((a, d) => a + d.pct, 0) / v.length) : null; })() };
    });
    // sono (Saúde): só leitura
    const sono = vivo(() => db.sSono.toArray(), []);
    const sonoH = computed(() => { const m = {}; for (const n of sono.value) if (!n.excluido && n.levantou && n.data?.startsWith(mes.value)) { const h = (new Date(n.levantou) - new Date(n.deitou)) / 36e5; if (h > 0 && h < 16) m[+n.data.slice(8)] = Math.round(((m[+n.data.slice(8)] || 0) + h) * 2) / 2; } return m; });
    const semanas = computed(() => [[1, 7], [8, 14], [15, 21], [22, 28], [29, nDias.value]].filter(([a, b]) => a <= b).map(([a, b], i) => ({ n: i < 4 ? 'SEM ' + (i + 1) : '+', span: b - a + 1, cor: SEMCOR[i] })));
    const celula = (h, d) => { const v = h.dias[d.d]; if (v == null) return { background: 'rgba(236,230,220,.06)' }; if (v >= 1) return { background: h.cor }; if (v > 0) return { background: h.cor, opacity: .45 }; return { background: 'rgba(232,105,92,.28)' }; };
    const progresso = computed(() => dados.value.lista.filter((h) => h.t).map((h) => ({ n: h.a.nome, cor: h.cor, pct: h.pct, txt: h.f + '/' + h.t })));
    const top = computed(() => [...progresso.value].sort((a, b) => b.pct - a.pct).slice(0, 6).map((x) => ({ ...x, txt: x.pct + '%' })));
    const ofensivas = computed(() => {
      const cs = c.value.constancia(R.somaDias(hoje.value, -60)).filter((x) => x.atual > 0).sort((a, b) => b.atual - a.atual).slice(0, 6), max = Math.max(1, ...cs.map((x) => x.atual));
      return cs.map((x) => ({ n: x.nome, cor: R.corDe(r.atividades.value.find((a) => a.id === x.id) || { id: x.id }), pct: x.atual / max * 100, txt: String(x.atual) }));
    });
    return { mes, mover, titulo, dados, aneis, feitosMes, previstos, restantes, linha, sonoH, semanas, celula, progresso, top, ofensivas, hoje };
  },
  template: `
  <div class="rp">
    <div class="rp-nav"><button class="btn-mini" aria-label="Mês anterior" @click="mover(-1)">‹</button><b>{{ titulo }}</b><button class="btn-mini" aria-label="Próximo mês" :disabled="mes >= hoje.slice(0, 7)" @click="mover(1)">›</button></div>
    <div class="rp-aneis"><Anel v-for="x in aneis" :key="x.n" :p="x.p" :cor="x.cor" :n="x.n"></Anel></div>
    <div class="rp-nums">
      <div><b style="color:#7FCB9B">{{ feitosMes }}</b><small>feitos</small></div>
      <div><b style="color:#E8695C">{{ Math.max(0, previstos - feitosMes) }}</b><small>faltam</small></div>
      <div><b>{{ restantes }}</b><small>dias restantes</small></div>
    </div>
    <section class="rp-caixa"><h3 class="rp-et"><span>PROGRESSO DIÁRIO</span><small>{{ linha.media != null ? 'média ' + linha.media + '%' : '' }}</small></h3>
      <svg :viewBox="'0 0 ' + linha.W + ' ' + linha.H" class="rp-linha" role="img" :aria-label="'Progresso diário de ' + titulo.toLowerCase()">
        <line v-for="y in linha.grade" :key="y" x1="8" :x2="linha.W - 8" :y1="y" :y2="y" stroke="rgba(236,230,220,.07)"/>
        <path v-if="linha.area" :d="linha.area" fill="rgba(127,203,155,.18)"/><path v-if="linha.dd" :d="linha.dd" fill="none" stroke="#7FCB9B" stroke-width="2" stroke-linejoin="round"/>
        <circle v-for="(p, i) in linha.pts" :key="i" :cx="p[0]" :cy="p[1]" r="2" fill="#7FCB9B"/>
        <text v-for="t in linha.rotulos" :key="t.d" :x="t.x" :y="linha.H - 2" text-anchor="middle" font-size="8" fill="#9A9184">{{ t.d }}</text>
      </svg>
    </section>
    <section class="rp-caixa"><h3 class="rp-et"><span>GRADE DO MÊS</span><small>arraste para o lado</small></h3>
      <div v-if="dados.lista.length" class="rp-grade">
        <div class="rp-nomes"><span v-for="h in dados.lista" :key="h.id"><i :style="{ background: h.cor }"></i>{{ h.a.nome }}</span><span class="rp-son" style="margin-top:6px">Sono (h)</span></div>
        <div class="rp-rola"><div class="rp-tab" :style="{ '--n': dados.dias.length }">
          <div class="rp-lin"><span v-for="s in semanas" :key="s.n" class="rp-sem" :style="{ gridColumn: 'span ' + s.span, color: s.cor, background: s.cor + '33' }">{{ s.n }}</span></div>
          <div class="rp-lin"><span v-for="d in dados.dias" :key="d.d" class="rp-dia" :class="{ hoje: d.hoje }"><small>{{ d.dow }}</small>{{ d.d }}</span></div>
          <div v-for="h in dados.lista" :key="h.id" class="rp-lin"><i v-for="d in dados.dias" :key="d.d" class="rp-c" :style="celula(h, d)"></i></div>
          <div class="rp-lin rp-sep"><span v-for="d in dados.dias" :key="d.d" class="rp-c rp-sono" :style="{ color: sonoH[d.d] >= 7 ? '#8FC7E8' : '#E0A458' }">{{ sonoH[d.d] ? String(sonoH[d.d]).replace('.', ',') : '·' }}</span></div>
        </div></div>
      </div>
      <p v-else class="dica">Nada para mostrar neste mês ainda.</p>
      <p class="rp-leg"><span><i style="background:#CDE7A6"></i> feito (cor do hábito)</span><span><i style="background:#CDE7A6;opacity:.45"></i> em parte</span><span><i style="background:rgba(232,105,92,.4)"></i> não feito</span><span>sono em horas (Saúde)</span></p>
    </section>
    <section v-if="progresso.length" class="rp-caixa"><h3 class="rp-et"><span>PROGRESSO POR HÁBITO</span><small>feitos / previstos</small></h3><Barras :lista="progresso"></Barras></section>
    <div class="rp-duas">
      <section v-if="top.length" class="rp-caixa"><h3 class="rp-et"><span>TOP HÁBITOS</span></h3><Barras :lista="top" :larg="70"></Barras></section>
      <section v-if="ofensivas.length" class="rp-caixa"><h3 class="rp-et"><span>OFENSIVA</span><small>dias</small></h3><Barras :lista="ofensivas" :larg="70"></Barras></section>
    </div>
  </div>`
};
