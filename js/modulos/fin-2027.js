// Finanças 2027 (v2.49.0, protótipo aprovado em 23/12): teto do cartão, essencial × supérfluo, Plano do ano e Revisão de domingo.
// Tudo mora em tabelas cifradas: fPlanos ('ano|AAAA' e 'rev|AAAA-MM-DD'), fCategorias.ess, fLanc.ess e fLanc.valeu.
import { ref, reactive, computed, inject, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora, lerNumero } from '../db.js';
import { avisar } from '../ui.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';
import * as T from '../servicos/fin-teto.js';
import { Conferir } from './fin-contas.js';

const R = (n) => (n < 0 ? '− ' : '') + F.fmtR(Math.abs(n), 0), R2 = (n) => F.fmtR(n, 2);
const ddmm = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
export const lerPlanos = async () => (await db.fPlanos.toArray()).filter((p) => !p.excluido);
const gravarPlano = async (id, campos) => { const p = (await db.fPlanos.get(id)) || {}; await db.fPlanos.put({ ...p, ...campos, id, atualizadoEm: agora(), excluido: false }); };
// o tipo e o "valeu a pena" valem para a compra inteira (todas as parcelas)
async function marcar(l, campos) {
  const g = l.parcela?.grupoId, ids = g ? (await db.fLanc.where('grupoId').equals(g).toArray()).map((x) => x.id) : [l.id];
  for (const id of ids) await db.fLanc.update(id, { ...campos, atualizadoEm: agora() });
}
export const trocarTipo = (l, k, topo) => marcar(l, { ess: k === T.tipoCat(topo(l.categoriaId)) ? null : k, valeu: null });

// domingo da revisão: hoje, se for domingo, ou o último que passou
const domingoDe = (hoje) => somaDias(hoje, -new Date(hoje + 'T12:00').getDay());

function usar2027() {
  const { fin, finDe, irAba } = inject('fin');
  const hoje = hojeStr(), mes = F.mesDe(hoje), planos = vivo(lerPlanos, []);
  const doMes = computed(() => (fin.value.mes === mes ? fin.value : finDe(mes)));
  const teto = computed(() => planos.value.find((p) => p.id === T.idAno(mes))?.teto?.[mes] ?? null);
  const uso = computed(() => T.usoCartao(doMes.value.lancsMes));
  const entre = (a, b) => [...new Set([F.mesDe(a), F.mesDe(b)])].flatMap((m) => finDe(m).lancsMes).filter((l) => l.data >= a && l.data <= b);
  return { fin, finDe, irAba, hoje, mes, planos, doMes, teto, uso, entre, topo: (id) => fin.value.topo(id), faltam: F.diasNoMes(mes) - +hoje.slice(8, 10) };
}

export const Tipo = {
  props: { v: String }, emits: ['muda'],
  template: `<span class="t7-seg"><button v-for="[k, n] in [['e', 'Essencial'], ['s', 'Supérfluo']]" :key="k" type="button" :class="[k, { on: v === k }]" :aria-pressed="v === k" @click="$emit('muda', k)">{{ n }}</button></span>`
};
export const Divisao = {
  props: { d: Object }, setup: () => ({ R }),
  template: `<div><div class="t7-div"><i class="e" :style="{ width: (d.total ? d.e / d.total * 100 : 0) + '%' }"></i><i class="s" :style="{ width: (d.total ? d.s / d.total * 100 : 0) + '%' }"></i></div>
    <div class="f4-leg"><span class="t7-e">Essencial {{ R(d.e) }}</span><span class="t7-s">Supérfluo {{ R(d.s) }} · {{ d.pct }}%</span></div></div>`
};
const Barra = {
  props: { n: Object },
  template: `<div class="f4-bar t7-teto" :class="n.cls"><i :style="{ width: n.larg + '%' }"></i><b style="left:70%"></b><b style="left:90%"></b></div>`
};

