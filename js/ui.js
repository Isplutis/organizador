// Estado de interface compartilhado (aviso rápido / toast).
import { reactive, ref, onMounted, onUnmounted } from '../lib/vue.esm-browser.prod.js';

export const ui = reactive({ toast: '', conf: null, check: null });
let t;
export function avisar(msg) {
  ui.toast = msg;
  clearTimeout(t);
  t = setTimeout(() => { ui.toast = ''; }, 3500);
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

// Janela modal: fecha clicando fora ou no Esc (só a de cima), recebe o foco ao abrir e devolve ao fechar.
export const Modal = {
  props: { titulo: String },
  emits: ['fechar'],
  setup(_, { emit }) {
    const cx = ref(null), antes = document.activeElement;
    const esc = (e) => { if (e.key === 'Escape' && [...document.querySelectorAll('.modal')].at(-1) === cx.value) { e.stopPropagation(); emit('fechar'); } };
    onMounted(() => { document.addEventListener('keydown', esc); if (!cx.value.contains(document.activeElement)) ((matchMedia('(pointer: fine)').matches && cx.value.querySelector('[autofocus]')) || cx.value).focus({ preventScroll: true }); }); // no celular o campo não recebe o foco: abriria o teclado
    onUnmounted(() => { document.removeEventListener('keydown', esc); if (antes?.isConnected) antes.focus({ preventScroll: true }); });
    return { cx };
  },
  template: `
  <div class="modal-fundo" @click.self="$emit('fechar')">
    <div ref="cx" class="modal" role="dialog" aria-modal="true" :aria-label="titulo" tabindex="-1">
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
  setup() { document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ui.conf?.res(false); }); return { ui }; },
  template: `
  <div v-if="ui.conf" class="modal-fundo conf-fundo" @click.self="ui.conf.res(false)">
    <div class="modal conf" role="alertdialog" aria-modal="true" :aria-label="ui.conf.titulo">
      <h2>{{ ui.conf.titulo }}</h2>
      <p v-if="ui.conf.texto" class="conf-txt">{{ ui.conf.texto }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ui.conf.res(false)">Cancelar</button><button class="btn" :class="ui.conf.perigo ? 'perigo-cheio' : 'primario'" @click="ui.conf.res(true)">{{ ui.conf.ok }}</button></div>
    </div>
  </div>`
};

// Checagem antes de concluir (v2.24.0): todas as perguntas marcadas liberam "Sim, concluir"; não há "pular".
// Uso: if (!(await checar({ titulo, perguntas }))) return;  — "Ainda não" (ou tocar fora) devolve false e o item fica aberto.
// alternativa: texto de um botão que conclui sem as perguntas (ex.: "A Lavinia deu"); devolve 'alt'
export function checar({ titulo = 'Antes de concluir', perguntas = [], alternativa = '', marc = null, aoMarcar = null, lav = [], abrir = [] } = {}) {
  return new Promise((res) => { ui.check = { titulo, perguntas, alternativa, marc: marc || perguntas.map(() => false), aoMarcar, lav, abrir, por(i, v) { this.marc[i] = v; aoMarcar?.(i, v); }, res: (v) => { ui.check = null; if (v === false) avisar('Fica aberta. Volte quando terminar.'); res(v); } }; });
}
export const Checagem = {
  setup() { return { ui }; },
  template: `
  <div v-if="ui.check" class="modal-fundo conf-fundo" @click.self="ui.check.res(false)">
    <div class="modal conf chk" role="alertdialog" aria-modal="true" :aria-label="ui.check.titulo">
      <h2>{{ ui.check.titulo }}</h2>
      <p class="conf-txt">Só conclui com tudo marcado.</p>
      <div v-for="(q, i) in ui.check.perguntas" :key="i" class="chk-l"><button class="chk-q" :class="{ on: ui.check.marc[i] }" role="checkbox" :aria-checked="!!ui.check.marc[i]" @click="ui.check.por(i, !ui.check.marc[i])"><i>{{ ui.check.marc[i] === 'L' ? 'L' : ui.check.marc[i] ? '✓' : '' }}</i>{{ q }}</button>
        <button v-if="ui.check.lav[i]" class="btn" :aria-pressed="ui.check.marc[i] === 'L'" :aria-label="'Lavinia fez: ' + q" @click="ui.check.por(i, ui.check.marc[i] === 'L' ? false : 'L')">L</button>
        <button v-if="ui.check.abrir[i]" class="btn" @click="ui.check.abrir[i](); ui.check.res(null)">Abrir</button></div>
      <div class="chk-acoes"><button class="btn primario" :disabled="!ui.check.marc.every(Boolean)" @click="ui.check.res(true)">Sim, concluir</button>
        <button v-if="ui.check.alternativa" class="btn" @click="ui.check.res('alt')">{{ ui.check.alternativa }}</button>
        <button class="btn" @click="ui.check.res(false)">Ainda não, vou fazer agora</button></div>
    </div>
  </div>`
};
