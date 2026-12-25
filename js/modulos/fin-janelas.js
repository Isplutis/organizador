// Finanças (v2.51.0): janelas de lançar gasto, entrada, saldos, gasto futuro e categoria.
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar, Modal, confirmar } from '../ui.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import { mesDe, lerValor } from '../servicos/fin-conta.js';
import * as F from '../servicos/fin-servico.js';
import { GR, R, R0, mesL, mesAno, fD, campo } from './fin-ui.js';

const tentar = async (fn, erro) => { try { await fn(); return true; } catch (e) { erro.value = e.message || String(e); return false; } };

// ---------- gasto ----------
// inicial: null (novo), um lançamento (corrigir), { valor, data, categoriaId, descricao } vindo de Compras, ou isso mais { pag, parc, tipo, banco } vindo do banco
export const JanelaGasto = {
  components: { Modal }, props: { fin: Object, contas: Array, inicial: Object }, emits: ['fechar'],
  setup(p, { emit }) {
    const hoje = hojeStr(), x = p.inicial || {}, ed = x.id ? x : null, fin = computed(() => p.fin);
    const v0 = ed ? ed.parcela?.totalValor || ed.valorBRL || ed.valor : x.valor || 0;
    const E = reactive({ ct: v0 ? String(Math.round(v0 * 100)) : '', cat: x.categoriaId || '', pag: x.pag || (ed?.cartaoId ? 'k:' + ed.cartaoId : 'c:' + (ed?.contaId || p.contas[0]?.id || '')), data: x.data || hoje, imp: !!ed?.imp, parc: ed?.parcela?.total || x.parc || 1, todas: false });
    const erro = ref(''), ocupado = ref(false);
    const valor = computed(() => (+E.ct || 0) / 100), mes = computed(() => mesDe(E.data || hoje)), cartao = computed(() => (E.pag[0] === 'k' ? E.pag.slice(2) : null));
    const tecla = (k) => { erro.value = ''; E.ct = k === '⌫' ? E.ct.slice(0, -1) : (E.ct + k).replace(/^0+/, '').slice(0, 8); };
    const fisica = (e) => { if (e.target.matches('input, select')) return; if (/^\d$/.test(e.key)) tecla(e.key); else if (e.key === 'Backspace') tecla('⌫'); else if (e.key === 'Enter' && !e.target.matches('button')) salvar(); else return; e.preventDefault(); };
    // gastos do mês sem o que está sendo corrigido
    const outros = computed(() => fin.value.gastos(mes.value).filter((l) => !ed || (l.id !== ed.id && (!ed.parcela || l.parcela?.grupoId !== ed.parcela.grupoId))));
    const cats = computed(() => {
      const teto = fin.value.tetosDe(mes.value), ja = {}, uso = {}, desde = somaDias(hoje, -90);
      for (const l of outros.value) ja[l.categoriaId] = (ja[l.categoriaId] || 0) + l.v;
      for (const l of fin.value.lancs) if (l.tipo === 'desp' && l.data >= desde) uso[l.categoriaId] = (uso[l.categoriaId] || 0) + 1;
      return fin.value.cats.map((c, i) => ({ id: c.id, nome: c.nome, g: c.paiId, cor: GR[c.paiId][1], teto: teto(c.id), resta: teto(c.id) - (ja[c.id] || 0), uso: uso[c.id] || 0, i }));
    });
    const visiveis = computed(() => {
      if (E.todas) return cats.value;
      const L = [...cats.value].sort((a, b) => b.uso - a.uso || a.i - b.i).slice(0, 6), c = cats.value.find((y) => y.id === E.cat);
      if (c && !L.includes(c)) L[5] = c; return L;
    });
    const pags = computed(() => [...p.contas.map((c) => ({ v: 'c:' + c.id, t: c.nome + ', Pix ou débito' })), ...fin.value.cartoes.map((k) => ({ v: 'k:' + k.id, t: k.nome + ', crédito' }))]);
    const dias = computed(() => [['Hoje', hoje], ['Ontem', somaDias(hoje, -1)], ['Anteontem', somaDias(hoje, -2)]]);
    // o combinado do crédito: só nos meses em que o plano permite, só para mercado e até o valor que falta para fechar o mês
    const aviso = computed(() => {
      const c = cats.value.find((y) => y.id === E.cat), v = valor.value; if (erro.value) return { t: erro.value, ruim: true };
      if (!v || !c) return { t: 'Digite o valor e escolha a categoria.' };
      const pl = fin.value.planoDe(mes.value), r = c.resta - v, L = [];
      let ruim = false; if (pl.vazio) L.push(`${mesAno(mes.value)} está fora do plano: o gasto fica só no histórico.`); else if (r < -0.004) { ruim = true; L.push(`Passa ${R0(-r)} do teto de ${c.nome}.`); } else L.push(`Depois deste gasto restam ${R0(r)} em ${c.nome}.`);
      if (cartao.value && !pl.vazio) {
        const cred = outros.value.filter((l) => l.cartaoId).reduce((a, l) => a + l.v, 0), resta = fin.value.mesPlano(mes.value).combinado - cred - v;
        if (!pl.credito) { ruim = true; L.push('O combinado deste mês é não usar o crédito.'); } else if (c.g !== 'mercado') { ruim = true; L.push('O combinado é crédito só para mercado.'); } else if (resta < -0.004) { ruim = true; L.push(`Passa ${R0(-resta)} do crédito combinado.`); } else L.push(`No crédito, restam ${R0(resta)}.`);
        if (+E.parc > 1) { ruim = true; L.push('E o combinado é não parcelar nada.'); }
      }
      return { t: L.join(' '), ruim };
    });
    async function salvar() {
      if (ocupado.value) return; if (!valor.value) return (erro.value = 'Digite o valor.'); if (!E.cat) return (erro.value = 'Escolha a categoria.'); if (!E.data || E.data > hoje) return (erro.value = 'O dia não pode ser no futuro. Para isso, use Próximos.');
      ocupado.value = true;
      const ok = await tentar(() => F.lancar({ tipo: x.tipo === 'rec' && cartao.value ? 'rec' : 'desp', banco: x.banco, valor: valor.value, data: E.data, categoriaId: E.cat, contaId: cartao.value ? null : E.pag.slice(2), cartaoId: cartao.value, parcelas: E.parc, descricao: x.descricao || '', imp: E.imp }, ed), erro);
      ocupado.value = false; if (ok) { avisar(`${R(valor.value)} em ${cats.value.find((c) => c.id === E.cat)?.nome}`); emit('fechar', true); }
    }
    async function apagar() { if (await confirmar({ titulo: 'Apagar gasto', texto: ed.parcela ? `Apagar as ${ed.parcela.total} parcelas desta compra?` : `Apagar ${R(v0)}?`, ok: 'Apagar', perigo: true })) { await F.excluirLanc(ed); avisar('Gasto apagado'); emit('fechar'); } }
    return { E, ed, x, hoje, valor, tecla, fisica, visiveis, pags, dias, cartao, aviso, ocupado, salvar, apagar, R, R0, fD, TECLAS: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'] };
  },
  template: `
  <Modal :titulo="x.tipo === 'rec' ? 'Devolução no cartão' : ed ? 'Corrigir gasto' : 'Novo gasto'" @fechar="$emit('fechar')"><div class="fn fn-dlg" tabindex="-1" autofocus @keydown="fisica">
    <div class="fn-vis n" aria-live="polite">{{ R(valor) }}</div>
    <p v-if="x.descricao" class="s fn-c">{{ x.descricao }}</p>
    <div class="fn-tec"><button v-for="k in TECLAS" :key="k" type="button" :aria-label="k === '⌫' ? 'Apagar dígito' : k" @click="tecla(k)">{{ k }}</button></div>
    <div class="fn-lin"><span class="s">Categoria</span><button class="fn-link" @click="E.todas = !E.todas">{{ E.todas ? 'Só as mais usadas' : 'Ver todas' }}</button></div>
    <div class="fn-op"><button v-for="c in visiveis" :key="c.id" class="fn-ch k" :style="{ '--c': c.cor }" :aria-pressed="E.cat === c.id" @click="E.cat = c.id">{{ c.nome }}<small>{{ c.teto || c.resta < 0 ? (c.resta < 0 ? 'passou ' : 'restam ') + Math.round(Math.abs(c.resta)) : 'sem teto' }}</small></button></div>
    <span class="s">Pagamento</span>
    <div class="fn-op d"><button v-for="o in pags" :key="o.v" class="fn-ch" :aria-pressed="E.pag === o.v" @click="E.pag = o.v">{{ o.t }}</button></div>
    <label v-if="cartao" class="fn-f fn-parc">Parcelas<select v-model.number="E.parc"><option v-for="n in 24" :key="n" :value="n">{{ n === 1 ? 'À vista' : n + ' vezes' }}</option></select></label>
    <span class="s">Dia</span>
    <div class="fn-op"><button v-for="[n, d] in dias" :key="d" class="fn-ch" :aria-pressed="E.data === d" @click="E.data = d">{{ n }}</button></div>
    <label class="fn-f">Outro dia<input type="date" v-model="E.data" :max="hoje"></label>
    <label class="fn-ck"><input type="checkbox" v-model="E.imp">Foi por impulso, sem planejar</label>
    <div class="fn-ac fixo"><p class="fn-av" :class="{ ruim: aviso.ruim }" role="status">{{ aviso.t }}</p><button v-if="ed" class="btn" @click="apagar">Apagar</button><button class="btn" @click="$emit('fechar')">Fechar</button><button class="btn primario" :disabled="ocupado" @click="salvar">{{ ed ? 'Salvar' : 'Lançar' }}</button></div>
  </div></Modal>`
};

// ---------- entrada ----------
export const JanelaEntrada = {
  components: { Modal }, props: { contas: Array, inicial: Object, mes: String }, emits: ['fechar'],
  setup(p, { emit }) {
    const x = p.inicial, hoje = hojeStr(), erro = ref(''), E = reactive({ cat: x?.categoriaId || 'n-salario', v: x ? campo(x.valor) : '', data: x?.data || (p.mes && p.mes !== mesDe(hoje) ? p.mes + '-01' : hoje) });
    async function salvar() { const v = lerValor(E.v); if (!(v > 0)) return (erro.value = 'Digite o valor.'); if (await tentar(() => F.lancar({ tipo: 'rec', valor: v, data: E.data, categoriaId: E.cat, contaId: x?.contaId || p.contas[0]?.id }, x), erro)) { avisar(`${R0(v)} em ${mesL(E.data)}`); emit('fechar'); } }
    async function apagar() { await F.excluirLanc(x); avisar('Entrada apagada'); emit('fechar'); }
    return { E, x, erro, salvar, apagar, TIPOS: F.ENTRADAS };
  },
  template: `
  <Modal :titulo="x ? 'Corrigir entrada' : 'Nova entrada'" @fechar="$emit('fechar')"><div class="fn fn-dlg">
    <div class="fn-cam"><label class="fn-f">Tipo<select v-model="E.cat"><option v-for="[k, n] in TIPOS" :key="k" :value="k">{{ n }}</option></select></label><label class="fn-f">Valor que caiu<input v-model="E.v" inputmode="decimal" autofocus></label><label class="fn-f">Dia<input type="date" v-model="E.data"></label></div>
    <p class="s">Salário: o valor líquido que caiu na sua conta pessoal. Ele substitui a previsão só daquele mês. Se cair nos últimos dias do mês, use o dia 1º do mês seguinte.</p>
    <p v-if="erro" class="ruim" role="alert">{{ erro }}</p>
    <div class="fn-ac"><button v-if="x" class="btn" @click="apagar">Apagar</button><button class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
  </div></Modal>`
};

// ---------- saldos do dinheiro guardado ----------
export const JanelaSaldos = {
  components: { Modal }, props: { fin: Object, contas: Array }, emits: ['fechar'],
  setup(p, { emit }) {
    const erro = ref(''), tem = p.fin.caixinhas;
    // conta sem caixinha cadastrada ganha uma linha pronta
    const L = reactive([...tem.map((x) => ({ id: x.id, contaId: x.contaId, nome: x.nome, v: campo(x.saldoInicial || 0) })), ...p.contas.filter((c) => !tem.some((x) => x.contaId === c.id)).map((c) => ({ id: 'cx-' + c.id, contaId: c.id, nome: c.id === 'c-mp' ? 'Cofrinho do ' + c.nome : 'Caixinha do ' + c.nome, v: '0' }))]);
    const nova = () => L.push({ id: 'cx-' + Date.now().toString(36), contaId: p.contas[0]?.id, nome: '', v: '0', nova: true });
    async function apagar(x, i) { if (x.nova) return L.splice(i, 1); if (await confirmar({ titulo: 'Apagar caixinha', texto: `“${x.nome}” sai da soma do dinheiro guardado.`, ok: 'Apagar', perigo: true })) { await F.excluir('fCaixinhas', x.id); L.splice(i, 1); } }
    async function salvar() {
      const S = L.map((x) => ({ ...x, saldo: lerValor(x.v) })); if (S.some((x) => Number.isNaN(x.saldo))) return (erro.value = 'Tem um valor que não entendi. Use 1234,56.'); if (S.some((x) => !x.nome.trim())) return (erro.value = 'Dê um nome para cada caixinha.');
      if (await tentar(() => F.salvarSaldos(S), erro)) { avisar('Saldos atualizados' + (new Date().getDay() === 0 ? ' · +15 XP' : '')); emit('fechar'); }
    }
    return { L, erro, nova, apagar, salvar };
  },
  template: `
  <Modal titulo="Atualizar saldos" @fechar="$emit('fechar')"><div class="fn fn-dlg">
    <p class="s">Digite o que aparece no app do banco. No domingo, conferir vale +15 XP.</p>
    <div v-for="(x, i) in L" :key="x.id" class="fn-cx"><label class="fn-f">Nome<input v-model="x.nome" maxlength="40"></label><label class="fn-f">Saldo<input v-model="x.v" inputmode="decimal"></label><button class="fn-x" :aria-label="'Apagar ' + x.nome" @click="apagar(x, i)">×</button></div>
    <button class="fn-link" @click="nova">+ Outra caixinha</button>
    <p v-if="erro" class="ruim" role="alert">{{ erro }}</p>
    <div class="fn-ac"><button class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
  </div></Modal>`
};

// ---------- gasto futuro ----------
export const PERIODOS = [['unica', 'Uma vez'], ['mensal', 'Todo mês'], ['semestral', 'A cada 6 meses'], ['anual', 'Uma vez por ano']];
export const JanelaItem = {
  components: { Modal }, props: { fin: Object, inicial: Object, mes: String }, emits: ['fechar'],
  setup(p, { emit }) {
    const x = p.inicial, erro = ref('');
    const E = reactive({ nome: x?.nome || '', v: x ? campo(x.valor) : '', dia: String(x?.dia || 10), inicio: x?.inicio || p.mes, periodo: x?.periodo || 'unica', fim: x?.periodo !== 'unica' && x?.fim ? x.fim : '', grupo: x?.grupo || 'avulso', cartaoId: x?.cartaoId || '' });
    async function salvar() {
      const v = lerValor(E.v), d = +E.dia, M = /^20\d\d-(0[1-9]|1[0-2])$/;
      erro.value = !E.nome.trim() ? 'Digite o nome.' : !(v > 0) ? 'Digite o valor.' : !Number.isInteger(d) || d < 1 || d > 31 ? 'O dia vai de 1 a 31.' : !M.test(E.inicio) ? 'Escolha o mês.' : E.periodo !== 'unica' && E.fim && (!M.test(E.fim) || E.fim < E.inicio) ? 'O fim vem antes do começo.' : '';
      if (erro.value) return;
      if (await tentar(() => F.salvarItem({ id: x?.id, nome: E.nome.trim().slice(0, 60), valor: v, dia: d, inicio: E.inicio, periodo: E.periodo, fim: E.fim, grupo: E.grupo, cartaoId: E.cartaoId || null }), erro)) { avisar(`${E.nome.trim()} em ${mesL(E.inicio)}`); emit('fechar', E.inicio); }
    }
    async function apagar() { if (await confirmar({ titulo: 'Apagar gasto futuro', texto: E.periodo === 'unica' ? `Apagar “${x.nome}”?` : `“${x.nome}” sai de todos os meses, inclusive dos que já passaram. Se a conta só acabou, preencha o “Até”.`, ok: 'Apagar', perigo: true })) { await F.excluir('fFixas', x.id); avisar('Gasto futuro apagado'); emit('fechar'); } }
    return { E, x, erro, salvar, apagar, PERIODOS };
  },
  template: `
  <Modal :titulo="x ? 'Editar gasto futuro' : 'Cadastrar gasto futuro'" @fechar="$emit('fechar')"><div class="fn fn-dlg">
    <div class="fn-cam"><label class="fn-f larg">Nome<input v-model="E.nome" maxlength="60" autofocus></label><label class="fn-f">Valor<input v-model="E.v" inputmode="decimal"></label><label class="fn-f">Dia<input v-model="E.dia" inputmode="numeric" maxlength="2"></label>
      <label class="fn-f">Mês<input type="month" v-model="E.inicio"></label><label class="fn-f">Repete<select v-model="E.periodo"><option v-for="[k, n] in PERIODOS" :key="k" :value="k">{{ n }}</option></select></label>
      <label v-if="E.periodo !== 'unica'" class="fn-f">Até (vazio: sem fim)<input type="month" v-model="E.fim" :min="E.inicio"></label>
      <label class="fn-f">Entra em<select v-model="E.grupo"><option value="avulso">Gastos avulsos</option><option value="fixo">Contas fixas</option><option value="casa">Contas da casa</option></select></label>
      <label class="fn-f">Como paga<select v-model="E.cartaoId"><option value="">Pix, débito ou boleto</option><option v-for="k in fin.cartoes" :key="k.id" :value="k.id">{{ k.nome }}, crédito</option></select></label></div>
    <p v-if="erro" class="ruim" role="alert">{{ erro }}</p>
    <div class="fn-ac"><button v-if="x" class="btn" @click="apagar">Apagar</button><button class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
  </div></Modal>`
};

// ---------- categoria ----------
export const JanelaCategoria = {
  components: { Modal }, props: { fin: Object, inicial: Object }, emits: ['fechar'],
  setup(p, { emit }) {
    const x = p.inicial, erro = ref(''), mes = p.fin.mesHoje, E = reactive({ nome: x?.nome || '', grupo: x?.paiId || 'mercado', teto: x ? campo(p.fin.tetosDe(mes)(x.id)) : '' });
    async function salvar() {
      const t = E.teto === '' ? 0 : lerValor(E.teto); if (!E.nome.trim()) return (erro.value = 'Digite o nome.'); if (Number.isNaN(t)) return (erro.value = 'Não entendi o teto. Use 1234,56.');
      if (p.fin.cats.some((c) => c.id !== x?.id && c.nome.toLowerCase() === E.nome.trim().toLowerCase())) return (erro.value = 'Já existe uma categoria com esse nome.');
      if (await tentar(async () => {
        const id = await F.salvarCategoria({ id: x?.id, nome: E.nome, grupo: E.grupo });
        if (x && t === p.fin.tetosDe(mes)(id)) return; // só mexe no teto se ele mudou aqui
        const ano = p.fin.plano(mes.slice(0, 4)).meses.map((y) => y.m).filter((m) => m >= mes), prox = p.fin.plano(String(+mes.slice(0, 4) + 1)).meses.map((y) => y.m), M = {};
        for (const m of [...ano, ...prox]) { const pl = p.fin.planoDe(m); if (!pl.vazio && !pl.herdado) M[m] = { tetos: { ...pl.tetos, [id]: t } }; }
        await F.salvarMeses(M);
      }, erro)) { avisar(x ? 'Categoria salva' : 'Categoria criada'); emit('fechar'); }
    }
    async function apagar() { if (await confirmar({ titulo: 'Apagar categoria', texto: `“${x.nome}” sai da lista. Os gastos já lançados continuam no grupo dela.`, ok: 'Apagar', perigo: true })) { await F.excluir('fCategorias', x.id); emit('fechar'); } }
    return { E, x, erro, salvar, apagar, GR };
  },
  template: `
  <Modal :titulo="x ? 'Editar categoria' : 'Criar categoria'" @fechar="$emit('fechar')"><div class="fn fn-dlg">
    <div class="fn-cam"><label class="fn-f">Nome<input v-model="E.nome" maxlength="24" autofocus></label><label class="fn-f">Grupo<select v-model="E.grupo"><option v-for="(g, k) in GR" :key="k" :value="k">{{ g[0] }}</option></select></label><label class="fn-f">Teto por mês<input v-model="E.teto" inputmode="decimal"></label></div>
    <p class="s">O teto vale deste mês em diante. Para mudar um mês só, use a aba Plano.</p>
    <p v-if="erro" class="ruim" role="alert">{{ erro }}</p>
    <div class="fn-ac"><button v-if="x" class="btn" @click="apagar">Apagar</button><button class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
  </div></Modal>`
};