export const TetoCartao = {
  components: { Barra },
  setup() { const x = usar2027(); const n = computed(() => T.nivelTeto(x.uso.value, x.teto.value ?? 0)); return { ...x, n, R, fim: computed(() => F.diasNoMes(x.mes) + '/' + x.mes.slice(5)) }; },
  template: `
  <section v-if="teto != null" class="f3-card"><span class="tj-et">TETO DO CARTÃO</span>
    <div><b class="t7-v" :class="n.cls">{{ R(teto - uso) }}</b> {{ uso <= teto ? 'livres até ' + fim : 'acima do teto: use Pix' }}</div>
    <Barra :n="n"></Barra>
    <div class="f4-leg"><span>{{ R(uso) }} de {{ R(teto) }}{{ n.pct === Infinity ? '' : ' · ' + n.pct + '%' }}</span><b :class="n.cls">{{ n.txt }}</b></div>
    <small>Só compras novas. Parcelas antigas e contas fixas não entram.</small></section>
  <section v-else class="f3-card"><span class="tj-et">TETO DO CARTÃO</span><p>Defina quanto pode ir para o cartão em cada mês.</p><button class="tj-btn2" @click="irAba('plano')">Abrir o Plano do ano</button></section>`
};
// aviso antes de lançar: como fica o teto com esta compra
export const PreviaTeto = {
  components: { Barra }, props: { valor: Number, data: String, parcelas: [Number, String], menos: { type: Number, default: 0 } },
  setup(p) { const x = usar2027(); const u = computed(() => x.uso.value - p.menos + (p.valor || 0)); return { ...x, u, R, vale: computed(() => x.teto.value != null && (p.data || x.hoje).startsWith(x.mes)), n: computed(() => T.nivelTeto(u.value, x.teto.value ?? 0)) }; },
  template: `<div v-if="vale" class="t7-previa" aria-live="polite"><Barra :n="n"></Barra><small :class="n.cls">Cartão no mês: {{ R(u) }} de {{ R(teto) }}{{ n.pct === Infinity ? '' : ' (' + n.pct + '%)' }}, {{ n.txt }}.</small><small v-if="+parcelas > 1">Parcelado: o valor total conta no teto deste mês.</small></div>`
};

export const Hoje2027 = {
  components: { TetoCartao, Divisao },
  setup() {
    const x = usar2027(), dom = domingoDe(x.hoje);
    const rev = computed(() => x.planos.value.find((p) => p.id === 'rev|' + dom));
    const pendente = computed(() => !rev.value?.feitaEm && x.hoje <= somaDias(dom, 2)); // até terça dá para fazer a de domingo
    const gastou = computed(() => T.dividir(x.entre(somaDias(dom, 1), x.hoje), x.topo).s);
    return { ...x, dom, rev, pendente, gastou, d: computed(() => T.dividir(x.doMes.value.lancsMes, x.topo)), R, ddmm, ate: ddmm(somaDias(dom, 7)) };
  },
  template: `
  <TetoCartao></TetoCartao>
  <section v-if="pendente" class="f3-card"><span class="tj-et">REVISÃO DE DOMINGO · {{ ddmm(dom) }}</span><p>5 passos: saldos, tipos, o que valeu a pena, teto e combinado.</p><button class="tj-btn" @click="irAba('revisao')">{{ rev?.passo ? 'Continuar do passo ' + (rev.passo + 1) : 'Começar' }}</button></section>
  <section v-else-if="rev?.feitaEm" class="f3-card"><span class="tj-et">COMBINADO DA SEMANA</span><div class="f3-linha"><span>Supérfluos até {{ ate }}</span><b :class="gastou > rev.combinado ? 'neg' : 'ok'">{{ R(gastou) }} de {{ R(rev.combinado) }}</b></div></section>
  <section v-if="d.total" class="f3-card"><span class="tj-et">ESSENCIAL × SUPÉRFLUO NO MÊS</span><Divisao :d="d"></Divisao></section>`
};

export const FinTipos = {
  components: { Tipo },
  setup() {
    const { fin } = inject('fin');
    const cats = computed(() => fin.value.categorias.filter((c) => !c.paiId && c.tipo === 'desp').sort((a, b) => a.ordem - b.ordem));
    return { cats, tipoCat: T.tipoCat, muda: (c, k) => F.salvar.categoria({ id: c.id, ess: k }) };
  },
  template: `<div class="f3"><section class="f3-card"><p>Vale para todos os gastos da categoria. Um gasto específico pode ser trocado em Lançamentos, ao lançar ou na revisão.</p>
    <div v-for="c in cats" :key="c.id" class="t7-lin"><b>{{ c.nome }}</b><Tipo :v="tipoCat(c)" @muda="muda(c, $event)"></Tipo></div></section></div>`
};

