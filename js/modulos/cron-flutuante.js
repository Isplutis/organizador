// Barrinha roxa do cronômetro de estudo, visível nas outras abas enquanto há sessão aberta.
import { ref, computed, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import * as E from '../servicos/estudos-servico.js';
import { db } from '../db.js';

export default {
  emits: ['abrir'],
  setup(_, { emit }) {
    const c = ref(E.lerCron());
    const t = setInterval(() => { c.value = E.lerCron(); }, 1000);
    onUnmounted(() => clearInterval(t));
    const ativo = computed(() => !!(c.value.inicio || c.value.acumulado));
    const txt = computed(() => { const s = E.segundosCron(c.value); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, '0')).join(':'); });
    const alternar = () => { c.value = c.value.inicio ? E.pausarCron() : E.iniciarCron(c.value.disciplinaId); };
    const curso = ref(null);
    async function achar() { const id = c.value.disciplinaId; if (!id) { curso.value = null; return; } const d = await db.disciplinas.get(id); curso.value = d ? await db.cursos.get(d.cursoId) : null; }
    achar(); setInterval(achar, 15000);
    const abrir = () => {
      const cid = curso.value?.id;
      if (cid && cid !== 'pos-puc') { sessionStorage.setItem('estudosAba', 'cursos'); sessionStorage.setItem('estudosAbrirCurso', cid); }
      else sessionStorage.setItem('estudosAba', 'pos');
      emit('abrir');
    };
    return { c, ativo, txt, alternar, abrir, curso };
  },
  template: `
  <div v-if="ativo" class="cron-flut" :class="{ pausado: !c.inicio }">
    <button class="cron-flut-play" @click="alternar" :aria-label="c.inicio ? 'Pausar estudo' : 'Continuar estudo'">{{ c.inicio ? '❚❚' : '▶' }}</button>
    <button class="cron-flut-txt" @click="abrir"><b class="num">{{ txt }}</b><small>{{ c.inicio ? 'estudando' : 'pausado' }} · {{ curso && curso.id !== 'pos-puc' ? curso.nome : 'Pós' }}</small></button>
  </div>`
};
