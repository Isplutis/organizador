// Casa = Manutenção do Refúgio (v2.31.0, protótipo aprovado em 15/12): manutenções periódicas com quem faz e próxima data,
// e "Lavinia fora" (mestrado), que põe as tarefas dela na Rotina com um toque. Tudo editável: adicionar, alterar, pausar, remover.
// v2.58.0: uma lista só (até domingo e depois), com as pausadas e "Lavinia fora" no fim.
// As marcações continuam em "marcacoes" (casa:<id>) e contam na Rotina; manutenção de "Você"/"Nós dois" vale Chamado no jogo.
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as CA from '../servicos/casa-servico.js';
import * as R from '../servicos/rotina-servico.js';

const fd = (s, hoje) => { if (!s) return '—'; const d = R.difDias(s, hoje); return d === 0 ? 'hoje' : d === 1 ? 'amanhã' : d < 0 ? 'atrasado ' + -d + 'd' : s.slice(8, 10) + '/' + s.slice(5, 7); };
const DS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const freqTxt = (t) => (t.freq === 'diaria' ? (t.dias?.length ? t.dias.map((d) => DS[d]).join(', ') : 'todo dia') : t.freq === 'semanal' ? 'toda semana · ' + (t.dias || []).map((d) => DS[d]).join(', ')
  : t.freq === 'cada' ? 'a cada ' + t.cada + ' dias' : ({ mensal: 'a cada 1 mês', bimestral: 'a cada 2 meses', semestral: 'a cada 6 meses' })[t.freq] || t.freq);