export const FinPlanoAno = {
  setup() {
    const x = usar2027();
    const ano = ref(x.mes.slice(5) === '12' ? String(+x.mes.slice(0, 4) + 1) : x.mes.slice(0, 4)); // em dezembro, já mostra o ano que vem
    const id = computed(() => 'ano|' + ano.value), reg = computed(() => x.planos.value.find((p) => p.id === id.value));
    const f = reactive({ teto: {}, aporte: {}, meta: '' });
    const meses = computed(() => Array.from({ length: 12 }, (_, i) => ano.value + '-' + String(i + 1).padStart(2, '0')));
    const t = (v) => (v == null ? '' : String(v).replace('.', ','));
    watch([id, () => reg.value?.atualizadoEm], () => { for (const m of meses.value) { f.teto[m] = t(reg.value?.teto?.[m]); f.aporte[m] = t(reg.value?.aporte?.[m]); } f.meta = t(reg.value?.meta); }, { immediate: true });
    // vazio = sem teto; 0 = nenhuma compra
    const num = (v) => { const n = lerNumero(v); return String(v ?? '').trim() === '' ? null : n >= 0 ? n : NaN; };
    const ler = (o) => Object.fromEntries(meses.value.map((m) => [m, num(o[m])]).filter(([, v]) => v != null));
    async function salvar() {
      const teto = ler(f.teto), aporte = ler(f.aporte), meta = num(f.meta);
      if ([...Object.values(teto), ...Object.values(aporte), meta].some((v) => Number.isNaN(v))) return avisar('Há um valor inválido: use só números, como 1500 ou 849,50');
      await gravarPlano(id.value, { teto, aporte, meta }); avisar('Plano de ' + ano.value + ' salvo');
    }
    const guardado = computed(() => x.doMes.value.emCaixinhas);
    const jaGuardou = computed(() => x.doMes.value.lancsMes.filter((l) => l.tipo === 'transf').reduce((a, l) => a + (l.para?.caixinhaId ? l.valorPara : 0) - (l.de?.caixinhaId ? l.valorDe : 0), 0));
    const proj = computed(() => T.projetar(ano.value, reg.value?.aporte, guardado.value, x.mes, jaGuardou.value));
    const meta = computed(() => reg.value?.meta || 0), mx = computed(() => Math.max(1, meta.value, ...proj.value.map((p) => p.total || 0)));
    const chega = computed(() => (meta.value ? proj.value.find((p) => p.total >= meta.value) : null));
    const curto = (m) => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
    return { ano, f, meses, salvar, guardado, proj, meta, mx, chega, curto, R, nomeMes: F.nomeMes, temAporte: computed(() => Object.keys(reg.value?.aporte || {}).length) };
  },
  template: `
  <div class="f3">
    <section class="f3-card"><span class="tj-et">RESERVA · {{ ano }}</span>
      <template v-if="meta"><b class="f3-grande">{{ chega ? nomeMes(chega.m) : 'Não chega em ' + ano }}</b><p>{{ chega ? 'é quando a reserva de ' + R(meta) + ' se completa, com todos os aportes feitos.' : 'Com estes aportes, a reserva de ' + R(meta) + ' não se completa no ano.' }}</p></template>
      <label class="t7-lin"><span>Meta da reserva (R$)</span><input v-model="f.meta" inputmode="decimal" placeholder="ex.: 30000"></label>
      <small>Guardado hoje nas caixinhas: {{ R(guardado) }}</small></section>
    <section class="f3-card"><span class="tj-et">TETO DO CARTÃO E APORTE, MÊS A MÊS</span>
      <small>Teto: só compras novas. 0 = nenhuma compra no cartão; vazio = sem teto. O aporte preenche “Guardar no mês” em Planejar.</small>
      <div class="t7-mes cab"><span></span><small>Teto (R$)</small><small>Aporte (R$)</small></div>
      <div v-for="m in meses" :key="m" class="t7-mes"><b>{{ curto(m) }}</b><input v-model="f.teto[m]" inputmode="decimal" :aria-label="'Teto de ' + nomeMes(m)"><input v-model="f.aporte[m]" inputmode="decimal" :aria-label="'Aporte de ' + nomeMes(m)"></div>
      <button class="tj-btn f3-salvar" @click="salvar">Salvar o plano de {{ ano }}</button></section>
    <section v-if="temAporte" class="f3-card"><span class="tj-et">TOTAL GUARDADO, SE OS APORTES FOREM FEITOS</span>
      <div v-for="p in proj" :key="p.m" class="t7-proj"><b>{{ curto(p.m) }}</b><div class="f4-bar"><i :class="{ ok: meta && p.total >= meta }" :style="{ width: (p.total || 0) / mx * 100 + '%' }"></i><b v-if="meta" :style="{ left: meta / mx * 100 + '%' }"></b></div><span>{{ p.total == null ? '—' : R(p.total) }}</span></div></section>
  </div>`
};

