// Finanças · abas da Fase 3: Hoje, Planejar, Análises, Investimentos.
import { ref, computed, inject, watch, reactive } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';
import * as P from '../servicos/fin-plano.js';
import Resumo from './fin-resumo.js';

const R = (n) => F.fmtR(n, 0);
const ddmm = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
// dados comuns: plano do mês atual e renda padrão (média de 3 meses)
function usarPlano() {
  const { fin, finDe, visao, D } = inject('fin');
  const hoje = hojeStr(), mesAtual = F.mesDe(hoje);
  const planos = vivo(async () => (await db.fPlanos.toArray()).filter((p) => !p.excluido), []);
  const plano = computed(() => planos.value.find((p) => p.id === P.idPlano(mesAtual, visao.value)) || null);
  const finAtual = computed(() => (fin.value.mes === mesAtual ? fin.value : finDe(mesAtual)));
  const rendaPadrao = computed(() => P.sugestao(finDe, mesAtual).renda);
  return { fin, finDe, visao, D, hoje, mesAtual, planos, plano, finAtual, rendaPadrao };
}

export const FinHoje = {
  components: { Resumo },
  setup() {
    const { finDe, visao, D, hoje, mesAtual, plano, finAtual, rendaPadrao } = usarPlano();
    const { irAba } = inject('fin');
    const invest = vivo(async () => (await db.fInvest.toArray()).filter((i) => !i.excluido), []);
    const pendBanco = vivo(() => db.fImport.where('status').equals('pendente').count().catch(() => 0), 0);
    const h = computed(() => P.calcHoje(finAtual.value, plano.value, hoje, rendaPadrao.value));
    const lim = computed(() => P.limites(finAtual.value));
    const finAnt = computed(() => finDe(F.addMes(mesAtual, -1)));
    const sd = computed(() => P.saude({ fin: finAtual.value, finAnt: finAnt.value, invest: invest.value, lancs: D.lancs.value, hoje }));
    const prox = computed(() => { const ate = new Date(hoje + 'T12:00'); ate.setDate(ate.getDate() + 7); const lim7 = ate.toISOString().slice(0, 10);
      return finAtual.value.fixas.filter((f) => !f.pago && !f.naFatura && f.venc >= hoje && f.venc <= lim7).map((f) => ({ n: f.nome, d: ddmm(f.venc), v: f.moeda === 'USD' ? f.valor * finAtual.value.cot : f.valor, rec: f.tipo === 'rec' })); });
    // o jogo só fica sabendo se cada dia ficou dentro do "posso gastar" (sem valores)
    watch([finAtual, plano, rendaPadrao], () => { P.registrarJogo(finAtual.value, plano.value, hoje, rendaPadrao.value).catch(() => {}); }, { immediate: true });
    const planoAnt = vivo(async () => (await db.fPlanos.get(P.idPlano(F.addMes(mesAtual, -1), visao.value))) || null, null);
    const sdAnt = computed(() => { const mA = F.addMes(mesAtual, -1); try { return P.saude({ fin: finAnt.value, finAnt: finDe(F.addMes(mesAtual, -2)), invest: invest.value, lancs: D.lancs.value, hoje: mA + '-' + String(F.diasNoMes(mA)).padStart(2, '0') }).total; } catch { return null; } });
    watch([finAnt, planoAnt, sdAnt], () => { P.registrarMes(finAnt.value, planoAnt.value, sdAnt.value).catch(() => {}); }, { immediate: true });
    const anel = (v, max = 100) => (v / max * 264).toFixed(0) + ' 264';
    const tudo = computed(() => { const f = finAtual.value; if (!f) return null; const fat = (f.cartoes || []).reduce((a, k) => a + (k.faturaAberta || 0) + Math.max(0, k.anteriorPendente || 0), 0); return { saldo: f.saldoTotal || 0, fatura: fat, contas: (f.contas || []).length }; });
    return { tudo, pendBanco, h, lim, sd, prox, R, irAba, plano, anel, nomeMes: F.nomeMes, mesAtual };
  },
  template: `
  <div class="f3">
    <button v-if="pendBanco" class="tj-triagem" @click="irAba('banco')"><span class="tj-et">BANCO CONECTADO</span><b>{{ pendBanco }} lançamento{{ pendBanco > 1 ? 's' : '' }} esperando sua confirmação</b><small>Nada do banco entra em Finanças sem você revisar.</small></button>
    <section v-if="h && !h.semRenda" class="f3-card f3-posso" :class="{ neg: h.resta < 0 }">
      <span class="tj-et">QUANTO POSSO GASTAR HOJE</span>
      <b class="f3-grande">{{ R(Math.max(0, h.resta)) }}</b>
      <p v-if="h.deHoje > 0">Hoje você já gastou {{ R(h.deHoje) }} de {{ R(h.porDia) }}.{{ h.resta < 0 ? ' Passou ' + R(-h.resta) + ': amanhã o valor diário cai um pouco.' : '' }}</p>
      <p>Sobram {{ R(h.livre) }} livres até o fim do mês ({{ h.faltam }} dia{{ h.faltam > 1 ? 's' : '' }}, contando hoje).<template v-if="h.ontem != null"> Ontem: {{ R(h.ontem) }}{{ h.ritmoOntem != null ? (h.ontem <= h.ritmoOntem ? ', dentro do ritmo.' : ', acima do ritmo.') : '.' }}</template></p>
      <small>Renda {{ plano ? 'do plano' : 'média (sem plano)' }} {{ R(h.renda) }} − fixas {{ R(h.fixas) }} − dia a dia {{ R(h.ateOntem) }}, ÷ dias que faltam. Caixinhas não entram.</small>
    </section>
    <section v-else-if="h" class="f3-card"><span class="tj-et">QUANTO POSSO GASTAR HOJE</span><p>Para calcular, preciso saber a renda do mês.</p><button class="tj-btn" @click="irAba('planejar')">Planejar {{ nomeMes(mesAtual) }}</button></section>
    <section v-if="tudo" class="f3-card"><span class="tj-et">TUDO JUNTO · PESSOAL + EMPRESA</span>
      <div class="ra-nums f3-tudo"><div><b>{{ R(tudo.saldo) }}</b><small>saldo em {{ tudo.contas }} conta{{ tudo.contas === 1 ? '' : 's' }} (com caixinhas)</small></div><div><b :class="tudo.fatura > 0 ? 'alerta' : 'ok'">{{ R(tudo.fatura) }}</b><small>faturas em aberto</small></div></div>
      <small>A empresa entra junto: ela só aparece nos impostos e na contabilidade, nos lançamentos e nas fixas.</small></section>
    <section class="f3-card">
      <div class="f3-cab"><span class="tj-et">LIMITES DO MÊS</span><small v-if="lim.filter((x) => x.nivel !== 'ok').length">{{ lim.filter((x) => x.nivel !== 'ok').length }} alerta(s)</small></div>
      <p v-if="!lim.length" class="dica">Nenhum limite definido. <button class="fc-link" @click="irAba('planejar')">Definir em Planejar</button></p>
      <div v-for="x in lim" :key="x.id" class="f3-lim"><div><b>{{ x.nome }}</b><span :class="x.nivel">{{ R(x.usado) }} de {{ R(x.limite) }}{{ x.nivel === 'passou' ? ' · passou!' : x.nivel === 'alerta' ? ' · ' + x.pct + '%' : '' }}</span></div><span class="tj-bar"><i :class="x.nivel" :style="{ width: Math.min(100, x.pct) + '%' }"></i></span></div>
    </section>
    <section class="f3-card">
      <div class="f3-sd"><div class="fc-anel"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" stroke="rgba(236,230,220,.12)" stroke-width="9" fill="none"/><circle cx="50" cy="50" r="42" :stroke="sd.total >= 60 ? '#8FC27A' : sd.total >= 40 ? '#F2C14A' : '#E8695C'" stroke-width="9" fill="none" stroke-linecap="round" :stroke-dasharray="anel(sd.total)" transform="rotate(-90 50 50)"/></svg><b>{{ sd.total }}</b></div>
        <div class="fc-sc-t"><span class="tj-et">SAÚDE FINANCEIRA</span><b>{{ sd.faixa }}</b><small>Ponto fraco: {{ sd.fraco[0].toLowerCase() }} ({{ sd.fraco[2] }})</small></div></div>
      <div v-for="p in sd.partes" :key="p[0]" class="f3-pil"><span>{{ p[0] }}</span><span class="tj-bar"><i :class="p[1] >= 15 ? 'ok' : p[1] >= 10 ? 'alerta' : 'passou'" :style="{ width: p[1] * 5 + '%' }"></i></span><b>{{ p[1] }}/20</b></div>
      <small class="dica">Cada parte vale 20: dentro dos limites, quanto guardou no mês passado (20% = nota cheia), reserva de emergência (6 meses de gastos), contas e cartão em dia, dias com lançamento.</small>
    </section>
    <section v-if="prox.length" class="f3-card"><span class="tj-et">PRÓXIMOS 7 DIAS</span>
      <div v-for="(x, i) in prox" :key="i" class="f3-linha"><span>{{ x.n }} · {{ x.d }}</span><b :style="{ color: x.rec ? '#8FC27A' : '' }">{{ x.rec ? '+' : '' }}{{ R(x.v) }}</b></div></section>
    <section class="f3-card f3-jogo"><span class="tj-et">NO JOGO</span><small>Cada dia dentro do "posso gastar" rende Combustível (pilar Finanças). Fechar o mês dentro do plano abre um baú.</small></section>
    <h3 class="f3-tit">Cofre, cartões e vencimentos</h3>
    <Resumo></Resumo>
  </div>`
};

