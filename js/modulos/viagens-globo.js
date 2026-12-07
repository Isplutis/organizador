// Globo interativo (Viagens): gira sozinho, arrasta com o dedo, toque num país para escolher.
// O mapa (lib/geo.js) vem junto com o app e funciona sem internet; só é carregado quando esta tela abre.
import { ref, watch, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { STATUS } from '../servicos/viagens-servico.js';

let geo = null; // { d3, paises, nomes } — carregado uma vez
export async function carregarMapa() {
  if (geo) return geo;
  const m = await import('../../lib/geo.js');
  const paises = m.topojson.feature(m.MUNDO, m.MUNDO.objects.countries).features.map((f) => { f.chave = f.id || 'x-' + f.properties.name; return f; });
  geo = { d3: m.d3, paises, nomes: Object.fromEntries(paises.map((f) => [f.chave, m.NOMES_PT[f.chave] || f.properties.name])) };
  return geo;
}

export default {
  props: { status: Object, sel: String },
  emits: ['sel', 'pronto'],
  setup(props, { emit, expose }) {
    const cv = ref(null), erro = ref(''), carregando = ref(true), auto = ref(true), coord = ref('');
    let G = null, proj = null, path = null, grat = null, ctx = null, W = 720, R = 0, alvoRot = null, raf = 0, arrastando = false, p0 = null, r0 = null, moveu = false, ultimo = 0;
    const COR = Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.cor]));
    function desenhar() {
      ctx.clearRect(0, 0, W, W);
      const g = ctx.createRadialGradient(W * 0.42, W * 0.38, R * 0.1, W / 2, W / 2, R);
      g.addColorStop(0, '#1B2A33'); g.addColorStop(1, '#0C141A');
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); path(grat); ctx.strokeStyle = 'rgba(111,179,200,.12)'; ctx.lineWidth = 1; ctx.stroke();
      for (const f of G.paises) {
        const st = props.status?.[f.chave], on = f.chave === props.sel;
        ctx.beginPath(); path(f);
        ctx.fillStyle = st ? COR[st] + (on ? 'ff' : 'b3') : (on ? 'rgba(242,162,74,.35)' : 'rgba(236,230,220,.07)'); ctx.fill();
        ctx.strokeStyle = on ? '#F2A24A' : 'rgba(156,211,228,.35)'; ctx.lineWidth = on ? 2.5 : 0.8; ctx.stroke();
      }
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.strokeStyle = 'rgba(111,179,200,.5)'; ctx.lineWidth = 2; ctx.stroke();
      const r = proj.rotate(); coord.value = `LAT ${(-r[1]).toFixed(1)}° · LON ${(-r[0]).toFixed(1)}°`;
    }
    function quadro(t) {
      raf = requestAnimationFrame(quadro);
      if (document.hidden) return;
      if (alvoRot) { const r = proj.rotate(), k = 0.12, nr = [r[0] + (alvoRot[0] - r[0]) * k, r[1] + (alvoRot[1] - r[1]) * k]; proj.rotate(nr); if (Math.abs(alvoRot[0] - nr[0]) < 0.3 && Math.abs(alvoRot[1] - nr[1]) < 0.3) alvoRot = null; }
      else if (auto.value && !arrastando && !reduzir) { if (t - ultimo < 30) return; ultimo = t; const r = proj.rotate(); proj.rotate([r[0] + 0.25, r[1]]); }
      else if (!arrastando && !precisa) return;
      precisa = false; desenhar();
    }
    let precisa = true; const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pos = (e) => { const b = cv.value.getBoundingClientRect(); return [(e.clientX - b.left) * W / b.width, (e.clientY - b.top) * W / b.height]; };
    const baixo = (e) => { e.preventDefault(); arrastando = true; moveu = false; p0 = pos(e); r0 = proj.rotate(); alvoRot = null; cv.value.setPointerCapture(e.pointerId); };
    const mover = (e) => { if (!arrastando) return; const p = pos(e), dx = p[0] - p0[0], dy = p[1] - p0[1]; if (Math.abs(dx) + Math.abs(dy) > 6) moveu = true; proj.rotate([r0[0] + dx * 0.28, Math.max(-80, Math.min(80, r0[1] - dy * 0.28))]); };
    const cima = (e) => { if (!arrastando) return; arrastando = false; precisa = true; if (!moveu) escolherEm(pos(e)); };
    function escolherEm(p) { const ll = proj.invert(p); if (!ll) return; const f = G.paises.find((x) => G.d3.geoContains(x, ll)); if (f) emit('sel', { id: f.chave, nome: G.nomes[f.chave] }); }
    function irPara(id) { const f = G?.paises.find((x) => x.chave === id); if (!f) return; const c = G.d3.geoCentroid(f); alvoRot = [-c[0], -c[1]]; auto.value = false; }
    const girar = () => { auto.value = !auto.value; precisa = true; };
    watch(() => [props.status, props.sel], () => { precisa = true; }, { deep: true });
    expose({ irPara });
    onMounted(async () => {
      try {
        G = await carregarMapa();
        const c = cv.value; if (!c) return;
        ctx = c.getContext('2d'); W = c.width; R = W / 2 - 18;
        proj = G.d3.geoOrthographic().scale(R).translate([W / 2, W / 2]).clipAngle(90).rotate([50, 15]);
        path = G.d3.geoPath(proj, ctx); grat = G.d3.geoGraticule10();
        carregando.value = false; emit('pronto', G); raf = requestAnimationFrame(quadro);
        if (props.sel) irPara(props.sel);
      } catch (e) { console.error(e); erro.value = 'Não deu para abrir o mapa. Recarregue o app.'; carregando.value = false; }
    });
    onUnmounted(() => cancelAnimationFrame(raf));
    return { cv, erro, carregando, auto, coord, girar, baixo, mover, cima, irPara };
  },
  template: `
  <div class="vg-globo">
    <canvas ref="cv" width="720" height="720" role="img" aria-label="Globo: arraste para girar, toque num país para escolher" @pointerdown="baixo" @pointermove="mover" @pointerup="cima" @pointercancel="cima"></canvas>
    <p v-if="carregando" class="vg-globo-msg">Abrindo o mapa…</p>
    <p v-if="erro" class="vg-globo-msg">{{ erro }}</p>
    <div class="vg-globo-rodape"><small class="num">{{ coord }}</small><button class="vg-girar" :class="{ on: auto }" :aria-pressed="String(auto)" @click="girar">{{ auto ? '⟳ girando' : '⟳ girar' }}</button></div>
  </div>`
};
