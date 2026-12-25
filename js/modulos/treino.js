// Treino: natação e futebol com os números do Galaxy Watch, digitados depois do treino.
// Hoje (semana, registrar, última natação), Natação (evolução, recordes, estilos, constância), Futebol e Histórico.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import { Graf } from './graf-saude.js';
import * as T from '../servicos/treino-servico.js';
import * as N from '../servicos/natacao.js';
import { hojeStr, somaDias, pd } from '../servicos/rotina-servico.js';

const LET = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const hm = (m) => (m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : m + ' min');
const fd = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
const fn = (v, c = 0) => (v == null ? '–' : v.toLocaleString('pt-BR', { maximumFractionDigits: c }));
const media = (l) => { l = l.filter((v) => v != null); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null; };
const fmtRec = { dist: (v) => fn(v) + ' m', ritmo: (v) => N.mmss(v) + ' /100 m', swolf: (v) => fn(v, 1), voltas: (v) => fn(v), min: hm, mes: (v) => fn(v / 1000, 1) + ' km' };
const PERS = [[30, '30 dias'], [90, '90 dias'], [365, '1 ano']];

export default {
  components: { Modal, Graf },
  setup() {
    const hoje = hojeStr();
    const treinos = vivo(async () => (await db.tTreinos.toArray()).filter((t) => !t.excluido), []);
    const cfgReg = vivo(() => db.meta.get('treinoCfg'), null), cfg = computed(() => ({ ...T.CFG, ...cfgReg.value?.valor }));
    const salva = sessionStorage.getItem('treinoAba'), aba = ref(['hoje', 'nat', 'fut', 'hist'].includes(salva) ? salva : 'hoje');
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('treinoAba', k); };
    const R = computed(() => T.resumo(treinos.value, hoje));
    const doTipo = (tipo) => computed(() => treinos.value.filter((t) => t.tipo === tipo).sort((a, b) => a.data.localeCompare(b.data)));
    const nat = doTipo('natacao'), fut = doTipo('futebol');
    const naSemana = (k) => R.value.semana.reduce((a, x) => a + x.ts.filter((t) => t.tipo === k).length, 0);
    const cons = computed(() => N.constancia(nat.value, hoje, cfg.value.nat));

    // ---------- última natação, comparada com a média das 5 anteriores ----------
    const ultima = computed(() => {
      const L = nat.value, t = L[L.length - 1]; if (!t) return null;
      const ant = L.slice(-6, -1), x = t.rel || {}, cmp = (v, f, menor, fmt) => { const m = media(ant.map(f)); if (v == null || m == null) return null; const d = v - m; return Math.abs(d) < .5 ? ['igual à média', ''] : [(d > 0 ? '+' : '−') + fmt(Math.abs(d)), menor == null ? '' : (d < 0) === menor ? 'ok' : 'alerta']; };
      return { t, n: ant.length, itens: [
        ['Distância', x.dist && fn(x.dist) + ' m', cmp(x.dist, (q) => q.rel?.dist, false, (v) => fn(v) + ' m')],
        ['Tempo', hm(t.minutos), cmp(t.minutos, (q) => q.minutos, false, (v) => fn(v) + ' min')],
        [x.ritmo ? 'Ritmo /100 m' : 'Ritmo estimado', x.dist && N.mmss(N.ritmoDe(t)), cmp(N.ritmoDe(t), N.ritmoDe, true, N.mmss)],
        ['SWOLF', x.swolf && fn(x.swolf), cmp(x.swolf, (q) => q.rel?.swolf, true, (v) => fn(v, 1))],
        ['Voltas', N.voltasDe(t) && fn(N.voltasDe(t)), null], ['Braçadas', x.bracadas && fn(x.bracadas), null],
        ['FC média · máx.', x.fcm && fn(x.fcm) + (x.fcx ? ' · ' + fn(x.fcx) : ''), null], ['Calorias', x.cal && fn(x.cal) + ' kcal', null]].filter((i) => i[1]) };
    });

    // ---------- gráficos: cada ponto é um treino ----------
    const per = ref(90), noPer = (L) => L.filter((t) => t.data > somaDias(hoje, -per.value)), sel = ref('');
    const grafs = (lista, defs) => {
      const D = {}; // shortcut: dois treinos do mesmo tipo no mesmo dia mostram só o mais longo, mudar se isso virar rotina
      for (const t of noPer(lista)) if (!(D[t.data]?.min > t.minutos)) D[t.data] = { ...t.rel, min: t.minutos, rit: N.ritmoDe(t) };
      return defs.map(([titulo, k, tipo, cor, f, sub]) => {
        const dias = Object.keys(D).sort().filter((d) => D[d][k] != null), vs = dias.map((d) => D[d][k]); if (!dias.length) return { titulo, vazio: true };
        const mn = Math.min(...vs), mx = Math.max(...vs), folga = Math.max((mx - mn) * .3, 3);
        return { titulo, sub: 'média ' + f(media(vs)) + (sub ? ' · ' + sub : ''), g: { tipo, D, dias, dia: dias.includes(sel.value) ? sel.value : dias[dias.length - 1], series: [[k, cor]], f, H: 200, ...(tipo === 'linha' ? { min: Math.floor(mn - folga), max: Math.ceil(mx + folga) } : {}) } };
      });
    };
    const gNat = computed(() => grafs(nat.value, [['Distância', 'dist', 'barras', '#4AA8F0', (v) => fn(v) + ' m'], ['Ritmo por 100 m', 'rit', 'linha', '#ffd98a', N.mmss, 'menor é mais rápido'],
      ['SWOLF', 'swolf', 'linha', '#5CC46A', (v) => fn(v), 'menor é melhor'], ['Frequência cardíaca média', 'fcm', 'linha', '#E8695C', (v) => fn(v)]]));
    const gFut = computed(() => grafs(fut.value, [['Distância', 'km', 'barras', '#8FC27A', (v) => fn(v, 1) + ' km'], ['Duração', 'min', 'barras', '#F2A24A', (v) => hm(Math.round(v))],
      ['Frequência cardíaca média', 'fcm', 'linha', '#E8695C', (v) => fn(v)], ['Calorias', 'cal', 'barras', '#F0803C', (v) => fn(v)]]));
    const recs = computed(() => N.recordes(nat.value)), estilos = computed(() => N.porEstilo(noPer(nat.value)));
    const quando = (r) => (r.k === 'mes' ? pd(r.data + '-01').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : fd(r.data) + '/' + r.data.slice(0, 4));

    // ---------- registrar / editar ----------
    const ed = ref(null), conf = computed(() => (ed.value ? N.conferirTreino(ed.value.tipo, ed.value.txt) : null));
    const abrir = (tipo) => { ed.value = { tipo, data: hoje, intensidade: tipo === 'futebol' ? 'forte' : 'media', obs: '', txt: tipo === 'natacao' ? { piscina: String(cfg.value.piscina) } : {} }; };
    function editar(t) {
      const txt = { minutos: String(t.minutos) }, x = t.rel || {};
      for (const [c, , u] of N.camposDe(t.tipo)) if (x[c] != null) txt[c] = u === 'r' ? N.mmss(x[c]) : String(x[c]).replace('.', ',');
      for (const k in x.est || {}) { txt[k + 'M'] = String(x.est[k].m).replace('.', ','); if (x.est[k].s != null) txt[k + 'S'] = String(x.est[k].s).replace('.', ','); }
      ed.value = { ...JSON.parse(JSON.stringify(t)), txt };
    }
    async function salvar() {
      const v = ed.value, c = conf.value; if (Object.keys(c.erros).length) return avisar('Corrija os campos em vermelho');
      if (!v.data || v.data > hoje) return avisar('Escolha uma data até hoje');
      const antes = Object.fromEntries(recs.value.map((r) => [r.k, r.v]));
      const { txt, ...base } = v, reg = await T.salvarTreino({ ...base, minutos: c.minutos, rel: c.rel }); ed.value = null;
      const novo = reg.tipo === 'natacao' && !v.id && N.recordes([...nat.value.filter((t) => t.id !== reg.id), reg]).find((r) => r.k !== 'mes' && antes[r.k] != null && r.v !== antes[r.k]);
      avisar(novo ? `Recorde! ${novo.n}: ${fmtRec[novo.k](novo.v)}` : v.id ? 'Treino atualizado' : `${T.TIPOS[reg.tipo][1]} registrado · +40 XP no jogo (amanhã)`);
    }
    async function apagar() { const v = ed.value; if (await confirmar({ titulo: 'Excluir treino?', texto: fd(v.data) + ' · ' + (v.nome || T.TIPOS[v.tipo][1]), ok: 'Excluir', perigo: true })) { await T.excluirTreino(v.id); ed.value = null; } }
    const meta = ref(null);
    async function salvarMeta() {
      const n = Math.round(+meta.value.nat), p = +String(meta.value.piscina).replace(',', '.'); if (!(n >= 1 && n <= 14 && p >= 10 && p <= 100)) return avisar('Meta de 1 a 14 e piscina de 10 a 100 m');
      await T.salvarCfg({ nat: n, piscina: p }); meta.value = null; avisar('Meta salva');
    }

    // ---------- histórico ----------
    const grade = computed(() => {
      const ano = hoje.slice(0, 4), off = new Date(+ano, 0, 1, 12).getDay(), por = {};
      for (const tr of treinos.value) if (tr.data.startsWith(ano)) por[tr.data] = tr.tipo === 'natacao' || por[tr.data] === 'nat' ? 'nat' : 'forte';
      const dias = Array.from({ length: off }, () => ({ st: 'fora' }));
      for (let d = ano + '-01-01'; d.startsWith(ano); d = somaDias(d, 1)) dias.push({ d, st: d > hoje ? 'fut' : por[d] || 'nada' });
      return dias;
    });
    const semanas = computed(() => T.porSemana(treinos.value, hoje, 8)), maxSem = computed(() => Math.max(T.META_SEMANA_MIN, ...semanas.value.map((s) => s.min)));
    const maisHist = ref(20), hist = computed(() => [...treinos.value].sort((a, b) => b.data.localeCompare(a.data)));
    const resumoDe = (t) => { const x = t.rel || {}; return [hm(t.minutos), x.dist && fn(x.dist) + ' m', x.dist && N.mmss(N.ritmoDe(t)) + ' /100 m', x.km && fn(x.km, 1) + ' km', x.fcm && 'FC ' + fn(x.fcm)].filter(Boolean).join(' · '); };
    return { hoje, aba, irAba, R, nat, fut, naSemana, cfg, cons, ultima, per, PERS, sel, gNat, gFut, recs, estilos, quando, fmtRec, ed, conf, abrir, editar, salvar, apagar, meta, salvarMeta,
      grade, semanas, maxSem, hist, maisHist, resumoDe, camposDe: N.camposDe, ESTILOS: N.ESTILOS, TIPOS: T.TIPOS, INTENS: T.INTENS, META_SEM: T.META_SEMANA_MIN, LET, hm, fd, fn };
  },
  template: `
  <div class="f3 tr7">
    <div class="abas-seg"><button v-for="[k, n] in [['hoje','Hoje'],['nat','Natação'],['fut','Futebol'],['hist','Histórico']]" :key="k" :class="{ ativo: aba === k }" @click="irAba(k)">{{ n }}</button></div>

    <template v-if="aba === 'hoje'">
      <div class="tr-sem"><div v-for="(x, i) in R.semana" :key="x.d" :class="{ ok: x.ts.length, hoje: x.hoje }"><small>{{ LET[i] }}</small><b>{{ x.ts.length ? x.ts.map((t) => TIPOS[t.tipo][0]).join('') : '–' }}</b></div></div>
      <div class="ra-nums"><div><b :class="{ ok: naSemana('natacao') >= cfg.nat }">{{ naSemana('natacao') }} / {{ cfg.nat }}</b><small>natações na semana</small></div><div><b>{{ cons.seq }}</b><small>{{ cons.seq === 1 ? 'semana' : 'semanas seguidas' }} na meta</small></div><div><b :class="{ ok: R.semMin >= META_SEM }">{{ hm(R.semMin) }}</b><small>de {{ hm(META_SEM) }} na semana</small></div></div>
      <section class="f3-card"><div class="f3-cab"><span class="tj-et">REGISTRAR TREINO</span><button class="fc-link" @click="meta = { ...cfg }">meta e piscina</button></div>
        <button class="tj-btn" @click="abrir('natacao')">🏊 Natação</button>
        <div class="tr-3"><button v-for="k in ['futebol','caminhada','outro']" :key="k" class="tj-btn2" @click="abrir(k)">{{ TIPOS[k][1] }}</button></div></section>
      <section v-if="ultima" class="f3-card"><div class="f3-cab"><span class="tj-et">ÚLTIMA NATAÇÃO · {{ fd(ultima.t.data) }}</span><button class="fc-link" @click="editar(ultima.t)">editar</button></div>
        <div class="tr-ult"><div v-for="[n, v, c] in ultima.itens" :key="n"><small>{{ n }}</small><b class="rl-n">{{ v }}</b><small v-if="c" :class="c[1]">{{ c[0] }}</small></div></div>
        <small v-if="ultima.n">Diferença sobre a média {{ ultima.n === 1 ? 'da anterior' : 'das ' + ultima.n + ' anteriores' }}.</small></section>
      <section v-else class="f3-card"><span class="tj-et">PRIMEIRA NATAÇÃO</span><p>No relógio, escolha Natação (piscina) e confira o tamanho da piscina antes de entrar. Depois do treino, copie os números do Samsung Health para cá.</p></section>
    </template>

    <template v-else-if="aba === 'nat' || aba === 'fut'">
      <div class="rl-per tr-per"><button v-for="[n, t] in PERS" :key="n" :class="{ on: per === n }" :aria-pressed="per === n" @click="per = n">{{ t }}</button></div>
      <p v-if="!(aba === 'nat' ? nat : fut).length" class="dica">Nenhum registro ainda. Os gráficos aparecem a partir do primeiro treino.</p>
      <div v-else class="rl-g">
        <template v-if="aba === 'nat'">
          <section class="f3-card rl-largo"><span class="tj-et">RECORDES PESSOAIS</span><div class="tr-recs"><div v-for="r in recs" :key="r.k"><small>{{ r.n }}</small><b class="rl-n">{{ fmtRec[r.k](r.v) }}</b><small>{{ quando(r) }}</small></div></div>
            <small>Ritmo e SWOLF valem para natações de 200 m ou mais.</small></section></template>
        <section v-for="c in (aba === 'nat' ? gNat : gFut)" :key="c.titulo" class="f3-card"><div class="rl-cab"><h3>{{ c.titulo }}</h3><small>{{ c.vazio ? 'sem registros no período' : c.sub }}</small></div><Graf v-if="c.g" v-bind="c.g" :titulo="c.titulo + ': ' + c.sub" @dia="sel = $event"></Graf></section>
        <template v-if="aba === 'nat'">
          <section class="f3-card"><span class="tj-et">TÉCNICA POR ESTILO</span><p v-if="!estilos.length">Preencha os metros de cada estilo ao registrar.</p>
            <div v-for="e in estilos" :key="e.k" class="tr-est"><span><b>{{ e.n }}</b><small>{{ fn(e.m) }} m · {{ fn(e.pct) }}%</small></span><div><i :style="{ width: e.pct + '%', background: e.cor }"></i></div>
              <span class="tr-sw"><b>{{ e.swolf == null ? '–' : fn(e.swolf, 1) }}</b><small :class="e.dif == null ? '' : e.dif < 0 ? 'ok' : e.dif > 0 ? 'alerta' : ''">{{ e.dif == null ? 'SWOLF' : (e.dif > 0 ? '+' : e.dif < 0 ? '−' : '') + fn(Math.abs(e.dif), 1) + ' no período' }}</small></span></div>
            <small v-if="estilos.length">SWOLF é a soma de segundos e braçadas por piscina: quanto menor, mais eficiente.</small></section>
          <section class="f3-card"><div class="rl-cab"><h3>Constância</h3><small>{{ cons.seq }} {{ cons.seq === 1 ? 'semana' : 'semanas seguidas' }} na meta</small></div>
            <div class="tr-cons"><div v-for="s in cons.semanas" :key="s.s" :title="'Semana de ' + fd(s.s) + ': ' + s.n"><b :class="{ ok: s.n >= cfg.nat, meio: s.n && s.n < cfg.nat }">{{ s.n }}</b><small>{{ fd(s.s) }}</small></div></div><small>Natações por semana, de domingo a sábado. Verde: bateu {{ cfg.nat }}.</small></section></template>
      </div>
    </template>

    <template v-else>
      <section class="f3-card"><span class="tj-et">{{ hoje.slice(0, 4) }} EM TREINOS</span><div class="dx-ano tr-ano"><i v-for="(d, i) in grade" :key="i" :class="d.st" :title="d.d || ''"></i></div>
        <div class="rl-leg"><span><i style="background:#4AA8F0"></i>natação</span><span><i style="background:#8FC27A"></i>outros treinos</span></div></section>
      <section class="f3-card"><span class="tj-et">MINUTOS POR SEMANA (DOM A SÁB)</span>
        <div class="es5-barras tr-barras"><div v-for="s in semanas" :key="s.s"><span><i :style="{ height: Math.max(3, s.min / maxSem * 100) + '%' }" :class="{ vazio: !s.min }"></i></span><small>{{ fd(s.s) }}</small></div></div>
        <small>Meta: {{ hm(META_SEM) }} por semana (recomendação da OMS).</small></section>
      <section class="f3-card"><span class="tj-et">TODOS OS TREINOS</span><p v-if="!hist.length">Nenhum treino ainda.</p>
        <button v-for="t in hist.slice(0, maisHist)" :key="t.id" class="tr-h" @click="editar(t)"><b>{{ TIPOS[t.tipo][0] }} {{ fd(t.data) }} · {{ t.nome || TIPOS[t.tipo][1] }}</b><small>{{ resumoDe(t) }}</small></button>
        <button v-if="hist.length > maisHist" class="fc-link" @click="maisHist += 20">ver mais</button></section>
    </template>

    <Modal v-if="ed" :titulo="(ed.id ? 'Editar · ' : 'Registrar · ') + TIPOS[ed.tipo][1]" @fechar="ed = null"><form class="rl-form tr-form" @submit.prevent="salvar">
      <fieldset><label class="campo"><span>Data</span><input v-model="ed.data" type="date" :max="hoje"></label>
        <label class="campo"><span>Duração</span><input v-model="ed.txt.minutos" name="minutos" autocomplete="off" placeholder="45 ou 1h05" :aria-invalid="!!(ed.txt.minutos && conf.erros.minutos)"><em v-if="ed.txt.minutos && conf.erros.minutos" class="rl-erro">{{ conf.erros.minutos }}</em></label>
        <label class="campo"><span>Esforço</span><select v-model="ed.intensidade"><option v-for="(n, k) in INTENS" :key="k" :value="k">{{ n }}</option></select></label></fieldset>
      <fieldset v-if="camposDe(ed.tipo).length"><legend>Galaxy Watch</legend><label v-for="[c, rot, u] in camposDe(ed.tipo)" :key="c" class="campo"><span>{{ rot }}</span><input v-model="ed.txt[c]" :name="c" :inputmode="u === 'r' ? 'text' : 'decimal'" :placeholder="u === 'r' ? '2:05' : ''" autocomplete="off" :aria-invalid="!!conf.erros[c]"><em v-if="conf.erros[c]" class="rl-erro">{{ conf.erros[c] }}</em></label></fieldset>
      <details v-if="ed.tipo === 'natacao'" :open="!!(ed.rel && ed.rel.est)"><summary>Por estilo (opcional)</summary>
        <div v-for="[k, n, cor] in ESTILOS" :key="k" class="tr-fe"><b :style="{ color: cor }">{{ n }}</b><input v-model="ed.txt[k + 'M']" inputmode="decimal" placeholder="metros" :aria-label="n + ', metros'"><input v-model="ed.txt[k + 'S']" inputmode="decimal" placeholder="SWOLF" :aria-label="n + ', SWOLF'"><em v-if="conf.erros[k + 'M'] || conf.erros[k + 'S']" class="rl-erro">{{ conf.erros[k + 'M'] || conf.erros[k + 'S'] }}</em></div></details>
      <label class="campo"><span>Observação (opcional)</span><input v-model="ed.obs"></label>
      <small class="suave">Só a duração é obrigatória. Campo vazio fica sem registro.</small>
      <div class="acoes"><button v-if="ed.id" type="button" class="btn perigo" @click="apagar">Excluir</button><span class="espaco"></span><button type="button" class="btn" @click="ed = null">Cancelar</button><button class="btn primario">Salvar</button></div></form></Modal>
    <Modal v-if="meta" titulo="Meta e piscina" @fechar="meta = null"><form class="rl-form" @submit.prevent="salvarMeta"><fieldset><label class="campo"><span>Natações por semana</span><input v-model="meta.nat" inputmode="numeric"></label><label class="campo"><span>Tamanho da piscina (m)</span><input v-model="meta.piscina" inputmode="decimal"></label></fieldset>
      <div class="acoes"><span class="espaco"></span><button type="button" class="btn" @click="meta = null">Cancelar</button><button class="btn primario">Salvar</button></div></form></Modal>
  </div>`
};
