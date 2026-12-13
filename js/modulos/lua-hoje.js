// "Lua hoje" (v2.5.14): cartão no Refúgio com tudo da Lua no dia — passeios, refeições, remédios,
// vacinas/preventivos que vencem hoje ou estão atrasados, e o que vence nos próximos 7 dias.
// Usa a mesma lista da aba Lua › Hoje (L.itensRotina / L.marcarRotina).
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as L from '../servicos/lua-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';

// estes pedem dados na aba Lua (lote, veterinário, valor): o toque abre a Lua em vez de marcar direto
const COM_DADOS = ['vacina', 'checkup', 'bucal'];
const fmt = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);

export default {
  emits: ['ir'],
  setup(_, { emit }) {
    const hoje = hojeStr();
    const regs = vivo(() => db.luaReg.toArray(), []);
    const planos = vivo(() => db.luaPlanos.toArray(), []);
    const cfg = vivo(() => L.lerCfg(), null);
    const itens = computed(() => cfg.value ? L.itensRotina(hoje, { regs: regs.value, planos: planos.value, cfg: cfg.value, hoje })
      .sort((a, b) => (a.feito - b.feito) || (a.hora || '99').localeCompare(b.hora || '99')) : []);
    const pendentes = computed(() => itens.value.filter((x) => !x.feito).length);
    const passeios = computed(() => {
      const n = regs.value.filter((r) => !r.excluido && r.tipo === 'passeio' && r.data === hoje).length;
      return { n, meta: L.metaPasseio(cfg.value, hoje).meta };
    });
    const em7 = somaDias(hoje, 7);
    const proximos = computed(() => planos.value.filter((p) => !p.excluido && p.ativo !== false && p.cat !== 'remedio' && p.proxima && p.proxima > hoje && p.proxima <= em7)
      .sort((a, b) => a.proxima.localeCompare(b.proxima))
      .map((p) => `${L.CATS[p.cat]?.ic || '🐾'} ${p.nome} ${fmt(p.proxima)}`));
    const abrir = (aba) => { sessionStorage.setItem('luaAba', aba); location.hash = 'lua'; emit('ir', 'lua'); };
    async function tocar(x) {
      if (x.lua.acao === 'plano' && COM_DADOS.includes(x.lua.plano.cat)) return abrir('saude');
      await L.marcarRotina(x, hoje, !x.feito);
      avisar(x.feito ? '↺ Desmarcado' : '✓ ' + x.titulo.replace(/ da Lua$/, ''));
    }
    return { itens, pendentes, passeios, proximos, tocar, abrir, COM_DADOS };
  },
  template: `
  <section class="lh">
    <div class="lh-top">
      <button class="lh-et" @click="abrir('hoje')">🐾 LUA HOJE ›</button>
      <span class="lh-res">{{ pendentes ? pendentes + ' pendente' + (pendentes > 1 ? 's' : '') : 'tudo em dia ✓' }}</span>
    </div>
    <button class="lh-l lh-pass" :class="{ ok: passeios.n >= passeios.meta }" @click="abrir('hoje')">
      <span class="lh-ck">{{ passeios.n >= passeios.meta ? '✓' : passeios.n }}</span>
      <span class="lh-t"><b>Passeios {{ passeios.n }} de {{ passeios.meta }}</b><small>registrar na aba Lua</small></span><span class="lh-ir">›</span>
    </button>
    <button v-for="x in itens" :key="x.k" class="lh-l" :class="{ ok: x.feito }" :aria-pressed="x.feito" @click="tocar(x)">
      <span class="lh-ck">{{ x.feito ? '✓' : '' }}</span>
      <span class="lh-t"><b>{{ x.titulo.replace(/ da Lua$/, '') }}</b><small>{{ x.hora ? x.hora + ' · ' : '' }}{{ x.sub }}</small></span>
      <span v-if="!x.feito && x.lua.acao === 'plano' && COM_DADOS.includes(x.lua.plano.cat)" class="lh-ir">Registrar ›</span>
    </button>
    <p v-if="proximos.length" class="lh-prox">Próximos 7 dias: {{ proximos.join(' · ') }}</p>
  </section>`,
};
