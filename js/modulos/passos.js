// Janela passo a passo (1 pergunta por tela) usada no "Como vai ser seu dia?" e na revisão da noite.
export default {
  props: { titulo: String, total: Number, passo: Number, fechar: { type: String, default: 'Agora não' }, concluir: { type: String, default: 'Concluir' }, pulavel: { type: Boolean, default: true } },
  emits: ['update:passo', 'fechar', 'concluir'],
  template: `
  <div class="pz-fundo" @click.self="$emit('fechar')">
    <div class="pz" role="dialog" aria-modal="true" :aria-label="titulo">
      <div class="pz-topo"><span>{{ titulo }}</span><button class="pz-x" @click="$emit('fechar')">{{ fechar }}</button></div>
      <div class="pz-pts"><i v-for="n in total" :key="n" :class="{ on: n <= passo }"></i></div>
      <div class="pz-corpo"><slot></slot></div>
      <div class="pz-pe">
        <button v-if="passo > 1" class="btn" @click="$emit('update:passo', passo - 1)">‹ Voltar</button>
        <span class="espaco"></span>
        <button v-if="passo < total && pulavel" class="btn pz-pular" @click="$emit('update:passo', passo + 1)">Pular</button>
        <button v-if="passo < total" class="btn primario" @click="$emit('update:passo', passo + 1)">Próximo ›</button>
        <button v-else class="btn primario" @click="$emit('concluir')">{{ concluir }}</button>
      </div>
    </div>
  </div>`
};
