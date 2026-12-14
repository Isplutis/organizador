// Botão de ouvir em alemão (usado no Arquivo do Rádio e nos desafios do jogo).
import { avisar } from '../ui.js';
import * as I from '../servicos/idiomas-servico.js';

export const Falar = {
  props: { texto: String, voz: { type: String, default: 'de-DE' } },
  setup: () => ({ tem: I.temVoz() }),
  template: `<button v-if="tem && texto" type="button" class="btn-voz" :aria-label="'Ouvir ' + texto" @click.stop="falar">🔊</button>`,
  methods: { falar() { if (!I.falar(this.texto, this.voz)) avisar('Seu aparelho não tem voz em alemão instalada'); } }
};