export const FinRevisao = {
  components: { Tipo, Divisao, Barra, Conferir },
  setup() {
    const x = usar2027(), dom = domingoDe(x.hoje), ini = somaDias(dom, -6), id = 'rev|' + dom;
    const rev = computed(() => x.planos.value.find((p) => p.id === id)), passo = computed(() => rev.value?.passo || 0);
    const pendBanco = vivo(() => db.fImport.where('status').equals('pendente').count().catch(() => 0), 0);
    const semana = computed(() => x.entre(ini, dom)), gastos = computed(() => T.gastosNovos(semana.value).sort((a, b) => a.data.localeCompare(b.data)));
    const sup = computed(() => gastos.value.filter((l) => T.tipoDe(l, x.topo) === 's')), d = computed(() => T.dividir(semana.value, x.topo));
    const livre = computed(() => (x.teto.value == null ? null : x.teto.value - x.uso.value)), n = computed(() => T.nivelTeto(x.uso.value, x.teto.value ?? 0));
    const sug = computed(() => T.sugerirCombinado(d.value.s, livre.value, x.faltam)), comb = ref('');
    const naoValeu = computed(() => sup.value.filter((l) => l.valeu === 0).reduce((a, l) => a + T.valorNovo(l), 0));
    const ir = async (n) => {
      if (passo.value === 4 && n > 0) {
        const v = String(comb.value).trim() === '' ? sug.value : lerNumero(comb.value); if (!(v >= 0)) return avisar('Digite o limite da semana');
        await gravarPlano(id, { combinado: v, feitaEm: agora() }); avisar('Revisão concluída');
      } else await gravarPlano(id, { passo: Math.max(0, Math.min(4, passo.value + n)) });
      window.scrollTo(0, 0);
    };
    const refazer = () => gravarPlano(id, { passo: 0, feitaEm: null });
    return { ...x, dom, ini, rev, passo, pendBanco, gastos, sup, d, livre, n, sug, comb, naoValeu, ir, refazer, R, R2, ddmm, ate: ddmm(somaDias(dom, 7)), v: T.valorNovo, tipo: (l) => T.tipoDe(l, x.topo), trocar: (l, k) => trocarTipo(l, k, x.topo), valeu: (l, k) => marcar(l, { valeu: l.valeu === k ? null : k }),
      TIT: ['Conferir os saldos', 'O tipo de cada gasto', 'Valeu a pena?', 'Como está o teto', 'Combinado da semana'] };
  },
  template: `
  <div class="f3">
    <section v-if="rev?.feitaEm" class="f3-card"><span class="tj-et">REVISÃO DE {{ ddmm(dom) }} CONCLUÍDA</span><p>Combinado até {{ ate }}: no máximo <b>{{ R(rev.combinado) }}</b> em supérfluos.</p><p>Não valeu a pena: <b>{{ R2(naoValeu) }}</b></p><button class="tj-btn" @click="irAba('hoje')">Ir para Hoje</button><button class="tj-btn2" @click="refazer">Refazer</button></section>
    <template v-else>
      <section class="f3-card"><div class="t7-ps" aria-hidden="true"><i v-for="k in 5" :key="k" :class="{ on: k <= passo + 1 }"></i></div><span class="tj-et">PASSO {{ passo + 1 }} DE 5 · {{ ddmm(ini) }} A {{ ddmm(dom) }}</span><b class="t7-tit">{{ TIT[passo] }}</b>
        <template v-if="passo === 1"><p>O tipo vem da categoria. Troque só o que foi diferente.</p>
          <button v-if="pendBanco" class="tj-btn2" @click="irAba('banco')">{{ pendBanco }} do banco sem conferir: abrir</button><p v-if="!gastos.length">Nenhum gasto nesta semana.</p>
          <div v-for="l in gastos" :key="l.id" class="t7-it"><div class="f3-linha"><span><b>{{ l.descricao }}</b><small>{{ ddmm(l.data) }} · {{ l.catNome || 'Sem categoria' }}</small></span><b>{{ R2(v(l)) }}</b></div><Tipo :v="tipo(l)" @muda="trocar(l, $event)"></Tipo></div></template>
        <template v-else-if="passo === 2"><p>{{ sup.length ? 'Supérfluos da semana: ' + R2(d.s) : 'Nenhum supérfluo nesta semana.' }}</p>
          <div v-for="l in sup" :key="l.id" class="t7-it"><div class="f3-linha"><span><b>{{ l.descricao }}</b><small>{{ ddmm(l.data) }}</small></span><b>{{ R2(v(l)) }}</b></div><span class="t7-seg"><button class="e" :class="{ on: l.valeu === 1 }" :aria-pressed="l.valeu === 1" @click="valeu(l, 1)">Valeu</button><button class="s" :class="{ on: l.valeu === 0 }" :aria-pressed="l.valeu === 0" @click="valeu(l, 0)">Não valeu</button></span></div></template>
        <template v-else-if="passo === 3"><template v-if="teto != null"><b class="f3-grande" :class="n.cls">{{ R(livre) }}</b><p>{{ livre >= 0 ? 'livres no cartão para ' + faltam + ' dias' + (faltam ? ', cerca de ' + R(livre / Math.max(faltam, 7) * 7) + ' por semana' : '') : 'acima do teto: use Pix até o fim do mês' }}.</p><Barra :n="n"></Barra></template><p v-else>Ainda não há teto para este mês. <button class="fc-link" @click="irAba('plano')">Definir no Plano do ano</button></p><small>Esta semana:</small><Divisao :d="d"></Divisao></template>
        <template v-else-if="passo === 4"><label class="t7-lin"><span>Limite para supérfluos até {{ ate }} (R$)</span><input v-model="comb" inputmode="decimal" :placeholder="String(sug)"></label><small>Vazio = sugestão de {{ R(sug) }}: 10% abaixo desta semana{{ teto != null ? ', sem passar do que resta no teto' : '' }}.</small></template>
      </section>
      <Conferir v-if="passo === 0"></Conferir>
      <div class="acoes"><button v-if="passo" class="btn" @click="ir(-1)">Voltar</button><span class="espaco"></span><button class="btn primario" @click="ir(1)">{{ passo < 4 ? 'Próximo' : 'Concluir' }}</button></div>
    </template>
  </div>`
};

