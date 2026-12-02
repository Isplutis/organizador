// Jogo (prévia da Etapa 2): cartão do herói no Início, criação do herói, revisão de tudo que dá XP e ficha.
// Visual provisório: o Salão do Herói medieval substitui tudo isso na etapa 4.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, agora } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as J from '../servicos/jogo-servico.js';
import * as CA from '../servicos/casa-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';

const fmt = (n) => Math.round(n || 0).toLocaleString('pt-BR');
const fd = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '';

// Tudo que dá XP: atividades, tarefas da Casa e demais fontes (nada vale antes de confirmar)
const JogoRevisao = {
  components: { Modal },
  emits: ['fechar'],
  setup(props, { emit }) {
    const aba = ref('ativ'), ativ = ref([]), casa = ref([]), fontes = ref([]);
    Promise.all([db.atividades.toArray(), db.casaTarefas.toArray(), db.meta.get('jogoCfg')]).then(([la, lc, cfg]) => {
      const hoje = hojeStr();
      ativ.value = la.filter((a) => !a.excluido && (!a.desativadoEm || a.desativadoEm > hoje))
        .sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || a.nome.localeCompare(b.nome, 'pt-BR'))
        .map((a) => ({ id: a.id, nome: a.nome, agua: !!a.agua, dificuldade: J.difDe(a), habilidade: J.habDe(a) }));
      casa.value = lc.filter((t) => !t.excluido).sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999))
        .map((t) => ({ id: t.id, nome: t.nome, ic: t.ic || '🏠', freq: CA.FREQS.find((f) => f.k === t.freq)?.n || '', dificuldade: J.DIFS[t.dificuldade] ? t.dificuldade : 'media', habilidade: J.habTarefa(t) }));
      const F = J.fontesCom(cfg);
      fontes.value = J.FONTES.map((f) => ({ ...F[f.k], padrao: f.xp }));
    });
    const F = computed(() => Object.fromEntries(fontes.value.map((f) => [f.k, f])));
    const limTxt = (f) => f.lim == null ? '' : f.lim === 1 ? '1x por dia' : `até ${f.lim} por dia`;
    async function confirmar() {
      for (const f of fontes.value) if (!(String(f.xp).trim() !== '' && +f.xp >= 0)) return avisar('XP inválido em: ' + f.n);
      const aj = Object.fromEntries(fontes.value.map((f) => [f.k, { hab: f.hab, xp: +f.xp }]));
      await db.transaction('rw', db.atividades, db.casaTarefas, db.meta, async () => {
        for (const x of ativ.value) await db.atividades.update(x.id, { dificuldade: x.dificuldade, habilidade: x.habilidade, atualizadoEm: agora() });
        for (const x of casa.value) await db.casaTarefas.update(x.id, { dificuldade: x.dificuldade, habilidade: x.habilidade, atualizadoEm: agora() });
        await db.meta.put({ chave: 'jogoCfg', fontes: aj, atualizadoEm: agora() });
        await db.meta.put({ chave: 'jogoRevisao', feita: true, v: 2, em: hojeStr(), atualizadoEm: agora() });
      });
      avisar('Tudo pronto para o jogo'); emit('fechar');
    }
    return { aba, ativ, casa, fontes, F, limTxt, confirmar, HABS: J.HABS, DIFS: J.DIFS };
  },
  template: `
  <Modal titulo="Tudo que dá XP" @fechar="$emit('fechar')">
    <p class="dica">Escolha a habilidade e quanto vale cada coisa. Feita: ganha XP. Não feita: perde vida conforme a dificuldade.</p>
    <div class="abas-seg tres"><button :class="{ ativo: aba==='ativ' }" @click="aba='ativ'">Rotina · {{ ativ.length }}</button><button :class="{ ativo: aba==='casa' }" @click="aba='casa'">Casa · {{ casa.length }}</button><button :class="{ ativo: aba==='fontes' }" @click="aba='fontes'">Outras · {{ fontes.length }}</button></div>
    <div class="jg-rev">
      <template v-if="aba==='ativ'">
        <div v-for="x in ativ" :key="x.id" class="jg-rev-l">
          <b class="jg-rev-n">{{ x.nome }}</b>
          <small v-if="x.agua" class="suave">Água: veja "Meta de água" em Outras</small>
          <template v-else>
            <select v-model="x.habilidade" :aria-label="'Habilidade de ' + x.nome"><option v-for="h in HABS" :key="h.k" :value="h.k">{{ h.ic }} {{ h.n }}</option></select>
            <select v-model="x.dificuldade" :aria-label="'Dificuldade de ' + x.nome"><option v-for="(d, k) in DIFS" :key="k" :value="k">{{ d.n }} · {{ d.xp }} XP · −{{ d.dano }}</option></select>
          </template>
        </div>
        <p v-if="!ativ.length" class="vazio">Nenhuma atividade cadastrada.</p>
      </template>
      <template v-else-if="aba==='casa'">
        <p class="dica">XP: {{ F.casaFixa?.xp }} (diária/semanal) ou {{ F.casaIntervalo?.xp }} (por intervalo), ajustável em Outras. A dificuldade muda a vida perdida quando não é feita.</p>
        <div v-for="x in casa" :key="x.id" class="jg-rev-l">
          <b class="jg-rev-n">{{ x.ic }} {{ x.nome }} <small class="suave">· {{ x.freq }}</small></b>
          <select v-model="x.habilidade" :aria-label="'Habilidade de ' + x.nome"><option v-for="h in HABS" :key="h.k" :value="h.k">{{ h.ic }} {{ h.n }}</option></select>
          <select v-model="x.dificuldade" :aria-label="'Dificuldade de ' + x.nome"><option v-for="(d, k) in DIFS" :key="k" :value="k">{{ d.n }} · −{{ d.dano }}</option></select>
        </div>
        <p v-if="!casa.length" class="vazio">Nenhuma tarefa da Casa.</p>
      </template>
      <template v-else>
        <div v-for="f in fontes" :key="f.k" class="jg-rev-l">
          <b class="jg-rev-n">{{ f.n }} <small class="suave">· {{ f.de }}{{ limTxt(f) ? ' · ' + limTxt(f) : '' }}</small></b>
          <select v-if="f.hab" v-model="f.hab" :aria-label="'Habilidade de ' + f.n"><option v-for="h in HABS" :key="h.k" :value="h.k">{{ h.ic }} {{ h.n }}</option></select>
          <small v-else class="suave jg-rev-obs">{{ f.obs }}</small>
          <label class="jg-rev-xp"><input v-model="f.xp" inputmode="numeric" :aria-label="'XP de ' + f.n"> XP<small v-if="+f.xp !== f.padrao" class="suave"> (padrão {{ f.padrao }})</small></label>
        </div>
      </template>
    </div>
    <div class="acoes"><button class="btn" @click="$emit('fechar')">Depois</button><button class="btn primario" @click="confirmar">Confirmar</button></div>
  </Modal>`
};

