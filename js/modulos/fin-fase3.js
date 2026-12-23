// Finanças · abas da Fase 3: Hoje, Planejar, Análises, Investimentos.
import { ref, computed, inject, watch, reactive } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';
import * as P from '../servicos/fin-plano.js';
import * as T from '../servicos/fin-teto.js';
import { lerPlanos, Hoje2027, Semanas2027 } from './fin-2027.js';

const R = (n) => F.fmtR(n, 0);
const ddmm = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
// dados comuns: plano do mês atual e renda padrão (média de 3 meses)
function usarPlano() {
  const { fin, finDe, visao, D } = inject('fin');
  const hoje = hojeStr(), mesAtual = F.mesDe(hoje);
  const planos = vivo(lerPlanos, []);
  const faturasAuto = (m) => T.faturasAntigas(D.lancs.value, D.cartoes.value, m, F.vencimentoDe);
  const planoDe = (m) => T.planoDoMes(planos.value, m, P.idPlano(m, visao.value), faturasAuto(m));
  const plano = computed(() => planoDe(mesAtual));
  const finAtual = computed(() => (fin.value.mes === mesAtual ? fin.value : finDe(mesAtual)));
  const rendaPadrao = computed(() => P.sugestao(finDe, mesAtual).renda);
  return { fin, finDe, visao, D, hoje, mesAtual, planos, plano, planoDe, faturasAuto, finAtual, rendaPadrao };
}

