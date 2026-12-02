// Casa: Histórico, Notas e Ajustes (pessoas + tarefas).
import { ref, reactive, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, uid } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as CA from '../servicos/casa-servico.js';
import * as R from '../servicos/rotina-servico.js';
import { DIFS } from '../servicos/jogo-servico.js';

export const Historico = {
  setup() {
    const c = inject('casa');
    const mes = ref(c.hoje.value.slice(0, 7));
    const mudar = (n) => { const [a, m] = mes.value.split('-').map(Number); const d = new Date(a, m - 1 + n, 1); mes.value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    const nomeT = computed(() => Object.fromEntries(c.tarefas.value.map((t) => [t.id, t])));
    const doMes = computed(() => c.marcV.value.filter((m) => (m.valor === 'f' || m.valor === 'o') && m.data.startsWith(mes.value) && nomeT.value[m.atividadeId.slice(5)]).sort((a, b) => b.data.localeCompare(a.data) || (b.atualizadoEm || '').localeCompare(a.atualizadoEm || '')));
    const porPessoa = computed(() => { const r = {}; for (const m of doMes.value) { const k = c.quemTxt(m); r[k] = (r[k] || 0) + 1; } const tot = doMes.value.length || 1; return Object.entries(r).sort((a, b) => b[1] - a[1]).map(([n, q]) => ({ n: n === 'eu' ? 'Eu' : n, q, p: Math.round(q / tot * 100) })); });
    const porDia = computed(() => { const g = []; for (const m of doMes.value) { let x = g[g.length - 1]; if (!x || x.d !== m.data) g.push((x = { d: m.data, itens: [] })); x.itens.push(m); } return g; });
    const nomeMes = computed(() => { const t = new Date(mes.value + '-15').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); });
    const fmtD = (s) => { const t = R.pd(s).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }); return t[0].toUpperCase() + t.slice(1); };
    const hora = (m) => { const d = new Date(m.atualizadoEm); return m.data === R.ds(d) ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : ''; };
    return { c, mes, mudar, nomeMes, doMes, porPessoa, porDia, nomeT, fmtD, hora };
  },
  template: `
  <div class="pilha">
    <div class="ca-semnav"><button class="btn-mini" @click="mudar(-1)">‹</button><b>{{ nomeMes }}</b><button class="btn-mini" @click="mudar(1)" :disabled="mes >= c.hoje.value.slice(0,7)">›</button></div>
    <div class="ca-cartao">
      <div class="ca-cab"><b>Quem fez</b><small>{{ doMes.length }} tarefa(s)</small></div>
      <p v-if="!porPessoa.length" class="suave">Nada registrado neste mês.</p>
      <div v-for="p in porPessoa" :key="p.n" class="ca-pp"><span>{{ p.n }}</span><div class="ca-barra"><i :style="{ width: p.p + '%' }"></i></div><b>{{ p.q }}</b></div>
    </div>
    <div v-for="g in porDia" :key="g.d" class="ca-cartao">
      <div class="ca-cab"><b>{{ fmtD(g.d) }}</b><small>{{ g.itens.length }}</small></div>
      <div v-for="m in g.itens" :key="m.id" class="ca-hl"><span class="ca-ic">{{ nomeT[m.atividadeId.slice(5)].ic }}</span><span class="cresce">{{ nomeT[m.atividadeId.slice(5)].nome }}</span><small class="suave">{{ c.quemTxt(m) }}{{ hora(m) ? ' · ' + hora(m) : '' }}</small></div>
    </div>
  </div>`
};

