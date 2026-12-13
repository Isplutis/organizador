// Compras › Histórico: compras finalizadas (data, local, itens com marca e preço, total).
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as HC from '../servicos/historico-compras-servico.js';
import { fmtR, base as baseUn } from '../servicos/precos-servico.js';
import { UNIDADES } from './unidades.js';
import { lerNumero } from '../db.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { corCat, emoCat } from './estoque-itemform.js';

export default {
  components: { Modal },
  setup() {
    const todas = vivo(() => db.cmCompras.toArray(), []);
    const compras = computed(() => todas.value.filter((c) => !c.excluido && c.status === 'fechada').sort((a, b) => b.data.localeCompare(a.data) || (b.fechadaEm || '').localeCompare(a.fechadaEm || '')));
    const busca = ref(''), fLocal = ref(''), aberta = ref(null);
    const cats = vivo(() => db.categorias.filter((c) => !c.excluido).toArray(), []), itens = vivo(() => db.itens.toArray(), []);
    const catPor = computed(() => Object.fromEntries(cats.value.map((c) => [c.id, c])));
    const itPor = computed(() => Object.fromEntries(itens.value.map((i) => [i.id, i])));
    // categoria (do topo) de um item da compra: a gravada na compra ou a atual do item do estoque
    const topoDe = (x) => { let c = catPor.value[x.categoriaId || itPor.value[x.itemId]?.categoriaId]; while (c?.paiId) c = catPor.value[c.paiId]; return c || null; };
    const mes = ref(hojeStr().slice(0, 7));
    const mudarMes = (n) => { const [a, m] = mes.value.split('-').map(Number); const d = new Date(a, m - 1 + n, 1); mes.value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    const doMes = computed(() => compras.value.filter((c) => c.data.startsWith(mes.value)));
    const barras = (mapa) => { const tot = Object.values(mapa).reduce((a, x) => a + x.v, 0) || 1, max = Math.max(1, ...Object.values(mapa).map((x) => x.v)); return Object.values(mapa).sort((a, b) => b.v - a.v).map((x) => ({ ...x, p: Math.round(x.v / tot * 100), w: x.v / max * 100 })); };
    const porCat = computed(() => { const m = {}; for (const c of doMes.value) for (const x of c.itens || []) { const t = topoDe(x), k = t?.id || '_'; (m[k] ||= { k, nome: t?.nome || 'Sem categoria', ic: t ? emoCat(t) : '❔', cor: t ? corCat(t) : '#888', v: 0 }).v += x.subtotal || 0; } return barras(m); });
    const porLocal = computed(() => { const m = {}; for (const c of doMes.value) { const k = c.local || 'Local não informado'; (m[k] ||= { k, nome: k, v: 0, n: 0 }).v += c.total || 0; m[k].n++; } return barras(m); });
    const seisMeses = computed(() => { const out = []; for (let i = 5; i >= 0; i--) { const [a, mm] = mes.value.split('-').map(Number); const d = new Date(a, mm - 1 - i, 1), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); out.push({ k, rot: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), v: compras.value.filter((c) => c.data.startsWith(k)).reduce((s2, c) => s2 + (c.total || 0), 0) }); } const max = Math.max(1, ...out.map((x) => x.v)); return out.map((x) => ({ ...x, h: x.v / max * 100 })); });
    const itensPorCat = (c) => { const g = {}; for (const x of c.itens || []) { const t = topoDe(x), k = t?.id || '_'; (g[k] ||= { k, nome: t?.nome || 'Sem categoria', ic: t ? emoCat(t) : '❔', itens: [], v: 0 }).itens.push(x); g[k].v += x.subtotal || 0; } return Object.values(g).sort((a, b) => b.v - a.v); };
    const locais = computed(() => [...new Set(compras.value.map((c) => c.local || 'Local não informado'))].sort((a, b) => a.localeCompare(b, 'pt-BR')));
    const filtradas = computed(() => { const q = busca.value.trim().toLowerCase(); return compras.value.filter((c) => (!fLocal.value || (c.local || 'Local não informado') === fLocal.value) && (!q || (c.itens || []).some((x) => (x.nome + ' ' + (x.marca || '')).toLowerCase().includes(q)) || (c.local || '').toLowerCase().includes(q))); });
    const porMes = computed(() => { const g = []; for (const c of filtradas.value) { const m = c.data.slice(0, 7); let x = g[g.length - 1]; if (!x || x.m !== m) g.push((x = { m, itens: [], total: 0 })); x.itens.push(c); x.total += c.total || 0; } return g; });
    const resumo = computed(() => {
      const dm = doMes.value, cont = {};
      for (const c of dm) cont[c.local || '—'] = (cont[c.local || '—'] || 0) + (c.total || 0);
      const top = Object.entries(cont).sort((a, b) => b[1] - a[1])[0];
      return { total: dm.reduce((a, c) => a + (c.total || 0), 0), n: dm.length, top: top ? top[0] : '', media: dm.length ? dm.reduce((a, c) => a + (c.total || 0), 0) / dm.length : 0 };
    });
    const nomeMes = (m) => { const t = new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
    const fd = (s) => { const t = new Date(s + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }); return t[0].toUpperCase() + t.slice(1); };
    const ed = reactive({ aberto: false, c: null, local: '', data: '' });
    const editar = (c) => Object.assign(ed, { aberto: true, c, local: c.local || '', data: c.data });
    async function salvarEd() { await HC.editar(ed.c.id, { local: ed.local.trim(), data: ed.data }); if (ed.local.trim()) await HC.usarLocal(ed.local); ed.aberto = false; avisar('Compra atualizada'); }
    async function excluir() { if (await confirmar({ titulo: 'Excluir compra do histórico?', texto: 'Os preços registrados continuam.', ok: 'Excluir', perigo: true })) { await HC.excluir(ed.c.id); ed.aberto = false; } }
    // ---- Registrar compra já feita ----
    const locaisV = vivo(() => HC.lerLocais(), { lista: [], atual: '' });
    const tops = computed(() => cats.value.filter((c) => !c.paiId).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((t) => ({ t, subs: cats.value.filter((x) => x.paiId === t.id) })));
    const novaLinha = () => ({ nome: '', itemId: null, qtd: '1', unidade: 'un', pago: '', marca: '', cont: '', contUn: 'g', cat: '' });
    const rg = reactive({ aberto: false, local: '', data: '', linhas: [], fin: true, salvando: false });
    const abrirRegistro = () => Object.assign(rg, { aberto: true, local: locaisV.value.atual || '', data: hojeStr(), linhas: [novaLinha()], fin: sessionStorage.getItem('cmFin') !== '0', salvando: false });
    const ativos = computed(() => itens.value.filter((i) => !i.excluido));
    function escolherNome(l) {
      const it = ativos.value.find((i) => i.nome.toLowerCase() === l.nome.trim().toLowerCase());
      l.itemId = it?.id || null;
      if (it) { l.unidade = it.unidade || l.unidade; if (!l.marca) l.marca = it.marca || ''; if (!l.cont && it.conteudo) { l.cont = String(it.conteudo.qtd).replace('.', ','); l.contUn = it.conteudo.un; } }
    }
    const rgTotal = computed(() => rg.linhas.reduce((a, l) => a + (lerNumero(l.pago) || 0), 0));
    const porUn = (l) => { const q = lerNumero(l.qtd), p = lerNumero(l.pago); if (!(q > 0) || !(p > 0)) return ''; const b = baseUn(l.unidade); return fmtR(p / (q / b.fator)) + '/' + b.base; };
    async function salvarRegistro() {
      if (!rg.data) return avisar('Informe a data');
      const linhas = rg.linhas.filter((l) => l.nome.trim()).map((l) => { const [c, sb] = (l.cat || '|').split('|'); return { itemId: l.itemId, nome: l.nome.trim(), marca: l.marca.trim(), qtd: lerNumero(l.qtd), unidade: l.unidade, pago: lerNumero(l.pago) || 0, conteudo: lerNumero(l.cont) > 0 ? { qtd: lerNumero(l.cont), un: l.contUn } : null, categoriaId: c || null, subId: sb || null }; });
      if (!linhas.length) return avisar('Adicione os itens da compra');
      if (linhas.some((l) => !(l.qtd > 0))) return avisar('Confira as quantidades');
      rg.salvando = true;
      try {
        const r = await HC.registrarCompra({ local: rg.local, data: rg.data, linhas });
        rg.aberto = false; avisar(`Compra registrada · ${r.n} item(ns) · ${fmtR(r.total)} · estoque atualizado`);
        sessionStorage.setItem('cmFin', rg.fin ? '1' : '0');
        if (rg.fin && r.total > 0) { sessionStorage.setItem('finNovo', JSON.stringify({ tipo: 'desp', descricao: 'Mercado' + (rg.local ? ' · ' + rg.local : ''), catNome: 'Mercado', valor: r.total, data: rg.data })); location.hash = 'financas'; }
      } catch (e) { avisar(e.message); } finally { rg.salvando = false; }
    }
    return { rg, abrirRegistro, novaLinha, escolherNome, rgTotal, porUn, salvarRegistro, ativos, locaisV, tops, UNIDADES, emoCat, mes, mudarMes, porCat, porLocal, seisMeses, itensPorCat, compras, busca, fLocal, locais, filtradas, porMes, resumo, aberta, nomeMes, fd, fmtR, fmtNum, ed, editar, salvarEd, excluir };
  },
  template: `
  <div class="pilha ch">
    <button class="cm-registrar" @click="abrirRegistro">🧾 + Registrar compra já feita</button>
    <div class="ch-mesnav"><button class="btn-mini" @click="mudarMes(-1)" aria-label="Mês anterior">‹</button><b>{{ nomeMes(mes) }}</b><button class="btn-mini" @click="mudarMes(1)" :disabled="mes >= new Date().toISOString().slice(0, 7)" aria-label="Próximo mês">›</button></div>
    <div class="ch-res"><div><b class="num">{{ fmtR(resumo.total) }}</b><small>no mês · {{ resumo.n }} compra(s)</small></div><div><b class="num">{{ fmtR(resumo.media) }}</b><small>média por compra</small></div><div><b>{{ resumo.top || '—' }}</b><small>onde mais gastou</small></div></div>
    <div v-if="porCat.length" class="ch-painel">
      <div class="ch-ptit">Por categoria</div>
      <div v-for="x in porCat" :key="x.k" class="ch-bar"><span class="ch-bn">{{ x.ic }} {{ x.nome }}</span><span class="ch-bt"><i :style="{ width: x.w + '%', background: x.cor }"></i></span><b class="num">{{ fmtR(x.v) }}</b><small>{{ x.p }}%</small></div>
      <div class="ch-ptit">Por local</div>
      <div v-for="x in porLocal" :key="x.k" class="ch-bar"><span class="ch-bn">📍 {{ x.nome }} <small>{{ x.n }}x</small></span><span class="ch-bt"><i :style="{ width: x.w + '%' }"></i></span><b class="num">{{ fmtR(x.v) }}</b><small>{{ x.p }}%</small></div>
      <div class="ch-ptit">Últimos 6 meses</div>
      <div class="ch-6"><div v-for="x in seisMeses" :key="x.k" class="ch-6c" :class="{ on: x.k===mes }" @click="mes = x.k"><small class="num">{{ x.v ? Math.round(x.v) : '' }}</small><i :style="{ height: Math.max(2, x.h) + '%' }"></i><span>{{ x.rot }}</span></div></div>
    </div>
    <div class="ch-filtros"><input v-model="busca" placeholder="Buscar item, marca ou local"><select v-model="fLocal" aria-label="Local"><option value="">Todos os locais</option><option v-for="l in locais" :key="l" :value="l">{{ l }}</option></select></div>
    <p v-if="!compras.length" class="suave">Nenhuma compra ainda. Na Lista, escolha "Onde estou", marque os itens comprados e toque em "Finalizar compra".</p>
    <p v-else-if="!filtradas.length" class="suave">Nada encontrado.</p>
    <section v-for="g in porMes" :key="g.m">
      <div class="ch-mes"><b>{{ nomeMes(g.m) }}</b><span class="num">{{ fmtR(g.total) }}</span></div>
      <div v-for="c in g.itens" :key="c.id" class="ch-c" :class="{ ab: aberta===c.id }">
        <button class="ch-cab" @click="aberta = aberta===c.id ? null : c.id"><span class="cresce"><b>{{ c.local || 'Local não informado' }}</b><small>{{ fd(c.data) }} · {{ (c.itens || []).length }} item(ns)</small></span><b class="num">{{ fmtR(c.total) }}</b><span>{{ aberta===c.id ? '▴' : '▾' }}</span></button>
        <div v-if="aberta===c.id" class="ch-itens">
          <template v-for="g in itensPorCat(c)" :key="g.k"><div class="ch-gc"><span>{{ g.ic }} {{ g.nome }}</span><span class="num">{{ fmtR(g.v) }}</span></div>
          <div v-for="(x, i) in g.itens" :key="i" class="ch-it"><span class="cresce"><b>{{ x.nome }}</b><small>{{ x.marca ? x.marca + ' · ' : '' }}{{ fmtNum(x.qtd) }} {{ x.unidade }}{{ x.conteudo ? ' de ' + String(x.conteudo.qtd).replace('.', ',') + ' ' + x.conteudo.un : '' }} · {{ fmtR(x.valor) }}/{{ x.base }}</small></span><span class="num">{{ fmtR(x.subtotal) }}</span></div></template>
          <button class="btn mini" @click="editar(c)">Editar local/data</button>
        </div>
      </div>
    </section>
    <Modal v-if="rg.aberto" titulo="🧾 Registrar compra" @fechar="rg.aberto=false">
      <div class="grade-2"><label class="campo">Local <input v-model="rg.local" list="rg-locais" placeholder="Ex.: Assaí"></label><label class="campo">Data <input type="date" v-model="rg.data"></label></div>
      <datalist id="rg-locais"><option v-for="x in locaisV.lista" :key="x" :value="x"></option></datalist>
      <datalist id="rg-itens"><option v-for="i in ativos" :key="i.id" :value="i.nome"></option></datalist>
      <div class="rg-linhas">
        <div v-for="(l, i) in rg.linhas" :key="i" class="rg-l">
          <div class="rg-l1"><input v-model="l.nome" list="rg-itens" placeholder="Item (busca no estoque)" @change="escolherNome(l)"><button class="btn-x" aria-label="Remover item" @click="rg.linhas.splice(i, 1)">×</button></div>
          <div class="rg-l2">
            <input v-model="l.qtd" inputmode="decimal" aria-label="Quantidade" class="rg-q">
            <select v-model="l.unidade" aria-label="Unidade"><option v-for="u in [...new Set([...UNIDADES, l.unidade])]" :key="u" :value="u">{{ u }}</option></select>
            <input v-model="l.pago" inputmode="decimal" placeholder="Valor pago R$" aria-label="Valor pago">
          </div>
          <div class="rg-l2">
            <input v-model="l.marca" placeholder="Marca (opcional)" aria-label="Marca">
            <span class="cm-cont"><input v-model="l.cont" inputmode="decimal" placeholder="Conteúdo" aria-label="Conteúdo"><select v-model="l.contUn"><option v-for="u in ['g','kg','ml','L']" :key="u" :value="u">{{ u }}</option></select></span>
          </div>
          <select v-if="!l.itemId && l.nome.trim()" v-model="l.cat" class="rg-cat" aria-label="Categoria do item novo"><option value="">Categoria do item novo (opcional)</option><template v-for="o in tops" :key="o.t.id"><option :value="o.t.id + '|'">{{ emoCat(o.t) }} {{ o.t.nome }}</option><option v-for="sb in o.subs" :key="sb.id" :value="o.t.id + '|' + sb.id">&nbsp;&nbsp;&nbsp;› {{ sb.nome }}</option></template></select>
          <small class="suave">{{ l.itemId ? '✓ no estoque' : (l.nome.trim() ? '＋ será cadastrado no estoque' : '') }}{{ porUn(l) ? ' · ' + porUn(l) : '' }}</small>
        </div>
      </div>
      <button class="btn mini" @click="rg.linhas.push(novaLinha())">+ Item</button>
      <div class="cm-fz-tot"><span>Total</span><b class="num">{{ fmtR(rgTotal) }}</b></div>
      <label class="cm-chk"><input type="checkbox" v-model="rg.fin"> Lançar em Finanças (abre o lançamento preenchido para confirmar)</label>
      <p class="dica ajuda">Ao salvar: repõe o estoque, tira os itens da lista, registra preços e marcas e guarda no histórico.</p>
      <div class="acoes"><button class="btn" @click="rg.aberto=false">Cancelar</button><span class="espaco"></span><button class="btn primario" :disabled="rg.salvando" @click="salvarRegistro">Salvar compra</button></div>
    </Modal>
    <Modal v-if="ed.aberto" titulo="Editar compra" @fechar="ed.aberto=false">
      <div class="grade-2"><label class="campo">Local <input v-model="ed.local"></label><label class="campo">Data <input type="date" v-model="ed.data"></label></div>
      <div class="acoes"><button class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn primario" @click="salvarEd">Salvar</button></div>
    </Modal>
  </div>`
};
