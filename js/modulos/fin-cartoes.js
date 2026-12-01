// Finanças › Cartões: fatura aberta e próximas, histórico de faturas, gasto por categoria, limite e alertas.
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { avisar } from '../ui.js';
import * as F from '../servicos/fin-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const rotFat = (f) => MES[+f.slice(5, 7) - 1] + '/' + f.slice(2, 4);
const dc = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '—';
const difD = (a, b) => Math.round((new Date(a + 'T12:00') - new Date(b + 'T12:00')) / 864e5);

export default {
  setup() {
    const { fin, D, abrirLanc } = inject('fin');
    const cartoes = computed(() => fin.value.cartoes.filter((k) => !k.excluido));
    const selId = ref(sessionStorage.getItem('finCartao') || '');
    const k = computed(() => cartoes.value.find((x) => x.id === selId.value) || cartoes.value[0] || null);
    const escolher = (id) => { selId.value = id; sessionStorage.setItem('finCartao', id); fatSel.value = ''; };
    const ini = computed(() => D.inicio.value?.data || '0000');
    // lançamentos e pagamentos do cartão, agrupados por fatura
    const faturas = computed(() => {
      if (!k.value) return {};
      const g = {}, add = (f) => (g[f] ||= { fat: f, lancs: [], gasto: 0, pago: 0, pagamentos: [] });
      for (const l of D.lancs.value) {
        if (l.excluido || l.data < ini.value) continue;
        if (l.tipo !== 'transf' && l.cartaoId === k.value.id && l.fatura) { const x = add(l.fatura); x.lancs.push(l); x.gasto += (l.tipo === 'rec' ? -1 : 1) * l.valor; }
        else if (l.tipo === 'transf' && l.para?.cartaoId === k.value.id && l.para.fatura) { const x = add(l.para.fatura); x.pago += l.valorPara; x.pagamentos.push(l); }
      }
      for (const x of Object.values(g)) { x.lancs.sort((a, b) => b.data.localeCompare(a.data)); x.venc = k.value.configurado ? F.vencimentoDe(k.value, x.fat) : null; x.resta = Math.max(0, +(x.gasto - x.pago).toFixed(2)); }
      return g;
    });
    const aberta = computed(() => k.value?.aberta || hojeStr().slice(0, 7));
    const fatSel = ref('');
    const atual = computed(() => fatSel.value || aberta.value);
    const mover = (n) => { fatSel.value = F.addMes(atual.value, n); };
    const irFat = (f) => { fatSel.value = f; };
    const fat = computed(() => faturas.value[atual.value] || { fat: atual.value, lancs: [], gasto: 0, pago: 0, resta: 0, pagamentos: [], venc: k.value?.configurado ? F.vencimentoDe(k.value, atual.value) : null });
    const status = computed(() => {
      const f = fat.value, a = aberta.value;
      if (f.fat > a) return { t: 'futura', c: '' };
      if (f.fat === a) return { t: 'aberta', c: 'ab' };
      if (f.resta <= 0.009) return { t: f.gasto > 0 ? 'paga' : 'sem gastos', c: 'ok' };
      return { t: f.venc && f.venc < hojeStr() ? 'vencida em aberto' : 'fechada · a pagar', c: f.venc && f.venc < hojeStr() ? 'atr' : 'fe' };
    });
    // categoria (topo) na fatura selecionada
    const porCat = computed(() => {
      const m = {};
      for (const l of fat.value.lancs) { if (l.tipo === 'rec') continue; const t = fin.value.topo(l.categoriaId); const kk = t?.id || '_'; m[kk] = m[kk] || { nome: t?.nome || 'Sem categoria', cor: t ? F.tom(t.hue, 0) : '#888', v: 0 }; m[kk].v += l.valor; }
      const tot = Object.values(m).reduce((a, x) => a + x.v, 0) || 1;
      return Object.values(m).sort((a, b) => b.v - a.v).map((x) => ({ ...x, pct: Math.round(x.v / tot * 100) }));
    });
    // próximas faturas (parcelas já lançadas)
    const proximas = computed(() => Object.values(faturas.value).filter((x) => x.fat > aberta.value).sort((a, b) => a.fat.localeCompare(b.fat)).slice(0, 12));
    // histórico: últimas 12 faturas até a aberta
    const hist = computed(() => Array.from({ length: 12 }, (_, i) => { const f = F.addMes(aberta.value, i - 11); const x = faturas.value[f]; return { fat: f, rot: rotFat(f), v: x ? x.gasto : 0, resta: x ? x.resta : 0, ab: f === aberta.value }; }));
    const mxHist = computed(() => Math.max(1, ...hist.value.map((x) => x.v)));
    const alertas = computed(() => {
      const a = [], kk = k.value; if (!kk) return a;
      if (!kk.configurado) { a.push({ n: 'medio', t: 'Configure fechamento e vencimento em Ajustes › Cartões.' }); return a; }
      const fech = `${aberta.value}-${String(kk.fechamento).padStart(2, '0')}`;
      const dF = fech ? difD(fech, hojeStr()) : null;
      if (dF != null && dF >= 0 && dF <= 5) a.push({ n: 'info', t: `Fatura fecha em ${dF === 0 ? 'hoje' : dF + ' dia(s)'} (${dc(fech)}). Compras a partir do fechamento vão para a próxima.` });
      const ant = faturas.value[F.addMes(aberta.value, -1)];
      if (ant && ant.resta > 0) { const dV = ant.venc ? difD(ant.venc, hojeStr()) : null; a.push({ n: dV != null && dV < 0 ? 'alto' : 'medio', t: `Fatura de ${rotFat(ant.fat)}: ${F.fmtR(ant.resta)} ${dV == null ? 'em aberto' : dV < 0 ? 'vencida há ' + -dV + ' dia(s)' : dV === 0 ? 'vence hoje' : 'vence em ' + dV + ' dia(s)'}` }); }
      if (kk.pct != null && kk.pct >= 80) a.push({ n: kk.pct >= 100 ? 'alto' : 'medio', t: `Limite ${kk.pct}% usado (inclui parcelas futuras).` });
      return a;
    });
    function pagar() {
      const f = fat.value; if (!(f.resta > 0)) return avisar('Nada a pagar nesta fatura');
      abrirLanc({ tipo: 'transf', descricao: 'Pagamento fatura ' + k.value.nome, valor: f.resta, deConta: k.value.contaId, paraCartao: k.value.id, fatura: f.fat, data: hojeStr() });
    }
    const editar = (l) => abrirLanc({ editar: l });
    const descCat = (l) => { const c = fin.value.catPor[l.categoriaId]; const t = fin.value.topo(l.categoriaId); return c ? (c.paiId && t ? t.nome + ' › ' + c.nome : c.nome) : 'Sem categoria'; };
    const fn = (v) => (v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return { irFat, cartoes, k, escolher, fat, atual, aberta, mover, status, porCat, proximas, hist, mxHist, alertas, pagar, editar, descCat, rotFat, dc, fn, fmtR: F.fmtR };
  },
  template: `
  <div class="lv-kt">
    <p v-if="!cartoes.length" class="vazio">Nenhum cartão nesta visão. Cadastre em Ajustes › Cartões de crédito.</p>
    <template v-else>
      <div v-if="cartoes.length > 1" class="lv-tipos"><button v-for="c in cartoes" :key="c.id" :class="{ on: k && c.id===k.id }" @click="escolher(c.id)">💳 {{ c.nome }}</button></div>
      <div class="lv-kt-cols">
      <div class="lv-col">
        <section class="lv-pag">
          <div class="lv-tit-l"><h3 class="lv-tit">💳 {{ k.nome }}</h3><small class="suave">{{ k.configurado ? 'fecha dia ' + k.fechamento + ' · vence dia ' + k.vencimento : 'datas não configuradas' }}</small></div>
          <div class="lv-l"><span>Limite</span><i></i><b class="num">{{ k.limite ? fmtR(k.limite, 0) : '—' }}</b></div>
          <div class="lv-l"><span>Usado (com parcelas futuras)</span><i></i><b class="num">{{ fmtR(k.usado) }}</b></div>
          <div class="lv-l lv-total"><span>Disponível</span><i></i><b class="num">{{ k.livre != null ? fmtR(k.livre) : '—' }}</b></div>
          <span v-if="k.limite" class="lv-barra lv-kt-lim"><i :class="{ alto: k.pct >= 80, medio: k.pct >= 60 && k.pct < 80 }" :style="{ width: Math.min(100, k.pct) + '%' }"></i></span>
        </section>
        <div v-if="alertas.length" class="lv-alertas"><div v-for="(a, i) in alertas" :key="i" class="lv-al" :class="a.n"><span class="lv-al-t"><span>{{ a.n==='alto' ? '⚠' : a.n==='medio' ? '!' : 'ℹ' }}</span>{{ a.t }}</span></div></div>
        <section class="lv-pag">
          <h3 class="lv-tit">Faturas — últimos 12 meses</h3>
          <div class="lv-kt-hist"><button v-for="h in hist" :key="h.fat" class="lv-kt-b" :class="{ ab: h.ab, sel: h.fat===atual, pend: h.resta > 0 && !h.ab }" :data-tip="h.rot + ': ' + fmtR(h.v) + (h.resta > 0 && !h.ab ? ' · em aberto ' + fmtR(h.resta) : '')" @click="irFat(h.fat)"><i :style="{ height: Math.max(3, h.v / mxHist * 100) + '%' }"></i><small>{{ h.rot.slice(0, 3) }}</small></button></div>
          <small class="suave">Barra clara = fatura aberta · contorno âmbar = em aberto. Toque para ver a fatura.</small>
        </section>
        <section v-if="proximas.length" class="lv-pag">
          <h3 class="lv-tit">Próximas faturas (parcelas já lançadas)</h3>
          <button v-for="p in proximas" :key="p.fat" class="lv-l lv-btn-lin" @click="irFat(p.fat)"><span>{{ rotFat(p.fat) }} · vence {{ dc(p.venc) }}</span><i></i><b class="num">{{ fmtR(p.gasto) }}</b></button>
        </section>
      </div>
      <div class="lv-col">
        <section class="lv-pag lv-pag-t">
          <div class="lv-folha-cab lv-kt-nav"><button class="lv-seta" aria-label="Fatura anterior" @click="mover(-1)">‹</button><div class="lv-mes"><b>Fatura {{ rotFat(fat.fat) }}</b><small>vence {{ dc(fat.venc) }} · <span class="lv-kt-st" :class="status.c">{{ status.t }}</span></small></div><button class="lv-seta" aria-label="Próxima fatura" @click="mover(1)">›</button></div>
          <div class="lv-l"><span>Total da fatura</span><i></i><b class="num">{{ fmtR(fat.gasto) }}</b></div>
          <div v-if="fat.pago" class="lv-l"><span>Pago</span><i></i><b class="num lv-ent">− {{ fmtR(fat.pago) }}</b></div>
          <div class="lv-l lv-total"><span>A pagar</span><i></i><b class="num">{{ fmtR(fat.resta) }}</b></div>
          <button v-if="fat.resta > 0 && status.t !== 'futura'" class="lv-btn-p lv-kt-pg" @click="pagar">Pagar fatura</button>
          <template v-if="porCat.length">
            <h3 class="lv-tit lv-tit2">Gasto por categoria</h3>
            <div v-for="c in porCat" :key="c.nome" class="lv-kt-cat"><span class="lv-kt-cn"><i class="lv-pt" :style="{ background: c.cor }"></i>{{ c.nome }}</span><span class="lv-barra"><i :style="{ width: c.pct + '%', background: c.cor }"></i></span><b class="num">{{ fmtR(c.v, 0) }}</b></div>
          </template>
          <h3 class="lv-tit lv-tit2">Lançamentos da fatura</h3>
          <p v-if="!fat.lancs.length" class="suave pequeno">Nenhum lançamento nesta fatura.</p>
          <table v-else class="lv-tab lv-kt-tab"><tbody><tr v-for="l in fat.lancs" :key="l.id" @click="editar(l)"><td class="num">{{ dc(l.data) }}</td><td><span class="lv-h">{{ l.descricao }}{{ l.parcela ? ' (' + l.parcela.n + '/' + l.parcela.total + ')' : '' }}</span><small>{{ descCat(l) }}</small><small v-if="l.obs" class="lv-obs">“{{ l.obs }}”</small></td><td class="d num" :class="l.tipo==='rec' ? 'lv-ent' : 'lv-sai'">{{ l.tipo==='rec' ? '−' : '' }}{{ fn(l.valor) }}</td></tr></tbody></table>
          <div v-for="p in fat.pagamentos" :key="p.id" class="lv-l lv-sub"><span>✓ Pagamento {{ dc(p.data) }}</span><i></i><b class="num">{{ fmtR(p.valorPara) }}</b></div>
        </section>
      </div>
      </div>
    </template>
  </div>`
};
