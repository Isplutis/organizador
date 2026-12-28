// Finanças › Resumo (v2.54.0): o principal do Reconstrução, só para ver. Tudo se muda lá.
import { computed, ref, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { rec, carregar, ligar, desligar, RECONSTRUCAO } from '../servicos/resumo-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import { R, mesL, fD, Barra } from './fin-ui.js';

const EST = { ok: 'Ok', at: 'Atenção', ruim: 'Crítico' };
export default {
  components: { Barra },
  setup() {
    const cod = ref(''), erro = ref(''), ocupado = ref(false), sair = ref(false), c = (v) => R(v / 100); // o resumo vem em centavos
    onMounted(carregar);
    async function ir() { if (ocupado.value) return; ocupado.value = true; erro.value = ''; try { await ligar(cod.value); cod.value = ''; } catch (e) { erro.value = e.message; } ocupado.value = false; }
    const D = computed(() => rec.dados), crit = computed(() => D.value.med.filter((m) => m.e === 'ruim').length);
    const vence = computed(() => { const h = hojeStr(), f = somaDias(h, 10); return D.value.vence.filter((v) => v.data >= h && v.data <= f); });
    const quando = computed(() => new Date(rec.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
    return { rec, D, cod, erro, ocupado, sair, ir, desligar, crit, vence, quando, c, mesL, fD, EST, RECONSTRUCAO };
  },
  template: `
  <section v-if="!rec.ligado" class="fn-card m"><div class="fn-t"><h2>Ligar ao Reconstrução</h2></div><div class="fn-b">
    <p>No Reconstrução, abra Dados, toque em "Ligar" no quadro Depois da Queda e cole o código aqui. É uma vez só: vale para o PC e o celular.</p>
    <label class="fn-f">Código<input v-model="cod" autocomplete="off" spellcheck="false" placeholder="REC-…" @keyup.enter="ir"></label>
    <p v-if="erro" class="ruim" role="alert">{{ erro }}</p>
    <div class="fn-ac"><button class="btn primario" :disabled="ocupado" @click="ir">{{ ocupado ? 'Procurando…' : 'Ligar' }}</button><a class="btn fn-abre" :href="RECONSTRUCAO" target="_blank" rel="noopener">Abrir o Reconstrução</a></div>
  </div></section>
  <section v-else-if="!D" class="fn-card m"><div class="fn-t"><h2>Resumo</h2></div><div class="fn-b"><p role="status">{{ rec.erro || 'Buscando o resumo…' }}</p><a class="btn fn-abre" :href="RECONSTRUCAO" target="_blank" rel="noopener">Abrir o Reconstrução</a></div></section>
  <template v-else>
    <section class="fn-card m"><div class="fn-t"><h2>Faturas de {{ mesL(D.fatura.mes) }}</h2></div><div class="fn-b">
      <span class="n fn-gr">{{ c(D.fatura.total) }}</span><span v-if="D.fatura.prev > D.fatura.total" class="s">No ritmo atual, fecham perto de {{ c(D.fatura.prev) }}.</span>
      <div v-for="k in D.fatura.cartoes" :key="k.nome"><div class="fn-lin"><span>{{ k.nome }}<small v-if="k.limite != null" class="s">{{ k.limite }}% do limite</small></span><span class="n">{{ c(k.total) }}</span></div><Barra v-if="k.limite != null" :v="k.limite" :t="100"/></div>
      <a class="btn primario fn-abre" :href="RECONSTRUCAO" target="_blank" rel="noopener">Abrir o Reconstrução</a>
    </div></section>
    <div class="fn-duas"><div>
      <section class="fn-card"><div class="fn-t"><h2>Diagnóstico</h2><span v-if="crit" class="fn-tag r">{{ crit }} {{ crit === 1 ? 'crítico' : 'críticos' }}</span></div><div class="fn-b"><div class="fn-med"><div v-for="m in D.med" :key="m.nome" :class="{ 'ruim-b': m.e === 'ruim' }"><small>{{ m.nome }}</small><b class="n">{{ m.txt }}</b><small :class="{ ruim: m.e === 'ruim' }">{{ EST[m.e] }}</small></div></div></div></section>
      <section class="fn-card"><div class="fn-t"><h2>O que vence em 10 dias</h2></div><div class="fn-b"><div v-for="v in vence" :key="v.nome + v.data" class="fn-lin"><span>{{ v.nome }}<small class="s">{{ fD(v.data) }}</small></span><span class="n">{{ c(v.v) }}</span></div><p v-if="!vence.length" class="s">Nada vence nos próximos dias.</p></div></section>
    </div><div>
      <section class="fn-card"><div class="fn-t"><h2>Gastos de {{ mesL(D.mes) }}</h2></div><div class="fn-b"><span class="n fn-tt">{{ c(D.gasto) }}</span><div v-for="t in D.tetos.slice(0, 6)" :key="t.nome"><div class="fn-lin"><span>{{ t.nome }}</span><span class="n" :class="{ ruim: t.gasto > t.teto }">{{ c(t.gasto) }}</span></div><Barra :v="t.gasto" :t="t.teto"/><small class="s">teto {{ c(t.teto) }}</small></div><p v-if="D.revisar" class="s">{{ D.revisar }} {{ D.revisar === 1 ? 'loja espera' : 'lojas esperam' }} categoria no Reconstrução.</p></div></section>
      <section class="fn-card"><div class="fn-t"><h2>Guardado e dívidas</h2></div><div class="fn-b"><div class="fn-lin"><span>Guardado</span><span class="n">{{ c(D.guardado) }}</span></div><div class="fn-lin"><span>Dívidas a pagar</span><span class="n">{{ c(D.divida) }}</span></div><div class="fn-lin"><span>{{ D.plano.sobra < 0 ? 'Falta em' : 'Sobra em' }} {{ mesL(D.plano.mes) }}</span><span class="n" :class="{ ruim: D.plano.sobra < 0 }">{{ c(Math.abs(D.plano.sobra)) }}</span></div><p v-if="D.virada" class="s">O guardado passa as dívidas em {{ mesL(D.virada) }}.</p></div></section>
    </div></div>
    <p class="s fn-c">Resumo de {{ quando }}. <button v-if="!sair" class="fn-link" @click="sair = true">Desligar</button><template v-else>Desligar em todos os aparelhos? <button class="fn-link" @click="desligar(); sair = false">Sim</button><button class="fn-link" @click="sair = false">Não</button></template></p>
  </template>`
};
