// Compras › Ajustes: índice + páginas (Categorias em árvore com sugeridas; Itens cadastrados com mover em lote).
import { AjCab } from './aj-ui.js';
import { icone } from '../icones.js';
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as S from '../servicos/estoque-servico.js';
import ItemForm, { corCat, emoCat } from './estoque-itemform.js';

const HUES = [0, 15, 25, 35, 45, 50, 80, 110, 150, 180, 200, 220, 250, 280, 310, 340];
const nk = (t) => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default {
  components: { Modal, ItemForm, AjCab },
  props: { voltarTxt: { type: String, default: 'Compras' } },
  emits: ['sair'],
  setup(props, { emit }) {
    const cats = vivo(() => db.categorias.filter((c) => !c.excluido).toArray(), []);
    const itens = vivo(() => db.itens.filter((i) => !i.excluido).toArray(), []);
    const saldos = vivo(() => S.mapaSaldos(), {});
    const tops = computed(() => cats.value.filter((c) => !c.paiId).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    const subsDe = (id) => cats.value.filter((c) => c.paiId === id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const nItens = (c) => itens.value.filter((i) => (c.paiId ? i.subId === c.id : i.categoriaId === c.id)).length;
    const sec = ref(sessionStorage.getItem('compAjSec') || '');
    const irSec = (k) => { sec.value = k; sessionStorage.setItem('compAjSec', k); window.scrollTo(0, 0); };
    const voltar = () => { if (sug.aberto) { sug.aberto = false; return; } if (sec.value) irSec(''); else emit('sair'); };
    const semCat = computed(() => itens.value.filter((i) => !i.categoriaId).length);
    const secoes = computed(() => [
      { k: 'cats', n: 'Categorias', ic: 'etiqueta', info: tops.value.length + ' categorias · ' + cats.value.filter((c) => c.paiId).length + ' subcategorias', alerta: tops.value.length ? '' : 'nenhuma categoria — use as sugeridas' },
      { k: 'itens', n: 'Itens cadastrados', ic: 'caixa', info: itens.value.length + ' itens', alerta: semCat.value ? semCat.value + ' sem categoria' : '' }]);
    const tituloSec = computed(() => sug.aberto ? 'Categorias sugeridas' : secoes.value.find((x) => x.k === sec.value)?.n || 'Ajustes de Compras');

    // editar categoria / subcategoria
    const ed = reactive({ aberto: false, id: null, nome: '', emoji: '', hue: null, paiId: null });
    const abrirCat = (c, paiId = null) => Object.assign(ed, { aberto: true, id: c?.id || null, nome: c?.nome || '', emoji: c?.emoji || '', hue: c?.hue ?? (paiId ? null : HUES[Math.floor(Math.random() * HUES.length)]), paiId: c ? c.paiId || null : paiId });
    async function salvarCat() {
      const n = ed.nome.trim(); if (!n) return avisar('Informe o nome');
      if (cats.value.some((c) => c.id !== ed.id && (c.paiId || null) === (ed.paiId || null) && nk(c.nome) === nk(n))) return avisar('Já existe com esse nome');
      await S.salvarCategoria(ed.id, n, ed.paiId ? { paiId: ed.paiId, emoji: ed.emoji.trim() || null } : { paiId: null, emoji: ed.emoji.trim() || null, hue: ed.hue });
      ed.aberto = false; avisar('Salvo');
    }
    async function excluirCat() {
      if (!(await confirmar({ titulo: 'Excluir', texto: `Excluir “${ed.nome}”?`, ok: 'Excluir', perigo: true }))) return;
      const r = await S.excluirCategoria(ed.id);
      if (r.emUso) return avisar(`Não excluída: ${r.emUso} item(ns) usam essa categoria. Mova-os em Itens cadastrados.`);
      if (r.subs) return avisar(`Não excluída: tem ${r.subs} subcategoria(s). Exclua-as antes.`);
      ed.aberto = false; avisar('Excluída');
    }

    // sugeridas: tudo editável antes de confirmar
    const sug = reactive({ aberto: false, lista: [] });
    function abrirSug() {
      sug.lista = S.SUGERIDAS.map(([emoji, nome, hue, subs]) => {
        const ex = tops.value.find((c) => nk(c.nome) === nk(nome));
        return { emoji, nome, hue, on: true, existe: !!ex, subs: subs.map((s) => ({ nome: s, on: true, existe: !!ex && subsDe(ex.id).some((x) => nk(x.nome) === nk(s)) })), nova: '' };
      });
      sug.aberto = true; window.scrollTo(0, 0);
    }
    const addSub = (c) => { if (!c.nova.trim()) return; c.subs.push({ nome: c.nova.trim(), on: true, existe: false }); c.nova = ''; };
    const resumoSug = computed(() => { const cs = sug.lista.filter((c) => c.on); return { c: cs.filter((c) => !c.existe).length, s: cs.reduce((a, c) => a + c.subs.filter((s) => s.on && !s.existe && s.nome.trim()).length, 0) }; });
    async function aplicarSug() {
      const arv = sug.lista.filter((c) => c.on && c.nome.trim()).map((c) => ({ emoji: c.emoji, nome: c.nome.trim(), hue: c.hue, subs: c.subs.filter((s) => s.on).map((s) => s.nome) }));
      if (!arv.length) return avisar('Nada marcado');
      if (!(await confirmar({ titulo: 'Criar categorias', texto: `Criar ${resumoSug.value.c} categoria(s) e ${resumoSug.value.s} subcategoria(s)? As que já existem são reaproveitadas; nada é apagado.`, ok: 'Criar' }))) return;
      const r = await S.aplicarSugeridas(arv); sug.aberto = false; avisar(`${r.novasC} categoria(s) e ${r.novasS} subcategoria(s) criadas`);
    }

    // itens: agrupados por categoria › sub, mover em lote
    const grupos = computed(() => {
      const out = tops.value.map((c) => ({ c, subs: [...subsDe(c.id).map((s) => ({ s, itens: itens.value.filter((i) => i.categoriaId === c.id && i.subId === s.id) })), { s: null, itens: itens.value.filter((i) => i.categoriaId === c.id && (!i.subId || !subsDe(c.id).some((s) => s.id === i.subId))) }].filter((g) => g.itens.length) }));
      const sem = itens.value.filter((i) => !i.categoriaId || !tops.value.some((c) => c.id === i.categoriaId));
      if (sem.length) out.unshift({ c: { id: '', nome: 'Sem categoria', emoji: '❔' }, subs: [{ s: null, itens: sem }] });
      return out.filter((g) => g.subs.length).map((g) => ({ ...g, subs: g.subs.map((x) => ({ ...x, itens: x.itens.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) })) }));
    });
    const lote = reactive({ ativo: false, sel: new Set(), aberto: false, cat: '', sub: '' });
    const alternar = (i) => { const s = new Set(lote.sel); s.has(i.id) ? s.delete(i.id) : s.add(i.id); lote.sel = s; };
    const subsLote = computed(() => lote.cat ? subsDe(lote.cat) : []);
    async function mover() {
      if (!lote.cat) return avisar('Escolha a categoria');
      await S.moverItens([...lote.sel], lote.cat, lote.sub || null);
      avisar(`${lote.sel.size} item(ns) movidos`); Object.assign(lote, { ativo: false, sel: new Set(), aberto: false, cat: '', sub: '' });
    }
    const itemEd = ref(null);
    const novoDaSec = () => { if (sec.value === 'cats') abrirCat(null); else if (sec.value === 'itens') itemEd.value = {}; };
    return { icone, tops, subsDe, nItens, sec, irSec, voltar, secoes, tituloSec, ed, abrirCat, salvarCat, excluirCat, sug, abrirSug, addSub, resumoSug, aplicarSug,
      grupos, lote, alternar, subsLote, mover, itemEd, saldos, novoDaSec, corCat, emoCat, fmtNum, HUES, cor: (h) => `hsl(${h}, 70%, 62%)` };
  },
  template: `
  <div class="cm-aj ap">
    <AjCab :voltar="sug.aberto ? 'Categorias' : sec ? 'Compras' : voltarTxt" area="POSTO DE TROCA" :titulo="sec || sug.aberto ? tituloSec : 'Compras'" :sub="sec || sug.aberto ? '' : 'Categorias e itens do estoque.'" @voltar="voltar"></AjCab>

    <section v-if="!sec" class="ap-sec"><div class="ap-card">
      <button v-for="x in secoes" :key="x.k" class="ap-l" @click="irSec(x.k)"><span class="ap-ic" v-html="icone(x.ic, 18)"></span><span class="ap-t"><b>{{ x.n }}</b><small>{{ x.info }}</small><small v-if="x.alerta" class="ap-al">● {{ x.alerta }}</small></span><span class="ap-ch">›</span></button>
    </div></section>

    <template v-else-if="sec==='cats' && sug.aberto">
      <p class="dica ajuda">Desmarque o que não quer, renomeie e acrescente subcategorias. Nada é criado até você confirmar. ✓ = já existe e será reaproveitada.</p>
      <section v-for="c in sug.lista" :key="c.nome + c.emoji" class="cm-pag cm-sug" :class="{ off: !c.on }">
        <div class="cm-sug-cab"><input type="checkbox" v-model="c.on" :aria-label="'Incluir ' + c.nome"><input v-model="c.emoji" class="cm-sug-emo" maxlength="4" aria-label="Emoji"><input v-model="c.nome" class="cm-sug-nome" aria-label="Nome da categoria"><small v-if="c.existe" class="cm-ok">✓ existe</small></div>
        <div v-if="c.on" class="cm-sug-subs">
          <label v-for="(s, i) in c.subs" :key="i" class="cm-sug-sub" :class="{ off: !s.on }"><input type="checkbox" v-model="s.on"><input v-model="s.nome" aria-label="Subcategoria"><small v-if="s.existe" class="cm-ok">✓</small></label>
          <div class="cm-sug-add"><input v-model="c.nova" placeholder="+ subcategoria" @keyup.enter="addSub(c)"><button class="cm-btn-p" @click="addSub(c)">adicionar</button></div>
        </div>
      </section>
      <div class="cm-sug-rod"><span>{{ resumoSug.c }} categoria(s) e {{ resumoSug.s }} subcategoria(s) novas</span><button class="btn primario" @click="aplicarSug">Criar</button></div>
    </template>

    <template v-else-if="sec==='cats'">
      <section class="ap-sec"><div class="ap-card"><button class="ap-l ap-add" @click="novoDaSec">Nova categoria</button></div></section>
      <button class="cm-sug-bt" @click="abrirSug">✨ Adicionar categorias sugeridas<small>escolha e edite antes de criar</small></button>
      <section class="cm-pag">
        <p v-if="!tops.length" class="suave pequeno">Nenhuma categoria ainda. Use as sugeridas ou toque em +.</p>
        <div v-for="c in tops" :key="c.id" class="cm-cat">
          <button class="cm-aj-row" @click="abrirCat(c)"><i class="cm-pt" :style="{ background: corCat(c) }"></i><span class="cm-aj-t"><b>{{ emoCat(c) }} {{ c.nome }}</b><small>{{ nItens(c) }} item(ns) · {{ subsDe(c.id).length }} sub</small></span><span class="cm-aj-s">›</span></button>
          <div class="cm-subs"><button v-for="s in subsDe(c.id)" :key="s.id" class="cm-sub" :style="{ borderColor: corCat(c) }" @click="abrirCat(s)">{{ s.emoji ? s.emoji + ' ' : '' }}{{ s.nome }} <small>{{ nItens(s) }}</small></button><button class="cm-sub novo" @click="abrirCat(null, c.id)">+ sub</button></div>
        </div>
      </section>
    </template>

    <template v-else-if="sec==='itens'">
      <section class="ap-sec"><div class="ap-card"><button class="ap-l ap-add" @click="novoDaSec">Novo item</button></div></section>
      <div class="cm-lote"><button class="cm-btn-p" @click="lote.ativo = !lote.ativo; lote.sel = new Set()">{{ lote.ativo ? 'cancelar seleção' : 'selecionar para mover' }}</button><button v-if="lote.ativo" class="cm-btn-p" :disabled="!lote.sel.size" @click="lote.aberto = true">mover ({{ lote.sel.size }})</button></div>
      <p v-if="!grupos.length" class="vazio">Nenhum item cadastrado. Toque em +.</p>
      <section v-for="g in grupos" :key="g.c.id" class="cm-pag">
        <h3 class="cm-tit"><i class="cm-pt" :style="{ background: corCat(g.c) }"></i>{{ g.c.emoji || emoCat(g.c) }} {{ g.c.nome }}</h3>
        <template v-for="x in g.subs" :key="x.s ? x.s.id : 'sem'">
          <h4 v-if="x.s || g.subs.length > 1" class="cm-subt">{{ x.s ? x.s.nome : 'sem subcategoria' }}</h4>
          <button v-for="i in x.itens" :key="i.id" class="cm-it" :class="{ sel: lote.sel.has(i.id) }" @click="lote.ativo ? alternar(i) : (itemEd = i)"><span v-if="lote.ativo" class="cm-chk">{{ lote.sel.has(i.id) ? '☑' : '☐' }}</span><span>{{ i.nome }}</span><i></i><small class="num">{{ fmtNum(saldos[i.id] || 0) }} {{ i.unidade }}</small></button>
        </template>
      </section>
    </template>


    <Modal v-if="ed.aberto" :titulo="ed.paiId ? (ed.id ? 'Subcategoria' : 'Nova subcategoria') : (ed.id ? 'Categoria' : 'Nova categoria')" @fechar="ed.aberto=false">
      <div class="grade-2"><label class="campo">Nome <input v-model="ed.nome" autofocus></label><label class="campo">Emoji (opcional) <input v-model="ed.emoji" maxlength="4"></label></div>
      <div v-if="!ed.paiId" class="estilos"><button v-for="h in HUES" :key="h" :style="{ background: cor(h) }" :class="{ on: ed.hue===h }" :aria-label="'Cor ' + h" @click="ed.hue=h"></button></div>
      <div class="acoes"><button v-if="ed.id" class="btn perigo" @click="excluirCat">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvarCat">Salvar</button></div>
    </Modal>
    <Modal v-if="lote.aberto" :titulo="'Mover ' + lote.sel.size + ' item(ns)'" @fechar="lote.aberto=false">
      <label class="campo">Categoria <select v-model="lote.cat" @change="lote.sub=''"><option value="" disabled>Escolha…</option><option v-for="c in tops" :key="c.id" :value="c.id">{{ emoCat(c) }} {{ c.nome }}</option></select></label>
      <label class="campo">Subcategoria <select v-model="lote.sub" :disabled="!lote.cat"><option value="">— nenhuma —</option><option v-for="s in subsLote" :key="s.id" :value="s.id">{{ s.nome }}</option></select></label>
      <div class="acoes"><button class="btn" @click="lote.aberto=false">Cancelar</button><button class="btn primario" @click="mover">Mover</button></div>
    </Modal>
    <ItemForm v-if="itemEd" :item="itemEd" :saldo="saldos[itemEd.id] || 0" @fechar="itemEd = null"></ItemForm>
  </div>`
};
