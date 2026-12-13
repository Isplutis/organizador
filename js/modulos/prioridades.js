// 3 prioridades do dia (aprovado em 07/12): escolha até 3 atividades de hoje; as 3 cumpridas = +30 XP de Disciplina, 7 dias seguidos = baú.
// Guardadas no plano do dia (meta diaPlano-AAAA-MM-DD → prioridades: [ids de ocorrência]).
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar } from '../ui.js';

export const nomeOc = (o) => o.a?.jogoNome ? `${o.a.jogoNome} · ${o.a.nome}` : (o.a?.nome || o.t?.nome || 'Atividade');
export default {
  props: { ocs: { type: Array, default: () => [] }, modelValue: { type: Array, default: () => [] } },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const lista = computed(() => props.ocs.filter((o) => !o.a?.agua).map((o) => ({ id: o.id, nome: o.a?.nome || o.t?.nome || 'Atividade', hora: o.hora || '' })).sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99')));
    function alternar(id) {
      const v = [...props.modelValue], i = v.indexOf(id);
      if (i >= 0) v.splice(i, 1); else if (v.length < 3) v.push(id); else return avisar('São 3 prioridades: desmarque uma');
      emit('update:modelValue', v);
    }
    return { lista, alternar };
  },
  template: `
  <div class="pr3">
    <p class="dica ajuda">O app sorteia 3 atividades de hoje (o sorteio fica fixo no dia). Toque para trocar, se quiser. As 3 cumpridas: +30 XP de Disciplina; 7 dias seguidos: baú. Não escolher não tira nada.</p>
    <button v-for="o in lista" :key="o.id" type="button" class="pr3-it" :class="{ on: modelValue.includes(o.id) }" :aria-pressed="String(modelValue.includes(o.id))" @click="alternar(o.id)">
      <span class="pr3-st">{{ modelValue.includes(o.id) ? '★' : '☆' }}</span><span class="pr3-n">{{ o.nome }}</span><small>{{ o.hora }}</small></button>
    <p v-if="!lista.length" class="dica">Nenhuma atividade na Rotina hoje.</p>
  </div>`
};
