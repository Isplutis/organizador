// Rotina › Ajustes › Meu dia: horário padrão, pergunta da manhã, folgas e feriados e tipos de dia.
import { ref, reactive, watch, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';
import { salvo } from './aj-ui.js';
import { nomeFolga, marcarFolga, proximasFolgas } from '../servicos/folgas.js';
import { versaoEm, hojeStr } from '../servicos/rotina-servico.js';

const DIAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export default {
  setup() {
    const fonte = vivo(() => DS.lerCfg(), null), atividades = vivo(() => db.atividades.toArray(), []);
    const c = ref(null), aberto = ref(null);
    watch(fonte, (v) => { if (v && !c.value) c.value = JSON.parse(JSON.stringify(v)); }, { immediate: true });
    const salvar = async () => { await DS.salvarCfg(c.value); salvo(); };
    const ativas = () => atividades.value.filter((a) => !a.excluido && !a.desativadoEm && !a.agua).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
    // com "Acordar" na Rotina, a hora de cada dia vem dela
    const daRotina = computed(() => { const a = atividades.value.find((x) => x.id === 'r27-acordar' && !x.excluido && !x.desativadoEm), h = a && versaoEm(a.versoes, hojeStr())?.horarios; return h ? [[1, 'seg a sex'], [6, 'sáb'], [0, 'dom']].filter(([d]) => h[d]?.[0]).map(([d, n]) => n + ' ' + h[d][0]).join(' · ') : ''; });
    function alternar(lista, v) { const i = lista.indexOf(v); if (i >= 0) lista.splice(i, 1); else lista.push(v); }
    function alternarDia(t, d) { for (const o of c.value.tipos) if (o !== t) o.dias = (o.dias || []).filter((x) => x !== d); alternar(t.dias, d); }
    function novo() { const t = { id: 't' + Date.now().toString(36), nome: 'Novo tipo', ic: '📌', ocultar: [], dias: [] }; c.value.tipos.push(t); aberto.value = t.id; }
    async function remover(t) { if (c.value.tipos.length < 2) return avisar('Mantenha ao menos um tipo'); if (await confirmar({ titulo: `Remover o tipo "${t.nome}"?`, ok: 'Remover', perigo: true })) { c.value.tipos = c.value.tipos.filter((x) => x !== t); await salvar(); } }
    const hoje = hojeStr(), folgas = computed(() => proximasFolgas(hoje)), nf = reactive({ d: '', nome: '' }), dataF = (d) => new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
    async function porFolga() { if (!nf.d || nf.d < hoje) return avisar('Escolha o dia da folga, de hoje em diante'); await marcarFolga(nf.d, true, nf.nome.trim()); avisar(nomeFolga(nf.d) + ' · ' + dataF(nf.d)); Object.assign(nf, { d: '', nome: '' }); }
    return { hoje, folgas, nf, dataF, porFolga, marcarFolga, daRotina, c, aberto, DIAS, salvar, ativas, alternar, alternarDia, novo, remover };
  },
  template: `
  <div v-if="c" class="da ap">
    <section class="ap-sec"><h3>Meu dia</h3><div class="ap-card">
      <div v-if="daRotina" class="ap-l"><span class="ap-t"><b>Costumo acordar</b><small>{{ daRotina }} · vem de “Acordar”, na sua Rotina</small></span></div>
      <label v-else class="ap-l"><span class="ap-t"><b>Costumo acordar às</b></span><input type="time" v-model="c.acordar" @change="salvar" style="width:110px"></label>
      <label class="ap-l"><span class="ap-t"><b>Perguntar "Como vai ser seu dia?"</b><small>ao abrir o app, das 4h às 15h</small></span><span class="ap-sw"><input type="checkbox" v-model="c.perguntar" @change="salvar" aria-label="Perguntar como vai ser seu dia"><i></i></span></label>
      <label class="ap-l"><span class="ap-t"><b>Revisão da noite</b><small>a partir de</small></span><input type="time" v-model="c.revisaoHora" @change="salvar" :disabled="!c.revisar" style="width:96px"><span class="ap-sw"><input type="checkbox" v-model="c.revisar" @change="salvar" aria-label="Revisão da noite"><i></i></span></label>
    </div></section>
    <section class="ap-sec"><h3>Folgas e feriados</h3><div class="ap-card">
      <label v-for="x in folgas" :key="x.d" class="ap-l"><span class="ap-t"><b>{{ x.nome }}</b><small>{{ dataF(x.d) }}</small></span><span class="ap-sw"><input type="checkbox" :checked="x.on" @change="marcarFolga(x.d, !x.on)" :aria-label="x.nome + ', ' + dataF(x.d) + ': sem trabalho'"><i></i></span></label>
      <form class="ap-l da-folga" @submit.prevent="porFolga"><input type="date" v-model="nf.d" :min="hoje" aria-label="Dia da folga"><input v-model="nf.nome" placeholder="Motivo (opcional)" aria-label="Motivo da folga"><button class="btn" type="submit">Pôr</button></form>
    </div><p class="ap-nota">Nos dias ligados, Trabalho e prioridades saem da Rotina.</p></section>
    <section class="ap-sec"><h3>Tipos de dia</h3><div class="ap-card"><button class="ap-l ap-add" @click="novo">Novo tipo de dia</button></div></section>
    <div v-for="t in c.tipos" :key="t.id" class="cartao da-tipo">
      <div class="da-lin" @click="aberto = aberto===t.id ? null : t.id"><span class="da-ic">{{ t.ic }}</span><b class="cresce">{{ t.nome }}</b><small class="suave">{{ t.ocultar.length ? t.ocultar.length + ' oculta(s)' : 'todas' }} · {{ (t.dias||[]).map(d => DIAS[d]).join(' ') || 'sem dia padrão' }}</small><span>{{ aberto===t.id ? '▴' : '▾' }}</span></div>
      <template v-if="aberto===t.id">
        <div class="linha"><label class="campo" style="max-width:70px">Ícone <input v-model="t.ic" maxlength="2"></label><label class="campo cresce">Nome <input v-model="t.nome"></label></div>
        <div class="dp-rot">Padrão nos dias</div>
        <div class="dp-chips"><button v-for="(d, i) in DIAS" :key="i" :class="{ on: (t.dias||[]).includes(i) }" @click="alternarDia(t, i)">{{ d }}</button></div>
        <div class="dp-rot">Esconder neste tipo de dia</div>
        <div class="dp-pular"><button v-for="a in ativas()" :key="a.id" :class="{ on: t.ocultar.includes(a.id) }" @click="alternar(t.ocultar, a.id)">{{ t.ocultar.includes(a.id) ? '⊘' : '○' }} {{ a.nome }}</button></div>
        <div class="acoes"><button class="btn perigo" @click="remover(t)">Remover</button><span class="espaco"></span><button class="btn primario" @click="salvar(); aberto=null">Salvar</button></div>
      </template>
    </div>
  </div>`
};
