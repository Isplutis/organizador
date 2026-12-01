// Rotina › Ajustes › Meu dia: horário padrão, deslocamento, pergunta da manhã e tipos de dia.
import { ref, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';

const DIAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export default {
  setup() {
    const fonte = vivo(() => DS.lerCfg(), null), atividades = vivo(() => db.atividades.toArray(), []);
    const c = ref(null), aberto = ref(null);
    watch(fonte, (v) => { if (v && !c.value) c.value = JSON.parse(JSON.stringify(v)); }, { immediate: true });
    const salvar = async () => { await DS.salvarCfg(c.value); avisar('Salvo'); };
    const ativas = () => atividades.value.filter((a) => !a.excluido && !a.pausada && !a.agua).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
    function alternar(lista, v) { const i = lista.indexOf(v); if (i >= 0) lista.splice(i, 1); else lista.push(v); }
    function alternarDia(t, d) { for (const o of c.value.tipos) if (o !== t) o.dias = (o.dias || []).filter((x) => x !== d); alternar(t.dias, d); }
    function novo() { const t = { id: 't' + Date.now().toString(36), nome: 'Novo tipo', ic: '📌', ocultar: [], dias: [] }; c.value.tipos.push(t); aberto.value = t.id; }
    async function remover(t) { if (c.value.tipos.length < 2) return avisar('Mantenha ao menos um tipo'); if (await confirmar({ titulo: `Remover o tipo "${t.nome}"?`, ok: 'Remover', perigo: true })) { c.value.tipos = c.value.tipos.filter((x) => x !== t); await salvar(); } }
    return { c, aberto, DIAS, salvar, ativas, alternar, alternarDia, novo, remover };
  },
  template: `
  <div v-if="c" class="da">
    <div class="cartao">
      <label class="campo">Costumo acordar às <input type="time" v-model="c.acordar" @change="salvar"></label>
      <label class="da-sw"><input type="checkbox" v-model="c.deslocar" @change="salvar"> Mover os horários conforme a hora em que acordei</label>
      <label class="da-sw"><input type="checkbox" v-model="c.perguntar" @change="salvar"> Perguntar "Como vai ser seu dia?" ao abrir o app (4h–15h)</label>
      <label class="da-sw"><input type="checkbox" v-model="c.revisar" @change="salvar"> Revisão da noite a partir das <input type="time" v-model="c.revisaoHora" @change="salvar" :disabled="!c.revisar" style="width:auto"></label>
    </div>
    <div class="da-cab"><b>Tipos de dia</b><button class="btn mini" @click="novo">+ Tipo</button></div>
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
