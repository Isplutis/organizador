// Módulo Estoque: lista por categoria, baixa/reposição, cadastro e edição de itens.
import { ref, computed, reactive } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum, lerNumero } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as S from '../servicos/estoque-servico.js';
import Ajustes from './compras-ajustes.js';
import Analise from './compras-analise.js';
import Historico from './compras-historico.js';
import ItemForm, { corCat, emoCat } from './estoque-itemform.js';
import Compras from './compras.js';
import Online from './online.js';

import { UNIDADES, SeletorUnidade } from './unidades.js';
export { UNIDADES, SeletorUnidade };

export default {
  emits: ['ir'],
  components: { Modal, Ajustes, Analise, Historico, ItemForm, SeletorUnidade, Compras, Online },
  setup(props, { emit }) {
    const itens = vivo(() => db.itens.filter((i) => !i.excluido).toArray(), []);
    const cats = vivo(() => db.categorias.filter((c) => !c.excluido).toArray(), []);
    const saldos = vivo(() => S.mapaSaldos(), {});
    const movs = vivo(() => db.movimentos.toArray(), []);
    const prev = computed(() => S.previsoes(S.filtrarConsumo(movs.value, itens.value), saldos.value));

    // Agrupa por categoria (A–Z) e, dentro, por subcategoria; zerados primeiro e depois A–Z.
    const grupos = computed(() => {
      const porId = Object.fromEntries(cats.value.map((c) => [c.id, c]));
      const mapa = {};
      for (const it of itens.value) {
        const c = porId[it.categoriaId] && !porId[it.categoriaId].paiId ? porId[it.categoriaId] : null;
        const k = c?.id || '_sem';
        const g = (mapa[k] ||= { c: c || { id: '_sem', nome: 'Outros', emoji: '' }, subs: {} });
        const sb = it.subId && porId[it.subId]?.paiId === c?.id ? porId[it.subId] : null;
        const saldo = saldos.value[it.id] || 0, p = prev.value[it.id];
        (g.subs[sb?.id || '_'] ||= { s: sb, itens: [] }).itens.push({ ...it, saldo, zerado: saldo <= 0, prev: saldo > 0 ? p : null, prevTxt: saldo > 0 ? S.textoPrevisao(p) : '' });
      }
      const ord = (a, b) => (b.zerado - a.zerado) || a.nome.localeCompare(b.nome, 'pt-BR');
      return Object.values(mapa).sort((a, b) => a.c.id === '_sem' ? 1 : b.c.id === '_sem' ? -1 : a.c.nome.localeCompare(b.c.nome, 'pt-BR')).map((g) => {
        const subs = Object.values(g.subs).sort((a, b) => !a.s ? 1 : !b.s ? -1 : a.s.nome.localeCompare(b.s.nome, 'pt-BR')).map((x) => ({ ...x, itens: x.itens.sort(ord) }));
        const todos = subs.flatMap((x) => x.itens);
        return { ...g, cor: corCat(g.c), subs, n: todos.length, zerados: todos.filter((i) => i.zerado).length };
      });
    });
    // topo: resumo, busca e filtro por categoria
    const busca = ref(''), filtroCat = ref(sessionStorage.getItem('estFiltroCat') || '');
    const setFiltro = (k) => { filtroCat.value = filtroCat.value === k ? '' : k; sessionStorage.setItem('estFiltroCat', filtroCat.value); };
    const nk = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const gruposV = computed(() => { const q = nk(busca.value); return grupos.value.filter((g) => !filtroCat.value || g.c.id === filtroCat.value).map((g) => ({ ...g, subs: g.subs.map((x) => ({ ...x, itens: x.itens.filter((i) => !q || nk(i.nome).includes(q)) })).filter((x) => x.itens.length) })).filter((g) => g.subs.length); });
    const resumo = computed(() => { const t = grupos.value.flatMap((g) => g.subs.flatMap((x) => x.itens)); return { n: t.length, zer: t.filter((i) => i.zerado).length, acab: t.filter((i) => !i.zerado && i.prev && i.prev.dias <= 3).length }; });
    const nivel = (it) => { const r = it.qtdReposicaoPadrao || 1; const f = Math.min(1, it.saldo / (r * 1.5)); return { w: Math.round(f * 100), c: it.zerado ? 'z' : (it.prev && it.prev.dias <= 3) || it.saldo < r * 0.5 ? 'b' : it.saldo < r ? 'm' : 'a' }; };
    const semCat = computed(() => itens.value.filter((i) => !i.categoriaId).length);
    const ajustes = ref(sessionStorage.getItem('compAjAberto') === '1');
    const deAj = ref(sessionStorage.getItem('ajDe') === 'compras'); if (deAj.value) sessionStorage.removeItem('ajDe');
    const abrirAjustes = (v) => { if (!v && deAj.value) { deAj.value = false; sessionStorage.setItem('compAjAberto', ''); return emit('ir', 'mais'); } ajustes.value = v; sessionStorage.setItem('compAjAberto', v ? '1' : ''); if (!v) sessionStorage.removeItem('compAjSec'); window.scrollTo(0, 0); };

    // Toque curto = passo de baixa; toque longo (0,5 s) = digitar quantidade.
    let timer = null, longo = false;
    const iniciar = (it, acao) => {
      longo = false;
      clearTimeout(timer);
      timer = setTimeout(() => { longo = true; abrirQtd(it, acao); }, 500);
    };
    const cancelar = () => clearTimeout(timer);
    const clique = async (it, acao) => {
      clearTimeout(timer);
      if (longo) { longo = false; return; }
      await executar(it, acao, it.passoBaixa || 1);
    };
    async function executar(it, acao, qtd) {
      if (acao === 'baixa') {
        if (it.saldo <= 0) return avisar(`${it.nome} já está zerado`);
        const r = await S.darBaixa(it.id, qtd);
        if (r.baixado < qtd) avisar(`Baixa limitada ao saldo: ${fmtNum(r.baixado)} ${it.unidade}`);
        if (r.zerou) avisar(`${it.nome} zerou → foi para a lista de compras`);
      } else {
        const r = await S.repor(it.id, qtd);
        if (r.saiuDaLista) avisar(`${it.nome} reposto → saiu da lista`);
      }
    }

    // Diálogo de quantidade personalizada
    const dq = reactive({ aberto: false, it: null, acao: '', valor: '' });
    function abrirQtd(it, acao) { Object.assign(dq, { aberto: true, it, acao, valor: '' }); }
    async function confirmarQtd() {
      const v = lerNumero(dq.valor);
      if (!(v > 0)) return avisar('Informe uma quantidade maior que zero');
      dq.aberto = false;
      await executar(dq.it, dq.acao, v);
    }

    // Formulário de item (componente compartilhado com os Ajustes)
    const itemEd = ref(null);
    const novo = () => { itemEd.value = {}; };
    const editar = (it) => { itemEd.value = it; };

    const aba = ref(({ categorias: 'itens' })[sessionStorage.getItem('estoqueAba')] || sessionStorage.getItem('estoqueAba') || 'itens');
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('estoqueAba', k); };
    return { busca, filtroCat, setFiltro, gruposV, resumo, nivel, aba, irAba, grupos, cats, fmtNum, iniciar, cancelar, clique, dq, confirmarQtd, itemEd, novo, editar, saldos, semCat, deAj, ajustes, abrirAjustes, emoCat, UNIDADES };
  },
  template: `
  <Ajustes v-if="ajustes" class="compras" :voltar-txt="deAj ? 'Ajustes' : 'Compras'" @sair="abrirAjustes(false)"></Ajustes>
  <section v-else class="pilha compras">
    <div class="cm-topo">
      <nav class="cm-abas" aria-label="Seções de Compras"><button v-for="[k, n] in [['itens','Estoque'],['compras','Lista'],['historico','Histórico'],['online','Online'],['analise','Análise']]" :key="k" :class="{ on: aba===k }" @click="irAba(k)">{{ n }}</button></nav>
      <button class="btn-engr cm-aj-btn" aria-label="Ajustes de Compras" @click="abrirAjustes(true)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="18" r="2"/></svg><i v-if="semCat || !cats.length" class="dot-aviso"></i></button>
    </div>
    <Compras v-if="aba==='compras'"></Compras>
    <Online v-else-if="aba==='online'"></Online>
    <Analise v-else-if="aba==='analise'"></Analise>
    <Historico v-else-if="aba==='historico'"></Historico>
    <template v-else>
    <section v-if="resumo.n" class="fz-hero cm-hero"><span class="tj-et" style="color:#E6B85A">DESPENSA DO POSTO · ESTOQUE</span>
      <div class="fz-big"><b>{{ resumo.n - resumo.zer }}/{{ resumo.n }}</b><span><b>itens com saldo</b><small>{{ resumo.zer }} zerado{{ resumo.zer === 1 ? '' : 's' }} · {{ resumo.acab }} acabando em 3 dias</small></span></div>
      <span class="fz-bar"><i :style="{ width: (resumo.n ? (resumo.n - resumo.zer) / resumo.n * 100 : 0) + '%', background: '#E6B85A' }"></i></span>
      <small class="fz-mut">Repor um zerado em até 3 dias rende Sucata no jogo. <button v-if="busca || filtroCat" class="fz-link" @click="busca=''; filtroCat && setFiltro(filtroCat)">limpar filtro</button></small></section>
    <input v-if="resumo.n" v-model="busca" class="campo-busca cm-busca" type="search" placeholder="Buscar item…" aria-label="Buscar item">
    <div v-if="grupos.length > 1" class="cm-chips"><button v-for="g in grupos" :key="g.c.id" :class="{ on: filtroCat===g.c.id }" :style="filtroCat===g.c.id ? { borderColor: g.cor, color: g.cor } : {}" @click="setFiltro(g.c.id)">{{ emoCat(g.c) }} {{ g.c.nome }}<small v-if="g.zerados" class="cm-zer"> {{ g.zerados }}</small></button></div>
    <p v-if="!grupos.length" class="vazio">Nenhum item cadastrado. Toque em + para cadastrar.</p>
    <p v-else-if="!gruposV.length" class="vazio">Nada encontrado.</p>
    <div v-for="g in gruposV" :key="g.c.id" class="cm-grupo">
      <h2 class="cm-gcab"><i class="cm-pt" :style="{ background: g.cor }"></i>{{ g.c.nome }}<small>{{ g.n }} {{ g.n === 1 ? 'item' : 'itens' }}<template v-if="g.zerados"> · <b class="cm-zer">{{ g.zerados }} zerado(s)</b></template></small></h2>
      <template v-for="x in g.subs" :key="x.s ? x.s.id : '_'">
        <h3 v-if="x.s || g.subs.length > 1" class="cm-gsub">{{ x.s ? x.s.nome : 'outros' }}</h3>
        <div v-for="it in x.itens" :key="it.id" class="cm-row" :class="{ zerado: it.zerado }">
          <button class="cm-row-i" @click="editar(it)" :aria-label="'Editar ' + it.nome">
            <span class="cm-row-l"><strong>{{ it.nome }}<small v-if="it.marca" class="cm-marca">· {{ it.marca }}</small><small v-if="it.conteudo && it.conteudo.qtd" class="cm-marca">· {{ String(it.conteudo.qtd).replace('.', ',') }} {{ it.conteudo.un }}</small></strong><span class="num" :class="it.zerado ? 'cm-zer' : ''">{{ it.zerado ? 'zerado' : fmtNum(it.saldo) + ' ' + it.unidade }}</span></span>
            <span class="cm-nivel"><i :class="nivel(it).c" :style="{ width: (it.zerado ? 100 : nivel(it).w) + '%' }"></i></span>
            <small v-if="it.prevTxt" :class="it.prev.dias <= 3 ? 'cm-acab' : 'suave'">{{ it.prevTxt }}</small>
          </button>
          <button class="cm-q" aria-label="Dar baixa (segure para digitar)" @pointerdown="iniciar(it,'baixa')" @pointerleave="cancelar" @pointercancel="cancelar" @click="clique(it,'baixa')" @contextmenu.prevent>−</button>
          <button class="cm-q mais" aria-label="Repor (segure para digitar)" @pointerdown="iniciar(it,'repor')" @pointerleave="cancelar" @pointercancel="cancelar" @click="clique(it,'repor')" @contextmenu.prevent>+</button>
        </div>
      </template>
    </div>
    <p class="dica ajuda">Toque no − / + para mover o passo do item. Segure para digitar a quantidade. Categorias e itens: ícone de ajustes no topo.</p>
    <button class="fab cm-fab" aria-label="Novo item" @click="novo">+</button>
    </template>

    <Modal v-if="dq.aberto" :titulo="(dq.acao === 'baixa' ? 'Baixa de ' : 'Repor ') + dq.it.nome" @fechar="dq.aberto=false">
      <label class="campo">Quantidade ({{ dq.it.unidade }})
        <input v-model="dq.valor" inputmode="decimal" autofocus @keyup.enter="confirmarQtd">
      </label>
      <div class="acoes"><button class="btn" @click="dq.aberto=false">Cancelar</button><button class="btn primario" @click="confirmarQtd">Confirmar</button></div>
    </Modal>

    <ItemForm v-if="itemEd" :item="itemEd" :saldo="saldos[itemEd.id] || 0" @fechar="itemEd = null"></ItemForm>
  </section>`
};