export default {
  emits: ['ir'],
  components: { Modal },
  setup() {
    const hoje = R.hojeStr();
    const tarefas = vivo(() => db.casaTarefas.toArray(), []), cfg = vivo(() => CA.lerCfg(), { pessoas: [] });
    const marcs = vivo(() => db.marcacoes.where('atividadeId').startsWith('casa:').toArray(), []);
    const vivas = computed(() => tarefas.value.filter((t) => !t.excluido && !t.pausadaEm));
    const domingo = R.somaDias(hoje, (7 - new Date(hoje + 'T12:00').getDay()) % 7);
    const grupos = computed(() => { const l = CA.proximas(vivas.value.filter((t) => !t.fora), cfg.value, marcs.value, hoje), ate = (x) => !!x.prox && x.prox <= domingo; return [['ATÉ DOMINGO', l.filter(ate)], ['DEPOIS', l.filter((x) => !ate(x))]].filter(([, x]) => x.length); });
    const pausadas = computed(() => tarefas.value.filter((t) => !t.excluido && t.pausadaEm && !t.id.startsWith('cs-'))); // as da Casa antiga (cs-), paradas desde 15/12, ficam fora
    const fora = computed(() => vivas.value.filter((t) => t.fora).sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99)));
    const ligado = computed(() => CA.foraLigado(cfg.value));
    const passam = computed(() => vivas.value.filter((t) => !t.fora && t.quem === 'lavinia' && t.quemFora === 'eu'));

    async function feito(x) {
      if (!(await confirmar({ titulo: x.t.nome, texto: 'Marcar como feita hoje? A próxima data é calculada a partir de hoje.', ok: 'Feita' }))) return;
      await R.marcar(hoje, 'casa:' + x.t.id, x.t.hora || '', x.quem === 'lavinia' ? 'o' : 'f', x.quem === 'lavinia' ? 'Lavinia' : null);
      avisar('✓ ' + x.t.nome);
    }
    async function setFora(v) { await CA.mudarFora(v); avisar(v ? 'Lavinia fora: as tarefas entraram na sua Rotina' : 'Desligado: tudo volta para ela'); }

    // editar / adicionar / remover
    const ed = reactive({ aberto: false, v: null });
    const novo = (ehFora) => Object.assign(ed, { aberto: true, parada: false, v: { id: null, nome: '', ic: ehFora ? '🧽' : '🔧', freq: ehFora ? 'semanal' : 'mensal', cada: 15, dias: [], quem: 'eu', quemFora: '', fora: !!ehFora, inicio: R.somaDias(hoje, 7), hora: '' } });
    const editar = (t) => Object.assign(ed, { aberto: true, v: { id: t.id, nome: t.nome, ic: t.ic || '🔧', freq: t.freq, cada: t.cada || 15, dias: [...(t.dias || [])], quem: t.quem || 'eu', quemFora: t.quemFora || '', fora: !!t.fora, inicio: t.inicio || '', hora: t.hora || '' }, parada: !!t.pausadaEm });
    const alternarDia = (d) => { const i = ed.v.dias.indexOf(d); if (i >= 0) ed.v.dias.splice(i, 1); else ed.v.dias.push(d); };
    async function salvar() {
      const v = ed.v; if (!v.nome.trim()) return avisar('Dê um nome');
      if (v.freq === 'semanal' && !v.dias.length) return avisar('Escolha o(s) dia(s) da semana');
      const atual = v.id ? await db.casaTarefas.get(v.id) : null, prefixo = v.fora ? 'fora-' : 'mt-';
      const id = v.id || prefixo + Date.now().toString(36);
      await db.casaTarefas.put({ pessoas: [], rotina: true, desde: hoje, ordem: 99, ...(atual || {}), ...JSON.parse(JSON.stringify(v)), id, nome: v.nome.trim(), cada: +v.cada || 15,
        quemFora: v.quem === 'lavinia' ? v.quemFora : '', noRadio: !v.fora && v.quem !== 'lavinia', pausadaEm: atual?.pausadaEm || null, excluido: false, atualizadoEm: agora() });
      ed.aberto = false; avisar(v.id ? 'Alterado' : 'Adicionado');
    }
    async function pausar() { await CA.pausar(ed.v.id); ed.aberto = false; avisar('Pausada: ' + ed.v.nome); }
    async function ativar(t) { await CA.ativar(t); avisar('Ativada: ' + t.nome); }
    async function remover() {
      if (!(await confirmar({ titulo: 'Remover "' + ed.v.nome + '"?', texto: 'Sai da Casa, da Rotina e do Rádio. O histórico fica guardado.', ok: 'Remover', perigo: true }))) return;
      await db.casaTarefas.update(ed.v.id, { excluido: true, atualizadoEm: agora() }); ed.aberto = false;
    }
    return { hoje, grupos, pausadas, fora, ligado, passam, cfg, feito, setFora, pausar, ativar, ed, novo, editar, alternarDia, salvar, remover, fd, freqTxt, QUEM: CA.QUEM, FREQS: CA.FREQS, DS };
  },
  template: `
  <section class="pilha cs2">
      <p v-if="!grupos.length" class="dica">Nenhuma manutenção. Adicione a primeira.</p>
      <section v-for="[g, itens] in grupos" :key="g" class="f3-card">
        <span class="tj-et">{{ g }}</span>
        <div v-for="x in itens" :key="x.t.id" class="cs2-l">
          <button class="cs2-t" :aria-label="'Editar ' + x.t.nome" @click="editar(x.t)"><i aria-hidden="true">{{ x.t.ic || '🔧' }}</i><span><b>{{ x.t.nome }}</b><small>{{ freqTxt(x.t) }} · <em class="cs2-q" :class="x.quem">{{ QUEM[x.quem] }}</em>{{ x.ult ? ' · última ' + x.ult.slice(8, 10) + '/' + x.ult.slice(5, 7) : '' }}</small></span></button>
          <span class="cs2-p" :class="{ atr: x.atrasada, hj: x.prox === hoje }">{{ fd(x.prox, hoje) }}</span>
          <button class="rd-ck" :aria-label="'Feita: ' + x.t.nome" @click="feito(x)"></button>
        </div>
      </section>
      <button class="btn largo" @click="novo(false)">+ Manutenção</button>
      <p class="dica">No dia de fazer, a manutenção entra na Rotina e vira Chamado no Rádio (de "Você" e "Nós dois"). Toque no nome para alterar, pausar ou remover.</p>
      <details v-if="pausadas.length" class="f3-card"><summary>Pausadas ({{ pausadas.length }})</summary><p class="dica">Toque no nome para editar ou remover.</p>
        <div v-for="t in pausadas" :key="t.id" class="cs2-l"><button class="cs2-t" :aria-label="'Editar ' + t.nome" @click="editar(t)"><i aria-hidden="true">{{ t.ic || '🔧' }}</i><span><b>{{ t.nome }}</b><small>{{ freqTxt(t) }}</small></span></button><button class="btn" :aria-label="'Ativar ' + t.nome" @click="ativar(t)">Ativar</button></div>
      </details>
      <section class="f3-card cs2-fora">
        <div class="cs2-tog"><span><b>Lavinia fora (mestrado)</b><small>{{ ligado ? 'ligado desde ' + (cfg.fora.desde || '').split('-').reverse().slice(0, 2).join('/') + ': ela viaja no domingo e volta na sexta à tarde' : 'desligado: ligue na semana da mudança; nas férias dela, desligue' }}</small></span>
          <button class="cs2-sw" :class="{ on: ligado }" role="switch" :aria-checked="ligado" aria-label="Lavinia fora" @click="setFora(!ligado)"></button></div>
        <details :open="ligado"><summary>{{ ligado ? 'Na sua Rotina agora' : 'O que passa para você quando ligar' }} ({{ fora.length + passam.length }})</summary>
        <p class="dica">Muda também: <b>seg, ter e qui</b>, 20:30, ligação com ela no lugar do tempo livre · <b>quarta</b>, sair para o futebol às 19:50, e o remédio e a refeição da Lua das 20:00 passam para 19:45 · <b>massagem</b> 2x por semana.</p>
        <button v-for="t in fora" :key="t.id" class="cs2-t cs2-lf" @click="editar(t)"><i aria-hidden="true">{{ t.ic }}</i><span><b>{{ t.nome }}</b><small>{{ freqTxt(t) }}{{ t.hora ? ' · ' + t.hora : '' }}{{ t.quem === 'nos' ? ' · nós dois' : '' }}</small></span><span class="cs2-ed">editar</span></button>
        <div v-for="t in passam" :key="t.id" class="cs2-t cs2-lf"><i aria-hidden="true">{{ t.ic }}</i><span><b>{{ t.nome }}</b><small>manutenção · {{ ligado ? 'agora é sua' : 'hoje é da Lavinia' }}</small></span></div>
        <button class="btn largo" @click="novo(true)">+ Tarefa para quando ela estiver fora</button>
        <p class="dica">As tarefas valem também no fim de semana. Desligou, tudo volta para ela, sem perder o histórico.</p></details>
      </section>

    <Modal v-if="ed.aberto" :titulo="ed.v.id ? 'Alterar' : (ed.v.fora ? 'Nova tarefa (Lavinia fora)' : 'Nova manutenção')" @fechar="ed.aberto=false">
      <div class="grade-2"><label class="campo" style="max-width:80px">Ícone<input v-model="ed.v.ic" maxlength="2"></label><label class="campo">Nome<input v-model="ed.v.nome" maxlength="60" placeholder="ex.: limpar o ar-condicionado"></label></div>
      <label class="campo">Frequência<select v-model="ed.v.freq"><option v-for="f in FREQS" :key="f.k" :value="f.k">{{ f.n }}</option></select></label>
      <label v-if="ed.v.freq==='cada'" class="campo">A cada quantos dias<input type="number" min="1" v-model.number="ed.v.cada"></label>
      <div v-if="ed.v.freq==='semanal' || ed.v.freq==='diaria'"><span class="rotulo">{{ ed.v.freq === 'diaria' ? 'Dias (vazio = todo dia)' : 'Dias da semana' }}</span>
        <div class="fz-sub"><button v-for="(d, i) in DS" :key="i" class="chip" :class="{ ativo: ed.v.dias.includes(i) }" :aria-pressed="ed.v.dias.includes(i)" @click="alternarDia(i)">{{ d }}</button></div></div>
      <label v-else class="campo">Próxima vez<input type="date" v-model="ed.v.inicio"></label>
      <label class="campo">Horário (opcional)<input type="time" v-model="ed.v.hora"></label>
      <template v-if="!ed.v.fora"><span class="rotulo">Quem faz</span>
        <div class="fz-sub"><button v-for="(n, k) in QUEM" :key="k" class="chip" :class="{ ativo: ed.v.quem===k }" @click="ed.v.quem = k">{{ n }}</button></div>
        <template v-if="ed.v.quem==='lavinia'"><span class="rotulo">Quando ela estiver fora</span>
          <div class="fz-sub"><button class="chip" :class="{ ativo: ed.v.quemFora==='eu' }" @click="ed.v.quemFora = 'eu'">Passa para você</button><button class="chip" :class="{ ativo: !ed.v.quemFora }" @click="ed.v.quemFora = ''">Continua com ela</button></div></template></template>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="remover">Remover</button><button v-if="ed.v.id && !ed.v.fora && !ed.parada" class="btn" @click="pausar">Pausar</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </section>`
};
