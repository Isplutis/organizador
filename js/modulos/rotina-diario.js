// Rotina › Diário: humor dos últimos 30 dias, busca e entradas por dia (cifrado com a senha de Finanças).
import { ref, reactive, computed, inject, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as D from '../servicos/diario-servico.js';
import * as R from '../servicos/rotina-servico.js';
import * as C from '../servicos/cripto-servico.js';
import DiarioForm, { Cadeado } from './diario-form.js';
import { Detox, Ocorrencias } from './diario-detox.js';
import { jogoVivo } from '../jogo/jogo-servico.js';

const COR = ['', '#e06a6a', '#e0a35a', '#c9c26a', '#7fc98f', '#5fd0b0'];
export default {
  components: { Modal, DiarioForm, Cadeado, Detox, Ocorrencias },
  setup() {
    const rot = inject('rot');
    const estado = computed(() => D.estado());
    const lista = vivo(() => { void C.estado.aberto; return D.lista(); }, []);
    const busca = ref(''), aberto = ref(null), ed = reactive({ on: false, e: D.vazio(R.hojeStr()) });
    const filtrada = computed(() => { const q = busca.value.trim().toLowerCase(); return q ? lista.value.filter((x) => [x.texto, x.desafios, x.conquistas, x.gratidao, ...(x.sentimentos || [])].join(' ').toLowerCase().includes(q)) : lista.value; });
    const por = computed(() => Object.fromEntries(lista.value.map((x) => [x.data, x])));
    const dias30 = computed(() => { const h = rot.hoje.value; return Array.from({ length: 30 }, (_, i) => { const s = R.somaDias(h, i - 29); const x = por.value[s]; return { s, h: x?.humor || 0, d: +s.slice(8) }; }); });
    const media = computed(() => { const v = dias30.value.filter((x) => x.h); return v.length ? (v.reduce((a, x) => a + x.h, 0) / v.length) : 0; });
    const sentTop = computed(() => { const c = {}; for (const x of lista.value.filter((x) => x.data >= R.somaDias(rot.hoje.value, -29))) for (const s of x.sentimentos || []) c[s] = (c[s] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 5); });
    const humorIc = (v) => D.HUMORES.find((h) => h.v === v)?.ic || '·';
    const fmt = (s) => { const t = R.pd(s).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }); return t[0].toUpperCase() + t.slice(1); };
    async function editar(data) { Object.assign(ed, { on: true, e: { ...D.vazio(data), ...(await D.ler(data)) } }); }
    async function salvar() { await D.salvar(ed.e); ed.on = false; avisar('Diário salvo'); }
    // Fase 4: abas Hoje · Mês · Detox · Ocorrências
    const sub = ref(sessionStorage.getItem('diarioSub') || 'hoje');
    const irSub = (k) => { sub.value = k; sessionStorage.setItem('diarioSub', k); };
    const hojeE = reactive({ e: D.vazio(R.hojeStr()), carregado: false });
    const carregarHoje = async () => { if (D.estado() === 'bloqueado') return; hojeE.e = { ...D.vazio(R.hojeStr()), ...(await D.ler(R.hojeStr())) }; hojeE.carregado = true; };
    carregarHoje();
    watch(() => C.estado.aberto, () => { if (!hojeE.carregado) carregarHoje(); });
    async function salvarHoje() { await D.salvar(hojeE.e); avisar('Diário de hoje salvo'); }
    // humor × moral do jogo (dias fechados com humor registrado)
    const { estado: EJ } = jogoVivo();
    const humorMoral = computed(() => {
      const H = (EJ.value?.historico || []).filter((h) => !h.aberto && h.moral != null); const g = { firme: [], critica: [] };
      for (const h of H) { const x = por.value[h.data]; if (!x?.humor) continue; if (h.moral >= 70) g.firme.push(x.humor); else if (h.moral < 45) g.critica.push(x.humor); }
      const m = (v) => (v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1).replace('.', ',') : null);
      return { firme: m(g.firme), critica: m(g.critica), nF: g.firme.length, nC: g.critica.length };
    });
    return { sub, irSub, hojeE, salvarHoje, humorMoral, estado, filtrada, busca, aberto, ed, dias30, media, sentTop, COR, humorIc, fmt, editar, salvar, hoje: rot.hoje, H: D.HUMORES };
  },
  template: `
  <div class="pilha di-pag">
    <div class="abas-seg di-subs"><button v-for="[k, n] in [['hoje', 'Hoje'], ['mes', 'Mês'], ['detox', 'Detox'], ['ocorr', 'Ocorrências']]" :key="k" :class="{ ativo: sub === k }" @click="irSub(k)">{{ n }}</button></div>
    <Detox v-if="sub === 'detox'"></Detox>
    <Ocorrencias v-else-if="sub === 'ocorr'"></Ocorrencias>
    <Cadeado v-else-if="estado==='bloqueado'" class="cartao"></Cadeado>
    <template v-else-if="sub === 'hoje'">
      <section class="f3-card"><span class="tj-et">{{ fmt(hoje).toUpperCase() }} · COMO VOCÊ ESTÁ?</span><DiarioForm :e="hojeE.e"></DiarioForm>
        <button class="tj-btn f3-salvar" @click="salvarHoje">Salvar o dia</button></section>
      <p class="dica ajuda">O jogo só fica sabendo que você escreveu (um pouco de XP por dia), nunca o conteúdo.</p>
    </template>
    <template v-else>
      <section v-if="humorMoral.firme || humorMoral.critica" class="f3-card"><span class="tj-et">HUMOR × MORAL DO JOGO</span>
        <p><template v-if="humorMoral.firme">Nos dias de moral firme, seu humor médio foi <b>{{ humorMoral.firme }}</b> ({{ humorMoral.nF }} dias).</template><template v-if="humorMoral.critica"> Nos dias críticos, <b>{{ humorMoral.critica }}</b> ({{ humorMoral.nC }} dias).</template></p></section>
      <div class="cartao">
        <div class="di-cab"><b>Humor — 30 dias</b><small class="suave">{{ media ? 'média ' + humorIc(Math.round(media)) + ' ' + media.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : 'sem registros' }}</small></div>
        <div class="di-graf"><div v-for="x in dias30" :key="x.s" class="di-bar" :title="fmt(x.s)" @click="editar(x.s)"><i :style="{ height: (x.h ? 18 + x.h * 16 : 4) + 'px', background: x.h ? COR[x.h] : 'rgba(255,255,255,.08)' }"></i><small v-if="x.d===1 || x.s===hoje">{{ x.d }}</small></div></div>
        <div v-if="sentTop.length" class="di-top"><span v-for="[s, n] in sentTop" :key="s">{{ s }} <b>{{ n }}</b></span></div>
      </div>
      <div class="di-busca"><input v-model="busca" placeholder="Buscar no diário"><button class="btn primario" @click="editar(hoje)">✎ Hoje</button></div>
      <p v-if="estado==='livre'" class="dica">Sem senha configurada: o diário fica sem cifra. Crie a senha em Finanças para protegê-lo.</p>
      <p v-if="!filtrada.length" class="suave">Nenhuma entrada{{ busca ? ' encontrada' : ' ainda — escreva na revisão da noite ou em "Hoje"' }}.</p>
      <div v-for="x in filtrada" :key="x.data" class="cartao di-ent" @click="aberto = aberto===x.data ? null : x.data">
        <div class="di-lin"><span class="di-ic">{{ humorIc(x.humor) }}</span><b class="cresce">{{ fmt(x.data) }}</b><small class="suave">{{ x.nota ? '★ ' + x.nota : '' }}{{ x.energia ? ' · ⚡' + x.energia : '' }}</small></div>
        <div v-if="x.sentimentos?.length" class="di-tags"><span v-for="s in x.sentimentos" :key="s">{{ s }}</span></div>
        <p v-if="aberto!==x.data && x.texto" class="di-res">{{ x.texto }}</p>
        <div v-if="aberto===x.data" class="di-det" @click.stop>
          <p v-if="x.conquistas"><b>Conquistas</b>{{ x.conquistas }}</p>
          <p v-if="x.desafios"><b>Desafios</b>{{ x.desafios }}</p>
          <p v-if="x.gratidao"><b>Gratidão</b>{{ x.gratidao }}</p>
          <p v-if="x.texto"><b>Como foi</b>{{ x.texto }}</p>
          <p v-if="x.sonoQ"><b>Sono</b>{{ x.sonoQ }}/5</p>
          <button class="btn mini" @click="editar(x.data)">Editar</button>
        </div>
      </div>
    </template>
    <Modal v-if="ed.on" :titulo="'Diário · ' + fmt(ed.e.data)" @fechar="ed.on=false">
      <DiarioForm :e="ed.e"></DiarioForm>
      <div class="acoes"><button class="btn" @click="ed.on=false">Cancelar</button><span class="espaco"></span><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
