// Compras › Histórico: compras finalizadas (data, local, itens com marca e preço, total).
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as HC from '../servicos/historico-compras-servico.js';
import { fmtR } from '../servicos/precos-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';

export default {
  components: { Modal },
  setup() {
    const todas = vivo(() => db.cmCompras.toArray(), []);
    const compras = computed(() => todas.value.filter((c) => !c.excluido && c.status === 'fechada').sort((a, b) => b.data.localeCompare(a.data) || (b.fechadaEm || '').localeCompare(a.fechadaEm || '')));
    const busca = ref(''), fLocal = ref(''), aberta = ref(null);
    const locais = computed(() => [...new Set(compras.value.map((c) => c.local || 'Local não informado'))].sort((a, b) => a.localeCompare(b, 'pt-BR')));
    const filtradas = computed(() => { const q = busca.value.trim().toLowerCase(); return compras.value.filter((c) => (!fLocal.value || (c.local || 'Local não informado') === fLocal.value) && (!q || (c.itens || []).some((x) => (x.nome + ' ' + (x.marca || '')).toLowerCase().includes(q)) || (c.local || '').toLowerCase().includes(q))); });
    const porMes = computed(() => { const g = []; for (const c of filtradas.value) { const m = c.data.slice(0, 7); let x = g[g.length - 1]; if (!x || x.m !== m) g.push((x = { m, itens: [], total: 0 })); x.itens.push(c); x.total += c.total || 0; } return g; });
    const resumo = computed(() => {
      const m = hojeStr().slice(0, 7), doMes = compras.value.filter((c) => c.data.startsWith(m)), cont = {};
      for (const c of doMes) cont[c.local || '—'] = (cont[c.local || '—'] || 0) + (c.total || 0);
      const top = Object.entries(cont).sort((a, b) => b[1] - a[1])[0];
      return { total: doMes.reduce((a, c) => a + (c.total || 0), 0), n: doMes.length, top: top ? top[0] : '', media: doMes.length ? doMes.reduce((a, c) => a + (c.total || 0), 0) / doMes.length : 0 };
    });
    const nomeMes = (m) => { const t = new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
    const fd = (s) => { const t = new Date(s + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }); return t[0].toUpperCase() + t.slice(1); };
    const ed = reactive({ aberto: false, c: null, local: '', data: '' });
    const editar = (c) => Object.assign(ed, { aberto: true, c, local: c.local || '', data: c.data });
    async function salvarEd() { await HC.editar(ed.c.id, { local: ed.local.trim(), data: ed.data }); if (ed.local.trim()) await HC.usarLocal(ed.local); ed.aberto = false; avisar('Compra atualizada'); }
    async function excluir() { if (await confirmar({ titulo: 'Excluir compra do histórico?', texto: 'Os preços registrados continuam.', ok: 'Excluir', perigo: true })) { await HC.excluir(ed.c.id); ed.aberto = false; } }
    return { compras, busca, fLocal, locais, filtradas, porMes, resumo, aberta, nomeMes, fd, fmtR, fmtNum, ed, editar, salvarEd, excluir };
  },
  template: `
  <div class="pilha ch">
    <div class="ch-res"><div><b class="num">{{ fmtR(resumo.total) }}</b><small>este mês · {{ resumo.n }} compra(s)</small></div><div><b class="num">{{ fmtR(resumo.media) }}</b><small>média por compra</small></div><div><b>{{ resumo.top || '—' }}</b><small>onde mais gastou</small></div></div>
    <div class="ch-filtros"><input v-model="busca" placeholder="Buscar item, marca ou local"><select v-model="fLocal" aria-label="Local"><option value="">Todos os locais</option><option v-for="l in locais" :key="l" :value="l">{{ l }}</option></select></div>
    <p v-if="!compras.length" class="suave">Nenhuma compra ainda. Na Lista, escolha "Onde estou", marque os itens comprados e toque em "Finalizar compra".</p>
    <p v-else-if="!filtradas.length" class="suave">Nada encontrado.</p>
    <section v-for="g in porMes" :key="g.m">
      <div class="ch-mes"><b>{{ nomeMes(g.m) }}</b><span class="num">{{ fmtR(g.total) }}</span></div>
      <div v-for="c in g.itens" :key="c.id" class="ch-c" :class="{ ab: aberta===c.id }">
        <button class="ch-cab" @click="aberta = aberta===c.id ? null : c.id"><span class="cresce"><b>{{ c.local || 'Local não informado' }}</b><small>{{ fd(c.data) }} · {{ (c.itens || []).length }} item(ns)</small></span><b class="num">{{ fmtR(c.total) }}</b><span>{{ aberta===c.id ? '▴' : '▾' }}</span></button>
        <div v-if="aberta===c.id" class="ch-itens">
          <div v-for="(x, i) in c.itens" :key="i" class="ch-it"><span class="cresce"><b>{{ x.nome }}</b><small>{{ x.marca ? x.marca + ' · ' : '' }}{{ fmtNum(x.qtd) }} {{ x.unidade }}{{ x.conteudo ? ' de ' + String(x.conteudo.qtd).replace('.', ',') + ' ' + x.conteudo.un : '' }} · {{ fmtR(x.valor) }}/{{ x.base }}</small></span><span class="num">{{ fmtR(x.subtotal) }}</span></div>
          <button class="btn mini" @click="editar(c)">Editar local/data</button>
        </div>
      </div>
    </section>
    <Modal v-if="ed.aberto" titulo="Editar compra" @fechar="ed.aberto=false">
      <div class="grade-2"><label class="campo">Local <input v-model="ed.local"></label><label class="campo">Data <input type="date" v-model="ed.data"></label></div>
      <div class="acoes"><button class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn primario" @click="salvarEd">Salvar</button></div>
    </Modal>
  </div>`
};