export const FinHoje = {
  components: { Hoje2027 },
  setup() {
    const { finDe, D, hoje, mesAtual, plano, planoDe, finAtual, rendaPadrao } = usarPlano();
    const { irAba } = inject('fin');
    const invest = vivo(async () => (await db.fInvest.toArray()).filter((i) => !i.excluido), []);
    const pendBanco = vivo(() => db.fImport.where('status').equals('pendente').count().catch(() => 0), 0);
    const h = computed(() => P.calcHoje(finAtual.value, plano.value, hoje, rendaPadrao.value));
    const finAnt = computed(() => finDe(F.addMes(mesAtual, -1)));
    const prox = computed(() => { const ate = new Date(hoje + 'T12:00'); ate.setDate(ate.getDate() + 7); const lim7 = ate.toISOString().slice(0, 10);
      return finAtual.value.fixas.filter((f) => !f.pago && !f.naFatura && f.venc >= hoje && f.venc <= lim7).map((f) => ({ n: f.nome, d: ddmm(f.venc), v: f.moeda === 'USD' ? f.valor * finAtual.value.cot : f.valor, rec: f.tipo === 'rec' })); });
    // o jogo só fica sabendo se cada dia ficou dentro do "posso gastar" (sem valores)
    watch([finAtual, plano, rendaPadrao], () => { P.registrarJogo(finAtual.value, plano.value, hoje, rendaPadrao.value).catch(() => {}); }, { immediate: true });
    const planoAnt = computed(() => planoDe(F.addMes(mesAtual, -1)));
    const sdAnt = computed(() => { const mA = F.addMes(mesAtual, -1); try { return P.saude({ fin: finAnt.value, finAnt: finDe(F.addMes(mesAtual, -2)), invest: invest.value, lancs: D.lancs.value, hoje: mA + '-' + String(F.diasNoMes(mA)).padStart(2, '0') }).total; } catch { return null; } });
    watch([finAnt, planoAnt, sdAnt], () => { P.registrarMes(finAnt.value, planoAnt.value, sdAnt.value).catch(() => {}); }, { immediate: true });
    // v2.29.0 (protótipo aprovado em 15/12): Hoje = posso gastar + mês, banco para conferir, faturas, metas e saldos
    const mesBar = computed(() => { const x = h.value; if (!x || x.semRenda) return null; const lim = Math.max(1, x.lim), gasto = x.ateOntem + x.deHoje, dias = F.diasNoMes(mesAtual);
      return { gasto, lim, pct: Math.min(100, gasto / lim * 100), ritmo: +hoje.slice(8, 10) / dias * 100 }; });
    const faturas = computed(() => (finAtual.value?.cartoes || []).filter((k) => !k.excluido).map((k) => {
      const pend = Math.max(0, k.anteriorPendente || 0), v = pend > 0 ? pend : k.faturaAberta || 0, venc = pend > 0 ? k.vencAnterior : k.vencAberta;
      const dias = venc ? Math.round((new Date(venc + 'T12:00') - new Date(hoje + 'T12:00')) / 864e5) : null;
      return { id: k.id, nome: k.nome, v, venc, livre: k.pct != null ? 100 - k.pct : null, st: pend > 0 ? (dias != null && dias <= 3 ? 'pagar' : 'fechada') : 'aberta', dias };
    }).filter((x) => x.v > 0 || x.venc));
    const metas = computed(() => (finAtual.value?.metas || []).filter((x) => !x.excluido && x.meta > 0).slice(0, 2));
    const saldo = computed(() => { const cs = (finAtual.value?.contas || []).filter((c) => !c.excluido); const conf = cs.map((c) => c.conferidoEm || '').filter(Boolean).sort();
      return { total: finAtual.value?.saldoTotal || 0, n: cs.length, desde: conf.length === cs.length && conf.length ? conf[0] : null }; });
    const domingo = new Date(hoje + 'T12:00').getDay() === 0;
    return { pendBanco, h, prox, R, irAba, plano, nomeMes: F.nomeMes, mesAtual, mesBar, faturas, metas, saldo, domingo, ddmm };
  },
  template: `
  <div class="f3">
    <section v-if="h && !h.semRenda" class="f3-card f3-posso" :class="{ neg: h.resta < 0 }">
      <span class="tj-et">POSSO GASTAR HOJE</span>
      <b class="f3-grande">{{ R(Math.max(0, h.resta)) }}</b>
      <p>{{ h.deHoje > 0 ? 'Já gastei ' + R(h.deHoje) + ' hoje' : 'Nada gasto hoje ainda' }}{{ h.resta < 0 ? ' · passou ' + R(-h.resta) + ', amanhã cai um pouco' : ' · o que sobrar soma amanhã' }}</p>
      <div v-if="mesBar" class="f4-bar"><i :style="{ width: mesBar.pct + '%' }"></i><b :style="{ left: mesBar.ritmo + '%' }"></b></div>
      <div v-if="mesBar" class="f4-leg"><span>{{ R(mesBar.gasto) }} de {{ R(mesBar.lim) }} no mês</span><span :class="mesBar.pct <= mesBar.ritmo ? 'ok' : 'alerta'">{{ mesBar.pct <= mesBar.ritmo ? 'abaixo do ritmo' : 'acima do ritmo' }}</span></div>
    </section>
    <section v-else-if="h" class="f3-card"><span class="tj-et">POSSO GASTAR HOJE</span><p>Para calcular, preciso saber a renda do mês.</p><button class="tj-btn" @click="irAba('planejar')">Planejar {{ nomeMes(mesAtual) }}</button></section>

    <Hoje2027></Hoje2027>

    <button v-if="pendBanco" class="tj-triagem" @click="irAba('banco')"><span class="tj-et">PARA CONFERIR · BANCO</span><b>{{ pendBanco }} lançamento{{ pendBanco > 1 ? 's' : '' }} esperando a categoria</b><small>1 toque confirma a sugestão; o app aprende para as próximas.</small></button>

    <div v-if="faturas.length" class="f4-rot"><span>Faturas</span><button class="fc-link" @click="irAba('cartoes')">ver todas ›</button></div>
    <section v-if="faturas.length" class="f3-card">
      <div v-for="k in faturas" :key="k.id" class="f4-fat"><span class="f4-ic">{{ k.nome.slice(0, 2).toUpperCase() }}</span>
        <span class="f4-t"><b>{{ k.nome }}</b><small>{{ k.venc ? (k.dias === 0 ? 'vence hoje' : k.dias === 1 ? 'vence amanhã' : k.dias < 0 ? 'venceu ' + ddmm(k.venc) : 'vence ' + ddmm(k.venc)) : 'sem datas: configure em Faturas' }}{{ k.livre != null ? ' · limite ' + k.livre + '% livre' : '' }}</small></span>
        <span class="f4-v">{{ R(k.v) }}<small :class="k.st === 'pagar' ? 'passou' : k.st === 'fechada' ? 'alerta' : ''">{{ k.st === 'pagar' ? 'pagar' : k.st }}</small></span></div>
    </section>

    <div class="f4-rot"><span>Metas</span><button class="fc-link" @click="irAba('metas')">ver ›</button></div>
    <section class="f3-card">
      <p v-if="!metas.length" class="dica">Crie uma meta (caixinha com valor-alvo) em Metas: casamento, reserva, viagem…</p>
      <div v-for="x in metas" :key="x.id" class="f4-meta"><div><b>{{ x.nome }}</b><span>{{ x.pct }}%</span></div><span class="f4-bar fino"><i :style="{ width: x.pct + '%' }"></i></span><small>{{ R(x.saldo) }} de {{ R(x.meta) }}{{ x.mesesFalta ? ' · ~' + x.mesesFalta + ' meses no ritmo atual' : '' }}</small></div>
    </section>

    <div class="f4-rot"><span>Saldos</span><small>{{ saldo.desde ? 'conferidos desde ' + ddmm(saldo.desde) : 'ainda não conferidos' }}</small></div>
    <button class="f3-card f4-saldo" @click="irAba('contas')"><span><b>{{ R(saldo.total) }}</b><small>em {{ saldo.n }} conta{{ saldo.n === 1 ? '' : 's' }}{{ domingo ? ' · hoje é dia de conferir (+15 XP)' : ' · domingo é dia de conferir (+15 XP)' }}</small></span><span class="fc-link">conferir ›</span></button>

    <section v-if="prox.length" class="f3-card"><span class="tj-et">PRÓXIMOS 7 DIAS</span>
      <div v-for="(x, i) in prox" :key="i" class="f3-linha"><span>{{ x.n }} · {{ x.d }}</span><b :style="{ color: x.rec ? '#8FC27A' : '' }">{{ x.rec ? '+' : '' }}{{ R(x.v) }}</b></div></section>
  </div>`
};

