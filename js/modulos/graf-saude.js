// Gráficos da Saúde (v2.48.0): barras, linhas com faixas e a linha do tempo do estresse, desenhados na largura da tela.
// Só números e textos fixos do app entram no SVG (v-html).
import { ref, computed, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { somaDias, pd } from '../servicos/rotina-servico.js';
import { FAIXAS } from '../servicos/relogio-servico.js';

export const CORES = ['#4AA8F0', '#5CC46A', '#F3CF45', '#F0803C'];
export const NIVEIS = ['Relaxado', 'Baixo', 'Moderado', 'Alto'];
const dd = (s) => s.slice(8) + '/' + s.slice(5, 7), sem = (s) => pd(s).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
const teto = (m) => { const p = 10 ** Math.floor(Math.log10(m || 1)); return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((v) => v >= m) || m; };
export const diasAte = (fim, n) => Array.from({ length: n }, (_, i) => somaDias(fim, i - n + 1));
const ler = (k, x) => (typeof k === 'function' ? k(x || {}) : x?.[k]);

function base({ W, H, dias, dia, f }, mn, mx) {
  const L = 46, T = 20, B = H - 22, w = (W - L) / dias.length, y = (v) => B - (v - mn) / (mx - mn) * (B - T); let o = '';
  for (const v of [mn, (mn + mx) / 2, mx]) o += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#37312b"/><text x="0" y="${y(v) + 4}">${f(v)}</text>`;
  const passo = Math.ceil(dias.length / Math.max(3, Math.floor((W - L) / 58)));
  dias.forEach((d, i) => { if ((dias.length - 1 - i) % passo === 0) o += `<text x="${Math.min(L + w * (i + .5), W - 15)}" y="${H - 4}" text-anchor="middle"${d === dia ? ' class="sel"' : ''}>${dias.length <= 7 ? sem(d) : dd(d)}</text>`; });
  return { L, T, B, w, y, o, toque: dias.map((d, i) => `<rect data-dia="${d}" x="${L + w * i}" y="0" width="${w}" height="${H}" fill="transparent"/>`).join('') };
}
export function barras(p) {
  const { W, dias, dia, D, series, meta, max, f, rot } = p, val = (d) => series.map(([k, c]) => [ler(k, D[d]) || 0, typeof c === 'function' ? c(D[d] || {}) : c]);
  const mx = max || teto(Math.max(meta || 0, ...dias.map((d) => val(d).reduce((a, [v]) => a + v, 0)))), b = base(p, 0, mx); let o = b.o;
  dias.forEach((d, i) => {
    let ac = 0; const g = Math.min(b.w * .22, 8);
    for (const [q, c] of val(d)) { if (!q) continue; const y1 = b.y(ac + q), h = b.y(ac) - y1; ac += q; o += `<rect x="${b.L + b.w * i + g / 2}" y="${y1}" width="${Math.max(1, b.w - g)}" height="${Math.max(0, h - (series.length > 1 ? 1 : 0))}" fill="${c}" opacity="${d === dia ? 1 : .72}"/>`; }
    if (d === dia && ac && rot !== false) o += `<text class="val" x="${Math.min(W - 4, Math.max(b.L + 20, b.L + b.w * (i + .5)))}" y="${b.y(ac) - 6}" text-anchor="${i > dias.length - 4 ? 'end' : 'middle'}">${rot ? rot(D[d]) : f(ac)}</text>`;
  });
  if (meta) o += `<line x1="${b.L}" x2="${W}" y1="${b.y(meta)}" y2="${b.y(meta)}" stroke="#ffd98a" stroke-width="1.5" stroke-dasharray="5 4"/>`;
  return o + b.toque;
}
export function linha(p) {
  const { W, dias, dia, D, series: [[k, cor]], faixas, f } = p, vs = dias.map((d) => ler(k, D[d])).filter((v) => v != null);
  const mn = Math.min(p.min ?? 0, ...vs), mx = p.max ? Math.max(p.max, ...vs) : teto(Math.max(1, ...vs)), b = base(p, mn, mx); let o = '';
  if (faixas) FAIXAS[faixas].slice(0, -1).forEach((r, i) => { const y0 = Math.max(mn, r[0]), y1 = Math.min(mx, FAIXAS[faixas][i + 1][0]); if (y1 > y0) o += `<rect x="${b.L}" y="${b.y(y1)}" width="${W - b.L}" height="${b.y(y0) - b.y(y1)}" fill="${r[2]}" opacity=".16"/>`; });
  o += b.o; let t = '', ant = false;
  const x = (i) => b.L + b.w * (i + .5);
  dias.forEach((d, i) => { const v = ler(k, D[d]); if (v == null) { ant = false; return; } t += (ant ? 'L' : 'M') + x(i) + ' ' + b.y(v); ant = true; });
  o += `<path d="${t}" fill="none" stroke="${cor}" stroke-width="2.5" stroke-linejoin="round"/>`;
  dias.forEach((d, i) => { const v = ler(k, D[d]); if (v == null) return; if (dias.length <= 30 || d === dia) o += `<circle cx="${x(i)}" cy="${b.y(v)}" r="${d === dia ? 6 : 3}" fill="${d === dia ? '#ECE6DC' : cor}"/>`; if (d === dia) o += `<text class="val" x="${x(i)}" y="${b.y(v) - 11}" text-anchor="${i > dias.length - 4 ? 'end' : 'middle'}">${f(v)}</text>`; });
  return o + b.toque;
}
let nGrad = 0;
export function curva({ W, H, pontos, id }) {
  const T = 8, B = H - 30, x = (h) => h / 24 * W, y = (v) => B - v / 100 * (B - T);
  let o = `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${B}" y2="${T}">${CORES.map((c, i) => `<stop offset="${i * 25 + 4}%" stop-color="${c}"/><stop offset="${i * 25 + 21}%" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;
  for (const v of [25, 50, 75]) o += `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#37312b"/>`;
  NIVEIS.forEach((n, i) => { o += `<text x="0" y="${y(i * 25 + 12) + 4}">${n}</text>`; });
  o += `<line x1="0" x2="${W}" y1="${B}" y2="${B}" stroke="#6b5f52"/>`;
  for (const h of [0, 6, 12, 18, 24]) o += `<text x="${x(h)}" y="${H - 10}" text-anchor="${h ? h === 24 ? 'end' : 'middle' : 'start'}">${String(h).padStart(2, '0')}:00</text>`;
  let t = '', a = null; for (const q of pontos) { t += (a != null && q.h - a < .4 ? 'L' : 'M') + x(q.h).toFixed(1) + ' ' + y(q.v).toFixed(1); a = q.h; }
  return o + `<path d="${t}" fill="none" stroke="url(#${id})" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`;
}
const TIPOS = { barras, linha, curva };

export const Graf = {
  props: { tipo: String, titulo: String, D: Object, dias: Array, dia: String, series: Array, f: { type: Function, default: (v) => String(v) }, meta: Number, min: Number, max: Number, faixas: String, rot: { default: null }, pontos: Array, H: { type: Number, default: 210 } },
  emits: ['dia'],
  setup(p, { emit }) {
    const el = ref(null), W = ref(320), id = 'svg' + (++nGrad); let ro;
    onMounted(() => { ro = new ResizeObserver(() => { const w = el.value?.clientWidth; if (w) W.value = w; }); ro.observe(el.value); });
    onUnmounted(() => ro?.disconnect());
    const html = computed(() => TIPOS[p.tipo]({ ...p, W: W.value, id }));
    const toque = (e) => { const d = e.target.dataset?.dia; if (d) emit('dia', d); };
    return { el, W, html, toque };
  },
  template: `<div ref="el" class="rl-graf"><svg :viewBox="'0 0 ' + W + ' ' + H" :style="{ height: H + 'px' }" role="img" :aria-label="titulo" v-html="html" @click="toque"></svg></div>`
};
