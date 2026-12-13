// Revisão da rotina combinada de 2027 antes de criar (nada é criado sem confirmar; nada existente é apagado).
import { reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import { ROTINA_2027, parecidaCom } from './lore.js';
import { criarRotina2027 } from './jogo-servico.js';
import { AREAS } from './config.js';

const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diasTxt = (ds) => (ds.length === 7 ? 'todo dia' : ds.join(',') === '1,2,3,4,5' ? 'seg a sex' : ds.map((d) => DOW[d]).join(', '));
const quando = (it) => it.horas.map(([ds, hs]) => `${diasTxt(ds)}${hs.length ? ' ' + hs.join(' e ') : ' (sem horário)'}`).join(' · ');
const fd = (s) => s.split('-').reverse().join('/').slice(0, 5);

export default {
  components: { Modal },
  emits: ['fechar'],
  setup(_, { emit }) {
    const atividades = vivo(() => db.atividades.toArray(), []);
    const itens = computed(() => ROTINA_2027.map((it) => {
      const ja = atividades.value.find((a) => a.id === 'r27-' + it.k && !a.excluido);
      const parecida = ja ? null : parecidaCom(it, atividades.value.filter((a) => !String(a.id).startsWith('r27-')));
      return { ...it, ja: !!ja, parecida, quando: quando(it), desde: it.desde ? 'a partir de ' + fd(it.desde) : 'a partir de 01/01' };
    }));
    // escolha: 'criar' | 'lore' (só dar nome/lore à que já existe) | 'nao'
    const esc = reactive({});
    const escolha = (it) => esc[it.k] ?? (it.ja ? 'nao' : it.parecida ? 'lore' : 'criar');
    const n = computed(() => itens.value.filter((it) => !it.ja && escolha(it) === 'criar').length);
    async function confirmar() {
      const criar = itens.value.filter((it) => !it.ja && escolha(it) === 'criar').map((it) => it.k);
      const loreEm = Object.fromEntries(itens.value.filter((it) => !it.ja && it.parecida && escolha(it) === 'lore').map((it) => [it.k, it.parecida.id]));
      const r = await criarRotina2027(criar, loreEm);
      avisar(`${r.criadas} atividades criadas para 2027${r.comLore ? ` · ${r.comLore} receberam nome e lore` : ''}`);
      emit('fechar');
    }
    return { itens, esc, escolha, n, confirmar, AREAS };
  },
  template: `
  <Modal titulo="Montar a rotina de 2027" @fechar="$emit('fechar')">
    <p class="dica ajuda">As atividades novas só valem a partir de 01/01/2027 (algumas entram depois, aos poucos). Dezembro não muda e nada que você já tem é apagado. Quando parecer que você já tem a atividade, sugiro só dar nome e lore à sua.</p>
    <div v-for="it in itens" :key="it.k" class="r27-item" :class="{ ja: it.ja }">
      <div class="r27-txt"><b>{{ it.jn }}</b><span>{{ it.nome }} · {{ AREAS[it.area]?.nome }}</span><small>{{ it.quando }} · {{ it.desde }}</small>
        <small v-if="it.parecida" class="r27-par">Parece com a sua: "{{ it.parecida.nome }}"</small></div>
      <span v-if="it.ja" class="r27-ok">já criada</span>
      <select v-else :value="escolha(it)" @change="esc[it.k] = $event.target.value" :aria-label="'O que fazer com ' + it.nome">
        <option value="criar">Criar</option>
        <option v-if="it.parecida" value="lore">Só dar lore à minha</option>
        <option value="nao">Não quero</option>
      </select>
    </div>
    <div class="acoes"><button class="btn" @click="$emit('fechar')">Cancelar</button><span class="espaco"></span><button class="btn primario" @click="confirmar">Criar {{ n }} atividades</button></div>
  </Modal>`
};
