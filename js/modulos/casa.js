// Seção Casa: Semana (hoje + quadro da semana) | Próximas | Histórico | Notas · Ajustes (pessoas e tarefas).
import { ref, computed, provide, inject, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as CA from '../servicos/casa-servico.js';
import * as R from '../servicos/rotina-servico.js';
import { Historico, Notas, Ajustes } from './casa-mais.js';

// botões "quem fez": Eu + pessoas permitidas
const Quem = {
  props: { t: Object, m: Object, pessoas: Array, pode: { type: Boolean, default: true } },
  emits: ['marcar'],
  setup(props) {
    const lista = computed(() => [{ id: 'eu', nome: 'Eu' }, ...props.pessoas.filter((p) => (props.t.pessoas || []).includes(p.id))]);
    const ativo = (p) => props.m && (p.id === 'eu' ? props.m.valor === 'f' : props.m.valor === 'o' && (props.m.quem === p.id || (!props.m.quem && lista.value.length === 2)));
    return { lista, ativo };
  },
  template: `<div class="ca-quem"><button v-for="p in lista" :key="p.id" :class="{ on: ativo(p) }" :disabled="!pode" @click="$emit('marcar', p.id)">{{ p.id==='eu' ? '✓ Eu' : p.nome }}</button></div>`
};

const Semana = {
  components: { Quem },
  setup() {
    const c = inject('casa');
    const hoje = c.hoje;
    const ocHoje = computed(() => CA.ocorrencias(c.tarefas.value, c.pessoas.value, c.feitas.value, hoje.value, hoje.value).sort((a, b) => (c.st(a) ? 1 : 0) - (c.st(b) ? 1 : 0) || (a.hora || '99').localeCompare(b.hora || '99') || (a.t.ordem ?? 0) - (b.t.ordem ?? 0)));
    const feitasHoje = computed(() => ocHoje.value.filter((o) => c.st(o)).length);
    const seg = computed(() => { const d = new Date(hoje.value + 'T12:00'); const dow = (d.getDay() + 6) % 7; return R.somaDias(hoje.value, -dow); });
    const semana = ref(0);
    const dias = computed(() => Array.from({ length: 7 }, (_, i) => {
      const s = R.somaDias(seg.value, i + semana.value * 7), dow = (i + 1) % 7;
      const ocs = CA.ocorrencias(c.tarefas.value, c.pessoas.value, c.feitas.value, s, hoje.value).filter((o) => CA.ehFixa(o.t) ? o.t.freq === 'semanal' : true);
      return { s, dow, nome: CA.DIAS[dow], ic: CA.ICDIA[dow], hoje: s === hoje.value, fut: s > hoje.value, ocs };
    }));
    const diarias = computed(() => c.tarefas.value.filter((t) => t.freq === 'diaria' && !t.pausadaEm));
    const marcaDia = (t, s) => c.marca(`${s}|casa:${t.id}|${t.hora || ''}`);
    const inicioSem = computed(() => R.somaDias(seg.value, semana.value * 7));
    const fmtDM = (s) => s.slice(8) + '/' + s.slice(5, 7);
    return { c, hoje, ocHoje, feitasHoje, dias, diarias, marcaDia, semana, inicioSem, fmtDM, R };
  },
  template: `
  <div class="pilha">
    <div class="ca-cartao">
      <div class="ca-cab"><b>Hoje</b><small>{{ feitasHoje }} de {{ ocHoje.length }}</small></div>
      <div class="ca-barra"><i :style="{ width: (ocHoje.length ? feitasHoje / ocHoje.length * 100 : 0) + '%' }"></i></div>
      <p v-if="!ocHoje.length" class="suave">Nada para hoje.</p>
      <div v-for="o in ocHoje" :key="o.id" class="ca-it" :class="{ ok: c.st(o) }">
        <span class="ca-ic">{{ o.t.ic }}</span>
        <span class="cresce"><b>{{ o.t.nome }}</b><small class="suave">{{ o.hora ? 'às ' + o.hora + ' · ' : '' }}{{ c.freqTxt(o.t) }}{{ o.atrasada ? ' · atrasada ' + o.atrasada + ' dia(s)' : '' }}{{ c.st(o) ? ' · ' + c.quemTxt(c.marca(o.id)) : '' }}</small></span>
        <Quem :t="o.t" :m="c.marca(o.id)" :pessoas="c.pessoas.value" @marcar="(q) => c.marcar(hoje, o.t, q)"></Quem>
      </div>
    </div>

    <div class="ca-semnav"><button class="btn-mini" @click="semana--" aria-label="Semana anterior">‹</button><b>Semana de {{ fmtDM(inicioSem) }}</b><button class="btn-mini" @click="semana++" :disabled="semana>=1" aria-label="Próxima semana">›</button></div>
    <div class="ca-grade">
      <div v-for="d in dias" :key="d.s" class="ca-dia" :class="{ hoje: d.hoje, fut: d.fut }">
        <div class="ca-dia-cab"><span>{{ d.ic }}</span><b>{{ d.nome }}</b><small>{{ fmtDM(d.s) }}</small></div>
        <button v-for="o in d.ocs" :key="o.id" class="ca-chk" :class="[c.st(o) || (d.fut ? '' : d.hoje ? '' : 'n')]" :disabled="!R.podeEditar(d.s)" @click="c.marcar(d.s, o.t, 'eu')">
          <i>{{ c.st(o)==='f' ? '✓' : c.st(o)==='o' ? (c.quemIni(c.marca(o.id))) : '' }}</i><span>{{ o.t.nome }}</span>
        </button>
        <p v-if="!d.ocs.length" class="suave pequeno">—</p>
      </div>
    </div>

    <div v-if="diarias.length" class="ca-cartao">
      <div class="ca-cab"><b>Diariamente</b><small>{{ ['S','T','Q','Q','S','S','D'].join(' ') }}</small></div>
      <div v-for="t in diarias" :key="t.id" class="ca-dl">
        <span class="cresce"><span class="ca-ic">{{ t.ic }}</span> {{ t.nome }}</span>
        <i v-for="d in dias" :key="d.s" class="ca-bol" :class="[marcaDia(t, d.s)?.valor || (d.fut || d.hoje ? '' : 'n')]" :title="d.nome">{{ marcaDia(t, d.s)?.valor==='o' ? c.quemIni(marcaDia(t, d.s)) : '' }}</i>
      </div>
    </div>
  </div>`
};

const Proximas = {
  components: { Quem },
  setup() {
    const c = inject('casa');
    const lista = computed(() => c.tarefas.value.filter((t) => !CA.ehFixa(t) && !t.pausadaEm).map((t) => {
      const f = c.feitas.value[t.id] || [], ult = f[f.length - 1], v = CA.vencimento(t, f, R.somaDias(c.hoje.value, 1));
      const dias = R.difDias(v, c.hoje.value), iv = CA.intervalo(t);
      return { t, ult, v, dias, p: Math.max(0, Math.min(100, (1 - dias / iv) * 100)), feitaHoje: ult?.data === c.hoje.value, m: ult?.data === c.hoje.value ? ult : null };
    }).sort((a, b) => a.dias - b.dias));
    const grupos = computed(() => [['Atrasadas', lista.value.filter((x) => x.dias < 0 && !x.feitaHoje)], ['Próximos 7 dias', lista.value.filter((x) => x.dias >= 0 && x.dias <= 7 && !x.feitaHoje)], ['Depois', lista.value.filter((x) => x.dias > 7 && !x.feitaHoje)], ['Feitas hoje', lista.value.filter((x) => x.feitaHoje)]].filter((g) => g[1].length));
    const fmt = (s) => new Date(s + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
    return { c, grupos, fmt };
  },
  template: `
  <div class="pilha">
    <p class="dica">Mensais, bimestrais, semestrais e "a cada N dias": contam a partir da última vez feita.</p>
    <div v-for="[g, itens] in grupos" :key="g" class="ca-cartao">
      <div class="ca-cab"><b>{{ g }}</b><small>{{ itens.length }}</small></div>
      <div v-for="x in itens" :key="x.t.id" class="ca-px" :class="{ atr: x.dias < 0 && !x.feitaHoje }">
        <div class="ca-it">
          <span class="ca-ic">{{ x.t.ic }}</span>
          <span class="cresce"><b>{{ x.t.nome }}</b><small class="suave">{{ c.freqTxt(x.t) }} · {{ x.feitaHoje ? 'feita hoje (' + c.quemTxt(x.m) + ')' : x.dias < 0 ? 'atrasada ' + (-x.dias) + ' dia(s)' : x.dias === 0 ? 'vence hoje' : 'vence ' + fmt(x.v) + ' (' + x.dias + 'd)' }}</small><small class="suave">{{ x.ult ? 'última: ' + fmt(x.ult.data) + ' · ' + c.quemTxt(x.ult) : 'ainda não feita' }}</small></span>
        </div>
        <div class="ca-barra fina"><i :style="{ width: x.p + '%' }"></i></div>
        <Quem :t="x.t" :m="x.m" :pessoas="c.pessoas.value" @marcar="(q) => c.marcar(c.hoje.value, x.t, q)"></Quem>
      </div>
    </div>
    <p v-if="!grupos.length" class="suave">Nenhuma tarefa por intervalo.</p>
  </div>`
};

export default {
  components: { Semana, Proximas, Historico, Notas, Ajustes },
  setup() {
    onMounted(() => CA.garantirCasa());
    const tarefasV = vivo(() => db.casaTarefas.toArray(), []), cfg = vivo(() => CA.lerCfg(), { pessoas: [] });
    const marcV = vivo(() => db.marcacoes.filter((m) => m.atividadeId?.startsWith('casa:')).toArray(), []);
    const tarefas = computed(() => tarefasV.value.filter((t) => !t.excluido).sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || a.nome.localeCompare(b.nome, 'pt-BR')));
    const pessoas = computed(() => cfg.value.pessoas || []);
    const feitas = computed(() => CA.feitasPor(marcV.value));
    const porId = computed(() => Object.fromEntries(marcV.value.filter((m) => m.valor).map((m) => [m.id, m])));
    const hoje = ref(R.hojeStr());
    const marca = (id) => porId.value[id] || null;
    const st = (o) => { const m = marca(o.id); return m?.valor === 'f' || m?.valor === 'o' ? m.valor : ''; };
    const nomeP = (id) => pessoas.value.find((p) => p.id === id)?.nome || 'Outra pessoa';
    const quemTxt = (m) => (!m ? '' : m.valor === 'f' ? 'eu' : nomeP(m.quem));
    const quemIni = (m) => (m?.valor === 'o' ? nomeP(m.quem)[0] : '✓');
    const freqTxt = (t) => (t.freq === 'semanal' ? (t.dias || []).map((d) => CA.DIAS[d].slice(0, 3)).join(', ') : t.freq === 'diaria' ? 'diária' : t.freq === 'cada' ? 'a cada ' + t.cada + ' dias' : t.freq);
    async function marcar(s, t, q) {
      if (!R.podeEditar(s)) return avisar('Só dá para marcar hoje ou ontem');
      const id = `${s}|casa:${t.id}|${t.hora || ''}`, m = marca(id), v = q === 'eu' ? 'f' : 'o';
      const igual = m && m.valor === v && (v === 'f' || (m.quem || null) === q);
      await R.marcar(s, 'casa:' + t.id, t.hora || '', igual ? null : v, v === 'o' ? q : null);
    }
    provide('casa', { tarefas, pessoas, feitas, hoje, marca, st, quemTxt, quemIni, freqTxt, marcar, nomeP, marcV, cfg });
    const aba = ref(sessionStorage.getItem('casaAba') || 'semana'), ajustes = ref(false);
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('casaAba', k); };
    const abas = [['semana', 'Semana'], ['proximas', 'Próximas'], ['historico', 'Histórico'], ['notas', 'Notas']];
    const comp = { semana: 'Semana', proximas: 'Proximas', historico: 'Historico', notas: 'Notas' };
    const atrasadas = computed(() => tarefas.value.filter((t) => !CA.ehFixa(t) && !t.pausadaEm && CA.vencimento(t, feitas.value[t.id] || [], R.somaDias(hoje.value, 1)) < hoje.value).length);
    return { aba, irAba, abas, comp, ajustes, atrasadas };
  },
  template: `
  <section class="casa pilha">
    <template v-if="ajustes">
      <button class="btn-voltar" @click="ajustes=false">‹ Casa</button>
      <Ajustes></Ajustes>
    </template>
    <template v-else>
      <div class="rot-topo">
        <div class="abas-seg cresce"><button v-for="[k, n] in abas" :key="k" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}<i v-if="k==='proximas' && atrasadas" class="ca-dot">{{ atrasadas }}</i></button></div>
        <button class="btn-icone ca-aj-btn" @click="ajustes=true" aria-label="Ajustes da Casa"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg></button>
      </div>
      <component :is="comp[aba]"></component>
    </template>
  </section>`
};
