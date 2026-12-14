// Finanças > configurações: contas, cartões, categorias, contas fixas, início e segurança.
import { AjCab } from './aj-ui.js';
import { ref, reactive, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { db, lerNumero, agora } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as P from '../servicos/pluggy-servico.js';
import { vivo } from '../db.js';
import * as F from '../servicos/fin-servico.js';
import { emojiCat } from './fin-catpicker.js';
import Seguranca from './fin-seguranca.js';
import { BancoConexoes } from './fin-banco.js';

const HUES = [0, 20, 35, 45, 55, 75, 95, 120, 150, 160, 175, 190, 210, 220, 240, 265, 280, 300, 330];

export default {
  components: { Modal, AjCab, Seguranca, BancoConexoes },
  props: { voltarTxt: { type: String, default: 'Finanças' } },
  emits: ['sair', 'aba'],
  setup(props, { emit }) {
    const { fin, D } = inject('fin');
    const sec = ref(sessionStorage.getItem('finAjSec') || '');
    const irSec = (k) => { sec.value = k; sessionStorage.setItem('finAjSec', k); window.scrollTo(0, 0); };
    const voltar = () => { if (sug.aberto) { sug.aberto = false; return; } if (sec.value) irSec(''); else emit('sair'); };
    const contas = computed(() => fin.value.todasContas);
    const cartoes = computed(() => fin.value.todosCartoes);
    const catsTopo = computed(() => fin.value.categorias.filter((c) => !c.paiId).sort((a, b) => (a.tipo > b.tipo ? 1 : a.tipo < b.tipo ? -1 : a.ordem - b.ordem)));
    const subsDe = (id) => fin.value.categorias.filter((c) => c.paiId === id).sort((a, b) => a.ordem - b.ordem);
    const fixas = computed(() => D.fixas.value.filter((f) => !f.excluido && !f.assinatura).sort((a, b) => (a.dia || 0) - (b.dia || 0)));
    const nomeConta = (id) => contas.value.find((c) => c.id === id)?.nome || cartoes.value.find((k) => k.id === id)?.nome || '—';

    // editor genérico
    const ed = reactive({ tipo: null, v: {} });
    const abrir = (tipo, v) => { ed.tipo = tipo; ed.v = JSON.parse(JSON.stringify(v)); };
    const num = (x) => (String(x ?? '').trim() === '' ? 0 : lerNumero(x));
    async function salvar() {
      const v = ed.v;
      if (!String(v.nome || '').trim()) return avisar('Informe o nome');
      try {
        if (ed.tipo === 'conta') {
          const moedas = v.usd ? ['BRL', 'USD'] : ['BRL'];
          await F.salvar.conta({ id: v.id, nome: v.nome.trim(), pessoa: v.pessoa, moedas, estilo: v.estilo, saldoInicial: { BRL: num(v.sBRL), USD: v.usd ? num(v.sUSD) : 0 } });
        } else if (ed.tipo === 'cartao') {
          const fe = parseInt(v.fechamento, 10), ve = parseInt(v.vencimento, 10);
          if (!(fe >= 1 && fe <= 31) || !(ve >= 1 && ve <= 31)) return avisar('Dias de fechamento e vencimento: 1 a 31');
          await F.salvar.cartao({ id: v.id, nome: v.nome.trim(), contaId: v.contaId, limite: num(v.limite), fechamento: fe, vencimento: ve, estilo: v.estilo });
        } else if (ed.tipo === 'categoria') {
          await F.salvar.categoria({ id: v.id, nome: v.nome.trim(), tipo: v.tipo, hue: +v.hue, paiId: null, orcamento: num(v.orcamento), pj: !!v.pj, emoji: (v.emoji || '').trim() || null });
          for (const s of subsDe(v.id || '')) if (s.hue !== +v.hue) await F.salvar.categoria({ id: s.id, hue: +v.hue });
        } else if (ed.tipo === 'sub') {
          await F.salvar.categoria({ id: v.id, nome: v.nome.trim(), tipo: v.tipo, hue: v.hue, paiId: v.paiId, orcamento: 0, pj: !!v.pj, emoji: (v.emoji || '').trim() || null, ordem: v.ordem ?? subsDe(v.paiId).length });
        } else if (ed.tipo === 'fixa') {
          const dia = parseInt(v.dia, 10), valor = num(v.valor);
          if (!(dia >= 1 && dia <= 31) || !(valor > 0) || !v.origem) return avisar('Preencha valor, dia e conta');
          const [t, id, moeda] = v.origem.split(':');
          await F.salvar.fixa({ id: v.id, nome: v.nome.trim(), tipo: v.tipoF, valor, moeda: moeda || 'BRL', dia, contaId: t === 'c' ? id : null, cartaoId: t === 'k' ? id : null, categoriaId: v.categoriaId || null });
        }
        ed.tipo = null; avisar('Salvo');
      } catch (e) { avisar('Erro: ' + e.message); }
    }
    async function excluir() {
      const mapa = { conta: 'fContas', cartao: 'fCartoes', categoria: 'fCategorias', sub: 'fCategorias', fixa: 'fFixas' };
      if (!(await confirmar({ titulo: 'Excluir', texto: `Excluir “${ed.v.nome}”? Lançamentos já feitos continuam no histórico.`, ok: 'Excluir', perigo: true }))) return;
      await F.excluir(mapa[ed.tipo], ed.v.id); ed.tipo = null;
    }
    const novaConta = () => abrir('conta', { nome: '', pessoa: 'PF', usd: false, estilo: 'marinho', sBRL: '0', sUSD: '0' });
    const editarConta = (c) => abrir('conta', { id: c.id, nome: c.nome, pessoa: c.pessoa, usd: (c.moedas || []).includes('USD'), estilo: c.estilo, sBRL: String(c.saldoInicial?.BRL || 0), sUSD: String(c.saldoInicial?.USD || 0) });
    const novoCartao = () => abrir('cartao', { nome: '', contaId: contas.value[0]?.id, limite: '', fechamento: '', vencimento: '', estilo: 'marinho' });
    const editarCartao = (k) => abrir('cartao', { id: k.id, nome: k.nome, contaId: k.contaId, limite: String(k.limite || ''), fechamento: String(k.fechamento || ''), vencimento: String(k.vencimento || ''), estilo: k.estilo });
    const novaCat = (tipo) => abrir('categoria', { nome: '', tipo, hue: HUES[Math.floor(Math.random() * HUES.length)], orcamento: '', pj: false });
    const editarCat = (c) => abrir('categoria', { id: c.id, nome: c.nome, emoji: c.emoji || '', tipo: c.tipo, hue: c.hue, orcamento: String(c.orcamento || ''), pj: c.pj });
    const novaSub = (c) => abrir('sub', { nome: '', tipo: c.tipo, hue: c.hue, paiId: c.id, pj: c.pj });
    const editarSub = (s) => abrir('sub', { ...s });
    const opcoesOrigem = computed(() => [...cartoes.value.map((k) => ({ v: 'k:' + k.id, t: k.nome + ' (crédito)' })), ...contas.value.flatMap((c) => (c.moedas || ['BRL']).map((m) => ({ v: `c:${c.id}:${m}`, t: c.nome + ((c.moedas || ['BRL']).length > 1 ? (m === 'USD' ? ' · US$' : ' · R$') : '') })))]);
    const catsOpc = computed(() => fin.value.categorias.filter((c) => c.tipo === (ed.v.tipoF === 'rec' ? 'rec' : 'desp')).sort((a, b) => (a.paiId || a.id).localeCompare(b.paiId || b.id) || (a.paiId ? 1 : -1)).map((c) => ({ id: c.id, t: c.paiId ? '   › ' + c.nome : c.nome })));
    const novaFixa = () => abrir('fixa', { nome: '', tipoF: 'desp', valor: '', dia: '', origem: '', categoriaId: '' });
    const editarFixa = (f) => abrir('fixa', { id: f.id, nome: f.nome, tipoF: f.tipo, valor: String(f.valor), dia: String(f.dia), origem: f.cartaoId ? 'k:' + f.cartaoId : `c:${f.contaId}:${f.moeda || 'BRL'}`, categoriaId: f.categoriaId || '' });

    const inicio = ref(D.inicio.value?.data || F.INICIO_PADRAO);
    async function salvarInicio() { await db.meta.put({ chave: 'finInicio', data: inicio.value || '', atualizadoEm: agora() }); avisar('Início salvo'); }
    const cfgP = vivo(() => P.lerCfgPluggy(), { mapa: {}, contas: [] });
    const bancoInfo = computed(() => { const its = cfgP.value?.contas || []; const cs = its.flatMap((it) => it.contas || []); return { n: cs.length, erro: its.some((it) => it.erro), semVinculo: cs.filter((c) => !(cfgP.value?.mapa || {})[c.id]).length }; });
    const secoes = computed(() => [
      { k: 'contas', n: 'Contas', ic: '🏦', info: contas.value.length + ' conta(s)', alerta: '' },
      { k: 'cartoes', n: 'Cartões de crédito', ic: '💳', info: cartoes.value.length + ' cartão(ões)', alerta: cartoes.value.some((k) => !k.fechamento || !k.vencimento) ? 'datas a configurar' : '' },
      { k: 'cats', n: 'Categorias', ic: '🏷️', info: catsTopo.value.length + ' categorias', alerta: '' },
      { k: 'fixas', n: 'Contas fixas', ic: '📅', info: fixas.value.length + ' fixa(s)', alerta: '' },
      { k: 'banco', n: 'Banco conectado', ic: '🔗', info: bancoInfo.value.n ? bancoInfo.value.n + ' conta(s) do banco' : 'nenhuma conexão', alerta: bancoInfo.value.erro ? 'erro na conexão' : bancoInfo.value.semVinculo ? bancoInfo.value.semVinculo + ' sem vínculo' : '' },
      { k: 'geral', n: 'Geral e segurança', ic: '🔒', info: 'início dos registros, senha', alerta: '' }]);
    const tituloSec = computed(() => secoes.value.find((x) => x.k === sec.value)?.n || 'Ajustes de Finanças');
    // categorias sugeridas (mesmo estilo de Compras): tudo editável antes de criar; nomes iguais são reaproveitados
    const SUG = [['desp','🏠','Moradia',265,['Aluguel','Condomínio','Energia','Água','Internet','Gás','Manutenção']],['desp','🛒','Mercado',150,['Supermercado','Feira','Açougue','Padaria']],['desp','🍽️','Alimentação fora',20,['Restaurante','Delivery','Café','Lanches']],
      ['desp','🚗','Transporte',210,['Uber','Combustível','Ônibus','Estacionamento','Manutenção do carro']],['desp','🩺','Saúde',0,['Farmácia','Consultas','Plano de saúde','Exames','Academia']],['desp','🐾','Lua (pet)',35,['Ração','Remédios','Veterinário','Banho','Petiscos e brinquedos']],
      ['desp','🎓','Educação',190,['Pós-graduação','Livros','Cursos','Idiomas']],['desp','🎉','Lazer',300,['Viagem','Passeios','Jogos','Shows e cinema']],['desp','📺','Assinaturas',330,['Streaming','Apps','IA','Música']],
      ['desp','🛍️','Compras',280,['Roupas','Eletrônicos','Casa','Presentes']],['desp','💇','Cuidados pessoais',315,['Cabelo','Cosméticos','Estética']],['desp','🛡️','Seguros',235,['Seguro do carro','Seguro de vida','Seguro residencial']],
      ['desp','🧾','Taxas e impostos',55,['IOF','Tarifas','IPVA','IPTU']],['desp','💝','Doações',345,['Doações','Ajuda à família']],
      ['rec','💼','Consultoria',160,['Salário']],['rec','📈','Rendimentos',95,['Caixinhas','Investimentos']],['rec','↩️','Reembolsos',75,[]],['rec','🛒','Vendas',125,['Itens usados']],['rec','🎁','Presentes recebidos',335,[]]];
    const nk = (t) => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const sug = reactive({ aberto: false, lista: [] });
    function abrirSug() {
      sug.lista = SUG.map(([tipo, emoji, nome, hue, subs]) => { const ex = catsTopo.value.find((c) => c.tipo === tipo && nk(c.nome) === nk(nome)); return { tipo, emoji, nome, hue, on: true, existe: !!ex, subs: subs.map((x) => ({ nome: x, on: true, existe: !!ex && subsDe(ex.id).some((y) => nk(y.nome) === nk(x)) })), nova: '' }; });
      sug.aberto = true; window.scrollTo(0, 0);
    }
    const addSub = (c) => { if (!c.nova.trim()) return; c.subs.push({ nome: c.nova.trim(), on: true, existe: false }); c.nova = ''; };
    const resumoSug = computed(() => { const cs = sug.lista.filter((c) => c.on); return { c: cs.filter((c) => !c.existe).length, s: cs.reduce((a, c) => a + c.subs.filter((x) => x.on && !x.existe && x.nome.trim()).length, 0) }; });
    async function aplicarSug() {
      if (!(await confirmar({ titulo: 'Criar categorias', texto: `Criar ${resumoSug.value.c} categoria(s) e ${resumoSug.value.s} subcategoria(s)? As que já existem são reaproveitadas; nada é apagado.`, ok: 'Criar' }))) return;
      for (const c of sug.lista.filter((x) => x.on && x.nome.trim())) {
        let top = catsTopo.value.find((x) => x.tipo === c.tipo && nk(x.nome) === nk(c.nome)), topId = top?.id;
        if (!top) topId = await F.salvar.categoria({ nome: c.nome.trim(), tipo: c.tipo, hue: c.hue, paiId: null, orcamento: 0, pj: false, emoji: c.emoji || null });
        if (!topId) { await new Promise((r) => setTimeout(r, 50)); topId = D.categorias.value.find((x) => !x.excluido && !x.paiId && x.tipo === c.tipo && nk(x.nome) === nk(c.nome))?.id; }
        if (!topId) continue;
        let i = subsDe(topId).length;
        for (const x of c.subs.filter((y) => y.on && y.nome.trim())) if (!subsDe(topId).some((y) => nk(y.nome) === nk(x.nome))) await F.salvar.categoria({ nome: x.nome.trim(), tipo: c.tipo, hue: c.hue, paiId: topId, orcamento: 0, pj: false, emoji: null, ordem: i++ });
      }
      sug.aberto = false; avisar('Categorias criadas');
    }
    function novoDaSec() { ({ contas: novaConta, cartoes: novoCartao, cats: () => novaCat('desp'), fixas: novaFixa })[sec.value]?.(); }
    const temNovo = computed(() => ['contas', 'cartoes', 'cats', 'fixas'].includes(sec.value));
    const emo = (c) => emojiCat({ ...c, emoji: c.emoji || null }, D.categorias.value);
    return { sug, abrirSug, addSub, resumoSug, aplicarSug, irSec, voltar, secoes, tituloSec, novoDaSec, temNovo, emo, sec, contas, cartoes, catsTopo, subsDe, fixas, nomeConta, ed, abrir, salvar, excluir, novaConta, editarConta, novoCartao, editarCartao, novaCat, editarCat, novaSub, editarSub,
      opcoesOrigem, catsOpc, novaFixa, editarFixa, inicio, salvarInicio, ESTILOS: Object.keys(F.ESTILOS_CONTA), GRAD: F.ESTILOS_CONTA, HUES, tom: F.tom, fmtR: F.fmtR, fmtU: F.fmtU };
  },
  template: `
  <div class="lv-aj ap">
    <AjCab :voltar="sug.aberto ? 'Categorias' : sec ? 'Finanças' : voltarTxt" area="POSTO DE TROCA" :titulo="sec ? tituloSec : 'Finanças'" :sub="sec ? '' : 'Contas, cartões, categorias e segurança.'" @voltar="voltar"></AjCab>
    <section v-if="sec && temNovo && !sug.aberto" class="ap-sec"><div class="ap-card"><button class="ap-l ap-add" @click="novoDaSec">Novo</button></div></section>

    <template v-if="!sec">
      <section class="ap-sec"><h3>Cadastros</h3><div class="ap-card">
        <button v-for="x in secoes" :key="x.k" class="ap-l" @click="irSec(x.k)"><span class="ap-ic" aria-hidden="true">{{ x.ic }}</span><span class="ap-t"><b>{{ x.n }}</b><small>{{ x.info }}</small><small v-if="x.alerta" class="ap-al">● {{ x.alerta }}</small></span><span class="ap-ch">›</span></button>
      </div></section>
      <section class="ap-sec"><h3>Telas de acompanhamento</h3><div class="ap-card">
        <button v-for="x in [['cartoes', '💳', 'Faturas dos cartões', 'compras e faturas por cartão'], ['cat', '🏷️', 'Gastos por categoria', 'o mês por categoria e subcategoria'], ['metas', '🐷', 'Caixinhas', 'guardar para objetivos'], ['assin', '🔁', 'Assinaturas', 'serviços recorrentes'], ['banco', '🔗', 'Banco: revisar lançamentos', 'o que veio do banco espera sua confirmação']]" :key="x[0]" class="ap-l" @click="$emit('aba', x[0])"><span class="ap-ic" aria-hidden="true">{{ x[1] }}</span><span class="ap-t"><b>{{ x[2] }}</b><small>{{ x[3] }}</small></span><span class="ap-ch">›</span></button>
      </div></section>
    </template>

    <section v-else-if="sec==='contas'" class="lv-pag">
      <button v-for="c in contas" :key="c.id" class="lv-aj-row" @click="editarConta(c)"><i class="lv-pt" :style="{ background: GRAD[c.estilo] }"></i><span class="lv-aj-t"><b>{{ c.nome }} <em class="lv-etq">{{ c.pessoa }}</em></b><small>{{ (c.moedas || ['BRL']).join(' + ') }} · saldo inicial {{ fmtR(c.saldoInicial?.BRL || 0) }}{{ (c.moedas || []).includes('USD') ? ' / ' + fmtU(c.saldoInicial?.USD || 0) : '' }}</small></span><span class="lv-aj-s">›</span></button>
      <p v-if="!contas.length" class="suave pequeno">Nenhuma conta. Toque em +.</p>
    </section>
    <section v-else-if="sec==='cartoes'" class="lv-pag">
      <button v-for="k in cartoes" :key="k.id" class="lv-aj-row" @click="editarCartao(k)"><i class="lv-pt" :style="{ background: GRAD[k.estilo] }"></i><span class="lv-aj-t"><b>{{ k.nome }}</b><small :class="{ 'lv-med': !k.fechamento }">{{ k.fechamento ? 'fecha dia ' + k.fechamento + ' · vence dia ' + k.vencimento : '● datas não configuradas' }}</small><small>limite {{ k.limite ? fmtR(k.limite, 0) : '—' }} · paga com {{ nomeConta(k.contaId) }}</small></span><span class="lv-aj-s">›</span></button>
      <p v-if="!cartoes.length" class="suave pequeno">Nenhum cartão. Toque em +.</p>
    </section>
    <template v-else-if="sec==='cats' && sug.aberto">
      <p class="dica ajuda">Desmarque o que não quer, renomeie e acrescente subcategorias. Nada é criado até você confirmar. ✓ = já existe e será reaproveitada.</p>
      <section v-for="c in sug.lista" :key="c.tipo + c.nome" class="cm-pag cm-sug" :class="{ off: !c.on }">
        <div class="cm-sug-cab"><input type="checkbox" v-model="c.on" :aria-label="'Incluir ' + c.nome"><input v-model="c.emoji" class="cm-sug-emo" maxlength="4" aria-label="Emoji"><input v-model="c.nome" class="cm-sug-nome" aria-label="Nome da categoria"><small class="lv-etq">{{ c.tipo==='rec' ? 'receita' : 'despesa' }}</small><small v-if="c.existe" class="cm-ok">✓ existe</small></div>
        <div v-if="c.on" class="cm-sug-subs">
          <label v-for="(x, i) in c.subs" :key="i" class="cm-sug-sub" :class="{ off: !x.on }"><input type="checkbox" v-model="x.on"><input v-model="x.nome" aria-label="Subcategoria"><small v-if="x.existe" class="cm-ok">✓</small></label>
          <div class="cm-sug-add"><input v-model="c.nova" placeholder="+ subcategoria" @keyup.enter="addSub(c)"><button class="cm-btn-p" @click="addSub(c)">adicionar</button></div>
        </div>
      </section>
      <div class="cm-sug-rod"><span>{{ resumoSug.c }} categoria(s) e {{ resumoSug.s }} subcategoria(s) novas</span><button class="btn primario" @click="aplicarSug">Criar</button></div>
    </template>
    <template v-else-if="sec==='cats'">
      <button class="cm-sug-bt" @click="abrirSug">✨ Adicionar categorias sugeridas<small>escolha e edite antes de criar</small></button>
      <section v-for="[tp, rot] in [['desp','Despesas'],['rec','Receitas']]" :key="tp" class="lv-pag">
        <div class="lv-tit-l"><h3 class="lv-tit">{{ rot }}</h3><button class="lv-link" @click="novaCat(tp)">+ categoria</button></div>
        <div v-for="c in catsTopo.filter((x) => x.tipo===tp)" :key="c.id" class="lv-aj-cat">
          <button class="lv-aj-row" @click="editarCat(c)"><i class="lv-pt" :style="{ background: tom(c.hue, 0) }"></i><span class="lv-aj-t"><b>{{ emo(c) }} {{ c.nome }}</b><small>{{ c.pj ? 'PJ · ' : '' }}{{ c.orcamento ? 'orçamento ' + fmtR(c.orcamento, 0) : 'sem orçamento' }} · {{ subsDe(c.id).length }} sub</small></span><span class="lv-aj-s">›</span></button>
          <div class="lv-aj-subs"><button v-for="(s2, i) in subsDe(c.id)" :key="s2.id" class="lv-aj-sub" :style="{ borderColor: tom(c.hue, i + 1) }" @click="editarSub(s2)">{{ emo(s2) }} {{ s2.nome }}</button><button class="lv-aj-sub novo" @click="novaSub(c)">+ sub</button></div>
        </div>
      </section>
    </template>
    <section v-else-if="sec==='fixas'" class="lv-pag">
      <p v-if="!fixas.length" class="suave pequeno">Nenhuma conta fixa. Ex.: aluguel, internet, salário. (Assinaturas ficam na aba Assinaturas.)</p>
      <button v-for="x in fixas" :key="x.id" class="lv-l lv-venc lv-aj-fx" @click="editarFixa(x)"><small class="num lv-dia">{{ String(x.dia).padStart(2, '0') }}</small><span>{{ x.nome }} <em class="lv-etq">{{ x.tipo==='rec' ? 'receber' : 'pagar' }}</em></span><i></i><b class="num" :class="{ 'lv-ent': x.tipo==='rec' }">{{ x.moeda==='USD' ? fmtU(x.valor) : fmtR(x.valor, 0) }}</b></button>
      <small class="suave">Contas a pagar aparecem nos Vencimentos do Resumo e como lembrete na Rotina no dia, se ainda não pagas.</small>
    </section>
    <section v-else-if="sec==='banco'" class="lv-pag"><BancoConexoes></BancoConexoes></section>
    <template v-else>
      <section class="lv-pag pilha"><p><b>Registros desde:</b> {{ inicio ? inicio.split('-').reverse().join('/') : '—' }}</p><p class="dica ajuda">O saldo inicial de cada conta (seção Contas) é o saldo nessa data. Para começar o ano limpo, use Configurações › Início e limpeza › Apagar histórico (Finanças): os lançamentos antigos saem e os saldos continuam iguais. O banco não importa mais histórico antigo.</p></section>
      <section class="lv-pag"><Seguranca></Seguranca></section>
    </template>

    <Modal v-if="ed.tipo" :titulo="({ conta: 'Conta', cartao: 'Cartão de crédito', categoria: 'Categoria', sub: 'Subcategoria', fixa: 'Conta fixa' })[ed.tipo]" @fechar="ed.tipo=null">
      <label class="campo">Nome <input v-model="ed.v.nome" autofocus></label>
      <template v-if="ed.tipo==='conta'">
        <div class="abas-seg"><button :class="{ ativo: ed.v.pessoa==='PF' }" @click="ed.v.pessoa='PF'">Pessoal (PF)</button><button :class="{ ativo: ed.v.pessoa==='PJ' }" @click="ed.v.pessoa='PJ'">Empresa (PJ)</button></div>
        <label class="entre"><span>Também tem saldo em dólar (US$)</span><input type="checkbox" v-model="ed.v.usd" class="check-g"></label>
        <div class="grade-2"><label class="campo">Saldo inicial R$ <input v-model="ed.v.sBRL" inputmode="decimal"></label><label v-if="ed.v.usd" class="campo">Saldo inicial US$ <input v-model="ed.v.sUSD" inputmode="decimal"></label></div>
      </template>
      <template v-if="ed.tipo==='cartao'">
        <label class="campo">Paga a fatura com <select v-model="ed.v.contaId"><option v-for="c in contas" :key="c.id" :value="c.id">{{ c.nome }}</option></select></label>
        <div class="grade-2"><label class="campo">Dia do fechamento <input v-model="ed.v.fechamento" inputmode="numeric"></label><label class="campo">Dia do vencimento <input v-model="ed.v.vencimento" inputmode="numeric"></label></div>
        <label class="campo">Limite (R$) <input v-model="ed.v.limite" inputmode="decimal"></label>
      </template>
      <div v-if="ed.tipo==='conta' || ed.tipo==='cartao'" class="estilos"><button v-for="e in ESTILOS" :key="e" :style="{ background: GRAD[e] }" :class="{ on: ed.v.estilo===e }" @click="ed.v.estilo=e" :aria-label="'Cor ' + e"></button></div>
      <label v-if="ed.tipo==='categoria' || ed.tipo==='sub'" class="campo">Emoji (opcional; vazio = automático {{ emo(ed.v) }}) <input v-model="ed.v.emoji" maxlength="4"></label>
      <template v-if="ed.tipo==='categoria'">
        <div class="estilos"><button v-for="h in HUES" :key="h" :style="{ background: tom(h, 0) }" :class="{ on: +ed.v.hue===h }" @click="ed.v.hue=h" :aria-label="'Cor ' + h"></button></div>
        <label v-if="ed.v.tipo==='desp'" class="campo">Orçamento mensal (R$, opcional) <input v-model="ed.v.orcamento" inputmode="decimal"></label>
        <label v-if="ed.v.tipo==='desp'" class="entre"><span>Despesa da empresa (PJ)</span><input type="checkbox" v-model="ed.v.pj" class="check-g"></label>
      </template>
      <template v-if="ed.tipo==='fixa'">
        <div class="abas-seg"><button :class="{ ativo: ed.v.tipoF==='desp' }" @click="ed.v.tipoF='desp'">A pagar</button><button :class="{ ativo: ed.v.tipoF==='rec' }" @click="ed.v.tipoF='rec'">A receber</button></div>
        <div class="grade-2"><label class="campo">Valor <input v-model="ed.v.valor" inputmode="decimal"></label><label class="campo">Dia <input v-model="ed.v.dia" inputmode="numeric"></label></div>
        <label class="campo">Conta ou cartão <select v-model="ed.v.origem"><option value="" disabled>Escolha…</option><option v-for="o in opcoesOrigem" :key="o.v" :value="o.v">{{ o.t }}</option></select></label>
        <label class="campo">Categoria <select v-model="ed.v.categoriaId"><option value="">—</option><option v-for="c in catsOpc" :key="c.id" :value="c.id">{{ c.t }}</option></select></label>
      </template>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.tipo=null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
