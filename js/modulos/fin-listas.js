// Finanças > Lançamentos (livro-razão), Categorias (pizza + orçamento) e Metas (caixinhas).
import { ref, reactive, computed, inject, watch } from '../../lib/vue.esm-browser.prod.js';
import { lerNumero } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';
import { tipoDe } from '../servicos/fin-teto.js';
import { trocarTipo } from './fin-2027.js';

const dataLonga = (s) => { const t = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };

export const Lancamentos = {
  components: { Modal },
  setup() {
    const { fin, D, mes, abrirLanc, visao } = inject('fin');
    const ordem = ref(sessionStorage.getItem('finOrdem') || 'data'); watch(ordem, (v) => sessionStorage.setItem('finOrdem', v));
    const filtro = ref('todos'), busca = ref(''), origem = ref(''), cat = ref(sessionStorage.getItem('finFiltroCat') || ''); sessionStorage.removeItem('finFiltroCat');
    const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const opcoesOrigem = computed(() => [...fin.value.todasContas.flatMap((c) => (c.moedas || ['BRL']).map((m) => ({ v: `c:${c.id}:${m}`, t: c.nome + ((c.moedas || []).length > 1 ? (m === 'USD' ? ' · US$' : ' · R$') : '') }))), ...fin.value.todosCartoes.map((k) => ({ v: 'k:' + k.id, t: k.nome + ' (crédito)' }))]);
    const opcoesCat = computed(() => fin.value.categorias.filter((c) => !c.paiId).sort((a, b) => (a.tipo === b.tipo ? a.ordem - b.ordem : a.tipo === 'desp' ? -1 : 1)));
    // efeito de um lançamento na origem filtrada (para o saldo corrente)
    const efeito = (l, o) => {
      if (!o) {
        if (l.tipo !== 'transf') return (l.tipo === 'rec' ? 1 : -1) * (l.valorBRL ?? l.valor);
        if (visao.value !== 'pf') return 0; // retirada PJ → PF conta como entrada no livro pessoal (igual ao balancete)
        const p = (r) => r?.contaId ? fin.value.todasContas.find((c) => c.id === r.contaId)?.pessoa : null;
        return p(l.de) === 'PJ' && p(l.para) === 'PF' ? l.valorPara : p(l.de) === 'PF' && p(l.para) === 'PJ' ? -l.valorDe : 0;
      }
      const [t, id, m] = o.split(':');
      if (t === 'c') {
        if (l.tipo === 'transf') return (l.para?.contaId === id && (l.para.moeda || 'BRL') === m ? l.valorPara : 0) - (l.de?.contaId === id && (l.de.moeda || 'BRL') === m ? l.valorDe : 0);
        return l.contaId === id && !l.cartaoId && (l.moeda || 'BRL') === m ? (l.tipo === 'rec' ? 1 : -1) * l.valor : 0;
      }
      if (l.tipo === 'transf') return l.para?.cartaoId === id ? l.valorPara : 0;
      return l.cartaoId === id ? (l.tipo === 'rec' ? 1 : -1) * l.valor : 0;
    };
    const topo = (id) => fin.value.topo(id), tipoL = (l) => (l.tipo === 'desp' && !l.fixaId ? tipoDe(l, topo) : null); // contas fixas não entram em essencial × supérfluo
    const trocar = (l) => trocarTipo(l, tipoL(l) === 'e' ? 's' : 'e', topo);
    const toca = (l, o) => { if (!o) return true; const [t, id] = o.split(':'); return t === 'c' ? (l.contaId === id && !l.cartaoId) || l.de?.contaId === id || l.para?.contaId === id : l.cartaoId === id || l.para?.cartaoId === id; };
    const ehUSD = computed(() => origem.value.startsWith('c:') && origem.value.endsWith(':USD'));
    const fmt = (v) => (v < 0 ? '−' : '') + (ehUSD.value ? F.fmtU(Math.abs(v)) : F.fmtR(Math.abs(v)));
    const fn = (v) => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const moedaTit = computed(() => ehUSD.value ? 'US$' : 'R$');
    const saldoAnterior = computed(() => {
      const o = origem.value; if (!o.startsWith('c:')) return 0;
      const [, id, m] = o.split(':'); const c = fin.value.todasContas.find((x) => x.id === id); const ini = D.inicio.value?.data || '0000'; const m0 = mes.value + '-01';
      return D.lancs.value.filter((l) => !l.excluido && l.data >= ini && l.data < m0).reduce((a, l) => a + efeito(l, o), c?.saldoInicial?.[m] || 0);
    });
    const linhas = computed(() => {
      const q = norm(busca.value), o = origem.value, ct = cat.value;
      const base = fin.value.lancsMes.filter((l) => (filtro.value === 'todos' || l.tipo === filtro.value || tipoL(l) === filtro.value) && toca(l, o) && (!ct || fin.value.topo(l.categoriaId)?.id === ct) && (!q || norm(l.descricao + ' ' + l.sub + ' ' + (l.obs || '')).includes(q)))
        .slice().sort((a, b) => a.data.localeCompare(b.data) || a.atualizadoEm.localeCompare(b.atualizadoEm));
      let saldo = saldoAnterior.value, ult = null;
      const comSaldo = base.map((l) => { const d = efeito(l, o); saldo += d; return { ...l, d, saldo, ent: d > 0 || (d === 0 && l.tipo === 'rec') }; });
      // ordenação escolhida (o saldo acumulado continua o da ordem por data)
      const val = (l) => Math.abs(l.d) || l.mostra || 0;
      const ord = { data: null, recente: (a, b) => b.data.localeCompare(a.data) || b.atualizadoEm.localeCompare(a.atualizadoEm), maior: (a, b) => val(b) - val(a), menor: (a, b) => val(a) - val(b), az: (a, b) => (a.descricao || '').localeCompare(b.descricao || '', 'pt-BR') }[ordem.value];
      const lista = ord ? comSaldo.slice().sort(ord) : comSaldo;
      return lista.map((l) => { const cab = !ord || ordem.value === 'recente' ? l.data !== ult : true; ult = l.data; return { ...l, cab }; });
    });
    const tot = computed(() => { const e = linhas.value.filter((l) => l.d > 0).reduce((a, l) => a + l.d, 0), s = linhas.value.filter((l) => l.d < 0).reduce((a, l) => a - l.d, 0); return { e, s, dif: e - s, fim: saldoAnterior.value + e - s }; });
    const temFiltro = computed(() => filtro.value !== 'todos' || busca.value || origem.value || cat.value);
    const porData = computed(() => ordem.value === 'data');
    const limpar = () => { filtro.value = 'todos'; busca.value = ''; origem.value = ''; cat.value = ''; };
    const rotSaldo = computed(() => origem.value.startsWith('c:') ? 'Saldo' : origem.value ? 'Fatura' : 'Acumulado');
    // tocar = editar
    const editar = (l) => abrirLanc({ editar: l });
    { const pid = sessionStorage.getItem('finSelLanc'); if (pid) { sessionStorage.removeItem('finSelLanc'); const l = fin.value.lancsMes.find((x) => x.id === pid); if (l) editar(l); } }
    const dc = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
    return { tipoL, trocar, ordem, porData, visao, fn, moedaTit, filtro, busca, origem, cat, opcoesOrigem, opcoesCat, linhas, tot, saldoAnterior, temFiltro, limpar, rotSaldo, editar, dc, fmt, dataLonga };
  },
  template: `
  <div class="pilha lv-lanc">
    <div class="lv-filtros">
      <input v-model="busca" class="campo-busca lv-busca" type="search" placeholder="Buscar descrição…" aria-label="Buscar lançamentos">
      <div class="lv-sels">
        <select v-model="origem" aria-label="Conta ou cartão"><option value="">Todas as contas</option><option v-for="o in opcoesOrigem" :key="o.v" :value="o.v">{{ o.t }}</option></select>
        <select v-model="ordem" aria-label="Ordenar"><option value="data">Ordem: data (razão)</option><option value="recente">Mais recentes primeiro</option><option value="maior">Maior valor</option><option value="menor">Menor valor</option><option value="az">Nome (A–Z)</option></select>
        <select v-model="cat" aria-label="Categoria"><option value="">Todas as categorias</option><option v-for="c in opcoesCat" :key="c.id" :value="c.id">{{ c.tipo==='rec' ? '↑ ' : '' }}{{ c.nome }}</option></select>
      </div>
      <div class="lv-tipos"><button v-for="[k, n] in [['todos','Todos'],['desp','Despesas'],['rec','Receitas'],['transf','Transferências'],['e','Essencial'],['s','Supérfluo']]" :key="k" :class="{ on: filtro===k }" @click="filtro=k">{{ n }}</button><button v-if="temFiltro" class="lv-limpar" @click="limpar">limpar ✕</button></div>
    </div>
    <section class="lv-pag lv-pag-t">
      <table class="lv-tab lv-razao">
        <thead><tr><th>Data</th><th>Histórico <small class="lv-moeda">em {{ moedaTit }}</small></th><th class="d c-ent">Entrada</th><th class="d c-sai">Saída</th><th class="d c-val">Valor</th><th class="d">{{ rotSaldo }}</th></tr></thead>
        <tbody>
          <tr v-if="origem.startsWith('c:')" class="lv-ant"><td></td><td><i>Saldo anterior</i></td><td class="c-ent"></td><td class="c-sai"></td><td class="c-val"></td><td class="d num">{{ fn(saldoAnterior) }}</td></tr>
          <tr v-if="!linhas.length"><td colspan="6" class="suave lv-vazio">{{ temFiltro ? 'Nada encontrado com esses filtros.' : 'Nenhum lançamento neste mês.' }}</td></tr>
          <tr v-for="l in linhas" :key="l.id" :class="{ novo: l.cab, tr: l.tipo==='transf' }" @click="editar(l)">
            <td class="num">{{ l.cab ? dc(l.data) : '' }}</td>
            <td><span class="lv-h">{{ l.descricao }}</span><small>{{ l.sub }}{{ l.moedaTxt ? ' · ' + l.moedaTxt : '' }}</small><button v-if="tipoL(l)" class="t7-tag" :class="tipoL(l)" :aria-label="'Trocar o tipo de ' + l.descricao" @click.stop="trocar(l)">{{ tipoL(l) === 'e' ? 'essencial' : 'supérfluo' }}</button><small v-if="l.obs" class="lv-obs">“{{ l.obs }}”</small></td>
            <td class="d num c-ent lv-ent">{{ l.d > 0 ? fn(l.d) : (l.d === 0 && l.tipo==='rec' ? fn(l.mostra) : '') }}</td>
            <td class="d num c-sai" :class="l.d === 0 ? 'lv-tr' : 'lv-sai'">{{ l.d < 0 ? fn(-l.d) : (l.d === 0 && l.tipo!=='rec' ? '⇄ ' + fn(l.mostra) : '') }}</td>
            <td class="d num c-val" :class="l.d > 0 ? 'lv-ent' : l.d < 0 ? 'lv-sai' : 'lv-tr'">{{ l.d > 0 ? '+' : l.d < 0 ? '−' : '⇄' }} {{ fn(Math.abs(l.d || l.mostra)) }}</td>
            <td class="d num lv-sc">{{ porData ? fn(l.saldo) : "" }}</td>
          </tr>
        </tbody>
      </table>
      <div class="lv-rodape">
        <div class="lv-l"><span>Entradas</span><i></i><b class="num lv-ent">{{ fmt(tot.e) }}</b></div>
        <div class="lv-l"><span>Saídas</span><i></i><b class="num lv-sai">− {{ fmt(tot.s) }}</b></div>
        <div class="lv-l lv-total"><span>{{ origem.startsWith('c:') ? 'Saldo a transportar' : 'Diferença' }}</span><i></i><b class="num" :class="{ 'lv-sai': (origem.startsWith('c:') ? tot.fim : tot.dif) < 0 }">{{ fmt(origem.startsWith('c:') ? tot.fim : tot.dif) }}</b></div>
        <small v-if="!origem" class="suave">{{ visao==='pf' ? 'Retiradas da empresa contam como entrada; outras transferências (⇄) não entram na soma.' : 'Transferências (⇄) não entram na soma.' }} Escolha uma conta para ver o saldo real dela.</small>
      </div>
    </section>
  </div>`
};