export const Notas = {
  components: { Modal },
  setup() {
    const notas = vivo(() => db.casaNotas.toArray(), []);
    const lista = computed(() => notas.value.filter((n) => !n.excluido).sort((a, b) => (b.fixa ? 1 : 0) - (a.fixa ? 1 : 0) || b.atualizadoEm.localeCompare(a.atualizadoEm)));
    const nova = ref(''), ed = reactive({ on: false, n: null });
    async function add() { if (!nova.value.trim()) return; await CA.salvarNota({ texto: nova.value }); nova.value = ''; }
    async function salvar() { if (!ed.n.texto.trim()) return avisar('Escreva algo'); await CA.salvarNota(ed.n); ed.on = false; }
    async function excluir() { if (await confirmar({ titulo: 'Excluir nota?', ok: 'Excluir', perigo: true })) { await CA.excluirNota(ed.n.id); ed.on = false; } }
    const fixar = (n) => CA.salvarNota({ ...n, fixa: !n.fixa });
    const fmt = (s) => new Date(s).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
    return { lista, nova, ed, add, salvar, excluir, fixar, fmt };
  },
  template: `
  <div class="pilha">
    <div class="ca-cartao ca-nova"><textarea v-model="nova" rows="2" placeholder="Anotar algo da casa (ex.: trocar resistência do chuveiro, medida da cortina…)"></textarea><button class="btn primario" @click="add">Adicionar</button></div>
    <p v-if="!lista.length" class="suave">Nenhuma nota.</p>
    <div v-for="n in lista" :key="n.id" class="ca-cartao ca-nota" @click="ed.n = { ...n }; ed.on = true">
      <p>{{ n.texto }}</p>
      <div class="ca-nota-pe"><small class="suave">{{ fmt(n.atualizadoEm) }}</small><button class="btn-x" :class="{ on: n.fixa }" @click.stop="fixar(n)" :aria-label="n.fixa ? 'Desafixar' : 'Fixar'">📌</button></div>
    </div>
    <Modal v-if="ed.on" titulo="Nota" @fechar="ed.on=false">
      <textarea v-model="ed.n.texto" rows="6" class="ca-ta"></textarea>
      <div class="acoes"><button class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};

const DSIG = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const Ajustes = {
  components: { Modal },
  setup() {
    const c = inject('casa');
    const sec = ref('tarefas'), busca = ref('');
    // pessoas
    const novaP = ref('');
    async function addP() { const n = novaP.value.trim(); if (!n) return; const cfg = { ...c.cfg.value, pessoas: [...(c.cfg.value.pessoas || []), { id: uid(), nome: n }] }; await CA.salvarCfg(cfg); novaP.value = ''; }
    async function renP(p, n) { if (!n?.trim() || n.trim() === p.nome) return; await CA.salvarCfg({ ...c.cfg.value, pessoas: c.cfg.value.pessoas.map((x) => (x.id === p.id ? { ...x, nome: n.trim() } : x)) }); }
    async function delP(p) { if (!(await confirmar({ titulo: `Remover ${p.nome}?`, texto: 'O histórico fica (aparece como "Outra pessoa").', ok: 'Remover', perigo: true }))) return; await CA.salvarCfg({ ...c.cfg.value, pessoas: c.cfg.value.pessoas.filter((x) => x.id !== p.id) }); }
    // tarefas
    const grupos = computed(() => {
      const q = busca.value.trim().toLowerCase(), l = c.tarefas.value.filter((t) => !q || t.nome.toLowerCase().includes(q));
      const g = [['Diárias', l.filter((t) => t.freq === 'diaria')]];
      [1, 2, 3, 4, 5, 6, 0].forEach((d) => g.push([CA.ICDIA[d] + ' ' + CA.DIAS[d], l.filter((t) => t.freq === 'semanal' && (t.dias || [])[0] === d)]));
      g.push(['Mensais', l.filter((t) => t.freq === 'mensal')], ['Bimestrais', l.filter((t) => t.freq === 'bimestral')], ['Semestrais', l.filter((t) => t.freq === 'semestral')], ['A cada N dias', l.filter((t) => t.freq === 'cada')]);
      return g.filter((x) => x[1].length);
    });
    const ed = reactive({ on: false, t: null });
    function novo() { Object.assign(ed, { on: true, t: { nome: '', ic: '🏠', freq: 'semanal', dias: [(new Date().getDay())], cada: 15, inicio: c.hoje.value, hora: '', pessoas: [], rotina: true, dificuldade: 'media' } }); }
    function editar(t) { Object.assign(ed, { on: true, t: JSON.parse(JSON.stringify({ cada: 15, inicio: c.hoje.value, dificuldade: 'media', ...t })) }); }
    const alt = (l, v) => { const i = l.indexOf(v); if (i >= 0) l.splice(i, 1); else l.push(v); };
    async function salvar() {
      const t = ed.t; if (!t.nome.trim()) return avisar('Informe o nome');
      if (t.freq === 'semanal' && !t.dias.length) return avisar('Escolha ao menos um dia');
      if (CA.ehFixa(t)) delete t.inicio; else t.dias = [];
      await CA.salvarTarefa(t); ed.on = false; avisar('Salvo');
    }
    async function excluir() { if (await confirmar({ titulo: `Excluir "${ed.t.nome}"?`, texto: 'O histórico já feito fica.', ok: 'Excluir', perigo: true })) { await CA.excluirTarefa(ed.t.id); ed.on = false; } }
    async function pausar() { await CA.pausarTarefa(ed.t, !ed.t.pausadaEm); ed.on = false; avisar(ed.t.pausadaEm ? 'Reativada' : 'Pausada'); }
    return { DIFS, COMODOS: CA.COMODOS, comodoDe: CA.comodoDe, c, sec, busca, novaP, addP, renP, delP, grupos, ed, novo, editar, alt, salvar, excluir, pausar, FREQS: CA.FREQS, DSIG };
  },
  template: `
  <div class="pilha">
    <div class="chips"><button class="chip" :class="{ ativo: sec==='tarefas' }" @click="sec='tarefas'">Tarefas</button><button class="chip" :class="{ ativo: sec==='pessoas' }" @click="sec='pessoas'">Pessoas</button></div>
    <template v-if="sec==='pessoas'">
      <p class="dica">Quem também pode fazer tarefas da casa. Em cada tarefa você escolhe quem pode fazer; sem ninguém marcado, a tarefa é só sua.</p>
      <div class="ca-cartao">
        <div v-for="p in c.pessoas.value" :key="p.id" class="ca-hl"><input class="cresce ca-pnome" :value="p.nome" @change="renP(p, $event.target.value)" aria-label="Nome"><button class="btn-x" @click="delP(p)" aria-label="Remover">×</button></div>
        <p v-if="!c.pessoas.value.length" class="suave">Ninguém cadastrado.</p>
        <div class="ca-add"><input v-model="novaP" placeholder="Ex.: Diarista, Namorada, Mãe" @keyup.enter="addP"><button class="btn primario" @click="addP">+</button></div>
      </div>
    </template>
    <template v-else>
      <input v-model="busca" placeholder="Buscar tarefa" class="ca-busca">
      <div v-for="[g, itens] in grupos" :key="g" class="ca-cartao">
        <div class="ca-cab"><b>{{ g }}</b><small>{{ itens.length }}</small></div>
        <button v-for="t in itens" :key="t.id" class="ca-aj" :class="{ pausada: t.pausadaEm }" @click="editar(t)">
          <span class="ca-ic">{{ COMODOS.find(k => k.k===comodoDe(t)).ic }}</span><span class="cresce">{{ t.nome }}<small class="suave">{{ t.pausadaEm ? ' · pausada' : '' }}{{ t.rotina===false ? ' · fora do To-Do' : '' }}{{ t.hora ? ' · ' + t.hora : '' }}</small></span>
          <small class="ca-quemtag">{{ (t.pessoas||[]).length ? (t.pessoas.map(c.nomeP).join(', ')) : 'só eu' }}</small>
        </button>
      </div>
      <button class="fab ca-fab" @click="novo" aria-label="Nova tarefa">+</button>
    </template>

    <Modal v-if="ed.on" :titulo="ed.t.id ? 'Editar tarefa' : 'Nova tarefa'" @fechar="ed.on=false">
      <div class="linha"><label class="campo" style="max-width:72px">Ícone <input v-model="ed.t.ic" maxlength="2"></label><label class="campo cresce">Nome <input v-model="ed.t.nome"></label></div>
      <div class="dp-rot">Cômodo</div>
      <div class="dp-chips ca-ch"><button v-for="k in COMODOS" :key="k.k" :class="{ on: comodoDe(ed.t)===k.k }" @click="ed.t.comodo=k.k">{{ k.ic }} {{ k.n }}</button></div>
      <div class="dp-rot">Frequência</div>
      <div class="dp-chips ca-ch"><button v-for="f in FREQS" :key="f.k" :class="{ on: ed.t.freq===f.k }" @click="ed.t.freq=f.k">{{ f.n }}</button></div>
      <template v-if="ed.t.freq==='semanal' || ed.t.freq==='diaria'">
        <div class="dp-rot">{{ ed.t.freq==='diaria' ? 'Dias (vazio = todos)' : 'Dia(s) da semana' }}</div>
        <div class="dp-chips ca-ch"><button v-for="(d, i) in DSIG" :key="i" :class="{ on: ed.t.dias.includes(i) }" @click="alt(ed.t.dias, i)">{{ d }}</button></div>
      </template>
      <template v-else>
        <div class="linha"><label v-if="ed.t.freq==='cada'" class="campo">A cada (dias) <input type="number" min="1" v-model.number="ed.t.cada"></label><label class="campo">{{ ed.t.id ? 'Primeira vez (se nunca feita)' : 'Primeira vez' }} <input type="date" v-model="ed.t.inicio"></label></div>
        <p class="dica">Depois da primeira, vence {{ ed.t.freq==='cada' ? ed.t.cada + ' dias' : ({ mensal: '30', bimestral: '60', semestral: '182' })[ed.t.freq] + ' dias' }} após a última vez feita.</p>
      </template>
      <label class="campo">Horário (opcional) <input type="time" v-model="ed.t.hora"></label>
      <div class="dp-rot">Dificuldade no jogo <small class="suave">· XP de Ordem {{ ['diaria','semanal'].includes(ed.t.freq) ? 10 : 30 }}; muda só a vida perdida se atrasar</small></div>
      <div class="dp-chips ca-ch"><button v-for="(d, k) in DIFS" :key="k" :class="{ on: ed.t.dificuldade===k }" @click="ed.t.dificuldade=k">{{ d.n }}</button></div>
      <div class="dp-rot">Quem pode fazer além de mim</div>
      <div class="dp-chips ca-ch"><button :class="{ on: !ed.t.pessoas.length }" @click="ed.t.pessoas=[]">Só eu</button><button v-for="p in c.pessoas.value" :key="p.id" :class="{ on: ed.t.pessoas.includes(p.id) }" @click="alt(ed.t.pessoas, p.id)">{{ p.nome }}</button></div>
      <p v-if="!c.pessoas.value.length" class="dica">Cadastre pessoas em Ajustes › Pessoas.</p>
      <label class="da-sw"><input type="checkbox" v-model="ed.t.rotina"> Mostrar no To-Do da Rotina (conta no %)</label>
      <div class="acoes"><template v-if="ed.t.id"><button class="btn perigo" @click="excluir">Excluir</button><button class="btn" @click="pausar">{{ ed.t.pausadaEm ? 'Reativar' : 'Pausar' }}</button></template><span class="espaco"></span><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