export const FinPlanejar = {
  setup() {
    const { finDe, visao, hoje, mesAtual, planos, faturasAuto } = usarPlano();
    const dia = +hoje.slice(8, 10);
    const prox = F.addMes(mesAtual, 1);
    const temPlano = (m) => planos.value.some((p) => p.id === P.idPlano(m, visao.value));
    const alvo = ref(dia >= 20 ? prox : mesAtual);
    const sug = computed(() => P.sugestao(finDe, alvo.value));
    const ano = computed(() => planos.value.find((p) => p.id === T.idAno(alvo.value))), teto = computed(() => ano.value?.teto?.[alvo.value] ?? null);
    const f = reactive({ renda: 0, guardar: 0, faturas: '', lim: {} }); const carregado = ref('');
    watch([alvo, sug, planos], () => {
      const k = alvo.value + visao.value + planos.value.length; if (carregado.value === k && (f.renda || !sug.value.renda)) return; carregado.value = k; // a sugestão pode chegar depois de a tela abrir
      const p = planos.value.find((x) => x.id === P.idPlano(alvo.value, visao.value));
      f.renda = p?.renda || sug.value.renda; f.guardar = p ? p.guardar || 0 : ano.value?.aporte?.[alvo.value] || 0; f.faturas = p?.faturas ?? ''; f.lim = Object.fromEntries(sug.value.cats.map((c) => [c.id, c.atual || c.sugerido || 0]));
    }, { immediate: true });
    const somaLim = computed(() => Object.values(f.lim).reduce((a, v) => a + (+v || 0), 0));
    const auto = computed(() => faturasAuto(alvo.value)), faturas = computed(() => (f.faturas === '' ? null : Math.max(0, +f.faturas || 0))); // vazio = automático
    const base = computed(() => T.contaDoMes(+f.renda || 0, sug.value.fixas, { guardar: f.guardar, teto: teto.value, faturas: faturas.value ?? auto.value }).lim);
    const livre = computed(() => base.value - somaLim.value);
    const diasAlvo = computed(() => F.diasNoMes(alvo.value));
    async function salvar() {
      await P.salvarPlano({ mes: alvo.value, visao: visao.value, renda: f.renda, guardar: f.guardar, faturas: faturas.value, limites: f.lim });
      avisar('Plano de ' + F.nomeMes(alvo.value) + ' salvo');
    }
    // v2.30.0: 1 toque aplica a sugestão (renda média e limites sugeridos) e salva; os limites mostram só as 5 categorias mais usadas
    async function usarSugestao() { f.renda = sug.value.renda; f.lim = Object.fromEntries(sug.value.cats.map((c) => [c.id, c.sugerido || c.atual || 0])); await salvar(); }
    const todas = ref(false), top5 = computed(() => [...sug.value.cats].sort((a, b) => (b.media || 0) - (a.media || 0)).slice(0, 5));
    return { teto, auto, base, irAba: inject('fin').irAba, alvo, mesAtual, prox, temPlano, sug, f, somaLim, livre, diasAlvo, salvar, usarSugestao, todas, top5, R, nomeMes: F.nomeMes, faltam: F.diasNoMes(mesAtual) - dia };
  },
  template: `
  <div class="f3">
    <div class="abas-seg f3-alvo"><button :class="{ ativo: alvo === mesAtual }" @click="alvo = mesAtual">{{ nomeMes(mesAtual) }}{{ temPlano(mesAtual) ? ' ✓' : '' }}</button><button :class="{ ativo: alvo === prox }" @click="alvo = prox">{{ nomeMes(prox) }}{{ temPlano(prox) ? ' ✓' : '' }}</button></div>
    <section v-if="alvo === prox && !temPlano(prox)" class="f3-card f3-aviso"><span class="tj-et">FALTAM {{ faltam }} DIAS PARA {{ nomeMes(prox).toUpperCase() }}</span><small>Planeje antes de o mês começar. A partir do dia 25, o Refúgio lembra até o plano estar pronto.</small></section>
    <button class="tj-btn f3-salvar" @click="usarSugestao">Usar a sugestão e salvar</button>
    <section class="f3-card">
      <div class="f3-passo"><span>1</span><div><b>Renda prevista</b><small>média das entradas dos últimos 3 meses: {{ R(sug.renda) }}</small></div><input v-model.number="f.renda" type="number" inputmode="decimal" min="0" step="10" aria-label="Renda prevista"></div>
      <div class="f3-passo"><span>2</span><div><b>Contas fixas</b><small>as fixas de despesa cadastradas para o mês</small></div><b class="neg">− {{ R(sug.fixas) }}</b></div>
      <div class="f3-passo"><span>3</span><div><b>Guardar no mês</b><small>reserva e metas · sai antes do “posso gastar hoje”</small></div><input v-model.number="f.guardar" type="number" inputmode="decimal" min="0" step="10" aria-label="Guardar no mês"></div>
      <template v-if="teto != null">
        <div class="f3-passo"><span>4</span><div><b>Faturas de compras antigas</b><small>vencem neste mês · vazio = automático ({{ R(auto) }})</small></div><input v-model="f.faturas" type="number" inputmode="decimal" min="0" step="0.01" :placeholder="String(Math.round(auto))" aria-label="Faturas de compras antigas"></div>
        <div class="f3-passo"><span>5</span><div><b>Teto do cartão</b><small>compras novas, pagas nas próximas faturas</small></div><button class="fc-link" @click="irAba('plano')">+ {{ R(teto) }}</button></div>
        <div class="f3-passo"><span>=</span><div><b>Para o dia a dia</b><small>base do “posso gastar hoje”</small></div><b :class="base >= 0 ? 'ok' : 'neg'">{{ R(base) }}</b></div>
      </template>
      <button v-else class="fc-link" @click="irAba('plano')">Definir o teto do cartão no Plano do ano</button>
      <div class="f3-passo"><span>{{ teto != null ? 6 : 4 }}</span><div><b>Limites por categoria</b><small>abaixo · alerta em 80% e ao passar</small></div><b class="alerta">− {{ R(somaLim) }}</b></div>
      <div class="f3-passo"><span>{{ teto != null ? 7 : 5 }}</span><div><b>Livre para o dia a dia</b><small>sem categoria com limite</small></div><b :class="livre >= 0 ? 'ok' : 'neg'">{{ R(livre) }}<small> · {{ R(Math.max(0, livre) / diasAlvo) }}/dia</small></b></div>
    </section>
    <section class="f3-card"><span class="tj-et">LIMITES POR CATEGORIA</span>
      <div v-for="c in (todas ? sug.cats : top5)" :key="c.id" class="f3-cat"><span><b>{{ c.nome }}</b><small>{{ c.media ? 'média 3 meses: ' + R(c.media) : 'sem gastos recentes' }}</small></span><input v-model.number="f.lim[c.id]" type="number" inputmode="decimal" min="0" step="10" :aria-label="'Limite de ' + c.nome"></div>
      <button v-if="sug.cats.length > 5" class="fc-link" @click="todas = !todas">{{ todas ? 'mostrar só as 5 mais usadas' : 'mostrar todas (' + sug.cats.length + ')' }}</button>
      <small class="dica">0 = sem limite. Aviso em 80% e 100%. Os limites valem para todos os meses até você mudar. Mês dentro do plano = baú.</small>
    </section>
    <button class="tj-btn f3-salvar" @click="salvar">Salvar o plano de {{ nomeMes(alvo) }}</button>
  </div>`
};