// Criação / edição do herói (nome e classe)
const HeroiForm = {
  components: { Modal },
  props: { heroi: Object },
  emits: ['fechar'],
  setup(props, { emit }) {
    const nome = ref(props.heroi?.nome || ''), classe = ref(props.heroi?.classe || '');
    async function salvar() {
      if (!nome.value.trim()) return avisar('Dê um nome ao seu herói');
      if (!classe.value) return avisar('Escolha uma classe');
      await J.salvarHeroi({ nome: nome.value, classe: classe.value });
      avisar(props.heroi ? 'Herói atualizado' : 'Seu herói nasceu! A vida começa a contar amanhã.'); emit('fechar');
    }
    return { nome, classe, salvar, CLASSES: J.CLASSES, nomeHab: J.nomeHab };
  },
  template: `
  <Modal :titulo="heroi ? 'Editar herói' : 'Crie seu herói'" @fechar="$emit('fechar')">
    <label class="campo">Nome do herói <input v-model="nome" maxlength="24" placeholder="Ex.: Sir Bernardo"></label>
    <div class="dp-rot">Classe <small class="suave">· +10% de XP na habilidade da classe</small></div>
    <div class="jg-classes">
      <button v-for="c in CLASSES" :key="c.k" class="jg-classe" :class="{ on: classe===c.k }" @click="classe=c.k" :aria-pressed="classe===c.k">
        <span class="jg-classe-ic" aria-hidden="true">{{ c.ic }}</span><b>{{ c.n }}</b><small>{{ nomeHab(c.hab) }}</small><small class="suave">{{ c.lema }}</small>
      </button>
    </div>
    <p v-if="!heroi" class="dica">O XP já vem do seu histórico. A vida (100) e o ouro começam hoje; o primeiro dano só acontece a partir de amanhã.</p>
    <div class="acoes"><button class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario" @click="salvar">{{ heroi ? 'Salvar' : 'Criar herói' }}</button></div>
  </Modal>`
};

