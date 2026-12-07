// TRIAGEM DA CASA (06/12): cada tarefa da Casa recebe um destino. Nada é apagado.
//  Eu faço  → diária: continua como missão do Turno · semanal/mensal: vira Chamado do rádio (a tarefa da Casa fica pausada)
//             · de 2 e 6 meses ou "a cada N dias": continua na Rotina e aparece no Turno quando vencer
//  Lavinia / Depois → tarefa pausada, guardada na Reserva do rádio (não entra no sorteio nem conta como falha)
// A escolha fica gravada (meta 'casaTriagem') para refazer a triagem depois (mar/abr 2027).
import { ref, computed, reactive, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora } from '../db.js';
import { avisar, confirmar } from '../ui.js';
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
  if (t.freq === 'diaria') return 'missão do Turno · ' + freqTxt(t);
  if (t.freq === 'semanal') return 'Chamado · ' + (t.dias?.length || 1) + '×/semana · ' + freqTxt(t);
  if (t.freq === 'mensal') return 'Chamado · 1×/mês';
  return 'aparece no Turno quando vencer · ' + freqTxt(t);
}
const ehLavi = (t, pessoas) => (t.pessoas || []).some((id) => /lav/i.test(pessoas.find((p) => p.id === id)?.nome || ''));

// aplica um destino a uma tarefa (usado na triagem e no "Ativar" da Reserva)
async function aplicar(t, destino) {
  const hoje = hojeStr(), base = { atualizadoEm: agora() };
  const ch = await db.jChamados.get(idChamado(t));
  if (destino === 'eu' && vaiParaRadio(t)) {
    const [jn, jl] = LORE_CASA[comodoDe(t)] || LORE_CASA.geral;
    await db.jChamados.put({ ...(ch || {}), id: idChamado(t), origem: 'casa:' + t.id, nome: t.nome, jogoNome: ch?.jogoNome || jn, lore: ch?.lore || jl,
      vezes: t.freq === 'semanal' ? Math.max(1, t.dias?.length || 1) : 1, periodo: t.freq === 'mensal' ? 'mes' : 'semana', tamanho: t.freq === 'mensal' ? 'grande' : 'medio',
      area: 'engenho', dias: t.freq === 'semanal' ? [...(t.dias || [])] : [], ativo: true, excluido: false, ...base });
    await db.casaTarefas.update(t.id, { pausadaEm: t.pausadaEm || hoje, reserva: null, noRadio: true, ...base });
  } else if (destino === 'eu') {
    if (ch && !ch.excluido) await db.jChamados.update(ch.id, { ativo: false, ...base });
    await db.casaTarefas.update(t.id, { pausadaEm: null, reserva: null, noRadio: false, ...base });
  } else {
    if (ch && !ch.excluido) await db.jChamados.update(ch.id, { ativo: false, ...base });
    await db.casaTarefas.update(t.id, { pausadaEm: t.pausadaEm || hoje, reserva: destino, noRadio: false, ...base });
  }
}

const GRUPOS = [['DIÁRIAS', (t) => t.freq === 'diaria'], ['SEMANAIS', (t) => t.freq === 'semanal'], ['MENSAIS', (t) => t.freq === 'mensal'], ['DE 2 E 6 MESES E OUTRAS', (t) => !['diaria', 'semanal', 'mensal'].includes(t.freq)]];

