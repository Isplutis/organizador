// Tela de abertura (v2.2, 07/12): ícone da torre, nome do app e onde a jornada está.
// Só quando o app é aberto do zero (uma vez por sessão); some sozinha em 3 s, um toque pula.
import { ref, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db } from '../db.js';
import { REGIOES } from '../jogo/config.js';

export default {
  emits: ['fim'],
  setup(_, { emit }) {
    const d = new Date();
    const reg = (() => { try { return Math.min(10, Math.max(1, +localStorage.getItem('regiaoAtual') || 1)); } catch { return 1; } })();
    const linha = ref('Região ' + reg + ' · ' + REGIOES[reg - 1]);
    const saindo = ref(false);
    onMounted(async () => {
      try { const j = await db.meta.get('jogo'); if (j?.inicio) { const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; const n = Math.round((new Date(hoje + 'T12:00') - new Date(j.inicio + 'T12:00')) / 864e5) + 1; if (n > 0) linha.value += ' · Dia ' + n; } } catch { /* sem jornada */ }
    });
    let t = setTimeout(() => sair(), 3000);
    function sair() { if (saindo.value) return; clearTimeout(t); saindo.value = true; setTimeout(() => emit('fim'), 450); }
    return { linha, saindo, sair };
  },
  template: `
  <div class="spl" :class="{ sai: saindo }" role="button" tabindex="0" aria-label="Depois da Queda. Toque para entrar" @click="sair" @keydown.enter="sair">
    <div class="spl-t"><img src="icones/icone-512.png" alt=""><h1>Depois da Queda</h1><p>{{ linha }}</p><span class="spl-bar" aria-hidden="true"><i></i></span></div>
    <span class="spl-hint">toque para entrar</span>
  </div>`
};
