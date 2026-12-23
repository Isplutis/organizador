// Finanças › Cartões: fatura aberta e próximas, histórico de faturas, gasto por categoria, limite e alertas.
import { ref, reactive, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { avisar, confirmar } from '../ui.js';
import * as F from '../servicos/fin-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import { db, vivo, lerNumero } from '../db.js';
import * as P from '../servicos/pluggy-servico.js';
import { emojiCat } from './fin-catpicker.js';
import { TetoCartao } from './fin-2027.js';

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const rotFat = (f) => MES[+f.slice(5, 7) - 1] + '/' + f.slice(2, 4);
const dc = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '—';
const difD = (a, b) => Math.round((new Date(a + 'T12:00') - new Date(b + 'T12:00')) / 864e5);

export default {
  components: { TetoCartao },
  setup() {
    const { fin, D, abrirLanc } = inject('fin');
    const cartoes = computed(() => fin.value.cartoes.filter((k) => !k.excluido));
    const selId = ref(sessionStorage.getItem('finCartao') || '');
    const k = computed(() => cartoes.value.find((x) => x.id === selId.value) || cartoes.value[0] || null);
    const escolher = (id) => { selId.value = id; sessionStorage.setItem('finCartao', id); fatSel.value = ''; };
    // lançamentos e pagamentos do cartão, agrupados por fatura
    const faturas = computed(() => {
      if (!k.value) return {};
      const g = {}, add = (f) => (g[f] ||= { fat: f, lancs: [], gasto: 0, pago: 0, pagamentos: [] });
      for (const l of D.lancs.value) {
        if (l.excluido) continue; // no cartão contam também os de antes do início (faturas retroativas)
        if (l.tipo !== 'transf' && l.cartaoId === k.value.id && l.fatura) { const x = add(l.fatura); x.lancs.push(l); x.gasto += (l.tipo === 'rec' ? -1 : 1) * l.valor; }
        else if (l.tipo === 'transf' && l.para?.cartaoId === k.value.id && l.para.fatura) { const x = add(l.para.fatura); x.pago += l.valorPara; x.pagamentos.push(l); }
      }
      for (const x of Object.values(g)) { x.lancs.sort((a, b) => b.data.localeCompare(a.data)); x.venc = k.value.configurado ? F.vencimentoDe(k.value, x.fat) : null; x.resta = Math.max(0, +(x.gasto - x.pago).toFixed(2)); }
      return g;
    });
    const aberta = computed(() => k.value?.aberta || hojeStr().slice(0, 7));
    const fatSel = ref('');
    const atual = computed(() => fatSel.value || aberta.value);
    const mover = (n) => { fatSel.value = F.addMes(atual.value, n); };
    const irFat = (f) => { fatSel.value = f; };
    const fat = computed(() => faturas.value[atual.value] || { fat: atual.value, lancs: [], gasto: 0, pago: 0, resta: 0, pagamentos: [], venc: k.value?.configurado ? F.vencimentoDe(k.value, atual.value) : null });
    const status = computed(() => {
      const f = fat.value, a = aberta.value;
      if (f.fat > a) return { t: 'futura', c: '' };
      if (f.fat === a) return { t: 'aberta', c: 'ab' };
      if (f.resta <= 0.009) return { t: f.gasto > 0 ? 'paga' : 'sem gastos', c: 'ok' };
      return { t: f.venc && f.venc < hojeStr() ? 'vencida em aberto' : 'fechada · a pagar', c: f.venc && f.venc < hojeStr() ? 'atr' : 'fe' };
    });
    // categoria (topo) na fatura selecionada
    const porCat = computed(() => {
      const m = {};
      for (const l of fat.value.lancs) { if (l.tipo === 'rec') continue; const t = fin.value.topo(l.categoriaId); const kk = t?.id || '_'; m[kk] = m[kk] || { nome: t?.nome || 'Sem categoria', cor: t ? F.tom(t.hue, 0) : '#888', v: 0 }; m[kk].v += l.valor; }
      const tot = Object.values(m).reduce((a, x) => a + x.v, 0) || 1;
      return Object.values(m).sort((a, b) => b.v - a.v).map((x) => ({ ...x, pct: Math.round(x.v / tot * 100) }));
    });
    // próximas faturas (parcelas já lançadas)
    const proximas = computed(() => Object.values(faturas.value).filter((x) => x.fat > aberta.value).sort((a, b) => a.fat.localeCompare(b.fat)).slice(0, 12));
    // histórico: últimas 12 faturas até a aberta
    const hist = computed(() => Array.from({ length: 6 }, (_, i) => { const f = F.addMes(aberta.value, i - 5); const x = faturas.value[f]; return { fat: f, rot: rotFat(f), v: x ? x.gasto : 0, resta: x ? x.resta : 0, ab: f === aberta.value }; }));
    const mxHist = computed(() => Math.max(1, ...hist.value.map((x) => x.v)));
    const alertas = computed(() => {
      const a = [], kk = k.value; if (!kk) return a;
      if (!kk.configurado) { a.push({ n: 'medio', t: 'Configure fechamento e vencimento em Ajustes › Cartões.' }); return a; }
      const fech = `${aberta.value}-${String(kk.fechamento).padStart(2, '0')}`;
      const dF = fech ? difD(fech, hojeStr()) : null;
      if (dF != null && dF >= 0 && dF <= 5) a.push({ n: 'info', t: `Fatura fecha em ${dF === 0 ? 'hoje' : dF + ' dia(s)'} (${dc(fech)}). Compras a partir do fechamento vão para a próxima.` });
      const ant = faturas.value[F.addMes(aberta.value, -1)];
      if (ant && ant.resta > 0) { const dV = ant.venc ? difD(ant.venc, hojeStr()) : null; a.push({ n: dV != null && dV < 0 ? 'alto' : 'medio', t: `Fatura de ${rotFat(ant.fat)}: ${F.fmtR(ant.resta)} ${dV == null ? 'em aberto' : dV < 0 ? 'vencida há ' + -dV + ' dia(s)' : dV === 0 ? 'vence hoje' : 'vence em ' + dV + ' dia(s)'}` }); }
      if (kk.pct != null && kk.pct >= 80) a.push({ n: kk.pct >= 100 ? 'alto' : 'medio', t: `Limite ${kk.pct}% usado (inclui parcelas futuras).` });
      return a;
    });
    function pagar() {
      const f = fat.value; if (!(f.resta > 0)) return avisar('Nada a pagar nesta fatura');
      abrirLanc({ tipo: 'transf', descricao: 'Pagamento fatura ' + k.value.nome, valor: f.resta, deConta: k.value.contaId, paraCartao: k.value.id, fatura: f.fat, data: hojeStr() });
    }
    // ---- Do banco: compras do cartão (6 meses) para confirmar em lote, por fatura ----
    const imps = vivo(() => db.fImport.toArray(), []), cfgPl = vivo(() => db.meta.get('pluggyCfg'), null);
    const contasBanco = computed(() => (k.value ? Object.entries(cfgPl.value?.mapa || {}).filter(([, r]) => r === 'k:' + k.value.id).map(([id]) => id) : []));
    const ctxSug = computed(() => ({ caixinhas: D.caixinhas.value, mapa: cfgPl.value?.mapa || {}, regras: cfgPl.value?.regras || [], categorias: D.categorias.value, cartoes: D.cartoes.value, contas: D.contas.value, lancs: D.lancs.value, importados: imps.value }));
    const fatSug = (x) => { const kk = k.value, base = x.parcela?.n > 1 ? (x.parcela.compra || x.data) : x.data, f0 = kk?.configurado ? F.faturaDe(kk, base) : F.mesDe(base); return x.parcela?.n > 1 && x.parcela.compra ? F.addMes(f0, x.parcela.n - 1) : f0; };
    const est = reactive({});
    const sugCat = (x) => { try { return P.aplicaRegra(ctxSug.value.regras, x.descricao || '')?.categoriaId || P.sugerir({ ...x, descricao: x.descricao || '' }, ctxSug.value)?.categoriaId || ''; } catch (e) { console.warn('sugestão', e); return ''; } };
    const revisar = computed(() => {
      const ids = new Set(contasBanco.value), lim = somaDias(hojeStr(), -P.JANELA_CARTAO);
      return imps.value.filter((x) => !x._bloq && x.data && x.valor != null && ids.has(x.conta) && (x.status === 'historico' || x.status === 'pendente') && !x.lancId && x.data >= lim).sort((a, b) => b.data.localeCompare(a.data)).map((x) => {
        if (!est[x.id]) { const pag = !x.saida && P.RE_PAGAMENTO.test(x.descricao || ''); est[x.id] = { sel: true, fat: fatSug(x), nome: x.descricao, valor: String(x.valor).replace('.', ','), pag, cat: pag ? '' : (x.categoriaApp || sugCat(x)) }; }
        return { x, e: est[x.id] };
      });
    });
    // compras do cartão ignoradas (6 meses): dá para devolver todas para a revisão
    const ignoradas = computed(() => { const ids = new Set(contasBanco.value), lim = somaDias(hojeStr(), -P.JANELA_CARTAO); return imps.value.filter((x) => ids.has(x.conta) && x.status === 'ignorado' && !x._bloq && (x.data || '') >= lim); });
    async function restaurarIgnoradas() { const l = ignoradas.value; for (const x of l) await db.fImport.update(x.id, { status: 'historico', atualizadoEm: new Date().toISOString() }); avisar(l.length + ' compra(s) de volta para revisão'); }
    // desfazer: compras do cartão confirmadas hoje voltam para a revisão (o lançamento criado é excluído)
    const ehHoje = (iso) => !!iso && new Date(iso).toLocaleDateString('sv-SE') === hojeStr();
    const confirmadasHoje = computed(() => { const ids = new Set(contasBanco.value); return imps.value.filter((x) => ids.has(x.conta) && x.status === 'confirmado' && x.lancId && ehHoje(x.atualizadoEm)); });
    async function desfazerHoje() {
      const l = confirmadasHoje.value; if (!l.length) return;
      if (!(await confirmar({ titulo: `Desfazer ${l.length} confirmação(ões) de hoje?`, texto: 'Os lançamentos criados hoje a partir do banco são excluídos e as compras voltam para a revisão. Lançamentos que você já tinha feito à mão só são desvinculados.', ok: 'Desfazer', perigo: true }))) return;
      let exc = 0;
      for (const x of l) {
        const lanc = D.lancs.value.find((y) => y.id === x.lancId);
        if (lanc && !lanc.excluido && ehHoje(lanc.atualizadoEm)) { await F.excluir('fLanc', lanc.id); exc++; }
        await db.fImport.update(x.id, { status: 'historico', lancId: null, atualizadoEm: new Date().toISOString() });
      }
      avisar(`${l.length} de volta para revisão · ${exc} lançamento(s) excluído(s)`);
    }
    const revPorFat = computed(() => { const m = {}; for (const r of revisar.value) (m[r.e.fat] ||= []).push(r); return m; });
    const ordR = ref(sessionStorage.getItem('finOrdR') || 'recente');
    const valR = (r) => (r.x.saida ? 1 : -1) * (lerNumero(r.e.valor) || r.x.valor);
    const revAtual = computed(() => { sessionStorage.setItem('finOrdR', ordR.value); const f = { recente: (a, b) => b.x.data.localeCompare(a.x.data), antigo: (a, b) => a.x.data.localeCompare(b.x.data), maior: (a, b) => valR(b) - valR(a), menor: (a, b) => valR(a) - valR(b), az: (a, b) => (a.e.nome || '').localeCompare(b.e.nome || '', 'pt-BR') }[ordR.value]; return (revPorFat.value[atual.value] || []).slice().sort(f); });
    const revSel = computed(() => revAtual.value.filter((r) => r.e.sel));
    const optFat = computed(() => { const a = aberta.value; return Array.from({ length: 9 }, (_, i) => F.addMes(a, i - 7)); });
    const optCat = computed(() => { const cs = D.categorias.value.filter((c) => !c.excluido); const ord = (a, b) => (a.ordem ?? 99) - (b.ordem ?? 99) || a.nome.localeCompare(b.nome, 'pt-BR'); const out = [];
      for (const [tipo, rot] of [['desp', 'Despesas'], ['rec', 'Receitas']]) out.push({ rot, itens: cs.filter((c) => !c.paiId && c.tipo === tipo).sort(ord).flatMap((t) => [{ id: t.id, t: emojiCat(t, cs) + ' ' + t.nome }, ...cs.filter((x) => x.paiId === t.id).sort(ord).map((x) => ({ id: x.id, t: '\u00a0\u00a0' + emojiCat(x, cs) + ' ' + x.nome }))]) });
      return out; });
    const marcarTodos = (v) => { for (const r of revAtual.value) r.e.sel = v; };
    const ocupado = ref(false);
    async function confirmarSel() {
      const l = revSel.value; if (!l.length) return avisar('Nada selecionado');
      if (l.some((r) => !r.e.pag && r.x.saida && !r.e.cat)) return avisar('Escolha a categoria das compras marcadas');
      ocupado.value = true;
      try { if (l.some((r) => !(lerNumero(r.e.valor) > 0))) { ocupado.value = false; return avisar('Confira os valores marcados'); }
      const r = await P.confirmarLote(k.value, l.map((r) => ({ x: r.x, categoriaId: r.e.cat, fatura: r.e.fat, descricao: r.e.nome, valor: lerNumero(r.e.valor) }))); avisar(`${r.ok} confirmado(s)` + (r.semConta ? ` · ${r.semConta} pagamento(s) sem conta do cartão (defina em Ajustes › Cartões)` : '')); }
      catch (e) { avisar('Erro: ' + e.message); } finally { ocupado.value = false; }
    }
    async function ignorarSel() { const l = revSel.value; if (!l.length) return avisar('Nada selecionado'); await P.ignorarLote(l.map((r) => r.x)); avisar(l.length + ' ignorado(s)'); }
    const irRev = () => { const f = Object.keys(revPorFat.value).sort()[0]; if (f) fatSel.value = f; };
    function addCompra() { const kk = k.value, f = atual.value; abrirLanc({ tipo: 'desp', cartaoId: kk.id, fatura: f, data: f >= aberta.value ? hojeStr() : (kk.fechamento > 1 ? f + '-01' : F.addMes(f, -1) + '-15') }); }
    const moverL = async (l, f) => { if (f && f !== l.fatura) { await F.moverFatura(l.id, f); avisar('Movido para ' + rotFat(f)); } };
    const ordK = ref(sessionStorage.getItem('finOrdK') || 'recente');
    const ordenar = (lst) => { const v = (l) => (l.tipo === 'rec' ? -1 : 1) * l.valor; sessionStorage.setItem('finOrdK', ordK.value);
      const f = { recente: (a, b) => b.data.localeCompare(a.data), antigo: (a, b) => a.data.localeCompare(b.data), maior: (a, b) => v(b) - v(a), menor: (a, b) => v(a) - v(b), az: (a, b) => (a.descricao || '').localeCompare(b.descricao || '', 'pt-BR') }[ordK.value];
      return lst.slice().sort(f); };
    const editar = (l) => abrirLanc({ editar: l });
    const descCat = (l) => { const c = fin.value.catPor[l.categoriaId]; const t = fin.value.topo(l.categoriaId); return c ? (c.paiId && t ? t.nome + ' › ' + c.nome : c.nome) : 'Sem categoria'; };
    const fn = (v) => (v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    // v2.30.0: cartão na cor do banco (design do jogo)
    const corCartao = (n) => (/nubank|croma/i.test(n) ? { '--c1': '#5B0C8A', '--c2': '#8A05BE' } : /mercado/i.test(n) ? { '--c1': '#006A9E', '--c2': '#00A6FF' } : /c6/i.test(n) ? { '--c1': '#1E1E1E', '--c2': '#3A3A3A' } : { '--c1': '#5A4310', '--c2': '#A8812A' });
    return { corCartao, lerNumero, valR, ordR, ordK, ordenar, confirmadasHoje, desfazerHoje, ignoradas, restaurarIgnoradas, revisar, revPorFat, revAtual, revSel, optFat, optCat, marcarTodos, ocupado, confirmarSel, ignorarSel, irRev, addCompra, moverL, irFat, cartoes, k, escolher, fat, atual, aberta, mover, status, porCat, proximas, hist, mxHist, alertas, pagar, editar, descCat, rotFat, dc, fn, fmtR: F.fmtR };
  },
  template: `
  <div class="lv-kt">
    <p v-if="!cartoes.length" class="vazio com-lua">Nenhum cartão nesta visão. Cadastre em Ajustes › Cartões de crédito.</p>
    <template v-else>
      <div v-if="cartoes.length > 1" class="lv-tipos"><button v-for="c in cartoes" :key="c.id" :class="{ on: k && c.id===k.id }" @click="escolher(c.id)">💳 {{ c.nome }}</button></div>
 <button v-if="confirmadasHoje.length" class="lv-kt-rev-ban lv-kt-rest" @click="desfazerHoje">↩ Desfazer {{ confirmadasHoje.length }} compra(s) do cartão confirmadas hoje — voltam para a revisão</button>
      <button v-if="ignoradas.length" class="lv-kt-rev-ban lv-kt-rest" @click="restaurarIgnoradas">♻ Restaurar {{ ignoradas.length }} compra(s) do cartão que você ignorou — voltam para a revisão</button>
      <button v-if="revisar.length" class="lv-kt-rev-ban" @click="irRev">🏦 <b>{{ revisar.length }}</b> compra(s) do banco para confirmar em {{ Object.keys(revPorFat).length }} fatura(s) · revisar ›</button>
      <div class="lv-kt-cols">
      <div class="lv-col">
        <section class="f5-cart" :style="corCartao(k.nome)">
          <small>{{ k.nome.toUpperCase() }} · {{ k.configurado ? 'fecha dia ' + k.fechamento + ' · vence dia ' + k.vencimento : 'datas não configuradas (Ajustes › Cartões)' }}</small>
          <b class="f5-v">{{ fmtR(k.faturaAberta || 0) }}</b><small>fatura aberta{{ k.anteriorPendente > 0 ? ' · anterior em aberto ' + fmtR(k.anteriorPendente) : '' }}</small>
          <span v-if="k.limite" class="f5-bar"><i :style="{ width: Math.min(100, k.pct) + '%' }"></i></span>
          <div class="f5-l"><span>{{ k.limite ? 'limite usado ' + k.pct + '% (com parcelas futuras)' : 'sem limite cadastrado' }}</span><span v-if="k.livre != null">livre {{ fmtR(k.livre, 0) }}</span></div>
        </section>
        <TetoCartao></TetoCartao>
        <div v-if="alertas.length" class="lv-alertas"><div v-for="(a, i) in alertas" :key="i" class="lv-al" :class="a.n"><span class="lv-al-t"><span>{{ a.n==='alto' ? '⚠' : a.n==='medio' ? '!' : 'ℹ' }}</span>{{ a.t }}</span></div></div>
        <section class="lv-pag">
          <h3 class="lv-tit">Faturas</h3>
          <div class="lv-kt-hist"><button v-for="h in hist" :key="h.fat" class="lv-kt-b" :class="{ rev: revPorFat[h.fat],  ab: h.ab, sel: h.fat===atual, pend: h.resta > 0 && !h.ab }" :data-tip="h.rot + ': ' + fmtR(h.v) + (h.resta > 0 && !h.ab ? ' · em aberto ' + fmtR(h.resta) : '')" @click="irFat(h.fat)"><i :style="{ height: Math.max(3, h.v / mxHist * 100) + '%' }"></i><small>{{ h.rot.slice(0, 3) }}</small></button></div>
          <small class="suave">Barra clara = fatura aberta · contorno âmbar = em aberto. Toque para ver a fatura.</small>
        </section>
        <section v-if="proximas.length" class="lv-pag">
          <h3 class="lv-tit">Próximas faturas (parcelas já lançadas)</h3>
          <button v-for="p in proximas" :key="p.fat" class="lv-l lv-btn-lin" @click="irFat(p.fat)"><span>{{ rotFat(p.fat) }} · vence {{ dc(p.venc) }}</span><i></i><b class="num">{{ fmtR(p.gasto) }}</b></button>
        </section>
      </div>
      <div class="lv-col">
        <section class="lv-pag lv-pag-t">
          <div class="lv-folha-cab lv-kt-nav"><button class="lv-seta" aria-label="Fatura anterior" @click="mover(-1)">‹</button><div class="lv-mes"><b>Fatura {{ rotFat(fat.fat) }}</b><small>vence {{ dc(fat.venc) }} · <span class="lv-kt-st" :class="status.c">{{ status.t }}</span></small></div><button class="lv-seta" aria-label="Próxima fatura" @click="mover(1)">›</button></div>
          <div class="lv-l"><span>Total da fatura</span><i></i><b class="num">{{ fmtR(fat.gasto) }}</b></div>
          <div v-if="fat.pago" class="lv-l"><span>Pago</span><i></i><b class="num lv-ent">− {{ fmtR(fat.pago) }}</b></div>
          <div class="lv-l lv-total"><span>A pagar</span><i></i><b class="num">{{ fmtR(fat.resta) }}</b></div>
          <button v-if="fat.resta > 0 && status.t !== 'futura'" class="lv-btn-p lv-kt-pg" @click="pagar">Pagar fatura</button>
          <template v-if="porCat.length">
            <h3 class="lv-tit lv-tit2">Gasto por categoria</h3>
            <div v-for="c in porCat" :key="c.nome" class="lv-kt-cat"><span class="lv-kt-cn"><i class="lv-pt" :style="{ background: c.cor }"></i>{{ c.nome }}</span><span class="lv-barra"><i :style="{ width: c.pct + '%', background: c.cor }"></i></span><b class="num">{{ fmtR(c.v, 0) }}</b></div>
          </template>
          <template v-if="revAtual.length">
            <h3 class="lv-tit lv-tit2">🏦 Do banco para confirmar ({{ revAtual.length }})</h3>
            <select v-if="revAtual.length > 1" v-model="ordR" class="lv-kt-ord" aria-label="Ordenar revisão"><option value="recente">Mais recentes</option><option value="antigo">Mais antigos</option><option value="maior">Maior valor</option><option value="menor">Menor valor</option><option value="az">Nome (A–Z)</option></select>
            <div class="lv-kt-rev-top"><label><input type="checkbox" :checked="revSel.length===revAtual.length" @change="marcarTodos($event.target.checked)"> todas</label><span class="espaco"></span><b class="num">{{ fmtR(revSel.reduce((a, r) => a + valR(r), 0)) }}</b></div>
            <div v-for="r in revAtual" :key="r.x.id" class="lv-kt-rev" :class="{ off: !r.e.sel }">
              <input type="checkbox" v-model="r.e.sel" :aria-label="'Selecionar ' + r.x.descricao">
              <div class="lv-kt-rev-c">
                <div class="lv-kt-rev-l1"><span class="num">{{ dc(r.x.data) }}</span><input v-model="r.e.nome" class="lv-kt-rev-nome" aria-label="Descrição"><span class="lv-kt-val" :class="r.x.saida ? 'lv-sai' : 'lv-ent'"><small>{{ r.x.saida ? 'R$' : '− R$' }}</small><input v-model="r.e.valor" inputmode="decimal" :aria-label="'Valor de ' + r.x.descricao" :class="{ mudou: lerNumero(r.e.valor) !== r.x.valor }"></span></div>
                <div class="lv-kt-rev-l2">
                  <small v-if="r.x.parcela" class="lv-kt-parc">{{ r.x.parcela.n }}/{{ r.x.parcela.total }}</small>
                  <span v-if="r.e.pag" class="lv-kt-pagt">💳 pagamento da fatura</span>
                  <select v-else v-model="r.e.cat" aria-label="Categoria"><option value="">— categoria —</option><optgroup v-for="g in optCat" :key="g.rot" :label="g.rot"><option v-for="c in g.itens" :key="c.id" :value="c.id">{{ c.t }}</option></optgroup></select>
                  <select v-model="r.e.fat" aria-label="Fatura" class="lv-kt-fatsel"><option v-for="f in optFat" :key="f" :value="f">⇄ {{ rotFat(f) }}</option></select>
                </div>
              </div>
            </div>
            <div class="lv-kt-rev-acoes"><button class="lv-btn-s" @click="ignorarSel">Ignorar selecionadas</button><span class="espaco"></span><button class="lv-btn-p" :disabled="ocupado || !revSel.length" @click="confirmarSel">Confirmar {{ revSel.length }}</button></div>
          </template>
          <h3 class="lv-tit lv-tit2">Lançamentos da fatura</h3>
          <button class="lv-kt-add" @click="addCompra">+ Adicionar compra nesta fatura</button>
          <p v-if="!fat.lancs.length" class="suave pequeno">Nenhum lançamento nesta fatura.</p>
          <select v-if="fat.lancs.length > 1" v-model="ordK" class="lv-kt-ord" aria-label="Ordenar"><option value="recente">Mais recentes</option><option value="antigo">Mais antigos</option><option value="maior">Maior valor</option><option value="menor">Menor valor</option><option value="az">Nome (A–Z)</option></select>
          <table v-if="fat.lancs.length" class="lv-tab lv-kt-tab"><tbody><tr v-for="l in ordenar(fat.lancs)" :key="l.id" @click="editar(l)"><td class="num">{{ dc(l.data) }}</td><td><span class="lv-h">{{ l.descricao }}{{ l.parcela ? ' (' + l.parcela.n + '/' + l.parcela.total + ')' : '' }}</span><small>{{ descCat(l) }}</small><small v-if="l.obs" class="lv-obs">“{{ l.obs }}”</small></td><td class="d num" :class="l.tipo==='rec' ? 'lv-ent' : 'lv-sai'">{{ l.tipo==='rec' ? '−' : '' }}{{ fn(l.valor) }}<select class="lv-kt-mv" :value="l.fatura" @click.stop @change="moverL(l, $event.target.value)" aria-label="Mover para outra fatura"><option v-for="f in optFat" :key="f" :value="f">⇄ {{ rotFat(f) }}</option></select></td></tr></tbody></table>
          <div v-for="p in fat.pagamentos" :key="p.id" class="lv-l lv-sub"><span>✓ Pagamento {{ dc(p.data) }}</span><i></i><b class="num">{{ fmtR(p.valorPara) }}</b></div>
        </section>
      </div>
      </div>
    </template>
  </div>`
};
