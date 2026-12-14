// Seção Casa: Hoje (por cômodo) | Semana | Próximas | Mais (Histórico, Notas) · Ajustes.
// Cada linha segue o padrão do To-Do da Rotina: ✓ feita por mim · inicial = outra pessoa · ✕ não feita.
import { AjCab } from './aj-ui.js';
import { ref, computed, provide, inject, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as CA from '../servicos/casa-servico.js';
import * as R from '../servicos/rotina-servico.js';
import { Historico, Notas, Ajustes } from './casa-mais.js';

const Linha = {
  props: { t: Object, s: String, sub: String },
  setup(props) {
    const c = inject('casa');
    const id = computed(() => `${props.s}|casa:${props.t.id}|${props.t.hora || ''}`);
    const m = computed(() => c.marca(id.value));
    const pessoas = computed(() => c.pessoas.value.filter((p) => (props.t.pessoas || []).includes(p.id)));
    const menu = ref(false);
    const editavel = computed(() => R.podeEditar(props.s));
    const quemFez = computed(() => (m.value?.valor === 'o' ? c.nomeP(m.value.quem) : ''));
    function outra() { if (pessoas.value.length === 1) c.marcar(props.s, props.t, pessoas.value[0].id); else menu.value = !menu.value; }
    function escolher(p) { menu.value = false; c.marcar(props.s, props.t, p.id); }
    return { c, m, pessoas, menu, editavel, quemFez, outra, escolher };
  },
  template: `
  <div class="ca-l" :class="{ ok: m && (m.valor==='f' || m.valor==='o'), falhou: m && m.valor==='n' }">
    <div class="ca-l-info"><b>{{ t.nome }}</b><small v-if="sub || quemFez">{{ quemFez ? quemFez + ' fez' : '' }}{{ quemFez && sub ? ' · ' : '' }}{{ sub }}</small></div>
    <template v-if="editavel">
      <button class="btn-st f" :class="{ on: m && m.valor==='f' }" @click="c.marcar(s, t, 'eu')" aria-label="Feita por mim">✓</button>
      <span v-if="pessoas.length" class="ca-l-o">
        <button class="btn-st o" :class="{ on: m && m.valor==='o' }" @click="outra" :aria-label="pessoas.length===1 ? pessoas[0].nome + ' fez' : 'Outra pessoa fez'">{{ m && m.valor==='o' ? quemFez[0] : pessoas.length===1 ? pessoas[0].nome[0] : '👥' }}</button>
        <div v-if="menu" class="ca-menu"><button v-for="p in pessoas" :key="p.id" @click="escolher(p)">{{ p.nome }}</button></div>
      </span>
      <button class="btn-st n" :class="{ on: m && m.valor==='n' }" @click="c.marcar(s, t, 'n')" aria-label="Não feita">✕</button>
    </template>
    <span v-else class="selo-st" :class="m ? m.valor : 'n'">{{ m && m.valor==='f' ? 'Feita' : m && m.valor==='o' ? quemFez + ' fez' : 'Não feita' }}</span>
  </div>`
};

const Hoje = {
  components: { Linha },
  emits: ['ir'],
  setup() {
    const c = inject('casa');
    const ocs = computed(() => CA.ocorrencias(c.tarefas.value, c.pessoas.value, c.feitas.value, c.hoje.value, c.hoje.value));
    const feita = (o) => { const v = c.marca(o.id)?.valor; return v === 'f' || v === 'o'; };
    const grupos = computed(() => CA.COMODOS.map((k) => {
      const itens = ocs.value.filter((o) => CA.comodoDe(o.t) === k.k).sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99') || (a.t.ordem ?? 0) - (b.t.ordem ?? 0));
      return { ...k, itens, f: itens.filter(feita).length };
    }).filter((g) => g.itens.length));
    const tot = computed(() => ocs.value.length), fei = computed(() => ocs.value.filter(feita).length);
    const quem = (t) => { const ps = (t.pessoas || []).map((id) => c.nomeP(id)).filter(Boolean); return !ps.length ? 'eu' : ps.length === 1 && /lavinia/i.test(ps[0]) ? 'nós dois' : 'eu + ' + ps.join(', '); };
    const sub = (o) => [o.hora ? 'às ' + o.hora : '', o.atrasada ? 'atrasada ' + o.atrasada + 'd' : '', !CA.ehFixa(o.t) ? o.t.freq : '', quem(o.t), o.t.noRadio ? 'vale Chamado' : ''].filter(Boolean).join(' · ');
    const proxL = computed(() => c.tarefas.value.filter((t) => !CA.ehFixa(t) && !t.pausadaEm).map((t) => ({ t, d: R.difDias(CA.vencimento(t, c.feitas.value[t.id] || [], R.somaDias(c.hoje.value, 1)), c.hoje.value) })).filter((x) => x.d > 0 && x.d <= 7).sort((a, b) => a.d - b.d));
    const prox = computed(() => proxL.value.length);
    const data = computed(() => { const t = R.pd(c.hoje.value).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); });
    return { c, grupos, tot, fei, sub, prox, proxL, data };
  },
  template: `
  <div class="ca-hoje">
    <section class="fz-hero ca-hero"><span class="tj-et" style="color:#F5C542">TAREFAS DO LAR · {{ data.toUpperCase() }}</span>
      <div class="fz-big"><b>{{ tot ? fei + '/' + tot : '—' }}</b><span><b>{{ tot ? 'feitas hoje' : 'nada para hoje' }}</b><small>também estão na Rotina e no Turno</small></span></div>
      <span class="fz-bar"><i :style="{ width: (tot ? fei / tot * 100 : 0) + '%', background: '#F5C542' }"></i></span>
      <small class="fz-mut">Semanais e mensais valem Chamado no Rádio · marcar aqui = marcar na Rotina</small></section>
    <button v-if="prox" class="ca-alerta" @click="$emit('ir', 'proximas')"><span>🗓</span><span class="cresce"><b>{{ prox }} tarefa(s)</b> vencem nos próximos 7 dias · {{ proxL[0].t.nome }} em {{ proxL[0].d }}d</span><span>›</span></button>
    <section v-for="g in grupos" :key="g.k" class="ca-grupo">
      <h3><span>{{ g.n }}</span><small>{{ g.f }}/{{ g.itens.length }}</small></h3>
      <Linha v-for="o in g.itens" :key="o.id" :t="o.t" :s="c.hoje.value" :sub="sub(o)"></Linha>
    </section>
  </div>`
};

