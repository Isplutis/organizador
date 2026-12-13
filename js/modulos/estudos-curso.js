// Estudos > curso (Pós ou curso livre): cronômetro, plano anti-acúmulo e disciplinas.
import { reactive, ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { hojeStr, pd, somaDias } from '../servicos/rotina-servico.js';
import * as E from '../servicos/estudos-servico.js';

// Editor de curso (nome, prazo, nº de disciplinas, link do certificado) — usado na lista e dentro do curso
export const EditarCurso = {
  components: { Modal },
  props: { curso: Object },
  emits: ['fechar', 'excluido'],
  setup(props, { emit }) {
    const v = reactive({ nome: props.curso.nome, prazo: props.curso.prazoConteudo || '', total: props.curso.totalDisciplinas || '', cert: props.curso.certificado || '' });
    async function salvar() { if (!v.nome.trim()) return avisar('Informe o nome'); await E.salvarCurso({ id: props.curso.id, nome: v.nome, prazoConteudo: v.prazo || null, totalDisciplinas: v.total || null, certificado: v.cert }); avisar('Curso atualizado'); emit('fechar'); }
    async function excluir() { if (!(await confirmar({ titulo: `Excluir o curso “${props.curso.nome}”?`, texto: 'Disciplinas, aulas e sessões dele saem da lista.', ok: 'Excluir', perigo: true }))) return; await E.excluirCurso(props.curso.id); emit('excluido'); }
    return { v, salvar, excluir };
  },
  template: `
  <Modal titulo="Editar curso" @fechar="$emit('fechar')">
    <label class="campo">Nome <input v-model="v.nome"></label>
    <div class="grade-2"><label class="campo">Prazo (opcional) <input type="date" v-model="v.prazo"></label><label class="campo">Nº de disciplinas <input v-model="v.total" inputmode="numeric" placeholder="opcional"></label></div>
    <label class="campo">Link do certificado <input v-model="v.cert" inputmode="url" placeholder="quando concluir"></label>
    <p class="dica ajuda">Com prazo, o app calcula a meta semanal só pelo necessário para terminar a tempo.</p>
    <div class="acoes"><button class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
  </Modal>`
};

const fmtMes = (s) => pd(s).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');

export default {
  components: { Modal, EditarCurso },
  props: { cursoId: String, voltar: Boolean },
  setup(props) {
    const est = inject('est');
    const c = computed(() => est.calcDe(props.cursoId));
    const rodando = computed(() => !!est.cron.value.inicio);
    const cronTxt = computed(() => { const s = est.cronSeg.value; return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, '0')).join(':'); });
    const discCron = computed(() => c.value?.discs.find((d) => d.id === (est.cron.value.disciplinaId || c.value?.atual?.id)));
    const cronDeOutro = computed(() => est.cron.value.disciplinaId && !c.value?.discs.some((d) => d.id === est.cron.value.disciplinaId));

    function play() {
      if (cronDeOutro.value) return avisar('O cronômetro está rodando em outro curso');
      if (!c.value?.atual) return avisar('Cadastre uma disciplina primeiro');
      est.cron.value = rodando.value ? E.pausarCron() : E.iniciarCron(c.value.atual.id);
    }
    async function encerrar() {
      const min = await E.encerrarCron(props.cursoId);
      est.cron.value = E.lerCron();
      avisar(min >= 1 ? `Sessão salva: ${E.hm(min)}` : 'Sessão menor que 1 minuto não foi salva');
    }
    // Lançamento manual de tempo
    const lan = reactive({ aberto: false, data: hojeStr(), dur: '', disc: '' });
    const abrirLan = () => Object.assign(lan, { aberto: true, data: hojeStr(), dur: '', disc: c.value?.atual?.id || '' });
    async function salvarLan() {
      const min = E.lerDuracao(lan.dur);
      if (!(min > 0)) return avisar('Duração inválida (ex.: 40, 1h20)');
      if (!lan.disc) return avisar('Escolha a disciplina');
      if (lan.data > hojeStr()) return avisar('Data no futuro');
      await E.lancarTempo({ cursoId: props.cursoId, disciplinaId: lan.disc, data: lan.data, minutos: min });
      lan.aberto = false; avisar(`Lançado: ${E.hm(min)}`);
    }
    // Nova disciplina
    const nd = reactive({ aberto: false, nome: '' });
    async function salvarNd() {
      if (!nd.nome.trim()) return avisar('Informe o nome');
      await E.salvarDisciplina({ cursoId: props.cursoId, nome: nd.nome }); nd.aberto = false;
    }
    const statusTxt = computed(() => { const p = c.value?.plano; if (!p) return ''; if (p.status === 'em-dia') return 'Em dia'; if (p.status === 'pouco') return 'Um pouco atrás'; const w = c.value.semanasAtraso; return w >= 1 ? `≈ ${w} semana${w > 1 ? 's' : ''} atrás` : 'Atrás do ritmo'; });
    // Semana (Dom–Sáb): barras por dia
    const SIG = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    const semana = computed(() => { const x = c.value; if (!x) return []; const max = Math.max(x.metaDia * 1.25, ...x.semana.map((d) => d.min), 1); return x.semana.map((d, i) => ({ ...d, s: SIG[i], h: Math.round(d.min / max * 100), ok: d.min >= x.metaDia, tip: `${pd(d.d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit' })}: ${E.hm(d.min)}` })); });
    const linhaMeta = computed(() => { const x = c.value; if (!x) return 0; const max = Math.max(x.metaDia * 1.25, ...x.semana.map((d) => d.min), 1); return Math.round(x.metaDia / max * 100); });
    const anelP = computed(() => (c.value && c.value.metaDia > 0 ? Math.min(100, Math.round(c.value.hojeMin / c.value.metaDia * 100)) : 0));
    const edC = ref(false);
    const verPend = ref(false);
    // Sessões
    const verTodas = ref(false);
    const sessoes = computed(() => (c.value ? (verTodas.value ? c.value.sessoesLista : c.value.sessoesLista.slice(0, 5)) : []));
    const es = reactive({ alvo: null, data: '', dur: '', disc: '' });
    const abrirSes = (x) => Object.assign(es, { alvo: x, data: x.data, dur: E.hm(x.minutos).replace(' min', ''), disc: x.disciplinaId });
    async function salvarSes() {
      const min = E.lerDuracao(es.dur);
      if (!(min > 0)) return avisar('Duração inválida (ex.: 40, 1h20)');
      if (es.data > hojeStr()) return avisar('Data no futuro');
      await E.editarSessao(es.alvo.id, { data: es.data, minutos: Math.round(min), disciplinaId: es.disc }); es.alvo = null; avisar('Sessão atualizada');
    }
    async function excluirSes() {
      if (!(await confirmar({ titulo: 'Excluir esta sessão?', texto: `${E.hm(es.alvo.minutos)} em ${es.alvo.data.split('-').reverse().join('/')}. O tempo sai do total e da meta do dia.`, ok: 'Excluir', perigo: true }))) return;
      await E.excluirSessao(es.alvo.id); es.alvo = null; avisar('Sessão excluída');
    }
    const fmtData = (d) => pd(d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
    const abrirProxima = () => { const p = c.value?.proxima; if (p) { sessionStorage.setItem('discAbrirUni', p.unidade.id); est.abrir({ cursoId: props.cursoId, disciplinaId: c.value.atual.id }); } };
    const placeholders = computed(() => { const x = c.value; if (!x) return []; const n = Math.max(0, x.totalDisc - x.discs.length); return Array.from({ length: n }, (_, i) => x.discs.length + i + 1); });
    return { edC, semana, linhaMeta, anelP, verPend, verTodas, sessoes, es, abrirSes, salvarSes, excluirSes, fmtData, abrirProxima, est, c, rodando, cronTxt, discCron, play, encerrar, lan, abrirLan, salvarLan, nd, salvarNd, statusTxt, placeholders, hm: E.hm, fmtMes, ontem: somaDias(hojeStr(), -1), hoje: hojeStr() };
  },
  template: `
  <div v-if="c" class="estpos">
    <div v-if="voltar" class="entre pos-volta"><button class="btn-voltar" @click="est.voltar()">‹ Cursos</button><b class="cresce curto-txt" style="text-align:right">{{ c.curso.nome }}</b><button class="btn-icone" aria-label="Editar curso" @click="edC=true">⋯</button></div>
    <div class="pos-esq pilha">
      <div class="pos-hoje">
        <div class="anel" :style="{ '--p': anelP }"><div><b class="num">{{ hm(c.hojeMin) }}</b><small>{{ c.metaDia > 0 ? 'de ' + hm(c.metaDia) : 'hoje' }}</small></div></div>
        <div class="pos-cron">
          <small class="suave pos-disc">{{ discCron ? discCron.ordem + '. ' + discCron.nome : 'sem disciplina' }}</small>
          <div class="cron">{{ cronTxt }}</div>
          <div class="pos-cron-acoes">
            <button class="pos-play" :class="{ rodando }" @click="play" :aria-label="rodando ? 'Pausar' : 'Iniciar'">{{ rodando ? '❚❚' : '▶' }}</button>
            <button class="btn" :disabled="!est.cronSeg.value" @click="encerrar">Encerrar sessão</button>
          </div>
        </div>
      </div>
      <div class="entre pos-sub"><span class="dica">Hoje{{ c.curso.id==='pos-puc' ? ' · completa “Estudar a Pós” ao bater a meta' : '' }}</span><button class="btn-link" @click="abrirLan">+ lançar tempo</button></div>

      <button v-if="c.proxima" class="pos-continuar" @click="abrirProxima">
        <span class="pos-cont-ico">▶</span>
        <span class="cresce"><small>Continuar</small><b>{{ c.proxima.unidade.nome }} · {{ c.proxima.aula.nome || 'Aula ' + c.proxima.idx }}</b><small class="suave">{{ c.atual.ordem }}. {{ c.atual.nome }}</small></span>
        <span class="suave">›</span>
      </button>

      <div class="caixa pilha pos-semana">
        <div class="entre"><b>Esta semana</b><small class="suave">Dom–Sáb</small></div>
        <div class="pos-barras">
          <i v-if="c.metaDia > 0" class="pos-meta" :style="{ bottom: linhaMeta + '%' }"></i>
          <div v-for="d in semana" :key="d.d" class="pos-dia" :class="{ hoje: d.hoje, fut: d.fut, ok: d.ok }" :data-tip="d.tip">
            <span class="pos-col"><i :style="{ height: d.h + '%' }"></i></span><small>{{ d.s }}</small>
          </div>
        </div>
        <div class="entre"><span class="suave">{{ hm(c.semMin) }}{{ c.metaDia > 0 ? ' de ' + hm(c.plano ? c.plano.metaSem : c.metaDia * 5) : ' na semana' }}</span><span class="suave">{{ c.metaDia > 0 ? c.diasSem + ' de 5 dias com a meta do dia (' + hm(c.metaDia) + ')' : 'sem prazo, sem meta' }}</span></div>
      </div>

      <template v-if="c.sessoesLista.length">
        <h2 class="rotulo">Sessões de estudo</h2>
        <button v-for="x in sessoes" :key="x.id" class="pos-ses" @click="abrirSes(x)">
          <span class="pos-ses-d">{{ fmtData(x.data) }}</span><span class="cresce suave curto-txt">{{ x.disc ? x.disc.ordem + '. ' + x.disc.nome : '—' }}</span><b class="num">{{ hm(x.minutos) }}</b><span class="suave">✎</span>
        </button>
        <button v-if="c.sessoesLista.length > 5" class="btn-link" @click="verTodas=!verTodas">{{ verTodas ? 'Mostrar menos' : 'Ver todas (' + c.sessoesLista.length + ')' }}</button>
      </template>
    </div>

    <div class="pos-dir pilha">
      <div v-if="c.plano" class="caixa pilha pos-plano">
        <div class="entre"><b>Plano até {{ fmtMes(c.curso.prazoConteudo) }}</b><span class="status-plano" :class="c.plano.status">{{ statusTxt }}</span></div>
        <div class="pos-dupla">
          <div><div class="entre"><small>Conteúdo feito</small><b class="num">{{ c.plano.pctConteudo }}%</b></div><span class="pos-bar pb-c"><i :style="{ width: c.plano.pctConteudo + '%' }"></i></span></div>
          <div><div class="entre"><small>Tempo do curso passado</small><b class="num">{{ c.plano.pctTempo }}%</b></div><span class="pos-bar pb-t"><i :style="{ width: c.plano.pctTempo + '%' }"></i></span></div>
        </div>
        <div class="tabela-p">
          <div class="entre"><span class="suave">Para acompanhar o prazo</span><b>{{ c.plano.ritmo }} aulas/semana</b></div>
          <div class="entre"><span class="suave">Meta desta semana</span><b>{{ hm(c.plano.metaSem) }} · {{ hm(c.plano.metaDia) }} por dia</b></div>
          <div class="entre"><span class="suave">Horas de estudo feitas</span><b>{{ hm(c.plano.feitasMin) }}<small class="suave"> · {{ hm(c.plano.aulasMin) }} de aulas</small></b></div>
          <div class="entre"><span class="suave">Horas que faltam (estimado)</span><b>≈ {{ hm(c.plano.horasRestMin) }}<small class="suave"> · total ≈ {{ hm(c.plano.feitasMin + c.plano.horasRestMin) }}</small></b></div>
          <div class="entre"><span class="suave">Aulas feitas</span><b>{{ c.tot.feitas }} de {{ c.plano.totalEst }}{{ c.plano.estimado ? ' (estimado)' : '' }}</b></div>
          <div class="entre"><span class="suave">Seu ritmo</span><b>{{ c.confiavel ? 'você leva ' + c.fator.toFixed(1).replace('.', ',') + '× o tempo da aula' : 'calculado após 5 aulas' }}</b></div>
        </div>
        <p class="dica">{{ c.curso.id==='pos-puc' ? 'A meta é o maior entre 5h e o necessário para o prazo (' + hm(c.plano.necessario) + '/semana).' : 'A meta é o necessário para terminar no prazo.' }} Estudando menos, ela sobe nas próximas semanas.</p>
      </div>

      <div class="entre"><h2 class="rotulo">Disciplinas · mínimo {{ c.curso.notaMin || 60 }}%</h2><button class="btn" @click="nd.aberto=true; nd.nome=''">+ Disciplina</button></div>
      <button v-for="(d, i) in c.discs" :key="d.id" class="cartao-disc" :class="{ atual: c.atual && d.id===c.atual.id, completa: d.completa }" @click="est.abrir({ cursoId, disciplinaId: d.id })">
        <div class="entre"><strong>{{ d.ordem }}. {{ d.nome }}</strong><b>{{ d.pct }}%</b></div>
        <span class="barra"><i :style="{ width: d.pct + '%' }"></i></span>
        <div class="entre"><small class="suave">{{ d.feitas }}/{{ d.total }} aulas · {{ hm(d.feitasMin) }} de {{ d.estAprox ? '≈ ' : '' }}{{ hm(d.estTotalMin) }} · nota {{ d.nota.maximo ? d.nota.pct + '%' : '—' }} · {{ d.situacao }}</small><small class="suave" v-if="c.plano">alvo {{ fmtMes(c.plano.alvos[i]) }}</small></div>
      </button>
      <template v-if="placeholders.length">
        <button class="pos-pend" @click="verPend=!verPend" :aria-expanded="verPend"><span class="cresce">{{ placeholders.length }} a cadastrar<template v-if="c.plano"> · até {{ fmtMes(c.plano.alvos[c.plano.alvos.length - 1]) }}</template></span><span>{{ verPend ? '▴' : '▾' }}</span></button>
        <template v-if="verPend">
          <div v-for="n in placeholders" :key="'p' + n" class="cartao-disc vazio-d">
            <div class="entre"><span class="suave">{{ n }}. Disciplina a cadastrar</span><small class="suave" v-if="c.plano">alvo {{ fmtMes(c.plano.alvos[n - 1]) }}</small></div>
          </div>
        </template>
      </template>
    </div>

    <EditarCurso v-if="edC" :curso="c.curso" @fechar="edC=false" @excluido="edC=false; est.voltar()"></EditarCurso>
    <Modal v-if="lan.aberto" titulo="Lançar tempo de estudo" @fechar="lan.aberto=false">
      <div class="grade-2">
        <label class="campo">Data <input type="date" v-model="lan.data" :max="hoje"></label>
        <label class="campo">Duração <input v-model="lan.dur" placeholder="40 ou 1h20" autofocus></label>
      </div>
      <label class="campo">Disciplina <select v-model="lan.disc"><option v-for="d in c.discs" :key="d.id" :value="d.id">{{ d.ordem }}. {{ d.nome }}</option></select></label>
      <div class="acoes"><button class="btn" @click="lan.aberto=false">Cancelar</button><button class="btn primario" @click="salvarLan">Lançar</button></div>
    </Modal>
    <Modal v-if="es.alvo" titulo="Sessão de estudo" @fechar="es.alvo=null">
      <div class="grade-2">
        <label class="campo">Data <input type="date" v-model="es.data" :max="hoje"></label>
        <label class="campo">Duração <input v-model="es.dur" placeholder="40 ou 1h20"></label>
      </div>
      <label class="campo">Disciplina <select v-model="es.disc"><option v-for="d in c.discs" :key="d.id" :value="d.id">{{ d.ordem }}. {{ d.nome }}</option></select></label>
      <div class="acoes"><button class="btn perigo" @click="excluirSes">Excluir</button><span class="espaco"></span><button class="btn" @click="es.alvo=null">Cancelar</button><button class="btn primario" @click="salvarSes">Salvar</button></div>
    </Modal>
    <Modal v-if="nd.aberto" titulo="Nova disciplina" @fechar="nd.aberto=false">
      <label class="campo">Nome <input v-model="nd.nome" autofocus @keyup.enter="salvarNd"></label>
      <p class="dica">Ela entra como a disciplina {{ c.discs.length + 1 }}. Depois adicione unidades, seções e aulas.</p>
      <div class="acoes"><button class="btn" @click="nd.aberto=false">Cancelar</button><button class="btn primario" @click="salvarNd">Criar</button></div>
    </Modal>
  </div>
  <p v-else class="vazio">Carregando…</p>`
};
