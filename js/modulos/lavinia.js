// Lavinia (v2.24.0): tarefas extras da casa com os últimos passos, números da semana, tempo juntos e conversas/combinados.
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, checar, confirmar, Modal } from '../ui.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import * as LV from '../servicos/lavinia-servico.js';

const fmtD = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');

export default {
  components: { Modal },
  setup() {
    const regs = vivo(() => db.lvReg.toArray(), []);
    const marcacoes = vivo(() => db.marcacoes.where('data').aboveOrEqual(somaDias(hojeStr(), -7)).toArray(), []);
    const hoje = hojeStr();
    const tarefasHoje = computed(() => regs.value.filter((x) => !x.excluido && x.tipo === 'tarefa' && x.data === hoje).sort((a, b) => a.hora.localeCompare(b.hora)));
    const bonus = computed(() => LV.bonusCasa(tarefasHoje.value.length));
    const sem = computed(() => LV.semana({ regs: regs.value, marcacoes: marcacoes.value }, hoje));
    const juntosHoje = computed(() => regs.value.find((x) => x.id === 'juntos|' + hoje && !x.excluido)?.min || 0);
    const conversas = computed(() => regs.value.filter((x) => !x.excluido && x.tipo === 'conversa').sort((a, b) => b.data.localeCompare(a.data)));
    const aRever = (c) => c.rever && c.rever <= hoje && (!c.revisado || c.revisado < c.rever);

    const escolher = ref(false);
    async function fiz(nome) {
      escolher.value = false;
      if (!(await checar({ titulo: nome, perguntas: LV.TAREFAS[nome] }))) return;
      await LV.registrarTarefa(nome); avisar('✓ ' + nome + ' · conta no bônus do dia');
    }
    async function desfazer(t) { if (await confirmar({ titulo: 'Desfazer tarefa?', texto: t.nome + ' às ' + t.hora, ok: 'Desfazer' })) await LV.desfazerTarefa(t.id); }

    const conv = reactive({ aberto: false, id: null, assunto: '', combinado: '', rever: '' });
    const abrirConv = (c) => Object.assign(conv, c ? { aberto: true, id: c.id, assunto: c.assunto, combinado: c.combinado, rever: c.rever } : { aberto: true, id: null, assunto: '', combinado: '', rever: somaDias(hoje, 7) });
    async function salvarConv() { if (!conv.assunto.trim()) return avisar('Escreva o assunto'); await LV.salvarConversa(conv); conv.aberto = false; avisar('Combinado salvo'); }
    async function excluirConv() { if (await confirmar({ titulo: 'Excluir esta conversa?', ok: 'Excluir', perigo: true })) { await LV.excluirConversa(conv.id); conv.aberto = false; } }

    return { TAREFAS: Object.keys(LV.TAREFAS), JUNTOS: LV.JUNTOS, tarefasHoje, bonus, sem, juntosHoje, conversas, aRever, escolher, fiz, desfazer, conv, abrirConv, salvarConv, excluirConv, fmtD,
      marcarJuntos: LV.marcarJuntos, revisada: (c) => LV.conversaRevisada(c.id).then(() => avisar('Conferido')) };
  },
  template: `
  <section class="pilha">
    <div class="cartao lv-hoje">
      <span class="rotulo" style="margin-top:0">Hoje</span>
      <div class="lv-grande">{{ tarefasHoje.length ? tarefasHoje.length + (tarefasHoje.length > 1 ? ' tarefas' : ' tarefa') + ' da casa' : 'Nenhuma tarefa extra ainda' }}</div>
      <small class="suave">Bônus "Casa em ordem" no fechamento do dia: {{ bonus ? '+' + bonus + ' XP' : 'faça 1 tarefa completa' }} (contam até 3)</small>
      <div class="lv-barra"><i :style="{ width: Math.min(tarefasHoje.length, 3) / 3 * 100 + '%' }"></i></div>
      <button class="btn largo lv-bt" @click="escolher = true">Fiz uma tarefa da casa</button>
    </div>
    <template v-if="tarefasHoje.length">
      <span class="rotulo">Tarefas de hoje</span>
      <div class="cartao"><div v-for="t in tarefasHoje" :key="t.id" class="lv-reg"><b>{{ t.nome }}</b><span><small>{{ t.hora }} · últimos passos ✓</small> <button class="btn-mini" @click="desfazer(t)" :aria-label="'Desfazer ' + t.nome">↺</button></span></div></div>
    </template>

    <span class="rotulo">Esta semana</span>
    <div class="lv-nums">
      <div><b>{{ sem.celTrab }}/{{ sem.uteis }}</b><small>dias sem celular no trabalho</small></div>
      <div><b>{{ sem.noites }}/{{ sem.dias }}</b><small>noites sem celular com ela</small></div>
      <div><b>{{ sem.tarefas }}</b><small>tarefas extras da casa</small></div>
    </div>

    <span class="rotulo">Tempo juntos hoje</span>
    <div class="lv-chips"><button v-for="[n, m] in JUNTOS" :key="m" :class="{ on: juntosHoje === m }" :aria-pressed="juntosHoje === m" @click="marcarJuntos(m)">{{ n }}</button></div>
    <small class="suave">Só tempo de qualidade: sem celular, fazendo algo juntos. Fora do jogo.{{ sem.juntosMin ? ' Semana: ' + (sem.juntosMin >= 60 ? Math.floor(sem.juntosMin / 60) + ' h' + (sem.juntosMin % 60 ? ' ' + sem.juntosMin % 60 + ' min' : '') : sem.juntosMin + ' min') + '.' : '' }}</small>

    <span class="rotulo">Conversas e combinados</span>
    <div class="cartao">
      <p v-if="!conversas.length" class="suave">Nada registrado. Anote o assunto, o que vocês combinaram e quando conferir se está de pé.</p>
      <div v-for="c in conversas" :key="c.id" class="lv-reg">
        <button class="linha-info" @click="abrirConv(c)"><b>{{ c.assunto }}</b><small>{{ c.combinado ? 'Combinado: ' + c.combinado : 'sem combinado' }}</small></button>
        <button v-if="aRever(c)" class="btn-mini lv-rever" @click="revisada(c)">conferir</button>
        <small v-else-if="c.rever">rever {{ fmtD(c.rever) }}</small>
      </div>
      <button class="btn largo" style="margin-top:10px" @click="abrirConv()">+ Registrar conversa</button>
    </div>
    <p class="dica">Fora do jogo. Use "Organizar" na Mochila se quiser esconder esta área.</p>

    <Modal v-if="escolher" titulo="Qual tarefa?" @fechar="escolher = false">
      <p class="suave">Depois vêm os últimos passos.</p>
      <div class="lv-chips"><button v-for="n in TAREFAS" :key="n" @click="fiz(n)">{{ n }}</button></div>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="escolher = false">Cancelar</button></div>
    </Modal>
    <Modal v-if="conv.aberto" :titulo="conv.id ? 'Conversa' : 'Nova conversa'" @fechar="conv.aberto = false">
      <label class="campo">Assunto<input v-model="conv.assunto" maxlength="80" placeholder="Ex.: celular no trabalho"></label>
      <label class="campo">O que combinamos<textarea v-model="conv.combinado" rows="3" maxlength="300"></textarea></label>
      <label class="campo">Conferir em<input type="date" v-model="conv.rever"></label>
      <div class="acoes"><button v-if="conv.id" class="btn perigo" @click="excluirConv">Excluir</button><span class="espaco"></span><button class="btn" @click="conv.aberto = false">Cancelar</button><button class="btn primario" @click="salvarConv">Salvar</button></div>
    </Modal>
  </section>`
};
