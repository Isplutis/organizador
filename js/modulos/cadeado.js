// Cadeado: abre os dados cifrados (Saúde e Finanças) com a senha de Finanças ou com a digital.
import { ref } from '../../lib/vue.esm-browser.prod.js';
import * as C from '../servicos/cripto-servico.js';

export const Cadeado = {
  props: { titulo: { type: String, default: 'Dados protegidos' } },
  setup() {
    const senha = ref(''), erro = ref(''), ocupado = ref(false), digital = C.temDigital();
    async function abrir() { if (!senha.value) return; ocupado.value = true; erro.value = ''; try { await C.desbloquear(senha.value); senha.value = ''; } catch (x) { erro.value = x.message; } ocupado.value = false; }
    async function porDigital() { erro.value = ''; try { await C.desbloquearDigital(); } catch (x) { erro.value = x.name === 'NotAllowedError' ? 'Digital cancelada.' : x.message; } }
    return { senha, erro, ocupado, digital, abrir, porDigital };
  },
  template: `
  <div class="di-cad">
    <b>🔒 {{ titulo }}</b>
    <p class="dica ajuda">Usa a mesma senha de Finanças.</p>
    <div class="linha"><input type="password" v-model="senha" placeholder="Senha" class="cresce" @keyup.enter="abrir"><button class="btn primario" :disabled="ocupado" @click="abrir">Abrir</button></div>
    <button v-if="digital" class="btn" @click="porDigital">Usar digital</button>
    <p v-if="erro" class="erro">{{ erro }}</p>
  </div>`
};
