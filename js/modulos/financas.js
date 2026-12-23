// Módulo Finanças: senha, visões (Pessoal | Empresa | Tudo), abas e lançamento.
import { ref, computed, provide, onMounted, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';
import * as CDI from '../servicos/cdi-servico.js';
import Resumo from './fin-resumo.js';
import { Lancamentos, Categorias, Metas } from './fin-listas.js';
import Lancar from './fin-lancar.js';
import Config from './fin-config.js';
import Assinaturas from './fin-assinaturas.js';
import Banco from './fin-banco.js';
import Cartoes from './fin-cartoes.js';
import Senha from './fin-senha.js';
import { FinHoje, FinPlanejar, FinAnalises, FinInvest } from './fin-fase3.js';
import Estoque from './estoque.js';
import FinContas from './fin-contas.js';
import Gasto from './fin-gasto.js';
import FinFixas from './fin-fixas.js';
import { FinPlanoAno, FinRevisao, FinTipos } from './fin-2027.js';
import * as C from '../servicos/cripto-servico.js';

const AMP = `<svg viewBox="0 0 86 120" aria-hidden="true"><rect x="10" y="2" width="66" height="6" rx="3" fill="#D4AF37"/><rect x="10" y="112" width="66" height="6" rx="3" fill="#D4AF37"/><path d="M16 10h54c0 22-18 32-24 50 6 18 24 28 24 50H16c0-22 18-32 24-50-6-18-24-28-24-50z" fill="none" stroke="#D4AF37" stroke-width="3"/><path d="M24 26h38c-3 10-12 16-19 28-7-12-16-18-19-28z" fill="#A78BFA"/><path d="M22 108c2-14 13-20 21-26 8 6 19 12 21 26z" fill="#E8CF7A"/></svg>`;

export default {
  emits: ['ir'],
  components: { Resumo, Lancamentos, Categorias, Metas, Lancar, Config, Assinaturas, Banco, Cartoes, Senha, FinHoje, FinPlanejar, FinAnalises, FinInvest, Estoque, FinContas, Gasto, FinFixas, FinPlanoAno, FinRevisao, FinTipos },
  setup(props, { emit }) {
    // ----- senha (criptografia) -----
    const liberado = computed(() => C.estado.carregado && C.estado.ativo && C.estado.aberto);
    // ----- dados -----
    const D = {
      contas: vivo(() => db.fContas.toArray(), []), cartoes: vivo(() => db.fCartoes.toArray(), []),
      categorias: vivo(() => db.fCategorias.toArray(), []), caixinhas: vivo(() => db.fCaixinhas.toArray(), []),
      fixas: vivo(() => db.fFixas.toArray(), []), lancs: vivo(() => db.fLanc.toArray(), []),
      inicio: vivo(() => db.meta.get('finInicio'), null)
    };
    const cfgPl = vivo(() => db.meta.get('pluggyCfg'), null);
    const alertaAj = computed(() => D.cartoes.value.some((k) => !k.excluido && (!k.fechamento || !k.vencimento)) || (cfgPl.value?.contas || []).some((it) => it.erro));
    const pendBanco = vivo(() => db.fImport.where('status').equals('pendente').count().catch(() => 0), 0);
    const cot = ref({ valor: 5.3, antiga: true });
    onMounted(async () => { cot.value = await F.cotacaoDolar(); });
    watch(liberado, (v) => { if (v) F.garantirFinancas().catch(() => {}); }, { immediate: true });
    const visao = ref('tudo'); // visão única desde 06/12 (pessoal + empresa juntos; a empresa só aparece em impostos e contabilidade)
    const mes = ref(F.mesDe(hojeStr()));
    const aba = ref(({ resumo: 'hoje', cat: 'analises', assin: 'fixas' })[sessionStorage.getItem('finAba')] || sessionStorage.getItem('finAba') || 'hoje');
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('finAba', k); };
    const mudarVisao = (k) => { visao.value = k; sessionStorage.setItem('finVisao', k); };
    const cdiV = vivo(() => CDI.lerCDI(), null);
    CDI.atualizarCDI().catch(() => {});
    const fin = computed(() => F.criarFin({ cdi: cdiV.value?.fatores, contas: D.contas.value, cartoes: D.cartoes.value, categorias: D.categorias.value, caixinhas: D.caixinhas.value, fixas: D.fixas.value,
      lancs: D.lancs.value, cotacao: cot.value.valor, hoje: hojeStr(), inicio: D.inicio.value?.data || '' }, visao.value, mes.value));

    // ----- lançamento (modal) -----
    const form = ref(null); // null = fechado; objeto = valores iniciais
    const abrirLanc = (inicial = {}) => { form.value = { ...inicial }; };
    // vindo da Lista de compras: "Lançar gasto"
    const pend = sessionStorage.getItem('finNovo');
    if (pend) { sessionStorage.removeItem('finNovo'); try { form.value = JSON.parse(pend); } catch { /* ignora */ } }
    const config = ref(sessionStorage.getItem('finAjAberto') === '1');
    const deAj = ref(sessionStorage.getItem('ajDe') === 'financas'); if (deAj.value) sessionStorage.removeItem('ajDe');
    const sairConfig = () => { config.value = false; if (deAj.value) { deAj.value = false; emit('ir', 'mais'); } };
    watch(config, (v) => { sessionStorage.setItem('finAjAberto', v ? '1' : ''); if (!v) sessionStorage.removeItem('finAjSec'); });
    const finDe = (m) => F.criarFin({ cdi: cdiV.value?.fatores, contas: D.contas.value, cartoes: D.cartoes.value, categorias: D.categorias.value, caixinhas: D.caixinhas.value, fixas: D.fixas.value,
      lancs: D.lancs.value, cotacao: cot.value.valor, hoje: hojeStr(), inicio: D.inicio.value?.data || '' }, visao.value, m);
    provide('fin', { finDe, fin, D, cot, visao, mes, irAba: (k) => { aba.value = k; sessionStorage.setItem('finAba', k); }, abrirLanc, abrirConfig: () => { config.value = true; } });
    const mudarMes = (n) => { mes.value = F.addMes(mes.value, n); };
    const inicioTxt = computed(() => { const d = D.inicio.value?.data; return d && hojeStr() < d ? d.split('-').reverse().join('/') : ''; });
    // Compras dentro de Finanças: lista e despensa funcionam sem a senha; o limite de Mercado aparece quando Finanças está aberta
    // v2.29.0 (protótipo aprovado em 15/12): Hoje · Lançamentos · Metas · Contas · ⋯ (o resto mora no ⋯)
    const ABAS = [['hoje', 'Hoje'], ['lanc', 'Lançamentos'], ['metas', 'Metas'], ['contas', 'Contas'], ['mais', '⋯']];
    // v2.30.0: ⋯ em grade (Categorias entrou em Análises; Assinaturas e fixas viraram "Contas do mês")
    const MAIS = { planejar: 'Planejar o mês', cartoes: 'Faturas', fixas: 'Contas do mês', analises: 'Análises', banco: 'Banco', compras: 'Compras', invest: 'Investimentos', plano: 'Plano do ano', revisao: 'Revisão de domingo', tipos: 'Essencial × supérfluo' };
    const GRADE = [['Todo mês', [['planejar', '🧭', 'renda, contas do mês e limites'], ['cartoes', '💳', 'cartões, limite e parcelas'], ['fixas', '📆', 'fixas e assinaturas juntas'], ['analises', '📊', 'categorias, 6 meses, o que mudou']]],
      ['Plano', [['plano', '🎯', 'teto do cartão e reserva, mês a mês'], ['revisao', '🔎', '5 passos, todo domingo'], ['tipos', '⚖️', 'o tipo de cada categoria']]],
      ['Quando precisar', [['banco', '🏦', 'importados para conferir'], ['compras', '🛒', 'lista e despensa'], ['invest', '📈', 'reserva e longo prazo'], ['ajustes', '⚙️', 'contas, cartões, categorias, senha']]]];
    const abrirMais = (k) => (k === 'ajustes' ? (config.value = true) : irAba(k));
    const gasto = ref(false);
    // 06/12: Faturas, Categorias, Caixinhas, Assinaturas e Banco moram em Ajustes de Finanças (abrem com '‹ Ajustes')

    const abrirDosAjustes = (k) => { config.value = false; aba.value = k; sessionStorage.setItem('finAba', k); window.scrollTo(0, 0); };
    const comMes = computed(() => ['lanc', 'analises'].includes(aba.value));
    const mercado = computed(() => { if (!liberado.value) return null; const f = F.mesDe(hojeStr()) === mes.value ? fin.value : null; const c = f?.categoriasV.find((x) => /mercado|supermercado/i.test(x.nome) && x.orcamento > 0); return c ? { usado: c.total, limite: c.orcamento, sobra: c.orcamento - c.total } : null; });
    return { deAj, sairConfig, MAIS, GRADE, abrirMais, gasto, abrirDosAjustes, ABAS, comMes, mercado, fmtR: F.fmtR, alertaAj, pendBanco, inicioTxt, AMP, liberado, visao, mudarVisao, aba, irAba, fin, mes, mudarMes, nomeMes: F.nomeMes, form, abrirLanc, config, avisar };
  },
  template: `
  <section v-if="!liberado && aba === 'compras'" class="pilha fin livro">
    <div class="f3-bloq"><span>Finanças bloqueada · Compras funciona sem senha</span><button class="tj-btn2" @click="irAba('hoje')">Desbloquear</button></div>
    <Estoque @ir="$emit('ir', $event)"></Estoque>
  </section>
  <template v-else-if="!liberado"><Senha :amp="AMP"></Senha><p class="f3-semsenha"><button class="fc-link" @click="irAba('compras')">Abrir Compras (lista e despensa) sem senha</button></p></template>

  <section v-else-if="config" class="pilha fin livro">
    <Config :voltar-txt="deAj ? 'Ajustes' : 'Finanças'" @sair="sairConfig" @aba="abrirDosAjustes"></Config>
  </section>

  <section v-else class="pilha fin livro">
    <div class="lv-topo">
      <span></span>
      <span class="topo-acoes"><button class="btn-engr lv-aj-btn" @click="config=true" aria-label="Ajustes de Finanças"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="18" r="2"/></svg><i v-if="alertaAj || pendBanco" class="dot-aviso"></i></button></span>
    </div>
    <p v-if="inicioTxt" class="aviso-inicio">Os registros começam em {{ inicioTxt }}. Lançamentos com data anterior não aparecem (altere em Ajustes › Geral).</p>
    <div v-if="MAIS[aba]" class="f3-voltaj"><button class="btn-voltar" @click="irAba('mais')">‹ Mais</button><b>{{ MAIS[aba] }}</b></div>
    <nav v-else class="lv-marc" aria-label="Seções de Finanças">
      <button v-for="[k, n] in ABAS" :key="k" :class="{ on: aba===k }" :aria-label="k === 'mais' ? 'Mais seções' : null" @click="irAba(k)">{{ n }}<b v-if="k==='mais' && pendBanco" class="lv-badge">{{ pendBanco }}</b></button>
    </nav>
    <div v-if="comMes" class="lv-folha-cab"><button class="lv-seta" @click="mudarMes(-1)" aria-label="Mês anterior">‹</button><div class="lv-mes"><b>{{ nomeMes(mes) }}</b><small>folha {{ +mes.slice(5, 7) }} · {{ ({ pf: 'livro pessoal', pj: 'livro da empresa', tudo: 'livro consolidado' })[visao] }}</small></div><button class="lv-seta" @click="mudarMes(1)" aria-label="Próximo mês">›</button></div>
    <FinHoje v-if="aba==='hoje'"></FinHoje>
    <FinPlanejar v-else-if="aba==='planejar'"></FinPlanejar>
    <template v-else-if="aba==='analises'"><Categorias></Categorias><FinAnalises></FinAnalises></template>
    <FinFixas v-else-if="aba==='fixas'"></FinFixas>
    <FinPlanoAno v-else-if="aba==='plano'"></FinPlanoAno>
    <FinRevisao v-else-if="aba==='revisao'"></FinRevisao>
    <FinTipos v-else-if="aba==='tipos'"></FinTipos>
    <FinInvest v-else-if="aba==='invest'"></FinInvest>
    <template v-else-if="aba==='compras'">
      <section v-if="mercado" class="f3-card f3-merc"><span class="tj-et">LIMITE DE MERCADO</span><small>{{ fmtR(mercado.usado, 0) }} de {{ fmtR(mercado.limite, 0) }} este mês · {{ mercado.sobra >= 0 ? 'sobram ' + fmtR(mercado.sobra, 0) : 'passou ' + fmtR(-mercado.sobra, 0) }}</small></section>
      <Estoque @ir="$emit('ir', $event)"></Estoque>
    </template>
    <Lancamentos v-else-if="aba==='lanc'"></Lancamentos>
    <Banco v-else-if="aba==='banco'"></Banco>
    <Cartoes v-else-if="aba==='cartoes'"></Cartoes>
    <FinContas v-else-if="aba==='contas'"></FinContas>
    <div v-else-if="aba==='mais'"><template v-for="[g, itens] in GRADE" :key="g"><div class="f4-rot"><span>{{ g }}</span></div>
      <div class="f4-mais"><button v-for="[k, ic, sub] in itens" :key="k" class="f3-card f5-it" @click="abrirMais(k)"><i aria-hidden="true">{{ ic }}</i><b>{{ k === 'ajustes' ? 'Ajustes' : MAIS[k] }}</b><small>{{ sub }}</small><b v-if="k==='banco' && pendBanco" class="lv-badge f5-badge">{{ pendBanco }}</b></button></div></template></div>
    <Metas v-else></Metas>
    <button v-if="!['compras', 'mais', 'plano', 'revisao', 'tipos'].includes(aba)" class="fab f4-fab" @click="gasto = true" aria-label="Novo gasto">+ Gasto</button>
    <Gasto v-if="gasto" @fechar="gasto=false" @completo="gasto=false; abrirLanc($event)"></Gasto>
    <Lancar v-if="form" :inicial="form" @fechar="form=null"></Lancar>
  </section>`
};
