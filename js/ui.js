// Estado de interface compartilhado (aviso rápido / toast).
import { reactive } from '../lib/vue.esm-browser.prod.js';

export const ui = reactive({ toast: '', conf: null, xp: null });
let t;
export function avisar(msg) {
  ui.toast = msg;
  clearTimeout(t);
  t = setTimeout(() => { ui.toast = ''; }, 2800);
}
// Ganho de XP (sobe e some): "+10 XP · Disciplina"
let tx, nx = 0;
export function xpPop(texto) {
  ui.xp = { texto, k: ++nx };
  clearTimeout(tx);
  tx = setTimeout(() => { ui.xp = null; }, 1800);
}

// Toque curto x toque longo (0,5 s). Uso: @pointerdown="p.iniciar(()=>longo())" @click="p.clique(()=>curto())"
export function criarPressao() {
  let timer = null, longo = false;
  return {
    iniciar(fnLongo) { longo = false; clearTimeout(timer); timer = setTimeout(() => { longo = true; fnLongo(); }, 500); },
    cancelar() { clearTimeout(timer); },
    clique(fnCurto) { clearTimeout(timer); if (longo) { longo = false; return; } fnCurto(); }
  };
}

// Componente de janela modal simples (fecha clicando fora ou no Esc do teclado via botão).
export const Modal = {
  props: { titulo: String },
  emits: ['fechar'],
  template: `
  <div class="modal-fundo" @click.self="$emit('fechar')">
    <div class="modal" role="dialog" aria-modal="true" :aria-label="titulo">
      <h2>{{ titulo }}</h2>
      <slot></slot>
    </div>
  </div>`
};

// Confirmação no visual do app (substitui o confirm() do navegador). Uso: if (!(await confirmar({ titulo, texto, ok, perigo }))) return;
export function confirmar({ titulo = 'Confirmar', texto = '', ok = 'Confirmar', perigo = false } = {}) {
  return new Promise((res) => { ui.conf = { titulo, texto, ok, perigo, res: (v) => { ui.conf = null; res(v); } }; });
}
export const Confirmacao = {
  setup() { return { ui }; },
  template: `
  <div v-if="ui.conf" class="modal-fundo conf-fundo" @click.self="ui.conf.res(false)">
    <div class="modal conf" role="alertdialog" aria-modal="true" :aria-label="ui.conf.titulo">
      <h2>{{ ui.conf.titulo }}</h2>
      <p v-if="ui.conf.texto" class="conf-txt">{{ ui.conf.texto }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ui.conf.res(false)">Cancelar</button><button class="btn" :class="ui.conf.perigo ? 'perigo-cheio' : 'primario'" @click="ui.conf.res(true)">{{ ui.conf.ok }}</button></div>
    </div>
  </div>`
};
