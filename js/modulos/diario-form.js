// Formulário do diário (revisão da noite e aba Diário) + cadeado para abrir com a senha de Finanças.
import { ref } from '../../lib/vue.esm-browser.prod.js';
import * as D from '../servicos/diario-servico.js';
import * as C from '../servicos/cripto-servico.js';

export const Cadeado = {
  setup() {
    const senha = ref(''), erro = ref(''), ocupado = ref(false), digital = C.temDigital();
    async function abrir() { if (!senha.value) return; ocupado.value = true; erro.value = ''; try { await C.desbloquear(senha.value); senha.value = ''; } catch (x) { erro.value = x.message; } ocupado.value = false; }
    async function porDigital() { erro.value = ''; try { await C.desbloquearDigital(); } catch (x) { erro.value = x.name === 'NotAllowedError' ? 'Digital cancelada.' : x.message; } }
    return { senha, erro, ocupado, digital, abrir, porDigital };
  },
  template: `
  <div class="di-cad">
    <b>🔒 Diário protegido</b>
    <p class="dica ajuda">Usa a mesma senha de Finanças.</p>
    <div class="linha"><input type="password" v-model="senha" placeholder="Senha" class="cresce" @keyup.enter="abrir"><button class="btn primario" :disabled="ocupado" @click="abrir">Abrir</button></div>
    <button v-if="digital" class="btn" @click="porDigital">Usar digital</button>
    <p v-if="erro" class="erro">{{ erro }}</p>
  </div>`
};

const Escala = {
  props: { modelValue: Number, rot: String, baixo: String, alto: String },
  emits: ['update:modelValue'],
  template: `<div class="di-esc"><span class="di-rot">{{ rot }}</span><div class="di-pts"><small>{{ baixo }}</small><button v-for="n in 5" :key="n" :class="{ on: modelValue >= n }" @click="$emit('update:modelValue', modelValue===n ? 0 : n)" :aria-label="rot + ' ' + n">{{ n }}</button><small>{{ alto }}</small></div></div>`
};

export default {
  components: { Escala },
  props: { e: Object, sonoTxt: String, parte: { type: String, default: '' } },
  setup(props) {
    const alternar = (s) => { if (!Array.isArray(props.e.sentimentos)) props.e.sentimentos = []; const l = props.e.sentimentos, i = l.indexOf(s); if (i >= 0) l.splice(i, 1); else l.push(s); };
    return { H: D.HUMORES, S: D.SENTIMENTOS, alternar };
  },
  template: `
  <div class="di-form">
    <template v-if="!parte || parte==='humor'">
      <h3 v-if="parte" class="pz-perg">Como foi seu humor hoje?</h3><div v-else class="di-rot">Humor do dia</div>
      <div class="di-hum"><button v-for="h in H" :key="h.v" :class="{ on: e.humor===h.v }" @click="e.humor = e.humor===h.v ? 0 : h.v" :aria-label="h.n"><span>{{ h.ic }}</span><small>{{ h.n }}</small></button></div>
      <div class="di-rot">Como me senti</div>
      <div class="dp-chips di-sent"><button v-for="s in S" :key="s" :class="{ on: (e.sentimentos || []).includes(s) }" @click="alternar(s)">{{ s }}</button></div>
    </template>
    <template v-if="!parte || parte==='escalas'">
      <h3 v-if="parte" class="pz-perg">De 1 a 5…</h3>
      <Escala v-model="e.nota" rot="Nota do dia" baixo="ruim" alto="ótimo"></Escala>
      <Escala v-model="e.energia" rot="Energia" baixo="baixa" alto="alta"></Escala>
      <Escala v-model="e.sonoQ" :rot="'Sono da última noite' + (sonoTxt ? ' · ' + sonoTxt : '')" baixo="ruim" alto="ótimo"></Escala>
    </template>
    <template v-if="!parte || parte==='textos1'">
      <h3 v-if="parte" class="pz-perg">O que marcou o dia?</h3>
      <label class="campo">Conquistas — o que deu certo <textarea v-model="e.conquistas" rows="3"></textarea></label>
      <label class="campo">Desafios — o que foi difícil <textarea v-model="e.desafios" rows="3"></textarea></label>
    </template>
    <template v-if="!parte || parte==='textos2'">
      <h3 v-if="parte" class="pz-perg">Para fechar o dia</h3>
      <label class="campo">Sou grato por… <textarea v-model="e.gratidao" rows="2"></textarea></label>
      <label class="campo">Como foi o dia <textarea v-model="e.texto" rows="5" placeholder="Escreva livremente"></textarea></label>
    </template>
  </div>`
};
