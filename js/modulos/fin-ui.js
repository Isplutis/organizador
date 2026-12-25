// Finanças (v2.51.0): peças das telas (grupos com cor e ícone, etiqueta de ritmo, barra com a marca de hoje, nomes de meses).
import { fmtR } from '../servicos/fin-servico.js';

// grupo: [nome, cor, ícone de css/pixel.css]
export const GR = { mercado: ['Mercado', '#8FC27A', 'ic-comida'], transporte: ['Transporte', '#6FB4D2', 'ia-viagens'], lua: ['Lua', '#E2B6C4', 'ia-lua'], saude: ['Saúde', '#74CDB4', 'ia-saude'],
  alimentacao: ['Comer fora', '#F2A24A', 'ic-taverna'], compras: ['Compras', '#B9A0E6', 'ic-mochila'], lazer: ['Lazer e outros', '#D9C27A', 'ia-hobbies'] };
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const mesN = (m) => MESES[+m.slice(5, 7) - 1], mesC = (m) => mesN(m).slice(0, 3).toLowerCase(), mesL = (m) => mesN(m).toLowerCase();
export const mesAno = (m) => mesN(m) + ' de ' + m.slice(0, 4);
export const R = (n) => fmtR(n), R0 = R; // Finanças mostra sempre os centavos
export const cheio = (n) => fmtR(n).replace('R$ ', ''); // rótulo de gráfico: valor inteiro, sem o R$
export const fD = (s) => +s.slice(8, 10) + ' de ' + mesL(s);
export const campo = (v) => (v ? String(v).replace('.', ',') : v === 0 ? '0' : '');

export const Tag = { props: { r: Object }, template: `<span class="fn-tag" :class="r.k">{{ r.n }}</span>` };
export const Barra = {
  props: { v: Number, t: Number, m: { type: Number, default: null } }, // valor, teto e onde deveria estar hoje (0 a 1)
  computed: { w() { return this.t ? Math.max(0, Math.min(100, this.v / this.t * 100)) : this.v > 0 ? 100 : 0; } },
  template: `<div class="fn-bar" aria-hidden="true"><b :style="{ width: w + '%' }"></b><u v-if="m != null && t" :style="{ left: 'calc(' + m * 100 + '% - 1px)' }"></u></div>`
};
export const Icone = { props: { g: String }, setup: () => ({ GR }), template: `<span class="fn-ic" :style="{ '--c': GR[g][1] }"><span class="pxi" :class="GR[g][2]" aria-hidden="true"></span></span>` };
// colunas simples: itens [{ k, v, t (texto em cima), c (cor) }]
export const Colunas = {
  props: { itens: Array, alt: { type: Number, default: 90 } },
  computed: { mx() { return Math.max(1, ...this.itens.map((x) => x.v)); } },
  template: `<div class="fn-cols"><div v-for="x in itens" :key="x.k"><span class="n">{{ x.t }}</span><b :style="{ height: Math.max(0, x.v / mx * alt) + 'px', background: x.c }"></b>{{ x.k }}</div></div>`
};
