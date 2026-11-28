// Compras › Análise: consumo (R$ estimado pelas baixas × último preço) e gasto (preços registrados na lista), por categoria › subcategoria.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import * as PR from '../servicos/precos-servico.js';
import * as S from '../servicos/estoque-servico.js';
import { confirmar, avisar } from '../ui.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { corCat, emoCat } from './estoque-itemform.js';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const addMes = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const nomeMes = (m) => { const t = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };

export default {
  setup() {
    const cats = vivo(() => db.categorias.filter((c) => !c.excluido).toArray(), []);
    const itens = vivo(() => db.itens.toArray(), []);
    const movs = vivo(() => db.movimentos.toArray(), []);
    const precos = vivo(() => db.precosMercado.toArray(), []);
    const medida = ref(sessionStorage.getItem('cpAnMed') || 'consumo');
    const periodo = ref(sessionStorage.getItem('cpAnPer') || 'mes');
    const mes = ref(hojeStr().slice(0, 7));
    const setMed = (v) => { medida.value = v; sessionStorage.setItem('cpAnMed', v); };
    const setPer = (v) => { periodo.value = v; sessionStorage.setItem('cpAnPer', v); };
    const intervalo = computed(() => { const n = periodo.value === 'mes' ? 1 : periodo.value === '3m' ? 3 : 12; const fim = periodo.value === 'mes' ? mes.value : hojeStr().slice(0, 7); return { ini: addMes(fim, -(n - 1)), fim, n }; });
    const rotPer = computed(() => periodo.value === 'mes' ? nomeMes(mes.value) : `${MESES[+intervalo.value.ini.slice(5, 7) - 1]}/${intervalo.value.ini.slice(2, 4)} – ${MESES[+intervalo.value.fim.slice(5, 7) - 1]}/${intervalo.value.fim.slice(2, 4)}`);
    const noPer = (d) => { const m = String(d || '').slice(0, 7); return m >= intervalo.value.ini && m <= intervalo.value.fim; };
    const itemPor = computed(() => Object.fromEntries(itens.value.map((i) => [i.id, i])));
    // último preço por item (valor por unidade base)
    const ultPreco = computed(() => { const m = {}; for (const r of precos.value.filter((x) => !x.excluido).sort((a, b) => (a.data + a.atualizadoEm).localeCompare(b.data + b.atualizadoEm))) { if (r.itemId) m[r.itemId] = r.valor; } return m; });
    // valores por item no período
    const porItem = computed(() => {
      const v = {}, semPreco = {};
      if (medida.value === 'consumo') {
        for (const m of movs.value) {
          if (m.tipo !== 'baixa' || !noPer(m.data)) continue;
          const it = itemPor.value[m.itemId]; if (!it) continue;
          if (it.consumoDesde && (m.data || '') < it.consumoDesde) continue;
          const q = -m.delta, p = ultPreco.value[it.id];
          if (p == null) { semPreco[it.id] = (semPreco[it.id] || 0) + q; continue; }
          v[it.id] = (v[it.id] || 0) + q / PR.base(it.unidade).fator * p;
        }
      } else {
        for (const r of precos.value) { if (r.excluido || !noPer(r.data)) continue; const id = r.itemId || 'n:' + r.chave; v[id] = (v[id] || 0) + (r.total || 0); }
      }
      return { v, semPreco };
    });
    const tops = computed(() => cats.value.filter((c) => !c.paiId));
    const linhas = computed(() => {
      const g = {};
      for (const [id, val] of Object.entries(porItem.value.v)) {
        const it = itemPor.value[id]; const c = tops.value.find((x) => x.id === it?.categoriaId);
        const k = c?.id || '_sem'; g[k] = g[k] || { c: c || { id: '_sem', nome: 'Sem categoria', emoji: '❔', hue: 220 }, total: 0, subs: {}, itens: {} };
        g[k].total += val;
        const s = it?.subId && cats.value.find((x) => x.id === it.subId);
        const sk = s ? s.id : '_'; g[k].subs[sk] = g[k].subs[sk] || { nome: s ? s.nome : 'sem subcategoria', total: 0 }; g[k].subs[sk].total += val;
        const nome = it?.nome || precos.value.find((r) => 'n:' + r.chave === id)?.nome || '—'; g[k].itens[nome] = (g[k].itens[nome] || 0) + val;
      }
      const tot = Object.values(g).reduce((a, x) => a + x.total, 0) || 1;
      return Object.values(g).sort((a, b) => b.total - a.total).map((x) => ({ ...x, cor: corCat(x.c), pct: Math.round(x.total / tot * 100),
        subs: Object.values(x.subs).sort((a, b) => b.total - a.total), itens: Object.entries(x.itens).sort((a, b) => b[1] - a[1]).slice(0, 5) }));
    });
    const total = computed(() => linhas.value.reduce((a, x) => a + x.total, 0));
    const fatias = computed(() => { const R = 54, C = 2 * Math.PI * R; let acc = 0; return linhas.value.map((x) => { const f = x.total / (total.value || 1); const s = { k: x.c.id, cor: x.cor, dash: `${(f * C).toFixed(2)} ${(C - f * C).toFixed(2)}`, off: (-acc * C).toFixed(2), tip: x.c.nome + ': ' + PR.fmtR(x.total) + ' (' + x.pct + '%)' }; acc += f; return s; }); });
    const semPrecoLista = computed(() => Object.entries(porItem.value.semPreco).map(([id, q]) => ({ id, nome: itemPor.value[id]?.nome || '—', q, u: itemPor.value[id]?.unidade || '' })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    const aberta = ref('');
    async function apagarHist(s0) { if (!(await confirmar({ titulo: 'Apagar histórico de consumo', texto: `Ignorar todo o consumo registrado de “${s0.nome}” até agora (Análise e previsão). O saldo atual do estoque não muda.`, ok: 'Apagar histórico', perigo: true }))) return; await S.zerarHistoricoConsumo(s0.id); avisar('Histórico apagado'); }
    return { apagarHist, medida, periodo, mes, setMed, setPer, rotPer, linhas, total, fatias, semPrecoLista, aberta, addMes, emoCat, fmtR: PR.fmtR, fmtNum };
  },
  template: `
  <div class="cm-an">
    <div class="cm-segs">
      <div class="cm-seg"><button :class="{ on: medida==='consumo' }" @click="setMed('consumo')">Consumo</button><button :class="{ on: medida==='gasto' }" @click="setMed('gasto')">Gasto</button></div>
      <div class="cm-seg"><button :class="{ on: periodo==='mes' }" @click="setPer('mes')">Mês</button><button :class="{ on: periodo==='3m' }" @click="setPer('3m')">3 meses</button><button :class="{ on: periodo==='12m' }" @click="setPer('12m')">12 meses</button></div>
    </div>
    <div class="cm-per"><button v-if="periodo==='mes'" class="cm-seta" aria-label="Mês anterior" @click="mes = addMes(mes, -1)">‹</button><b>{{ rotPer }}</b><button v-if="periodo==='mes'" class="cm-seta" aria-label="Próximo mês" @click="mes = addMes(mes, 1)">›</button></div>
    <p class="dica cm-an-exp">{{ medida==='consumo' ? 'Consumo = quantidade que você deu baixa × último preço pago do item (estimado).' : 'Gasto = preços registrados ao marcar itens como comprados na Lista.' }}</p>

    <section v-if="total > 0" class="cm-pag cm-rosca">
      <svg viewBox="0 0 140 140" class="cm-pizza" role="img" :aria-label="(medida==='consumo' ? 'Consumo' : 'Gasto') + ' por categoria'">
        <circle cx="70" cy="70" r="54" fill="none" stroke="#2A2118" stroke-width="18"/>
        <circle v-for="s in fatias" :key="s.k" cx="70" cy="70" r="54" fill="none" :stroke="s.cor" stroke-width="18" :stroke-dasharray="s.dash" :stroke-dashoffset="s.off" transform="rotate(-90 70 70)" class="fatia" :data-tip="s.tip"></circle>
        <text x="70" y="64" text-anchor="middle" class="cm-pz-r">{{ medida==='consumo' ? 'consumo' : 'gasto' }}</text><text x="70" y="82" text-anchor="middle" class="cm-pz-v">{{ fmtR(total).replace(',00', '') }}</text>
      </svg>
      <div class="cm-top"><div v-for="(x, i) in linhas.slice(0, 4)" :key="x.c.id" class="cm-top-l"><i class="cm-pt" :style="{ background: x.cor }"></i><span>{{ emoCat(x.c) }} {{ x.c.nome }}</span><b class="num">{{ x.pct }}%</b></div></div>
    </section>
    <p v-else class="vazio">{{ medida==='consumo' ? 'Sem baixas com preço conhecido neste período.' : 'Nenhum preço registrado neste período. Registre o preço ao marcar um item como comprado na Lista.' }}</p>

    <section v-if="linhas.length" class="cm-pag">
      <h3 class="cm-tit">Por categoria</h3>
      <div v-for="x in linhas" :key="x.c.id" class="cm-an-cat">
        <button class="cm-an-l" @click="aberta = aberta===x.c.id ? '' : x.c.id"><span class="cm-an-n">{{ emoCat(x.c) }} {{ x.c.nome }}</span><b class="num">{{ fmtR(x.total) }}</b><span class="cm-barra"><i :style="{ width: x.pct + '%', background: x.cor }"></i></span><small>{{ x.pct }}% · {{ aberta===x.c.id ? 'fechar' : 'ver subcategorias' }}</small></button>
        <div v-if="aberta===x.c.id" class="cm-an-det">
          <div v-for="s in x.subs" :key="s.nome" class="cm-an-sub"><span>{{ s.nome }}</span><span class="cm-barra fina"><i :style="{ width: Math.round(s.total / x.total * 100) + '%', background: x.cor }"></i></span><b class="num">{{ fmtR(s.total) }}</b></div>
          <small class="suave">Itens que mais pesaram: {{ x.itens.map(([n, v]) => n + ' ' + fmtR(v)).join(' · ') }}</small>
        </div>
      </div>
    </section>
    <section v-if="medida==='consumo' && semPrecoLista.length" class="cm-pag">
      <h3 class="cm-tit">Consumidos sem preço conhecido</h3>
      <div v-for="s in semPrecoLista" :key="s.nome" class="cm-an-sub"><span>{{ s.nome }}</span><b class="num">{{ fmtNum(s.q) }} {{ s.u }}</b><button class="cm-btn-p" @click="apagarHist(s)">apagar histórico</button></div>
      <small class="suave">Registre o preço na próxima compra desses itens para entrarem no consumo em R$.</small>
    </section>
  </div>`
};
