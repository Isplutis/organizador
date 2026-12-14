// v2.19.0: padrão único das páginas de ajustes (cabeçalho, ‹ voltar e o "✓ salvo" que aparece ao salvar sozinho).
import { reactive } from '../../lib/vue.esm-browser.prod.js';

const est = reactive({ salvo: false });
let t = 0;
export function salvo() { est.salvo = true; clearTimeout(t); t = setTimeout(() => { est.salvo = false; }, 1600); }

export const AjCab = {
  props: { voltar: { type: String, default: 'Ajustes' }, area: { type: String, default: '' }, titulo: { type: String, required: true }, sub: { type: String, default: '' } },
  emits: ['voltar'],
  setup() { return { est }; },
  template: `
  <div class="ap-topo"><button class="ap-voltar" @click="$emit('voltar')">‹ {{ voltar }}</button><span v-if="est.salvo" class="ap-salvo" role="status">✓ salvo</span></div>
  <header class="ap-cab"><span>AJUSTES{{ area ? ' · ' + area : '' }}</span><h2>{{ titulo }}</h2><p v-if="sub">{{ sub }}</p></header>`
};
