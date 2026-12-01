// Campos do plano de um dia (usado de manhã e na revisão da noite para amanhã).
// f: { acordei, tipo, pular[], horas{ 'atividadeId|horaOriginal': 'HH:MM' }, extras[], nome, hora }
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';
import { criarCalc, lerCfgAgua } from '../servicos/rotina-servico.js';

export default {
  props: { f: Object, dia: String, cfg: Object, rotulo: { type: String, default: 'Acordei às' } },
  setup(props) {
    const atividades = vivo(() => db.atividades.toArray(), []), aguaCfg = vivo(() => lerCfgAgua(), null);
    const verHoras = ref(Object.keys(props.f.horas || {}).length > 0);
    const ocs = computed(() => {
      if (!aguaCfg.value) return [];
      const c = criarCalc({ atividades: atividades.value, marcacoes: [], agua: [], cfg: aguaCfg.value, hoje: props.dia });
      return c.ocorrencias(props.dia).filter((o) => !o.a.agua);
    });
    const deDia = computed(() => { const m = new Map(); for (const o of ocs.value) if (!m.has(o.a.id)) m.set(o.a.id, { id: o.a.id, nome: o.a.nome, hora: o.hora }); return [...m.values()]; });
    const tipoAtual = computed(() => props.cfg.tipos.find((t) => t.id === props.f.tipo));
    const ocultas = computed(() => new Set(tipoAtual.value?.ocultar || []));
    const desloc = computed(() => DS.deslocamento({ acordei: props.f.acordei }, props.cfg));
    const horarios = computed(() => ocs.value.filter((o) => o.hora && !props.f.pular.includes(o.a.id) && !ocultas.value.has(o.a.id)).map((o) => {
      const k = o.a.id + '|' + o.hora, auto = DS.horaPlanejada(o, desloc.value);
      return { k, nome: o.a.nome, orig: o.hora, auto, v: props.f.horas[k] || auto, manual: !!props.f.horas[k], outro: !!o.a.outraPessoa };
    }).sort((a, b) => a.v.localeCompare(b.v)));
    function mudarHora(h, v) { if (!v || v === h.auto) delete props.f.horas[h.k]; else props.f.horas[h.k] = v; }
    const addExtra = () => { if (!props.f.nome.trim()) return avisar('Informe o que vai fazer'); props.f.extras.push({ nome: props.f.nome.trim(), hora: props.f.hora }); props.f.nome = ''; props.f.hora = ''; };
    const alternarPular = (id) => { const l = props.f.pular, i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else l.push(id); };
    return { deDia, tipoAtual, ocultas, desloc, horarios, verHoras, mudarHora, addExtra, alternarPular };
  },
  template: `
  <div class="dp">
    <label class="campo">{{ rotulo }} <input type="time" v-model="f.acordei"></label>
    <p v-if="cfg.deslocar !== false" class="dica">Horário padrão {{ cfg.acordar }}. {{ desloc ? 'As atividades com horário vão ' + (desloc > 0 ? 'para mais tarde' : 'para mais cedo') + ' em ' + Math.abs(desloc) + ' min (exceto as que outra pessoa pode fazer).' : 'Horários sem mudança.' }}</p>
    <div class="dp-rot">Tipo de dia</div>
    <div class="dp-chips"><button v-for="t in cfg.tipos" :key="t.id" :class="{ on: f.tipo===t.id }" @click="f.tipo=t.id">{{ t.ic }} {{ t.nome }}</button></div>
    <p v-if="tipoAtual && tipoAtual.ocultar.length" class="dica">{{ tipoAtual.nome }} esconde {{ tipoAtual.ocultar.length }} atividade(s) — ajuste em Rotina › Ajustes › Meu dia.</p>
    <div class="dp-rot">Algo extra?</div>
    <div v-for="(x, i) in f.extras" :key="i" class="dp-ex"><span>{{ x.hora || '—' }}</span><b>{{ x.nome }}</b><button class="btn-x" aria-label="Remover" @click="f.extras.splice(i, 1)">×</button></div>
    <div class="dp-add"><input v-model="f.nome" placeholder="Ex.: dentista, reunião, mercado" @keyup.enter="addExtra"><input type="time" v-model="f.hora" aria-label="Horário"><button class="btn mini" @click="addExtra">+</button></div>
    <div v-if="deDia.length" class="dp-rot">Pular (não conta no %)</div>
    <div class="dp-pular"><button v-for="a in deDia" :key="a.id" :class="{ on: f.pular.includes(a.id), oc: ocultas.has(a.id) }" :disabled="ocultas.has(a.id)" @click="alternarPular(a.id)">{{ f.pular.includes(a.id) || ocultas.has(a.id) ? '⊘' : '○' }} {{ a.nome }}<small v-if="a.hora">{{ a.hora }}</small></button></div>
    <button v-if="horarios.length" class="dp-toggle" @click="verHoras=!verHoras">{{ verHoras ? '▾' : '▸' }} Ajustar horários (opcional)</button>
    <div v-if="verHoras" class="dp-horas">
      <div v-for="h in horarios" :key="h.k" class="dp-h" :class="{ manual: h.manual }">
        <span class="cresce">{{ h.nome }}<small v-if="h.outro" class="suave"> · não muda</small></span>
        <small v-if="h.v !== h.orig" class="suave dp-orig">{{ h.orig }}</small>
        <input type="time" :value="h.v" @change="mudarHora(h, $event.target.value)" :aria-label="'Horário de ' + h.nome">
        <button v-if="h.manual" class="btn-x" title="Voltar ao automático" @click="mudarHora(h, '')">↺</button>
      </div>
    </div>
  </div>`
};