// Ficha: vida, ouro, sequência, 8 habilidades, XP de hoje e vida dos últimos 30 dias
const FichaHeroi = {
  components: { Modal },
  props: { j: Object },
  emits: ['fechar', 'ajustar', 'editar'],
  setup(props) {
    const hojeAgrup = computed(() => {
      const g = {};
      for (const e of props.j.hoje) { const k = e.hab + '|' + e.rotulo; (g[k] ||= { hab: e.hab, rotulo: e.rotulo, xp: 0, n: 0 }); g[k].xp += e.xp; g[k].n++; }
      return Object.values(g).sort((a, b) => b.xp - a.xp);
    });
    return { hojeAgrup, fmt, fd, nomeHab: J.nomeHab };
  },
  template: `
  <Modal :titulo="j.heroi ? j.heroi.nome : 'Ficha do herói'" @fechar="$emit('fechar')">
    <p v-if="j.classe" class="suave jg-sub">{{ j.classe.ic }} {{ j.classe.n }} · nível {{ j.geral.n }} · {{ j.classe.lema }}</p>
    <div v-if="j.heroi" class="jg-status">
      <div><small class="suave">Vida</small><b class="num jg-vida-n" :class="{ baixa: j.vida <= 30 }">{{ j.vida }}/100</b>
        <span class="jg-barra vida"><i :style="{ width: j.vida + '%' }"></i><em v-if="j.previsto" :style="{ left: Math.max(0, j.vida - j.previsto) + '%', width: Math.min(j.previsto, j.vida) + '%' }"></em></span>
        <small class="suave">{{ j.diaCriacao ? 'o dano começa amanhã' : 'hoje: −' + j.previsto + ' previsto' }}{{ j.curaHoje ? ' · +' + j.curaHoje + ' de cura' : '' }}</small></div>
      <div><small class="suave">Ouro</small><b class="num jg-ouro">🪙 {{ fmt(j.ouro) }}</b><small class="suave">+{{ fmt(j.ouroHoje) }} hoje</small></div>
      <div><small class="suave">Sequência</small><b class="num">🔥 {{ j.seq }}</b><small class="suave">recorde {{ j.melhorSeq }}</small></div>
    </div>
    <div class="jg-geral"><b class="num">Nível {{ j.geral.n }}</b><span class="suave">{{ fmt(j.total) }} XP no total</span>
      <span class="jg-barra"><i :style="{ width: j.geral.pct + '%' }"></i></span><small class="suave">{{ fmt(j.geral.noNivel) }} / {{ fmt(j.geral.precisa) }} para o nível {{ j.geral.n + 1 }}</small></div>
    <div class="jg-habs">
      <div v-for="h in j.habs" :key="h.k" class="jg-hab">
        <span class="jg-hab-ic" aria-hidden="true">{{ h.ic }}</span>
        <div class="jg-hab-m"><div class="entre"><b>{{ h.n }}<small v-if="h.classe" class="jg-bonus"> +10%</small></b><span class="num">nível {{ h.nivel.n }}</span></div>
          <span class="jg-barra fina"><i :style="{ width: h.nivel.pct + '%' }"></i></span>
          <small class="suave">{{ fmt(h.xp) }} XP · {{ h.de }}</small></div>
      </div>
    </div>
    <h3 class="rotulo">Hoje · +{{ fmt(j.xpHoje) }} XP</h3>
    <p v-if="!hojeAgrup.length" class="vazio">Nada ainda hoje. Cada coisa feita aparece aqui.</p>
    <div v-for="x in hojeAgrup" :key="x.hab + x.rotulo" class="entre jg-hoje"><span>{{ x.rotulo }}<small class="suave"> · {{ nomeHab(x.hab) }}{{ x.n > 1 ? ' · ' + x.n + 'x' : '' }}</small></span><b class="num">+{{ fmt(x.xp) }}</b></div>
    <template v-if="j.dias.length">
      <h3 class="rotulo">Vida · últimos {{ j.dias.length }} dias</h3>
      <div class="jg-vida30"><span v-for="d in j.dias" :key="d.d" :class="{ desm: d.desmaio, livre: d.semDano }" :data-tip="fd(d.d) + ': ' + d.vida + ' de vida' + (d.dano ? ' · −' + d.dano : '') + (d.cura ? ' · +' + d.cura : '') + (d.desmaio ? ' · desmaio' : '')"><i :style="{ height: d.vida + '%' }"></i></span></div>
      <small v-if="j.desmaios.length" class="suave">Desmaios: {{ j.desmaios.map(fd).join(', ') }}</small>
    </template>
    <div class="acoes"><button class="btn" @click="$emit('ajustar')">Ajustar XP e habilidades</button><button v-if="j.heroi" class="btn" @click="$emit('editar')">Editar herói</button><span class="espaco"></span><button class="btn primario" @click="$emit('fechar')">Fechar</button></div>
  </Modal>`
};

