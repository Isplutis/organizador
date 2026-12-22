// Rádio › Gerenciar: os Chamados que o rádio sorteia. Tocar no nome abre o editor; o interruptor liga e desliga sem abrir.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { salvo } from '../modulos/aj-ui.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { AREAS, TAMANHOS } from './config.js';
import { salvarChamado, excluirChamado, usarListaCombinada } from './chamados-servico.js';

const DOW = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const sem = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default {
  components: { Modal },
  props: { chamados: { type: Array, default: () => [] }, aleatorias: { type: Number, default: 0 } },
  emits: ['ir', 'migrar'],
  setup(props) {
    const busca = ref(sessionStorage.getItem('rgBusca') || ''); sessionStorage.removeItem('rgBusca');
    const filtra = (L, f) => { const q = sem(busca.value.trim()); return q ? L.filter((x) => sem(f(x)).includes(q)) : L; };
    const listaCh = computed(() => filtra(props.chamados.filter((c) => !c.excluido), (c) => c.nome + ' ' + (c.jogoNome || ''))
      .sort((a, b) => (a.ativo === false) - (b.ativo === false) || a.nome.localeCompare(b.nome, 'pt-BR')));
    const resumoCh = (c) => `${c.vezes}× por ${c.periodo === 'mes' ? 'mês' : 'semana'}${c.dias?.length ? ' · ' + c.dias.map((d) => DOW[d]).join('') : ''} · ${TAMANHOS[c.tamanho]?.split(' ')[0] || ''} · ${AREAS[c.area]?.nome || ''}`;
    // ----- liga/desliga -----
    const alternarCh = async (c) => { await salvarChamado({ ...c, ativo: c.ativo === false }); salvo(); };
    // ----- editor de Chamado -----
    const ed = ref(null); // { v: {...}, jogo: false }
    const novoCh = () => ({ nome: '', jogoNome: '', lore: '', vezes: 1, periodo: 'semana', tamanho: 'medio', area: 'disciplina', dias: [], ativo: true });
    const editarCh = (c) => { ed.value = { v: JSON.parse(JSON.stringify({ ...novoCh(), ...(c || {}) })), jogo: false }; };
    const alternarDia = (d) => { const L = ed.value.v.dias || (ed.value.v.dias = []); const i = L.indexOf(d); if (i >= 0) L.splice(i, 1); else L.push(d); L.sort(); };
    async function salvar() {
      const x = ed.value.v;
      if (!x.nome.trim()) return avisar('Dê um nome');
      x.vezes = Math.max(1, Math.min(14, parseInt(x.vezes, 10) || 1));
      if (!x.jogoNome.trim()) x.jogoNome = x.nome;
      if (!x.lore.trim()) x.lore = 'O rádio chiou e repetiu o pedido duas vezes. Alguém precisa disso feito.';
      await salvarChamado(x); avisar('Chamado salvo');
      ed.value = null;
    }
    async function excluir() {
      const x = ed.value.v;
      if (!(await confirmar({ titulo: 'Excluir Chamado?', texto: `"${x.nome}" sai da lista. O que já foi feito continua contando.`, ok: 'Excluir', perigo: true }))) return;
      await excluirChamado(x.id);
      ed.value = null;
    }
    async function combinada() { const n = await usarListaCombinada(); avisar(n ? `${n} Chamados adicionados` : 'A lista combinada já está aqui'); }
    return { busca, listaCh, resumoCh, alternarCh, ed, editarCh, alternarDia, salvar, excluir, combinada, DOW, AREAS, TAMANHOS };
  },
  template: `
  <section class="rg ap">
    <input v-model="busca" class="ap-busca" type="search" placeholder="Buscar Chamado" aria-label="Buscar Chamado">
    <p class="ap-nota">O rádio sorteia de 1 a 3 destes por dia, priorizando o que está atrasado.</p>

    <div class="ap-card">
      <button class="ap-l ap-add" @click="editarCh(null)">Novo Chamado</button>
      <div v-for="c in listaCh" :key="c.id" class="ap-l" :class="{ off: c.ativo === false }">
        <button class="ap-t" :aria-label="'Editar ' + c.nome" @click="editarCh(c)"><b>{{ c.nome }}</b><small>{{ resumoCh(c) }}</small></button>
        <span class="ap-sw"><input type="checkbox" :checked="c.ativo !== false" @change="alternarCh(c)" :aria-label="'Ativo: ' + c.nome"><i></i></span>
      </div>
    </div>
    <p v-if="!listaCh.length" class="ap-nota">{{ busca ? 'Nada encontrado.' : 'Nada aqui ainda.' }}</p>

    <section class="ap-sec"><h3>Mais</h3><div class="ap-card">
      <button v-if="aleatorias" class="ap-l ap-acao" @click="$emit('migrar')">Virar Chamados ({{ aleatorias }} aleatória(s) na Rotina)</button>
      <button class="ap-l ap-acao" @click="combinada">Usar a lista combinada</button>
    </div></section>

    <Modal v-if="ed" :titulo="ed.v.id ? 'Editar Chamado' : 'Novo Chamado'" @fechar="ed = null">
      <label class="campo">O que é (vida real) <input v-model="ed.v.nome" placeholder="Ex.: Ligar para a família"></label>
        <div class="campo"><span>Quantas vezes</span><div class="rg-op"><button v-for="n in [1,2,3,4,5,7]" :key="n" type="button" :class="{ on: +ed.v.vezes === n }" @click="ed.v.vezes = n">{{ n === 7 ? 'todo dia' : n + '×' }}</button></div>
          <div class="rg-op"><button type="button" :class="{ on: ed.v.periodo==='semana' }" @click="ed.v.periodo='semana'">por semana</button><button type="button" :class="{ on: ed.v.periodo==='mes' }" @click="ed.v.periodo='mes'">por mês</button></div></div>
        <div class="campo"><span>Só nestes dias (opcional)</span><div class="rg-op rg-dias"><button v-for="(d, i) in DOW" :key="i" type="button" :class="{ on: (ed.v.dias || []).includes(i) }" :aria-pressed="(ed.v.dias || []).includes(i)" @click="alternarDia(i)">{{ d }}</button></div></div>
        <div class="campo"><span>Tamanho</span><div class="rg-op"><button v-for="(t, k) in TAMANHOS" :key="k" type="button" :class="{ on: ed.v.tamanho===k }" @click="ed.v.tamanho=k">{{ t.split(' ')[0] }}</button></div></div>
        <div class="campo"><span>Área</span><div class="rg-op"><button v-for="(a, k) in AREAS" :key="k" type="button" :class="{ on: ed.v.area===k }" @click="ed.v.area=k">{{ a.nome }}</button></div></div>
        <button type="button" class="rg-jogo" :aria-expanded="ed.jogo" @click="ed.jogo = !ed.jogo"><span>No jogo: nome e lore</span><small>{{ ed.v.jogoNome || 'automático' }} {{ ed.jogo ? '▾' : '▸' }}</small></button>
        <template v-if="ed.jogo">
          <label class="campo">Nome no jogo <input v-model="ed.v.jogoNome" placeholder="Em branco = o mesmo nome"></label>
          <label class="campo">Lore <textarea v-model="ed.v.lore" rows="2" placeholder="Uma frase da história (opcional)"></textarea></label>
        </template>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </section>`
};