export const Categorias = {
  components: { Modal },
  setup() {
    const { fin, finDe, mes, irAba } = inject('fin');
    // receitas por categoria (a partir dos lançamentos do mês)
    const recDe = (f) => { const m = {}; for (const l of f.lancsMes) { if (l.tipo !== 'rec') continue; const t = f.topo(l.categoriaId); const k = t?.id || 'sem-r'; m[k] = m[k] || { id: k, nome: t?.nome || 'Sem categoria', hue: t?.hue ?? 160, total: 0, subs: {} }; m[k].total += l.valorBRL ?? l.valor; const c = f.catPor[l.categoriaId]; const sk = c && c.paiId ? c.id : '_'; m[k].subs[sk] = m[k].subs[sk] || { id: sk, nome: c && c.paiId ? c.nome : 'Sem subcategoria', total: 0 }; m[k].subs[sk].total += l.valorBRL ?? l.valor; } return m; };
    const ant = computed(() => [1, 2, 3].map((k) => finDe(F.addMes(mes.value, -k))));
    const mapa = (lista) => Object.fromEntries(lista.map((c) => [c.id, c.total]));
    const comp = (atual, prevs) => { const p1 = prevs[0][atual.id] || 0; const med = prevs.reduce((a, p) => a + (p[atual.id] || 0), 0) / 3; return { var: p1 > 0 ? Math.round((atual.total - p1) / p1 * 100) : null, med }; };
    const desp = computed(() => {
      const prevs = ant.value.map((f) => mapa(f.categoriasV));
      return fin.value.categoriasV.filter((c) => c.total > 0 || c.orcamento > 0 || prevs.some((p) => p[c.id] > 0)).map((c) => ({ ...c, cor: F.tom(c.hue, 0), resta: c.orcamento > 0 ? c.orcamento - c.total : null, ...comp(c, prevs) }));
    });
    const rec = computed(() => {
      const prevs = ant.value.map((f) => Object.fromEntries(Object.values(recDe(f)).map((c) => [c.id, c.total])));
      return Object.values(recDe(fin.value)).sort((a, b) => b.total - a.total).map((c) => ({ ...c, cor: F.tom(c.hue, 0), subs: Object.values(c.subs).map((s, i) => ({ ...s, cor: F.tom(c.hue, i + 1) })), ...comp(c, prevs) }));
    });
    const tot = computed(() => { const g = desp.value.reduce((a, c) => a + c.total, 0), o = desp.value.reduce((a, c) => a + (c.orcamento || 0), 0), m = desp.value.reduce((a, c) => a + c.med, 0); const p1 = ant.value[0].categoriasV.reduce((a, c) => a + c.total, 0); const ro = desp.value.filter((c) => c.orcamento > 0).reduce((a, c) => a + c.resta, 0); return { ro, g, o, m, var: p1 > 0 ? Math.round((g - p1) / p1 * 100) : null, r: rec.value.reduce((a, c) => a + c.total, 0) }; });
    const fatias = computed(() => {
      const R = 54, C = 2 * Math.PI * R; let acc = 0;
      return desp.value.filter((c) => c.total > 0).map((c) => { const frac = c.total / (tot.value.g || 1); const s = { total: c.total, cor: c.cor, dash: `${(frac * C).toFixed(2)} ${(C - frac * C).toFixed(2)}`, off: (-acc * C).toFixed(2), nome: c.nome, pct: Math.round(frac * 100) }; acc += frac; return s; });
    });
    const top3 = computed(() => fatias.value.slice(0, 3));
    const aberta = ref('');
    const orc = reactive({ cat: null, valor: '' });
    async function salvarOrc() {
      const v = orc.valor.trim() === '' ? 0 : lerNumero(orc.valor);
      if (!(v >= 0)) return avisar('Valor inválido');
      await F.salvar.categoria({ id: orc.cat.id, orcamento: v }); orc.cat = null;
    }
    const verLanc = (c) => { if (c.id === 'sem' || c.id === 'sem-r') return avisar('Use a busca em Lançamentos'); sessionStorage.setItem('finFiltroCat', c.id); irAba('lanc'); };
    const fn = (v) => Math.round(v).toLocaleString('pt-BR');
    return { desp, rec, tot, fatias, top3, aberta, orc, salvarOrc, verLanc, fn, fmtR: F.fmtR };
  },
  template: `
  <div class="lv-cats">
    <div class="lv-col lv-cats-esq">
    <section v-if="tot.g > 0" class="lv-pag lv-rosca">
      <svg viewBox="0 0 140 140" class="lv-pizza" role="img" aria-label="Gastos por categoria">
        <circle cx="70" cy="70" r="54" fill="none" stroke="#2A1A1E" stroke-width="18"/>
        <circle v-for="s in fatias" :key="s.nome" cx="70" cy="70" r="54" fill="none" :stroke="s.cor" stroke-width="18" :stroke-dasharray="s.dash" :stroke-dashoffset="s.off" transform="rotate(-90 70 70)" class="fatia" :data-tip="s.nome + ': ' + fmtR(s.total) + ' (' + s.pct + '%)'"></circle>
        <text x="70" y="64" text-anchor="middle" class="lv-pz-r">gastos</text>
        <text x="70" y="82" text-anchor="middle" class="lv-pz-v">{{ fmtR(tot.g, 0) }}</text>
      </svg>
      <div class="lv-top">
        <h3 class="lv-tit">Onde mais gastou</h3>
        <div v-for="(s, i) in top3" :key="s.nome" class="lv-l"><span><b class="lv-rank">{{ i + 1 }}º</b> <i class="lv-pt" :style="{ background: s.cor }"></i>{{ s.nome }}</span><i></i><b class="num">{{ s.pct }}%</b></div>
        <small v-if="tot.var != null" class="suave">Total {{ tot.var > 0 ? '▲' : '▼' }} {{ Math.abs(tot.var) }}% vs mês anterior · média 3 meses {{ fmtR(tot.m, 0) }}</small>
      </div>
    </section>

    <section class="lv-pag lv-pag-t lv-rec">
      <h3 class="lv-tit">Receitas por categoria</h3>
      <p v-if="!rec.length" class="suave pequeno">Nenhuma receita neste mês.</p>
      <table v-else class="lv-tab lv-ctab">
        <thead><tr><th>Categoria</th><th class="d">Recebido</th><th class="d">vs ant.</th><th class="d c-pc">Méd. 3m</th></tr></thead>
        <tbody>
          <template v-for="c in rec" :key="c.id">
            <tr class="lv-cat" :class="{ on: aberta===c.id }" @click="aberta = aberta===c.id ? '' : c.id"><td><span class="lv-cn"><i class="lv-pt" :style="{ background: c.cor }"></i>{{ c.nome }}</span><small class="lv-mob">méd. {{ fn(c.med) }}</small></td><td class="d num lv-ent">{{ fn(c.total) }}</td><td class="d num" :class="c.var == null ? 'lv-fraco' : c.var >= 0 ? 'lv-ent' : 'lv-sai'">{{ c.var == null ? '—' : (c.var > 0 ? '▲' : c.var < 0 ? '▼' : '=') + Math.abs(c.var) + '%' }}</td><td class="d num c-pc lv-fraco">{{ fn(c.med) }}</td></tr>
            <template v-if="aberta===c.id">
              <tr v-for="s in c.subs" :key="s.id" class="lv-subl"><td><span class="lv-cn"><i class="lv-pt" :style="{ background: s.cor }"></i>{{ s.nome }}</span></td><td class="d num">{{ fn(s.total) }}</td><td></td><td class="c-pc"></td></tr>
              <tr class="lv-acoes-l"><td colspan="4"><button class="lv-btn-p" @click="verLanc(c)">ver lançamentos ›</button></td></tr>
            </template>
          </template>
        </tbody>
        <tfoot><tr><td>Total</td><td class="d num lv-ent">{{ fn(tot.r) }}</td><td></td><td class="c-pc"></td></tr></tfoot>
      </table>
    </section>

    </div>
    <section class="lv-pag lv-pag-t lv-desp">
      <h3 class="lv-tit">Despesas por categoria</h3>
      <p v-if="!desp.length" class="suave pequeno">Sem gastos neste mês.</p>
      <table v-else class="lv-tab lv-ctab">
        <thead><tr><th>Categoria</th><th class="d">Gasto</th><th class="d c-pc">Orçam.</th><th class="d">Resta</th><th class="d c-pc">vs ant.</th><th class="d c-pc">Méd. 3m</th></tr></thead>
        <tbody>
          <template v-for="c in desp" :key="c.id">
            <tr class="lv-cat" :class="{ on: aberta===c.id }" @click="aberta = aberta===c.id ? '' : c.id">
              <td><span class="lv-cn"><i class="lv-pt" :style="{ background: c.cor }"></i>{{ c.nome }}</span><span v-if="c.orcamento" class="lv-uso"><i :class="{ medio: c.pct >= 80 && c.pct < 100, alto: c.pct >= 100 }" :style="{ width: Math.min(100, c.pct) + '%', background: c.pct < 80 ? c.cor : '' }"></i></span>
                <small class="lv-mob">{{ c.orcamento ? 'de ' + fn(c.orcamento) : 'sem orçamento' }}<template v-if="c.var != null"> · {{ c.var > 0 ? '▲' : '▼' }}{{ Math.abs(c.var) }}%</template> · méd. {{ fn(c.med) }}</small></td>
              <td class="d num">{{ fn(c.total) }}</td>
              <td class="d num c-pc lv-fraco">{{ c.orcamento ? fn(c.orcamento) : '—' }}</td>
              <td class="d num" :class="c.resta == null ? 'lv-fraco' : c.resta < 0 ? 'lv-sai' : c.pct >= 80 ? 'lv-med' : 'lv-ent'">{{ c.resta == null ? '—' : (c.resta < 0 ? '−' : '') + fn(Math.abs(c.resta)) }}</td>
              <td class="d num c-pc" :class="c.var == null ? 'lv-fraco' : c.var > 0 ? 'lv-sai' : 'lv-ent'">{{ c.var == null ? '—' : (c.var > 0 ? '▲' : c.var < 0 ? '▼' : '=') + Math.abs(c.var) + '%' }}</td>
              <td class="d num c-pc lv-fraco">{{ fn(c.med) }}</td>
            </tr>
            <template v-if="aberta===c.id">
              <tr v-for="s in c.subs" :key="s.id" class="lv-subl"><td><span class="lv-cn"><i class="lv-pt" :style="{ background: s.cor }"></i>{{ s.nome }}</span></td><td class="d num">{{ fn(s.total) }}</td><td class="c-pc"></td><td></td><td class="c-pc"></td><td class="c-pc"></td></tr>
              <tr class="lv-acoes-l"><td colspan="6"><button class="lv-btn-p" @click="verLanc(c)">ver lançamentos ›</button> <button v-if="c.id!=='sem'" class="lv-btn-p" @click="orc.cat=c; orc.valor=c.orcamento ? String(c.orcamento).replace('.', ',') : ''">{{ c.orcamento ? 'alterar orçamento' : 'definir orçamento' }}</button></td></tr>
            </template>
          </template>
        </tbody>
        <tfoot><tr><td>Total</td><td class="d num">{{ fn(tot.g) }}</td><td class="d num c-pc">{{ tot.o ? fn(tot.o) : '—' }}</td><td class="d num" :class="tot.o && tot.ro < 0 ? 'lv-sai' : ''">{{ tot.o ? (tot.ro < 0 ? '−' : '') + fn(Math.abs(tot.ro)) : '—' }}</td><td class="d num c-pc">{{ tot.var == null ? '—' : (tot.var > 0 ? '▲' : tot.var < 0 ? '▼' : '=') + Math.abs(tot.var) + '%' }}</td><td class="d num c-pc">{{ fn(tot.m) }}</td></tr></tfoot>
      </table>
      <small class="suave">Valores em R$. “Resta” soma só as categorias com orçamento. Toque numa categoria para ver as subcategorias, os lançamentos e o orçamento. Aviso em 80% (amarelo) e 100% (vermelho).</small>
    </section>

    <Modal v-if="orc.cat" :titulo="'Orçamento mensal · ' + orc.cat.nome" @fechar="orc.cat=null">
      <label class="campo">Valor por mês (R$) — vazio = sem orçamento <input v-model="orc.valor" inputmode="decimal" autofocus @keyup.enter="salvarOrc"></label>
      <p class="dica">Média dos últimos 3 meses: {{ fmtR(orc.cat.med || 0, 0) }}. Aviso em 80% (amarelo) e 100% (vermelho).</p>
      <div class="acoes"><button class="btn" @click="orc.cat=null">Cancelar</button><button class="btn primario" @click="salvarOrc">Salvar</button></div>
    </Modal>
  </div>`
};

