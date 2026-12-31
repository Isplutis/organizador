// Rotina › Ajustes: Atividades (grupos, busca, ordem, pausar/duplicar/excluir) e Contagem.
import { ref, computed, inject, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora } from '../db.js';
import { avisar, confirmar } from '../ui.js';
import * as R from '../servicos/rotina-servico.js';
import DiaAjustes from './dia-ajustes.js';

const SIG = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fmtD = (s) => s.split('-').reverse().join('/');

export default {
  components: { DiaAjustes },
  setup() {
    const r = inject('rot');
    const hoje = computed(() => r.hoje.value);
    const sec = ref(sessionStorage.getItem('rotAjSec') || 'atv');
    const irSec = (k) => { sec.value = k; sessionStorage.setItem('rotAjSec', k); };
    const st = ref('ativas');
    const busca = ref('');
    const menu = ref(null);

    const vivas = computed(() => r.atividades.value.filter((a) => !a.excluido));
    const pausada = (a) => a.desativadoEm && (a.desativadoEm <= hoje.value || a.desativadoEm <= a.criadoEm);
    const ord = (a, b) => (a.ordem ?? 9999) - (b.ordem ?? 9999) || a.nome.localeCompare(b.nome, 'pt-BR');
    function info(a) {
      const v = R.versaoEm(a.versoes, hoje.value) || a.versoes[a.versoes.length - 1] || {};
      const pills = [];
      let dias = null;
      if (a.agua) pills.push('meta na aba Saúde › Água');
      else if (a.tipo === 'semanal') { pills.push(`${v.vezes}x por semana`); if (v.aleatoria) pills.push('🎲 surpresa'); }
      else {
        dias = SIG.map((s, i) => ({ s, on: !!v.horarios?.[i] }));
        const hs = [...new Set(Object.values(v.horarios || {}).flat())].filter(Boolean).sort();
        hs.forEach((h, i) => pills.push((i === 0 && a.modoHora === 'ate' ? 'até ' : '') + h));
      }
      if (a.outraPessoa) pills.push('👤 ' + a.outraPessoa);
      if (a.aguaMl) pills.push('💧 ' + a.aguaMl + ' ml');
      return { a, dias, pills };
    }
    const filtra = (l) => (busca.value.trim() ? l.filter((a) => norm(a.nome).includes(norm(busca.value.trim()))) : l);
    const ativas = computed(() => vivas.value.filter((a) => !pausada(a)));
    const pausadas = computed(() => filtra(vivas.value.filter(pausada)).sort(ord).map((a) => ({ ...info(a), desde: fmtD(a.desativadoEm) })));
    const grupos = computed(() => {
      const l = filtra(ativas.value);
      return [['semanal', 'Metas da semana (Rádio)', l.filter((a) => a.tipo === 'semanal' && !a.estudo)], ['fixo', 'Dias fixos', l.filter((a) => !a.agua && (a.tipo !== 'semanal' || a.estudo))], ['auto', 'Automática', l.filter((a) => a.agua)]]
        .filter(([, , x]) => x.length).map(([k, nome, x]) => ({ k, nome, itens: x.sort(ord).map(info) }));
    });
    const podeArrastar = computed(() => st.value === 'ativas' && !busca.value.trim());

    // ----- arrastar para ordenar (dedo ou mouse, pela alça ⋮⋮) -----
    const drag = ref(null); // { g, de, para }
    function iniciar(e, g, i) {
      if (!podeArrastar.value) return;
      e.preventDefault();
      drag.value = { g, de: i, para: i };
      const mover = (ev) => {
        const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-ord]');
        if (el && el.dataset.g === g) drag.value.para = +el.dataset.ord;
      };
      const soltar = async () => {
        window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', soltar); window.removeEventListener('pointercancel', soltar);
        const d = drag.value; drag.value = null;
        if (!d || d.de === d.para) return;
        const ids = grupos.value.find((x) => x.k === d.g).itens.map((x) => x.a.id);
        const [m] = ids.splice(d.de, 1); ids.splice(d.para, 0, m);
        await R.ordenarAtividades(ids);
      };
      window.addEventListener('pointermove', mover); window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', soltar);
    }

    async function pausar(a) {
      menu.value = null;
      if (!(await confirmar({ titulo: `Pausar “${a.nome}”?`, texto: 'Ela sai da rotina a partir de hoje. O histórico fica guardado e você pode reativar quando quiser (o período pausado não conta como falha).', ok: 'Pausar' }))) return;
      await R.desativar(a.id); avisar('Atividade pausada');
    }
    async function reativar(a) { menu.value = null; await R.reativar(a.id); avisar(`${a.nome} reativada a partir de hoje`); }
    async function duplicar(a) { menu.value = null; await R.duplicarAtividade(a); avisar('Cópia criada'); }
    async function excluir(a) {
      menu.value = null;
      if (!(await confirmar({ titulo: `Excluir “${a.nome}” de vez?`, texto: 'O histórico dela será apagado de todos os dias, percentuais e da Constância. Isso não pode ser desfeito.', ok: 'Excluir de vez', perigo: true }))) return;
      await R.excluirDeVez(a.id); avisar('Atividade excluída');
    }
    const editar = (a) => { menu.value = null; r.editar(a); };

    // ----- Contagem -----
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const inicioData = ref('');
    watch(inicioCont, (v) => { inicioData.value = v?.data || ''; }, { immediate: true });
    async function salvarInicio() {
      await db.meta.put({ chave: 'inicioContagem', data: inicioData.value || '', atualizadoEm: agora() });
      avisar(inicioData.value ? 'Contagem começa em ' + fmtD(inicioData.value) : 'Contagem sem data de início');
    }
    const statusCont = computed(() => (!inicioData.value ? 'Contando desde a criação de cada atividade.' : inicioData.value > hoje.value ? `Em teste até ${fmtD(R.somaDias(inicioData.value, -1))}. A contagem começa em ${fmtD(inicioData.value)}.` : `Contando desde ${fmtD(inicioData.value)}.`));

    return { irCfgInicio: () => { sessionStorage.setItem('cfgSec', 'inicio'); location.hash = 'mais'; }, sec, irSec, st, busca, menu, grupos, pausadas, ativas, podeArrastar, drag, iniciar, pausar, reativar, duplicar, excluir, editar, inicioData, salvarInicio, statusCont, nAtivas: computed(() => ativas.value.length), nPausadas: computed(() => vivas.value.filter(pausada).length) };
  },
  template: `
  <div class="ap rot-aj" @click="menu=null">
    <div class="ap-abas" role="tablist"><button role="tab" :class="{ on: sec==='atv' }" :aria-selected="sec==='atv'" @click="irSec('atv')">Atividades</button><button role="tab" :class="{ on: sec==='cont' }" :aria-selected="sec==='cont'" @click="irSec('cont')">Contagem</button><button role="tab" :class="{ on: sec==='dia' }" :aria-selected="sec==='dia'" @click="irSec('dia')">Meu dia</button></div>
    <DiaAjustes v-if="sec==='dia'"></DiaAjustes>

    <template v-if="sec==='atv'">
      <input v-model="busca" class="ap-busca" type="search" placeholder="Buscar atividade" aria-label="Buscar atividade">
      <div class="ap-abas"><button :class="{ on: st==='ativas' }" @click="st='ativas'">Ativas · {{ nAtivas }}</button><button :class="{ on: st==='pausadas' }" @click="st='pausadas'">Pausadas · {{ nPausadas }}</button></div>

      <template v-if="st==='ativas'">
        <p v-if="!grupos.length" class="vazio com-lua">{{ busca ? 'Nada encontrado.' : 'Nenhuma atividade. Toque em + para criar.' }}</p>
        <section class="ap-sec"><div class="ap-card"><button class="ap-l ap-add" @click="editar()">Nova atividade</button></div></section>
        <section v-for="g in grupos" :key="g.k" class="ap-sec">
          <h3>{{ g.nome }} · {{ g.itens.length }}</h3><div class="ap-card">
          <div v-for="(x, i) in g.itens" :key="x.a.id" class="aj-linha" :data-ord="i" :data-g="g.k" :class="{ arrastando: drag && drag.g===g.k && drag.de===i, alvo: drag && drag.g===g.k && drag.para===i && drag.de!==i, auto: x.a.agua }">
            <span v-if="podeArrastar && !x.a.agua" class="aj-alca" @pointerdown="iniciar($event, g.k, i)" aria-label="Arrastar para ordenar">⋮⋮</span>
            <span v-else class="aj-alca vazia"></span>
            <button class="aj-info" @click="!x.a.agua && editar(x.a)">
              <b>{{ x.a.nome }}</b>
              <span class="aj-meta"><span v-if="x.dias" class="aj-dias"><i v-for="(d, k) in x.dias" :key="k" :class="{ on: d.on }">{{ d.s }}</i></span><span v-for="p in x.pills" :key="p" class="aj-pill">{{ p }}</span></span>
            </button>
            <div v-if="!x.a.agua" class="aj-mais" @click.stop>
              <button class="btn-icone" :aria-label="'Opções de ' + x.a.nome" @click="menu = menu===x.a.id ? null : x.a.id">⋯</button>
              <div v-if="menu===x.a.id" class="aj-menu"><button @click="editar(x.a)">Editar</button><button @click="duplicar(x.a)">Duplicar</button><button class="perigo" @click="pausar(x.a)">Pausar</button></div>
            </div>
          </div>
        </div></section>
        <p v-if="podeArrastar" class="ap-nota">Arraste pela alça ⋮⋮ para mudar a ordem (vale para as atividades sem horário no To-Do; as com horário seguem a hora).</p>
      </template>

      <template v-else>
        <p v-if="!pausadas.length" class="vazio">Nenhuma atividade pausada.</p>
        <section v-else class="ap-sec"><h3>Pausadas · {{ pausadas.length }}</h3><div class="ap-card">
        <div v-for="x in pausadas" :key="x.a.id" class="aj-linha pausada">
          <span class="aj-alca vazia"></span>
          <span class="aj-info"><b>{{ x.a.nome }}</b><span class="aj-meta"><span class="aj-pill">pausada desde {{ x.desde }}</span></span></span>
          <div class="aj-mais" @click.stop>
            <button class="btn-icone" :aria-label="'Opções de ' + x.a.nome" @click="menu = menu===x.a.id ? null : x.a.id">⋯</button>
            <div v-if="menu===x.a.id" class="aj-menu"><button @click="reativar(x.a)">Reativar</button><button class="perigo" @click="excluir(x.a)">Excluir de vez</button></div>
          </div>
        </div>
        </div></section>
        <p class="ap-nota">Pausar mantém o histórico. Reativar volta a contar a partir de hoje. “Excluir de vez” apaga o histórico.</p>
      </template>
    </template>

    <template v-else-if="sec==='cont'">
      <section class="ap-sec"><h3>Contagem</h3><div class="ap-card">
        <button class="ap-l" @click="irCfgInicio"><span class="ap-t"><b>Início da contagem</b><small>{{ statusCont }}</small></span><span class="ap-v">{{ inicioData ? inicioData.split('-').reverse().join('/') : 'sem data' }}</span><span class="ap-ch">›</span></button>
      </div>
        <p class="ap-nota">Antes dessa data as atividades aparecem e podem ser marcadas (teste), mas não contam em percentuais nem na Constância. A data é uma só para o app inteiro: Ajustes › Início e limpeza.</p>
      </section>
    </template>
  </div>`
};
