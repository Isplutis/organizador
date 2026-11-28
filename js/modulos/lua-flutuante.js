// Pílula flutuante do passeio da Lua em andamento (aparece fora da seção da Lua).
import { ref, computed, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { passeio, pedirFim } from './lua-estado.js';
export default {
  emits: ['abrir'],
  setup(_, { emit }) {
    const agora = ref(Date.now()); const t = setInterval(() => { agora.value = Date.now(); }, 1000); onUnmounted(() => clearInterval(t));
    const txt = computed(() => { if (!passeio.value) return ''; const s = Math.max(0, Math.floor((agora.value - new Date(passeio.value.inicio)) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; });
    const voltar = () => { pedirFim.value = true; emit('abrir'); };
    return { passeio, txt, voltar };
  },
  template: `<button v-if="passeio" class="lua-flut" @click="voltar" aria-label="Passeio da Lua em andamento: toque para encerrar">🐾 Passeio {{ txt }} · Voltei</button>`
};
