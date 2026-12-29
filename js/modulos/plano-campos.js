// Partes do plano de um dia (uma por tela no passo a passo): 'acordar' | 'tipo' | 'extras' | 'ajustes'.
// f: { acordei, tipo, pular[], horas{ 'atividadeId|horaOriginal': 'HH:MM' }, extras[], nome, hora }
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';
import { ic, relogio } from './passos.js';
import { criarCalc, lerCfgAgua } from '../servicos/rotina-servico.js';
import { lerCfg as lerCfgCasa, periodosFora } from '../servicos/casa-servico.js';
import { nomeDe } from '../servicos/passos-servico.js';

const TIC = { normal: 'sol', home: 'casa', folga: 'folga', doente: 'doente' };

export default {
  props: { f: Object, dia: String, cfg: Object, parte: String, pergunta: String },
  setup(props) {
    const atividades = vivo(() => db.atividades.toArray(), []), aguaCfg = vivo(() => lerCfgAgua(), null);
    const aba = ref('pular'), foraP = vivo(async () => periodosFora(await lerCfgCasa()), []);
    const ocs = computed(() => {
      if (!aguaCfg.value) return [];
      const c = criarCalc({ atividades: atividades.value, marcacoes: [], agua: [], cfg: aguaCfg.value, hoje: props.dia, casa: { tarefas: [], periodos: foraP.value } });
      return c.ocorrencias(props.dia).filter((o) => !o.a.agua);
    });
    const deDia = computed(() => { const m = new Map(); for (const o of ocs.value) { const id = o.a.id + (o.hora ? '|' + o.hora : ''); m.set(id, { id, nome: nomeDe(o.a, o.hora), hora: o.hora }); } return [...m.values()]; });
    const tipoAtual = computed(() => props.cfg.tipos.find((t) => t.id === props.f.tipo));
    const ocultas = computed(() => new Set(tipoAtual.value?.ocultar || []));
    const padrao = computed(() => DS.acordarDe(ocs.value, props.cfg));
    const horarios = computed(() => ocs.value.filter((o) => o.hora && !fora(o.a.id + '|' + o.hora)).map((o) => {
      const k = o.a.id + '|' + o.hora, auto = o.hora;
      return { k, nome: nomeDe(o.a, o.hora), auto, v: props.f.horas[k] || auto, manual: !!props.f.horas[k] };
    }).sort((a, b) => a.v.localeCompare(b.v)));
    function mudarHora(h, v) { if (!v || v === h.auto) delete props.f.horas[h.k]; else props.f.horas[h.k] = v; }
    function somar(min) { props.f.acordei = DS.hhmm(DS.min(props.f.acordei || padrao.value) + min); }
    const addExtra = () => { if (!props.f.nome.trim()) return avisar('Informe o que vai fazer'); props.f.extras.push({ nome: props.f.nome.trim(), hora: props.f.hora }); props.f.nome = ''; props.f.hora = ''; };
    // 'id|hora' pula só aquele horário; o 'id' sozinho (planos de antes de 29/12) pula todos
    const base = (id) => id.split('|')[0], oculta = (id) => ocultas.value.has(base(id));
    const alternarPular = (id) => { const l = props.f.pular, i = l.findIndex((x) => x === id || x === base(id)); if (i >= 0) l.splice(i, 1); else l.push(id); };
    const fora = (id) => (props.f.pular || []).some((x) => x === id || x === base(id)) || oculta(id);
    const desenho = computed(() => relogio(DS.min(props.f.acordei || padrao.value)));
    const dataTxt = computed(() => new Date(props.dia + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', ''));
    return { ic, TIC, fora, desenho, dataTxt, padrao, aba, deDia, tipoAtual, oculta, horarios, mudarHora, somar, addExtra, alternarPular };
  },
  template: `
  <div>
    <template v-if="parte==='acordar'">
      <h2>{{ pergunta || 'A que horas acordou?' }}</h2><p class="dc-mao dc-sub">{{ dataTxt }}</p>
      <div v-html="desenho"></div>
      <div class="dc-hora"><button @click="somar(-15)">−15</button><input type="time" v-model="f.acordei" aria-label="Horário"><button @click="somar(15)">+15</button></div>
      <p class="dc-nota dc-c">Costuma ser às {{ padrao }}. Os horários do dia não mudam.</p>
    </template>

    <template v-else-if="parte==='tipo'">
      <h2>{{ pergunta || 'Que tipo de dia é?' }}</h2><p class="dc-mao dc-sub">circule um</p>
      <div class="dc-tipos"><button v-for="t in cfg.tipos" :key="t.id" :aria-pressed="String(f.tipo===t.id)" @click="f.tipo=t.id"><span v-if="TIC[t.id]" v-html="ic(TIC[t.id])"></span><span v-else>{{ t.ic }}</span>{{ t.nome }}</button></div>
      <p v-if="tipoAtual && tipoAtual.ocultar.length" class="dc-nota dc-c">{{ tipoAtual.nome }} esconde {{ tipoAtual.ocultar.length }} atividade(s).</p>
    </template>

    <template v-else-if="parte==='extras'">
      <h2>Fora da rotina</h2><p class="dc-mao dc-sub">{{ pergunta || 'algo diferente hoje?' }}</p>
      <div class="dc-bil fita dc-add"><input v-model="f.nome" placeholder="Ex.: dentista" aria-label="O que vai fazer" @keyup.enter="addExtra"><input type="time" v-model="f.hora" aria-label="Horário"><button class="dc-cheio" @click="addExtra">Anotar</button></div>
      <div v-for="(x, i) in f.extras" :key="i" class="dc-ln"><span class="dc-mao">{{ x.hora }} {{ x.nome }}</span><button class="dc-q" :aria-label="'Remover ' + x.nome" @click="f.extras.splice(i, 1)">×</button></div>
      <p v-if="!f.extras.length" class="dc-nota">Entra no dia sem contar no %. Se não tiver nada, vire a página.</p>
    </template>

    <template v-else-if="parte==='ajustes'">
      <h2>Quer ajustar algo?</h2><p class="dc-mao dc-sub">{{ aba==='pular' ? 'toque para riscar o que vai pular' : 'mude só o que precisar' }}</p>
      <div class="dc-seg"><button :aria-pressed="String(aba==='pular')" @click="aba='pular'">Pular{{ f.pular.length ? ' · ' + f.pular.length : '' }}</button><button :aria-pressed="String(aba==='horas')" @click="aba='horas'">Horários{{ Object.keys(f.horas).length ? ' · ' + Object.keys(f.horas).length : '' }}</button></div>
      <template v-if="aba==='pular'">
        <button v-for="a in deDia" :key="a.id" class="dc-op" :class="{ pula: fora(a.id) }" :aria-pressed="String(!fora(a.id))" :disabled="oculta(a.id)" @click="alternarPular(a.id)"><i>{{ fora(a.id) ? '' : '✓' }}</i><span>{{ a.nome }}</span><small>{{ oculta(a.id) ? 'oculta' : a.hora }}</small></button>
      </template>
      <template v-else><div v-for="h in horarios" :key="h.k" class="dc-ln">
        <span>{{ h.nome }}</span>
        <input type="time" :value="h.v" @change="mudarHora(h, $event.target.value)" :aria-label="'Horário de ' + h.nome">
        <button v-if="h.manual" class="dc-q" title="Voltar ao normal" aria-label="Voltar ao normal" @click="mudarHora(h, '')">↺</button>
      </div></template>
    </template>
  </div>`
};
