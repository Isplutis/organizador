// Viagens · Roteiro com mapa e Mala por categoria (v2.8.0, pedido de 13/12 com referência de imagem).
// Mapa: Leaflet + OpenStreetMap (grátis, precisa de internet; sem internet a lista continua funcionando).
// Busca de lugares: Nominatim (OpenStreetMap). Distâncias e tempos são estimados em linha reta, sem trânsito.
import { ref, reactive, computed, watch, onMounted, onUnmounted, nextTick } from '../../lib/vue.esm-browser.prod.js';
import { uid } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as V from '../servicos/viagens-servico.js';
import * as C from '../servicos/clima-servico.js';

const fdia = (s) => new Date(s + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }).replace('-feira', '');
const fkm = (km) => String(km).replace('.', ',') + ' km';
const COR = '#7A2E3B';
let leaflet = null;
async function carregarLeaflet() {
  if (!leaflet) {
    if (!document.querySelector('link[data-leaflet]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'lib/leaflet/leaflet.css'; l.dataset.leaflet = '1'; document.head.appendChild(l); }
    leaflet = await import('../../lib/leaflet/leaflet.esm.js');
  }
  return leaflet;
}

export const Roteiro = {
  components: { Modal },
  props: { v: { type: Object, required: true }, hoje: String },
  emits: ['dia'],
  setup(props) {
    const dias = computed(() => V.diasDe(props.v));
    const lugares = computed(() => [...(props.v.lugares || [])].sort((a, b) => (a.dia || '9').localeCompare(b.dia || '9') || (a.ordem ?? 0) - (b.ordem ?? 0)));
    const hosp = computed(() => props.v.hospedagem || null);
    const modo = computed(() => props.v.modo || 'carro');
    const filtro = ref('');
    const doDia = (d) => lugares.value.filter((l) => l.dia === d);
    const visiveis = computed(() => (filtro.value ? doDia(filtro.value) : lugares.value));
    const salvar = (campos) => V.salvarCampo(props.v.id, campos);
    // trechos (só com um dia escolhido: saída da hospedagem → lugares → volta)
    const trechos = computed(() => (filtro.value ? V.trechosDia(visiveis.value, hosp.value, modo.value) : []));
    const comHosp = computed(() => !!(hosp.value && Number.isFinite(hosp.value.lat)));
    const trechoAntes = (i) => (filtro.value && trechos.value.length ? trechos.value[comHosp.value ? i : i - 1] : null);

    // ---------- mapa ----------
    const caixa = ref(null), semMapa = ref(false); let mapa = null, camada = null, L = null;
    async function desenhar() {
      if (!caixa.value) return;
      try { L = await carregarLeaflet(); } catch { semMapa.value = true; return; }
      if (!mapa) {
        mapa = L.map(caixa.value, { zoomControl: true, attributionControl: true });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
        camada = L.layerGroup().addTo(mapa);
      }
      camada.clearLayers();
      const pts = [], num = (n, casa) => L.divIcon({ className: 'rt-pin' + (casa ? ' casa' : ''), html: casa ? '⌂' : String(n), iconSize: [26, 26], iconAnchor: [13, 13] });
      if (comHosp.value) { L.marker([hosp.value.lat, hosp.value.lng], { icon: num(0, true), title: hosp.value.nome || 'Hospedagem' }).addTo(camada); pts.push([hosp.value.lat, hosp.value.lng]); }
      visiveis.value.forEach((l, i) => { if (!Number.isFinite(l.lat)) return; L.marker([l.lat, l.lng], { icon: num(i + 1), title: l.nome }).addTo(camada); pts.push([l.lat, l.lng]); });
      if (filtro.value && pts.length > 1) L.polyline(comHosp.value ? [...pts, pts[0]] : pts, { color: COR, weight: 3, dashArray: '6 6' }).addTo(camada);
      if (pts.length) mapa.fitBounds(pts, { padding: [28, 28], maxZoom: 15 }); else mapa.setView([-14.2, -51.9], 3);
      setTimeout(() => mapa && mapa.invalidateSize(), 80);
    }
    onMounted(() => nextTick(desenhar));
    onUnmounted(() => { if (mapa) mapa.remove(); mapa = null; });
    watch([visiveis, hosp, filtro], () => nextTick(desenhar), { deep: true });

    // ---------- hospedagem ----------
    const hs = reactive({ aberto: false, nome: '', coord: '' });
    const abrirHosp = () => Object.assign(hs, { aberto: true, nome: hosp.value?.nome || '', coord: comHosp.value ? hosp.value.lat + ', ' + hosp.value.lng : '' });
    async function salvarHosp() {
      const c = V.lerCoord(hs.coord); if (hs.coord.trim() && !c) return avisar('Coordenadas inválidas: cole "-22.97, -43.18" ou um link do Google Maps');
      await salvar({ hospedagem: { nome: hs.nome.trim() || 'Hospedagem', ...(c || {}) } }); hs.aberto = false;
    }

    // ---------- lugares ----------
    const lg = reactive({ aberto: false, id: null, nome: '', local: '', coord: '', dia: '', busca: [], buscando: false });
    const abrirLugar = (l) => Object.assign(lg, { aberto: true, id: l?.id || null, nome: l?.nome || '', local: l?.local || '', coord: l && Number.isFinite(l.lat) ? l.lat + ', ' + l.lng : '', dia: l ? l.dia || '' : filtro.value, busca: [], buscando: false });
    async function buscar() {
      const q = lg.nome.trim(); if (q.length < 3) return avisar('Digite o nome do lugar');
      lg.buscando = true; lg.busca = [];
      try {
        const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=pt-BR&q=' + encodeURIComponent(q + (props.v.destino ? ', ' + props.v.destino : '')));
        lg.busca = (await r.json()).map((x) => ({ nome: x.display_name.split(',')[0], local: x.display_name.split(',').slice(1, 3).join(',').trim(), lat: +x.lat, lng: +x.lon }));
        if (!lg.busca.length) avisar('Nada encontrado: cole as coordenadas ou o link do Google Maps');
      } catch { avisar('Sem internet para buscar: cole as coordenadas ou o link do Google Maps'); }
      lg.buscando = false;
    }
    const escolher = (x) => Object.assign(lg, { nome: lg.nome.trim() || x.nome, local: x.local, coord: x.lat + ', ' + x.lng, busca: [] });
    async function salvarLugar() {
      if (!lg.nome.trim()) return avisar('Dê um nome ao lugar');
      const c = V.lerCoord(lg.coord); if (lg.coord.trim() && !c) return avisar('Coordenadas inválidas: cole "-22.95, -43.21" ou um link do Google Maps');
      const lista = [...(props.v.lugares || [])], i = lista.findIndex((l) => l.id === lg.id);
      const reg = { id: lg.id || uid(), nome: lg.nome.trim(), local: lg.local.trim(), lat: c ? c.lat : null, lng: c ? c.lng : null, dia: lg.dia, ordem: i >= 0 ? lista[i].ordem : lista.length };
      if (i >= 0) lista[i] = reg; else lista.push(reg);
      await salvar({ lugares: lista }); lg.aberto = false;
    }
    async function excluirLugar(l) { if (!(await confirmar({ titulo: 'Tirar do roteiro?', texto: l.nome, ok: 'Tirar', perigo: true }))) return; await salvar({ lugares: (props.v.lugares || []).filter((x) => x.id !== l.id) }); }
    const mudarDia = (l, d) => salvar({ lugares: (props.v.lugares || []).map((x) => (x.id === l.id ? { ...x, dia: d, ordem: Date.now() } : x)) });
    async function mover(l, delta) {
      const lista = visiveis.value, i = lista.findIndex((x) => x.id === l.id), j = i + delta; if (j < 0 || j >= lista.length) return;
      const a = lista[i], b = lista[j], oa = a.ordem ?? i, ob = b.ordem ?? j;
      await salvar({ lugares: (props.v.lugares || []).map((x) => (x.id === a.id ? { ...x, ordem: ob === oa ? oa + delta : ob } : x.id === b.id ? { ...x, ordem: oa } : x)) });
    }
    async function sugerirDias() {
      if (!dias.value.length) return avisar('Defina ida e volta da viagem (em editar)');
      if (!lugares.value.length) return avisar('Adicione os lugares que quer visitar');
      if (lugares.value.some((l) => l.dia) && !(await confirmar({ titulo: 'Sugerir dias', texto: 'Reorganiza todos os lugares entre os dias, agrupando os que ficam perto. Os dias que você já escolheu serão trocados.', ok: 'Sugerir' }))) return;
      const r = V.sugerirDias(props.v.lugares || [], hosp.value, dias.value);
      await salvar({ lugares: (props.v.lugares || []).map((l) => ({ ...l, ...(r[l.id] || {}) })) });
      avisar('Lugares distribuídos pelos dias, do mais perto ao mais longe');
    }
    const resumoDia = computed(() => { if (!filtro.value) return ''; const t = trechos.value; const km = t.reduce((a, x) => a + x.km, 0), min = t.reduce((a, x) => a + x.min, 0); return t.length ? `${fkm(Math.round(km * 10) / 10)} · ${min >= 60 ? Math.floor(min / 60) + 'h' + String(min % 60).padStart(2, '0') : min + ' min'} de deslocamento` : ''; });
    return { dias, lugares, hosp, comHosp, modo, filtro, doDia, visiveis, trechos, trechoAntes, caixa, semMapa, hs, abrirHosp, salvarHosp, lg, abrirLugar, buscar, escolher, salvarLugar, excluirLugar, mudarDia, mover, sugerirDias, salvar, resumoDia, MODOS: V.MODOS, fdia, fkm };
  },
  template: `
  <div class="vg-card rt">
    <span class="vg-et">Roteiro da viagem</span>
    <small class="suave">{{ dias.length ? dias.length + ' dias · ' : '' }}{{ lugares.length }} lugar{{ lugares.length === 1 ? '' : 'es' }}</small>
    <div class="rt-modos" role="group" aria-label="Como vai se deslocar"><button v-for="(m, k) in MODOS" :key="k" :aria-pressed="String(modo === k)" @click="salvar({ modo: k })">{{ m.n }}</button></div>
    <div class="rt-bts"><button class="btn" @click="sugerirDias">✨ Sugerir dias</button><button class="btn primario" @click="abrirLugar(null)">+ Lugar</button></div>
    <div class="rt-dias"><button :aria-pressed="String(!filtro)" @click="filtro = ''">Todos os dias</button>
      <button v-for="(d, i) in dias" :key="d" :aria-pressed="String(filtro === d)" @click="filtro = d">Dia {{ i + 1 }} · {{ fdia(d) }} <small>({{ doDia(d).length }})</small></button></div>
    <div ref="caixa" class="rt-mapa" role="img" :aria-label="'Mapa do roteiro' + (filtro ? ' do dia' : '')"></div>
    <small v-if="semMapa" class="suave">Mapa indisponível agora (sem internet?). A lista abaixo continua funcionando.</small>
    <small class="suave pequeno">Tempos e distâncias são estimados em linha reta, sem trânsito.{{ resumoDia ? ' Dia: ' + resumoDia + '.' : '' }}</small>

    <button class="rt-casa" @click="abrirHosp"><span class="rt-ic">⌂</span><span><b>Saída:</b> {{ hosp ? hosp.nome : 'definir a hospedagem' }}<small v-if="hosp && !comHosp"> · sem coordenadas</small></span></button>
    <template v-for="(l, i) in visiveis" :key="l.id">
      <small v-if="trechoAntes(i)" class="rt-tr">{{ trechoAntes(i).min }} min · {{ fkm(trechoAntes(i).km) }}</small>
      <div class="rt-l">
        <span class="rt-n">{{ i + 1 }}</span>
        <button class="rt-t" @click="abrirLugar(l)"><b>{{ l.nome }}</b><small>{{ l.local || (Number.isFinite(l.lat) ? '' : 'sem localização · toque para editar') }}</small></button>
        <select :value="l.dia" :aria-label="'Dia de ' + l.nome" @change="mudarDia(l, $event.target.value)"><option value="">sem dia</option><option v-for="(d, k) in dias" :key="d" :value="d">Dia {{ k + 1 }}</option></select>
        <span v-if="filtro" class="rt-ord"><button :aria-label="'Subir ' + l.nome" @click="mover(l, -1)">▲</button><button :aria-label="'Descer ' + l.nome" @click="mover(l, 1)">▼</button></span>
        <button class="vg-x" :aria-label="'Tirar ' + l.nome" @click="excluirLugar(l)">×</button>
      </div>
    </template>
    <small v-if="filtro && comHosp && trechos.length > visiveis.length - 1 && visiveis.length" class="rt-tr">{{ trechos[trechos.length - 1].min }} min · {{ fkm(trechos[trechos.length - 1].km) }}</small>
    <div v-if="hosp" class="rt-casa fim"><span class="rt-ic">⌂</span><span><b>Retorno:</b> {{ hosp.nome }}</span></div>
    <p v-if="!visiveis.length" class="suave pequeno">{{ filtro ? 'Nenhum lugar neste dia.' : 'Adicione os lugares que quer visitar. Depois, “Sugerir dias” agrupa os que ficam perto.' }}</p>

    <details class="rt-notas"><summary>Anotações por dia</summary>
      <button v-for="(d, i) in dias" :key="d" class="vg-dia" :class="{ hoje: d === hoje }" @click="$emit('dia', d)"><span class="vg-dia-n"><b class="num">{{ i + 1 }}</b><small>{{ fdia(d) }}</small></span><span class="vg-dia-t">{{ (v.roteiro && v.roteiro[d]) || '+ anotar' }}</span></button>
    </details>

    <Modal v-if="hs.aberto" titulo="Hospedagem" @fechar="hs.aberto = false">
      <label class="campo">Nome <input v-model="hs.nome" placeholder="Hotel, Airbnb…" autofocus></label>
      <label class="campo">Coordenadas ou link do Google Maps <input v-model="hs.coord" placeholder="-22.97, -43.18"></label>
      <p class="dica ajuda">No Google Maps, segure o dedo sobre o hotel até aparecer o alfinete e copie as coordenadas que aparecem na busca. Ou use Compartilhar › Copiar link.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="hs.aberto = false">Cancelar</button><button class="btn primario" @click="salvarHosp">Salvar</button></div>
    </Modal>
    <Modal v-if="lg.aberto" :titulo="lg.id ? 'Editar lugar' : 'Novo lugar'" @fechar="lg.aberto = false">
      <form class="vg-add" @submit.prevent="buscar"><input v-model="lg.nome" placeholder="Ex.: Cristo Redentor" aria-label="Nome do lugar" autofocus><button class="btn" :disabled="lg.buscando">{{ lg.buscando ? '…' : 'Buscar' }}</button></form>
      <button v-for="(x, k) in lg.busca" :key="k" class="rt-res" @click="escolher(x)"><b>{{ x.nome }}</b><small>{{ x.local }}</small></button>
      <label class="campo">Bairro / região <input v-model="lg.local" placeholder="Ex.: Lapa"></label>
      <label class="campo">Coordenadas ou link do Google Maps <input v-model="lg.coord" placeholder="-22.95, -43.21"></label>
      <label class="campo">Dia <select v-model="lg.dia"><option value="">sem dia</option><option v-for="(d, k) in dias" :key="d" :value="d">Dia {{ k + 1 }} · {{ fdia(d) }}</option></select></label>
      <p class="dica ajuda">A busca usa o OpenStreetMap (grátis). Se não achar, cole as coordenadas ou o link do Google Maps.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="lg.aberto = false">Cancelar</button><button class="btn primario" @click="salvarLugar">Salvar</button></div>
    </Modal>
  </div>`
};

export const Mala = {
  components: { Modal },
  props: { v: { type: Object, required: true }, hoje: String },
  setup(props) {
    const mala = computed(() => (props.v.mala || []).map((m, i) => ({ ...m, i, cat: V.CATS_MALA.includes(m.cat) ? m.cat : V.CAT_PADRAO[m.t] || 'Outros' })));
    const n = computed(() => ({ ok: mala.value.filter((x) => x.ok).length, t: mala.value.length }));
    const grupos = computed(() => V.CATS_MALA.map((c) => ({ c, its: mala.value.filter((m) => m.cat === c) })).filter((g) => g.its.length));
    const novo = reactive({ t: '', cat: 'Outros' });
    const salvar = (lista) => V.salvarCampo(props.v.id, { mala: lista.map(({ i, ...m }) => m) });
    async function add() { const t = novo.t.trim(); if (!t) return; await V.salvarCampo(props.v.id, { mala: [...(props.v.mala || []), { t, ok: false, cat: novo.cat, qtd: 0 }], malaPronta: null }); novo.t = ''; }
    const tirar = (m) => salvar(mala.value.filter((x) => x.i !== m.i));
    async function alternar(m) { const antes = props.v.malaPronta; await V.marcarMala(props.v, m.i, !m.ok); if (!antes && !m.ok && n.value.ok + 1 === n.value.t && props.v.inicio > props.hoje) avisar('Mala pronta antes da partida 🎒 +XP de Disciplina'); }
    async function desmarcar() { if (!n.value.ok) return; if (!(await confirmar({ titulo: 'Desmarcar tudo?', texto: 'Todos os itens voltam para "falta pôr na mala".', ok: 'Desmarcar' }))) return; await V.salvarCampo(props.v.id, { mala: (props.v.mala || []).map((m) => ({ ...m, ok: false })), malaPronta: props.v.inicio && props.v.inicio <= props.hoje ? props.v.malaPronta : null }); }
    const sg = reactive({ aberto: false, clima: 'ameno', lista: [], daPrevisao: false });
    const sgPrev = ref(false);
    const abrirSug = async () => { if (!sgPrev.value) { sgPrev.value = true; try { const p = await C.previsaoViagem(props.v, props.hoje); const c = p && C.climaDaMala(p, V.diasDe(props.v)); if (c) { sg.clima = c; sg.daPrevisao = true; } } catch { /* sem previsão: escolhe à mão */ } } sg.aberto = true; sg.lista = V.sugerirMala(props.v, sg.clima).map((x) => ({ ...x, usar: true })); };
    watch(() => sg.clima, () => { if (sg.aberto) abrirSug(); });
    async function aplicarSug() { const add = sg.lista.filter((x) => x.usar).map(({ usar, ...x }) => x); if (!add.length) return (sg.aberto = false); await V.salvarCampo(props.v.id, { mala: [...(props.v.mala || []), ...add], malaPronta: null }); sg.aberto = false; avisar(add.length + ' itens na mala'); }
    return { mala, n, grupos, novo, add, tirar, alternar, desmarcar, sg, abrirSug, aplicarSug, CATS: V.CATS_MALA, CLIMAS: V.CLIMAS };
  },
  template: `
  <div class="vg-card">
    <span class="vg-et">Mala da viagem</span><small class="suave">{{ n.ok }} de {{ n.t }} itens na mala</small>
    <div class="rt-bts"><button class="btn primario" @click="abrirSug">✨ Sugerir mais itens</button><button class="btn" :disabled="!n.ok" @click="desmarcar">↺ Desmarcar tudo</button></div>
    <span class="vg-bar"><i :style="{ width: (n.t ? n.ok / n.t * 100 : 0) + '%' }"></i></span>
    <p v-if="v.malaPronta" class="vg-ok pequeno">🎒 Mala pronta{{ v.inicio && v.malaPronta <= v.inicio ? ' antes da partida (+XP)' : '' }}</p>
    <form class="rt-add" @submit.prevent="add"><input v-model="novo.t" placeholder="Adicionar item (ex.: secador de cabelo)" aria-label="Novo item da mala">
      <select v-model="novo.cat" aria-label="Categoria"><option v-for="c in CATS" :key="c" :value="c">{{ c }}</option></select><button class="btn">+ Adicionar</button></form>
    <div v-for="g in grupos" :key="g.c" class="rt-grupo"><div class="rt-gc"><b>{{ g.c }}</b><small>{{ g.its.filter((m) => m.ok).length }}/{{ g.its.length }}</small></div>
      <div v-for="m in g.its" :key="m.i" class="vg-chk" :class="{ ok: m.ok }"><button class="vg-chk-b" :aria-pressed="String(m.ok)" :aria-label="(m.ok ? 'Desmarcar ' : 'Marcar ') + m.t" @click="alternar(m)">{{ m.ok ? '✓' : '' }}</button><span>{{ m.t }}{{ m.qtd > 1 ? ' × ' + m.qtd : '' }}</span><button class="vg-x" :aria-label="'Tirar ' + m.t" @click="tirar(m)">×</button></div></div>
    <Modal v-if="sg.aberto" titulo="Sugerir itens" @fechar="sg.aberto = false">
      <label class="campo">Clima do destino <select v-model="sg.clima"><option v-for="(t, k) in CLIMAS" :key="k" :value="k">{{ t }}</option></select></label>
      <p class="dica">{{ sg.daPrevisao ? 'Clima escolhido pela previsão do destino. ' : '' }}Pela duração da viagem e pelo clima. Desmarque o que não quiser.</p>
      <label v-for="(x, k) in sg.lista" :key="k" class="rt-sug"><input type="checkbox" v-model="x.usar"> <span>{{ x.t }}{{ x.qtd > 1 ? ' × ' + x.qtd : '' }}</span><small>{{ x.cat }}</small></label>
      <p v-if="!sg.lista.length" class="suave">A mala já tem tudo o que eu sugeriria.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="sg.aberto = false">Cancelar</button><button class="btn primario" @click="aplicarSug">Pôr na mala</button></div>
    </Modal>
  </div>`
};

// Previsão do destino no topo da viagem (v2.10.0): aparece quando faltam até 15 dias
export const PrevisaoViagem = {
  props: { v: Object, hoje: String },
  setup(props) {
    const dias = ref([]);
    onMounted(async () => { try { const p = await C.previsaoViagem(props.v, props.hoje); if (p) dias.value = V.diasDe(props.v).map((d) => C.doDia(p, d)).filter(Boolean).map((d) => ({ ...d, ...C.tempo(d.code) })); } catch { /* sem internet: não mostra */ } });
    return { dias, fd: (s) => s.slice(8, 10) + '/' + s.slice(5, 7) };
  },
  template: `<div v-if="dias.length" class="cl-viagem"><span class="vg-et">Previsão no destino</span><div class="cl-horas"><div v-for="d in dias" :key="d.dia" class="cl-h" :class="{ chuva: d.pct >= 50 }"><small>{{ fd(d.dia) }}</small><span aria-hidden="true">{{ d.i }}</span><b>{{ d.max }}°</b><small>{{ d.min }}° · {{ d.pct }}%</small></div></div></div>`
};
