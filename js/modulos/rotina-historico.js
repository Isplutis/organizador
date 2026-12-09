// Rotina > Histórico: mapa de calor (azul) do mês ou do ano, resumo e detalhe do dia.
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import * as R from '../servicos/rotina-servico.js';
import { HUMORES } from '../servicos/diario-servico.js';
const carinha = (v) => HUMORES.find((h) => h.v === v)?.ic || '';

const nivel = (p) => (p >= 90 ? 'h4' : p >= 70 ? 'h3' : p >= 50 ? 'h2' : 'h1');
const TXT = { f: 'Feita', o: 'Feita', n: 'Falha', j: 'Força maior', p: 'Pendente', x: 'Futuro' };
const ICO = { f: '✓', o: '✓', n: '✕', j: '☂', p: '•', x: '·' };
const SIGLAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const ultimoDia = (ano, m) => new Date(ano, m + 1, 0).getDate(); // m 0-11
const p2 = (n) => String(n).padStart(2, '0');

export default {
  props: { humor: { type: Object, default: () => ({}) } },
  setup(props) {
    const r = inject('rot');
    const c = computed(() => r.calc.value);
    const hoje = computed(() => r.hoje.value);
    const ontem = computed(() => R.somaDias(hoje.value, -1));
    const modo = ref(sessionStorage.getItem('rotHistModo') || 'mes');
    const irModo = (m) => { modo.value = m; sessionStorage.setItem('rotHistModo', m); };
    const mes = ref(hoje.value.slice(0, 7)); // 'AAAA-MM'
    const ano = ref(+hoje.value.slice(0, 4));
    const sel = ref(hoje.value);
    const ini = computed(() => mes.value + '-01');
    const fim = computed(() => { const d = R.pd(ini.value); return mes.value + '-' + p2(ultimoDia(d.getFullYear(), d.getMonth())); });
    const titulo = computed(() => { const m = R.pd(ini.value).toLocaleDateString('pt-BR', { month: 'long' }); return m[0].toUpperCase() + m.slice(1) + ' ' + ini.value.slice(0, 4); });
    const mudar = (n) => { const d = R.pd(ini.value); mes.value = R.ds(new Date(d.getFullYear(), d.getMonth() + n, 1)).slice(0, 7); };
    const noFimMes = computed(() => mes.value >= hoje.value.slice(0, 7));
    const noFimAno = computed(() => ano.value >= +hoje.value.slice(0, 4));
    const inicio = computed(() => c.value.inicioDados());

    // classe de um dia (mesma regra no mês e no ano)
    function info(s) {
      const d = c.value.dia(s), fut = s > hoje.value;
      if (d.viagem || c.value.viagemEm(s)) return { classe: 'viagem' };
      if (d.antes) return { classe: 'antes' };
      if (fut) return { classe: 'fut' };
      if (s < inicio.value || !d.t) return { classe: 'sem' };
      const p = Math.round(d.f / d.t * 100);
      if (s === hoje.value) return { classe: 'andamento', p }; // hoje não recebe nota até o dia acabar
      return { classe: nivel(p), p };
    }
    const celulas = computed(() => {
      const out = [], vazias = R.pd(ini.value).getDay(); // semana começa no domingo
      for (let i = 0; i < vazias; i++) out.push({ k: 'v' + i, vazio: true });
      for (let s = ini.value; s <= fim.value; s = R.somaDias(s, 1)) out.push({ k: s, s, num: R.pd(s).getDate(), hoje: s === hoje.value, ...info(s) });
      return out;
    });

    // Resumo do mês: só dias completos (até ontem). Comparação com o mesmo período do mês anterior.
    const corte = computed(() => (fim.value < ontem.value ? fim.value : ontem.value));
    const pctEntre = (a, b) => (b < a ? null : c.value.periodo(a, b));
    const resumo = computed(() => {
      const a = ini.value, b = corte.value, p = pctEntre(a, b);
      let bons = 0, seq = 0, melhor = 0, dias = 0;
      for (let s = a; s <= b; s = R.somaDias(s, 1)) {
        const x = info(s);
        if (x.classe === 'viagem' || x.classe === 'antes' || x.classe === 'sem') continue; // não quebra nem conta
        dias++;
        if (x.classe === 'h4') { bons++; seq++; melhor = Math.max(melhor, seq); } else seq = 0;
      }
      // mesmo período no mês anterior: do dia 1 até o mesmo dia (limitado ao tamanho do mês)
      const d0 = R.pd(a), pa = new Date(d0.getFullYear(), d0.getMonth() - 1, 1);
      let comp = null;
      if (b >= a) {
        const diaB = +b.slice(8), uA = ultimoDia(pa.getFullYear(), pa.getMonth());
        const pIni = R.ds(pa), pFim = R.ds(new Date(pa.getFullYear(), pa.getMonth(), Math.min(diaB, uA)));
        const ant = pctEntre(pIni, pFim);
        if (ant != null && p != null) comp = { dif: p - ant, ant, ate: diaB >= +fim.value.slice(8) ? 'mês inteiro' : 'até dia ' + Math.min(diaB, uA) };
      }
      const rot = b === fim.value ? 'mês inteiro' : b < a ? 'começa amanhã' : 'até ontem';
      return { p, bons, melhor, dias, comp, rot };
    });

    // Ano: 12 meses em quadradinhos
    const anoMeses = computed(() => MESES.map((nome, m) => {
      const a = `${ano.value}-${p2(m + 1)}-01`, u = `${ano.value}-${p2(m + 1)}-${p2(ultimoDia(ano.value, m))}`;
      const vaz = R.pd(a).getDay(), dias = [];
      for (let i = 0; i < vaz; i++) dias.push({ k: 'v' + i, vazio: true });
      for (let s = a; s <= u; s = R.somaDias(s, 1)) dias.push({ k: s, s, hoje: s === hoje.value, ...info(s) });
      const b = u < ontem.value ? u : ontem.value;
      const p = a > hoje.value ? null : pctEntre(a, b);
      return { m, nome, chave: a.slice(0, 7), dias, p, fut: a > hoje.value };
    }));
    const pAno = computed(() => { const a = ano.value + '-01-01', u = ano.value + '-12-31'; return pctEntre(a, u < ontem.value ? u : ontem.value); });
    const abrirMes = (k) => { mes.value = k; irModo('mes'); };

    // Detalhe do dia
    const real = (o, st) => {
      if (st !== 'f' && st !== 'o') return null;
      const em = c.value.marcadoEm(o.id); if (!em) return null;
      const d = new Date(em), dl = R.ds ? R.ds(d) : em.slice(0, 10), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      if (dl !== sel.value) return { txt: 'marcada ' + dl.slice(8) + '/' + dl.slice(5, 7) };
      if (!o.hora) return { txt: 'feita ' + hm };
      const df = (d.getHours() * 60 + d.getMinutes()) - (+o.hora.slice(0, 2) * 60 + +o.hora.slice(3, 5));
      return { txt: 'feita ' + hm, dif: Math.abs(df) < 5 ? 'no horário' : (df > 0 ? '+' : '−') + (Math.abs(df) >= 60 ? Math.floor(Math.abs(df) / 60) + 'h' + String(Math.abs(df) % 60).padStart(2, '0') : Math.abs(df) + ' min'), atraso: df >= 30 };
    };
    const detalhe = computed(() => c.value.ocorrencias(sel.value).map((o) => { const st = c.value.status(o, sel.value); return { id: o.id, nome: o.a.nome, hora: o.hora ? R.fmtHora(o.a, o.hora) + (o.horaOrig ? ' (era ' + o.horaOrig + ')' : '') : '', st, ico: ICO[st], txt: st === 'o' ? o.a.outraPessoa + ' fez' : st === 'j' ? 'Força maior' + (c.value.motivoDe(o.id) ? ' · ' + c.value.motivoDe(o.id) : '') : TXT[st], real: real(o, st) }; }));
    const diaSel = computed(() => { const d = c.value.dia(sel.value); if (d.viagem || c.value.viagemEm(sel.value)) return { txt: '✈', sub: 'viagem', p: 0 }; if (d.antes) return { txt: '–', sub: 'não conta', p: 0 }; if (!d.t) return { txt: '–', sub: '', p: 0 }; const p = Math.round(d.f / d.t * 100); return { txt: p + '%', sub: `${d.f} de ${d.t}`, p }; });
    const tituloSel = computed(() => { const t = R.pd(sel.value).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); });
    const editavel = computed(() => R.podeEditar(sel.value, hoje.value));
    const abrirTodo = () => { sessionStorage.setItem('rotinaDia', sel.value); r.irAba('semana'); };

    // Viagens
    const nomes = computed(() => Object.fromEntries(r.atividades.value.map((a) => [a.id, a.nome])));
    const fmt = (x) => R.pd(x).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    const viagens = computed(() => [...c.value.trips].sort((a, b) => b.inicio.localeCompare(a.inicio)).map((v) => ({
      v, periodo: v.inicio === v.fim ? fmt(v.inicio) : fmt(v.inicio) + ' a ' + fmt(v.fim), dias: R.difDias(v.fim, v.inicio) + 1,
      ativs: v.atividades.map((id) => nomes.value[id]).filter(Boolean).join(', ') || 'nenhuma atividade',
      editavel: v.fim >= R.somaDias(hoje.value, -1) })));
    const totalDias = computed(() => viagens.value.reduce((s, x) => s + x.dias, 0));
    return { carinha, r, modo, irModo, ano, viagens, totalDias, titulo, mudar, noFimMes, noFimAno, celulas, resumo, anoMeses, pAno, abrirMes, sel, detalhe, diaSel, tituloSel, editavel, abrirTodo, SIGLAS };
  },
  template: `
  <div class="rh">
    <div class="rh-esq pilha">
      <div class="rh-topo">
        <div class="cab-mes cresce">
          <template v-if="modo==='mes'">
            <button class="btn-mini" @click="mudar(-1)" aria-label="Mês anterior">‹</button>
            <b class="cresce centro">{{ titulo }}</b>
            <button class="btn-mini" @click="mudar(1)" :disabled="noFimMes" aria-label="Próximo mês">›</button>
          </template>
          <template v-else>
            <button class="btn-mini" @click="ano--" aria-label="Ano anterior">‹</button>
            <b class="cresce centro">{{ ano }}<span class="suave"> · {{ pAno == null ? '–' : pAno + '%' }}</span></b>
            <button class="btn-mini" @click="ano++" :disabled="noFimAno" aria-label="Próximo ano">›</button>
          </template>
        </div>
        <div class="seg-visao"><button :class="{ ativo: modo==='mes' }" @click="irModo('mes')">Mês</button><button :class="{ ativo: modo==='ano' }" @click="irModo('ano')">Ano</button></div>
      </div>

      <template v-if="modo==='mes'">
        <div class="cal cab"><span v-for="(l, i) in SIGLAS" :key="i">{{ l }}</span></div>
        <div class="cal">
          <template v-for="x in celulas" :key="x.k">
            <span v-if="x.vazio"></span>
            <button v-else class="cel" :class="[x.classe, { hoje: x.hoje, sel: x.s===sel }]" :style="x.classe==='andamento' ? { '--p': x.p } : null" @click="sel=x.s">
              <span>{{ x.classe==='viagem' ? '✈' : x.num }}</span><small v-if="humor[x.s]" class="rh-hum">{{ carinha(humor[x.s]) }}</small>
            </button>
          </template>
        </div>
        <div class="rh-legenda"><span>&lt; 50%</span><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i><span>≥ 90%</span><span class="espaco"></span><i class="viagem"></i><span>viagem</span></div>
      </template>

      <div v-else class="rh-ano">
        <button v-for="m in anoMeses" :key="m.m" class="rh-mes" :class="{ fut: m.fut }" :disabled="m.fut" @click="abrirMes(m.chave)">
          <div class="entre"><b>{{ m.nome }}</b><small class="suave">{{ m.p == null ? '–' : m.p + '%' }}</small></div>
          <div class="rh-mini"><i v-for="d in m.dias" :key="d.k" :class="[d.vazio ? 'vz' : d.classe, { hoje: d.hoje }]"></i></div>
        </button>
      </div>
    </div>

    <div class="rh-dir pilha">
      <div v-if="modo==='mes'" class="rh-resumo">
        <div class="anel" :style="{ '--p': resumo.p || 0 }"><div><b class="num">{{ resumo.p == null ? '–' : resumo.p + '%' }}</b><small>{{ resumo.rot }}</small></div></div>
        <div class="rh-nums">
          <span><b class="num">{{ resumo.bons }}</b><small>dias ≥ 90%</small></span>
          <span><b class="num">{{ resumo.melhor }}</b><small>melhor sequência</small></span>
          <span v-if="resumo.comp" :class="resumo.comp.dif > 0 ? 'sobe' : resumo.comp.dif < 0 ? 'desce' : ''"><b class="num">{{ resumo.comp.dif > 0 ? '▲ ' : resumo.comp.dif < 0 ? '▼ ' : '' }}{{ Math.abs(resumo.comp.dif) }} pts</b><small>vs mês anterior ({{ resumo.comp.ate }}: {{ resumo.comp.ant }}%)</small></span>
          <span v-else><b class="num suave">–</b><small>sem mês anterior para comparar</small></span>
        </div>
      </div>

      <div class="caixa pilha rh-dia">
        <div class="rh-dia-cab">
          <span class="mini-anel" :class="{ vazio: !diaSel.p }" :style="{ '--p': diaSel.p }"><b>{{ diaSel.txt === '✈' ? '✈' : '' }}</b></span>
          <div class="cresce"><b>{{ tituloSel }}</b><small class="suave">{{ diaSel.sub }}</small></div>
          <b class="num">{{ diaSel.txt === '✈' ? '' : diaSel.txt }}</b>
        </div>
        <p v-if="!detalhe.length" class="suave">Nenhuma atividade neste dia.</p>
        <div v-for="d in detalhe" :key="d.id" class="rh-item">
          <span class="rh-ico" :class="d.st">{{ d.ico }}</span>
          <span class="cresce">{{ d.nome }}<small v-if="d.hora" class="suave"> · {{ d.hora }}</small><small v-if="d.real" class="rh-real" :class="{ atraso: d.real.atraso }">{{ d.real.txt }}{{ d.real.dif ? ' · ' + d.real.dif : '' }}</small></span>
          <span class="selo-st" :class="d.st">{{ d.txt }}</span>
        </div>
        <button v-if="editavel" class="btn rh-abrir" @click="abrirTodo">Abrir no To-Do</button>
        <p v-else class="dica">Somente leitura.</p>
      </div>

      <div class="entre"><h2 class="rotulo rs-et c-cin">Dias viajando · {{ totalDias }}</h2><button class="btn" @click="r.abrirViagem({ inicio: r.hoje.value })">✈ Nova viagem</button></div>
      <p v-if="!viagens.length" class="suave">Nenhuma viagem registrada.</p>
      <div v-for="x in viagens" :key="x.v.id" class="linha viagem-linha">
        <div class="linha-info"><strong>{{ x.periodo }} · {{ x.dias }} dia{{ x.dias > 1 ? 's' : '' }}</strong><span class="suave">{{ x.ativs }}</span></div>
        <button v-if="x.editavel" class="btn" @click="r.abrirViagem(x.v)">Editar</button>
      </div>
    </div>
  </div>`
};
