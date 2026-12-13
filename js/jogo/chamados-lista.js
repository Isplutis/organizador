// Gerenciar a lista de Chamados do rádio (modal).
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { AREAS, TAMANHOS } from './config.js';
import { salvarChamado, excluirChamado, usarListaCombinada } from './chamados-servico.js';

const DOW = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const novo = () => ({ nome: '', jogoNome: '', lore: '', vezes: 1, periodo: 'semana', tamanho: 'medio', area: 'disciplina', dias: [], ativo: true });

export default {
  components: { Modal },
  props: { chamados: { type: Array, default: () => [] } },
  emits: ['fechar'],
  setup(props) {
    const lista = computed(() => props.chamados.filter((c) => !c.excluido).sort((a, b) => (a.ativo === false) - (b.ativo === false) || a.nome.localeCompare(b.nome, 'pt-BR')));
    const ed = ref(null);
    const editar = (c) => { ed.value = JSON.parse(JSON.stringify({ ...novo(), ...c })); };
    async function salvar() {
      const c = ed.value;
      if (!c.nome.trim()) return avisar('Dê um nome ao Chamado');
      c.vezes = Math.max(1, Math.min(14, parseInt(c.vezes, 10) || 1));
      if (!c.jogoNome.trim()) c.jogoNome = c.nome;
      if (!c.lore.trim()) c.lore = 'O rádio chiou e repetiu o pedido duas vezes. Alguém precisa disso feito.';
      await salvarChamado(c); ed.value = null; avisar('Chamado salvo');
    }
    async function excluir() {
      if (!(await confirmar({ titulo: 'Excluir Chamado?', texto: `"${ed.value.nome}" sai da lista. O que já foi feito continua contando.`, ok: 'Excluir' }))) return;
      await excluirChamado(ed.value.id); ed.value = null;
    }
    const alternarAtivo = (c) => salvarChamado({ ...c, ativo: c.ativo === false });
    const alternarDia = (d) => { const s = new Set(ed.value.dias || []); s.has(d) ? s.delete(d) : s.add(d); ed.value.dias = [...s].sort(); };
    async function combinada() { const n = await usarListaCombinada(); avisar(n ? `${n} Chamados adicionados` : 'A lista combinada já está aqui'); }
    const resumo = (c) => `${c.vezes}× por ${c.periodo === 'mes' ? 'mês' : 'semana'} · ${TAMANHOS[c.tamanho]?.split(' ')[0] || ''} · ${AREAS[c.area]?.nome || ''}${c.dias?.length ? ' · ' + c.dias.map((d) => DOW[d]).join('') : ''}`;
    return { lista, ed, editar, novo, salvar, excluir, alternarAtivo, alternarDia, combinada, resumo, AREAS, TAMANHOS, DOW };
  },
  template: `
  <Modal :titulo="ed ? (ed.id ? 'Editar Chamado' : 'Novo Chamado') : 'Chamados do rádio'" @fechar="ed ? (ed = null) : $emit('fechar')">
    <template v-if="!ed">
      <p class="dica ajuda">O rádio sorteia de 1 a 3 destes por dia, priorizando o que está atrasado na meta. Tudo aqui tem nome e lore no jogo.</p>
      <button class="btn" style="width:100%;margin-bottom:10px" @click="combinada">Usar a lista combinada</button>
      <div v-for="c in lista" :key="c.id" class="chl-item" :class="{ off: c.ativo === false }">
        <button class="chl-txt" @click="editar(c)"><b>{{ c.jogoNome || c.nome }}</b><span>{{ c.nome }}</span><small>{{ resumo(c) }}</small></button>
        <label class="chl-sw"><input type="checkbox" :checked="c.ativo !== false" @change="alternarAtivo(c)" :aria-label="'Ativar ' + c.nome"></label>
      </div>
      <p v-if="!lista.length" class="dica">Nenhum Chamado ainda.</p>
      <div class="acoes"><button class="btn" @click="$emit('fechar')">Fechar</button><span class="espaco"></span><button class="btn primario" @click="editar(novo())">+ Novo Chamado</button></div>
    </template>
    <template v-else>
      <label class="campo">O que é (vida real)<input v-model="ed.nome" placeholder="Ex.: Ligar para a família"></label>
      <label class="campo">Nome no jogo<input v-model="ed.jogoNome" placeholder="Ex.: Chamar os seus no rádio"></label>
      <label class="campo">Lore<textarea v-model="ed.lore" rows="3" placeholder="Uma frase da história"></textarea></label>
      <div class="chl-lin">
        <label class="campo">Vezes<input type="number" min="1" max="14" v-model="ed.vezes"></label>
        <label class="campo">Por<select v-model="ed.periodo"><option value="semana">semana</option><option value="mes">mês</option></select></label>
      </div>
      <label class="campo">Tamanho<select v-model="ed.tamanho"><option v-for="(t, k) in TAMANHOS" :key="k" :value="k">{{ t }}</option></select></label>
      <label class="campo">Área<select v-model="ed.area"><option v-for="(a, k) in AREAS" :key="k" :value="k">{{ a.nome }} ({{ a.rnome }})</option></select></label>
      <div class="campo"><span>Só nestes dias (opcional)</span><div class="chl-dias"><button v-for="(d, i) in DOW" :key="i" type="button" :class="{ on: (ed.dias || []).includes(i) }" :aria-pressed="(ed.dias || []).includes(i)" @click="alternarDia(i)">{{ d }}</button></div></div>
      <div class="acoes"><button v-if="ed.id" class="btn" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed = null">Voltar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </template>
  </Modal>`
};
