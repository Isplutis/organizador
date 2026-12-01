// Finanças › Cartões: fatura aberta e próximas, histórico de faturas, gasto por categoria, limite e alertas.
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { avisar } from '../ui.js';
import * as F from '../servicos/fin-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import { db, vivo } from '../db.js';
import { VERSAO } from './config.js';
import { aplicaRegra, categoriaPor } from '../servicos/pluggy-servico.js';

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const rotFat = (f) => MES[+f.slice(5, 7) - 1] + '/' + f.slice(2, 4);
const dc = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '—';
const difD = (a, b) => Math.round((new Date(a + 'T12:00') - new Date(b + 'T12:00')) / 864e5);

export default {
  setup() {
    const { fin, D, abrirLanc } = inject('fin');
    const cartoes = computed(() => fin.value.cartoes.filter((k) => !k.excluido));
    const selId = ref(sessionStorage.getItem('finCartao') || '');
    const k = computed(() => cartoes.value.find((x) => x.id === selId.value) || cartoes.value[0] || null);
    const escolher = (id) => { selId.value = id; sessionStorage.setItem('finCartao', id); fatSel.value = ''; };
    const ini = computed(() => D.inicio.value?.data || '0000');
    // ---- dados do banco (Pluggy): compras, pagamentos e faturas oficiais do cartão vinculado ----
    const imps = vivo(() => db.fImport.toArray(), []), cfgPl = vivo(() => db.meta.get('pluggyCfg'), null), bills = vivo(() => db.meta.get('pluggyFaturas'), null), pendC = vivo(() => db.meta.get('pluggyPendCartao'), null);
    const contaBanco = computed(() => (k.value ? Object.entries(cfgPl.value?.mapa || {}).find(([, ref]) => ref === 'k:' + k.value.id)?.[0] || null : null));
    const infoBanco = computed(() => (contaBanco.value ? (cfgPl.value?.contas || []).flatMap((it) => it.contas || []).find((c) => c.id === contaBanco.value) || null : null));
    const banco = computed(() => !!contaBanco.value && (imps.value.some((x) => x.conta === contaBanco.value) || ((pendC.value?.porConta || {})[contaBanco.value] || []).length > 0 || Array.isArray((bills.value?.porConta || {})[contaBanco.value])));
    // fatura (AAAA-MM no padrão do app) a partir da data de vencimento
    const fatDoVenc = (venc) => { const m = venc.slice(0, 7), kk = k.value; return kk?.configurado && kk.vencimento <= kk.fechamento ? F.addMes(m, -1) : m; };
    const fatDaData = (d) => (k.value?.configurado ? F.faturaDe(k.value, d) : d.slice(0, 7));
    const catDe = (x) => {
      if (x.lancId) { const l = D.lancs.value.find((y) => y.id === x.lancId); if (l?.categoriaId) return l.categoriaId; }
      return x.categoriaApp || aplicaRegra(cfgPl.value?.regras, x.descricao)?.categoriaId || categoriaPor(`${x.descricao} ${x.categoriaBanco || ''}`, true, D.categorias.value);
    };
    const RE_PAG = /pagamento|pgto|payment|pag fatura/i;
    // lançamentos e pagamentos do cartão, agrupados por fatura
    const faturas = computed(() => {
      if (!k.value) return {};
      const g = {}, add = (f) => (g[f] ||= { fat: f, lancs: [], gasto: 0, pago: 0, pagamentos: [], soApp: [] });
      if (banco.value) {
        const lista = (bills.value?.porConta || {})[contaBanco.value];
        const oficiais = Array.isArray(lista) ? lista.filter((b) => b.vencimento) : [];
        const porBill = {};
        for (const b of oficiais) { const x = add(fatDoVenc(b.vencimento)); x.oficial = b; x.venc = b.vencimento; porBill[b.id] = x.fat; }
        const minhas = [...imps.value.filter((x) => x.conta === contaBanco.value && x.status !== 'ignorado' && x.data >= somaDias(hojeStr(), -400)), ...((pendC.value?.porConta || {})[contaBanco.value] || [])];
        const pags = [], ultParc = {};
        for (const x of minhas) {
          if (!x.saida && RE_PAG.test(x.descricao || '')) { pags.push(x); continue; }
          const f = (x.fatura && porBill[x.fatura]) || (x.parcela?.n > 1 ? F.addMes(fatDaData(x.parcela.compra || x.data), x.parcela.n - 1) : fatDaData(x.data)), y = add(f), v = x.saida ? x.valor : -x.valor;
          y.lancs.push({ id: x.id, data: x.data, descricao: x.descricao, valor: x.valor, tipo: x.saida ? 'desp' : 'rec', categoriaId: catDe(x), parcela: x.parcela, banco: true, confirmado: x.status === 'confirmado', pendente: !!x.pendente, imp: x });
          y.somaCompras = (y.somaCompras || 0) + v;
          if (x.saida && x.parcela && x.parcela.total > 1) { const gk = [x.parcela.compra || '', x.parcela.total, Math.round(x.valor * 100), (x.descricao || '').toLowerCase().replace(/\d+\s*\/\s*\d+/g, '').trim().slice(0, 20)].join('|'); if (!ultParc[gk] || ultParc[gk].n < x.parcela.n) ultParc[gk] = { n: x.parcela.n, total: x.parcela.total, f, valor: x.valor }; }
        }
        // parcelas que ainda vão cair nas próximas faturas (uma projeção por compra, a partir da última parcela recebida)
        for (const u of Object.values(ultParc)) for (let i = 1; i <= u.total - u.n; i++) { const z = add(F.addMes(u.f, i)); z.futuro = (z.futuro || 0) + u.valor; }
        // pagamentos: cada um vai para a fatura fechada mais próxima do vencimento (janela −20/+15 dias)
        const fechadas = Object.values(g).filter((x) => x.venc).sort((a, b) => a.venc.localeCompare(b.venc));
        for (const p of pags.sort((a, b) => a.data.localeCompare(b.data))) {
          // sem fatura fechada em aberto na janela: conta como pagamento antecipado da fatura atual
          const alvo = fechadas.find((x) => p.data >= somaDias(x.venc, -20) && p.data <= somaDias(x.venc, 15) && (x.pagoBanco || 0) < (x.oficial?.total ?? x.somaCompras ?? 0) - 0.5)
            || (fechadas.length && p.data <= fechadas[fechadas.length - 1].venc
              ? fechadas.slice().sort((a, b) => Math.abs(new Date(a.venc) - new Date(p.data)) - Math.abs(new Date(b.venc) - new Date(p.data)))[0]
              : add(fechadas.length ? F.addMes(fechadas[fechadas.length - 1].fat, 1) : fatDaData(p.data)));
          if (alvo) { alvo.pagoBanco = (alvo.pagoBanco || 0) + p.valor; alvo.pagamentos.push({ id: p.id, data: p.data, valorPara: p.valor, banco: true }); }
        }
        // lançamentos do app neste cartão que não vieram do banco (não somam, só aparecem)
        const ligados = new Set(minhas.map((x) => x.lancId).filter(Boolean));
        for (const l of D.lancs.value) if (!l.excluido && l.tipo !== 'transf' && l.cartaoId === k.value.id && l.fatura && !ligados.has(l.id)) add(l.fatura).soApp.push(l);
        for (const x of Object.values(g)) {
          x.compras = +(x.somaCompras || 0).toFixed(2);
          x.previsto = !x.oficial && !x.lancs.length && !!x.futuro;
          x.gasto = +(x.oficial ? Math.max(0, x.oficial.total) : x.lancs.length ? x.compras : x.futuro || 0).toFixed(2);
          x.pago = +(x.pagoBanco || 0).toFixed(2);
          x.lancs.sort((a, b) => b.data.localeCompare(a.data));
          x.venc ||= k.value.configurado ? F.vencimentoDe(k.value, x.fat) : null;
          x.resta = Math.max(0, +(x.gasto - x.pago).toFixed(2));
        }
        return g;
      }
      const ini2 = ini.value;
      for (const l of D.lancs.value) {
        if (l.excluido || l.data < ini2) continue;
        if (l.tipo !== 'transf' && l.cartaoId === k.value.id && l.fatura) { const x = add(l.fatura); x.lancs.push(l); x.gasto += (l.tipo === 'rec' ? -1 : 1) * l.valor; }
        else if (l.tipo === 'transf' && l.para?.cartaoId === k.value.id && l.para.fatura) { const x = add(l.para.fatura); x.pago += l.valorPara; x.pagamentos.push(l); }
      }
      for (const x of Object.values(g)) { x.lancs.sort((a, b) => b.data.localeCompare(a.data)); x.venc = k.value.configurado ? F.vencimentoDe(k.value, x.fat) : null; x.resta = Math.max(0, +(x.gasto - x.pago).toFixed(2)); }
      return g;
    });
    // fatura aberta: no modo banco, a primeira depois da última fatura oficial
    const ultimaOficial = computed(() => Object.values(faturas.value).filter((x) => x.oficial).map((x) => x.fat).sort().pop() || null);
    const aberta = computed(() => (banco.value && ultimaOficial.value ? [F.addMes(ultimaOficial.value, 1), k.value?.aberta || ''].sort().pop() : k.value?.aberta || hojeStr().slice(0, 7)));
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
    const hist = computed(() => Array.from({ length: 12 }, (_, i) => { const f = F.addMes(aberta.value, i - 11); const x = faturas.value[f]; return { fat: f, rot: rotFat(f), v: x ? x.gasto : 0, resta: x ? x.resta : 0, ab: f === aberta.value }; }));
    const mxHist = computed(() => Math.max(1, ...hist.value.map((x) => x.v)));
    const alertas = computed(() => {
      const a = [], kk = k.value; if (!kk) return a;
      if (contaBanco.value) {
        const mi = imps.value.filter((x) => x.conta === contaBanco.value), ult = mi.map((x) => x.data).sort().pop();
        const it = (cfgPl.value?.contas || []).find((i) => (i.contas || []).some((c) => c.id === contaBanco.value));
        if (!mi.length && !((pendC.value?.porConta || {})[contaBanco.value] || []).length) a.push({ n: 'medio', t: `${it?.banco || 'O banco'} não envia as compras deste cartão pela conexão — só limite e valor usado. As faturas abaixo usam o que estiver lançado no app.` });
        else if (ult && ult < somaDias(hojeStr(), -10)) a.push({ n: 'medio', t: `O banco enviou compras do cartão só até ${dc(ult)}${it?.execucao && it.execucao !== 'SUCCESS' ? ' (última atualização: ' + it.execucao + ')' : ''}. Faturas depois disso ficam incompletas até ele mandar o resto.` });
      }
      if (!kk.configurado) { a.push({ n: 'medio', t: 'Configure fechamento e vencimento em Ajustes › Cartões.' }); return a; }
      const fech = `${aberta.value}-${String(kk.fechamento).padStart(2, '0')}`;
      const dF = fech ? difD(fech, hojeStr()) : null;
      if (dF != null && dF >= 0 && dF <= 5) a.push({ n: 'info', t: `Fatura fecha em ${dF === 0 ? 'hoje' : dF + ' dia(s)'} (${dc(fech)}). Compras a partir do fechamento vão para a próxima.` });
      const ant = faturas.value[F.addMes(aberta.value, -1)];
      if (ant && ant.resta > 0) { const dV = ant.venc ? difD(ant.venc, hojeStr()) : null; a.push({ n: dV != null && dV < 0 ? 'alto' : 'medio', t: `Fatura de ${rotFat(ant.fat)}: ${F.fmtR(ant.resta)} ${dV == null ? 'em aberto' : dV < 0 ? 'vencida há ' + -dV + ' dia(s)' : dV === 0 ? 'vence hoje' : 'vence em ' + dV + ' dia(s)'}` }); }
      const lp = lim.value.pct; if (lp != null && lp >= 80) a.push({ n: lp >= 100 ? 'alto' : 'medio', t: `Limite ${lp}% usado (inclui parcelas futuras).` });
      return a;
    });
    function pagar() {
      const f = fat.value; if (!(f.resta > 0)) return avisar('Nada a pagar nesta fatura');
      abrirLanc({ tipo: 'transf', descricao: 'Pagamento fatura ' + k.value.nome, valor: f.resta, deConta: k.value.contaId, paraCartao: k.value.id, fatura: f.fat, data: hojeStr() });
    }
    const lim = computed(() => {
      const ib = infoBanco.value;
      if (ib && ib.limite) { const usado = Math.max(0, ib.limite - (ib.disponivel ?? ib.limite)); return { limite: ib.limite, usado, livre: ib.disponivel ?? null, pct: Math.round(usado / ib.limite * 100), banco: true }; }
      return { limite: k.value?.limite, usado: k.value?.usado, livre: k.value?.livre, pct: k.value?.pct, banco: false };
    });
    // Diagnóstico: resumo dos dados do banco e do cálculo (sem senhas/chaves) para copiar e enviar
    const diag = ref('');
    async function diagnostico() {
      const L = [], cfg = cfgPl.value || {}, imp = imps.value, fb = bills.value?.porConta || {};
      L.push('DIAGNÓSTICO CARTÕES · ' + new Date().toISOString().slice(0, 16) + ' · app ' + VERSAO);
      L.push('última atualização do banco: ' + (localStorage.getItem('pluggyUlt') || '—') + ' · faturas oficiais em: ' + (bills.value?.atualizadoEm || 'nunca'));
      for (const it of cfg.contas || []) {
        L.push(`\n# ${it.banco || '?'} ${it.erro ? 'ERRO: ' + it.erro : ''} status=${it.status || ''}/${it.execucao || ''}`);
        for (const c of it.contas || []) {
          const mi = imp.filter((x) => x.conta === c.id), st = {}, pend = ((pendC.value?.porConta || {})[c.id] || []);
          for (const x of mi) st[x.status] = (st[x.status] || 0) + 1;
          L.push(`- conta ${c.id.slice(0, 8)} tipo=${c.tipo}/${c.subtipo || ''} nome="${c.nome || ''}" vínculo=${(cfg.mapa || {})[c.id] || '—'} saldo=${c.saldo ?? ''} limite=${c.limite ?? ''} disp=${c.disponivel ?? ''} fech=${c.fechamento || ''} venc=${c.vencimento || ''}`);
          L.push(`  importadas=${mi.length} ${JSON.stringify(st)} saídas=${mi.filter((x) => x.saida).length} entradas=${mi.filter((x) => !x.saida).length} comFatura=${mi.filter((x) => x.fatura).length} parceladas=${mi.filter((x) => x.parcela).length} pendentesCartão=${pend.length} (${pend.reduce((a, x) => a + (x.saida ? x.valor : 0), 0).toFixed(0)}) período=${mi.map((x) => x.data).sort()[0] || '—'}..${mi.map((x) => x.data).sort().pop() || '—'}`);
          if (c.tipo === 'CREDIT') {
            const porMes = {}; for (const x of mi) { const m = x.data.slice(0, 7); porMes[m] = porMes[m] || [0, 0, 0]; porMes[m][x.saida ? 0 : 1] += x.valor; porMes[m][2]++; }
            L.push('  por mês (compras/créditos/qtd): ' + Object.entries(porMes).sort().map(([m, v]) => `${m}:${v[0].toFixed(0)}/${v[1].toFixed(0)}/${v[2]}`).join(' '));
            const ofi = fb[c.id]; L.push('  faturas oficiais: ' + (Array.isArray(ofi) ? ofi.map((b) => `${b.vencimento}=${b.total}`).join(' ') || 'nenhuma' : ofi?.erro ? 'ERRO ' + ofi.erro : 'não buscadas'));
            L.push('  amostra: ' + mi.slice().sort((a, b) => b.data.localeCompare(a.data)).slice(0, 8).map((x) => `${x.data} ${x.saida ? '-' : '+'}${x.valor} ${x.parcela ? x.parcela.n + '/' + x.parcela.total + (x.parcela.compra ? '@' + x.parcela.compra : '') : ''} ${x.fatura ? 'F' : ''} "${(x.descricao || '').slice(0, 18)}"`).join(' | '));
          }
        }
      }
      L.push('\n# Cartões no app');
      for (const kk of cartoes.value) L.push(`- ${kk.nome} id=${kk.id} fech=${kk.fechamento || '—'} venc=${kk.vencimento || '—'} limite=${kk.limite || '—'} aberta=${kk.aberta || ''} usadoApp=${(kk.usado || 0).toFixed(2)} lancsApp=${D.lancs.value.filter((l) => !l.excluido && l.cartaoId === kk.id).length} vinculado=${Object.entries(cfg.mapa || {}).find(([, r]) => r === 'k:' + kk.id)?.[0]?.slice(0, 8) || 'NÃO'}`);
      if (k.value) L.push(`\n# Faturas calculadas (${k.value.nome}, modo ${banco.value ? 'banco' : 'app'}): ` + Object.values(faturas.value).sort((a, b) => a.fat.localeCompare(b.fat)).map((x) => `${x.fat}${x.oficial ? '*' : ''}=${x.gasto.toFixed(0)} pago ${x.pago.toFixed(0)} (${x.lancs.length}c)`).join(' · '));
      diag.value = L.join('\n');
      try { await navigator.clipboard.writeText(diag.value); avisar('Diagnóstico copiado'); } catch { avisar('Copie o texto abaixo'); }
    }
    const editar = (l) => { if (l.banco) { if (l.imp?.lancId) { const x = D.lancs.value.find((y) => y.id === l.imp.lancId); if (x) return abrirLanc({ editar: x }); } return avisar(l.confirmado ? 'Lançamento confirmado' : 'Veio do banco e ainda não foi confirmado — confirme em Finanças › Banco'); } abrirLanc({ editar: l }); };
    const descCat = (l) => { const c = fin.value.catPor[l.categoriaId]; const t = fin.value.topo(l.categoriaId); return c ? (c.paiId && t ? t.nome + ' › ' + c.nome : c.nome) : 'Sem categoria'; };
    const fn = (v) => (v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return { diag, diagnostico, banco, lim, ultimaOficial, irFat, cartoes, k, escolher, fat, atual, aberta, mover, status, porCat, proximas, hist, mxHist, alertas, pagar, editar, descCat, rotFat, dc, fn, fmtR: F.fmtR };
  },
  template: `
  <div class="lv-kt">
    <p v-if="!cartoes.length" class="vazio">Nenhum cartão nesta visão. Cadastre em Ajustes › Cartões de crédito.</p>
    <template v-else>
      <div v-if="cartoes.length > 1" class="lv-tipos"><button v-for="c in cartoes" :key="c.id" :class="{ on: k && c.id===k.id }" @click="escolher(c.id)">💳 {{ c.nome }}</button></div>
      <div class="lv-kt-cols">
      <div class="lv-col">
        <section class="lv-pag">
          <div class="lv-tit-l"><h3 class="lv-tit">💳 {{ k.nome }}</h3><small class="suave">{{ k.configurado ? 'fecha dia ' + k.fechamento + ' · vence dia ' + k.vencimento : 'datas não configuradas' }}</small></div>
          <div class="lv-l"><span>Limite</span><i></i><b class="num">{{ lim.limite ? fmtR(lim.limite, 0) : '—' }}</b></div>
          <div class="lv-l"><span>Usado (inclui parcelas futuras)</span><i></i><b class="num">{{ fmtR(lim.usado) }}</b></div>
          <div class="lv-l lv-total"><span>Disponível</span><i></i><b class="num">{{ lim.livre != null ? fmtR(lim.livre) : '—' }}</b></div>
          <span v-if="lim.limite" class="lv-barra lv-kt-lim"><i :class="{ alto: lim.pct >= 80, medio: lim.pct >= 60 && lim.pct < 80 }" :style="{ width: Math.min(100, lim.pct) + '%' }"></i></span>
          <small class="suave lv-kt-fonte">{{ banco ? '🏦 Atualizado pelo banco' + (ultimaOficial ? ' · faturas oficiais' : ' · faturas calculadas pelas compras') : 'Com base nos lançamentos do app' }}</small>
        </section>
        <div v-if="alertas.length" class="lv-alertas"><div v-for="(a, i) in alertas" :key="i" class="lv-al" :class="a.n"><span class="lv-al-t"><span>{{ a.n==='alto' ? '⚠' : a.n==='medio' ? '!' : 'ℹ' }}</span>{{ a.t }}</span></div></div>
        <section class="lv-pag">
          <h3 class="lv-tit">Faturas — últimos 12 meses</h3>
          <div class="lv-kt-hist"><button v-for="h in hist" :key="h.fat" class="lv-kt-b" :class="{ ab: h.ab, sel: h.fat===atual, pend: h.resta > 0 && !h.ab }" :data-tip="h.rot + ': ' + fmtR(h.v) + (h.resta > 0 && !h.ab ? ' · em aberto ' + fmtR(h.resta) : '')" @click="irFat(h.fat)"><i :style="{ height: Math.max(3, h.v / mxHist * 100) + '%' }"></i><small>{{ h.rot.slice(0, 3) }}</small></button></div>
          <small class="suave">Barra clara = fatura aberta · contorno âmbar = em aberto. Toque para ver a fatura.</small>
        </section>
        <button class="lv-kt-diag" @click="diagnostico">🩺 Diagnóstico (copiar para enviar)</button>
        <textarea v-if="diag" class="lv-kt-diagtxt" readonly :value="diag" rows="8" @focus="$event.target.select()"></textarea>
        <section v-if="proximas.length" class="lv-pag">
          <h3 class="lv-tit">Próximas faturas (parcelas já lançadas)</h3>
          <button v-for="p in proximas" :key="p.fat" class="lv-l lv-btn-lin" @click="irFat(p.fat)"><span>{{ rotFat(p.fat) }} · vence {{ dc(p.venc) }}</span><i></i><b class="num">{{ fmtR(p.gasto) }}</b></button>
        </section>
      </div>
      <div class="lv-col">
        <section class="lv-pag lv-pag-t">
          <div class="lv-folha-cab lv-kt-nav"><button class="lv-seta" aria-label="Fatura anterior" @click="mover(-1)">‹</button><div class="lv-mes"><b>Fatura {{ rotFat(fat.fat) }}</b><small>vence {{ dc(fat.venc) }} · <span class="lv-kt-st" :class="status.c">{{ status.t }}</span></small></div><button class="lv-seta" aria-label="Próxima fatura" @click="mover(1)">›</button></div>
          <div class="lv-l"><span>{{ fat.previsto ? 'Parcelas previstas' : fat.oficial ? 'Total da fatura (banco)' : 'Total das compras' }}</span><i></i><b class="num">{{ fmtR(fat.gasto) }}</b></div>
          <div v-if="fat.oficial && Math.abs((fat.compras || 0) - fat.gasto) > 1" class="lv-l lv-sub"><span>Compras e estornos desta fatura</span><i></i><b class="num">{{ fmtR(fat.compras) }}</b></div>
          <div v-if="fat.pago" class="lv-l"><span>Pago</span><i></i><b class="num lv-ent">− {{ fmtR(fat.pago) }}</b></div>
          <div class="lv-l lv-total"><span>A pagar</span><i></i><b class="num">{{ fmtR(fat.resta) }}</b></div>
          <button v-if="fat.resta > 0 && status.t !== 'futura'" class="lv-btn-p lv-kt-pg" @click="pagar">Pagar fatura</button>
          <template v-if="porCat.length">
            <h3 class="lv-tit lv-tit2">Gasto por categoria</h3>
            <div v-for="c in porCat" :key="c.nome" class="lv-kt-cat"><span class="lv-kt-cn"><i class="lv-pt" :style="{ background: c.cor }"></i>{{ c.nome }}</span><span class="lv-barra"><i :style="{ width: c.pct + '%', background: c.cor }"></i></span><b class="num">{{ fmtR(c.v, 0) }}</b></div>
          </template>
          <h3 class="lv-tit lv-tit2">Lançamentos da fatura</h3>
          <p v-if="!fat.lancs.length" class="suave pequeno">Nenhum lançamento nesta fatura.</p>
          <table v-else class="lv-tab lv-kt-tab"><tbody><tr v-for="l in fat.lancs" :key="l.id" @click="editar(l)"><td class="num">{{ dc(l.data) }}</td><td><span class="lv-h">{{ l.descricao }}{{ l.parcela ? ' (' + l.parcela.n + '/' + l.parcela.total + ')' : '' }}<em v-if="l.pendente" class="lv-kt-nc">pendente no banco</em><em v-else-if="l.banco && !l.confirmado" class="lv-kt-nc">a confirmar</em></span><small>{{ descCat(l) }}</small><small v-if="l.obs" class="lv-obs">“{{ l.obs }}”</small></td><td class="d num" :class="l.tipo==='rec' ? 'lv-ent' : 'lv-sai'">{{ l.tipo==='rec' ? '−' : '' }}{{ fn(l.valor) }}</td></tr></tbody></table>
          <template v-if="fat.soApp && fat.soApp.length"><h3 class="lv-tit lv-tit2">Só no app (sem par no banco)</h3><button v-for="l in fat.soApp" :key="l.id" class="lv-l lv-btn-lin lv-sub" @click="editar(l)"><span>{{ dc(l.data) }} · {{ l.descricao }}</span><i></i><b class="num">{{ fmtR(l.valor) }}</b></button></template>
          <div v-for="p in fat.pagamentos" :key="p.id" class="lv-l lv-sub"><span>✓ Pagamento {{ dc(p.data) }}</span><i></i><b class="num">{{ fmtR(p.valorPara) }}</b></div>
        </section>
      </div>
      </div>
    </template>
  </div>`
};
