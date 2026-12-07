// Finanças > Resumo: ampulheta + saldo, contas (cartões), cartões de crédito, vencimentos, projeção.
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
    return { verLanc, recentes, ehEntrada, irAba, f, areia, rotSaldo, rotEntradas, dataCurta, estiloConta, proj, pagar, pagarFatura, abrirConfig, fmtR: F.fmtR, fmtU: F.fmtU, visao };
  },
  template: `
  <div class="lv-res">
    <div class="lv-col">
      <section class="lv-pag lv-saldo">
        <svg class="lv-amp" viewBox="0 0 86 120" role="img" :aria-label="Math.round(f.resta*100) + '% do que entrou ainda resta'">
          <rect x="10" y="2" width="66" height="6" rx="3" fill="#E3BF6A"/><rect x="10" y="112" width="66" height="6" rx="3" fill="#E3BF6A"/>
          <path d="M16 10h54c0 22-18 32-24 50 6 18 24 28 24 50H16c0-22 18-32 24-50-6-18-24-28-24-50z" fill="none" stroke="#E3BF6A" stroke-width="2.5"/>
          <polygon :points="areia.cima" fill="#C9566E" opacity=".55"/><polygon :points="areia.baixo" fill="#C9566E"/>
        </svg>
        <div class="lv-saldo-t">
          <small class="lv-rot">{{ rotSaldo }}</small>
          <b class="lv-saldo-v">{{ fmtR(f.saldoTotal, 0) }}</b>
          <div class="lv-duas"><span :style="{ width: Math.round(f.resta * 100) + '%' }"></span><em :style="{ left: f.pctMes + '%' }"></em></div>
          <small class="suave">resta <b>{{ Math.round(f.resta * 100) }}%</b> do que entrou · <b>{{ f.pctMes }}%</b> do mês passou</small>
          <small v-if="f.folego != null" class="lv-folego">Fôlego ≈ {{ f.folego.toFixed(1).replace('.', ',') }} meses no ritmo atual</small>
          <small v-else class="suave">Fôlego aparece após o primeiro mês de lançamentos</small>
        </div>
      </section>

      <section class="lv-pag lv-onde">
        <h3 class="lv-tit">Onde está o dinheiro</h3>
        <div class="lv-onde-barra" v-if="f.saldoTotal > 0"><i class="d" :style="{ width: Math.max(0, f.disponivel) / f.saldoTotal * 100 + '%' }"></i><i class="c" :style="{ width: Math.max(0, f.emCaixinhas) / f.saldoTotal * 100 + '%' }"></i></div>
        <div class="lv-l"><span><em class="lv-pt d"></em>Disponível nas contas</span><i></i><b class="num">{{ fmtR(f.disponivel) }}</b></div>
        <div class="lv-l"><span><em class="lv-pt c"></em>Guardado em caixinhas</span><i></i><b class="num">{{ fmtR(f.emCaixinhas) }}</b></div>
        <div v-if="f.rendMesTotal || f.rendEstTotal" class="lv-l lv-sub"><span>rendimentos: {{ fmtR(f.rendMesTotal) }} no mês{{ f.rendEstTotal ? ' · ≈ +' + fmtR(f.rendEstTotal) + ' rendendo' : '' }}</span><i></i><b></b></div>
        <template v-if="f.compromissos && (f.compromissos.faturas || f.compromissos.fixas)">
          <div class="lv-l lv-sub"><span>− faturas a pagar até o fim do mês</span><i></i><b class="num lv-sai">{{ fmtR(f.compromissos.faturas) }}</b></div>
          <div v-if="f.compromissos.fixas" class="lv-l lv-sub"><span>{{ f.compromissos.fixas > 0 ? '− contas fixas ainda a pagar' : '+ fixas a receber' }}</span><i></i><b class="num" :class="f.compromissos.fixas > 0 ? 'lv-sai' : 'lv-ent'">{{ fmtR(Math.abs(f.compromissos.fixas)) }}</b></div>
          <div class="lv-l lv-total"><span>Livre para usar no mês</span><i></i><b class="num" :class="f.disponivel - f.compromissos.faturas - f.compromissos.fixas < 0 ? 'lv-sai' : ''">{{ fmtR(f.disponivel - f.compromissos.faturas - f.compromissos.fixas) }}</b></div>
        </template>
      </section>

      <section class="lv-pag">
        <h3 class="lv-tit">Balancete do mês</h3>
        <div class="lv-l"><span>{{ rotEntradas }}</span><i></i><b class="num lv-ent">{{ fmtR(f.entradas, 2) }}</b></div>
        <div class="lv-l"><span>Despesas</span><i></i><b class="num lv-sai">− {{ fmtR(f.despesas, 2) }}</b></div>
        <div class="lv-l lv-total"><span>{{ visao==='pj' ? 'Distribuído a você' : 'Sobra do mês' }}</span><i></i><b class="num">{{ fmtR(visao==='pj' ? f.retiradas : f.resultado, 2) }}</b></div>
      </section>

      <section class="lv-pag">
        <div class="lv-tit-l"><h3 class="lv-tit">Contas</h3><button class="lv-link" @click="abrirConfig">+ conta</button></div>
        <template v-for="c in f.contas" :key="c.id">
          <div class="lv-l"><span>{{ c.nome }} <em class="lv-etq">{{ c.pessoa }}</em></span><i></i><b class="num">{{ fmtR(c.brl) }}</b></div>
          <div v-if="(c.moedas || []).includes('USD')" class="lv-l lv-sub"><span>em dólar ({{ fmtU(c.usd) }})</span><i></i><b class="num">≈ {{ fmtR(c.usd * f.cot) }}</b></div>
          <div v-for="x in c.caixinhas" :key="x.id" class="lv-l lv-sub"><span>▣ {{ x.nome }}<small v-if="x.cdiPct" class="suave"> · {{ String(x.cdiPct).replace('.', ',') }}% CDI{{ x.rendEst > 0 ? ' · ≈ +' + fmtR(x.rendEst) : '' }}</small></span><i></i><b class="num">{{ fmtR(x.saldo) }}</b></div>
        </template>
        <template v-if="f.cartoes.length">
          <h3 class="lv-tit lv-tit2">Cartões de crédito</h3>
          <div v-for="k in f.cartoes" :key="k.id" class="lv-cartao">
            <template v-if="k.configurado">
              <div class="lv-l"><span>{{ k.nome }} <em class="lv-etq">vence {{ dataCurta(k.vencAberta) }}</em></span><i></i><b class="num">{{ fmtR(k.faturaAberta) }}</b></div>
              <div class="lv-lim"><span class="lv-barra"><i :class="{ alto: k.pct >= 80, medio: k.pct >= 60 && k.pct < 80 }" :style="{ width: Math.min(100, k.pct || 0) + '%' }"></i></span><small class="suave">{{ k.pct != null ? k.pct + '% do limite' : 'sem limite' }}</small><button class="lv-btn-p" @click="pagarFatura(k)">Pagar</button></div>
              <small v-if="k.anteriorPendente > 0" class="lv-alerta">Fatura anterior em aberto: {{ fmtR(k.anteriorPendente) }} · vence {{ dataCurta(k.vencAnterior) }}</small>
            </template>
            <div v-else class="lv-l"><span>{{ k.nome }}</span><i></i><button class="lv-link" @click="abrirConfig">configurar</button></div>
          </div>
        </template>
      </section>
    </div>

    <div class="lv-col">
      <section class="lv-pag">
        <h3 class="lv-tit">Vencimentos e recebimentos</h3>
        <p v-if="!f.fixas.length" class="suave pequeno">Nenhuma conta fixa. Cadastre em Ajustes › Contas fixas.</p>
        <div v-for="x in f.fixas" :key="x.id" class="lv-l lv-venc" :class="{ pago: x.pago && !x.naFatura, atraso: x.atrasada && !x.pago, fat: x.naFatura }">
          <small class="num lv-dia">{{ x.venc.slice(8, 10) }}</small><span>{{ x.nome }}</span><i></i>
          <b class="num" :class="x.tipo==='rec' ? 'lv-ent' : ''">{{ x.moeda==='USD' ? fmtU(x.valor) : fmtR(x.valor, 0) }}</b>
          <small v-if="x.naFatura" class="lv-fat" :title="'Cobrança no cartão: entra na fatura e é paga junto com ela'">💳 {{ x.pago ? '✓ ' : '' }}fatura {{ x.vencFatura ? dataCurta(x.vencFatura) : '' }}</small>
          <template v-else><button v-if="!x.pago" class="lv-btn-p" @click="pagar(x)">{{ x.tipo==='rec' ? 'Receber' : 'Pagar' }}</button><span v-else class="lv-ok">✓</span></template>
        </div>
      </section>

      <section v-if="proj" class="lv-pag">
        <div class="lv-tit-l"><h3 class="lv-tit">Projeção até o fim do mês</h3><b class="num lv-proj">≈ {{ fmtR(proj.fim, 0) }}</b></div>
        <svg class="lv-proj-g" viewBox="0 0 330 96" role="img" aria-label="Projeção do saldo até o fim do mês">
          <line x1="0" y1="88" x2="330" y2="88" stroke="#3D2329"/>
          <path :d="'M' + proj.hoje + ' ' + proj.yHoje + ' L330 ' + proj.yMax + ' L330 ' + proj.yMin + ' Z'" fill="#C9566E" opacity=".15"/>
          <line x1="0" :y1="proj.yHoje" :x2="proj.hoje" :y2="proj.yHoje" stroke="#E8E2D2" stroke-width="2"/>
          <line :x1="proj.hoje" :y1="proj.yHoje" x2="330" :y2="proj.yFim" stroke="#E3BF6A" stroke-width="2" stroke-dasharray="6 5"/>
          <circle :cx="proj.hoje" :cy="proj.yHoje" r="4" fill="#E3BF6A"/>
          <circle :cx="proj.hoje" :cy="proj.yHoje" r="14" class="hit" :data-tip="'Hoje: ' + fmtR(proj.atual, 0)"/>
          <circle cx="322" :cy="proj.yFim" r="14" class="hit" :data-tip="'Fim do mês ≈ ' + fmtR(proj.fim, 0) + ' (entre ' + fmtR(proj.min, 0) + ' e ' + fmtR(proj.max, 0) + ')'"/>
        </svg>
        <small class="suave">Entre {{ fmtR(proj.min, 0) }} e {{ fmtR(proj.max, 0) }}, considerando contas fixas pendentes, faturas de cartão que vencem no mês e o ritmo de gastos.</small>
      </section>

      <section class="lv-pag">
        <div class="lv-tit-l"><h3 class="lv-tit">Últimos lançamentos</h3><button class="lv-link" @click="irAba('lanc')">ver todos ›</button></div>
        <p v-if="!recentes.length" class="suave pequeno">Nenhum lançamento neste mês.</p>
        <table v-else class="lv-tab">
          <thead><tr><th>Data</th><th>Histórico</th><th class="d">Entrada</th><th class="d">Saída</th></tr></thead>
          <tbody><tr v-for="l in recentes" :key="l.id" @click="verLanc(l)">
            <td class="num">{{ dataCurta(l.data) }}</td><td><span class="lv-h">{{ l.descricao }}</span><small>{{ l.sub }}</small></td>
            <td class="d num lv-ent">{{ ehEntrada(l) ? fmtR(l.mostra) : '' }}</td><td class="d num" :class="l.tipo==='transf' ? 'lv-tr' : 'lv-sai'">{{ !ehEntrada(l) ? fmtR(l.mostra) : '' }}</td>
          </tr></tbody>
        </table>
      </section>
    </div>
  </div>`
};
