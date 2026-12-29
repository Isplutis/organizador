// Aviso no topo (v2.6.0): lembrete que chega por notificação com o app aberto também aparece aqui dentro.
import { ref, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';

export default {
  emits: ['ir'],
  setup(_, { emit }) {
    const fila = ref([]), lembrete = ref(null);
    let tLem = null;
    function proximo() { clearTimeout(tLem); lembrete.value = fila.value.shift() || null; if (lembrete.value) tLem = setTimeout(proximo, 8000); }
    const msg = (e) => { if (e.data?.tipo !== 'lembrete') return; fila.value.push(...(e.data.itens || [])); if (!lembrete.value) proximo(); };
    const abrirLembrete = () => { const u = lembrete.value?.url; proximo(); if (u) emit('ir', u); };
    onMounted(() => navigator.serviceWorker?.addEventListener('message', msg));
    onUnmounted(() => { navigator.serviceWorker?.removeEventListener('message', msg); clearTimeout(tLem); });
    return { lembrete, abrirLembrete, proximo };
  },
  template: `
  <div v-if="lembrete" class="lembrete-pop" role="alert">
    <b>🔔 {{ lembrete.titulo || 'Lembrete' }}</b><small v-if="lembrete.corpo">{{ lembrete.corpo }}</small>
    <div class="acoes"><button class="btn" @click="proximo">Ok</button><button v-if="lembrete.url" class="btn primario" @click="abrirLembrete">Abrir</button></div>
  </div>`
};