// Cartão no topo do Início
export const HeroiCartao = {
  components: { JogoRevisao, FichaHeroi, HeroiForm },
  props: { calc: Object },
  setup(props) {
    const calcRef = computed(() => props.calc);
    const j = J.jogoVivo(calcRef);
    const revAberta = ref(false), fichaAberta = ref(false), formAberto = ref(false);
    const abrir = () => { if (!j.value.revisado) revAberta.value = true; else if (!j.value.heroi) formAberto.value = true; else fichaAberta.value = true; };
    return { j, revAberta, fichaAberta, formAberto, abrir, fmt };
  },
  template: `
  <div>
    <div v-if="!j.revisado" class="cartao jg-cartao jg-convite" role="button" tabindex="0" @click="abrir" @keyup.enter="abrir">
      <span class="ini-tit">⚔️ Novo: o app vai virar um jogo</span>
      <b>Prepare suas missões</b><span class="suave">Confira a habilidade e o XP de tudo que conta: atividades, tarefas da Casa e as demais fontes.</span>
    </div>
    <div v-else-if="!j.heroi" class="cartao jg-cartao jg-convite" role="button" tabindex="0" @click="abrir" @keyup.enter="abrir">
      <span class="ini-tit">⚔️ Nível {{ j.geral.n }} · {{ fmt(j.total) }} XP acumulados</span>
      <b>Crie seu herói</b><span class="suave">Escolha nome e classe. A vida e o ouro começam a contar a partir daí.</span>
    </div>
    <div v-else class="cartao jg-cartao" role="button" tabindex="0" @click="abrir" @keyup.enter="abrir">
      <div class="entre"><span class="ini-tit">{{ j.classe ? j.classe.ic : '⚔️' }} {{ j.heroi.nome }}<small class="suave"> · {{ j.classe ? j.classe.n : '' }}</small></span><span class="num jg-hoje-xp">+{{ fmt(j.xpHoje) }} XP hoje</span></div>
      <div class="entre"><b class="num jg-nivel">Nível {{ j.geral.n }}</b><small class="suave">{{ fmt(j.geral.noNivel) }} / {{ fmt(j.geral.precisa) }} XP</small></div>
      <span class="jg-barra"><i :style="{ width: j.geral.pct + '%' }"></i></span>
      <div class="jg-mini">
        <span :class="{ baixa: j.vida <= 30 }">❤️ <b class="num">{{ j.vida }}</b><small v-if="j.previsto" class="suave"> −{{ j.previsto }}</small></span>
        <span>🪙 <b class="num">{{ fmt(j.ouro) }}</b></span>
        <span>🔥 <b class="num">{{ j.seq }}</b><small class="suave"> dias</small></span>
      </div>
    </div>
    <JogoRevisao v-if="revAberta" @fechar="revAberta=false"></JogoRevisao>
    <HeroiForm v-if="formAberto" :heroi="j.heroi" @fechar="formAberto=false"></HeroiForm>
    <FichaHeroi v-if="fichaAberta" :j="j" @fechar="fichaAberta=false" @ajustar="fichaAberta=false; revAberta=true" @editar="fichaAberta=false; formAberto=true"></FichaHeroi>
  </div>`
};