export const FinAnalises = {
  components: { Semanas2027 },
  setup() {
    const { fin, finDe } = inject('fin');
    const modo = ref('mes');
    const am = computed(() => P.analiseMes(finDe, fin.value));
    const ano = computed(() => (modo.value === 'ano' ? P.analiseAno(finDe, fin.value.mes.slice(0, 4)) : null));
    const barras = (L, k) => { const mx = Math.max(1, ...L.map((x) => x[k])); return L.map((x) => ({ ...x, h: Math.round(x[k] / mx * 120) })); };
    const mesCurto = (m) => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
    return { modo, am, ano, barras, mesCurto, R, fin, nomeMes: F.nomeMes };
  },
  template: `
  <div class="f3">
    <div class="abas-seg"><button :class="{ ativo: modo === 'mes' }" @click="modo = 'mes'">Mês</button><button :class="{ ativo: modo === 'ano' }" @click="modo = 'ano'">Ano</button></div>
    <template v-if="modo === 'mes'">
      <Semanas2027></Semanas2027>
      <section class="f3-card"><span class="tj-et">GASTOS DOS ÚLTIMOS 6 MESES</span>
        <div class="f3-barras"><div v-for="b in barras(am.seis, 'desp')" :key="b.m"><small>{{ (b.desp / 1000).toFixed(1).replace('.', ',') }}k</small><i :class="{ on: b.m === fin.mes }" :style="{ height: b.h + 'px' }"></i><small>{{ mesCurto(b.m) }}</small></div></div>
        <small class="dica">{{ nomeMes(fin.mes) }}: {{ R(fin.despesas) }} em gastos · média dos 3 meses anteriores: {{ R(fin.mediaDesp) }}</small></section>
      <section class="f3-card"><span class="tj-et">O QUE MAIS MUDOU · MÉDIA 3 MESES → ESTE MÊS</span>
        <p v-if="!am.vari.length" class="dica">Ainda não há meses suficientes para comparar.</p>
        <div v-for="v in am.vari" :key="v.nome" class="f3-linha"><span><b>{{ v.nome }}</b><small>{{ R(v.antes) }} → {{ R(v.agora) }}</small></span><b :class="v.dif == null ? '' : v.dif > 10 ? 'neg' : v.dif < -10 ? 'ok' : ''">{{ v.dif == null ? 'novo' : (v.dif > 0 ? '+' : '') + v.dif + '%' }}</b></div></section>
    </template>
    <template v-else-if="ano">
      <section class="f3-card"><span class="tj-et">{{ fin.mes.slice(0, 4) }} · GASTOS POR MÊS</span>
        <div class="f3-barras ano"><div v-for="b in barras(ano.meses, 'desp')" :key="b.m"><i :class="{ on: b.m === fin.mes }" :style="{ height: b.h + 'px' }"></i><small>{{ mesCurto(b.m).slice(0, 1).toUpperCase() }}</small></div></div></section>
      <section class="f3-card"><span class="tj-et">NO ANO</span>
        <div class="f3-linha"><span>Entradas</span><b class="ok">{{ R(ano.rec) }}</b></div><div class="f3-linha"><span>Gastos</span><b>{{ R(ano.desp) }}</b></div>
        <div class="f3-linha"><span>Guardou</span><b :class="ano.guardou >= 0 ? 'ok' : 'neg'">{{ R(ano.guardou) }} · {{ ano.pct }}% da renda</b></div>
        <div v-if="ano.top" class="f3-linha"><span>Maior categoria</span><b>{{ ano.top.nome }} · {{ ano.top.pct }}%</b></div>
        <div v-if="ano.caro" class="f3-linha"><span>Mês mais caro</span><b>{{ nomeMes(ano.caro) }}</b></div></section>
    </template>
  </div>`
};

