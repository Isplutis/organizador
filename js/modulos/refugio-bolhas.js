// Refúgio (v2.13.0): as 3 bolhas abaixo do anel — água, passeios da Lua e céu. Cada uma abre a sua área.
import { computed, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import * as R from '../servicos/rotina-servico.js';
import * as L from '../servicos/lua-servico.js';
import { usarClima } from './clima.js';

export default {
  emits: ['ir'],
  setup(_, { emit }) {
    const hoje = R.hojeStr();
    const agua = vivo(() => db.agua.where('data').equals(hoje).filter((r) => !r.excluido).toArray(), []);
    const cfgAgua = vivo(() => R.lerCfgAgua(), null);
    const luaRegs = vivo(() => db.luaReg.where('data').equals(hoje).toArray(), []);
    const luaCfg = vivo(() => L.lerCfg(), null);
    const cl = usarClima(); onMounted(() => cl.carregar());
    const bolhas = computed(() => {
      const litros = Math.round(agua.value.reduce((s, r) => s + (r.ml || 0), 0)) / 1000, meta = (cfgAgua.value && R.versaoEm(cfgAgua.value.versoes, hoje))?.meta || 3;
      const pas = luaRegs.value.filter((r) => !r.excluido && r.tipo === 'passeio').length, mp = luaCfg.value ? L.metaPasseio(luaCfg.value, hoje).meta : 0;
      const a = cl.agora.value, ch = cl.chuvaHoje.value;
      return [
        { k: 'agua', v: fmtNum(litros) + ' L', r: 'água · meta ' + fmtNum(meta), pct: Math.min(100, litros / meta * 100), cor: '#6FB7E0', ir: () => { sessionStorage.setItem('saudeAba', 'agua'); emit('ir', 'saude'); } },
        { k: 'lua', v: pas + '/' + mp, r: 'passeios Lua', pct: mp ? Math.min(100, pas / mp * 100) : 100, cor: '#E2B6C4', ir: () => { sessionStorage.setItem('luaAba', 'hoje'); emit('ir', 'lua'); } },
        { k: 'ceu', v: a ? a.temp + '°' : '–', r: ch ? 'chuva ' + ch.de : a ? a.t.toLowerCase() : 'sem previsão', pct: ch ? ch.pct : 0, cor: '#8FC7E8', ir: () => emit('ir', 'clima') }
      ];
    });
    return { bolhas };
  },
  template: `
  <div class="rf-bolhas">
    <button v-for="b in bolhas" :key="b.k" class="rf-bolha" @click="b.ir()">
      <b>{{ b.v }}</b><small>{{ b.r }}</small><span><i :style="{ width: b.pct + '%', background: b.cor }"></i></span>
    </button>
  </div>`
};
