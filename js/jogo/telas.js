// Telas do jogo na barra de baixo que reaproveitam o Turno (o mesmo estado, seções diferentes).
import TurnoJogo from './turno.js';

export const TelaRefugio = {
  components: { TurnoJogo },
  emits: ['ir'],
  template: `<section class="tela-jogo"><TurnoJogo secao="refugio" @ir="$emit('ir', $event)"/></section>`
};

export const TelaRadio = {
  components: { TurnoJogo },
  emits: ['ir'],
  template: `<section class="tela-jogo"><TurnoJogo secao="radio" @ir="$emit('ir', $event)"/></section>`
};
