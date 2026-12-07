// Tela de abertura (v2.2, 07/12): "DEPOIS DA QUEDA" sobre a paisagem da região atual na hora do dia.
// Só quando o app é aberto do zero (uma vez por sessão); some sozinha em 10 s, um toque pula.
import { ref, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db } from '../db.js';
import { periodo } from './abertura.js';
import { REGIOES } from '../jogo/config.js';

export default {
  emits: ['fim'],
  setup(_, { emit }) {
    const d = new Date(), per = periodo(d.getHours() * 60 + d.getMinutes());
    const reg = (() => { try { return Math.min(10, Math.max(1, +localStorage.getItem('regiaoAtual') || 1)); } catch { return 1; } })();
    const pc = window.innerWidth >= 900;
    const img = 'img/abertura/r' + reg + '-' + (pc ? 'pc-' : '') + per + '.webp'; // todas as regiões, inclusive o Vale, no estilo do jogo
    const linha = ref('Região ' + reg + ' · ' + REGIOES[reg - 1]);
    const saindo = ref(false);
    onMounted(async () => {
      try { const j = await db.meta.get('jogo'); if (j?.inicio) { const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; const n = Math.round((new Date(hoje + 'T12:00') - new Date(j.inicio + 'T12:00')) / 864e5) + 1; if (n > 0) linha.value += ' · Dia ' + n; } } catch { /* sem jornada */ }
    });
    let t = setTimeout(() => sair(), 10000); // 10 s para ver a paisagem; um toque pula
    function sair() { if (saindo.value) return; clearTimeout(t); saindo.value = true; setTimeout(() => emit('fim'), 450); }
    return { img, linha, saindo, sair };
  },
  template: `
  <div class="spl" :class="{ sai: saindo }" role="button" tabindex="0" aria-label="Depois da Queda. Toque para entrar" @click="sair" @keydown.enter="sair">
    <div class="spl-bg" :style="{ backgroundImage: 'url(' + img + ')' }"></div><div class="spl-sh"></div>
    <div class="spl-t"><small>· · ·</small><h1>DEPOIS<br>DA QUEDA</h1><p>{{ linha }}</p></div>
    <span class="spl-hint">toque para entrar</span>
  </div>`
};
