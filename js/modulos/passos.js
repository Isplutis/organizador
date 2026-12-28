// Diário de campo: o Bom dia e a Revisão da noite em páginas que viram (v2.53.0). No PC, caderno aberto com duas partes; no celular, uma por vez.
// Cada página existe uma vez só. A virada gira a página inteira até ficar de pé e depois a de trás até deitar: sem cópias nem 3D aninhado (travava no celular).
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';

const IC = {
  lua: '<path d="M19 14.5A8 8 0 1 1 10 4a6.5 6.5 0 0 0 9 10.500z"/>', cel: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  rel: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l3 2M5 3 2.5 5.500M19 3l2.5 2.500"/>', sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  casa: '<path d="M3 11.5 12 4l9 7.500M5.5 10v10h13V10M10 20v-6h4v6"/>', folga: '<path d="M3 20c5-2 13-2 18 0M12 19c0-5-.5-8 1-12M13 7c-3-3-7-2-8 1 3-1 5-1 8-1zm0 0c3-3 7-2 8 1-3-1-5-1-8-1zm0 0c-3 1-4 3-4 6 2-3 3-4 4-6zm0 0c2 1 4 3 4 6-1-3-3-4-4-6z"/>',
  doente: '<path d="M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0zM12 9v8"/>', pena: '<path d="M4 20C6 11 12 4 20 3c1 8-5 13-13 14M4 20l9-10"/>', corta: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 8l12 10M8 16 20 6"/>',
  est: '<path d="m12 3 2.7 5.8 6.3.8-4.6 4.3 1.2 6.200L12 17l-5.6 3.1 1.2-6.200L3 9.600l6.3-.8z"/>', selo: '<path d="M9 13V9a3 3 0 1 1 6 0v4l4 2v3H5v-3zM5 21h14"/>', gota: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
  pata: '<ellipse cx="12" cy="16" rx="4.5" ry="3.7"/><circle cx="5.5" cy="11" r="1.6"/><circle cx="9.5" cy="6.5" r="1.7"/><circle cx="14.5" cy="6.5" r="1.7"/><circle cx="18.5" cy="11" r="1.6"/>',
  moeda: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9c-1-1.3-5-1.3-5 .8 0 2.4 5 1.5 5 4 0 2.2-4 2.2-5 .7M12 6.500v11"/>', balao: '<path d="M4 5h16v11H11l-4 4v-4H4z"/>'
};
export const ic = (n) => `<svg class="dc-ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
// relógio desenhado que acompanha o horário escolhido (minutos do dia)
export function relogio(m) {
  const T = Math.PI * 2, p = (a, r) => `${(60 + r * Math.sin(a)).toFixed(1)} ${(60 - r * Math.cos(a)).toFixed(1)}`;
  const marcas = Array.from({ length: 12 }, (_, i) => `<path d="M${p(i * T / 12, i % 3 ? 47 : 43)}L${p(i * T / 12, 50)}" stroke-width="${i % 3 ? 1.2 : 2.6}"/>`).join('');
  return `<svg class="dc-relogio" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 5C91 4 116 29 115 60S91 116 60 115 4 91 5 60 29 6 60 5z"/><path d="M60 9C89 8 112 31 111 60S89 112 60 111 8 89 9 60 31 10 60 9z" stroke-width=".7"/>${marcas}<path d="M60 60L${p(m / 720 * T, 25)}" stroke-width="4"/><path d="M60 60L${p(m % 60 / 60 * T, 39)}" stroke-width="2.4"/><circle cx="60" cy="60" r="3" fill="currentColor"/></svg>`;
}
// Rascunho neste aparelho: fechar o app no meio não apaga o que foi preenchido
export const rascunho = {
  ler(k, dia) { try { const r = JSON.parse(localStorage.getItem('rascunho-' + k)); return r?.dia === dia ? r.v : null; } catch { return null; } },
  gravar(k, dia, v) { try { localStorage.setItem('rascunho-' + k, JSON.stringify({ dia, v })); } catch { /* sem espaço: segue sem rascunho */ } },
  apagar(k) { try { localStorage.removeItem('rascunho-' + k); } catch { /* ok */ } }
};

