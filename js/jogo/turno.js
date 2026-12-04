// DEPOIS DA QUEDA — widget "Turno de hoje" (topo do Início).
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { jogoVivo, iniciarJogo, alternarDescanso, salvarJogo } from './jogo-servico.js';
import { AREAS, faixaMoral, MORAL } from './config.js';

const FAIXA = { firme: ['Firme', '#8FC27A'], abalada: ['Abalada', '#F2C14A'], critica: ['Crítica', '#E8695C'] };
const LUA = { animada: 'A Lua está animada', tranquila: 'A Lua cochila perto do fogo', preocupada: 'A Lua está inquieta', abatida: 'A Lua está abatida' };
const fmtData = (s) => s.split('-').reverse().join('/');
const difDias = (a, b) => Math.round((new Date(a + 'T12:00') - new Date(b + 'T12:00')) / 864e5);

export default {
  components: { Modal },
  props: { calc: { type: Object, default: null } },
  emits: ['ir'],
  setup(props) {
    const { estado, jogo, hoje } = jogoVivo(computed(() => props.calc));
    const E = estado;
    const diaN = computed(() => (jogo.value?.inicio ? difDias(hoje, jogo.value.inicio) + 1 : 0));
    const faixaSem = computed(() => FAIXA[E.value?.faixaSemana] || null);
    const faixaHoje = computed(() => FAIXA[faixaMoral(E.value?.moralHoje)] || null);
    const lavinia = computed(() => {
      const e = E.value; if (!e) return '';
      if (e.nevoa) return 'Lavinia reforçou a porta da torre.';
      return e.faixaSemana === 'critica' ? 'Lavinia está preocupada com você.' : e.faixaSemana === 'abalada' ? 'Lavinia guardou sua parte do jantar.' : 'Lavinia acendeu a fogueira.';
    });
    const recursos = computed(() => Object.values(AREAS).map((a) => ({ n: a.rnome, v: E.value?.recursos[a.recurso] ?? 0, cor: a.cor })));
    const posto = computed(() => E.value?.postoInfo);
    const ultimo = computed(() => { const ev = E.value?.eventos || []; return ev[ev.length - 1] || null; });
    const hojeH = computed(() => E.value?.historico.find((h) => h.data === hoje));
    const descansoHoje = computed(() => (jogo.value?.descansos || []).includes(hoje));
    const descansoValeu = computed(() => !!hojeH.value?.descanso);
    const dash = computed(() => ((E.value?.moralHoje ?? 0) / 100 * 264).toFixed(0));

    async function comecar() { await iniciarJogo(hoje); avisar('A jornada começou. Boa sorte lá fora.'); }
    async function descansar() {
      await alternarDescanso(hoje);
      avisar(descansoHoje.value ? 'Descanso desfeito' : 'Dia de descanso: hoje não conta para a moral');
    }
    // configurações da jornada
    const cfg = ref(null);
    const abrirCfg = () => { cfg.value = { inicio: jogo.value?.inicio || hoje }; };
    async function salvarCfg() {
      if (!cfg.value.inicio || cfg.value.inicio > hoje) return avisar('Escolha uma data até hoje');
      if (cfg.value.inicio !== jogo.value?.inicio && !(await confirmar({ titulo: 'Recomeçar a jornada?', texto: `A jornada vai ser recalculada a partir de ${fmtData(cfg.value.inicio)}. Gastos e construções de antes dessa data deixam de contar. Seus registros do app não são apagados.`, ok: 'Recomeçar' }))) return;
      await salvarJogo({ inicio: cfg.value.inicio }); cfg.value = null; avisar('Jornada atualizada');
    }
    async function voltarApresentacao() {
      if (!(await confirmar({ titulo: 'Voltar à apresentação?', texto: 'A jornada fica desligada até você tocar em "Começar a jornada" de novo. Seus registros do app não são apagados.', ok: 'Voltar' }))) return;
      await salvarJogo({ inicio: '', descansos: [] }); cfg.value = null;
    }
    return { E, jogo, diaN, faixaSem, faixaHoje, lavinia, LUA, recursos, posto, ultimo, descansoHoje, descansoValeu, dash, comecar, descansar, cfg, abrirCfg, salvarCfg, voltarApresentacao, MORAL, fmtData };
  },
  template: `
  <div class="tj">
    <template v-if="jogo && !jogo.inicio">
      <div class="tj-hero"><div class="tj-hero-in">
        <span class="tj-et">DEPOIS DA QUEDA</span>
        <h3>Seis anos depois da Queda.</h3>
        <p class="tj-txt">Você, a Lavinia e a Lua têm uma torre, uma fogueira e um rádio que repete: "Aqui é o Farol". O que você faz no dia a dia mantém o Refúgio de pé.</p>
        <div class="tj-av"><img src="img/jogo/lavinia.webp" alt="Lavinia"><img src="img/jogo/lua.webp" alt="A Lua"></div>
      </div></div>
      <div class="tj-corpo">
        <p class="tj-txt">Para testar em dezembro, comece hoje. Na virada do ano você recomeça em 01/01/2027.</p>
        <button class="tj-btn" @click="comecar">Começar a jornada</button>
      </div>
    </template>
    <template v-else-if="E">
      <div class="tj-hero"><div class="tj-hero-in">
        <div class="tj-topo"><span class="tj-et">DIA {{ diaN }} · {{ posto.regiaoNome.toUpperCase() }} · POSTO {{ posto.idx + 1 }}/10</span>
          <button class="tj-cfg" aria-label="Configurar a jornada" @click="abrirCfg">⋯</button></div>
        <div class="tj-linha">
          <div class="tj-esq">
            <h3>Turno de hoje</h3>
            <span class="tj-sub" v-if="faixaSem">Moral da semana: <b :style="{ color: faixaSem[1] }">{{ faixaSem[0] }} · {{ E.moralSemana }}</b></span>
            <span class="tj-sub" v-else>A moral da semana aparece após o primeiro dia.</span>
            <span class="tj-grupo"><span class="tj-av"><img src="img/jogo/lavinia.webp" alt="Lavinia"><img src="img/jogo/lua.webp" alt="A Lua"></span>{{ lavinia }} {{ LUA[E.luaHumor] }}.</span>
          </div>
          <div class="tj-anel" role="img" :aria-label="'Moral de hoje: ' + (E.moralHoje ?? 'sem dados')">
            <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" stroke="rgba(236,230,220,.12)" stroke-width="9" fill="none"/><circle cx="50" cy="50" r="42" :stroke="faixaHoje ? faixaHoje[1] : '#F2A24A'" stroke-width="9" fill="none" stroke-linecap="round" :stroke-dasharray="dash + ' 264'" transform="rotate(-90 50 50)"/></svg>
            <div><small>MORAL</small><b>{{ E.moralHoje ?? '–' }}</b></div>
          </div>
        </div>
      </div></div>
      <div class="tj-corpo">
        <div v-if="E.nevoa" class="tj-nevoa"><b>A Névoa avançou.</b> Faça 3 dias seguidos com moral {{ MORAL.resgateMin }} ou mais para reacender o rádio e recuperar o posto.</div>
        <div class="tj-rec"><span v-for="r in recursos" :key="r.n" class="tj-chip"><i :style="{ background: r.cor }"></i><b>{{ r.v }}</b>{{ r.n }}</span></div>
        <div class="tj-nivel"><div class="tj-nv-l"><b>Nível {{ E.nivel.nivel }}</b><span>{{ E.nivel.xpNoNivel }} / {{ E.nivel.xpProx }} XP</span></div>
          <div class="tj-bar"><i :style="{ width: E.nivel.pct + '%' }"></i></div></div>
        <div class="tj-posto" v-if="!posto.chegou">
          <div class="tj-nv-l"><b>Rumo a: {{ posto.nome }}</b><span>{{ posto.progresso }} de {{ posto.dias }} dias</span></div>
          <div class="tj-pts"><i v-for="n in posto.dias" :key="n" :class="{ on: n <= posto.progresso }"></i></div>
          <small>Cada dia com moral {{ posto.limite }} ou mais conta (não precisam ser seguidos).</small>
        </div>
        <div class="tj-posto" v-else><b>Você chegou ao Farol.</b></div>
        <p v-if="ultimo" class="tj-ev">{{ fmtData(ultimo.data) }} · {{ ultimo.texto }}</p>
        <div class="tj-acoes">
          <button class="tj-btn2" :class="{ on: descansoHoje }" @click="descansar">{{ descansoHoje ? (descansoValeu ? 'Descansando hoje ✓' : 'Descanso da semana já usado') : 'Descansar hoje' }}</button>
        </div>
      </div>
    </template>
    <div v-else class="tj-corpo"><p class="tj-txt">Carregando a jornada…</p></div>
    <Modal v-if="cfg" titulo="Jornada" @fechar="cfg = null">
      <label class="campo">Início da jornada <input type="date" v-model="cfg.inicio"></label>
      <p class="dica">Mudar a data recalcula o jogo a partir dela. Use na virada para começar em 01/01/2027. Nenhum registro do app é apagado.</p>
      <div class="acoes"><button class="btn" @click="voltarApresentacao">Voltar à apresentação</button><span class="espaco"></span><button class="btn" @click="cfg = null">Cancelar</button><button class="btn primario" @click="salvarCfg">Salvar</button></div>
    </Modal>
  </div>`
};
