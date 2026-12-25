// Finanças › Gastos (v2.51.0): resumo (tudo, Pix e débito, cartão) e calendário do que saiu sem controle.
import { computed, ref } from '../../lib/vue.esm-browser.prod.js';
import { addMes, diasNoMes, diaSeguro, soma, mesDe, faturaDe, vencimentoDe } from '../servicos/fin-conta.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import { GR, R, R0, cheio, mesN, mesC, mesL, mesAno, fD, Barra, Icone, Colunas } from './fin-ui.js';

const DS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'], DN = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const diaSem = (s) => (new Date(s + 'T12:00').getDay() + 6) % 7;
const FAIXAS = [['até 30', '#4a2f20'], ['até 100', '#7d4326'], ['até 300', '#bf5a35'], ['acima', '#F08377']], faixa = (v) => (v < 0.5 ? 0 : v < 30 ? 1 : v < 100 ? 2 : v < 300 ? 3 : 4);

const Rosca = {
  props: { p: Array }, // [{ n, v, c }]
  setup(p) { const C = 2 * Math.PI * 50, t = computed(() => soma(p.p.map((x) => x.v))), arcos = computed(() => { let o = 0; return p.p.filter((x) => x.v > 0).map((x) => { const f = x.v / (t.value || 1) * C, a = { c: x.c, d: Math.max(0, f - 2) + ' ' + C, o: -o }; o += f; return a; }); }); return { t, arcos, R0 }; },
  template: `<div class="fn-ro"><svg viewBox="0 0 140 140" role="img" aria-label="Divisão dos gastos"><circle v-for="(a, i) in arcos" :key="i" cx="70" cy="70" r="50" fill="none" :stroke="a.c" stroke-width="24" :stroke-dasharray="a.d" :stroke-dashoffset="a.o" transform="rotate(-90 70 70)"/><text x="70" y="75" text-anchor="middle" style="fill:#ffd98a;font-size:15px">{{ R0(t) }}</text></svg><ul><li v-for="x in p" :key="x.n" :style="{ '--c': x.c }"><span>{{ x.n }}</span><span class="n">{{ R0(x.v) }}</span></li></ul></div>`
};

