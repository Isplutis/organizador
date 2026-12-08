// Evolução (Fase 5): painel de estudos — Hoje no estudo, semana (dom–sáb), métodos, sessão de foco, caderno com
// repetição espaçada e grade semanal. Fica acima do panorama de 2027 (estudos-2027.js).
import { ref, reactive, computed, inject, onMounted, onUnmounted, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import * as H from '../servicos/estudos-hub.js';
import * as R from '../servicos/rotina-servico.js';
import { calcProprio } from '../jogo/jogo-servico.js';
import { areaDe } from '../jogo/fontes.js';
import Ofensiva from './duo-ofensiva.js';

const hm = (m) => { m = Math.round(m || 0); return m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : m + ' min'; };
const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
const LET = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const fdia = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
const toMin = (h) => { const [a, b] = (h || '0:0').split(':').map(Number); return a * 60 + (b || 0); };

function bip() {
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* sem vibração */ }
  try { const C = new (window.AudioContext || window.webkitAudioContext)(), o = C.createOscillator(), g = C.createGain(); o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(C.destination); o.start(); o.stop(C.currentTime + 0.35); } catch { /* sem áudio */ }
}

export default {
  components: { Modal, Ofensiva },
  emits: ['ir', 'tela'],
  setup(_, { emit }) {
    const est = inject('est');
    const hoje = est.hoje.value || R.hojeStr();
    onMounted(() => H.garantirMateriais());
    const tarefas = vivo(() => db.eTarefas.toArray(), []);
    const notas = vivo(async () => (await db.eNotas.toArray()).filter((n) => !n.excluido), []);
    const desafios = vivo(() => db.eDesafio.toArray(), []);
    const focos = vivo(() => db.eFoco.toArray(), []);
    const duoMarc = vivo(() => db.marcacoes.where('atividadeId').anyOf('duolingo', 'r27-duo').toArray(), []);
    const metasAtivas = vivo(() => db.pMetas.filter((m) => !m.excluido && (m.estado || 'ativa') === 'ativa').count(), 0);

    // tela interna: '' (painel), 'metodos', 'iniciar', 'sessao', 'fim', 'caderno', 'pagina', 'revisao', 'grade'
    const tela = ref(sessionStorage.getItem('evoTela') || '');
    const ir = (t) => { tela.value = t; sessionStorage.setItem('evoTela', t); emit('tela', t); window.scrollTo(0, 0); };
    if ((tela.value === 'sessao' && !H.lerPomo()) || tela.value === 'revisao' || tela.value === 'fim') tela.value = ''; // o que não sobrevive a recarregar volta ao painel
    if (tela.value === 'pagina') tela.value = 'caderno';
    emit('tela', tela.value);

    // ---------- hoje no estudo ----------
    const pos = computed(() => est.calcDe('pos-puc'));
    const dev = computed(() => H.devidas(notas.value, hoje));
    const desSet = computed(() => H.diasDesafio(desafios.value));
    const desafioHoje = computed(() => desSet.value.has(hoje));
    const seqDes = computed(() => H.sequencia(desSet.value, hoje));
    const diaX = H.diaDeXadrez(hoje), idiomaHoje = diaX ? 'Xadrez' : 'Alemão'; // desafio só nos dias de xadrez do Duolingo
    const duoHoje = computed(() => duoMarc.value.some((m) => m.data === hoje && (m.valor === 'f' || m.valor === 'o')));
    const lista = computed(() => H.tarefasDoDia(tarefas.value, hoje));
    const nova = reactive({ aberto: false, t: '', trilha: 'pos' });
    async function addTarefa() { if (await H.salvarTarefa({ titulo: nova.t, trilha: nova.trilha })) { nova.t = ''; avisar('Tarefa de estudo criada'); } }
    async function tocarTarefa(t) { await H.alternarTarefa(t); if (!t.feita) avisar('✓ ' + t.titulo); }
    async function apagarTarefa(t) { if (await confirmar({ titulo: 'Excluir tarefa?', texto: t.titulo, ok: 'Excluir', perigo: true })) await H.excluirTarefa(t.id); }
    async function tocarDesafio() { await H.marcarDesafio(hoje, !desafioHoje.value); avisar(desafioHoje.value ? 'Desafio desmarcado' : '♟ Desafio diário resolvido'); }
    async function tocarDuo() { const E = await import('../servicos/estudos-servico.js'); await E.marcarDuo(hoje, !duoHoje.value); }

    // ---------- semana (domingo a sábado) ----------
    const semana = computed(() => {
      const dias = H.semanaDe(hoje), por = {};
      for (const s of est.dados.sessoes.value) if (!s.excluido && s.data >= dias[0] && s.data <= dias[6]) por[s.data] = (por[s.data] || 0) + s.minutos;
      for (const f of focos.value) if (!f.excluido && !f.cursoId && f.data >= dias[0] && f.data <= dias[6]) por[f.data] = (por[f.data] || 0) + f.minutos;
      const L = dias.map((d, i) => ({ d, l: LET[i], min: por[d] || 0, hoje: d === hoje, fut: d > hoje }));
      const total = L.reduce((a, x) => a + x.min, 0), max = Math.max(60, ...L.map((x) => x.min));
      const meta = Math.round(pos.value?.plano?.metaSem || 300), posMin = Math.round(pos.value?.semMin || 0);
      const restam = L.filter((x) => x.fut || x.hoje).length;
      return { L, total, max, meta, posMin, falta: Math.max(0, meta - posMin), restam };
    });

    // ---------- métodos ----------
    const sug = computed(() => H.sugerirMetodo({ revisoes: dev.value.length }));
    const aberto = ref('');
    // ---------- iniciar sessão ----------
    const alvos = computed(() => {
      const L = [];
      for (const c of est.dados.cursos.value.filter((x) => !x.excluido)) {
        const k = est.calcDe(c.id), d = k?.atual;
        if (d) L.push({ k: 'c:' + c.id, tipo: 'curso', cursoId: c.id, disciplinaId: d.id, trilha: c.id === 'pos-puc' ? 'pos' : 'curso', nome: (c.id === 'pos-puc' ? 'Pós' : c.nome) + ' · ' + (d.nome || 'disciplina atual') });
      }
      L.push({ k: 'alemao', tipo: 'livre', trilha: 'alemao', nome: 'Alemão' }, { k: 'xadrez', tipo: 'livre', trilha: 'xadrez', nome: 'Xadrez' }, { k: 'outro', tipo: 'livre', trilha: 'outro', nome: 'Outro estudo' });
      return L;
    });
    const cfg = reactive({ alvo: '', metodo: 'pomodoro', foco: 25, pausa: 5, ciclos: 4, longa: 15 });
    function prepararSessao(mid, foco, pausa) {
      const m = H.metodo(mid || sug.value.id);
      const pc = H.lerPomoCfg(); // tempos preferidos (iguais no estudo e no trabalho) valem para o Pomodoro
      Object.assign(cfg, { metodo: m.id, foco: foco || (m.id === 'pomodoro' ? pc.foco : m.foco), pausa: pausa || (m.id === 'pomodoro' ? pc.pausa : m.pausa), longa: pc.longa, ciclos: pc.ciclos, alvo: cfg.alvo || alvos.value[0]?.k || 'outro' });
      ir('iniciar');
    }
    const pomo = ref(H.lerPomo()), tick = ref(0);
    const timer = setInterval(async () => {
      tick.value++;
      if (pomo.value && !pomo.value.pausado) { const { p, mudou } = await H.avancarPomo(pomo.value); if (mudou) { pomo.value = p; bip(); avisar(p.fase === 'pausa' ? 'Pausa! Levante e beba água.' : p.fase === 'fim' ? 'Ciclos concluídos' : 'De volta ao foco'); } }
    }, 1000);
    onUnmounted(() => clearInterval(timer));
    onMounted(async () => { if (pomo.value) { const { p } = await H.avancarPomo(pomo.value); pomo.value = p; } });
    function comecar() {
      const a = alvos.value.find((x) => x.k === cfg.alvo) || alvos.value[alvos.value.length - 1];
      if (!(cfg.foco >= 1 && cfg.pausa >= 1)) return avisar('Informe os minutos de foco e de pausa');
      if (cfg.metodo === 'pomodoro') H.salvarPomoCfg(cfg);
      pomo.value = H.iniciarPomo({ alvo: a, metodoId: cfg.metodo, foco: +cfg.foco, pausa: +cfg.pausa, longa: +cfg.longa || null, ciclos: Math.max(1, +cfg.ciclos || 4) });
      ir('sessao');
    }
    const relogio = computed(() => {
      tick.value; const p = pomo.value; if (!p) return null;
      const tot = H.totalFase(p), r = p.fase === 'fim' ? 0 : H.restante(p);
      return { txt: mmss(r), off: 603 * (p.fase === 'fim' ? 0 : r / tot), fase: p.fase, ciclo: p.ciclo, ciclos: p.ciclos, pausado: p.pausado, alvo: p.alvo?.nome || '', metodo: H.metodo(p.metodoId).nome + ' ' + p.foco + ' + ' + p.pausa, ideias: p.ideias || [] };
    });
    const alternar = () => { pomo.value = pomo.value.pausado ? H.continuarPomo(pomo.value) : H.pausarPomo(pomo.value); };
    const pular = () => { pomo.value = H.pularPausa(pomo.value); };
    const ideia = ref('');
    function guardarIdeia() { const t = ideia.value.trim(); if (!t) return; pomo.value = H.guardarIdeia(pomo.value, t); ideia.value = ''; avisar('Guardado para depois'); }
    const fim = ref(null);
    async function encerrar() {
      fim.value = await H.encerrarPomo(pomo.value); pomo.value = null; ir('fim');
    }

    // ---------- caderno ----------
    const busca = ref('');
    const pags = computed(() => {
      const q = busca.value.trim().toLowerCase();
      return notas.value.filter((n) => !q || [n.titulo, n.frase, n.texto, ...(n.perguntas || []).map((p) => p.t)].join(' ').toLowerCase().includes(q))
        .sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm || '').localeCompare(a.criadoEm || ''));
    });
    const nomeCurso = (id) => (id === 'pos-puc' ? 'Pós' : est.dados.cursos.value.find((c) => c.id === id)?.nome || '');
    const ed = ref(null), novaPerg = ref('');
    function abrirPagina(n = null, base = {}) {
      ed.value = n ? JSON.parse(JSON.stringify(n)) : { data: hoje, cursoId: base.cursoId || '', disciplinaId: base.disciplinaId || '', aulaId: '', titulo: base.titulo || '', frase: '', texto: '', perguntas: [], metodo: base.metodo || '', minutos: base.minutos || 0 };
      novaPerg.value = ''; ir('pagina');
    }
    const discs = computed(() => est.dados.disciplinas.value.filter((d) => !d.excluido && d.cursoId === ed.value?.cursoId).sort((a, b) => (a.ordem || 0) - (b.ordem || 0)));
    const aulas = computed(() => {
      if (!ed.value?.disciplinaId) return [];
      const us = est.dados.unidades.value.filter((u) => !u.excluido && u.disciplinaId === ed.value.disciplinaId).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
      return us.flatMap((u) => est.dados.aulas.value.filter((a) => !a.excluido && a.unidadeId === u.id).sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
        .map((a) => ({ id: a.id, nome: `${u.nome || 'Unidade ' + u.ordem} · Aula ${a.ordem}${a.nome ? ' — ' + a.nome : ''}` })));
    });
    function escolherAula() { const a = aulas.value.find((x) => x.id === ed.value.aulaId); if (a && !ed.value.titulo) ed.value.titulo = a.nome.split(' — ')[1] || a.nome; }
    function addPerg() { const t = novaPerg.value.trim(); if (!t) return; ed.value.perguntas.push(H.novaPergunta(t, ed.value.data)); novaPerg.value = ''; }
    async function salvarPagina() {
      if (novaPerg.value.trim()) addPerg();
      if (!ed.value.titulo.trim() && !ed.value.frase.trim() && !ed.value.texto.trim()) return avisar('Escreva pelo menos o título ou uma linha');
      const novo = !ed.value.id;
      await H.salvarNota(ed.value); ed.value = null;
      avisar(novo ? 'Página salva · +2 Conhecimento no jogo (amanhã)' : 'Página atualizada'); ir('caderno');
    }
    async function apagarPagina() { if (await confirmar({ titulo: 'Excluir página?', texto: 'As perguntas dela deixam de voltar para revisão.', ok: 'Excluir', perigo: true })) { await H.excluirNota(ed.value.id); ed.value = null; ir('caderno'); } }

    // ---------- revisão (repetição espaçada) ----------
    const rev = reactive({ i: 0, ver: false, ok: 0, total: 0, fila: [] });
    if (sessionStorage.getItem('evoAbrir') === 'revisao') { sessionStorage.removeItem('evoAbrir'); const w = watch(dev, (L) => { if (L.length) { abrirRevisao(); setTimeout(() => w()); } }); }
    function abrirRevisao() { rev.fila = dev.value.map((x) => ({ notaId: x.nota.id, pid: x.p.id })); Object.assign(rev, { i: 0, ver: false, ok: 0, total: rev.fila.length }); ir('revisao'); }
    const cartao = computed(() => {
      const f = rev.fila[rev.i]; if (!f) return null;
      const n = notas.value.find((x) => x.id === f.notaId), p = n?.perguntas?.find((x) => x.id === f.pid);
      return n && p ? { n, p } : null;
    });
    async function responder(acertou) { const c = cartao.value; if (!c) return; await H.revisar(c.n.id, c.p.id, acertou, hoje); if (acertou) rev.ok++; rev.i++; rev.ver = false; }

    // ---------- grade semanal ----------
    const calc = calcProprio(hoje);
    const gIni = ref(R.inicioSemana(hoje));
    const G0 = 6, GP = 30;
    const grade = computed(() => {
      const c = calc.value; if (!c) return null;
      const dias = Array.from({ length: 7 }, (_, i) => R.somaDias(gIni.value, i)), tot = {}; let plan = 0, semHora = [];
      const cols = dias.map((d) => {
        let oc = []; try { oc = c.ocorrencias(d); } catch { /* sem dados */ }
        const bl = oc.filter((o) => !o.a.agua && areaDe(o) === 'foco').map((o) => {
          const tr = H.trilhaDe(o.a), dur = Math.max(15, +o.a.duracao || (o.a.noite === 'estudo' ? 60 : 30));
          tot[tr] = (tot[tr] || 0) + dur; plan += dur;
          if (!o.hora) { semHora.push({ d, nome: o.a.nome }); return null; }
          const ini = toMin(o.hora);
          return { id: o.id, nome: o.a.nome, cor: H.TRILHAS[tr].cor, top: Math.max(0, (ini / 60 - G0) * GP), h: Math.max(14, dur / 60 * GP - 2), feito: c.feito(c.status(o, d)) };
        }).filter(Boolean);
        return { d, l: LET[new Date(d + 'T12:00').getDay()], n: +d.slice(8, 10), hoje: d === hoje, bl };
      });
      const sem = Object.entries(tot).map(([k, m]) => ({ k, nome: H.TRILHAS[k].nome, cor: H.TRILHAS[k].cor, m }));
      return { cols, sem, plan, semHora, titulo: `${fdia(dias[0])} a ${fdia(dias[6])}` };
    });
    const horasG = Array.from({ length: 9 }, (_, i) => G0 + i * 2);
    const bloco = reactive({ aberto: false, nome: '', trilha: 'pos', dias: [1, 2, 3, 4, 5], hora: '20:00', duracao: 60 });
    const togDia = (i) => { bloco.dias = bloco.dias.includes(i) ? bloco.dias.filter((x) => x !== i) : [...bloco.dias, i]; };
    async function criarBloco() {
      const nome = bloco.nome.trim() || ('Estudar ' + H.TRILHAS[bloco.trilha].nome);
      if (!bloco.dias.length) return avisar('Escolha pelo menos um dia');
      if (!/^\d{2}:\d{2}$/.test(bloco.hora)) return avisar('Informe o horário');
      await H.criarBloco({ ...bloco, nome }); bloco.aberto = false; avisar('Bloco criado · já aparece na Rotina');
    }

    const fragmentos = computed(() => notas.value.length % H.FRAG);
    return { POMO_ATALHOS: H.POMO_ATALHOS, diaX, idiomaHoje, tela, ir, hoje, dev, desafioHoje, seqDes, duoHoje, lista, nova, addTarefa, tocarTarefa, apagarTarefa, tocarDesafio, tocarDuo, semana, hm, sug, aberto, METODOS: H.METODOS, metodo: H.metodo,
      alvos, cfg, prepararSessao, comecar, pomo, relogio, alternar, pular, ideia, guardarIdeia, encerrar, fim, busca, pags, nomeCurso, ed, novaPerg, abrirPagina, discs, aulas, escolherAula, addPerg, salvarPagina, apagarPagina,
      rev, abrirRevisao, cartao, responder, grade, gIni, horasG, G0, GP, bloco, togDia, criarBloco, TRILHAS: H.TRILHAS, LET, fragmentos, FRAG: H.FRAG, metasAtivas, notas, fdia, cursos: computed(() => est.dados.cursos.value.filter((c) => !c.excluido)),
      mudarSemana: (n) => { gIni.value = R.somaDias(gIni.value, 7 * n); } };
  },
  template: `
  <div class="f3 es5">
    <!-- ================= painel ================= -->
    <template v-if="!tela">
      <button v-if="pomo" class="es5-ativa" @click="ir('sessao')"><span>⏱ Sessão em andamento · {{ relogio && relogio.alvo }}</span><b>{{ relogio && relogio.txt }}</b></button>
      <Ofensiva cor=""></Ofensiva>
      <section class="f3-card"><div class="f3-cab"><span class="tj-et">HOJE NO ESTUDO</span><button class="fc-link" @click="nova.aberto = !nova.aberto">+ tarefa</button></div>
        <div v-if="nova.aberto" class="es5-nova">
          <input v-model="nova.t" placeholder="Ex.: terminar a Unidade 3" aria-label="Nova tarefa de estudo" @keyup.enter="addTarefa">
          <select v-model="nova.trilha" aria-label="Trilha"><option v-for="(t, k) in TRILHAS" :key="k" :value="k">{{ t.nome }}</option></select>
          <button class="btn primario" @click="addTarefa">Adicionar</button></div>
        <button v-if="dev.length" class="es5-item" @click="abrirRevisao"><i class="es5-ck" style="--c:#8C9EF0"></i><span><b>Revisar {{ dev.length }} pergunta{{ dev.length > 1 ? 's' : '' }} do caderno</b><small>repetição espaçada · leva poucos minutos</small></span><em class="es5-tag" style="--c:#8C9EF0">REVISÃO</em></button>
        <div v-if="diaX || desafioHoje" class="es5-item"><button class="es5-ck" :class="{ ok: desafioHoje }" style="--c:#8FC27A" :aria-label="desafioHoje ? 'Desmarcar desafio' : 'Marcar desafio como resolvido'" @click="tocarDesafio">{{ desafioHoje ? '✓' : '' }}</button>
          <button class="es5-txt" @click="$emit('ir', 'xadrez')"><b :class="{ feito: desafioHoje }">Xadrez · Desafio diário</b><small>{{ seqDes }} dia{{ seqDes === 1 ? '' : 's' }} seguido{{ seqDes === 1 ? '' : 's' }}{{ desafioHoje ? '' : ' · até 23h59' }}</small></button><em class="es5-tag" style="--c:#8FC27A">FIXO</em></div>
        <div class="es5-item"><button class="es5-ck" :class="{ ok: duoHoje }" style="--c:#6FB3C8" :aria-label="duoHoje ? 'Desmarcar Duolingo' : 'Marcar Duolingo'" @click="tocarDuo">{{ duoHoje ? '✓' : '' }}</button>
          <button class="es5-txt" @click="$emit('ir', diaX ? 'xadrez' : 'alemao')"><b :class="{ feito: duoHoje }">{{ idiomaHoje }}</b><small>lição do dia</small></button></div>
        <div v-for="t in lista" :key="t.id" class="es5-item"><button class="es5-ck" :class="{ ok: t.feita }" :style="{ '--c': TRILHAS[t.trilha] ? TRILHAS[t.trilha].cor : '#8C9EF0' }" :aria-label="t.feita ? 'Desmarcar' : 'Concluir'" @click="tocarTarefa(t)">{{ t.feita ? '✓' : '' }}</button>
          <span class="es5-txt"><b :class="{ feito: t.feita }">{{ t.titulo }}</b><small>{{ (TRILHAS[t.trilha] || TRILHAS.outro).nome }}{{ t.data < hoje && !t.feita ? ' · desde ' + fdia(t.data) : '' }}</small></span>
          <button class="btn-icone" aria-label="Excluir tarefa" @click="apagarTarefa(t)">×</button></div>
        <div class="es5-bts"><button class="tj-btn" @click="prepararSessao()">▶ Começar sessão</button><button class="tj-btn2" @click="ir('metodos')">Métodos</button></div></section>
      <section class="f3-card"><div class="f3-cab"><span class="tj-et">ESTA SEMANA · DOM A SÁB</span><b class="es5-tot">{{ hm(semana.total) }}</b></div>
        <div class="es5-barras"><div v-for="x in semana.L" :key="x.d" :class="{ hoje: x.hoje }"><span><i :style="{ height: Math.max(3, x.min / semana.max * 100) + '%' }" :class="{ vazio: !x.min }"></i></span><small>{{ x.l }}</small></div></div>
        <small>Pós: <b>{{ hm(semana.posMin) }}</b> de {{ hm(semana.meta) }}<template v-if="semana.falta"> · faltam {{ hm(semana.falta) }} em {{ semana.restam }} dia{{ semana.restam === 1 ? '' : 's' }}</template><template v-else> · meta da semana batida ✓</template></small></section>
      <div class="es5-atalhos">
        <button @click="ir('grade')"><b>🗓 Grade</b><small>semana de estudos</small></button>
        <button @click="ir('caderno')"><b>📓 Caderno</b><small>{{ notas.length }} página{{ notas.length === 1 ? '' : 's' }}</small></button>
        <button @click="$emit('ir', 'metas')"><b>🎯 Metas</b><small>{{ metasAtivas }} ativa{{ metasAtivas === 1 ? '' : 's' }}</small></button></div>
      <section class="f3-card f3-jogo"><span class="tj-et">NO JOGO</span><small>Estudar alimenta o pilar Foco e rende Conhecimento. Cada página do caderno decifra um fragmento do <b>Arquivo do Farol</b> ({{ fragmentos }} de {{ FRAG }}): a cada {{ FRAG }} páginas, um baú. O desafio diário de xadrez (nos dias de Xadrez do Duolingo) vale um baú a cada 7 dias de xadrez seguidos.</small></section>
    </template>

    <!-- ================= métodos ================= -->
    <template v-else-if="tela === 'metodos'">
      <button class="fc-link es5-volta" @click="ir('')">‹ Evolução</button>
      <section class="f3-card"><span class="tj-et">SUGESTÃO DO FAROL</span><p><b>{{ metodo(sug.id).nome }} {{ sug.foco }} + {{ sug.pausa }}</b> — {{ sug.motivo }}.</p>
        <button class="tj-btn" @click="prepararSessao(sug.id, sug.foco, sug.pausa)">▶ {{ metodo(sug.id).nome }} {{ sug.foco }} + {{ sug.pausa }}</button></section>
      <section v-for="m in METODOS" :key="m.id" class="f3-card es5-met" :style="{ '--c': m.cor }">
        <button class="es5-met-cab" :aria-expanded="aberto === m.id" @click="aberto = aberto === m.id ? '' : m.id"><b>{{ m.ico }} {{ m.nome }}</b><em v-if="m.id === sug.id" class="es5-tag" :style="{ '--c': m.cor }">sugerido</em></button>
        <p>{{ m.resumo }}</p><small class="es5-quando">{{ m.quando }}</small>
        <template v-if="aberto === m.id"><ol class="es5-passos"><li v-for="p in m.passos" :key="p">{{ p }}</li></ol>
          <button class="tj-btn2" @click="prepararSessao(m.id)">Começar com {{ m.nome }}</button></template></section>
      <p class="dica">O método fica salvo em cada sessão, para você ver com qual rende mais.</p>
    </template>

    <!-- ================= iniciar ================= -->
    <template v-else-if="tela === 'iniciar'">
      <button class="fc-link es5-volta" @click="ir('')">‹ Evolução</button>
      <section class="f3-card"><span class="tj-et">NOVA SESSÃO</span>
        <label class="campo">O que vai estudar<select v-model="cfg.alvo"><option v-for="a in alvos" :key="a.k" :value="a.k">{{ a.nome }}</option></select></label>
        <label class="campo">Método<select v-model="cfg.metodo" @change="cfg.foco = metodo(cfg.metodo).foco; cfg.pausa = metodo(cfg.metodo).pausa"><option v-for="m in METODOS" :key="m.id" :value="m.id">{{ m.nome }}</option></select></label>
        <div class="es5-3"><label class="campo">Foco (min)<input v-model.number="cfg.foco" type="number" min="1" inputmode="numeric"></label><label class="campo">Pausa (min)<input v-model.number="cfg.pausa" type="number" min="1" inputmode="numeric"></label><label class="campo">Ciclos<input v-model.number="cfg.ciclos" type="number" min="1" max="8" inputmode="numeric"></label></div>
        <div class="es5-3"><label class="campo">Pausa longa (min)<input v-model.number="cfg.longa" type="number" min="1" inputmode="numeric"></label><div class="pomo-at"><button v-for="a in POMO_ATALHOS" :key="a[0]" type="button" class="chip" :class="{ ativo: cfg.foco === a[0] && cfg.pausa === a[1] }" @click="cfg.foco = a[0]; cfg.pausa = a[1]; cfg.longa = a[2]">{{ a[0] }}/{{ a[1] }}</button></div></div>
        <small>Cada bloco de foco entra na meta da semana{{ cfg.alvo.startsWith('c:') ? ' e na Rotina' : '' }}. A cada 4 ciclos a pausa é longa. Os tempos do Pomodoro ficam guardados e valem também no Trabalho.</small>
        <button class="tj-btn" @click="comecar">▶ Começar</button></section>
    </template>

    <!-- ================= sessão ================= -->
    <template v-else-if="tela === 'sessao' && relogio">
      <button class="fc-link es5-volta" @click="ir('')">‹ Evolução (a sessão continua)</button>
      <section class="f3-card es5-sessao"><span class="tj-et">{{ relogio.fase === 'fim' ? 'CICLOS CONCLUÍDOS' : (relogio.fase === 'foco' ? 'FOCO' : 'PAUSA') + ' · CICLO ' + relogio.ciclo + ' DE ' + relogio.ciclos }}</span>
        <div class="es5-anel"><svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="96" fill="none" stroke="rgba(236,230,220,.08)" stroke-width="12"/><circle cx="110" cy="110" r="96" fill="none" :stroke="relogio.fase === 'pausa' ? '#8FC27A' : '#8C9EF0'" stroke-width="12" stroke-linecap="round" stroke-dasharray="603" :stroke-dashoffset="relogio.off" transform="rotate(-90 110 110)"/></svg>
          <div><b role="timer" aria-live="off">{{ relogio.txt }}</b><small>{{ relogio.pausado && relogio.fase !== 'fim' ? 'pausado' : relogio.fase === 'pausa' ? 'pausa' : relogio.fase === 'fim' ? 'bom trabalho' : 'restando' }}</small></div></div>
        <b class="es5-alvo">{{ relogio.alvo }}</b><small>{{ relogio.metodo }}</small>
        <div class="es5-bts"><button v-if="relogio.fase !== 'fim'" class="tj-btn" @click="alternar">{{ relogio.pausado ? 'Continuar' : 'Pausar' }}</button><button v-if="relogio.fase === 'pausa'" class="tj-btn2" @click="pular">Pular pausa</button><button class="tj-btn2" @click="encerrar">Encerrar</button></div></section>
      <section class="f3-card"><span class="tj-et">ESTACIONAMENTO DE IDEIAS</span><small>Lembrou de algo no meio do foco? Anote e volte. Vira tarefa de estudo quando a sessão acabar.</small>
        <div class="es5-nova"><input v-model="ideia" placeholder="responder o e-mail do banco…" aria-label="Ideia para depois" @keyup.enter="guardarIdeia"><button class="btn" @click="guardarIdeia">Guardar</button></div>
        <small v-for="(x, i) in relogio.ideias" :key="i">• {{ x }}</small></section>
    </template>

    <!-- ================= fim da sessão ================= -->
    <template v-else-if="tela === 'fim'">
      <section class="f3-card"><span class="tj-et">SESSÃO ENCERRADA</span>
        <p v-if="fim"><b>{{ hm(fim.minutos) }}</b> de foco{{ fim.alvo ? ' em ' + fim.alvo.nome : '' }}.<template v-if="fim.ideias"> {{ fim.ideias }} ideia{{ fim.ideias > 1 ? 's viraram tarefas' : ' virou tarefa' }}.</template></p>
        <small>Agora escreva 3 linhas no caderno: o que aprendeu, em uma frase. Vale Conhecimento no jogo.</small>
        <div class="es5-bts"><button class="tj-btn" @click="abrirPagina(null, { cursoId: fim && fim.alvo && fim.alvo.cursoId, disciplinaId: fim && fim.alvo && fim.alvo.disciplinaId, metodo: fim && fim.metodoId, minutos: fim && fim.minutos })">📓 Escrever no caderno</button><button class="tj-btn2" @click="ir('')">Agora não</button></div></section>
    </template>

    <!-- ================= caderno ================= -->
    <template v-else-if="tela === 'caderno'">
      <button class="fc-link es5-volta" @click="ir('')">‹ Evolução</button>
      <div class="es5-nova"><input v-model="busca" type="search" placeholder="Buscar no caderno" aria-label="Buscar no caderno"><button class="tj-btn" @click="abrirPagina()">+ Página</button></div>
      <button v-if="dev.length" class="tj-btn2" @click="abrirRevisao">Revisar {{ dev.length }} pergunta{{ dev.length > 1 ? 's' : '' }} de hoje</button>
      <p v-if="!pags.length" class="dica">{{ busca ? 'Nada encontrado.' : 'Nenhuma página ainda. Depois de cada aula, escreva a ideia principal em uma frase e 2 ou 3 perguntas: elas voltam para revisão nos dias certos.' }}</p>
      <button v-for="n in pags" :key="n.id" class="f3-card es5-pag" @click="abrirPagina(n)">
        <span class="f3-cab"><small class="tj-et">{{ nomeCurso(n.cursoId) || 'CADERNO' }}</small><small>{{ fdia(n.data) }}</small></span>
        <b>{{ n.titulo }}</b><span v-if="n.frase">{{ n.frase }}</span><small v-if="n.perguntas && n.perguntas.length">{{ n.perguntas.length }} pergunta{{ n.perguntas.length > 1 ? 's' : '' }}</small></button>
    </template>

    <!-- ================= página ================= -->
    <template v-else-if="tela === 'pagina' && ed">
      <button class="fc-link es5-volta" @click="ed = null; ir('caderno')">‹ Caderno</button>
      <section class="f3-card"><span class="tj-et">{{ ed.id ? 'EDITAR PÁGINA' : 'NOVA PÁGINA' }}</span>
        <div class="es5-3"><label class="campo">Curso<select v-model="ed.cursoId" @change="ed.disciplinaId = ''; ed.aulaId = ''"><option value="">— nenhum —</option><option v-for="c in cursos" :key="c.id" :value="c.id">{{ nomeCurso(c.id) }}</option></select></label>
          <label class="campo">Data<input v-model="ed.data" type="date" :max="hoje"></label></div>
        <label v-if="discs.length" class="campo">Disciplina<select v-model="ed.disciplinaId" @change="ed.aulaId = ''"><option value="">—</option><option v-for="d in discs" :key="d.id" :value="d.id">{{ d.nome }}</option></select></label>
        <label v-if="aulas.length" class="campo">Aula<select v-model="ed.aulaId" @change="escolherAula"><option value="">—</option><option v-for="a in aulas" :key="a.id" :value="a.id">{{ a.nome }}</option></select></label>
        <label class="campo">Título<input v-model="ed.titulo" placeholder="Ex.: Indicadores de desempenho"></label>
        <label class="campo">Em uma frase (Feynman)<textarea v-model="ed.frase" rows="2" placeholder="Explique como se fosse para a Lavinia"></textarea></label>
        <label class="campo">Anotações<textarea v-model="ed.texto" rows="6"></textarea></label></section>
      <section class="f3-card"><span class="tj-et">PERGUNTAS PARA REVISAR</span>
        <div v-for="(p, i) in ed.perguntas" :key="p.id" class="es5-perg"><input v-model="p.t" :aria-label="'Pergunta ' + (i + 1)"><small>{{ p.prox ? 'volta em ' + fdia(p.prox) : 'aprendida' }}</small><button class="btn-icone" aria-label="Remover pergunta" @click="ed.perguntas.splice(i, 1)">×</button></div>
        <div class="es5-nova"><input v-model="novaPerg" placeholder="Ex.: O que diferencia um KPI de uma métrica?" aria-label="Nova pergunta" @keyup.enter="addPerg"><button class="btn" @click="addPerg">+</button></div>
        <small>Voltam como "Revisar" em Hoje no estudo nos dias 1, 3, 7, 14 e 30. Errou? Recomeça do dia 1.</small></section>
      <div class="es5-bts"><button class="tj-btn" @click="salvarPagina">Salvar página</button><button v-if="ed.id" class="tj-btn2 neg" @click="apagarPagina">Excluir</button></div>
    </template>

    <!-- ================= revisão ================= -->
    <template v-else-if="tela === 'revisao'">
      <button class="fc-link es5-volta" @click="ir('')">‹ Evolução</button>
      <section v-if="cartao" class="f3-card es5-rev"><span class="tj-et">PERGUNTA {{ rev.i + 1 }} DE {{ rev.total }} · {{ cartao.n.titulo }}</span>
        <p class="es5-q">{{ cartao.p.t }}</p>
        <button v-if="!rev.ver" class="tj-btn2" @click="rev.ver = true">Responda de cabeça e toque para conferir</button>
        <template v-else><div class="es5-resp"><small v-if="cartao.n.frase" class="tj-et">EM UMA FRASE</small><span v-if="cartao.n.frase">{{ cartao.n.frase }}</span><small class="tj-et">ANOTAÇÕES</small><span class="es5-pre">{{ cartao.n.texto || '(sem anotações)' }}</span></div>
          <div class="es5-bts"><button class="tj-btn2 neg" @click="responder(false)">Errei</button><button class="tj-btn" @click="responder(true)">Acertei</button></div></template></section>
      <section v-else class="f3-card"><span class="tj-et">REVISÃO CONCLUÍDA</span><p>{{ rev.ok }} de {{ rev.total }} certas. As que você errou voltam amanhã.</p><button class="tj-btn" @click="ir('')">Voltar</button></section>
    </template>

    <!-- ================= grade ================= -->
    <template v-else-if="tela === 'grade'">
      <button class="fc-link es5-volta" @click="ir('')">‹ Evolução</button>
      <div class="es5-nav"><button class="btn-icone" aria-label="Semana anterior" @click="mudarSemana(-1)">‹</button><b>{{ grade ? grade.titulo : '' }}</b><button class="btn-icone" aria-label="Próxima semana" @click="mudarSemana(1)">›</button></div>
      <section v-if="grade" class="f3-card es5-grade">
        <div class="es5-gcab"><span></span><b v-for="c in grade.cols" :key="c.d" :class="{ hoje: c.hoje }">{{ c.l }}<br>{{ c.n }}</b></div>
        <div class="es5-gcorpo" :style="{ height: (24 - G0) * GP + 'px' }">
          <span v-for="h in horasG" :key="h" class="es5-gh" :style="{ top: (h - G0) * GP + 'px' }">{{ String(h).padStart(2, '0') }}</span>
          <div class="es5-gcols"><div v-for="c in grade.cols" :key="c.d" class="es5-gcol"><div v-for="b in c.bl" :key="b.id" class="es5-gb" :class="{ feito: b.feito }" :style="{ top: b.top + 'px', height: b.h + 'px', '--c': b.cor }" :title="b.nome">{{ b.nome }}</div></div></div></div>
        <small v-if="!grade.plan">Nenhum bloco de estudo com horário nesta semana. Crie um abaixo.</small></section>
      <div v-if="grade && grade.sem.length" class="es5-leg"><span v-for="t in grade.sem" :key="t.k" class="es5-tag" :style="{ '--c': t.cor }">{{ t.nome }} {{ hm(t.m) }}</span></div>
      <section v-if="grade" class="f3-card"><span class="tj-et">PLANEJADO × META</span><small>Planejado <b>{{ hm(grade.plan) }}</b> na semana · meta da Pós {{ hm(semana.meta) }}. Blocos de estudo são atividades da Rotina com horário: aparecem na grade do Dia e contam no jogo (Foco).</small>
        <small v-if="grade.semHora.length">Sem horário: {{ grade.semHora.map((x) => x.nome).filter((v, i, a) => a.indexOf(v) === i).join(', ') }}.</small>
        <button class="tj-btn" @click="bloco.aberto = true">+ Bloco de estudo</button></section>
      <Modal v-if="bloco.aberto" titulo="Novo bloco de estudo" @fechar="bloco.aberto = false">
        <label class="campo">Trilha<select v-model="bloco.trilha"><option v-for="(t, k) in TRILHAS" :key="k" :value="k">{{ t.nome }}</option></select></label>
        <label class="campo">Nome (opcional)<input v-model="bloco.nome" :placeholder="'Estudar ' + TRILHAS[bloco.trilha].nome"></label>
        <div class="campo">Dias<div class="es5-dias"><button v-for="(l, i) in LET" :key="i" :class="{ ativo: bloco.dias.includes(i) }" :aria-pressed="bloco.dias.includes(i)" @click="togDia(i)">{{ l }}</button></div></div>
        <div class="es5-3"><label class="campo">Horário<input v-model="bloco.hora" type="time"></label><label class="campo">Duração (min)<input v-model.number="bloco.duracao" type="number" min="10" step="5" inputmode="numeric"></label></div>
        <p class="dica">Vira uma atividade da Rotina. Para editar ou desativar depois, use a Rotina.</p>
        <div class="acoes"><span class="espaco"></span><button class="btn" @click="bloco.aberto = false">Cancelar</button><button class="btn primario" @click="criarBloco">Criar</button></div>
      </Modal>
    </template>
  </div>`
};
