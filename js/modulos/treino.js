// Treino (Fase 7): Hoje (semana, contadores, treino da ficha com cronômetro de descanso, registro rápido),
// Fichas (exercícios e sugestão de progressão) e Histórico (ano em grade, minutos por semana, por tipo).
import { ref, reactive, computed, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import * as T from '../servicos/treino-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';

const LET = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const hm = (m) => (m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : m + ' min');
const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
const fd = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);

export default {
  components: { Modal },
  setup() {
    const hoje = hojeStr();
    onMounted(() => T.garantirFichas());
    const treinos = vivo(async () => (await db.tTreinos.toArray()).filter((t) => !t.excluido), []);
    const fichas = vivo(async () => (await db.tFichas.toArray()).filter((f) => !f.excluido), []);
    const aba = ref(sessionStorage.getItem('treinoAba') || 'hoje');
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('treinoAba', k); };
    const R = computed(() => T.resumo(treinos.value, hoje));
    const fichaDoDia = computed(() => { const dow = new Date(hoje + 'T12:00').getDay(); return fichas.value.find((f) => (f.dias || []).includes(dow)) || null; });

    // ---------- treino da ficha em andamento (fica no aparelho) ----------
    const LS = 'treinoAtual';
    const atual = ref((() => { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } })());
    const gravar = () => { try { if (atual.value) localStorage.setItem(LS, JSON.stringify(atual.value)); else localStorage.removeItem(LS); } catch { /* sem armazenamento */ } };
    const tick = ref(0); const t = setInterval(() => { tick.value++; if (desc.fim && Date.now() >= desc.fim) { desc.fim = 0; try { navigator.vibrate?.([200, 100, 200]); } catch { /* */ } avisar('Descanso acabou: próxima série'); } }, 1000);
    onUnmounted(() => clearInterval(t));
    function comecar(f) { atual.value = { fichaId: f.id, nome: f.nome, inicio: Date.now(), exercicios: f.exercicios.map((x) => ({ id: x.id, nome: x.nome, alvo: `${x.series} × ${x.reps}${x.unidade === 's' ? ' s' : ''}${x.carga ? ' · ' + x.carga + ' kg' : ''}`, feito: false })) }; gravar(); }
    const tempo = computed(() => { tick.value; return atual.value ? mmss(Math.floor((Date.now() - atual.value.inicio) / 1000)) : ''; });
    const togEx = (x) => { x.feito = !x.feito; gravar(); };
    const desc = reactive({ fim: 0 });
    const descTxt = computed(() => { tick.value; return desc.fim ? mmss(Math.max(0, Math.ceil((desc.fim - Date.now()) / 1000))) : ''; });
    const descansar = (s = 45) => { desc.fim = Date.now() + s * 1000; };
    async function terminar() {
      const a = atual.value, min = Math.max(1, Math.round((Date.now() - a.inicio) / 60000));
      await T.salvarTreino({ tipo: 'ficha', fichaId: a.fichaId, nome: a.nome, minutos: min, intensidade: 'media', exercicios: a.exercicios.map((x) => ({ id: x.id, feito: x.feito })) });
      atual.value = null; gravar(); desc.fim = 0; avisar(`Treino registrado: ${min} min · +40 XP no jogo (amanhã)`);
    }
    async function cancelar() { if (await confirmar({ titulo: 'Descartar este treino?', ok: 'Descartar', perigo: true })) { atual.value = null; gravar(); } }

    // ---------- registro rápido / edição ----------
    const ed = ref(null);
    const rapido = (tipo) => { ed.value = { tipo, data: hoje, minutos: tipo === 'futebol' ? 90 : tipo === 'natacao' ? 40 : tipo === 'caminhada' ? 30 : 45, intensidade: tipo === 'futebol' ? 'forte' : 'media', obs: '' }; };
    async function salvarRapido() { const v = ed.value; if (!(+v.minutos > 0)) return avisar('Informe a duração'); await T.salvarTreino(v); ed.value = null; avisar(`${T.TIPOS[v.tipo][1]} registrado · +40 XP no jogo (amanhã)`); }
    async function apagar(tr) { if (await confirmar({ titulo: 'Excluir treino?', texto: fd(tr.data) + ' · ' + (tr.nome || T.TIPOS[tr.tipo]?.[1]), ok: 'Excluir', perigo: true })) await T.excluirTreino(tr.id); }

    // ---------- fichas ----------
    const edF = ref(null);
    const novaFicha = () => { edF.value = { nome: '', dias: [], exercicios: [{ nome: '', series: 3, reps: 12, unidade: 'reps', carga: null }] }; };
    const editarFicha = (f) => { edF.value = JSON.parse(JSON.stringify(f)); };
    const togDia = (i) => { edF.value.dias = edF.value.dias.includes(i) ? edF.value.dias.filter((x) => x !== i) : [...edF.value.dias, i]; };
    async function salvarFicha() { if (!edF.value.nome.trim()) return avisar('Dê um nome à ficha'); await T.salvarFicha(edF.value); edF.value = null; avisar('Ficha salva'); }
    async function excluirFicha() { if (await confirmar({ titulo: 'Excluir ficha?', texto: edF.value.nome, ok: 'Excluir', perigo: true })) { await T.excluirFicha(edF.value.id); edF.value = null; } }
    const sug = (f) => T.sugestoes(f, treinos.value);

    // ---------- histórico ----------
    const grade = computed(() => {
      const ano = hoje.slice(0, 4), ini = new Date(+ano, 0, 1, 12), off = ini.getDay(), por = {};
      for (const tr of treinos.value) if (tr.data.startsWith(ano)) por[tr.data] = Math.max(por[tr.data] || 0, tr.intensidade === 'forte' ? 2 : 1);
      const dias = []; for (let i = 0; i < off; i++) dias.push({ st: 'fora' });
      for (let d = ano + '-01-01'; d.startsWith(ano); d = somaDias(d, 1)) dias.push({ d, st: d > hoje ? 'fut' : por[d] === 2 ? 'forte' : por[d] ? 'leve' : 'nada' });
      return dias;
    });
    const semanas = computed(() => T.porSemana(treinos.value, hoje, 8));
    const maxSem = computed(() => Math.max(T.META_SEMANA_MIN, ...semanas.value.map((s) => s.min)));
    const porTipo = computed(() => { const g = {}; for (const tr of treinos.value.filter((x) => x.data.startsWith(hoje.slice(0, 4)))) { (g[tr.tipo] ||= { n: 0, min: 0 }); g[tr.tipo].n++; g[tr.tipo].min += tr.minutos; } return Object.entries(g).sort((a, b) => b[1].min - a[1].min); });
    const recentes = computed(() => [...treinos.value].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 10));
    return { hoje, aba, irAba, R, fichas, fichaDoDia, atual, comecar, tempo, togEx, desc, descTxt, descansar, terminar, cancelar, ed, rapido, salvarRapido, apagar,
      edF, novaFicha, editarFicha, togDia, salvarFicha, excluirFicha, sug, grade, semanas, maxSem, porTipo, recentes, TIPOS: T.TIPOS, INTENS: T.INTENS, META_ANO: T.META_ANO, META_SEM: T.META_SEMANA_MIN, LET, hm, fd };
  },
  template: `
  <div class="f3 tr7">
    <div class="abas-seg"><button v-for="[k, n] in [['hoje','Hoje'],['fichas','Fichas'],['hist','Histórico']]" :key="k" :class="{ ativo: aba === k }" @click="irAba(k)">{{ n }}</button></div>

    <template v-if="aba === 'hoje'">
      <div class="tr-sem"><div v-for="(x, i) in R.semana" :key="x.d" :class="{ ok: x.ts.length, hoje: x.hoje }"><small>{{ LET[i] }}</small><b>{{ x.ts.length ? x.ts.map((t) => TIPOS[t.tipo][0]).join('') : '–' }}</b></div></div>
      <div class="ra-nums"><div><b>{{ R.noAno }} / {{ META_ANO }}</b><small>treinos no ano</small></div><div><b>{{ R.seq }}</b><small>semana{{ R.seq === 1 ? '' : 's' }} seguida{{ R.seq === 1 ? '' : 's' }}</small></div><div><b :class="R.semMin >= META_SEM ? 'ok' : ''">{{ hm(R.semMin) }}</b><small>nesta semana (meta {{ hm(META_SEM) }})</small></div></div>
      <section v-if="atual" class="f3-card"><div class="f3-cab"><span class="tj-et">TREINO EM ANDAMENTO · {{ atual.nome.toUpperCase() }}</span><b class="es5-tot">{{ tempo }}</b></div>
        <div v-for="x in atual.exercicios" :key="x.id" class="es5-item"><button class="es5-ck" :class="{ ok: x.feito }" style="--c:#F2A24A" :aria-label="x.feito ? 'Desmarcar ' + x.nome : 'Concluir ' + x.nome" @click="togEx(x)">{{ x.feito ? '✓' : '' }}</button><span class="es5-txt"><b :class="{ feito: x.feito }">{{ x.nome }}</b><small>{{ x.alvo }}</small></span></div>
        <div class="es5-bts"><button class="tj-btn2" @click="descansar(45)">{{ desc.fim ? '⏱ ' + descTxt : '⏱ Descanso 45 s' }}</button><button class="tj-btn" @click="terminar">✓ Terminar treino</button></div>
        <button class="fc-link" style="align-self:flex-start" @click="cancelar">descartar</button></section>
      <section v-else class="f3-card"><span class="tj-et">TREINO DE HOJE</span>
        <template v-if="fichaDoDia"><b>{{ fichaDoDia.nome }}</b><small>{{ fichaDoDia.exercicios.length }} exercícios</small><button class="tj-btn" @click="comecar(fichaDoDia)">▶ Começar</button></template>
        <p v-else class="dica">Nenhuma ficha marcada para hoje. Escolha uma em Fichas ou registre outro treino abaixo.</p>
        <div v-if="fichas.length > (fichaDoDia ? 1 : 0)" class="met-chips"><button v-for="f in fichas.filter((x) => x !== fichaDoDia)" :key="f.id" class="chip" @click="comecar(f)">{{ f.nome }}</button></div></section>
      <section class="f3-card"><span class="tj-et">REGISTRO RÁPIDO</span>
        <div class="met-chips"><button v-for="k in ['futebol','natacao','caminhada','academia','outro']" :key="k" class="chip" @click="rapido(k)">{{ TIPOS[k][0] }} {{ TIPOS[k][1] }}</button></div>
        <small>O futebol cumpre o Chamado do futebol; os outros, o do treino em casa, quando estiverem no rádio de hoje.</small></section>
    </template>

    <template v-else-if="aba === 'fichas'">
      <section class="f3-card"><div class="f3-cab"><span class="tj-et">MINHAS FICHAS</span><button class="fc-link" @click="novaFicha">+ ficha</button></div>
        <div v-for="f in fichas" :key="f.id" class="tr-ficha"><button class="es5-txt" @click="editarFicha(f)"><b>{{ f.nome }}</b><small>{{ f.exercicios.length }} exercícios{{ f.dias && f.dias.length ? ' · ' + f.dias.slice().sort().map((d) => LET[d]).join(' ') : '' }}</small></button>
          <div v-for="x in f.exercicios" :key="x.id" class="f3-linha"><span>{{ x.nome }}</span><b>{{ x.series }} × {{ x.reps }}{{ x.unidade === 's' ? ' s' : '' }}{{ x.carga ? ' · ' + x.carga + ' kg' : '' }}<em v-if="sug(f)[x.id]" class="es5-tag" style="--c:#8FC27A">subir: {{ sug(f)[x.id] }}</em></b></div></div>
        <small>Quando você fecha todas as séries 2 vezes seguidas, o app sugere subir (repetições, tempo ou carga).</small></section>
    </template>

    <template v-else>
      <section class="f3-card"><span class="tj-et">{{ hoje.slice(0, 4) }} EM TREINOS</span><div class="dx-ano tr-ano"><i v-for="(d, i) in grade" :key="i" :class="d.st" :title="d.d || ''"></i></div>
        <small>Verde forte = treino forte · claro = leve ou médio · cinza = sem treino.</small></section>
      <section class="f3-card"><span class="tj-et">MINUTOS POR SEMANA (DOM A SÁB)</span>
        <div class="es5-barras tr-barras"><div v-for="s in semanas" :key="s.s"><span><i :style="{ height: Math.max(3, s.min / maxSem * 100) + '%' }" :class="{ vazio: !s.min }"></i></span><small>{{ fd(s.s) }}</small></div></div>
        <small>Meta: {{ hm(META_SEM) }} por semana (recomendação da OMS).</small></section>
      <section class="f3-card"><span class="tj-et">POR TIPO</span><p v-if="!porTipo.length" class="dica">Nenhum treino ainda neste ano.</p>
        <div v-for="[k, v] in porTipo" :key="k" class="f3-linha"><span>{{ TIPOS[k][0] }} {{ TIPOS[k][1] }} <small>{{ v.n }}×</small></span><b>{{ hm(v.min) }}</b></div></section>
      <section class="f3-card"><span class="tj-et">ÚLTIMOS TREINOS</span>
        <div v-for="tr in recentes" :key="tr.id" class="f3-linha"><span>{{ fd(tr.data) }} · {{ tr.nome || TIPOS[tr.tipo][1] }} <small>{{ INTENS[tr.intensidade] }}</small></span><b>{{ hm(tr.minutos) }} <button class="btn-icone" aria-label="Excluir treino" @click="apagar(tr)">×</button></b></div></section>
    </template>

    <Modal v-if="ed" :titulo="TIPOS[ed.tipo][0] + ' ' + TIPOS[ed.tipo][1]" @fechar="ed = null">
      <div class="es5-3"><label class="campo">Data<input v-model="ed.data" type="date" :max="hoje"></label><label class="campo">Duração (min)<input v-model.number="ed.minutos" type="number" min="1" inputmode="numeric"></label>
        <label class="campo">Intensidade<select v-model="ed.intensidade"><option v-for="(n, k) in INTENS" :key="k" :value="k">{{ n }}</option></select></label></div>
      <label class="campo">Observação (opcional)<input v-model="ed.obs"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvarRapido">Registrar</button></div></Modal>
    <Modal v-if="edF" :titulo="edF.id ? 'Editar ficha' : 'Nova ficha'" @fechar="edF = null">
      <label class="campo">Nome<input v-model="edF.nome" placeholder="Ex.: Casa C · corpo inteiro"></label>
      <div class="campo">Dias<div class="es5-dias"><button v-for="(l, i) in LET" :key="i" :class="{ ativo: edF.dias.includes(i) }" :aria-pressed="edF.dias.includes(i)" @click="togDia(i)">{{ l }}</button></div></div>
      <div class="campo">Exercícios<div v-for="(x, i) in edF.exercicios" :key="i" class="tr-ex"><input v-model="x.nome" placeholder="Exercício" :aria-label="'Exercício ' + (i + 1)"><input v-model.number="x.series" type="number" min="1" aria-label="Séries"><input v-model.number="x.reps" type="number" min="1" aria-label="Repetições ou segundos">
        <select v-model="x.unidade" aria-label="Unidade"><option value="reps">reps</option><option value="s">seg</option></select><input v-model.number="x.carga" type="number" min="0" step="0.5" placeholder="kg" aria-label="Carga em kg"><button class="btn-icone" aria-label="Remover exercício" @click="edF.exercicios.splice(i, 1)">×</button></div>
        <button class="fc-link" @click="edF.exercicios.push({ nome: '', series: 3, reps: 12, unidade: 'reps', carga: null })">+ exercício</button></div>
      <div class="acoes"><button v-if="edF.id" class="btn perigo" @click="excluirFicha">Excluir</button><span class="espaco"></span><button class="btn" @click="edF = null">Cancelar</button><button class="btn primario" @click="salvarFicha">Salvar</button></div></Modal>
  </div>`
};
