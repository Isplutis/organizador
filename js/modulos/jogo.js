// Jogo (prévia da Etapa 2): cartão do herói no Início, revisão inicial das atividades e ficha com as 8 habilidades.
// Visual provisório: o Salão do Herói medieval substitui tudo isso na etapa 4.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, agora } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as J from '../servicos/jogo-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';

const fmt = (n) => Math.round(n || 0).toLocaleString('pt-BR');

// Revisão inicial: dificuldade e habilidade de cada atividade (nada vale antes de confirmar)
const JogoRevisao = {
  components: { Modal },
  emits: ['fechar'],
  setup(props, { emit }) {
    const linhas = ref([]);
    db.atividades.toArray().then((l) => {
      const hoje = hojeStr();
      linhas.value = l.filter((a) => !a.excluido && (!a.desativadoEm || a.desativadoEm > hoje))
        .sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || a.nome.localeCompare(b.nome, 'pt-BR'))
        .map((a) => ({ id: a.id, nome: a.nome, agua: !!a.agua, dificuldade: J.difDe(a), habilidade: J.habDe(a) }));
    });
    async function confirmar() {
      await db.transaction('rw', db.atividades, db.meta, async () => {
        for (const x of linhas.value) await db.atividades.update(x.id, { dificuldade: x.dificuldade, habilidade: x.habilidade, atualizadoEm: agora() });
        await db.meta.put({ chave: 'jogoRevisao', feita: true, em: hojeStr(), atualizadoEm: agora() });
      });
      avisar('Atividades prontas para o jogo'); emit('fechar');
    }
    return { linhas, confirmar, HABS: J.HABS, DIFS: J.DIFS };
  },
  template: `
  <Modal titulo="Prepare suas missões" @fechar="$emit('fechar')">
    <p class="dica">Cada atividade dá XP numa habilidade quando feita e tira vida quando não feita. O app sugeriu tudo pelo nome: troque o que quiser e confirme.</p>
    <div class="jg-rev">
      <div v-for="x in linhas" :key="x.id" class="jg-rev-l">
        <b class="jg-rev-n">{{ x.nome }}</b>
        <template v-if="x.agua"><small class="suave">Água: 15 XP de Vigor ao bater a meta</small></template>
        <template v-else>
          <select v-model="x.habilidade" :aria-label="'Habilidade de ' + x.nome"><option v-for="h in HABS" :key="h.k" :value="h.k">{{ h.ic }} {{ h.n }}</option></select>
          <select v-model="x.dificuldade" :aria-label="'Dificuldade de ' + x.nome"><option v-for="(d, k) in DIFS" :key="k" :value="k">{{ d.n }} · {{ d.xp }} XP</option></select>
        </template>
      </div>
    </div>
    <p class="dica">Tarefas da Casa contam em Ordem automaticamente. Depois você muda tudo no cadastro de cada atividade.</p>
    <div class="acoes"><button class="btn" @click="$emit('fechar')">Depois</button><button class="btn primario" @click="confirmar">Confirmar</button></div>
  </Modal>`
};

// Ficha: 8 habilidades + XP de hoje por origem
const FichaHeroi = {
  components: { Modal },
  props: { j: Object },
  emits: ['fechar'],
  setup(props) {
    const hojeAgrup = computed(() => {
      const g = {};
      for (const e of props.j.hoje) { const k = e.hab + '|' + e.rotulo; (g[k] ||= { hab: e.hab, rotulo: e.rotulo, xp: 0, n: 0 }); g[k].xp += e.xp; g[k].n++; }
      return Object.values(g).sort((a, b) => b.xp - a.xp);
    });
    return { hojeAgrup, fmt, nomeHab: J.nomeHab, HABS: J.HABS };
  },
  template: `
  <Modal titulo="Ficha do herói" @fechar="$emit('fechar')">
    <div class="jg-geral"><b class="num">Nível {{ j.geral.n }}</b><span class="suave">{{ fmt(j.total) }} XP no total</span>
      <span class="jg-barra"><i :style="{ width: j.geral.pct + '%' }"></i></span><small class="suave">{{ fmt(j.geral.noNivel) }} / {{ fmt(j.geral.precisa) }} para o nível {{ j.geral.n + 1 }}</small></div>
    <div class="jg-habs">
      <div v-for="h in j.habs" :key="h.k" class="jg-hab">
        <span class="jg-hab-ic" aria-hidden="true">{{ h.ic }}</span>
        <div class="jg-hab-m"><div class="entre"><b>{{ h.n }}</b><span class="num">nível {{ h.nivel.n }}</span></div>
          <span class="jg-barra fina"><i :style="{ width: h.nivel.pct + '%' }"></i></span>
          <small class="suave">{{ fmt(h.xp) }} XP · {{ h.de }}</small></div>
      </div>
    </div>
    <h3 class="rotulo">Hoje · +{{ fmt(j.xpHoje) }} XP</h3>
    <p v-if="!hojeAgrup.length" class="vazio">Nada ainda hoje. Cada atividade feita aparece aqui.</p>
    <div v-for="x in hojeAgrup" :key="x.hab + x.rotulo" class="entre jg-hoje"><span>{{ x.rotulo }}<small class="suave"> · {{ nomeHab(x.hab) }}{{ x.n > 1 ? ' · ' + x.n + 'x' : '' }}</small></span><b class="num">+{{ fmt(x.xp) }}</b></div>
    <p class="dica">Prévia do motor do jogo. Vida, ouro e classe chegam na próxima versão.</p>
    <div class="acoes"><button class="btn primario" @click="$emit('fechar')">Fechar</button></div>
  </Modal>`
};

// Cartão no topo do Início
export const HeroiCartao = {
  components: { JogoRevisao, FichaHeroi },
  props: { calc: Object },
  setup(props) {
    const calcRef = computed(() => props.calc);
    const j = J.jogoVivo(calcRef);
    const revAberta = ref(false), fichaAberta = ref(false);
    return { j, revAberta, fichaAberta, fmt };
  },
  template: `
  <div>
    <div v-if="!j.revisado" class="cartao jg-cartao jg-convite" role="button" tabindex="0" @click="revAberta=true" @keyup.enter="revAberta=true">
      <span class="ini-tit">⚔️ Novo: o app vai virar um jogo</span>
      <b>Prepare suas missões</b><span class="suave">Revise a dificuldade e a habilidade de cada atividade (2 min) para começar a ganhar XP.</span>
    </div>
    <div v-else class="cartao jg-cartao" role="button" tabindex="0" @click="fichaAberta=true" @keyup.enter="fichaAberta=true">
      <div class="entre"><span class="ini-tit">⚔️ Herói (prévia)</span><span class="num jg-hoje-xp">+{{ fmt(j.xpHoje) }} XP hoje</span></div>
      <div class="entre"><b class="num jg-nivel">Nível {{ j.geral.n }}</b><small class="suave">{{ fmt(j.geral.noNivel) }} / {{ fmt(j.geral.precisa) }} XP</small></div>
      <span class="jg-barra"><i :style="{ width: j.geral.pct + '%' }"></i></span>
    </div>
    <JogoRevisao v-if="revAberta" @fechar="revAberta=false"></JogoRevisao>
    <FichaHeroi v-if="fichaAberta" :j="j" @fechar="fichaAberta=false"></FichaHeroi>
  </div>`
};
