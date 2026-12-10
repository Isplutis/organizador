// "Água de hoje" (v2.5.14): cartão no Refúgio para somar água sem sair da tela.
// Usa os mesmos registros e recipientes de Saúde › Água (R.beber / R.desfazerAgua).
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { avisar } from '../ui.js';
import * as R from '../servicos/rotina-servico.js';

export default {
  emits: ['ir'],
  setup(_, { emit }) {
    const hoje = R.hojeStr();
    const regs = vivo(() => db.agua.where('data').equals(hoje).filter((r) => !r.excluido).toArray(), []);
    const cfg = vivo(() => R.lerCfgAgua(), null);
    const litros = computed(() => Math.round(regs.value.reduce((s, r) => s + (r.ml || 0), 0)) / 1000);
    const alvo = computed(() => (cfg.value && R.versaoEm(cfg.value.versoes, hoje)) || { meta: 3, limiar: 2.5 });
    const recs = computed(() => (cfg.value?.recipientes?.length ? cfg.value.recipientes : [{ id: 'garrafa', nome: 'Garrafa', ml: 500 }]).slice(0, 3));
    const pct = computed(() => Math.min(100, Math.round(litros.value / (alvo.value.meta || 3) * 100)));
    const estado = computed(() => litros.value >= alvo.value.meta ? 'meta' : litros.value >= alvo.value.limiar ? 'ok' : '');
    const manuais = computed(() => regs.value.filter((r) => !String(r.id).startsWith('auto|')).length);
    async function beber(x) { await R.beber(x.ml); avisar(`💧 +${x.ml} ml (${x.nome})`); }
    async function desfazer() { const u = await R.desfazerAgua(); avisar(u ? `↺ Removido: ${u.ml} ml` : 'Nada para desfazer hoje'); }
    const abrir = () => { sessionStorage.setItem('saudeAba', 'agua'); location.hash = 'saude'; emit('ir', 'saude'); };
    return { litros, alvo, recs, pct, estado, manuais, beber, desfazer, abrir, fmtNum };
  },
  template: `
  <section class="ar" :class="estado">
    <div class="ar-top">
      <button class="ar-et" @click="abrir">ÁGUA DE HOJE ›</button>
      <span class="ar-tot"><b>{{ fmtNum(litros) }}</b> de {{ fmtNum(alvo.meta) }} L<template v-if="estado==='meta'"> ✓</template></span>
    </div>
    <div class="ar-barra" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100">
      <i :style="{ width: pct + '%' }"></i><s :style="{ left: Math.min(100, alvo.limiar / alvo.meta * 100) + '%' }" title="mínimo da rotina"></s>
    </div>
    <div class="ar-bts">
      <button v-for="x in recs" :key="x.id" class="ar-bt" @click="beber(x)"><b>+{{ x.ml }}</b><small>{{ x.nome }}</small></button>
      <button v-if="manuais" class="ar-bt ar-desf" @click="desfazer" aria-label="Desfazer último registro">↶</button>
    </div>
  </section>`,
};
