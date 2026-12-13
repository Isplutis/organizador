// Clima · "Céu do Vale" (v2.10.0): agora, próximas 24 h, 16 dias e avisos (Lua, futebol). Com lore, sem XP.
import { ref, computed, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar } from '../ui.js';
import * as C from '../servicos/clima-servico.js';
import * as LU from '../servicos/lua-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';

const agoraHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const fdia = (s, hoje) => (s === hoje ? 'Hoje' : new Date(s + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', ''));

// estado compartilhado entre o cartão do Refúgio e a aba (uma busca por abertura)
export function usarClima() {
  const hoje = hojeStr(), local = ref(C.localSalvo()), p = ref(null), erro = ref(''), carregando = ref(false);
  async function carregar(gps = true) {
    carregando.value = true; erro.value = '';
    try {
      if (gps) { try { local.value = await C.atualizarLocal(); } catch (e) { if (!local.value) throw e; } } // sem GPS agora: usa o último local
      if (local.value) p.value = await C.previsao(local.value.lat, local.value.lng, true);
    } catch (e) { erro.value = e.message || 'Sem previsão agora'; }
    carregando.value = false;
  }
  const luaCfg = vivo(() => LU.lerCfg(), null), atividades = vivo(() => db.atividades.toArray(), []);
  const passeiosHoje = vivo(async () => (await db.luaReg.where('data').equals(hoje).toArray()).filter((r) => !r.excluido && r.tipo === 'passeio').length, 0);
  const agora = computed(() => { const c = p.value?.current; return c ? { temp: Math.round(c.temperature_2m), sens: Math.round(c.apparent_temperature), vento: Math.round(c.wind_speed_10m), umid: c.relative_humidity_2m, ...C.tempo(c.weather_code) } : null; });
  const dia = computed(() => C.doDia(p.value, hoje));
  const avisos = computed(() => C.avisos(p.value, { hoje, agoraHM: agoraHM(), luaCfg: luaCfg.value, passeiosHoje: passeiosHoje.value, atividades: atividades.value }));
  const chuvaHoje = computed(() => { const h = C.horasDeChuva(p.value, hoje, agoraHM()); return h.length ? { de: h[0].t.slice(11, 13) + 'h', pct: Math.max(...h.map((x) => x.pct)) } : null; });
  return { hoje, local, p, erro, carregando, carregar, agora, dia, avisos, chuvaHoje };
}

export default {
  setup() {
    const cl = usarClima(), cidade = ref('');
    onMounted(() => cl.carregar());
    const horas = computed(() => { const h = cl.p.value?.hourly; if (!h) return []; const ag = new Date(), k = `${cl.hoje}T${String(ag.getHours()).padStart(2, '0')}:00`, i0 = Math.max(0, h.time.indexOf(k)); return h.time.slice(i0, i0 + 24).map((t, i) => ({ hr: t.slice(11, 13) + 'h', temp: Math.round(h.temperature_2m[i0 + i]), pct: h.precipitation_probability[i0 + i] ?? 0, ...C.tempo(h.weather_code[i0 + i]) })); });
    const dias = computed(() => (cl.p.value?.daily?.time || []).map((d) => ({ ...C.doDia(cl.p.value, d), ...C.tempo(C.doDia(cl.p.value, d).code) })));
    async function usarCidade() { const n = cidade.value.trim(); if (!n) return; try { const c = await C.buscarCidade(n); if (!c) return avisar('Cidade não encontrada'); cl.local.value = C.usarCidade(c); cidade.value = ''; await cl.carregar(false); } catch { avisar('Sem internet para buscar a cidade'); } }
    return { ...cl, horas, dias, cidade, usarCidade, fdia };
  },
  template: `
  <section class="pilha cl">
    <small class="suave">O rádio do posto lê o céu antes de cada ronda. Cinza demais, todo mundo fica sob o telhado.</small>
    <div v-if="agora" class="vg-card cl-agora">
      <div class="cl-top"><span class="cl-ico" aria-hidden="true">{{ agora.i }}</span><div><b class="cl-temp">{{ agora.temp }}°</b><small>sensação {{ agora.sens }}°</small></div>
        <div class="cl-txt"><b>{{ agora.jn }}</b><small>{{ agora.t }} · {{ local && local.nome }}</small></div></div>
      <div class="cl-mini"><span v-if="dia">↑ {{ dia.max }}° ↓ {{ dia.min }}°</span><span v-if="dia">☔ {{ dia.pct }}%</span><span>💨 {{ agora.vento }} km/h</span><span>💧 {{ agora.umid }}%</span><span v-if="dia">🌅 {{ dia.nasce }} · 🌇 {{ dia.poe }}</span></div>
    </div>
    <p v-else-if="carregando" class="suave">Lendo o céu…</p>
    <div v-if="erro && !agora" class="vg-card"><b>{{ erro }}</b><small class="suave">Permita a localização para o app nas configurações do celular, ou digite a cidade:</small>
      <form class="vg-add" @submit.prevent="usarCidade"><input v-model="cidade" placeholder="Ex.: Belo Horizonte" aria-label="Cidade"><button class="btn">Usar</button></form></div>
    <div v-if="avisos.length || chuvaHoje" class="vg-card cl-avisos"><span class="vg-et">Avisos do rádio</span>
      <p v-if="chuvaHoje">🌧️ Chuva a partir das {{ chuvaHoje.de }} hoje (até {{ chuvaHoje.pct }}%).</p>
      <p v-for="(a, i) in avisos" :key="i">{{ a.ico }} {{ a.txt }}</p></div>
    <template v-if="horas.length"><h3 class="rotulo">Próximas 24 horas</h3>
      <div class="cl-horas"><div v-for="(h, i) in horas" :key="i" class="cl-h" :class="{ chuva: h.pct >= 50 }"><small>{{ i === 0 ? 'agora' : h.hr }}</small><span aria-hidden="true">{{ h.i }}</span><b>{{ h.temp }}°</b><small>{{ h.pct }}%</small></div></div></template>
    <template v-if="dias.length"><h3 class="rotulo">Próximos {{ dias.length }} dias</h3>
      <div class="vg-card cl-dias"><div v-for="d in dias" :key="d.dia" class="cl-d"><span class="cl-dn">{{ fdia(d.dia, hoje) }}</span><span aria-hidden="true">{{ d.i }}</span><small class="cl-dt">{{ d.t }}</small><small class="cl-dp">{{ d.pct }}%</small><b>{{ d.max }}°</b><small>{{ d.min }}°</small></div></div></template>
    <small v-if="local" class="suave pequeno">{{ local.manual ? 'Cidade escolhida: ' + local.nome : 'Pela localização do celular: ' + local.nome }} · previsão Open-Meteo. <button class="fc-link" @click="carregar()">atualizar</button></small>
  </section>`
};
