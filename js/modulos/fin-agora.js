// Finanças › Agora (v2.51.0): ritmo do mês, gasto acumulado, reserva, tetos por grupo, entradas e próximos vencimentos.
import { computed, ref } from '../../lib/vue.esm-browser.prod.js';
import { addMes, diasNoMes, diaSeguro, soma, ritmo, mesDe } from '../servicos/fin-conta.js';
import * as F from '../servicos/fin-servico.js';
import { avisar } from '../ui.js';
import { CartaoBanco } from './fin-banco.js';
import { GR, R0, mil, mesN, mesC, mesL, Tag, Barra, Icone, Colunas } from './fin-ui.js';

// números do mês corrente, usados também no cartão do Refúgio
export function doMes(fin) {
  const m = fin.mesHoje, dias = diasNoMes(m), dia = +fin.hoje.slice(8, 10), teto = fin.tetoMes(m), gasto = fin.totalGasto(m), livre = teto - gasto, faltam = dias - dia + 1, fr = fin.frac(m);
  return { m, dias, dia, teto, gasto, livre, faltam, fr, porDia: Math.max(0, livre) / faltam, r: ritmo(gasto, teto, fr), pct: teto ? Math.round(gasto / teto * 100) : 0 };
}

export const LinhaAgenda = {
  props: { x: Object, mes: String, hoje: String }, emits: ['abrir'],
  setup(p) {
    const sub = computed(() => { const f = p.x.item; if (p.x.auto) return 'pelo cartão, calculada sozinha'; const r = { unica: 'uma vez', semestral: 'a cada 6 meses', anual: 'uma vez por ano' }[f.periodo] || (f.fim ? 'todo mês até ' + mesC(f.fim) + '/' + f.fim.slice(2, 4) : 'todo mês'); return p.x.naFatura ? r + ', na fatura de ' + mesL(p.x.naFatura) : r; });
    const atras = computed(() => !p.x.pago && !p.x.naFatura && p.x.venc < p.hoje);
    const pagar = async (e) => { const sim = e.target.checked; try { await F.marcarPago(p.x, p.mes, sim); } catch (er) { e.target.checked = !sim; avisar(er.message); } };
    return { sub, atras, pagar, R0, mesC, mesN };
  },
  template: `<div class="fn-pr" :class="{ pg: x.pago }"><span class="fn-da">{{ +x.venc.slice(8) }}<small>{{ mesC(x.venc) }}</small></span>
    <button class="fn-no" @click="$emit('abrir', x)">{{ x.nome }}<small>{{ sub }}<b v-if="atras" class="ruim"> · venceu</b></small></button><span class="n">{{ R0(x.valor) }}</span>
    <input v-if="!x.naFatura" type="checkbox" :checked="x.pago" :aria-label="x.nome + ', ' + mesN(x.venc) + ', pago'" @change="pagar"><span v-else class="fn-cart" aria-label="no cartão">cartão</span></div>`
};

