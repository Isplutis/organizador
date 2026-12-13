// TRIAGEM DA CASA (06/12, revista em 07/12): cada tarefa da Casa recebe um destino. Nada é apagado.
//  Eu faço / Nós dois → a tarefa fica na Rotina (com o degradê da Casa). Semanal/mensal vale como Chamado no jogo ao ser marcada
//             (o Rádio só mostra; não entra no sorteio). "Nós dois": qualquer um marca (botão L = a Lavinia fez).
//  Lavinia / Depois → tarefa pausada, guardada na Reserva do rádio (não entra no sorteio nem conta como falha)
//  Editar: nome, frequência e dias; "Não fazemos" tira a tarefa da Casa (as padrão podem voltar pelo botão da triagem)
// A escolha fica gravada (meta 'casaTriagem') para refazer a triagem depois (mar/abr 2027).
import { ref, computed, reactive, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { comodoDe } from '../servicos/casa-servico.js';
// nome e lore no jogo por cômodo (o nome real aparece embaixo)
const LORE_CASA = {
  banheiro: ['Água limpa na torre', 'Água parada atrai doença. Banheiro limpo é enfermaria a menos.'],
  cozinha: ['Cozinha do Refúgio', 'Onde a comida é guardada, nada pode apodrecer. Os Ocos sentem o cheiro.'],
  sala: ['Salão da torre', 'É ali que vocês se reúnem à noite. Precisa parecer lar, não abrigo.'],
  quarto: ['Alojamento', 'Mochila arrumada é fuga rápida. Armário em ordem, cabeça em ordem.'],
  lavanderia: ['Varal do Refúgio', 'Roupa limpa protege a pele do frio e da cinza.'],
  pet: ['Canto da Farejadora', 'A Lua cuida de vocês nas rondas. Aqui é a vez de vocês cuidarem dela.'],
  geral: ['Manutenção do Refúgio', 'Um refúgio sem manutenção vira ruína em um inverno.']
};

const DIA3 = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const idChamado = (t) => 'casa-' + t.id;
export const vaiParaRadio = (t) => t.freq === 'semanal' || t.freq === 'mensal';
export function freqTxt(t) {
  if (t.freq === 'diaria') return t.dias?.length ? t.dias.map((d) => DIA3[d]).join(', ') : 'todo dia';
  if (t.freq === 'semanal') return (t.dias || []).map((d) => DIA3[d]).join(', ') || 'semanal';
  if (t.freq === 'cada') return 'a cada ' + t.cada + ' dias';
  return { mensal: 'mensal', bimestral: 'a cada 2 meses', semestral: 'a cada 6 meses' }[t.freq] || t.freq;
}
export function destinoTxt(t) {
  if (t.freq === 'diaria') return 'na Rotina · missão · ' + freqTxt(t);
  if (t.freq === 'semanal') return 'na Rotina · vale Chamado · ' + freqTxt(t);
  if (t.freq === 'mensal') return 'na Rotina · vale Chamado grande · 1×/mês';
  return 'na Rotina quando vencer · ' + freqTxt(t);
}
const ehLavi = (t, pessoas) => (t.pessoas || []).some((id) => /lav/i.test(pessoas.find((p) => p.id === id)?.nome || ''));

// aplica um destino a uma tarefa (usado na triagem e no "Ativar" da Reserva)
export async function idLavinia() {
  const c = (await db.meta.get('casaCfg')) || { chave: 'casaCfg', pessoas: [] };
  let p = (c.pessoas || []).find((x) => /lav/i.test(x.nome || ''));
  if (!p) { p = { id: 'p-lavinia', nome: 'Lavinia' }; await db.meta.put({ ...c, chave: 'casaCfg', pessoas: [...(c.pessoas || []), p], atualizadoEm: agora() }); }
  return p.id;
}
export async function aplicar(t, destino) {
  const hoje = hojeStr(), base = { atualizadoEm: agora() };
  const ch = await db.jChamados.get(idChamado(t));
  if (destino === 'eu' || destino === 'nos') {
    // a cópia antiga no rádio (versão de 06/12) sai do sorteio: o Chamado agora é a própria tarefa na Rotina
    if (ch && !ch.excluido && ch.ativo !== false) await db.jChamados.update(ch.id, { ativo: false, ...base });
    const lav = await idLavinia(), outros = (t.pessoas || []).filter((id) => id !== lav);
    await db.casaTarefas.update(t.id, { pausadaEm: null, reserva: null, noRadio: vaiParaRadio(t), pessoas: destino === 'nos' ? [...outros, lav] : outros, ...base });
  } else {
    if (ch && !ch.excluido) await db.jChamados.update(ch.id, { ativo: false, ...base });
    await db.casaTarefas.update(t.id, { pausadaEm: t.pausadaEm || hoje, reserva: destino, noRadio: false, ...base });
  }
}

const GRUPOS = [['DIÁRIAS', (t) => t.freq === 'diaria'], ['SEMANAIS', (t) => t.freq === 'semanal'], ['MENSAIS', (t) => t.freq === 'mensal'], ['DE 2 E 6 MESES E OUTRAS', (t) => !['diaria', 'semanal', 'mensal'].includes(t.freq)]];

export const Triagem = {
  components: { Modal },
  emits: ['ir'],
  setup(props, { emit }) {
    const tarefas = vivo(async () => (await db.casaTarefas.toArray()).filter((t) => !t.excluido).sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999)), null);
    const cfg = vivo(async () => (await db.meta.get('casaCfg')) || { pessoas: [] }, null);
    const anterior = vivo(async () => (await db.meta.get('casaTriagem')) || false, null); // null = carregando
    const esc = reactive({}); const salvando = ref(false);
    // marca as escolhas iniciais uma vez, quando tudo carregou: triagem anterior › Reserva › "quem faz" da Casa › Depois
    const parar = watch([tarefas, cfg, anterior], ([L, c, a]) => {
      if (!L || !c || a === null) return;
      for (const t of L) if (!esc[t.id]) esc[t.id] = (a && a.escolhas?.[t.id]) || t.reserva || (!t.pausadaEm ? (ehLavi(t, c.pessoas || []) ? 'nos' : 'eu') : 'depois');
      setTimeout(() => parar());
    }, { immediate: true });
    const lista = computed(() => tarefas.value || []);
    const grupos = computed(() => GRUPOS.map(([n, f]) => [n, lista.value.filter(f)]).filter((g) => g[1].length));
    const conta = computed(() => { const c = { eu: 0, nos: 0, lavi: 0, depois: 0 }; for (const t of lista.value) c[esc[t.id] || 'depois']++; return c; });
    // editar / criar / "não fazemos"
    const DIA3L = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    const ed = reactive({ aberto: false, t: null });
    const editar = (t) => Object.assign(ed, { aberto: true, t: t ? { id: t.id, nome: t.nome, freq: t.freq, dias: [...(t.dias || [])], cada: t.cada || 7, ic: t.ic || '' } : { id: null, nome: '', freq: 'semanal', dias: [], cada: 7, ic: '' } });
    const alternarDia = (d) => { const L = ed.t.dias; const i = L.indexOf(d); if (i >= 0) L.splice(i, 1); else L.push(d); L.sort(); };
    async function salvarEd() {
      const x = ed.t; if (!x.nome.trim()) return avisar('Dê um nome para a tarefa');
      if (x.freq === 'semanal' && !x.dias.length) return avisar('Escolha pelo menos um dia');
      const dados = { nome: x.nome.trim(), freq: x.freq, dias: x.freq === 'semanal' || x.freq === 'diaria' ? [...x.dias] : [], cada: x.freq === 'cada' ? Math.max(1, +x.cada || 1) : undefined, atualizadoEm: agora() };
      if (x.id) { await db.casaTarefas.update(x.id, dados); const t = await db.casaTarefas.get(x.id); if (t && !t.pausadaEm) await db.casaTarefas.update(x.id, { noRadio: vaiParaRadio(t) }); }
      else { const id = 'ct-' + Date.now().toString(36); await db.casaTarefas.put({ id, ...dados, ic: x.ic || '🏠', desde: hojeStr(), pessoas: [], ordem: 999, excluido: false }); esc[id] = 'eu'; }
      ed.aberto = false; avisar('Tarefa salva');
    }
    async function naoFazemos() {
      const x = ed.t;
      if (!await confirmar({ titulo: 'Não fazemos "' + x.nome + '"?', texto: 'A tarefa sai da Casa, da Rotina e da triagem. O histórico fica guardado' + (String(x.id).startsWith('cs-') ? ' e ela pode voltar pelo botão "Trazer de volta as tarefas padrão".' : '.'), ok: 'Tirar', perigo: true })) return;
      await db.casaTarefas.update(x.id, { excluido: true, atualizadoEm: agora() });
      const ch = await db.jChamados.get('casa-' + x.id); if (ch && !ch.excluido) await db.jChamados.update(ch.id, { ativo: false, atualizadoEm: agora() });
      delete esc[x.id]; ed.aberto = false;
    }
    async function concluir() {
      const c = conta.value;
      if (!await confirmar({ titulo: 'Aplicar a triagem?', texto: `Eu faço: ${c.eu} · Nós dois: ${c.nos} · Lavinia faz: ${c.lavi} · Depois: ${c.depois}. Nada é apagado: o que não for seu fica pausado na Reserva do rádio e volta quando você quiser. O histórico da Casa continua guardado.`, ok: 'Aplicar' })) return;
      salvando.value = true;
      try {
        for (const t of lista.value) await aplicar(t, esc[t.id] || 'depois');
        await db.meta.put({ chave: 'casaTriagem', feitaEm: hojeStr(), escolhas: { ...esc }, atualizadoEm: agora() });
        avisar('Triagem aplicada: ' + c.eu + ' tarefa(s) suas'); emit('ir', 'radio');
      } catch (e) { console.error(e); avisar('Não deu para aplicar: ' + e.message); } finally { salvando.value = false; }
    }
    // tarefas padrão da Casa que foram excluídas antes: podem voltar para a triagem (só com confirmação)
    const excluidas = vivo(async () => (await db.casaTarefas.toArray()).filter((t) => t.excluido && String(t.id).startsWith('cs-')).length, 0);
    async function restaurar() {
      if (!await confirmar({ titulo: 'Trazer de volta as tarefas da Casa?', texto: `${excluidas.value} tarefas da lista padrão da Casa estão excluídas. Elas voltam só para você escolher na triagem (Eu faço, Lavinia ou Depois). Nada mais é alterado.`, ok: 'Trazer de volta' })) return;
      const L = (await db.casaTarefas.toArray()).filter((t) => t.excluido && String(t.id).startsWith('cs-'));
      for (const t of L) await db.casaTarefas.update(t.id, { excluido: false, atualizadoEm: agora() });
      avisar(L.length + ' tarefas de volta para a triagem');
    }
    return { tarefas, grupos, esc, conta, concluir, salvando, freqTxt, destinoTxt, anterior, excluidas, restaurar, ed, editar, alternarDia, salvarEd, naoFazemos, DIA3L };
  },
  template: `
  <section class="tg">
    <span class="tj-et">NADA É APAGADO</span>
    <p class="tg-intro">O que é seu (ou dos dois) fica na <b>Rotina</b>, com o degradê da Casa; semanais e mensais valem como Chamado no jogo. O que a Lavinia faz e o que fica para depois vai para a <b>Reserva</b>: não cobra nada e volta quando você quiser. Toque no nome para editar ou tirar o que vocês não fazem.</p>
    <p v-if="anterior && anterior.feitaEm" class="dica">Triagem anterior em {{ anterior.feitaEm.split('-').reverse().join('/') }}: as escolhas de lá já vêm marcadas.</p>
    <div class="tg-cont"><div><b style="color:#F2A24A">{{ conta.eu }}</b><small>eu faço</small></div><div><b style="color:#8FC27A">{{ conta.nos }}</b><small>nós dois</small></div><div><b style="color:#E2B6C4">{{ conta.lavi }}</b><small>Lavinia faz</small></div><div><b style="color:#B3AA9C">{{ conta.depois }}</b><small>depois</small></div></div>
    <div v-if="tarefas && !tarefas.length" class="vazio"><p>A Casa não tem tarefas ativas neste aparelho.</p>
      <button v-if="excluidas" class="tj-btn" @click="restaurar">Trazer de volta as {{ excluidas }} tarefas padrão</button></div>
    <section v-for="g in grupos" :key="g[0]" class="tg-grupo"><span class="tj-et" style="color:var(--suave)">{{ g[0] }} · {{ g[1].length }}</span>
      <div v-for="t in g[1]" :key="t.id" class="tg-it">
        <button class="tg-l1 tg-ed" @click="editar(t)" :aria-label="'Editar ' + t.nome"><b>{{ t.nome }} <span aria-hidden="true">✎</span></b><small>{{ freqTxt(t) }}</small></button>
        <div class="tg-bts tg-bts4" role="radiogroup" :aria-label="'Quem faz ' + t.nome">
          <button v-for="o in [['eu', 'Eu'], ['nos', 'Nós dois'], ['lavi', 'Lavinia'], ['depois', 'Depois']]" :key="o[0]" role="radio" :aria-checked="esc[t.id] === o[0]" :class="['o-' + o[0], { on: esc[t.id] === o[0] }]" @click="esc[t.id] = o[0]">{{ o[1] }}</button>
        </div>
        <small v-if="esc[t.id] === 'eu' || esc[t.id] === 'nos'" class="tg-dest">{{ destinoTxt(t) }}{{ esc[t.id] === 'nos' ? ' · qualquer um marca' : '' }}</small>
      </div>
    </section>
    <button class="tj-btn2 tg-nova" @click="editar(null)">+ Tarefa da Casa</button>
    <p class="dica ajuda">Em março/abril de 2027, quando a Lavinia for para o mestrado, abra a triagem de novo (Rádio › Reserva) e passe as tarefas dela para "Eu faço".</p>
    <button class="tj-btn tg-ok" :disabled="salvando || !tarefas" @click="concluir">{{ salvando ? 'Aplicando…' : 'Concluir a triagem' }}</button>
    <Modal v-if="ed.aberto" :titulo="ed.t.id ? 'Editar tarefa' : 'Nova tarefa da Casa'" @fechar="ed.aberto=false">
      <label class="campo">Nome <input v-model="ed.t.nome" autofocus></label>
      <label class="campo">Frequência <select v-model="ed.t.freq"><option value="diaria">Todo dia (ou dias escolhidos)</option><option value="semanal">Semanal</option><option value="mensal">Mensal</option><option value="bimestral">A cada 2 meses</option><option value="semestral">A cada 6 meses</option><option value="cada">A cada N dias</option></select></label>
      <div v-if="ed.t.freq==='semanal' || ed.t.freq==='diaria'" class="campo">Dias {{ ed.t.freq==='diaria' ? '(nenhum = todo dia)' : '' }}
        <div class="tg-dias"><button v-for="(l, d) in DIA3L" :key="d" type="button" :aria-pressed="String(ed.t.dias.includes(d))" @click="alternarDia(d)">{{ l }}</button></div></div>
      <label v-if="ed.t.freq==='cada'" class="campo">A cada quantos dias <input type="number" min="1" v-model="ed.t.cada"></label>
      <div class="acoes"><button v-if="ed.t.id" class="btn perigo" @click="naoFazemos">Não fazemos</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvarEd">Salvar</button></div>
    </Modal>
  </section>`
};

