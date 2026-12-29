// Aviso único: atividades da Rotina que já existem como tarefa da Casa. O que for marcado sai da Rotina
// (desativada a partir de hoje — o histórico continua); o que for mantido não é perguntado de novo.
import { ref, computed, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as R from '../servicos/rotina-servico.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
const PARE = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'no', 'na']);
const pal = (n) => new Set(n.split(' ').filter((w) => w && !PARE.has(w)).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)));
// iguais (ignorando plural e artigos) ou uma contida na outra com pelo menos 2 palavras em comum
// a ação (1ª palavra) precisa ser a mesma: "Café da manhã" não é "Lavar louça (café da manhã)"
const acao = (n) => [...pal(n)][0] || '';
const parecido = (a, b) => { if (acao(a) !== acao(b)) return false; const A = pal(a), B = pal(b); const [p, g] = A.size <= B.size ? [A, B] : [B, A]; return p.size > 0 && [...p].every((w) => g.has(w)) && (p.size === g.size || p.size >= 2); };

export default {
  components: { Modal },
  setup() {
    const atividades = vivo(() => db.atividades.toArray(), null), tarefas = vivo(() => db.casaTarefas.toArray(), null);
    const ignoradas = vivo(async () => (await db.meta.get('casaDupIgnoradas'))?.ids || [], null);
    const aberto = ref(false), marcadas = ref([]);
    const lista = computed(() => {
      if (!atividades.value || !tarefas.value || !ignoradas.value) return [];
      const ts = tarefas.value.filter((t) => !t.excluido).map((t) => ({ t, n: norm(t.nome) }));
      return atividades.value.filter((a) => !a.excluido && !a.desativadoEm && !a.agua && !a.estudo && !a.aj2912 && !ignoradas.value.includes(a.id)).map((a) => {
        const n = norm(a.nome), m = ts.find((x) => parecido(n, x.n));
        return m ? { a, t: m.t } : null;
      }).filter(Boolean);
    });
    onMounted(() => setTimeout(() => { if (lista.value.length) { marcadas.value = lista.value.map((x) => x.a.id); aberto.value = true; } }, 3500));
    const alt = (id) => { const i = marcadas.value.indexOf(id); if (i >= 0) marcadas.value.splice(i, 1); else marcadas.value.push(id); };
    async function aplicar() {
      for (const x of lista.value) if (marcadas.value.includes(x.a.id)) await R.desativar(x.a.id);
      const manter = lista.value.filter((x) => !marcadas.value.includes(x.a.id)).map((x) => x.a.id);
      await db.meta.put({ chave: 'casaDupIgnoradas', ids: [...(ignoradas.value || []), ...manter], atualizadoEm: agora() });
      avisar(marcadas.value.length ? `${marcadas.value.length} atividade(s) saíram da Rotina` : 'Nada alterado');
      aberto.value = false;
    }
    return { aberto, lista, marcadas, alt, aplicar };
  },
  template: `
  <Modal v-if="aberto && lista.length" titulo="🏠 Repetidas entre Rotina e Casa" @fechar="aberto=false">
    <p class="dica ajuda">Estas atividades da Rotina já existem como tarefa da Casa. As marcadas saem da Rotina (o histórico delas continua) e ficam só na Casa.</p>
    <div class="cd-lista">
      <button v-for="x in lista" :key="x.a.id" class="cd-it" :class="{ on: marcadas.includes(x.a.id) }" @click="alt(x.a.id)">
        <i>{{ marcadas.includes(x.a.id) ? '✓' : '' }}</i><span><b>{{ x.a.nome }}</b><small>na Casa: {{ x.t.nome }}</small></span>
      </button>
    </div>
    <div class="acoes"><button class="btn" @click="aberto=false">Depois</button><span class="espaco"></span><button class="btn primario" @click="aplicar">{{ marcadas.length ? 'Tirar ' + marcadas.length + ' da Rotina' : 'Manter todas' }}</button></div>
  </Modal>`
};