export const FinInvest = {
  components: { Modal },
  setup() {
    const { mes } = inject('fin');
    const lista = vivo(async () => db.fInvest.toArray(), []);
    const rs = computed(() => P.resumoInvest(lista.value, mes.value));
    const ed = ref(null), ap = ref(null), hoje = hojeStr();
    const novo = () => { ed.value = { nome: '', tipo: 'reserva', instituicao: '', saldo: 0, inicial: 0, saldoEm: hoje }; };
    async function salvar() { const v = ed.value; if (!v.nome.trim()) return avisar('Dê um nome'); if (!v.id) v.inicial = +v.saldo || 0; v.saldoEm = hoje; await P.salvarInvest(v); ed.value = null; avisar('Salvo'); }
    async function excluir() { if (!await confirmar({ titulo: 'Excluir este investimento?', texto: 'Some da lista (não mexe na sua corretora ou banco).', ok: 'Excluir', perigo: true })) return; await P.excluirInvest(ed.value.id); ed.value = null; }
    async function aportar() { if (!(+ap.value.valor > 0)) return avisar('Informe o valor'); await P.aportar(ap.value.inv, ap.value.valor, ap.value.data); ap.value = null; avisar('Aporte registrado'); }
    const tipoN = (k) => P.TIPOS_INV.find((t) => t[0] === k)?.[1] || k;
    return { rs, ed, ap, novo, salvar, excluir, aportar, tipoN, TIPOS: P.TIPOS_INV, R, hoje };
  },
  template: `
  <div class="f3">
    <section class="f3-card"><span class="tj-et">PATRIMÔNIO INVESTIDO</span><b class="f3-grande">{{ R(rs.total) }}</b>
      <small :class="rs.rend >= 0 ? 'ok' : 'neg'">{{ rs.aportesMes ? '+' + R(rs.aportesMes) + ' aportados neste mês · ' : '' }}{{ rs.rend >= 0 ? '+' : '' }}{{ R(rs.rend) }} de rendimento desde o cadastro</small></section>
    <p v-if="!rs.lista.length" class="vazio">Cadastre sua reserva de emergência, as metas com data e o que é de longo prazo. Os valores são os que você informa: o app não acessa corretora.</p>
    <section v-for="i in rs.lista" :key="i.id" class="f3-card f3-inv" role="button" tabindex="0" @click="ed = { ...i }" @keyup.enter="ed = { ...i }">
      <div class="f3-linha"><b>{{ i.nome }}</b><b>{{ R(i.saldo) }}</b></div><small>{{ tipoN(i.tipo) }}{{ i.instituicao ? ' · ' + i.instituicao : '' }}{{ i.saldoEm ? ' · saldo de ' + i.saldoEm.split('-').reverse().slice(0, 2).join('/') : '' }}</small>
      <small :class="i.rend >= 0 ? 'ok' : 'neg'">{{ i.rend >= 0 ? '+' : '' }}{{ R(i.rend) }} de rendimento</small>
      <button class="tj-btn2" @click.stop="ap = { inv: i, valor: '', data: hoje }">+ Aporte</button></section>
    <section class="f3-card"><span class="tj-et" style="color:var(--suave)">ORDEM SUGERIDA · EDUCATIVO, NÃO É RECOMENDAÇÃO</span><small>1. Reserva de emergência até 6 meses de gastos · 2. Metas com data (lua de mel) · 3. Longo prazo.</small></section>
    <button class="tj-btn f3-salvar" @click="novo">+ Investimento</button>
    <Modal v-if="ed" :titulo="ed.id ? ed.nome : 'Novo investimento'" @fechar="ed = null">
      <label class="campo">Nome<input v-model="ed.nome" placeholder="Ex.: Reserva no CDB"></label>
      <label class="campo">Tipo<select v-model="ed.tipo"><option v-for="t in TIPOS" :key="t[0]" :value="t[0]">{{ t[1] }}</option></select></label>
      <label class="campo">Onde está (banco, corretora)<input v-model="ed.instituicao"></label>
      <label class="campo">Saldo atual (R$)<input v-model.number="ed.saldo" type="number" inputmode="decimal" step="0.01"></label>
      <p v-if="ed.id" class="dica">Mudar o saldo aqui atualiza o valor (rendimento ou perda). Para dinheiro novo, use "+ Aporte".</p>
      <div class="acoes"><button v-if="ed.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
    <Modal v-if="ap" :titulo="'Aporte · ' + ap.inv.nome" @fechar="ap = null">
      <label class="campo">Valor (R$)<input v-model.number="ap.valor" type="number" inputmode="decimal" step="0.01"></label>
      <label class="campo">Data<input v-model="ap.data" type="date"></label>
      <p class="dica ajuda">Só registra aqui. Para o dinheiro sair de uma conta, lance também uma transferência em Lançamentos.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ap = null">Cancelar</button><button class="btn primario" @click="aportar">Registrar</button></div>
    </Modal>
  </div>`
};
