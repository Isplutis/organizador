// Rádio › Próximos (v2.31.0): o que vem nos próximos 30 dias, de várias áreas, numa lista só. Só leitura; toque leva à área.
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import * as CA from '../servicos/casa-servico.js';
import * as L from '../servicos/lua-servico.js';
import { hojeStr, somaDias, difDias } from '../servicos/rotina-servico.js';

export default {
  emits: ['ir'],
  setup() {
    const hoje = hojeStr(), fim = somaDias(hoje, 30);
    const casa = vivo(() => db.casaTarefas.toArray(), []), cfg = vivo(() => CA.lerCfg(), {});
    const marcs = vivo(() => db.marcacoes.filter((m) => m.atividadeId?.startsWith('casa:')).toArray(), []);
    const planos = vivo(() => db.luaPlanos.toArray(), []);
    const tarefas = vivo(() => db.wTarefas.toArray(), []);
    const comps = vivo(() => db.aCompromissos.where('data').between(hoje, fim, true, true).toArray(), []);
    const itens = computed(() => {
      const r = [];
      // manutenções do dia a dia (diárias/semanais) já estão na Rotina; aqui só as periódicas
      for (const x of CA.proximas(casa.value.filter((t) => !t.excluido && !t.pausadaEm && !['diaria', 'semanal'].includes(t.freq)), cfg.value, marcs.value, hoje))
        if (x.prox && x.prox <= fim) r.push({ k: 'c' + x.t.id, d: x.prox < hoje ? hoje : x.prox, atr: x.atrasada, ic: x.t.ic || '🔧', t: x.t.nome, s: 'Casa · ' + CA.QUEM[x.quem], ir: 'casa' });
      for (const p of planos.value) if (!p.excluido && p.ativo !== false && p.cat !== 'remedio' && p.proxima && p.proxima <= fim)
        r.push({ k: 'l' + p.id, d: p.proxima < hoje ? hoje : p.proxima, atr: p.proxima < hoje, ic: L.CATS[p.cat]?.ic || '🐾', t: p.nome, s: 'Lua', ir: 'lua' });
      for (const t of tarefas.value) if (!t.excluido && t.prazo && t.prazo <= fim && !['feito', 'caixa'].includes(t.status))
        r.push({ k: 'w' + t.id, d: t.prazo < hoje ? hoje : t.prazo, atr: t.prazo < hoje, ic: '💼', t: t.titulo, s: 'Trabalho · prazo', ir: 'trabalho' });
      for (const c of comps.value) if (!c.excluido) r.push({ k: 'a' + c.id, d: c.data, ic: '📅', t: c.titulo, s: 'Compromisso' + (c.hora ? ' · ' + c.hora : ''), ir: 'rotina' });
      return r.sort((a, b) => a.d.localeCompare(b.d) || (b.atr ? 1 : 0) - (a.atr ? 1 : 0));
    });
    const grupos = computed(() => { const g = []; for (const x of itens.value) { const n = difDias(x.d, hoje); const nome = n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : n <= 7 ? 'Esta semana' : 'Até ' + fim.slice(8, 10) + '/' + fim.slice(5, 7); (g.at(-1)?.n === nome ? g.at(-1) : g[g.push({ n: nome, l: [] }) - 1]).l.push(x); } return g; });
    const dt = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
    return { grupos, dt };
  },
  template: `
  <section class="tj-radio rdx">
    <p v-if="!grupos.length" class="dica">Nada nos próximos 30 dias.</p>
    <template v-for="g in grupos" :key="g.n">
      <span class="tj-et">{{ g.n.toUpperCase() }}</span>
      <button v-for="x in g.l" :key="x.k" class="rdx-l" :class="{ atr: x.atr }" @click="$emit('ir', x.ir)">
        <i aria-hidden="true">{{ x.ic }}</i><span><b>{{ x.t }}</b><small>{{ x.atr ? 'atrasado · ' : '' }}{{ x.s }}</small></span><em class="num">{{ dt(x.d) }}</em>
      </button>
    </template>
    <p class="dica">Manutenções semanais e diárias ficam na Rotina; aqui só o que é periódico.</p>
  </section>`
};
