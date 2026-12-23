// Finanças > novo lançamento: Despesa | Receita | Transferência (contas, moedas, cartões, caixinhas).
import { reactive, computed, inject, watch } from '../../lib/vue.esm-browser.prod.js';
import { lerNumero } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';
import { emojiCat } from './fin-catpicker.js';
import { tipoCat, valorNovo } from '../servicos/fin-teto.js';
import { PreviaTeto, Tipo } from './fin-2027.js';

export default {
  components: { Modal, PreviaTeto, Tipo },
  props: { inicial: Object },
  emits: ['fechar'],
  setup(props, { emit }) {
    const { fin, cot, D } = inject('fin');
    const ed = props.inicial?.editar || null;
    const refStr = (r) => !r ? '' : r.contaId ? `c:${r.contaId}:${r.moeda || 'BRL'}` : r.caixinhaId ? 'x:' + r.caixinhaId : r.cartaoId ? `f:${r.cartaoId}:${r.fatura}` : '';
    let i = props.inicial || {};
    if (ed) {
      let base = ed;
      if (ed.parcela?.grupoId) { const g = D.lancs.value.filter((x) => !x.excluido && x.parcela?.grupoId === ed.parcela.grupoId); base = g.find((x) => x.parcela.n === 1) || ed; }
      i = { obs: ed.obs || '', tipo: ed.tipo, descricao: ed.descricao, data: base.data, categoriaId: ed.categoriaId, fixaId: ed.fixaId, ess: ed.ess, contaId: ed.contaId, cartaoId: ed.cartaoId, moeda: ed.moeda,
        valor: ed.tipo === 'transf' ? ed.valorDe : ed.parcela ? ed.parcela.totalValor || Math.round(ed.valor * ed.parcela.total * 100) / 100 : ed.valor };
    }
    // fatura fixada (compra movida de fatura, ou aberta a partir de uma fatura): mantida se cartão e data não mudarem
    const fatFixa = (ed && !ed.parcela && ed.fatura) || i.fatura || null, dataIni = i.data || hojeStr();
    const origemInicial = i.cartaoId ? 'k:' + i.cartaoId : i.contaId ? `c:${i.contaId}:${i.moeda || 'BRL'}` : '';
    const f = reactive({
      tipo: i.tipo || 'desp', valor: i.valor != null ? String(i.valor).replace('.', ',') : '', descricao: i.descricao || '', obs: i.obs || '', data: i.data || hojeStr(),
      cat: '', sub: '', origem: origemInicial, parcelas: ed?.parcela ? String(ed.parcela.total) : String(i.parcelas || 1), ess: i.ess || null, cotacao: String((ed?.cotacao) || cot.value.valor || '').replace('.', ','), fixaId: i.fixaId || null,
      de: ed?.tipo === 'transf' ? refStr(ed.de) : i.deConta ? `c:${i.deConta}:BRL` : '', para: ed?.tipo === 'transf' ? refStr(ed.para) : i.paraCartao ? `f:${i.paraCartao}:${i.fatura}` : '', valorPara: ed?.tipo === 'transf' ? String(ed.valorPara).replace('.', ',') : ''
    });
    // categoria inicial (pode vir como subcategoria)
    if (i.categoriaId) { const c = fin.value.catPor[i.categoriaId]; if (c) { f.cat = c.paiId || c.id; f.sub = c.paiId ? c.id : ''; } }
    if (i.desc) f.descricao = i.desc;

    const cats = computed(() => fin.value.categorias.filter((c) => !c.paiId && c.tipo === (f.tipo === 'rec' ? 'rec' : 'desp')).sort((a, b) => a.ordem - b.ordem));
    const subs = computed(() => fin.value.categorias.filter((c) => c.paiId === f.cat).sort((a, b) => a.ordem - b.ordem));
    // categoria por nome (vinda da Lista de compras): aplica quando as categorias terminarem de carregar
    if (i.catNome) watch(cats, (lista) => { if (!f.cat) { const c = lista.find((x) => x.nome.toLowerCase() === i.catNome.toLowerCase()); if (c) f.cat = c.id; } }, { immediate: true });
    watch(() => f.tipo, () => { if (!cats.value.some((c) => c.id === f.cat)) { f.cat = ''; f.sub = ''; } });
    const opcoesConta = computed(() => fin.value.todasContas.flatMap((c) => (c.moedas || ['BRL']).map((m) => ({ v: `c:${c.id}:${m}`, t: c.nome + ((c.moedas || ['BRL']).length > 1 ? (m === 'USD' ? ' · US$' : ' · R$') : '') + ' (' + c.pessoa + ')' }))));
    const opcoesOrigem = computed(() => [...(f.tipo === 'desp' ? fin.value.todosCartoes.map((k) => ({ v: 'k:' + k.id, t: k.nome + ' (crédito)' })) : []), ...opcoesConta.value]);
    const opcoesCx = computed(() => fin.value.caixinhas.map((x) => ({ v: 'x:' + x.id, t: '▣ ' + x.nome })));
    const opcoesFatura = computed(() => fin.value.todosCartoes.flatMap((k) => { const ab = k.fechamento ? F.faturaDe(k, hojeStr()) : F.mesDe(hojeStr()); return [F.addMes(ab, -1), ab].map((m) => ({ v: `f:${k.id}:${m}`, t: `Fatura ${k.nome} · ${F.nomeMes(m)}` })); }));
    const ehCartao = computed(() => f.origem.startsWith('k:'));
    const moedaOrigem = computed(() => f.origem.startsWith('c:') ? f.origem.split(':')[2] : 'BRL');
    const ref2 = (v) => { const [t, id, x] = v.split(':'); return t === 'c' ? { contaId: id, moeda: x || 'BRL' } : t === 'x' ? { caixinhaId: id } : t === 'f' ? { cartaoId: id, fatura: x } : null; };
    const moedaDe = computed(() => f.de.startsWith('c:') ? f.de.split(':')[2] : 'BRL');
    const moedaPara = computed(() => f.para.startsWith('c:') ? f.para.split(':')[2] : 'BRL');
    const cambio = computed(() => f.tipo === 'transf' && moedaDe.value !== moedaPara.value);
    const emReais = computed(() => { const v = lerNumero(f.valor), c = lerNumero(f.cotacao); return v > 0 && c > 0 ? F.fmtR(v * c) : '—'; });
    function usarFreq(l) {
      f.tipo = l.tipo; f.descricao = l.descricao; f.valor = String(l.parcela ? l.valor * l.parcela.total : l.valor).replace('.', ',');
      const c = fin.value.catPor[l.categoriaId]; if (c) { f.cat = c.paiId || c.id; f.sub = c.paiId ? c.id : ''; }
      f.origem = l.cartaoId ? 'k:' + l.cartaoId : `c:${l.contaId}:${l.moeda || 'BRL'}`;
    }
    async function salvar() {
      const v = lerNumero(f.valor);
      if (!(v > 0)) return avisar('Informe o valor');
      if (!f.data) return avisar('Informe a data');
      const ini = D.inicio.value?.data;
      if (ini && f.data < ini && !(await confirmar({ titulo: 'Data antes do início', texto: `A data é anterior ao início dos registros (${ini.split('-').reverse().join('/')}). O lançamento será salvo, mas não aparece nos totais. Continuar?`, ok: 'Continuar' }))) return;
      if (ed?.parcela && !(await confirmar({ titulo: 'Salvar alterações', texto: `As ${ed.parcela.total} parcelas serão refeitas com os novos dados.`, ok: 'Salvar' }))) return;
      if (f.tipo === 'transf') {
        if (!f.de || !f.para) return avisar('Escolha origem e destino');
        if (f.de === f.para) return avisar('Origem e destino iguais');
        const vp = cambio.value ? lerNumero(f.valorPara) : v;
        if (!(vp > 0)) return avisar('Informe o valor recebido no destino');
        if (ed) await F.excluirLanc(ed);
        await F.transferir({ data: f.data, descricao: f.descricao, obs: f.obs, de: ref2(f.de), para: ref2(f.para), valorDe: v, valorPara: vp, fixaId: f.fixaId });
      } else {
        if (!f.origem) return avisar('Escolha a conta ou o cartão');
        if (!f.descricao.trim()) return avisar('Informe a descrição');
        const c = lerNumero(f.cotacao);
        if (moedaOrigem.value === 'USD' && !(c > 0)) return avisar('Informe a cotação do dólar');
        const [t, id] = f.origem.split(':');
        if (ed) await F.excluirLanc(ed);
        await F.lancar({ tipo: f.tipo, data: f.data, descricao: f.descricao, obs: f.obs, valor: v, moeda: moedaOrigem.value, cotacao: c, categoriaId: f.sub || f.cat || null,
          contaId: t === 'c' ? id : null, cartaoId: t === 'k' ? id : null, parcelas: f.parcelas, fixaId: f.fixaId,
          fatura: t === 'k' && +f.parcelas === 1 && fatFixa && f.origem === origemInicial && f.data === dataIni ? fatFixa : null,
          ess: f.tipo === 'desp' && f.ess !== padrao.value ? f.ess : null, valeu: ed?.valeu ?? null, parcBanco: t === 'k' && +f.parcelas === 1 ? ed?.parcBanco : null });
      }
      avisar(ed ? 'Lançamento atualizado' : 'Lançado'); emit('fechar');
    }
    async function excluir() {
      if (!(await confirmar({ titulo: 'Excluir lançamento', texto: ed.parcela ? `Excluir as ${ed.parcela.total} parcelas desta compra?` : 'Excluir este lançamento?', ok: 'Excluir', perigo: true }))) return;
      await F.excluirLanc(ed); avisar('Lançamento excluído'); emit('fechar');
    }
    const padrao = computed(() => tipoCat(fin.value.catPor[f.cat])), nValor = computed(() => lerNumero(f.valor) || 0);
    const jaConta = ed?.cartaoId && F.mesDe(i.data) === F.mesDe(hojeStr()) ? valorNovo(ed.parcela ? { ...ed, parcela: { ...ed.parcela, n: 1 } } : ed) : 0; // ao editar, tira a própria compra da prévia
    const emo = (c) => emojiCat(c, fin.value.categorias);
    const simbolo = computed(() => (f.tipo === 'transf' ? moedaDe.value : moedaOrigem.value) === 'USD' ? 'US$' : 'R$');
    return { padrao, nValor, jaConta, emo, simbolo, ed, excluir, f, fin, cats, subs, opcoesOrigem, opcoesConta, opcoesCx, opcoesFatura, ehCartao, moedaOrigem, cambio, moedaDe, moedaPara, emReais, usarFreq, salvar, tom: F.tom };
  },
  template: `
  <Modal :titulo="ed ? 'Editar lançamento' : 'Novo lançamento'" @fechar="$emit('fechar')">
    <div class="lv-form">
    <div class="lv-tipos lv-f-tipos"><button v-for="[k, n] in [['desp','Despesa'],['rec','Receita'],['transf','Transferência']]" :key="k" :class="{ on: f.tipo===k, ['t-' + k]: true }" @click="f.tipo=k">{{ n }}</button></div>
    <label class="lv-f-valor" :class="'t-' + f.tipo"><span>{{ simbolo }}</span><input v-model="f.valor" inputmode="decimal" placeholder="0,00" autofocus aria-label="Valor"><small v-if="f.tipo==='transf'">saindo</small></label>
    <div v-if="!ed && f.tipo!=='transf' && fin.frequentes.length" class="lv-f-rec"><small>Recentes</small><div class="lv-f-chips"><button v-for="l in fin.frequentes" :key="l.id" class="lv-btn-p" @click="usarFreq(l)">{{ l.descricao }}</button></div></div>
    <label class="campo">Nome <input v-model="f.descricao" :placeholder="f.tipo==='transf' ? 'Ex.: Retirada, Conversão, Pagamento fatura' : 'Ex.: Mercado, Uber, Salário'"></label>
    <label class="campo">Descrição (opcional) <textarea v-model="f.obs" rows="2" placeholder="O que foi? Ex.: presente da mãe, peça do carro"></textarea></label>
    <template v-if="f.tipo!=='transf'">
      <div class="lv-f-lbl">Categoria</div>
      <div class="chips lv-f-cats"><button v-for="c in cats" :key="c.id" class="chip-cat" :style="f.cat===c.id ? { background: tom(c.hue, 0), borderColor: tom(c.hue, 0), color: '#161311' } : { borderColor: tom(c.hue, 0) }" @click="f.cat=c.id; f.sub=''">{{ emo(c) }} {{ c.nome }}</button></div>
      <div v-if="subs.length" class="chips"><button v-for="(s, i) in subs" :key="s.id" class="chip-cat" :style="f.sub===s.id ? { background: tom(s.hue, i + 1), borderColor: tom(s.hue, i + 1), color: '#161311' } : {}" @click="f.sub = f.sub===s.id ? '' : s.id">{{ emo(s) }} {{ s.nome }}</button></div>
      <div class="grade-2">
        <label class="campo">Conta ou cartão <select v-model="f.origem"><option value="" disabled>Escolha…</option><option v-for="o in opcoesOrigem" :key="o.v" :value="o.v">{{ o.t }}</option></select></label>
        <label class="campo">Data <input type="date" v-model="f.data"></label>
      </div>
      <label v-if="ehCartao" class="campo">Parcelas <select v-model="f.parcelas"><option v-for="n in [1,2,3,4,5,6,7,8,9,10,11,12,18,24]" :key="n" :value="String(n)">{{ n===1 ? 'À vista' : n + 'x' }}</option></select></label>
      <template v-if="f.tipo==='desp' && !f.fixaId"><Tipo :v="f.ess || padrao" @muda="f.ess = $event"></Tipo><PreviaTeto v-if="ehCartao && !ed?.parcBanco" :valor="nValor" :data="f.data" :parcelas="f.parcelas" :menos="jaConta"></PreviaTeto></template>
      <div v-if="moedaOrigem==='USD'" class="grade-2">
        <label class="campo">Cotação (R$ por US$) <input v-model="f.cotacao" inputmode="decimal"></label>
        <div class="campo"><span>Em reais</span><b class="num valor-conv">{{ emReais }}</b></div>
      </div>
    </template>
    <template v-else>
      <label class="campo">De <select v-model="f.de"><option value="" disabled>Escolha…</option><option v-for="o in [...opcoesConta, ...opcoesCx]" :key="o.v" :value="o.v">{{ o.t }}</option></select></label>
      <label class="campo">Para <select v-model="f.para"><option value="" disabled>Escolha…</option><option v-for="o in [...opcoesConta, ...opcoesCx, ...opcoesFatura]" :key="o.v" :value="o.v">{{ o.t }}</option></select></label>
      <label v-if="cambio" class="campo">Valor recebido ({{ moedaPara==='USD' ? 'US$' : 'R$' }}) — com a cotação real <input v-model="f.valorPara" inputmode="decimal"></label>
      <label class="campo">Data <input type="date" v-model="f.data"></label>
      <p class="dica ajuda">Transferências não contam como gasto nem receita. PJ → PF aparece como retirada na visão Pessoal.</p>
    </template>
    </div>
    <div class="acoes"><button v-if="ed" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
  </Modal>`
};