export default {
  components: { Barra, Icone, Colunas, Rosca },
  props: { fin: Object, contas: Array, segIni: Number }, emits: ['editar'],
  setup(p) {
    const hoje = hojeStr(), mes = ref(p.fin.mesHoje), modo = ref(0), seg = ref(p.segIni || 0), sel = ref('');
    const mudar = (n) => { mes.value = addMes(mes.value, n); sel.value = ''; };
    const G = computed(() => p.fin.gastos(mes.value)), noCartao = (l) => !!l.cartaoId, F = computed(() => G.value.filter((l) => seg.value === 0 || (seg.value === 2) === noCartao(l)));
    const tot = (L) => soma(L.map((l) => l.v)), segs = computed(() => [['Tudo', tot(G.value)], ['Pix e débito', tot(G.value.filter((l) => !noCartao(l)))], ['Cartão', tot(G.value.filter(noCartao))]]);
    const porGrupo = computed(() => Object.entries(GR).map(([k, g]) => ({ n: g[0], c: g[1], v: tot(F.value.filter((l) => p.fin.grupoDe(l.categoriaId) === k)) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v));
    const ate = computed(() => (mes.value === p.fin.mesHoje ? +hoje.slice(8) : mes.value < p.fin.mesHoje ? diasNoMes(mes.value) : 0));
    const porDia = computed(() => { const L = Array.from({ length: ate.value }, (_, i) => { const D = F.value.filter((l) => l.data === diaSeguro(mes.value, i + 1)); return { d: i + 1, a: Math.max(0, tot(D.filter((l) => !noCartao(l)))), b: Math.max(0, tot(D.filter(noCartao))) }; }), mx = Math.max(1, ...L.map((x) => x.a + x.b)); return L.map((x) => ({ ...x, a: x.a / mx * 100, b: x.b / mx * 100 })); });
    const porConta = computed(() => p.contas.map((c) => ({ n: c.nome, v: tot(G.value.filter((l) => l.contaId === c.id)) })).filter((x) => x.v));
    const nomeCat = (id) => p.fin.catPor[id]?.nome || 'Sem categoria', nomePag = (l) => (l.cartaoId ? (p.fin.cartoes.find((k) => k.id === l.cartaoId)?.nome || 'Cartão') + ', crédito' : (p.contas.find((c) => c.id === l.contaId)?.nome || 'Conta') + ', Pix ou débito');
    const lista = computed(() => [...new Set(F.value.map((l) => l.data))].sort().reverse().map((d) => ({ d, t: d === hoje ? 'Hoje' : d === somaDias(hoje, -1) ? 'Ontem' : fD(d), v: tot(F.value.filter((l) => l.data === d)), L: F.value.filter((l) => l.data === d) })));
    // cartão: a fatura em que caem as compras de agora
    const faturas = computed(() => p.fin.cartoes.map((k) => {
      const m = mesDe(vencimentoDe(k, faturaDe(k, diaSeguro(mes.value, mes.value === p.fin.mesHoje ? +hoje.slice(8) : 15)))), f = p.fin.fatura(m, k), partes = [{ n: 'Já contratado', v: f.base, c: '#8a5a30' }, { n: 'Assinaturas', v: f.itens, c: '#B9A0E6' }, { n: 'Compras lançadas', v: f.novas, c: '#F2A24A' }].filter((x) => x.v > 0);
      return { k, m, f, partes, prox: Array.from({ length: 6 }, (_, i) => { const mm = addMes(mes.value, i), v = Math.max(0, p.fin.fatura(mm, k).total); return { k: mesC(mm), v, t: cheio(v), c: mm === m ? '#F2A24A' : '#8a5a30' }; }) };
    }));
    const pl = computed(() => p.fin.planoDe(mes.value)), comb = computed(() => (pl.value.vazio ? null : { lim: p.fin.mesPlano(mes.value).combinado, v: segs.value[2][1], pode: pl.value.credito }));

    // ---------- calendário ----------
    const soSem = ref(true), val = computed(() => { const s = p.fin.sem(mes.value), r = {}; for (const l of G.value) { const y = (r[l.data] ||= { t: 0, s: 0 }); y.t += l.v; y.s += s[l.id] || 0; } return { s, r }; });
    const cal = computed(() => { const n = diasNoMes(mes.value), off = diaSem(mes.value + '-01'); return { off, dias: Array.from({ length: n }, (_, i) => { const d = diaSeguro(mes.value, i + 1), x = val.value.r[d], v = x ? (soSem.value ? x.s : x.t) : 0, f = faixa(v); return { d, n: i + 1, v, f, cor: f ? FAIXAS[f - 1][1] : null, off: d > hoje }; }) }; });
    const totCal = computed(() => soma(cal.value.dias.map((d) => d.v)));
    const det = computed(() => { if (!sel.value) return null; const x = val.value.r[sel.value] || { t: 0, s: 0 }; return { ...x, L: G.value.filter((l) => l.data === sel.value) }; });
    // padrão: este mês e até dois anteriores com gastos
    const padrao = computed(() => {
      const ms = [0, -1, -2].map((n) => addMes(mes.value, n)).filter((m, i) => i === 0 || p.fin.gastos(m).length), per = [0, 0, 0], se = Array(7).fill(0), ct = Array(7).fill(0); let t = 0;
      for (const m of ms) { const s = p.fin.sem(m), D = {}; for (const l of p.fin.gastos(m)) D[l.data] = (D[l.data] || 0) + (soSem.value ? s[l.id] || 0 : l.v);
        for (let i = 1; i <= diasNoMes(m); i++) { const d = diaSeguro(m, i); if (d > hoje) break; const v = Math.max(0, D[d] || 0), w = diaSem(d); per[Math.min(2, Math.floor((i - 1) / 10))] += v; se[w] += v; ct[w]++; t += v; } }
      const md = se.map((v, i) => (ct[i] ? v / ct[i] : 0)), ip = per.indexOf(Math.max(...per)), is = md.indexOf(Math.max(...md));
      return { t, per, md, ip, is, mp: Math.max(1, ...per), mm: Math.max(1, ...md), pct: t ? Math.round(per[ip] / t * 100) : 0, nome: ms.length > 1 ? mesL(ms.at(-1)) + ' a ' + mesL(ms[0]) : mesL(ms[0]) };
    });
    return { hoje, mes, modo, seg, sel, mudar, segs, porGrupo, porDia, porConta, nomeCat, nomePag, lista, faturas, comb, soSem, val, cal, totCal, det, padrao, FAIXAS, DS, DN, PER: ['Dias 1 a 10', 'Dias 11 a 20', 'Dia 21 ao fim'], GR, R, R0, mesN, mesL, mesAno, fD };
  },
  template: `
  <div>
    <div class="fn-mes"><button aria-label="Mês anterior" @click="mudar(-1)">‹</button><b>{{ mesAno(mes) }}</b><button aria-label="Próximo mês" :disabled="mes >= fin.mesHoje" @click="mudar(1)">›</button></div>
    <div class="fn-modo"><button :aria-pressed="!modo" @click="modo = 0">Resumo</button><button :aria-pressed="!!modo" @click="modo = 1">Calendário</button></div>
    <template v-if="!modo">
      <div class="fn-seg"><button v-for="(x, i) in segs" :key="i" :aria-pressed="seg === i" @click="seg = i">{{ x[0] }}<span class="n">{{ R0(x[1]) }}</span></button></div>
      <div class="fn-duas"><div>
        <template v-if="seg === 2">
          <section v-if="comb" class="fn-card"><div class="fn-b"><div class="fn-lin"><b>{{ comb.pode ? 'Combinado no crédito' : 'Combinado: nada novo no crédito' }}</b><span class="n" :class="{ ruim: comb.v > comb.lim + .004 }">{{ R0(comb.v) }}{{ comb.pode ? ' / ' + R0(comb.lim) : '' }}</span></div><Barra :v="comb.v" :t="comb.lim"/><p v-if="comb.pode" class="s">Só para mercado, só neste mês.</p></div></section>
          <section v-for="x in faturas" :key="x.k.id" class="fn-card"><div class="fn-t"><h2>Fatura {{ x.k.nome }}</h2><span class="n">{{ R0(x.f.total) }}</span></div><div class="fn-b">
            <p class="s">{{ x.k.fechamento ? 'Fecha dia ' + x.k.fechamento + ', vence ' + fD(x.f.venc) + '.' : 'Falta informar o fechamento e o vencimento em Ajustes.' }}</p>
            <div v-if="x.f.total > 0" class="fn-st"><b v-for="q in x.partes" :key="q.n" :style="{ '--c': q.c, width: q.v / x.f.total * 100 + '%' }"></b></div><div class="fn-leg"><span v-for="q in x.partes" :key="q.n" :style="{ '--c': q.c }">{{ q.n }}: {{ R0(q.v) }}</span></div>
            <b class="fn-h">Próximas faturas</b><Colunas :itens="x.prox" :alt="80"/></div></section>
        </template>
        <template v-else>
          <section class="fn-card"><div class="fn-t"><h2>Para onde foi</h2></div><div class="fn-b"><Rosca v-if="porGrupo.length" :p="porGrupo"/><p v-else class="s">Nada lançado neste mês.</p></div></section>
          <section v-if="porDia.length" class="fn-card"><div class="fn-t"><h2>Gasto por dia</h2></div><div class="fn-b"><div class="fn-dias" :class="{ cheio: porDia.length > 16 }"><div v-for="x in porDia" :key="x.d"><b :style="{ height: x.b + 'px', background: '#F2A24A' }"></b><b :style="{ height: x.a + 'px', background: '#6FB4D2' }"></b><span>{{ x.d }}</span></div></div>
            <div class="fn-leg"><span style="--c:#6FB4D2">Pix e débito</span><span v-if="!seg" style="--c:#F2A24A">Cartão</span></div><p v-if="seg === 1" class="s">{{ porConta.map((c) => c.n + ': ' + R0(c.v)).join('. ') }}</p></div></section>
        </template>
      </div>
      <section class="fn-card"><div class="fn-t"><h2>{{ ['Todos os gastos', 'Pix e débito', 'Compras no cartão'][seg] }}</h2></div><div class="fn-b"><p v-if="lista.length" class="s">Toque em um gasto para corrigir ou apagar.</p><p v-else class="s">Nenhum gasto aqui.</p>
        <template v-for="d in lista" :key="d.d"><div class="fn-dh"><span>{{ d.t }}</span><span class="n">{{ R0(d.v) }}</span></div><button v-for="l in d.L" :key="l.id" class="fn-ga" @click="$emit('editar', l)"><Icone :g="fin.grupoDe(l.categoriaId)"/><span>{{ nomeCat(l.categoriaId) }}<span class="s">{{ nomePag(l) }}{{ l.parcela ? ', ' + l.parcela.total + ' vezes' : '' }}{{ l.descricao ? ', ' + l.descricao : '' }}<span v-if="l.imp" class="ruim">, por impulso</span></span></span><span class="n">{{ R(l.v) }}</span></button></template></div></section></div>
    </template>
    <div v-else class="fn-duas">
      <section class="fn-card m"><div class="fn-t"><h2>{{ mesAno(mes) }}</h2><span class="n">{{ R0(totCal) }}</span></div><div class="fn-b">
        <div class="fn-modo"><button :aria-pressed="soSem" @click="soSem = true">Sem controle</button><button :aria-pressed="!soSem" @click="soSem = false">Todos os gastos</button></div>
        <div class="fn-cg"><span v-for="d in DS" :key="d">{{ d }}</span><i v-for="n in cal.off" :key="'v' + n"></i><button v-for="d in cal.dias" :key="d.d" :disabled="d.off" :aria-pressed="sel === d.d" :aria-label="fD(d.d) + ', ' + R0(d.v)" :style="d.cor ? { background: d.cor, color: d.f > 3 ? '#12100e' : '#fff' } : null" @click="sel = sel === d.d ? '' : d.d">{{ d.n }}<b>{{ d.v < .5 ? '' : Math.round(d.v) }}</b></button></div>
        <div class="fn-leg"><span v-for="f in FAIXAS" :key="f[0]" :style="{ '--c': f[1] }">{{ f[0] }}</span></div>
        <div class="fn-det"><p v-if="!det" class="s">Toque em um dia para ver o que aconteceu.</p><template v-else><b>{{ fD(sel) }}</b><p class="s">Total {{ R0(det.t) }}, sem controle {{ R0(det.s) }}.</p><button v-for="l in det.L" :key="l.id" class="fn-lin fn-dl" @click="$emit('editar', l)"><span>{{ nomeCat(l.categoriaId) }} <span v-if="val.s[l.id] > .004" class="fn-tag r">{{ l.imp ? 'impulso' : 'fora do teto' }}</span></span><span class="n">{{ R(l.v) }}</span></button></template></div></div></section>
      <section class="fn-card"><div class="fn-t"><h2>Padrão de {{ padrao.nome }}</h2></div><div class="fn-b">
        <p v-if="padrao.t" class="fn-ach">{{ PER[padrao.ip] }} concentram {{ padrao.pct }}% {{ soSem ? 'do gasto sem controle' : 'do gasto' }}. {{ DN[padrao.is] }} é o dia mais caro.</p><p v-else class="s">{{ soSem ? 'Nada sem controle até agora.' : 'Nada lançado até agora.' }}</p>
        <b class="fn-h">Por período do mês</b><div v-for="(v, i) in padrao.per" :key="i" class="fn-fx" :style="{ '--c': i === padrao.ip && padrao.t ? '#F08377' : '#8a5a30' }"><span>{{ PER[i] }}</span><Barra :v="v" :t="padrao.mp"/><span class="n">{{ R0(v) }}</span></div>
        <b class="fn-h">Média por dia da semana</b><div v-for="(v, i) in padrao.md" :key="'s' + i" class="fn-fx" :style="{ '--c': i === padrao.is && padrao.t ? '#F08377' : '#8a5a30' }"><span>{{ DS[i] }}</span><Barra :v="v" :t="padrao.mm"/><span class="n">{{ R0(v) }}</span></div>
        <p class="s">Sem controle é o que você marcou como impulso ou o que passou do teto da categoria.</p></div></section>
    </div>
  </div>`
};