export const Triagem = {
  emits: ['ir'],
  setup(props, { emit }) {
    const tarefas = vivo(async () => (await db.casaTarefas.toArray()).filter((t) => !t.excluido).sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999)), null);
    const cfg = vivo(async () => (await db.meta.get('casaCfg')) || { pessoas: [] }, null);
    const anterior = vivo(async () => (await db.meta.get('casaTriagem')) || false, null); // null = carregando
    const esc = reactive({}); const salvando = ref(false);
    // marca as escolhas iniciais uma vez, quando tudo carregou: triagem anterior › Reserva › "quem faz" da Casa › Depois
    const parar = watch([tarefas, cfg, anterior], ([L, c, a]) => {
      if (!L || !c || a === null) return;
      for (const t of L) if (!esc[t.id]) esc[t.id] = (a && a.escolhas?.[t.id]) || t.reserva || (t.noRadio ? 'eu' : ehLavi(t, c.pessoas || []) ? 'lavi' : 'depois');
      setTimeout(() => parar());
    }, { immediate: true });
    const lista = computed(() => tarefas.value || []);
    const grupos = computed(() => GRUPOS.map(([n, f]) => [n, lista.value.filter(f)]).filter((g) => g[1].length));
    const conta = computed(() => { const c = { eu: 0, lavi: 0, depois: 0 }; for (const t of lista.value) c[esc[t.id] || 'depois']++; return c; });
    async function concluir() {
      const c = conta.value;
      if (!await confirmar({ titulo: 'Aplicar a triagem?', texto: `Eu faço: ${c.eu} · Lavinia faz: ${c.lavi} · Depois: ${c.depois}. Nada é apagado: o que não for seu fica pausado na Reserva do rádio e volta quando você quiser. O histórico da Casa continua guardado.`, ok: 'Aplicar' })) return;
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
    return { tarefas, grupos, esc, conta, concluir, salvando, freqTxt, destinoTxt, anterior, excluidas, restaurar };
  },
  template: `
  <section class="tg">
    <span class="tj-et">NADA É APAGADO</span>
    <p class="tg-intro">Escolha só o que é seu agora. O que a Lavinia faz e o que fica para depois vai para a <b>Reserva</b>: some do rádio e do Turno, não cobra nada e volta quando você quiser.</p>
    <p v-if="anterior && anterior.feitaEm" class="dica">Triagem anterior em {{ anterior.feitaEm.split('-').reverse().join('/') }}: as escolhas de lá já vêm marcadas.</p>
    <div class="tg-cont"><div><b style="color:#F2A24A">{{ conta.eu }}</b><small>eu faço</small></div><div><b style="color:#E2B6C4">{{ conta.lavi }}</b><small>Lavinia faz</small></div><div><b style="color:#B3AA9C">{{ conta.depois }}</b><small>depois</small></div></div>
    <div v-if="tarefas && !tarefas.length" class="vazio"><p>A Casa não tem tarefas ativas neste aparelho.</p>
      <button v-if="excluidas" class="tj-btn" @click="restaurar">Trazer de volta as {{ excluidas }} tarefas padrão</button></div>
    <section v-for="g in grupos" :key="g[0]" class="tg-grupo"><span class="tj-et" style="color:var(--suave)">{{ g[0] }} · {{ g[1].length }}</span>
      <div v-for="t in g[1]" :key="t.id" class="tg-it">
        <div class="tg-l1"><b>{{ t.nome }}</b><small>hoje: {{ freqTxt(t) }}</small></div>
        <div class="tg-bts" role="radiogroup" :aria-label="'Quem faz ' + t.nome">
          <button v-for="o in [['eu', 'Eu faço'], ['lavi', 'Lavinia'], ['depois', 'Depois']]" :key="o[0]" role="radio" :aria-checked="esc[t.id] === o[0]" :class="['o-' + o[0], { on: esc[t.id] === o[0] }]" @click="esc[t.id] = o[0]">{{ o[1] }}</button>
        </div>
        <small v-if="esc[t.id] === 'eu'" class="tg-dest">{{ destinoTxt(t) }}</small>
      </div>
    </section>
    <p class="dica">Em março/abril de 2027, quando a Lavinia for para o mestrado, abra a triagem de novo (Rádio › Reserva) e passe as tarefas dela para "Eu faço".</p>
    <button class="tj-btn tg-ok" :disabled="salvando || !tarefas" @click="concluir">{{ salvando ? 'Aplicando…' : 'Concluir a triagem' }}</button>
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
