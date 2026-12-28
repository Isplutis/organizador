// Finanças: peças das telas (valor, meses e barra).
import { fmtR } from '../servicos/fin-servico.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesL = (m) => MESES[+m.slice(5, 7) - 1];
export const R = (n) => fmtR(n); // Finanças mostra sempre os centavos
export const fD = (s) => +s.slice(8, 10) + ' de ' + mesL(s);
export const Barra = {
  props: { v: Number, t: Number }, // valor e teto
  computed: { w() { return this.t ? Math.max(0, Math.min(100, this.v / this.t * 100)) : this.v > 0 ? 100 : 0; } },
  template: `<div class="fn-bar" aria-hidden="true"><b :style="{ width: w + '%' }"></b></div>`
};
