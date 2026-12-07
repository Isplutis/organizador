// Finanças > Hoje (parte de baixo), no visual do jogo (Fase 9): Cofre do Posto (contas), cartões, balanço, vencimentos, projeção e lançamentos.
import { computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { avisar } from '../ui.js';
import { pd, hojeStr } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';

export default {
  setup() {
    const { fin, visao, abrirLanc, abrirConfig, irAba } = inject('fin');
    const f = computed(() => fin.value);
    const n = (x) => x.toFixed(1);
    // areia: em cima = o que ainda resta do que entrou no mês
    const areia = computed(() => {
      const r = f.value.resta, hw = (y) => 27 * Math.abs(60 - y) / 50, yT = 58 - 42 * r, yB = 110 - 40 * (1 - r);
      return { cima: r > 0.02 ? `${n(43 - hw(yT))},${n(yT)} ${n(43 + hw(yT))},${n(yT)} 43,58` : '', baixo: `16,110 70,110 ${n(43 + hw(yB))},${n(yB)} ${n(43 - hw(yB))},${n(yB)}` };
    });
    const rotSaldo = computed(() => ({ pf: 'Saldo pessoal', pj: 'Saldo da empresa', tudo: 'Patrimônio total' })[visao.value]);
    const rotEntradas = computed(() => visao.value === 'pf' ? 'Entradas (com retiradas)' : 'Receitas');
    const dataCurta = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '—';
    const estiloConta = (c) => ({ background: F.ESTILOS_CONTA[c.estilo] || F.ESTILOS_CONTA.marinho, color: F.ESTILO_ESCURO.has(c.estilo) ? '#0E1F06' : '#FFFFFF' });
    // projeção: linha real até hoje (reta simplificada) e trecho previsto com faixa
    const proj = computed(() => {
      const p = f.value.projecao; if (!p) return null;
      const vals = [f.value.saldoTotal, p.fim, p.min, p.max]; const mx = Math.max(...vals) * 1.05, mn = Math.min(...vals, 0);
      const y = (v) => (88 - (v - mn) / ((mx - mn) || 1) * 80).toFixed(1), x = (d) => (d / p.dias * 330).toFixed(1);
      return { hoje: x(p.diaHoje), yHoje: y(f.value.saldoTotal), yFim: y(p.fim), yMin: y(p.min), yMax: y(p.max), fim: p.fim, min: p.min, max: p.max, atual: f.value.saldoTotal };
    });
    function pagar(fx) {
      abrirLanc({ tipo: fx.tipo, descricao: fx.nome, valor: fx.cartaoId && fx.moeda === 'USD' ? Math.round(fx.valor * (f.value.cot || 0) * 100) / 100 : fx.valor, moeda: fx.cartaoId ? 'BRL' : fx.moeda || 'BRL', categoriaId: fx.categoriaId, contaId: fx.contaId, cartaoId: fx.cartaoId, fixaId: fx.id, data: hojeStr() });
    }
    function pagarFatura(k) {
      if (!k.anteriorPendente && !k.faturaAberta) return avisar('Nada a pagar neste cartão');
      const fat = k.anteriorPendente > 0 ? F.addMes(k.aberta, -1) : k.aberta;
      abrirLanc({ tipo: 'transf', descricao: 'Pagamento fatura ' + k.nome, valor: k.anteriorPendente > 0 ? k.anteriorPendente : k.faturaAberta, deConta: k.contaId, paraCartao: k.id, fatura: fat, data: hojeStr() });
    }
    const recentes = computed(() => f.value.lancsMes.slice(0, 5));
    const verLanc = (l) => { sessionStorage.setItem('finSelLanc', l.id); irAba('lanc'); };
    const ehEntrada = (l) => l.tipo === 'rec';
    // ícone por nome da categoria (as categorias não têm ícone próprio)
    const ICS = [[/mercad|super|feira|a[cç]oug/i, '🛒'], [/sal[aá]rio|consult|receita|pro.?labore/i, '💼'], [/lazer|cinema|streaming|passeio/i, '🍿'], [/transp|combust|gasolin|uber|carro/i, '⛽'], [/casa|aluguel|condom|luz|energia|[aá]gua|internet/i, '🏠'], [/sa[uú]de|farm|rem[eé]d|m[eé]dic/i, '💊'], [/restaur|delivery|ifood|comida|aliment/i, '🍽️'], [/educa|curso|livro|p[oó]s/i, '📚'], [/pet|lua|vet|ra[cç][aã]o/i, '🐾'], [/assinat|spotify|netflix/i, '🔁'], [/viag/i, '✈️'], [/invest|caixinha|reserva/i, '🐷']];
    const icone = (l) => (l.tipo === 'transf' ? '🔄' : (ICS.find(([r]) => r.test(l.catNome + ' ' + l.descricao)) || [0, l.tipo === 'rec' ? '💰' : '🧾'])[1]);
    const totalVenc = computed(() => f.value.fixas.filter((x) => !x.pago && x.tipo !== 'rec').reduce((a, x) => a + (x.moeda === 'USD' ? x.valor * (f.value.cot || 0) : x.valor), 0));
    const pctGasto = computed(() => (f.value.entradas > 0 ? Math.min(100, Math.round(f.value.despesas / f.value.entradas * 100)) : 0));
    return { icone, totalVenc, pctGasto, verLanc, recentes, ehEntrada, irAba, f, areia, rotSaldo, rotEntradas, dataCurta, estiloConta, proj, pagar, pagarFatura, abrirConfig, fmtR: F.fmtR, fmtU: F.fmtU, visao };
  },
  template: `
  <div class="cf">
    <div class="cf-col">
      <section class="cf-card">
        <div class="cf-tl"><span class="tj-et">COFRE DO POSTO · {{ rotSaldo.toUpperCase() }}</span><small>{{ f.contas.length }} conta{{ f.contas.length === 1 ? '' : 's' }}</small></div>
        <b class="cf-total">{{ fmtR(f.saldoTotal, 0) }}</b>
        <small class="cf-mut">disponível {{ fmtR(f.disponivel, 0) }} · em caixinhas {{ fmtR(f.emCaixinhas, 0) }}{{ f.folego != null ? ' · fôlego ≈ ' + f.folego.toFixed(1).replace('.', ',') + ' meses' : '' }}</small>
        <div v-if="f.saldoTotal > 0" class="cf-onde"><i class="d" :style="{ width: Math.max(0, f.disponivel) / f.saldoTotal * 100 + '%' }"></i><i class="c" :style="{ width: Math.max(0, f.emCaixinhas) / f.saldoTotal * 100 + '%' }"></i></div>
        <div class="cf-contas">
          <div v-for="c in f.contas" :key="c.id" class="cf-conta" :class="{ pj: c.pessoa === 'PJ' }">
            <div class="cf-tl"><b>{{ c.nome }}</b><em>{{ c.pessoa }}</em></div>
            <b class="cf-v">{{ fmtR(c.brl, 0) }}</b>
            <small v-if="(c.moedas || []).includes('USD')">{{ fmtU(c.usd) }} ≈ {{ fmtR(c.usd * f.cot, 0) }}</small>
            <small v-for="x in c.caixinhas" :key="x.id">▣ {{ x.nome }} · {{ fmtR(x.saldo, 0) }}</small>
          </div>
        </div>
        <template v-if="f.compromissos && (f.compromissos.faturas || f.compromissos.fixas)">
          <div class="cf-l"><span>− faturas até o fim do mês</span><b class="cf-sai">{{ fmtR(f.compromissos.faturas, 0) }}</b></div>
          <div v-if="f.compromissos.fixas" class="cf-l"><span>{{ f.compromissos.fixas > 0 ? '− contas fixas a pagar' : '+ fixas a receber' }}</span><b :class="f.compromissos.fixas > 0 ? 'cf-sai' : 'cf-ent'">{{ fmtR(Math.abs(f.compromissos.fixas), 0) }}</b></div>
          <div class="cf-l cf-livre"><span>Livre para usar no mês</span><b :class="f.disponivel - f.compromissos.faturas - f.compromissos.fixas < 0 ? 'cf-sai' : ''">{{ fmtR(f.disponivel - f.compromissos.faturas - f.compromissos.fixas, 0) }}</b></div>
        </template>
        <button class="cf-link" @click="abrirConfig">+ conta ou caixinha</button>
      </section>

      <section v-if="f.cartoes.length" class="cf-card">
        <span class="tj-et">CARTÕES · FATURAS DO MÊS</span>
        <div v-for="(k, i) in f.cartoes" :key="k.id" class="cf-cartao" :class="'c' + (i % 3)">
          <template v-if="k.configurado">
            <div class="cf-tl"><b>{{ k.nome }}</b><small>vence {{ dataCurta(k.vencAberta) }}</small></div>
            <div class="cf-tl cf-fat"><span><small>fatura aberta</small><b>{{ fmtR(k.faturaAberta, 0) }}</b></span><span v-if="k.livre != null" class="cf-dir"><small>limite livre</small><b class="cf-ent">{{ fmtR(k.livre, 0) }}</b></span></div>
            <span class="cf-bar"><i :class="{ alto: k.pct >= 80, medio: k.pct >= 60 && k.pct < 80 }" :style="{ width: Math.min(100, k.pct || 0) + '%' }"></i></span>
            <div class="cf-tl"><small>{{ k.pct != null ? k.pct + '% do limite' : 'sem limite' }}</small><button class="cf-pagar" @click="pagarFatura(k)">Pagar fatura</button></div>
            <small v-if="k.anteriorPendente > 0" class="cf-alerta">Fatura anterior em aberto: {{ fmtR(k.anteriorPendente) }} · vence {{ dataCurta(k.vencAnterior) }}</small>
            <small v-else-if="k.anteriorPagaEm && k.vencAnterior && k.anteriorPagaEm <= k.vencAnterior" class="cf-ok">✓ fatura anterior paga em dia (+XP de Comércio)</small>
          </template>
          <div v-else class="cf-tl"><b>{{ k.nome }}</b><button class="cf-link" @click="abrirConfig">configurar datas</button></div>
        </div>
      </section>

      <section class="cf-card">
        <span class="tj-et">BALANÇO DO MÊS</span>
        <div class="cf-tres"><div><small>{{ rotEntradas }}</small><b class="cf-ent">{{ fmtR(f.entradas, 0) }}</b></div><div><small>Despesas</small><b class="cf-sai">{{ fmtR(f.despesas, 0) }}</b></div><div><small>{{ visao==='pj' ? 'Distribuído' : 'Sobrou' }}</small><b>{{ fmtR(visao==='pj' ? f.retiradas : f.resultado, 0) }}</b></div></div>
        <span class="cf-bar"><i class="sai" :style="{ width: pctGasto + '%' }"></i></span>
        <small class="cf-mut">Gastou {{ pctGasto }}% do que entrou · {{ f.pctMes }}% do mês passou</small>
      </section>
    </div>

    <div class="cf-col">
      <section class="cf-card">
        <div class="cf-tl"><span class="tj-et">VENCIMENTOS E RECEBIMENTOS</span><small v-if="totalVenc">{{ fmtR(totalVenc, 0) }} a pagar</small></div>
        <p v-if="!f.fixas.length" class="cf-mut">Nenhuma conta fixa. Cadastre em Ajustes › Contas fixas.</p>
        <div v-for="x in f.fixas" :key="x.id" class="cf-venc" :class="{ pago: x.pago && !x.naFatura, atraso: x.atrasada && !x.pago, hoje: x.hoje }">
          <span class="cf-dia"><b>{{ x.venc.slice(8, 10) }}</b><small>{{ ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][+x.venc.slice(5, 7) - 1] }}</small></span>
          <span class="cf-vn"><b>{{ x.nome }}</b><small>{{ x.naFatura ? '💳 na fatura ' + (x.vencFatura ? dataCurta(x.vencFatura) : '') : x.pago ? (x.tipo==='rec' ? 'recebido' : 'pago') : x.atrasada ? 'atrasado' : x.hoje ? 'hoje' : (x.tipo==='rec' ? 'a receber' : 'a pagar') }}</small></span>
          <b class="cf-v2" :class="x.tipo==='rec' ? 'cf-ent' : ''">{{ x.moeda==='USD' ? fmtU(x.valor) : fmtR(x.valor, 0) }}</b>
          <template v-if="!x.naFatura"><button v-if="!x.pago" class="cf-pagar" @click="pagar(x)">{{ x.tipo==='rec' ? 'Receber' : 'Pagar' }}</button><span v-else class="cf-ok cf-ck">✓</span></template>
        </div>
      </section>

      <section v-if="proj" class="cf-card">
        <div class="cf-tl"><span class="tj-et">PROJEÇÃO · FIM DO MÊS</span><b class="cf-proj">≈ {{ fmtR(proj.fim, 0) }}</b></div>
        <svg class="cf-proj-g" viewBox="0 0 330 96" role="img" aria-label="Projeção do saldo até o fim do mês">
          <line x1="0" y1="88" x2="330" y2="88" stroke="rgba(236,230,220,.15)"/>
          <path :d="'M' + proj.hoje + ' ' + proj.yHoje + ' L330 ' + proj.yMax + ' L330 ' + proj.yMin + ' Z'" fill="rgba(242,162,74,.16)"/>
          <line x1="0" :y1="proj.yHoje" :x2="proj.hoje" :y2="proj.yHoje" stroke="#ECE6DC" stroke-width="3"/>
          <line :x1="proj.hoje" :y1="proj.yHoje" x2="330" :y2="proj.yFim" stroke="#F2A24A" stroke-width="3" stroke-dasharray="6 5"/>
          <circle :cx="proj.hoje" :cy="proj.yHoje" r="5" fill="#F2A24A"/>
          <circle :cx="proj.hoje" :cy="proj.yHoje" r="14" class="hit" :data-tip="'Hoje: ' + fmtR(proj.atual, 0)"/>
          <circle cx="322" :cy="proj.yFim" r="14" class="hit" :data-tip="'Fim do mês ≈ ' + fmtR(proj.fim, 0) + ' (entre ' + fmtR(proj.min, 0) + ' e ' + fmtR(proj.max, 0) + ')'"/>
        </svg>
        <small class="cf-mut">Entre {{ fmtR(proj.min, 0) }} e {{ fmtR(proj.max, 0) }} · conta as fixas pendentes, as faturas que vencem no mês e o seu ritmo de gastos.</small>
      </section>

      <section class="cf-card">
        <div class="cf-tl"><span class="tj-et">ÚLTIMOS LANÇAMENTOS</span><button class="cf-link" @click="irAba('lanc')">ver todos ›</button></div>
        <p v-if="!recentes.length" class="cf-mut">Nenhum lançamento neste mês.</p>
        <button v-for="l in recentes" :key="l.id" class="cf-lanc" @click="verLanc(l)">
          <span class="cf-ic">{{ icone(l) }}</span><span class="cf-vn"><b>{{ l.descricao }}</b><small>{{ dataCurta(l.data) }} · {{ l.sub }}</small></span>
          <b class="cf-v2" :class="ehEntrada(l) ? 'cf-ent' : l.tipo === 'transf' ? 'cf-tr' : 'cf-sai'">{{ ehEntrada(l) ? '+ ' : l.tipo === 'transf' ? '' : '− ' }}{{ fmtR(l.mostra) }}</b>
        </button>
      </section>
    </div>
  </div>`
};
