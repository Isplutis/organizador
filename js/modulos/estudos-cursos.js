// Estudos > Cursos e certificações: cartões dos cursos livres (mesma estrutura da Pós).
import { reactive, ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { avisar, Modal } from '../ui.js';
import * as E from '../servicos/estudos-servico.js';
import { pd } from '../servicos/rotina-servico.js';
import { EditarCurso } from './estudos-curso.js';

const fmt = (d) => (d ? d.split('-').reverse().join('/') : '');
const fmtMes = (s) => pd(s).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');

export default {
  components: { Modal, EditarCurso },
  setup() {
    const est = inject('est');
    const todos = computed(() => est.dados.cursos.value.filter((c) => c.tipo === 'curso').map((c) => est.calcDe(c.id)).filter(Boolean));
    const ativos = computed(() => todos.value.filter((c) => !c.concluido));
    const concluidos = computed(() => todos.value.filter((c) => c.concluido));
    const verConc = ref(false);
    const pct = (c) => (c.tot.total ? Math.round(c.tot.feitas / c.tot.total * 100) : 0);
    const situacao = (c) => {
      if (c.concluido) return { t: 'Concluído ✓', cl: 'ok' };
      if (!c.plano) return { t: 'Sem prazo', cl: 'neutro' };
      if (c.plano.status === 'em-dia') return { t: 'Em dia', cl: 'ok' };
      if (c.plano.status === 'pouco') return { t: 'Um pouco atrás', cl: 'pouco' };
      return { t: c.semanasAtraso >= 1 ? `≈ ${c.semanasAtraso} sem. atrás` : 'Atrás', cl: 'atras' };
    };
    const ultimo = (c) => c.sessoesLista[0]?.data;
    function continuar(c) {
      const p = c.proxima;
      if (!p) return est.abrir({ cursoId: c.curso.id });
      sessionStorage.setItem('discAbrirUni', p.unidade.id); est.abrir({ cursoId: c.curso.id, disciplinaId: c.atual.id });
    }
    const nc = reactive({ aberto: false, nome: '', prazo: '' });
    async function salvar() {
      if (!nc.nome.trim()) return avisar('Informe o nome');
      await E.salvarCurso({ nome: nc.nome, prazoConteudo: nc.prazo || null });
      nc.aberto = false; avisar('Curso criado');
    }
    const novo = () => Object.assign(nc, { aberto: true, nome: '', prazo: '' });
    const edC = ref(null);
    return { est, ativos, concluidos, verConc, pct, situacao, ultimo, continuar, nc, salvar, novo, edC, fmt, fmtMes, hm: E.hm };
  },
  template: `
  <div class="pilha cursos">
    <div v-if="!ativos.length && !concluidos.length" class="caixa pilha cur-vazio">
      <span class="cur-vazio-ico">🎓</span>
      <b>Cadastre um curso livre ou certificação</b>
      <p class="suave">Organize por disciplinas e aulas, use o cronômetro e, se tiver prazo, o app calcula quanto estudar por semana.</p>
      <button class="btn primario" @click="novo">+ Novo curso</button>
    </div>
    <div class="cur-grade">
      <div v-for="c in ativos" :key="c.curso.id" class="cur-card">
        <div class="cur-topo">
          <span class="anel cur-anel" :style="{ '--p': pct(c) }"><b class="num">{{ pct(c) }}%</b></span>
          <button class="cresce pilha-p btn-sem cur-info" @click="est.abrir({ cursoId: c.curso.id })">
            <b>{{ c.curso.nome }}</b>
            <small class="suave">{{ c.tot.feitas }}/{{ c.tot.total }} aulas{{ c.curso.prazoConteudo ? ' · prazo ' + fmtMes(c.curso.prazoConteudo) : '' }}</small>
            <small class="suave">{{ ultimo(c) ? 'Último estudo ' + fmt(ultimo(c)).slice(0, 5) : 'Ainda sem sessões' }}{{ c.plano && c.plano.metaSem ? ' · meta ' + hm(c.plano.metaSem) + '/sem' : '' }}</small>
          </button>
          <button class="btn-icone" :aria-label="'Opções de ' + c.curso.nome" @click="edC = c.curso">⋯</button>
        </div>
        <div class="entre"><span class="cur-sit" :class="situacao(c).cl">{{ situacao(c).t }}</span>
          <button class="btn mini primario" @click="continuar(c)">{{ c.proxima ? '▶ Continuar' : 'Abrir' }}</button></div>
      </div>
    </div>
    <template v-if="concluidos.length">
      <button class="pos-pend" @click="verConc=!verConc"><span class="cresce">🏁 Concluídos · {{ concluidos.length }}</span><span>{{ verConc ? '▴' : '▾' }}</span></button>
      <div v-if="verConc" class="cur-grade">
        <div v-for="c in concluidos" :key="c.curso.id" class="cur-card conc">
          <div class="cur-topo">
            <span class="anel cur-anel" style="--p: 100"><b class="num">✓</b></span>
            <button class="cresce pilha-p btn-sem cur-info" @click="est.abrir({ cursoId: c.curso.id })"><b>{{ c.curso.nome }}</b><small class="suave">{{ c.tot.total }} aulas · {{ hm(c.realMin) }} estudadas</small></button>
            <button class="btn-icone" :aria-label="'Opções de ' + c.curso.nome" @click="edC = c.curso">⋯</button>
          </div>
          <a v-if="c.curso.certificado" :href="c.curso.certificado" target="_blank" rel="noopener" class="btn-link">📜 Ver certificado ↗</a>
          <button v-else class="btn-link" @click="edC = c.curso">+ link do certificado</button>
        </div>
      </div>
    </template>
    <button class="fab" @click="novo" aria-label="Novo curso">+</button>
    <EditarCurso v-if="edC" :curso="edC" @fechar="edC=null" @excluido="edC=null"></EditarCurso>
    <Modal v-if="nc.aberto" titulo="Novo curso" @fechar="nc.aberto=false">
      <label class="campo">Nome <input v-model="nc.nome" autofocus></label>
      <label class="campo">Prazo para terminar (opcional) <input type="date" v-model="nc.prazo"></label>
      <p class="dica ajuda">Com prazo, o app calcula a meta semanal só pelo necessário para terminar a tempo.</p>
      <div class="acoes"><button class="btn" @click="nc.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Criar</button></div>
    </Modal>
  </div>`
};
