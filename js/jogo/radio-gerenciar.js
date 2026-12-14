// Rádio › Gerenciar (v2.5): um lugar só para editar Chamados do rádio, tarefas da Casa e Reserva.
// Mesmo padrão nas três listas: nome real em destaque, resumo embaixo, ✎ abre o editor, interruptor liga/desliga sem abrir.
import { ref, computed, reactive, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { salvo } from '../modulos/aj-ui.js';
import { db, vivo, agora } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { AREAS, TAMANHOS } from './config.js';
import { salvarChamado, excluirChamado, usarListaCombinada } from './chamados-servico.js';
import { freqTxt, vaiParaRadio, aplicar, idLavinia } from './triagem.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { lerCfg as lerCfgCasa } from '../servicos/casa-servico.js';

const DOW = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const FREQS = [['diaria', 'Todo dia'], ['semanal', 'Semanal'], ['mensal', 'Mensal'], ['bimestral', 'A cada 2 meses'], ['semestral', 'A cada 6 meses'], ['cada', 'A cada N dias']];
const sem = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default {
  components: { Modal },
  props: { chamados: { type: Array, default: () => [] }, aleatorias: { type: Number, default: 0 } },
  emits: ['ir', 'migrar'],
  setup(props) {
    const aba = ref(sessionStorage.getItem('rgAba') || 'chamados');
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('rgAba', k); };
    const busca = ref(sessionStorage.getItem('rgBusca') || ''); sessionStorage.removeItem('rgBusca');
    const casa = vivo(async () => (await db.casaTarefas.toArray()).filter((t) => !t.excluido), []);
    const pessoas = vivo(async () => ((await lerCfgCasa()).pessoas || []).filter((p) => !p.excluido), []);
    onMounted(async () => { if (!((await lerCfgCasa()).pessoas || []).length) await idLavinia(); }); // a triagem já usa a Lavinia
    const nomesDe = (t) => (t.pessoas || []).map((id) => pessoas.value.find((p) => p.id === id)?.nome).filter(Boolean);
    const filtra = (L, f) => { const q = sem(busca.value.trim()); return q ? L.filter((x) => sem(f(x)).includes(q)) : L; };
    const listaCh = computed(() => filtra(props.chamados.filter((c) => !c.excluido), (c) => c.nome + ' ' + (c.jogoNome || ''))
      .sort((a, b) => (a.ativo === false) - (b.ativo === false) || a.nome.localeCompare(b.nome, 'pt-BR')));
    const ordemCasa = (a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || a.nome.localeCompare(b.nome, 'pt-BR');
    const listaCasa = computed(() => filtra(casa.value.filter((t) => !t.reserva), (t) => t.nome).sort(ordemCasa));
    const listaRes = computed(() => filtra(casa.value.filter((t) => t.reserva), (t) => t.nome).sort(ordemCasa));
    const conta = computed(() => ({ chamados: props.chamados.filter((c) => !c.excluido && c.ativo !== false).length, casa: casa.value.filter((t) => !t.reserva).length, reserva: casa.value.filter((t) => t.reserva).length }));
    const resumoCh = (c) => `${c.vezes}× por ${c.periodo === 'mes' ? 'mês' : 'semana'}${c.dias?.length ? ' · ' + c.dias.map((d) => DOW[d]).join('') : ''} · ${TAMANHOS[c.tamanho]?.split(' ')[0] || ''} · ${AREAS[c.area]?.nome || ''}`;
    const resumoCasa = (t) => freqTxt(t) + (nomesDe(t).length ? ' · eu ou ' + nomesDe(t).join(' ou ') : '') + (t.reserva ? ' · ' + (t.reserva === 'lavi' ? 'Lavinia faz' : 'mais tarde') : vaiParaRadio(t) ? ' · vale como Chamado' : '');

    // ----- liga/desliga -----
    const alternarCh = async (c) => { await salvarChamado({ ...c, ativo: c.ativo === false }); salvo(); };
    async function escolha(t, v) { const tg = await db.meta.get('casaTriagem'); if (tg) await db.meta.put({ ...tg, escolhas: { ...tg.escolhas, [t.id]: v }, atualizadoEm: agora() }); }
    async function alternarCasa(t) {
      if (t.reserva) { await aplicar(t, 'eu'); await escolha(t, 'eu'); avisar('✓ ' + t.nome + ' voltou para a Rotina'); }
      else { await aplicar(t, 'depois'); await escolha(t, 'depois'); avisar(t.nome + ' foi para a Reserva'); }
    }

    // ----- editor de Chamado -----
    const ed = ref(null); // { tipo: 'ch' | 'casa', v: {...}, jogo: false }
    const novoCh = () => ({ nome: '', jogoNome: '', lore: '', vezes: 1, periodo: 'semana', tamanho: 'medio', area: 'disciplina', dias: [], ativo: true });
    const editarCh = (c) => { ed.value = { tipo: 'ch', v: JSON.parse(JSON.stringify({ ...novoCh(), ...(c || {}) })), jogo: false }; };
    const novoCasa = () => ({ id: null, nome: '', freq: 'semanal', dias: [], cada: 7, ic: '', pessoas: [] });
    const editarCasa = (t) => { ed.value = { tipo: 'casa', v: t ? { id: t.id, nome: t.nome, freq: t.freq, dias: [...(t.dias || [])], cada: t.cada || 7, ic: t.ic || '', pessoas: [...(t.pessoas || [])] } : novoCasa() }; };
    const novo = () => (aba.value === 'chamados' ? editarCh(null) : editarCasa(null));
    const alternarPessoa = (id) => { const L = ed.value.v.pessoas; const i = L.indexOf(id); if (i >= 0) L.splice(i, 1); else L.push(id); };
    const alternarDia = (d) => { const L = ed.value.v.dias || (ed.value.v.dias = []); const i = L.indexOf(d); if (i >= 0) L.splice(i, 1); else L.push(d); L.sort(); };
    async function salvar() {
      const x = ed.value.v;
      if (!x.nome.trim()) return avisar('Dê um nome');
      if (ed.value.tipo === 'ch') {
        x.vezes = Math.max(1, Math.min(14, parseInt(x.vezes, 10) || 1));
        if (!x.jogoNome.trim()) x.jogoNome = x.nome;
        if (!x.lore.trim()) x.lore = 'O rádio chiou e repetiu o pedido duas vezes. Alguém precisa disso feito.';
        await salvarChamado(x); avisar('Chamado salvo');
      } else {
        if (x.freq === 'semanal' && !x.dias.length) return avisar('Escolha pelo menos um dia');
        const dados = { nome: x.nome.trim(), freq: x.freq, dias: x.freq === 'semanal' || x.freq === 'diaria' ? [...x.dias] : [], cada: x.freq === 'cada' ? Math.max(1, +x.cada || 1) : undefined, pessoas: [...(x.pessoas || [])], atualizadoEm: agora() };
        if (x.id) { await db.casaTarefas.update(x.id, dados); const t = await db.casaTarefas.get(x.id); if (t && !t.pausadaEm) await db.casaTarefas.update(x.id, { noRadio: vaiParaRadio(t) }); }
        else { const id = 'ct-' + Date.now().toString(36); await db.casaTarefas.put({ id, ...dados, ic: '🏠', desde: hojeStr(), ordem: 999, noRadio: vaiParaRadio(dados), rotina: true, hora: '', excluido: false }); await escolha({ id }, 'eu'); }
        avisar('Tarefa salva');
      }
      ed.value = null;
    }
    async function excluir() {
      const x = ed.value.v;
      if (ed.value.tipo === 'ch') {
        if (!(await confirmar({ titulo: 'Excluir Chamado?', texto: `"${x.nome}" sai da lista. O que já foi feito continua contando.`, ok: 'Excluir', perigo: true }))) return;
        await excluirChamado(x.id);
      } else {
        if (!(await confirmar({ titulo: 'Não fazemos "' + x.nome + '"?', texto: 'A tarefa sai da Casa, da Rotina e do Rádio. O histórico fica guardado' + (String(x.id).startsWith('cs-') ? ' e ela pode voltar pela triagem ("Trazer de volta as tarefas padrão").' : '.'), ok: 'Tirar', perigo: true }))) return;
        await db.casaTarefas.update(x.id, { excluido: true, atualizadoEm: agora() });
        const ch = await db.jChamados.get('casa-' + x.id); if (ch && !ch.excluido) await db.jChamados.update(ch.id, { ativo: false, atualizadoEm: agora() });
      }
      ed.value = null;
    }
    async function combinada() { const n = await usarListaCombinada(); avisar(n ? `${n} Chamados adicionados` : 'A lista combinada já está aqui'); }
    return { pessoas, alternarPessoa, aba, irAba, busca, conta, listaCh, listaCasa, listaRes, resumoCh, resumoCasa, alternarCh, alternarCasa, ed, editarCh, editarCasa, novo, alternarDia, salvar, excluir, combinada, DOW, FREQS, AREAS, TAMANHOS };
  },
  template: `
  <section class="rg ap">
    <div class="ap-abas" role="tablist">
      <button role="tab" :aria-selected="aba==='chamados'" :class="{ on: aba==='chamados' }" @click="irAba('chamados')">Chamados · {{ conta.chamados }}</button>
      <button role="tab" :aria-selected="aba==='casa'" :class="{ on: aba==='casa' }" @click="irAba('casa')">Casa · {{ conta.casa }}</button>
      <button role="tab" :aria-selected="aba==='reserva'" :class="{ on: aba==='reserva' }" @click="irAba('reserva')">Reserva · {{ conta.reserva }}</button>
    </div>
    <input v-model="busca" class="ap-busca" type="search" placeholder="Buscar Chamado ou tarefa" aria-label="Buscar Chamado ou tarefa">
    <p class="ap-nota" v-if="aba==='chamados'">O rádio sorteia de 1 a 3 destes por dia, priorizando o que está atrasado.</p>
    <p class="ap-nota" v-else-if="aba==='casa'">Tarefas da Casa que estão na Rotina. Desligar manda para a Reserva (sem cobrar nada).</p>
    <p class="ap-nota" v-else>Guardadas: não aparecem na Rotina nem contam como falha. Ligue quando for começar.</p>

    <div class="ap-card">
      <button v-if="aba !== 'reserva'" class="ap-l ap-add" @click="novo">{{ aba==='chamados' ? 'Novo Chamado' : 'Nova tarefa da Casa' }}</button>
      <template v-if="aba==='chamados'">
        <div v-for="c in listaCh" :key="c.id" class="ap-l" :class="{ off: c.ativo === false }">
          <button class="ap-t" :aria-label="'Editar ' + c.nome" @click="editarCh(c)"><b>{{ c.nome }}</b><small>{{ resumoCh(c) }}</small></button>
          <span class="ap-sw"><input type="checkbox" :checked="c.ativo !== false" @change="alternarCh(c)" :aria-label="'Ativo: ' + c.nome"><i></i></span>
        </div>
      </template>
      <template v-else>
        <div v-for="t in (aba==='casa' ? listaCasa : listaRes)" :key="t.id" class="ap-l" :class="{ off: !!t.reserva }">
          <button class="ap-t" :aria-label="'Editar ' + t.nome" @click="editarCasa(t)"><b>{{ t.ic }} {{ t.nome }}</b><small>{{ resumoCasa(t) }}</small></button>
          <span class="ap-sw"><input type="checkbox" :checked="!t.reserva" @change="alternarCasa(t)" :aria-label="'Na Rotina: ' + t.nome"><i></i></span>
        </div>
      </template>
    </div>
    <p v-if="(aba==='chamados' ? listaCh : aba==='casa' ? listaCasa : listaRes).length === 0" class="ap-nota">{{ busca ? 'Nada encontrado.' : aba==='reserva' ? 'A Reserva está vazia.' : 'Nada aqui ainda.' }}</p>

    <section class="ap-sec"><h3>Mais</h3><div class="ap-card">
      <button v-if="aleatorias" class="ap-l ap-acao" @click="$emit('migrar')">Virar Chamados ({{ aleatorias }} aleatória(s) na Rotina)</button>
      <button v-if="aba==='chamados'" class="ap-l ap-acao" @click="combinada">Usar a lista combinada</button>
      <button v-if="aba!=='chamados'" class="ap-l ap-acao" @click="$emit('ir', 'triagem')">Refazer a triagem</button>
      <button v-if="aba!=='chamados'" class="ap-l ap-acao" @click="$emit('ir', 'casa')">Histórico da Casa</button>
    </div></section>

    <Modal v-if="ed" :titulo="ed.tipo==='ch' ? (ed.v.id ? 'Editar Chamado' : 'Novo Chamado') : (ed.v.id ? 'Editar tarefa' : 'Nova tarefa da Casa')" @fechar="ed = null">
      <label class="campo">{{ ed.tipo==='ch' ? 'O que é (vida real)' : 'Nome' }} <input v-model="ed.v.nome" :placeholder="ed.tipo==='ch' ? 'Ex.: Ligar para a família' : 'Ex.: Limpar a geladeira'"></label>
      <template v-if="ed.tipo==='ch'">
        <div class="campo"><span>Quantas vezes</span><div class="rg-op"><button v-for="n in [1,2,3,4,5,7]" :key="n" type="button" :class="{ on: +ed.v.vezes === n }" @click="ed.v.vezes = n">{{ n === 7 ? 'todo dia' : n + '×' }}</button></div>
          <div class="rg-op"><button type="button" :class="{ on: ed.v.periodo==='semana' }" @click="ed.v.periodo='semana'">por semana</button><button type="button" :class="{ on: ed.v.periodo==='mes' }" @click="ed.v.periodo='mes'">por mês</button></div></div>
        <div class="campo"><span>Só nestes dias (opcional)</span><div class="rg-op rg-dias"><button v-for="(d, i) in DOW" :key="i" type="button" :class="{ on: (ed.v.dias || []).includes(i) }" :aria-pressed="(ed.v.dias || []).includes(i)" @click="alternarDia(i)">{{ d }}</button></div></div>
        <div class="campo"><span>Tamanho</span><div class="rg-op"><button v-for="(t, k) in TAMANHOS" :key="k" type="button" :class="{ on: ed.v.tamanho===k }" @click="ed.v.tamanho=k">{{ t.split(' ')[0] }}</button></div></div>
        <div class="campo"><span>Área</span><div class="rg-op"><button v-for="(a, k) in AREAS" :key="k" type="button" :class="{ on: ed.v.area===k }" @click="ed.v.area=k">{{ a.nome }}</button></div></div>
        <button type="button" class="rg-jogo" :aria-expanded="ed.jogo" @click="ed.jogo = !ed.jogo"><span>No jogo: nome e lore</span><small>{{ ed.v.jogoNome || 'automático' }} {{ ed.jogo ? '▾' : '▸' }}</small></button>
        <template v-if="ed.jogo">
          <label class="campo">Nome no jogo <input v-model="ed.v.jogoNome" placeholder="Em branco = o mesmo nome"></label>
          <label class="campo">Lore <textarea v-model="ed.v.lore" rows="2" placeholder="Uma frase da história (opcional)"></textarea></label>
        </template>
      </template>
      <template v-else>
        <div class="campo"><span>Frequência</span><div class="rg-op"><button v-for="[k, n] in FREQS" :key="k" type="button" :class="{ on: ed.v.freq===k }" @click="ed.v.freq=k">{{ n }}</button></div></div>
        <div v-if="ed.v.freq==='semanal' || ed.v.freq==='diaria'" class="campo"><span>Dias {{ ed.v.freq==='diaria' ? '(nenhum = todo dia)' : '' }}</span><div class="rg-op rg-dias"><button v-for="(d, i) in DOW" :key="i" type="button" :class="{ on: ed.v.dias.includes(i) }" :aria-pressed="ed.v.dias.includes(i)" @click="alternarDia(i)">{{ d }}</button></div></div>
        <label v-if="ed.v.freq==='cada'" class="campo">A cada quantos dias <input type="number" min="1" inputmode="numeric" v-model="ed.v.cada"></label>
        <div class="campo"><span>Quem pode fazer</span>
          <div class="rg-op"><span class="rg-fixo">Eu</span><button v-for="p in pessoas" :key="p.id" type="button" :class="{ on: ed.v.pessoas.includes(p.id) }" :aria-pressed="ed.v.pessoas.includes(p.id)" @click="alternarPessoa(p.id)">{{ ed.v.pessoas.includes(p.id) ? '✓ ' : '+ ' }}{{ p.nome }}</button></div>
          <small v-if="pessoas.length" class="rg-dica">Com {{ pessoas.map((p) => p.nome).join(' ou ') }} marcada, na Rotina e no Refúgio aparece a opção "{{ pessoas[0].nome }} fez" (também conta como feito).</small>
</div>
      </template>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluir">{{ ed.tipo==='ch' ? 'Excluir' : 'Não fazemos' }}</button><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </section>`
};