export const FinPlanejar = {
  setup() {
    const { finDe, visao, hoje, mesAtual, planos } = usarPlano();
    const dia = +hoje.slice(8, 10);
    const prox = F.addMes(mesAtual, 1);
    const temPlano = (m) => planos.value.some((p) => p.id === P.idPlano(m, visao.value));
    const alvo = ref(dia >= 20 ? prox : mesAtual);
    const sug = computed(() => P.sugestao(finDe, alvo.value));
    const f = reactive({ renda: 0, lim: {} }); const carregado = ref('');
    watch([alvo, sug, planos], () => {
      const k = alvo.value + visao.value + planos.value.length; if (carregado.value === k) return; carregado.value = k;
      const p = planos.value.find((x) => x.id === P.idPlano(alvo.value, visao.value));
      f.renda = p?.renda || sug.value.renda; f.lim = Object.fromEntries(sug.value.cats.map((c) => [c.id, c.atual || c.sugerido || 0]));
    }, { immediate: true });
    const somaLim = computed(() => Object.values(f.lim).reduce((a, v) => a + (+v || 0), 0));
    const livre = computed(() => (+f.renda || 0) - sug.value.fixas - somaLim.value);
    const diasAlvo = computed(() => F.diasNoMes(alvo.value));
    async function salvar() {
      await P.salvarPlano({ mes: alvo.value, visao: visao.value, renda: f.renda, limites: f.lim });
      avisar('Plano de ' + F.nomeMes(alvo.value) + ' salvo');
    }
    return { alvo, mesAtual, prox, temPlano, sug, f, somaLim, livre, diasAlvo, salvar, R, nomeMes: F.nomeMes, faltam: F.diasNoMes(mesAtual) - dia };
  },
  template: `
  <div class="f3">
    <div class="abas-seg f3-alvo"><button :class="{ ativo: alvo === mesAtual }" @click="alvo = mesAtual">{{ nomeMes(mesAtual) }}{{ temPlano(mesAtual) ? ' ✓' : '' }}</button><button :class="{ ativo: alvo === prox }" @click="alvo = prox">{{ nomeMes(prox) }}{{ temPlano(prox) ? ' ✓' : '' }}</button></div>
    <section v-if="alvo === prox && !temPlano(prox)" class="f3-card f3-aviso"><span class="tj-et">FALTAM {{ faltam }} DIAS PARA {{ nomeMes(prox).toUpperCase() }}</span><small>Planeje antes de o mês começar. A partir do dia 25, o Refúgio lembra até o plano estar pronto.</small></section>
    <section class="f3-card">
      <div class="f3-passo"><span>1</span><div><b>Renda prevista</b><small>média das entradas dos últimos 3 meses: {{ R(sug.renda) }}</small></div><input v-model.number="f.renda" type="number" inputmode="decimal" min="0" step="10" aria-label="Renda prevista"></div>
      <div class="f3-passo"><span>2</span><div><b>Contas fixas</b><small>as fixas de despesa cadastradas para o mês</small></div><b class="neg">− {{ R(sug.fixas) }}</b></div>
      <div class="f3-passo"><span>3</span><div><b>Limites por categoria</b><small>abaixo · alerta em 80% e ao passar</small></div><b class="alerta">− {{ R(somaLim) }}</b></div>
      <div class="f3-passo"><span>4</span><div><b>Livre para o dia a dia</b><small>sem categoria com limite</small></div><b :class="livre >= 0 ? 'ok' : 'neg'">{{ R(livre) }}<small> · {{ R(Math.max(0, livre) / diasAlvo) }}/dia</small></b></div>
    </section>
    <section class="f3-card"><span class="tj-et">LIMITES POR CATEGORIA</span>
      <div v-for="c in sug.cats" :key="c.id" class="f3-cat"><span><b>{{ c.nome }}</b><small>{{ c.media ? 'média 3 meses: ' + R(c.media) : 'sem gastos recentes' }}</small></span><input v-model.number="f.lim[c.id]" type="number" inputmode="decimal" min="0" step="10" :aria-label="'Limite de ' + c.nome"></div>
      <small class="dica">0 = sem limite. Os limites valem para todos os meses até você mudar.</small>
    </section>
    <button class="tj-btn f3-salvar" @click="salvar">Salvar o plano de {{ nomeMes(alvo) }}</button>
  </div>`
};

export const FinAnalises = {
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