const Semana = {
  components: { Linha },
  setup() {
    const c = inject('casa');
    const off = ref(0), aberto = ref(c.hoje.value);
    const seg = computed(() => { const dow = R.pd(c.hoje.value).getDay(); return R.somaDias(c.hoje.value, -dow + off.value * 7); });
    const dias = computed(() => Array.from({ length: 7 }, (_, i) => {
      const s = R.somaDias(seg.value, i), ocs = CA.ocorrencias(c.tarefas.value, c.pessoas.value, c.feitas.value, s, c.hoje.value);
      const st = ocs.map((o) => c.marca(o.id)?.valor || (s < c.hoje.value ? 'n' : ''));
      return { s, nome: CA.DIAS[i], ocs, f: st.filter((v) => v === 'f' || v === 'o').length, st, hoje: s === c.hoje.value, fut: s > c.hoje.value };
    }));
    const fmt = (s) => s.slice(8) + '/' + s.slice(5, 7);
    return { c, off, aberto, dias, fmt };
  },
  template: `
  <div class="ca-sem">
    <div class="ca-semnav"><button class="btn-mini" @click="off--" aria-label="Semana anterior">‹</button><b>{{ fmt(dias[0].s) }} – {{ fmt(dias[6].s) }}</b><button class="btn-mini" @click="off++" :disabled="off>=1" aria-label="Próxima semana">›</button></div>
    <div v-for="d in dias" :key="d.s" class="ca-sd" :class="{ hoje: d.hoje, fut: d.fut, ab: aberto===d.s }">
      <button class="ca-sd-cab" @click="aberto = aberto===d.s ? '' : d.s">
        <b>{{ d.nome }}</b><small>{{ fmt(d.s) }}</small>
        <span class="ca-pts"><i v-for="(v, i) in d.st" :key="i" :class="v"></i></span>
        <em>{{ d.ocs.length ? d.f + '/' + d.ocs.length : '—' }}</em>
      </button>
      <div v-if="aberto===d.s" class="ca-sd-lista"><Linha v-for="o in d.ocs" :key="o.id" :t="o.t" :s="d.s" :sub="o.t.freq==='diaria' ? 'diária' : ''"></Linha><p v-if="!d.ocs.length" class="suave">Nada neste dia.</p></div>
    </div>
  </div>`
};

