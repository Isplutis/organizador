// Módulo Estudos: abas Pós | Duolingo | Cursos. Carrega os dados e o cronômetro.
import { ref, computed, provide, watch, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as E from '../servicos/estudos-servico.js';
import Curso from './estudos-curso.js';
import Disciplina from './estudos-disciplina.js';
import Alemao from './duo-alemao.js';
import Xadrez from './xadrez.js';
import Cursos from './estudos-cursos.js';
import Metas from './estudos-metas.js';
import Leituras from './estudos-leituras.js';
import { icone } from '../icones.js';

export default {
  components: { Curso, Disciplina, Alemao, Xadrez, Cursos, Metas, Leituras },
  props: { fixa: { type: String, default: '' }, duoFoco: { type: String, default: '' } },
  emits: ['ir'],
  setup(props, { emit }) {
    const dados = {
      cursos: vivo(() => db.cursos.filter((c) => !c.excluido).toArray(), []),
      disciplinas: vivo(() => db.disciplinas.toArray(), []),
      unidades: vivo(() => db.unidades.toArray(), []),
      secoes: vivo(() => db.secoes.toArray(), []),
      aulas: vivo(() => db.aulas.toArray(), []),
      posAtiv: vivo(() => db.posAtiv.toArray(), []),
      sessoes: vivo(() => db.sessoes.toArray(), [])
    };
    // Cronômetro: relê o estado salvo e atualiza a cada segundo enquanto roda
    const cron = ref(E.lerCron());
    const tick = ref(0);
    const t = setInterval(() => { if (cron.value.inicio) tick.value++; }, 1000);
    onUnmounted(() => clearInterval(t));
    const cronSeg = computed(() => { tick.value; return E.segundosCron(cron.value); });
    const hoje = ref(hojeStr());

    const calcDe = (cursoId) => {
      const curso = dados.cursos.value.find((c) => c.id === cursoId);
      if (!curso) return null;
      return E.calcCurso({ curso, disciplinas: dados.disciplinas.value, unidades: dados.unidades.value, secoes: dados.secoes.value, aulas: dados.aulas.value, ativs: dados.posAtiv.value, sessoes: dados.sessoes.value, hoje: hoje.value,
        cronSeg: cronSeg.value, cronDisc: cron.value.inicio || cron.value.acumulado ? cron.value.disciplinaId : null });
    };
    const pos = computed(() => calcDe('pos-puc'));
    // guarda a meta da semana para a rotina "Estudar a Pós"
    watch(() => pos.value?.plano?.metaSem, (m) => { if (m) E.registrarMetaSemana(pos.value.seg, m); }, { immediate: true });

    const aba = ref(props.fixa || (((a) => ['pos', 'cursos', 'duo', 'metas', 'leit'].includes(a) ? a : 'pos')(sessionStorage.getItem('estudosAba')))); // v2.21.0: sem a aba Evolução
    // aberta por uma área da Mochila: os atalhos levam para a área própria (Pós, Alemão, Cursos, Metas, Hobbies)
    const AREA_DE = { pos: 'pos', duo: 'alemao', cursos: 'cursos', metas: 'metas', leit: 'hobbies' };
    const irAba = (k) => { if (props.fixa && k !== props.fixa) return emit('ir', AREA_DE[k] || 'pos'); aba.value = k; if (!props.fixa) sessionStorage.setItem('estudosAba', k); tela.value = null; };
    const tela = ref(null); // { cursoId, disciplinaId } ou { cursoId } (curso livre)
    { const cid = sessionStorage.getItem('estudosAbrirCurso'); if (cid) { sessionStorage.removeItem('estudosAbrirCurso'); tela.value = { cursoId: cid }; } }
    provide('est', { dados, cron, cronSeg, calcDe, hoje, abrir: (x) => { tela.value = x; window.scrollTo(0, 0); }, voltar: () => { tela.value = tela.value?.disciplinaId && tela.value.cursoId !== 'pos-puc' ? { cursoId: tela.value.cursoId } : null; } });
    // resumo do dia (topo da aba): estudo de hoje, semana e ofensiva do Duolingo
    const marcDuo = vivo(() => db.marcacoes.where('atividadeId').anyOf('duolingo', 'r27-duo', E.DUO_GELO).toArray(), []);
    const duoBase = vivo(() => db.meta.get('duoBase'), null);
    const metasAtivas = vivo(() => db.pMetas.filter((m) => !m.excluido && (m.estado || 'ativa') === 'ativa').count(), 0);
    const resumo = computed(() => {
      const ok = marcDuo.value.filter((m) => m.valor === 'f' || m.valor === 'o'), gelo = new Set(ok.filter((m) => m.atividadeId === E.DUO_GELO).map((m) => m.data));
      const p = pos.value, feitos = new Set(ok.filter((m) => m.atividadeId !== E.DUO_GELO).map((m) => m.data));
      const hojeMin = Math.round(p?.hojeMin || 0), meta = Math.round(p?.metaDia || 0);
      return { hojeMin, meta, pct: meta ? Math.min(100, Math.round(hojeMin / meta * 100)) : 0, dias: p?.diasSem || 0, ofen: E.ofensiva(duoBase.value, feitos, hoje.value, gelo), duoHoje: feitos.has(hoje.value), metas: metasAtivas.value };
    });
    const hm = (m) => m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : m + ' min';
    return { aba, irAba, tela, resumo, hm, icone, irArea: (k) => emit('ir', k) };
  },
  template: `
  <section class="pilha">
    <section v-if="!tela && !fixa" class="ev-resumo">
      <button class="ev-anel" @click="irAba('pos')" aria-label="Estudo da Pós hoje">
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" stroke="rgba(255,255,255,.09)" stroke-width="12" fill="none"/><circle cx="60" cy="60" r="50" stroke="#B58CFF" stroke-width="12" fill="none" stroke-linecap="round" :stroke-dasharray="(resumo.pct / 100 * 314).toFixed(0) + ' 314'" transform="rotate(-90 60 60)"/></svg>
        <span><small>PÓS HOJE</small><b>{{ hm(resumo.hojeMin) }}</b><em>{{ resumo.meta ? 'de ' + hm(resumo.meta) : 'sem meta' }}</em></span>
      </button>
      <div class="ev-nums">
        <button @click="irAba('pos')"><span class="ev-et" v-html="icone('calendario', 14) + ' SEMANA'"></span><b>{{ resumo.dias }}<small> dia{{ resumo.dias === 1 ? '' : 's' }}</small></b><em>com a meta do dia</em></button>
        <button @click="irAba('duo')"><span class="ev-et" v-html="icone('fogo', 14) + ' OFENSIVA'"></span><b>{{ resumo.ofen }}<small> dia{{ resumo.ofen === 1 ? '' : 's' }}</small></b><em>{{ resumo.duoHoje ? 'Duolingo feito hoje ✓' : 'Duolingo pendente hoje' }}</em></button>
        <button @click="irArea('metas')"><span class="ev-et" v-html="icone('alvo', 14) + ' METAS'"></span><b>{{ resumo.metas }}</b><em>ativa{{ resumo.metas === 1 ? '' : 's' }}</em></button>
      </div>
    </section>
    <template v-if="!tela && !fixa">
      <div class="abas-seg evo-abas"><button v-for="[k, n] in [['pos','Pós'],['cursos','Cursos'],['duo','Alemão']]" :key="k" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}</button></div>
      <div class="evo-atalhos"><button v-for="[k, n, c] in [['metas','Metas','#B49BE0'],['hobbies','Hobbies','#E0A458'],['xadrez','Xadrez','#C9C2B3']]" :key="k" :style="{ '--c': c }" @click="irArea(k)">{{ n }} ›</button></div>
    </template>
    <Disciplina v-if="tela && tela.disciplinaId" :curso-id="tela.cursoId" :disciplina-id="tela.disciplinaId"></Disciplina>
    <Curso v-else-if="tela && tela.cursoId" :curso-id="tela.cursoId" :voltar="true"></Curso>
    <Curso v-else-if="aba==='pos'" curso-id="pos-puc"></Curso>
    <Xadrez v-else-if="aba==='duo' && duoFoco==='xadrez'" @ir="$emit('ir', $event)"></Xadrez>
    <Alemao v-else-if="aba==='duo'"></Alemao>
    <Metas v-else-if="aba==='metas'"></Metas>
    <Leituras v-else-if="aba==='leit'"></Leituras>
    <Cursos v-else></Cursos>
  </section>`
};