// Análises: por semana e o que não valeu a pena no mês
export const Semanas2027 = {
  setup() {
    const { fin } = inject('fin');
    const dados = computed(() => {
      const G = T.gastosNovos(fin.value.lancsMes), topo = (id) => fin.value.topo(id), S = {};
      for (const l of G) (S[somaDias(l.data, -((new Date(l.data + 'T12:00').getDay() + 6) % 7))] ||= []).push(l);
      const sem = Object.entries(S).sort().map(([seg, L]) => ({ n: ddmm(seg) + ' a ' + ddmm(somaDias(seg, 6)), ...T.dividir(L, topo) })), nao = G.filter((l) => l.valeu === 0 && T.tipoDe(l, topo) === 's');
      return { sem, mx: Math.max(1, ...sem.map((s) => s.total)), nao: nao.map((l) => l.descricao).join(', '), naoV: nao.reduce((a, l) => a + T.valorNovo(l), 0) };
    });
    return { dados, R };
  },
  template: `<section v-if="dados.sem.length" class="f3-card"><span class="tj-et">ESSENCIAL × SUPÉRFLUO POR SEMANA</span>
    <div v-for="s in dados.sem" :key="s.n"><div class="f4-leg"><span>{{ s.n }}</span><span><span class="t7-e">{{ R(s.e) }}</span> · <span class="t7-s">{{ R(s.s) }}</span></span></div><div class="t7-div"><i class="e" :style="{ width: s.e / dados.mx * 100 + '%' }"></i><i class="s" :style="{ width: s.s / dados.mx * 100 + '%' }"></i></div></div>
    <p>{{ dados.naoV ? 'Não valeu a pena: ' + R(dados.naoV) + ' (' + dados.nao + ').' : 'O que não valeu a pena aparece depois da revisão de domingo.' }}</p></section>`
};