const Proximas = {
  components: { Linha },
  setup() {
    const c = inject('casa');
    const lista = computed(() => c.tarefas.value.filter((t) => !CA.ehFixa(t) && !t.pausadaEm).map((t) => {
      const f = c.feitas.value[t.id] || [], ult = f[f.length - 1], v = CA.vencimento(t, f, R.somaDias(c.hoje.value, 1));
      return { t, ult, v, dias: R.difDias(v, c.hoje.value), hoje: ult?.data === c.hoje.value };
    }).sort((a, b) => a.dias - b.dias));
    const fmt = (s) => new Date(s + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
    const sub = (x) => (x.hoje ? 'feita hoje' : x.dias < 0 ? `atrasada ${-x.dias}d` : x.dias === 0 ? 'vence hoje' : `vence ${fmt(x.v)} · ${x.dias}d`) + (x.ult && !x.hoje ? ' · última ' + fmt(x.ult.data) : !x.ult ? ' · nunca feita' : '');
    const grupos = computed(() => [['Atrasadas', lista.value.filter((x) => x.dias < 0 && !x.hoje)], ['Próximos 7 dias', lista.value.filter((x) => x.dias >= 0 && x.dias <= 7 && !x.hoje)], ['Mais adiante', lista.value.filter((x) => x.dias > 7 && !x.hoje)], ['Feitas hoje', lista.value.filter((x) => x.hoje)]].filter((g) => g[1].length));
    const verTudo = ref(false);
    return { c, grupos, sub, verTudo };
  },
  template: `
  <div class="ca-hoje">
    <p class="dica ajuda">Mensais, bimestrais, semestrais e "a cada N dias" vencem contando da última vez feita.</p>
    <section v-for="[g, itens] in grupos" :key="g" class="ca-grupo">
      <h3><span>{{ g }}</span><small>{{ itens.length }}</small></h3>
      <template v-if="g!=='Mais adiante' || verTudo"><Linha v-for="x in itens" :key="x.t.id" :t="x.t" :s="c.hoje.value" :sub="x.t.freq + ' · ' + sub(x)"></Linha></template>
      <button v-else class="ca-link ca-mostrar" @click="verTudo=true">Mostrar {{ itens.length }} tarefas · próxima: {{ itens[0].t.nome }} ({{ itens[0].dias }}d)</button>
    </section>
    <p v-if="!grupos.length" class="suave">Nenhuma tarefa por intervalo.</p>
  </div>`
};

const Mais = {
  components: { Historico, Notas },
  setup() { const s = ref(sessionStorage.getItem('casaMais') || 'hist'); const ir = (k) => { s.value = k; sessionStorage.setItem('casaMais', k); }; return { s, ir }; },
  template: `<div class="pilha"><div class="chips"><button class="chip" :class="{ ativo: s==='hist' }" @click="ir('hist')">Histórico</button><button class="chip" :class="{ ativo: s==='notas' }" @click="ir('notas')">Notas</button></div><Historico v-if="s==='hist'"></Historico><Notas v-else></Notas></div>`
};

export default {
  emits: ['ir'],
  components: { AjCab, Hoje, Semana, Proximas, Mais, Ajustes },
  setup(props, { emit }) {
    onMounted(() => CA.garantirCasa());
    const tarefasV = vivo(() => db.casaTarefas.toArray(), []), cfg = vivo(() => CA.lerCfg(), { pessoas: [] });
    const marcV = vivo(() => db.marcacoes.filter((m) => m.atividadeId?.startsWith('casa:')).toArray(), []);
    const tarefas = computed(() => tarefasV.value.filter((t) => !t.excluido).sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || a.nome.localeCompare(b.nome, 'pt-BR')));
    const pessoas = computed(() => cfg.value.pessoas || []);
    const feitas = computed(() => CA.feitasPor(marcV.value));
    const porId = computed(() => Object.fromEntries(marcV.value.filter((m) => m.valor).map((m) => [m.id, m])));
    const hoje = ref(R.hojeStr());
    const marca = (id) => porId.value[id] || null;
    const nomeP = (id) => pessoas.value.find((p) => p.id === id)?.nome || 'Outra pessoa';
    const quemTxt = (m) => (!m ? '' : m.valor === 'f' ? 'eu' : nomeP(m.quem));
    const freqTxt = (t) => (t.freq === 'semanal' ? (t.dias || []).map((d) => CA.DIAS[d].slice(0, 3)).join(', ') : t.freq === 'diaria' ? 'diária' : t.freq === 'cada' ? 'a cada ' + t.cada + ' dias' : t.freq);
    // q: 'eu' | 'n' | id da pessoa — tocar de novo no mesmo desmarca
    async function marcar(s, t, q) {
      if (!R.podeEditar(s)) return avisar('Só dá para marcar hoje ou ontem');
      const id = `${s}|casa:${t.id}|${t.hora || ''}`, m = marca(id), v = q === 'eu' ? 'f' : q === 'n' ? 'n' : 'o';
      const igual = m && m.valor === v && (v !== 'o' || (m.quem || null) === q);
      await R.marcar(s, 'casa:' + t.id, t.hora || '', igual ? null : v, v === 'o' ? q : null);
    }
    provide('casa', { tarefas, pessoas, feitas, hoje, marca, quemTxt, freqTxt, marcar, nomeP, marcV, cfg });
    const aba = ref(((a) => (['hoje', 'semana', 'proximas', 'mais'].includes(a) ? a : 'hoje'))(sessionStorage.getItem('casaAba'))), ajustes = ref(sessionStorage.getItem('casaAj') === '1'); sessionStorage.removeItem('casaAj');
    const deAj = ref(sessionStorage.getItem('ajDe') === 'casa'); if (deAj.value) sessionStorage.removeItem('ajDe');
    const sairAj = () => { ajustes.value = false; if (deAj.value) { deAj.value = false; emit('ir', 'mais'); } };
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('casaAba', k); window.scrollTo(0, 0); };
    const abas = [['hoje', 'Hoje'], ['semana', 'Semana'], ['proximas', 'Próximas'], ['mais', 'Mais']];
    const comp = { hoje: 'Hoje', semana: 'Semana', proximas: 'Proximas', mais: 'Mais' };
    const atrasadas = computed(() => tarefas.value.filter((t) => !CA.ehFixa(t) && !t.pausadaEm && CA.vencimento(t, feitas.value[t.id] || [], R.somaDias(hoje.value, 1)) < hoje.value && !(feitas.value[t.id] || []).some((x) => x.data === hoje.value)).length);
    return { deAj, sairAj, aba, irAba, abas, comp, ajustes, atrasadas };
  },
  template: `
  <section class="casa pilha">
    <template v-if="ajustes">
      <AjCab :voltar="deAj ? 'Ajustes' : 'Casa'" area="TAREFAS DO LAR" titulo="Casa" sub="Tarefas, frequências e quem faz." @voltar="sairAj"></AjCab>
      <Ajustes></Ajustes>
    </template>
    <template v-else>
      <div class="rot-topo">
        <div class="abas-seg cresce"><button v-for="[k, n] in abas" :key="k" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}<i v-if="k==='proximas' && atrasadas" class="ca-dot">{{ atrasadas }}</i></button></div>
        <button class="btn-icone ca-aj-btn" @click="ajustes=true" aria-label="Ajustes da Casa"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg></button>
      </div>
      <component :is="comp[aba]" @ir="irAba"></component>
    </template>
  </section>`
};