export const Metas = {
  components: { Modal },
  setup() {
    const { fin, D } = inject('fin');
    const metas = computed(() => fin.value.metas);
    const ini = computed(() => D.inicio.value?.data || '0000');
    const ehRend = (l) => l.rend || /^rendimento/i.test(l.descricao || '');
    const movs = (x) => (D.lancs.value || []).filter((l) => !l.excluido && l.data >= ini.value && ((l.tipo === 'transf' && (l.de?.caixinhaId === x.id || l.para?.caixinhaId === x.id)) || (l.tipo !== 'transf' && l.caixinhaId === x.id)))
      .sort((a, b) => a.data.localeCompare(b.data) || (a.atualizadoEm || '').localeCompare(b.atualizadoEm || ''))
      .map((l) => (l.tipo !== 'transf' ? { id: l.id, data: l.data, desc: l.descricao, rend: l.tipo === 'rec', d: (l.tipo === 'rec' ? 1 : -1) * (l.valorBRL ?? l.valor) }
        : { id: l.id, data: l.data, desc: l.descricao, rend: ehRend(l), d: l.para?.caixinhaId === x.id ? l.valorPara : -l.valorDe }));
    const cxInfo = computed(() => Object.fromEntries(fin.value.contas.flatMap((c) => c.caixinhas).map((c) => [c.id, c])));
    const mesAtual = computed(() => hojeStr().slice(0, 7));
    const fichas = computed(() => metas.value.map((x) => {
      const ms = movs(x); let s = x.saldoInicial || 0; const ext = ms.map((m) => { s += m.d; return { ...m, saldo: s }; });
      const rendMes = ms.filter((m) => m.rend && m.data.slice(0, 7) === mesAtual.value).reduce((a, m) => a + m.d, 0);
      const rendTot = ms.filter((m) => m.rend).reduce((a, m) => a + m.d, 0);
      // evolução: saldo no fim de cada um dos últimos 6 meses
      const evo = [5, 4, 3, 2, 1, 0].map((k) => { const m = F.addMes(mesAtual.value, -k); const fim = ms.filter((y) => y.data.slice(0, 7) <= m).reduce((a, y) => a + y.d, x.saldoInicial || 0); return { m, v: fim, rot: F.nomeMes(m).slice(0, 3) }; });
      const vs = evo.map((e) => e.v), lo = Math.min(...vs), hi = Math.max(...vs), pad = Math.max(1, (hi - lo) * 0.15 || hi * 0.1 || 1), mn = Math.max(0, lo - pad), mx = hi + pad;
      evo.forEach((e, i) => { e.x = 14 + i * 60; e.y = +(66 - (e.v - mn) / (mx - mn) * 52).toFixed(1); });
      const pts = evo.map((e) => `${e.x},${e.y}`).join(' ');
      const area = `M${evo[0].x},70 L${pts.replace(/ /g, ' L')} L${evo[5].x},70 Z`;
      // prazo
      let porMes = null, mesesPrazo = null, atrasado = false;
      if (x.prazo && x.meta > x.saldo) { const [ay, am] = mesAtual.value.split('-').map(Number), [py, pm] = x.prazo.split('-').map(Number); mesesPrazo = (py - ay) * 12 + (pm - am); if (mesesPrazo <= 0) atrasado = true; else porMes = (x.meta - x.saldo) / mesesPrazo; }
      const prev = x.mesesFalta ? F.nomeMes(F.addMes(mesAtual.value, x.mesesFalta)) : null;
      const ci = cxInfo.value[x.id] || {};
      return { ...x, rendEst: ci.rendEst || 0, rendDesde: ci.rendDesde, cdiPct: x.cdiPct, ext: ext.slice(-12).reverse(), nExt: ext.length, rendMes, rendTot, evo, pts, area, porMes, mesesPrazo, atrasado, prev, falta: x.meta ? Math.max(0, x.meta - x.saldo) : 0 };
    }));
    const tot = computed(() => { const g = fichas.value.reduce((a, x) => a + (x.saldo || 0), 0), m = fichas.value.reduce((a, x) => a + (x.meta || 0), 0); return { g, m, pct: m ? Math.round(fichas.value.filter((x) => x.meta).reduce((a, x) => a + Math.min(x.saldo, x.meta), 0) / m * 100) : null, rend: fichas.value.reduce((a, x) => a + x.rendMes, 0) }; });
    const aberta = ref('');
    const fd = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
    const contasCx = computed(() => fin.value.contas);
    const ed = reactive({ aberto: false, id: null, nome: '', contaId: '', meta: '', inicial: '', prazo: '', cdi: '' });
    const abrir = (x) => Object.assign(ed, { cdi: x?.cdiPct ? String(x.cdiPct).replace('.', ',') : '', aberto: true, id: x?.id || null, nome: x?.nome || '', contaId: x?.contaId || contasCx.value[0]?.id || '', meta: x?.meta ? String(x.meta).replace('.', ',') : '', inicial: x ? String(x.saldoInicial || 0).replace('.', ',') : '0', prazo: x?.prazo || '' });
    async function salvar() {
      if (!ed.nome.trim() || !ed.contaId) return avisar('Informe nome e conta');
      const meta = ed.meta.trim() ? lerNumero(ed.meta) : 0, inicial = ed.inicial.trim() ? lerNumero(ed.inicial) : 0;
      if (!(meta >= 0) || !(inicial >= 0)) return avisar('Valores inválidos');
      await F.salvar.caixinha({ id: ed.id || undefined, nome: ed.nome.trim(), contaId: ed.contaId, meta, saldoInicial: inicial, prazo: ed.prazo || null, cdiPct: ed.cdi.trim() ? lerNumero(ed.cdi) : null }); ed.aberto = false;
    }
    async function excluir() { if (await confirmar({ titulo: 'Excluir caixinha', texto: `Excluir “${ed.nome}”? Os movimentos já lançados continuam no histórico.`, ok: 'Excluir', perigo: true })) { await F.excluir('fCaixinhas', ed.id); ed.aberto = false; } }
    const mov = reactive({ x: null, tipo: 'guardar', valor: '', data: '' });
    const abrirMov = (x, tipo) => Object.assign(mov, { x, tipo, valor: '', data: hojeStr() });
    async function movimentar() {
      const v = lerNumero(mov.valor); if (!(v > 0)) return avisar('Informe o valor');
      if (!mov.data) return avisar('Informe a data');
      const x = mov.x, conta = { contaId: x.contaId, moeda: 'BRL' }, cx = { caixinhaId: x.id };
      if (mov.tipo === 'rend') await F.lancar({ tipo: 'rec', data: mov.data, descricao: 'Rendimento ' + x.nome, valor: v, categoriaId: 'rendimentos--0', contaId: x.contaId, caixinhaId: x.id }); // entra direto na caixinha
      else await F.transferir({ data: mov.data, descricao: (mov.tipo === 'guardar' ? 'Guardar em ' : 'Resgatar de ') + x.nome, de: mov.tipo === 'guardar' ? conta : cx, para: mov.tipo === 'guardar' ? cx : conta, valorDe: v });
      mov.x = null; avisar('Feito');
    }
    const fn = (v) => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return { fichas, tot, aberta, fd, contasCx, ed, abrir, salvar, excluir, mov, abrirMov, movimentar, fn, fmtR: F.fmtR, nomeMes: F.nomeMes };
  },
  template: `
  <div class="lv-cx">
    <section v-if="fichas.length" class="lv-pag lv-cx-topo">
      <h3 class="lv-tit">Balancete das caixinhas</h3>
      <div class="lv-l"><span>Total guardado</span><i></i><b class="num">{{ fmtR(tot.g) }}</b></div>
      <div v-if="tot.m" class="lv-l"><span>Soma das metas</span><i></i><b class="num">{{ fmtR(tot.m) }}</b></div>
      <div v-if="tot.rend" class="lv-l"><span>Rendimentos no mês</span><i></i><b class="num lv-ent">+ {{ fmtR(tot.rend) }}</b></div>
      <div v-if="fichas.some(f => f.rendEst > 0)" class="lv-l"><span>Rendendo (estimado, ainda não creditado)</span><i></i><b class="num lv-ent">≈ + {{ fmtR(fichas.reduce((a, f) => a + (f.rendEst || 0), 0)) }}</b></div>
      <div v-if="tot.pct != null" class="lv-l lv-total"><span>Metas alcançadas</span><i></i><b class="num">{{ tot.pct }}%</b></div>
    </section>
    <p v-if="!fichas.length" class="vazio">Nenhuma caixinha nesta visão. Crie uma para cada caixinha do Nubank ou cofrinho do Mercado Pago.</p>

    <section v-for="x in fichas" :key="x.id" class="lv-pag lv-ficha">
      <div class="lv-ficha-cab">
        <div><h3 class="lv-ficha-n">{{ x.nome }}</h3><small class="suave">{{ x.conta }}{{ x.prazo ? ' · prazo ' + nomeMes(x.prazo) : '' }}</small></div>
        <button class="lv-link" @click="abrir(x)">editar</button>
      </div>
      <div class="lv-ficha-saldo"><b class="num">{{ fmtR(x.saldo) }}</b><small v-if="x.meta" class="suave">de {{ fmtR(x.meta, 0) }} · {{ x.pct }}%</small><small v-else class="suave">sem meta</small></div>
      <div v-if="x.meta" class="lv-barra lv-barra-g"><i :style="{ width: x.pct + '%' }"></i></div>
      <div class="lv-ficha-info">
        <span v-if="x.meta && x.falta > 0">Faltam <b>{{ fmtR(x.falta, 0) }}</b></span><span v-else-if="x.meta" class="lv-ent">Meta alcançada ✓</span>
        <span v-if="x.porMes">Guardar <b>{{ fmtR(x.porMes, 0) }}/mês</b> por {{ x.mesesPrazo }} {{ x.mesesPrazo === 1 ? 'mês' : 'meses' }} para chegar no prazo</span>
        <span v-else-if="x.atrasado" class="lv-med">Prazo vencido</span>
        <span v-if="x.prev && x.falta > 0">No ritmo atual: <b>{{ x.prev }}</b></span>
        <span v-if="x.cdiPct">Rende <b>{{ String(x.cdiPct).replace('.', ',') }}% do CDI</b>{{ x.rendEst > 0 ? ' · ≈ +' + fmtR(x.rendEst) + ' desde ' + fd(x.rendDesde) : '' }}</span>
        <span v-if="x.rendTot > 0">Rendeu <b class="lv-ent">{{ fmtR(x.rendTot) }}</b>{{ x.rendMes > 0 ? ' (' + fmtR(x.rendMes) + ' no mês)' : '' }}</span>
      </div>
      <svg class="lv-evo" viewBox="0 0 330 92" role="img" :aria-label="'Evolução de ' + x.nome">
        <path :d="x.area" fill="#C9566E" opacity=".14"/>
        <polyline :points="x.pts" fill="none" stroke="#C9566E" stroke-width="2"/>
        <g v-for="(e, i) in x.evo" :key="e.m"><circle :cx="e.x" :cy="e.y" r="3.5" fill="#E3BF6A"/><circle :cx="e.x" :cy="e.y" r="12" class="hit" :data-tip="nomeMes(e.m) + ': ' + fmtR(e.v, 0)"/><text :x="e.x" y="88" text-anchor="middle" class="lv-evo-t">{{ e.rot }}</text></g>
        <text :x="x.evo[5].x" :y="Math.max(10, x.evo[5].y - 8)" text-anchor="end" class="lv-evo-v">{{ fmtR(x.evo[5].v, 0) }}</text>
      </svg>
      <div class="lv-ficha-acoes"><button class="lv-btn-p" @click="abrirMov(x, 'guardar')">+ Guardar</button><button class="lv-btn-p" @click="abrirMov(x, 'resgatar')">− Resgatar</button><button class="lv-btn-p" @click="abrirMov(x, 'rend')">↗ Rendimento</button>
        <button class="lv-link lv-ext-bt" @click="aberta = aberta===x.id ? '' : x.id">{{ aberta===x.id ? 'fechar extrato' : 'extrato ›' }}</button></div>
      <table v-if="aberta===x.id" class="lv-tab lv-razao lv-cxt">
        <thead><tr><th>Data</th><th>Histórico</th><th class="d c-ent">Guardou</th><th class="d c-sai">Resgatou</th><th class="d c-val">Valor</th><th class="d">Saldo</th></tr></thead>
        <tbody>
          <tr v-if="!x.ext.length"><td colspan="6" class="suave lv-vazio">Sem movimentos registrados no app.</td></tr>
          <tr v-for="m in x.ext" :key="m.id"><td class="num">{{ fd(m.data) }}</td><td><span class="lv-h">{{ m.desc }}</span><small v-if="m.rend" class="lv-ent">rendimento</small></td>
            <td class="d num c-ent lv-ent">{{ m.d > 0 ? fn(m.d) : '' }}</td><td class="d num c-sai lv-sai">{{ m.d < 0 ? fn(-m.d) : '' }}</td><td class="d num c-val" :class="m.d > 0 ? 'lv-ent' : 'lv-sai'">{{ m.d > 0 ? '+' : '−' }} {{ fn(Math.abs(m.d)) }}</td><td class="d num lv-sc">{{ fn(m.saldo) }}</td></tr>
        </tbody>
      </table>
      <small v-if="aberta===x.id && x.nExt > 12" class="suave">Mostrando os 12 movimentos mais recentes de {{ x.nExt }}.</small>
    </section>

    <button class="btn-tracejado lv-nova" @click="abrir(null)">+ Nova caixinha</button>

    <Modal v-if="ed.aberto" :titulo="ed.id ? 'Editar caixinha' : 'Nova caixinha'" @fechar="ed.aberto=false">
      <label class="campo">Nome <input v-model="ed.nome" autofocus></label>
      <label class="campo">Conta <select v-model="ed.contaId"><option v-for="c in contasCx" :key="c.id" :value="c.id">{{ c.nome }}</option></select></label>
      <div class="grade-2"><label class="campo">Meta (R$, opcional) <input v-model="ed.meta" inputmode="decimal"></label><label class="campo">Prazo (opcional) <input type="month" v-model="ed.prazo"></label></div>
      <div class="grade-2"><label class="campo">Saldo inicial <input v-model="ed.inicial" inputmode="decimal"></label><label class="campo">Rende % do CDI <input v-model="ed.cdi" inputmode="decimal" placeholder="Ex.: 100"></label></div>
      <p class="dica ajuda">Com o % do CDI, o app estima quanto a caixinha está rendendo (CDI diário do Banco Central). O valor real entra quando o rendimento vier do banco.</p>
      <div class="acoes"><button v-if="ed.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
    <Modal v-if="mov.x" :titulo="({ guardar: 'Guardar em ', resgatar: 'Resgatar de ', rend: 'Rendimento de ' })[mov.tipo] + mov.x.nome" @fechar="mov.x=null">
      <div class="grade-2"><label class="campo">Valor (R$) <input v-model="mov.valor" inputmode="decimal" autofocus @keyup.enter="movimentar"></label><label class="campo">Data <input type="date" v-model="mov.data"></label></div>
      <p class="dica">{{ mov.tipo==='rend' ? 'Entra como receita (Rendimentos) direto na caixinha — não passa pelo saldo da conta.' : 'Movimento entre a conta e a caixinha — não é gasto nem receita.' }}</p>
      <div class="acoes"><button class="btn" @click="mov.x=null">Cancelar</button><button class="btn primario" @click="movimentar">Confirmar</button></div>
    </Modal>
  </div>`
};
