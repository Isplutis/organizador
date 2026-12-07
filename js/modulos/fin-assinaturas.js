// Finanças › Assinaturas: contas fixas marcadas como assinatura (mensais ou anuais, R$ ou US$).
import { reactive, computed, inject, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { lerNumero } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as F from '../servicos/fin-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export default {
  components: { Modal },
  setup() {
    const { fin, D, abrirLanc } = inject('fin');
    const A = computed(() => F.assinaturas(D.fixas.value, D.lancs.value, fin.value.cot));
    const opcoes = computed(() => [...fin.value.todosCartoes.map((k) => ({ v: 'k:' + k.id, t: k.nome + ' (crédito)' })),
      ...fin.value.todasContas.flatMap((c) => (c.moedas || ['BRL']).map((m) => ({ v: `c:${c.id}:${m}`, t: c.nome + ((c.moedas || ['BRL']).length > 1 ? (m === 'USD' ? ' · US$' : ' · R$') : '') })))]);
    const cats = computed(() => fin.value.categorias.filter((c) => c.tipo === 'desp').sort((a, b) => (a.paiId || a.id).localeCompare(b.paiId || b.id) || (a.paiId ? 1 : -1)).map((c) => ({ id: c.id, t: c.paiId ? '   › ' + c.nome : c.nome })));
    const ed = reactive({ aberto: false, v: {} });
    const catPadrao = () => fin.value.categorias.find((c) => !c.paiId && c.nome === 'Assinaturas')?.id || '';
    function novo() { Object.assign(ed, { aberto: true, v: { nome: '', valor: '', moeda: 'BRL', dia: '', periodo: 'mensal', mesAnual: String(+hojeStr().slice(5, 7)), origem: '', categoriaId: catPadrao() } }); }
    function editar(a) { Object.assign(ed, { aberto: true, v: { status: a.status || 'ativa', precos: a.precos || [], id: a.id, nome: a.nome, valor: String(a.valor).replace('.', ','), moeda: a.moeda || 'BRL', dia: String(a.dia), periodo: a.periodo || 'mensal', mesAnual: String(a.mesAnual || 1), origem: a.cartaoId ? 'k:' + a.cartaoId : `c:${a.contaId}:${a.moeda || 'BRL'}`, categoriaId: a.categoriaId || '' } }); }
    const ehCartao = computed(() => (ed.v.origem || '').startsWith('k:'));
    async function salvar() {
      const v = ed.v, valor = lerNumero(v.valor), dia = parseInt(v.dia, 10);
      if (!v.nome.trim()) return avisar('Informe o nome');
      if (!(valor > 0) || !(dia >= 1 && dia <= 31) || !v.origem) return avisar('Preencha valor, dia e forma de pagamento');
      const [t, id, moedaConta] = v.origem.split(':');
      const moeda = t === 'k' ? v.moeda : (moedaConta || 'BRL');
      // reajuste: guarda o preço anterior com a data da mudança
      const antes = v.id ? D.fixas.value.find((x) => x.id === v.id) : null;
      const precos = [...(antes?.precos || [])];
      if (antes && (antes.valor !== valor || (antes.moeda || 'BRL') !== moeda)) precos.push({ valor: antes.valor, moeda: antes.moeda || 'BRL', novo: valor, ate: hojeStr() });
      await F.salvar.fixa({ id: v.id, nome: v.nome.trim(), tipo: 'desp', valor, moeda, dia, precos, contaId: t === 'c' ? id : null, cartaoId: t === 'k' ? id : null,
        categoriaId: v.categoriaId || null, assinatura: true, periodo: v.periodo, mesAnual: v.periodo === 'anual' ? +v.mesAnual : null });
      ed.aberto = false; avisar('Assinatura salva');
    }
    // vindo de um alerta do banco ("parece assinatura não cadastrada")
    onMounted(() => {
      const n = sessionStorage.getItem('assinNova'); if (!n) return;
      sessionStorage.removeItem('assinNova');
      try { const a = JSON.parse(n); novo(); Object.assign(ed.v, { nome: a.nome || '', valor: String(a.valor || '').replace('.', ','), dia: String(a.dia || '') }); } catch { /* */ }
    });
    async function excluir() { if (!(await confirmar({ titulo: 'Excluir assinatura', texto: `Excluir “${ed.v.nome}” de vez? Para manter o histórico, use Cancelar assinatura.`, ok: 'Excluir', perigo: true }))) return; await F.excluir('fFixas', ed.v.id); ed.aberto = false; avisar('Assinatura excluída'); }
    const dataTxt = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + (s.slice(0, 4) !== hojeStr().slice(0, 4) ? '/' + s.slice(0, 4) : '');
    const quando = (a) => a.dias === 0 ? 'renova hoje' : a.dias === 1 ? 'renova amanhã' : `renova em ${a.dias} dias`;
    function pagar(a) {
      abrirLanc({ tipo: 'desp', descricao: a.nome, valor: a.cartaoId && a.moeda === 'USD' ? Math.round(a.brl * 100) / 100 : a.valor, moeda: a.cartaoId ? 'BRL' : a.moeda || 'BRL',
        categoriaId: a.categoriaId, contaId: a.contaId, cartaoId: a.cartaoId, fixaId: a.id, data: hojeStr() });
    }
    async function mudarStatus(st) {
      const txt = { pausada: 'Pausar: sai dos totais, vencimentos e lembretes até reativar.', cancelada: 'Cancelar: sai dos totais e fica no histórico com a data de hoje.', ativa: 'Reativar esta assinatura?' }[st];
      if (!(await confirmar({ titulo: { pausada: 'Pausar assinatura', cancelada: 'Cancelar assinatura', ativa: 'Reativar' }[st], texto: txt, ok: 'Confirmar', perigo: st === 'cancelada' }))) return;
      await F.salvar.fixa({ id: ed.v.id, status: st, statusEm: hojeStr() }); ed.aberto = false; avisar(st === 'ativa' ? 'Reativada' : st === 'pausada' ? 'Pausada' : 'Cancelada');
    }
    const nomePag = (a) => a.cartaoId ? (fin.value.todosCartoes.find((k) => k.id === a.cartaoId)?.nome || 'cartão') + ' (crédito)' : (fin.value.todasContas.find((c) => c.id === a.contaId)?.nome || 'conta');
    const grupos = computed(() => { const g = {}; for (const a of A.value.lista) { const k = nomePag(a); g[k] = g[k] || { nome: k, mensal: 0, n: 0 }; g[k].mensal += a.mensal; g[k].n++; } return Object.values(g).sort((a, b) => b.mensal - a.mensal); });
    const mesAno = (s) => MESES[+s.slice(5, 7) - 1] + '/' + s.slice(2, 4);
    const reajTxt = (a) => { if (!a.reaj) return ''; const d = (a.reaj.novo ?? a.valor) - a.reaj.valor; const f = a.moeda === 'USD' ? F.fmtU(Math.abs(d)) : F.fmtR(Math.abs(d)); return (d > 0 ? '▲ subiu ' : '▼ baixou ') + f + ' em ' + mesAno(a.reaj.ate); };
    const fn = (v) => Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return { mudarStatus, nomePag, grupos, mesAno, reajTxt, fn, A, ed, novo, editar, salvar, excluir, opcoes, cats, ehCartao, dataTxt, quando, pagar, MESES, fmtR: F.fmtR, fmtU: F.fmtU, cot: computed(() => fin.value.cot) };
  },
  template: `
  <div class="lv-as">
    <div class="lv-col lv-as-esq">
    <section class="lv-pag lv-as-bal">
      <h3 class="lv-tit">Balancete das assinaturas</h3>
      <div class="lv-l"><span>Ativas</span><i></i><b class="num">{{ A.lista.length }}</b></div>
      <div class="lv-l"><span>Por mês (equivalente)</span><i></i><b class="num">{{ fmtR(A.mensal) }}</b></div>
      <div class="lv-l lv-total"><span>Por ano</span><i></i><b class="num">{{ fmtR(A.anual) }}</b></div>
      <template v-if="grupos.length > 1">
        <h3 class="lv-tit lv-tit2">Por forma de pagamento</h3>
        <div v-for="g in grupos" :key="g.nome" class="lv-l"><span>{{ g.nome }} <em class="lv-etq">{{ g.n }}</em></span><i></i><b class="num">{{ fmtR(g.mensal) }}<small class="suave">/mês</small></b></div>
      </template>
    </section>

    <section v-if="A.inativas.length" class="lv-pag lv-pag-t lv-as-inat">
      <h3 class="lv-tit">Pausadas e canceladas</h3>
      <table class="lv-tab lv-astab">
        <tbody><tr v-for="a in A.inativas" :key="a.id" class="lv-inat" @click="editar(a)">
          <td><span class="lv-h">{{ a.nome }}</span><small>{{ a.status==='pausada' ? 'pausada' : 'cancelada' }}{{ a.statusEm ? ' em ' + dataTxt(a.statusEm) : '' }}{{ a.ultimo ? ' · último pagamento ' + dataTxt(a.ultimo) : '' }}</small></td>
          <td class="d num lv-fraco">{{ a.moeda==='USD' ? fmtU(a.valor) : fmtR(a.valor) }}</td>
        </tr></tbody>
      </table>
    </section>
    </div>
    <section class="lv-pag lv-pag-t lv-as-lista">
      <h3 class="lv-tit">Próximas cobranças</h3>
      <p v-if="!A.lista.length" class="suave pequeno">Nenhuma assinatura ativa. Toque em + (ex.: streaming, apps, Claude Pro).</p>
      <table v-else class="lv-tab lv-astab">
        <thead><tr><th>Próx.</th><th>Assinatura</th><th class="d">Valor</th><th class="d c-pc">Por mês</th><th class="d c-pc">Por ano</th></tr></thead>
        <tbody>
          <tr v-for="a in A.lista" :key="a.id" :class="{ aviso: a.aviso && !a.pagoPeriodo }" @click="editar(a)">
            <td class="num"><b class="lv-as-d">{{ dataTxt(a.prox) }}</b><small :class="{ 'lv-med': a.aviso && !a.pagoPeriodo }">{{ a.dias === 0 ? 'hoje' : a.dias === 1 ? 'amanhã' : 'em ' + a.dias + 'd' }}</small></td>
            <td><span class="lv-h">{{ a.nome }}</span>
              <small>{{ a.periodo==='anual' ? 'anual · ' + MESES[(a.mesAnual||1)-1] : 'mensal' }} · {{ nomePag(a) }}</small>
              <small v-if="a.ultimo" :class="a.pagoPeriodo ? 'lv-ent' : ''">{{ a.pagoPeriodo ? (a.cartaoId ? '✓ na fatura desde ' : '✓ pago em ') + dataTxt(a.ultimo) : 'último pagamento ' + dataTxt(a.ultimo) }}</small>
              <small v-if="a.reaj" :class="a.reaj.novo > a.reaj.valor ? 'lv-sai' : 'lv-ent'">{{ reajTxt(a) }}</small>
              <small class="lv-mob">{{ fmtR(a.mensal) }}/mês · {{ fmtR(a.anual, 0) }}/ano</small>
              <button v-if="a.dias <= 3 && !a.pagoPeriodo" class="lv-btn-p lv-as-pg" @click.stop="pagar(a)">{{ a.cartaoId ? 'Registrar no cartão' : 'Lançar pagamento' }}</button><small v-if="a.cartaoId" class="lv-fraco">entra na fatura do cartão; paga no mês seguinte</small></td>
            <td class="d num"><b>{{ a.moeda==='USD' ? fmtU(a.valor) : fn(a.valor) }}</b><small v-if="a.moeda==='USD'" class="lv-fraco">≈ {{ fn(a.brl) }}</small></td>
            <td class="d num c-pc">{{ fn(a.mensal) }}</td>
            <td class="d num c-pc lv-fraco">{{ fn(a.anual) }}</td>
          </tr>
        </tbody>
        <tfoot><tr><td></td><td>Total</td><td class="d num"><span class="lv-mob">{{ fn(A.mensal) }}/mês</span></td><td class="d num c-pc">{{ fn(A.mensal) }}</td><td class="d num c-pc">{{ fn(A.anual) }}</td></tr></tfoot>
      </table>
      <small v-if="A.lista.some(a => a.moeda==='USD')" class="suave">Valores em R$; US$ convertidos pela cotação de hoje (US$ 1 = {{ fmtR(cot) }}). No cartão, a fatura ainda soma o IOF.</small>
    </section>

    <p class="lv-rodape-nota">Ativas aparecem em “Vencimentos” no Resumo (as anuais só no mês da renovação) e no lembrete da Rotina. Aviso: 7 dias antes (mensal) e 30 dias antes (anual).</p>

    <Modal v-if="ed.aberto" :titulo="ed.v.id ? 'Editar assinatura' : 'Nova assinatura'" @fechar="ed.aberto=false">
      <label class="campo">Nome <input v-model="ed.v.nome" placeholder="Ex.: Netflix, Claude Pro"></label>
      <div class="abas-seg"><button :class="{ ativo: ed.v.periodo==='mensal' }" @click="ed.v.periodo='mensal'">Mensal</button><button :class="{ ativo: ed.v.periodo==='anual' }" @click="ed.v.periodo='anual'">Anual</button></div>
      <label class="campo">Forma de pagamento <select v-model="ed.v.origem"><option value="" disabled>Escolha…</option><option v-for="o in opcoes" :key="o.v" :value="o.v">{{ o.t }}</option></select></label>
      <div class="grade-2">
        <label class="campo">Valor <input v-model="ed.v.valor" inputmode="decimal"></label>
        <label v-if="ehCartao" class="campo">Moeda <select v-model="ed.v.moeda"><option value="BRL">R$</option><option value="USD">US$</option></select></label>
        <label class="campo">Dia da cobrança <input v-model="ed.v.dia" inputmode="numeric"></label>
        <label v-if="ed.v.periodo==='anual'" class="campo">Mês da renovação <select v-model="ed.v.mesAnual"><option v-for="(m,i) in MESES" :key="i" :value="String(i+1)">{{ m }}</option></select></label>
      </div>
      <label class="campo">Categoria <select v-model="ed.v.categoriaId"><option value="">—</option><option v-for="c in cats" :key="c.id" :value="c.id">{{ c.t }}</option></select></label>
      <div v-if="ed.v.precos && ed.v.precos.length" class="lv-hist"><small class="suave">Histórico de preço</small><span v-for="(p, i) in ed.v.precos" :key="i">até {{ mesAno(p.ate) }}: {{ p.moeda==='USD' ? fmtU(p.valor) : fmtR(p.valor) }}</span></div>
      <div v-if="ed.v.id" class="lv-st"><button v-if="ed.v.status!=='ativa'" class="btn" @click="mudarStatus('ativa')">Reativar</button><template v-else><button class="btn" @click="mudarStatus('pausada')">Pausar</button><button class="btn" @click="mudarStatus('cancelada')">Cancelar assinatura</button></template></div>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