export default {
  props: { livro: String, titulo: String, partes: Array, passo: Number, fechar: String, etiqueta: String },
  emits: ['update:passo', 'fechar'],
  setup(props, { emit }) {
    const mq = matchMedia('(min-width: 1080px) and (min-height: 600px)'), calmo = matchMedia('(prefers-reduced-motion: reduce)');
    const largo = ref(mq.matches), livroEl = ref(null), pos = ref(0);
    const destino = ref(0); // abas e número da página mudam quando a virada começa; pos só muda quando ela termina
    watch(pos, (n) => { destino.value = n; }, { flush: 'sync' });
    const porVez = computed(() => (largo.value ? 2 : 1));
    // Uma folha tem frente (direita) e verso (esquerda, só no PC). No PC a parte 1 fica no verso da folha 0, que já começa virada.
    const folhas = computed(() => {
      const n = props.partes.length;
      return largo.value ? Array.from({ length: Math.ceil((n + 1) / 2) }, (_, j) => ({ j, f: j ? 2 * j - 1 : -1, v: 2 * j < n ? 2 * j : -1 })) : props.partes.map((_, j) => ({ j, f: j, v: -1 }));
    });
    const ult = computed(() => Math.ceil(props.partes.length / porVez.value) - 1);
    // folhas antes de "base" estão viradas para a esquerda
    const base = computed(() => pos.value + (largo.value ? 1 : 0));
    const naTela = (i) => i >= 0 && Math.floor(i / porVez.value) === pos.value;
    const abaAtiva = (i) => Math.floor(i / porVez.value) === destino.value;
    const onde = computed(() => { const a = destino.value * porVez.value + 1, n = props.partes.length; return (porVez.value > 1 && a < n ? `Páginas ${a} e ${a + 1}` : `Página ${a}`) + ` de ${n}`; });
    const lados = (j) => { const el = livroEl.value?.querySelector(`[data-folha="${j}"]`); return el ? { el, f: el.querySelector('.dc-f'), v: el.querySelector('.dc-v') } : null; };

    let mov = null, g = null, semClique = -1e3;
    // t: 0 = deitada à direita, 1 = deitada à esquerda
    function gira(m, t) {
      m.t = t; const a = t * 180, dir = a < 90, s = Math.sin(t * Math.PI);
      m.f.style.visibility = dir ? 'visible' : 'hidden'; m.v.style.visibility = dir ? 'hidden' : 'visible';
      m.f.style.transform = `perspective(1800px) rotateY(${-Math.min(a, 90)}deg)`; m.v.style.transform = `perspective(1800px) rotateY(${180 - Math.max(a, 90)}deg)`;
      m.f.lastElementChild.style.opacity = m.v.lastElementChild.style.opacity = s * .5;
    }
    function limpa(m) { m.el.classList.remove('voa'); for (const x of [m.f, m.v]) { x.style.visibility = x.style.transform = ''; x.lastElementChild.style.opacity = ''; } }
    function prepara(para) {
      const frente = para > pos.value, m = lados(frente ? base.value : para + (largo.value ? 1 : 0)); if (!m) return null;
      Object.assign(m, { para, frente }); m.el.classList.add('voa'); gira(m, frente ? 0 : 1); return m;
    }
    function solta(m, ate, parte) {
      const de = m.t, dur = calmo.matches ? 0 : Math.max(120, 480 * Math.abs(ate - de)), suave = de === 0 || de === 1; let t0 = null;
      m.fim = async () => {
        if (mov !== m) return; mov = null; const foi = (m.frente ? 1 : 0) === ate;
        if (foi) { pos.value = m.para; emit('update:passo', parte ?? m.para * porVez.value); await nextTick(); for (const r of livroEl.value?.querySelectorAll('.dc-pag:not([inert]) .dc-rola') || []) r.scrollTop = 0; }
        limpa(m);
      };
      mov = m; destino.value = (m.frente ? 1 : 0) === ate ? m.para : pos.value; if (!dur) return m.fim();
      requestAnimationFrame(function q(t) {
        if (mov !== m) return; t0 ??= t; const k = Math.min(1, (t - t0) / dur), e = suave ? k * k * (3 - 2 * k) : 1 - (1 - k) ** 2;
        gira(m, de + (ate - de) * e); if (k < 1) requestAnimationFrame(q); else m.fim();
      });
    }
    function vai(n, parte) { if (mov || g?.m || n < 0 || n > ult.value || n === pos.value) return; const m = prepara(n); if (m) solta(m, m.frente ? 1 : 0, parte); }
    const irParte = (i) => vai(Math.floor(i / porVez.value), i);

    // Deslize: só conta se for claramente horizontal; o campo em edição e as bordas da tela (gesto voltar do Android) ficam de fora
    function desce(e) {
      if (!e.isPrimary || e.button || mov || (e.target === document.activeElement && e.target.matches('input')) || e.target.closest('.dc-abas') || e.clientX < 20 || e.clientX > innerWidth - 20) return;
      g = { x: e.clientX, y: e.clientY, id: e.pointerId, ux: e.clientX, ut: e.timeStamp, v: 0, k: 0 };
    }
    function move(e) {
      if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.m) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { g = null; return; }
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        const para = pos.value + (dx < 0 ? 1 : -1), m = para < 0 || para > ult.value ? null : prepara(para); if (!m) { g = null; return; }
        try { livroEl.value.setPointerCapture(e.pointerId); } catch { /* ok */ }
        document.activeElement?.blur?.(); Object.assign(g, { m, dir: dx < 0 ? 1 : -1, x: e.clientX });
      }
      if (e.timeStamp > g.ut) { g.v = (e.clientX - g.ux) / (e.timeStamp - g.ut); g.ux = e.clientX; g.ut = e.timeStamp; }
      g.k = Math.min(1, Math.max(0, -(e.clientX - g.x) * g.dir / (livroEl.value.offsetWidth * (largo.value ? 1.7 : 1))));
      if (!g.raf) g.raf = requestAnimationFrame(() => { if (g?.m) { g.raf = 0; gira(g.m, g.dir > 0 ? g.k : 1 - g.k); } });
    }
    function larga(e) {
      if (!g || e.pointerId !== g.id) return; const { m, dir, k, v, raf } = g; g = null; if (!m) return;
      cancelAnimationFrame(raf); semClique = performance.now(); const passa = e.type !== 'pointercancel' && (k > .28 || (-v * dir > .35 && k > .04)); solta(m, passa === (dir > 0) ? 1 : 0);
    }
    const clique = (e) => { if (performance.now() - semClique < 250) { e.stopPropagation(); e.preventDefault(); } }; // soltar o dedo sobre um botão não aciona o botão
    const tecla = (e) => { if (e.target.matches?.('input')) return; if (e.key === 'ArrowRight') vai(pos.value + 1); if (e.key === 'ArrowLeft') vai(pos.value - 1); };
    const mudou = () => { if (mov) { limpa(mov); mov = null; } if (g?.m) limpa(g.m); g = null; largo.value = mq.matches; pos.value = Math.floor(props.passo / porVez.value); };
    watch(() => props.passo, (i) => { const n = Math.floor(i / porVez.value); if (!mov && n !== pos.value) pos.value = n; }, { immediate: true });
    const ev = [[window, 'pointermove', move], [window, 'pointerup', larga], [window, 'pointercancel', larga], [window, 'keydown', tecla], [mq, 'change', mudou]];
    onMounted(() => { ev.forEach(([a, n, f]) => a.addEventListener(n, f)); livroEl.value.addEventListener('click', clique, true); });
    onUnmounted(() => { mov = null; ev.forEach(([a, n, f]) => a.removeEventListener(n, f)); });
    return { ic, largo, livroEl, pos, folhas, ult, base, naTela, abaAtiva, onde, vai, irParte, desce };
  },
  template: `
  <div class="pz-fundo dc" :class="[livro, { largo }]" role="dialog" aria-modal="true" :aria-label="titulo">
    <div class="dc-topo"><b>{{ titulo }}</b><button @click="$emit('fechar')">{{ fechar }}</button></div>
    <div class="dc-mesa"><div class="dc-livro" ref="livroEl" @pointerdown="desce">
      <div class="dc-capa"></div>
      <template v-if="largo"><div class="dc-fecho"></div><div class="dc-etiq">{{ etiqueta }}</div></template>
      <nav class="dc-abas" aria-label="Partes do diário"><button v-for="(p, i) in partes" :key="p.k" :aria-current="abaAtiva(i) ? 'page' : null" @click="irParte(i)"><span v-html="ic(p.ic)"></span>{{ p.aba }}</button></nav>
      <div class="dc-resto"></div><div class="dc-resto dc-esq"></div>
      <div v-for="h in folhas" :key="h.j" class="dc-folha" :data-folha="h.j" :class="{ 'dc-dir': h.j === base, 'dc-prox': h.j === base + 1, 'dc-esq': h.j === base - 1, 'dc-ant': h.j === base - 2 }">
        <section class="dc-pag dc-f" :inert="!naTela(h.f)"><template v-if="h.f >= 0"><div class="dc-rola"><slot :k="partes[h.f].k"></slot></div><div class="dc-num">{{ h.f + 1 }}</div></template><div class="dc-luz"></div></section>
        <section class="dc-pag dc-v" :inert="!naTela(h.v)"><template v-if="h.v >= 0"><div class="dc-rola"><slot :k="partes[h.v].k"></slot></div><div class="dc-num">{{ h.v + 1 }}</div></template><div class="dc-luz"></div></section>
      </div>
    </div></div>
    <div class="dc-pe"><button :disabled="!pos" @click="vai(pos - 1)">‹ Voltar</button><span aria-live="polite">{{ onde }}</span><button class="vai" :disabled="pos >= ult" @click="vai(pos + 1)">Próxima ›</button></div>
  </div>`
};