export default {
  components: { Tag, Barra, Icone, Colunas, LinhaAgenda, CartaoBanco },
  props: { fin: Object }, emits: ['gasto', 'aba', 'entrada', 'saldos', 'categoria', 'item', 'fatura'],
  setup(p) {
    const T = computed(() => doMes(p.fin)), P = computed(() => p.fin.planoDe(p.fin.mesHoje)), prox = computed(() => addMes(p.fin.mesHoje, 1));
    const comeca = computed(() => { for (let m = prox.value, i = 0; i < 12; i++, m = addMes(m, 1)) if (!p.fin.planoDe(m).vazio) return m; return null; });
    const cor = computed(() => (T.value.r.k === 'r' ? '#E8695C' : '#8FC27A')), folga = computed(() => T.value.r.esp - T.value.gasto), fecha = computed(() => T.value.gasto / T.value.dia * T.value.dias);
    const ang = computed(() => T.value.fr * 2 * Math.PI - Math.PI / 2), C = 2 * Math.PI * 52;
    // gráfico acumulado: 340 × 170, escala na maior entre teto e gasto
    const graf = computed(() => {
      const t = T.value, W = 340, H = 170, mx = Math.max(t.teto, t.gasto, 1) * 1.08, X = (d) => 40 + d / t.dias * (W - 52), Y = (v) => H - 26 - v / mx * (H - 40), G = p.fin.gastos(t.m), pt = [[X(0), Y(0)]]; let a = 0;
      for (let d = 1; d <= t.dia; d++) { a += soma(G.filter((l) => l.data === diaSeguro(t.m, d)).map((l) => l.v)); pt.push([X(d), Y(Math.max(0, a))]); }
      const s = pt.map((q) => q.map((n) => n.toFixed(1)).join()).join('L');
      return { W, H, linha: 'M' + s, area: `M${s}V${Y(0)}H${X(0)}Z`, fim: pt.at(-1), teto: [X(0), Y(0), X(t.dias), Y(t.teto)], y: [0, t.teto / 2, t.teto].map((v) => ({ v: v >= 1000 ? mil(v) : Math.round(v), y: Y(v) })), x: [1, 7, 14, 21, t.dias].map((d) => ({ d, x: X(d) })) };
    });
    const grupos = computed(() => p.fin.grupos(p.fin.mesHoje));
    const res = computed(() => {
      const r = p.fin.reserva(), it = [{ k: 'Hoje', v: r.guardado, c: '#8FC27A' }]; let m = r.fim != null ? p.fin.mesHoje : comeca.value;
      for (let i = 0; m && i < 3; i++, m = addMes(m, 1)) { const x = p.fin.mesPlano(m); if (x.total != null) it.push({ k: mesC(m), v: Math.max(0, x.total), c: '#8a5a30' }); }
      const em = p.fin.caixinhas.map((x) => x.saldoEm || '').sort()[0] || '';
      return { ...r, tag: r.esp == null ? null : r.dif < -1 ? { k: 'r', n: 'Abaixo do ritmo' } : { k: '', n: 'No ritmo' }, itens: it.map((x) => ({ ...x, t: mil(x.v) })), em, velho: !em || (new Date(p.fin.hoje) - new Date(em)) / 864e5 >= 7 };
    });
    const ent = computed(() => p.fin.entradas(p.fin.mesHoje).sort((a, b) => a.data.localeCompare(b.data))), sal = computed(() => p.fin.recebido(p.fin.mesHoje, 'sal'));
    const nomeEnt = (l) => F.ENTRADAS.find((e) => e[0] === l.categoriaId)?.[1] || 'Outra entrada';
    const vencs = computed(() => { const r = []; for (let m = p.fin.mesHoje, i = 0; i < 14 && r.length < 5; i++, m = addMes(m, 1)) for (const x of p.fin.agenda(m)) if (!x.pago && !x.naFatura && r.length < 5) r.push({ x, m }); return r; });
    const domingo = new Date(p.fin.hoje + 'T12:00').getDay() === 0, aberto = ref({});
    return { T, P, prox, comeca, cor, folga, fecha, ang, C, graf, grupos, res, ent, sal, nomeEnt, vencs, domingo, aberto, GR, R0, mesN, mesC, mesL, mesDe };
  },
  template: `
  <div class="fn-duas"><div>
    <section v-if="domingo && res.velho" class="fn-card"><div class="fn-b fn-lin meio"><span><b>Domingo é dia de conferir</b><small class="s">Atualize os saldos e olhe o calendário de gastos. +15 XP.</small></span><button class="btn primario" @click="$emit('saldos')">Conferir</button></div></section>
    <template v-if="P.vazio"><section class="fn-card m"><div class="fn-t"><span class="pxi ia-financas" aria-hidden="true"></span><h2>{{ mesN(T.m) }} está fora do plano</h2></div><div class="fn-b">
      <p v-if="comeca">O plano começa em 1º de {{ mesL(comeca) }}. Gastos lançados até lá ficam no histórico, sem teto.</p><template v-else><p>Ainda não há plano. Importe o arquivo do plano ou preencha mês a mês.</p></template>
      <button class="btn" @click="$emit('aba', 'plano')">Abrir o plano</button></div></section>
    <CartaoBanco :fin="fin" @gasto="$emit('gasto', $event)"/></template>
    <template v-else>
    <section class="fn-card m"><div class="fn-t"><span class="pxi ia-financas" aria-hidden="true"></span><h2>Até o salário de 1º de {{ mesL(prox) }}</h2></div><div class="fn-b">
      <div class="fn-an"><div class="fn-anel"><svg viewBox="0 0 120 120" role="img" :aria-label="T.pct + '% do teto usado'"><circle cx="60" cy="60" r="52" fill="none" stroke="#2f2822" stroke-width="12"/><circle cx="60" cy="60" r="52" fill="none" :stroke="cor" stroke-width="12" :stroke-dasharray="Math.max(0, Math.min(1, T.teto ? T.gasto / T.teto : 0)) * C + ' ' + C" transform="rotate(-90 60 60)"/><circle :cx="60 + Math.cos(ang) * 52" :cy="60 + Math.sin(ang) * 52" r="5" fill="#fff" stroke="#12100e" stroke-width="2"/></svg><div class="fn-ce"><b class="n">{{ R0(Math.abs(T.livre)) }}</b><small>{{ T.livre < 0 ? 'passou' : 'livres' }}</small></div></div>
        <div class="fn-pil"><Tag :r="T.r"/><div><span class="n">{{ R0(T.porDia) }}</span> <span class="s">por dia</span></div><span class="s">{{ T.faltam }} {{ T.faltam === 1 ? 'dia' : 'dias' }} até o salário.<br>Usou {{ T.pct }}% do teto; o ponto branco é hoje.</span></div></div>
      <div class="fn-ri" :style="{ '--rc': cor }"><div>Esperado<span class="n">{{ R0(T.r.esp) }}</span></div><div>Gasto<span class="n">{{ R0(T.gasto) }}</span></div><div>{{ folga < 0 ? 'A mais' : 'Folga' }}<span class="n" :class="folga < 0 ? 'ruim' : 'bom'">{{ R0(Math.abs(folga)) }}</span></div>
        <p>Nesse passo, {{ mesL(T.m) }} fecha em <b class="n">{{ R0(fecha) }}</b>, {{ fecha > T.teto ? 'acima' : 'dentro' }} do teto de {{ R0(T.teto) }}.</p></div></div></section>
    <CartaoBanco :fin="fin" @gasto="$emit('gasto', $event)"/>
    <section class="fn-card"><div class="fn-t"><span class="pxi ia-rotina" aria-hidden="true"></span><h2>Gasto acumulado em {{ mesL(T.m) }}</h2></div><div class="fn-b">
      <svg :viewBox="'0 0 ' + graf.W + ' ' + graf.H" role="img" aria-label="Gasto acumulado comparado ao ritmo do teto"><template v-for="l in graf.y" :key="l.y"><line x1="40" :x2="graf.W - 12" :y1="l.y" :y2="l.y" stroke="#3a2a1e"/><text x="34" :y="l.y + 4" text-anchor="end">{{ l.v }}</text></template>
        <line :x1="graf.teto[0]" :y1="graf.teto[1]" :x2="graf.teto[2]" :y2="graf.teto[3]" stroke="#8d8578" stroke-width="2" stroke-dasharray="6 5"/><path :d="graf.area" fill="#F2A24A33"/><path :d="graf.linha" fill="none" stroke="#F2A24A" stroke-width="3"/><circle :cx="graf.fim[0]" :cy="graf.fim[1]" r="5" fill="#ffd98a" stroke="#12100e" stroke-width="2"/>
        <text v-for="d in graf.x" :key="d.d" :x="d.x" :y="graf.H - 6" text-anchor="middle">{{ d.d }}</text></svg>
      <div class="fn-leg"><span style="--c:#F2A24A">Seu gasto</span><span style="--c:#8d8578">Ritmo do teto</span></div></div></section>
    </template>
    <section class="fn-card"><div class="fn-t"><span class="pxi ia-metas" aria-hidden="true"></span><h2>Reserva</h2><Tag v-if="res.tag" :r="res.tag"/></div><div class="fn-b">
      <div class="fn-lin"><span class="n fn-gr">{{ R0(res.guardado) }}</span><span v-if="res.meta" class="s">meta {{ R0(res.meta) }}</span></div>
      <Barra v-if="res.meta" class="alta" :v="res.guardado" :t="res.meta" :m="res.esp == null ? null : Math.min(1, Math.max(0, res.esp / res.meta))"/>
      <Colunas v-if="res.itens.length > 1" :itens="res.itens"/>
      <div class="fn-lin meio"><span class="s">{{ res.esp == null ? 'O dinheiro guardado hoje é o ponto de partida do plano.' : res.dif < -1 ? 'Faltam ' + R0(-res.dif) + ' para o ritmo do plano.' : 'Dentro do que o plano espera para hoje.' }}<template v-if="res.em"> Conferido em {{ res.em.slice(8) }}/{{ res.em.slice(5, 7) }}.</template></span><button class="btn" @click="$emit('saldos')">Atualizar</button></div></div></section>
  </div><div>
    <section v-if="!P.vazio" class="fn-card"><div class="fn-t"><span class="pxi ia-mais" aria-hidden="true"></span><h2>Tetos por categoria</h2></div><div class="fn-b"><p class="s">A marca branca é onde o gasto deveria estar hoje. Toque para abrir.</p>
      <details v-for="g in grupos" :key="g.id" class="fn-gr2" :open="aberto[g.id]" :style="{ '--c': GR[g.id][1] }" @toggle="aberto[g.id] = $event.target.open"><summary><Icone :g="g.id"/><div><div class="fn-lin"><b>{{ GR[g.id][0] }}</b><Tag :r="g.rit"/></div><Barra :v="g.gasto" :t="g.teto" :m="T.fr"/><div class="fn-lin s"><span>{{ R0(g.gasto) }} de {{ R0(g.teto) }}</span><span>{{ g.teto - g.gasto < 0 ? 'passou' : 'restam' }} {{ R0(Math.abs(g.teto - g.gasto)) }}</span></div></div></summary>
        <div class="fn-su"><button v-for="c in g.itens" :key="c.id" class="fn-lin" :disabled="!c.id" @click="$emit('categoria', c.id)"><span>{{ c.nome }}</span><span class="n" :class="{ ruim: c.gasto > c.teto }">{{ R0(c.gasto) }} / {{ R0(c.teto) }}</span></button></div></details>
      <button class="btn" @click="$emit('categoria', null)">Criar categoria</button></div></section>
    <section class="fn-card"><div class="fn-t"><span class="pxi ia-financas" aria-hidden="true"></span><h2>Entradas de {{ mesL(T.m) }}</h2><button class="btn" @click="$emit('entrada', null)">+ Entrada</button></div><div class="fn-b">
      <p v-if="!sal.n && !P.vazio" class="s">Salário de {{ mesL(T.m) }} ainda não informado. O plano usa a previsão de {{ R0(P.renda) }}.</p><p v-if="P.vazio && !ent.length" class="s">Nenhuma entrada registrada.</p>
      <div v-for="l in ent" :key="l.id" class="fn-pr e"><span class="fn-da">{{ +l.data.slice(8) }}<small>{{ mesC(l.data) }}</small></span><button class="fn-no" @click="$emit('entrada', l)">{{ nomeEnt(l) }}<small>toque para corrigir</small></button><span class="n bom">{{ R0(l.valorBRL ?? l.valor) }}</span></div>
      <p v-if="sal.n && !P.vazio" class="s">Previsto: {{ R0(P.renda) }}. O plano agora usa o que caiu: {{ R0(sal.v) }}.</p></div></section>
    <section class="fn-card"><div class="fn-t"><span class="pxi ia-viagens" aria-hidden="true"></span><h2>Próximos vencimentos</h2></div><div class="fn-b">
      <LinhaAgenda v-for="v in vencs" :key="v.x.id + v.m" :x="v.x" :mes="v.m" :hoje="fin.hoje" @abrir="$event.auto ? $emit('fatura', $event) : $emit('item', $event.item)"/><p v-if="!vencs.length" class="s">Nada cadastrado para os próximos meses.</p>
      <button class="btn" @click="$emit('aba', 'prox')">Ver todos os meses</button></div></section>
  </div></div>`
};