export const Reserva = {
  emits: ['ir'],
  setup() {
    const tarefas = vivo(async () => (await db.casaTarefas.toArray()).filter((t) => !t.excluido && t.reserva), []);
    const grupos = computed(() => [['lavi', 'LAVINIA FAZ', '#E2B6C4'], ['depois', 'MAIS TARDE', '#B3AA9C']].map(([k, n, c]) => ({ k, n, c, itens: tarefas.value.filter((t) => t.reserva === k) })).filter((g) => g.itens.length));
    async function ativar(t) {
      if (!await confirmar({ titulo: 'Ativar "' + t.nome + '"?', texto: 'Vai virar: ' + destinoTxt(t) + '.', ok: 'Ativar' })) return;
      await aplicar(t, 'eu');
      const tg = await db.meta.get('casaTriagem'); if (tg) await db.meta.put({ ...tg, escolhas: { ...tg.escolhas, [t.id]: 'eu' }, atualizadoEm: agora() });
      avisar('✓ ' + t.nome + ' ativada');
    }
    return { grupos, ativar, freqTxt, total: computed(() => tarefas.value.length) };
  },
  template: `
  <section class="tg">
    <p class="tg-intro">Tarefas guardadas: não aparecem no sorteio nem no Turno e não contam como falha. Toque em <b>Ativar</b> quando for começar a fazer.</p>
    <p v-if="!total" class="vazio">A Reserva está vazia.</p>
    <section v-for="g in grupos" :key="g.k" class="tg-grupo"><span class="tj-et" :style="{ color: g.c }">{{ g.n }} · {{ g.itens.length }}</span>
      <div v-for="t in g.itens" :key="t.id" class="tg-res"><span><b>{{ t.nome }}</b><small>{{ freqTxt(t) }}</small></span><button class="tj-btn2" @click="ativar(t)">Ativar</button></div>
    </section>
    <div class="tg-pes">
      <button class="tj-btn2" @click="$emit('ir', 'triagem')">Refazer a triagem</button>
      <button class="tj-btn2" @click="$emit('ir', 'casa')">Histórico da Casa</button>
    </div>
  </section>`
};
