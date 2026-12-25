// Finanças › Ajustes (v2.51.0): plano, cartões, categorias e segurança.
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar } from '../ui.js';
import { AjCab, salvo } from './aj-ui.js';
import { lerValor } from '../servicos/fin-conta.js';
import * as F from '../servicos/fin-servico.js';
import Seguranca from './fin-seguranca.js';
import { abrirArquivoPlano } from './fin-plano.js';
import { AjBanco } from './fin-banco.js';
import { GR, campo, R0 } from './fin-ui.js';

export default {
  components: { AjCab, Seguranca, AjBanco }, props: { fin: Object, voltarTxt: String }, emits: ['sair', 'categoria', 'saldos'],
  setup(p) {
    const meta = ref(campo(p.fin.meta)), C = reactive(p.fin.cartoes.map((k) => ({ id: k.id, nome: k.nome, fe: String(k.fechamento || ''), ve: String(k.vencimento || '') })));
    async function salvarMeta() { const v = lerValor(meta.value); if (Number.isNaN(v)) return avisar('Não entendi a meta. Use 1234,56.'); await F.salvarMeta(v); salvo(); }
    async function salvarCartao(k) {
      const fe = +k.fe, ve = +k.ve, dia = (d) => Number.isInteger(d) && d >= 1 && d <= 31;
      if (!k.nome.trim() || !dia(fe) || !dia(ve)) return avisar('Preencha nome, fechamento e vencimento (dias de 1 a 31)');
      await F.salvarCartao(k.id, { nome: k.nome, fechamento: fe, vencimento: ve }); salvo();
    }
    const grupos = computed(() => Object.entries(GR).map(([k, g]) => ({ k, n: g[0], c: g[1], L: p.fin.cats.filter((c) => c.paiId === k) })));
    return { meta, C, salvarMeta, salvarCartao, grupos, importar: abrirArquivoPlano, R0 };
  },
  template: `
  <div class="ap fn">
    <AjCab :voltar="voltarTxt" area="POSTO DE TROCA" titulo="Finanças" sub="Plano, cartões, categorias e segurança." @voltar="$emit('sair')"></AjCab>
    <section class="ap-sec"><h3>Plano e reserva</h3><div class="ap-card">
      <label class="ap-l"><span class="ap-t"><b>Meta da reserva</b><small>a linha tracejada do plano</small></span><input v-model="meta" class="fn-ajv" inputmode="decimal" @change="salvarMeta"></label>
      <button class="ap-l" @click="$emit('saldos')"><span class="ap-t"><b>Dinheiro guardado</b><small>{{ R0(fin.guardado) }} em {{ fin.caixinhas.length }} {{ fin.caixinhas.length === 1 ? 'lugar' : 'lugares' }}</small></span><span class="ap-ch">›</span></button>
      <label class="ap-l ap-acao fn-arq">Importar arquivo do plano<input type="file" accept=".json,application/json" @change="importar"></label></div></section>
    <section class="ap-sec"><h3>Cartões</h3><div class="ap-card"><div v-for="k in C" :key="k.id" class="fn-ajc"><label class="fn-f larg">Nome<input v-model="k.nome" maxlength="30" @change="salvarCartao(k)"></label><label class="fn-f">Fecha no dia<input v-model="k.fe" inputmode="numeric" maxlength="2" @change="salvarCartao(k)"></label><label class="fn-f">Vence no dia<input v-model="k.ve" inputmode="numeric" maxlength="2" @change="salvarCartao(k)"></label></div></div></section>
    <AjBanco :fin="fin"/>
    <section class="ap-sec"><h3>Categorias</h3><div class="ap-card"><template v-for="g in grupos" :key="g.k"><div class="fn-ajg" :style="{ '--c': g.c }">{{ g.n }}</div><button v-for="c in g.L" :key="c.id" class="ap-l" @click="$emit('categoria', c.id)"><span class="ap-t"><b>{{ c.nome }}</b></span><span class="ap-ch">›</span></button></template><button class="ap-l ap-add" @click="$emit('categoria', null)">Criar categoria</button></div></section>
    <section class="ap-sec"><h3>Segurança</h3><Seguranca/></section>
  </div>`
};
