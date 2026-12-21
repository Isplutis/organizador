// Saúde (Fase 7): Hoje (resumo + missões de saúde + próximas consultas), Corpo (peso, IMC, medidas, fotos) e
// Médico (ficha SOS e privada, consultas, sintomas, exames). Fotos, sintomas, exames e a ficha privada são cifrados.
import { ref, reactive, computed, inject, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, lerNumero } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import * as S from '../servicos/saude-servico.js';
import * as SN from '../servicos/sono-servico.js';
import * as C from '../servicos/cripto-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { reduzir } from '../servicos/imagens-servico.js';
import { Cadeado } from './cadeado.js';

const fd = (s) => (s ? s.split('-').reverse().join('/') : '');
const ddmm = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');
const num = (v, c = 1) => (v == null ? '–' : String(Math.round(v * 10 ** c) / 10 ** c).replace('.', ','));
const bloq = () => (C.estado.ativo && !C.estado.aberto);
const diasAte = (d, hoje) => Math.round((new Date(d + 'T12:00') - new Date(hoje + 'T12:00')) / 864e5);

// ---------- Hoje ----------
export const SaudeHoje = {
  components: { Modal },
  emits: ['aba'],
  setup(_, { emit }) {
    const hoje = hojeStr(), r = inject('rot');
    onMounted(() => S.garantirMissoes());
    const missoes = vivo(async () => (await db.sMissoes.toArray()).filter((m) => !m.excluido), []);
    const consultas = vivo(async () => (await db.sConsultas.toArray()).filter((c) => !c.excluido && !c.feita && c.data >= hoje).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)), []);
    const pesos = vivo(async () => (await db.sPeso.toArray()).filter((p) => !p.excluido).sort((a, b) => b.data.localeCompare(a.data)), []);
    const cfg = vivo(() => S.lerCfg(), { altura: null });
    const noites = vivo(async () => (await db.sSono.toArray()).filter((n) => !n.excluido && n.levantou).sort((a, b) => b.levantou.localeCompare(a.levantou)), []);
    const agua = computed(() => { const c = r?.calc?.value; if (!c) return null; try { return { l: c.litros(hoje), meta: c.cfgEm(hoje)?.meta || 0 }; } catch { return null; } });
    const sono = computed(() => { const n = noites.value[0]; return n ? { dur: SN.fmtDur(SN.minutosEntre(n.deitou, n.levantou)), q: n.qualidade } : null; });
    const peso = computed(() => { const p = pesos.value[0]; return p ? { kg: p.kg, imc: S.imc(p.kg, cfg.value?.altura) } : null; });
    // contadores do dia (v2.6.0)
    const contDb = vivo(async () => (await db.sDia.where('data').equals(hoje).toArray()).filter((x) => !x.excluido), []);
    const conts = computed(() => Object.entries(S.CONTADORES).map(([k, c]) => ({ k, ...c, v: contDb.value.find((x) => x.tipo === k)?.n || 0 })));
    const cfgS = vivo(() => S.lerCfg(), {}), dose = reactive({ aberto: false, g: '' });
    async function salvarDose() { const g = lerNumero(String(dose.g)); if (!(g > 0)) return avisar('Informe a dose em gramas'); await S.salvarCfg({ creatinaG: g }); dose.aberto = false; avisar('Dose salva'); }
    async function alternar(c) { await S.somarDia(c.k, c.v ? -1 : 1); if (!c.v) avisar('✓ ' + c.n + (c.dose && cfgS.value.creatinaG ? ' · ' + num(cfgS.value.creatinaG) + ' g' : '') + ' hoje'); }
    async function somar(c, d) { const n = await S.somarDia(c.k, d); if (d > 0) avisar(n >= c.meta ? (n === c.meta ? '✓ ' + c.n + ': meta do dia batida' : c.ico + ' ' + n + ' hoje') : c.ico + ' ' + n + ' de ' + c.meta); }
    const fruta = reactive({ aberto: false, n: '' });
    async function salvarFruta() { const n = parseInt(fruta.n, 10); if (!(n >= 1 && n <= 20)) return avisar('De 1 a 20 porções'); await S.salvarMetaFruta(n); fruta.aberto = false; avisar('Meta de frutas: ' + n); }
    const aberta = ref(null), ed = ref(null);
    const pct = (m) => (m.etapas.length ? Math.round(m.etapas.filter((e) => e.feito).length / m.etapas.length * 100) : 0);
    const prox = (m) => m.etapas.find((e) => !e.feito);
    async function tocarEtapa(m, e) { const feito = await S.alternarEtapa(m, e.id); avisar(feito ? '✓ ' + e.t + ' · +60 XP no jogo (amanhã)' : 'Etapa desmarcada'); aberta.value = (await db.sMissoes.get(m.id)); }
    function nova() { ed.value = { nome: '', ico: '🩺', lore: '', prazo: '', etapas: [{ id: crypto.randomUUID(), t: '', feito: false, feitoEm: null, prazo: '' }] }; }
    function editar(m) { ed.value = JSON.parse(JSON.stringify(m)); }
    async function salvar() { if (!ed.value.nome.trim()) return avisar('Dê um nome à missão'); await S.salvarMissao(ed.value); ed.value = null; aberta.value = null; avisar('Missão salva'); }
    async function excluir() { if (await confirmar({ titulo: 'Excluir missão?', texto: ed.value.nome, ok: 'Excluir', perigo: true })) { await db.sMissoes.update(ed.value.id, { excluido: true, atualizadoEm: new Date().toISOString() }); ed.value = null; aberta.value = null; } }
    return { fruta, salvarFruta, hoje, conts, somar, alternar, cfgS, dose, salvarDose, missoes, consultas, agua, sono, peso, aberta, ed, pct, prox, tocarEtapa, nova, editar, salvar, excluir, ddmm, fd, num, diasAte, irAba: (k) => emit('aba', k) };
  },
  template: `
  <div class="f3">
    <template v-if="!aberta">
      <div class="ra-nums">
        <button class="sd-num" @click="irAba('agua')"><b>{{ agua ? num(agua.l) + ' / ' + num(agua.meta) + ' L' : '–' }}</b><small>água hoje</small></button>
        <button class="sd-num" @click="irAba('sono')"><b>{{ sono ? sono.dur : '–' }}</b><small>{{ sono && sono.q ? 'última noite · nota ' + sono.q : 'última noite' }}</small></button>
        <button class="sd-num" @click="irAba('corpo')"><b>{{ peso ? num(peso.kg) + ' kg' : '–' }}</b><small>{{ peso && peso.imc ? 'IMC ' + num(peso.imc) : 'peso' }}</small></button></div>
      <section class="f3-card"><div class="f3-cab"><span class="tj-et">HOJE</span></div>
        <div v-for="c in conts" :key="c.k" class="sd-cont">
          <span class="sd-cont-n"><b>{{ c.ico }} {{ c.n }}</b><small v-if="c.meta > 1">{{ c.v }} de {{ c.meta }} {{ c.un }}{{ c.v >= c.meta ? ' ✓' : '' }}<button v-if="c.k === 'fruta'" class="fc-link" @click="fruta.n = c.meta; fruta.aberto = true"> · alterar meta</button></small><small v-else-if="c.k === 'fruta'"><button class="fc-link" @click="fruta.n = c.meta; fruta.aberto = true">1× ao dia · alterar meta</button></small><small v-else-if="c.dose"><button class="fc-link" @click="dose.g = cfgS.creatinaG || ''; dose.aberto = true">{{ cfgS.creatinaG ? num(cfgS.creatinaG) + ' g por dia · alterar' : 'definir a dose (g)' }}</button></small><small v-else>1× ao dia</small></span>
          <template v-if="c.meta > 1"><button class="btn-icone" :aria-label="'Desfazer ' + c.n" :disabled="!c.v" @click="somar(c, -1)">↶</button>
          <button class="btn primario" :aria-label="'Somar ' + c.n" @click="somar(c, 1)">+1</button></template>
          <button v-else class="btn" :class="{ primario: !c.v }" :aria-pressed="!!c.v" :aria-label="(c.v ? 'Desmarcar ' : 'Marcar ') + c.n" @click="alternar(c)">{{ c.v ? '✓ feito' : 'Tomei' }}</button></div></section>
    <Modal v-if="fruta.aberto" titulo="Meta de frutas" @fechar="fruta.aberto = false">
      <label class="campo">Porções por dia <input v-model="fruta.n" inputmode="numeric" @keyup.enter="salvarFruta"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="fruta.aberto = false">Cancelar</button><button class="btn primario" @click="salvarFruta">Salvar</button></div>
    </Modal>
    <Modal v-if="dose.aberto" titulo="Dose de creatina" @fechar="dose.aberto = false">
      <label class="campo">Gramas por dia <input v-model="dose.g" inputmode="decimal" placeholder="ex.: 5" autofocus></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="dose.aberto = false">Cancelar</button><button class="btn primario" @click="salvarDose">Salvar</button></div>
    </Modal>
      <section class="f3-card"><div class="f3-cab"><span class="tj-et">MISSÕES DE SAÚDE</span><button class="fc-link" @click="nova">+ missão</button></div>
        <button v-for="m in missoes" :key="m.id" class="sd-mis" @click="aberta = m">
          <span class="f3-cab"><b>{{ m.ico }} {{ m.nome }}</b><small>{{ m.concluidaEm ? 'concluída ✓' : 'etapa ' + (m.etapas.filter((e) => e.feito).length + 1) + ' de ' + m.etapas.length }}</small></span>
          <span class="e5y-bar"><i :style="{ width: pct(m) + '%', background: '#7FC98F' }"></i></span>
          <small v-if="!m.concluidaEm && prox(m)">Próxima: {{ prox(m).t }}{{ prox(m).prazo ? ' · até ' + ddmm(prox(m).prazo) : '' }}</small></button></section>
      <section class="f3-card"><div class="f3-cab"><span class="tj-et">PRÓXIMAS CONSULTAS</span><button class="fc-link" @click="irAba('medico')">ver todas</button></div>
        <p v-if="!consultas.length" class="dica">Nenhuma consulta marcada.</p>
        <div v-for="c in consultas.slice(0, 3)" :key="c.id" class="f3-linha"><span>{{ c.especialidade || 'Consulta' }}{{ c.medico ? ' · ' + c.medico : '' }} <small>{{ ddmm(c.data) }}{{ c.hora ? ' · ' + c.hora : '' }}{{ c.preparo ? ' · ' + c.preparo : '' }}</small></span><b>{{ diasAte(c.data, hoje) === 0 ? 'hoje' : 'em ' + diasAte(c.data, hoje) + ' d' }}</b></div></section>
    </template>
    <template v-else>
      <button class="fc-link es5-volta" @click="aberta = null">‹ Saúde</button>
      <section class="f3-card"><div class="f3-cab"><span class="tj-et">MISSÃO DE SAÚDE</span><button class="fc-link" @click="editar(aberta)">editar</button></div>
        <b class="sd-tit">{{ aberta.ico }} {{ aberta.nome }}</b><small v-if="aberta.prazo">Meta: até {{ fd(aberta.prazo) }}</small>
        <span class="e5y-bar"><i :style="{ width: pct(aberta) + '%', background: '#7FC98F' }"></i></span>
        <div v-for="e in aberta.etapas" :key="e.id" class="es5-item"><button class="es5-ck" :class="{ ok: e.feito }" style="--c:#7FC98F" :aria-label="e.feito ? 'Desmarcar ' + e.t : 'Concluir ' + e.t" @click="tocarEtapa(aberta, e)">{{ e.feito ? '✓' : '' }}</button>
          <span class="es5-txt"><b :class="{ feito: e.feito }">{{ e.t }}</b><small>{{ e.feito ? 'feito em ' + fd(e.feitoEm) : e.prazo ? 'até ' + fd(e.prazo) : '' }}</small></span></div></section>
      <section v-if="aberta.lore" class="f3-card"><span class="tj-et">LORE</span><p>"{{ aberta.lore }}"</p></section>
    </template>
    <Modal v-if="ed" :titulo="ed.id ? 'Editar missão' : 'Nova missão de saúde'" @fechar="ed = null">
      <div class="es5-3"><label class="campo">Ícone<input v-model="ed.ico" maxlength="2"></label><label class="campo" style="grid-column: span 2">Nome<input v-model="ed.nome" placeholder="Ex.: Exames de rotina"></label></div>
      <label class="campo">Prazo da missão (opcional)<input v-model="ed.prazo" type="date"></label>
      <div class="campo">Etapas<div v-for="(e, i) in ed.etapas" :key="e.id" class="sd-et"><input v-model="e.t" :aria-label="'Etapa ' + (i + 1)" placeholder="Etapa"><input v-model="e.prazo" type="date" aria-label="Prazo da etapa"><button class="btn-icone" aria-label="Remover etapa" @click="ed.etapas.splice(i, 1)">×</button></div>
        <button class="fc-link" @click="ed.etapas.push({ id: crypto.randomUUID(), t: '', feito: false, feitoEm: null, prazo: '' })">+ etapa</button></div>
      <div class="acoes"><button v-if="ed.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};

// ---------- Corpo ----------
export const SaudeCorpo = {
  components: { Modal, Cadeado },
  setup() {
    const hoje = hojeStr();
    const pesos = vivo(async () => (await db.sPeso.toArray()).filter((p) => !p.excluido).sort((a, b) => a.data.localeCompare(b.data)), []);
    const medidas = vivo(async () => (await db.sMedidas.toArray()).filter((m) => !m.excluido).sort((a, b) => b.data.localeCompare(a.data)), []);
    const fotos = vivo(async () => { void C.estado.aberto; return (await db.sFotos.toArray()).filter((f) => !f.excluido && !f._bloq && f.img).sort((a, b) => b.data.localeCompare(a.data)); }, []);
    const cfg = vivo(() => S.lerCfg(), { altura: null, metaCintura: null });
    const graf = computed(() => {
      const L = pesos.value.slice(-12); if (L.length < 2) return null;
      const mx = Math.max(...L.map((p) => p.kg)), mn = Math.min(...L.map((p) => p.kg)), d = Math.max(0.5, mx - mn);
      return { pts: L.map((p, i) => `${(i / (L.length - 1) * 300 + 8).toFixed(0)},${(66 - (p.kg - mn) / d * 58).toFixed(0)}`).join(' '), var: L[L.length - 1].kg - L[0].kg, n: L.length };
    });
    const atual = computed(() => pesos.value[pesos.value.length - 1] || null);
    const imc = computed(() => (atual.value ? S.imc(atual.value.kg, cfg.value?.altura) : null));
    const ed = reactive({ peso: null, med: null, cfg: null });
    const abrirPeso = () => { ed.peso = { data: hoje, kg: atual.value ? String(atual.value.kg).replace('.', ',') : '' }; };
    async function salvarPeso() { const kg = lerNumero(ed.peso.kg); if (!(kg > 20 && kg < 400)) return avisar('Peso inválido'); await S.salvarPeso(ed.peso.data, kg); ed.peso = null; avisar('Peso registrado'); }
    const abrirMed = () => { const u = medidas.value[0] || {}; ed.med = { data: hoje, ...Object.fromEntries(S.MEDIDAS.map(([k]) => [k, u[k] ? String(u[k]).replace('.', ',') : ''])) }; };
    async function salvarMed() { const v = Object.fromEntries(S.MEDIDAS.map(([k]) => [k, lerNumero(ed.med[k]) || null])); if (!Object.values(v).some(Boolean)) return avisar('Informe pelo menos uma medida'); await S.salvarMedidas(ed.med.data, v); ed.med = null; avisar('Medidas salvas'); }
    const abrirCfg = () => { ed.cfg = { altura: cfg.value?.altura || '', metaCintura: cfg.value?.metaCintura || '' }; };
    async function salvarCfg() { await S.salvarCfg({ altura: lerNumero(ed.cfg.altura) || null, metaCintura: lerNumero(ed.cfg.metaCintura) || null }); ed.cfg = null; avisar('Salvo'); }
    const arq = ref(null), comparar = ref([]);
    async function escolherFoto(ev) {
      const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return;
      if (bloq()) return avisar('Abra com a senha para guardar fotos');
      try { await S.salvarFoto(hoje, await reduzir(f, 1100)); avisar('Foto do mês guardada (cifrada)'); } catch (x) { avisar(x.message); }
    }
    const togComp = (f) => { comparar.value = comparar.value.includes(f.id) ? comparar.value.filter((x) => x !== f.id) : [...comparar.value.slice(-1), f.id]; };
    const fotosComp = computed(() => comparar.value.map((id) => fotos.value.find((f) => f.id === id)).filter(Boolean));
    async function apagarFoto(f) { if (await confirmar({ titulo: 'Excluir esta foto?', ok: 'Excluir', perigo: true })) { await S.excluirFoto(f.id); comparar.value = comparar.value.filter((x) => x !== f.id); } }
    return { pesos, medidas, fotos, cfg, graf, atual, imc, ed, abrirPeso, salvarPeso, abrirMed, salvarMed, abrirCfg, salvarCfg, arq, escolherFoto, comparar, togComp, fotosComp, apagarFoto, MEDIDAS: S.MEDIDAS, faixaImc: S.faixaImc, num, ddmm, bloqueado: computed(() => bloq()) };
  },
  template: `
  <div class="f3">
    <section class="f3-card"><div class="f3-cab"><span class="tj-et">PESO</span><b class="es5-tot">{{ atual ? num(atual.kg) + ' kg' : '–' }}</b></div>
      <svg v-if="graf" viewBox="0 0 316 74" class="sd-graf" role="img" :aria-label="'Peso nos últimos ' + graf.n + ' registros'"><polyline :points="graf.pts" fill="none" stroke="#E0A458" stroke-width="2.5"/></svg>
      <small>{{ imc ? 'IMC ' + num(imc) + ' (' + faixaImc(imc) + ')' : 'Informe a altura para ver o IMC.' }}{{ graf ? ' · ' + (graf.var <= 0 ? '' : '+') + num(graf.var) + ' kg em ' + graf.n + ' registros' : '' }} · <button class="fc-link" @click="abrirCfg">altura e metas</button></small>
      <button class="tj-btn" @click="abrirPeso">+ Registrar peso</button></section>
    <section class="f3-card"><div class="f3-cab"><span class="tj-et">MEDIDAS · TODO MÊS</span><button class="fc-link" @click="abrirMed">+ medir</button></div>
      <p v-if="!medidas.length" class="dica">Meça uma vez por mês, no mesmo dia e horário. A cintura conta para o Pacto "Shape".</p>
      <template v-else><div v-for="[k, n] in MEDIDAS" :key="k" v-show="medidas[0][k]" class="f3-linha"><span>{{ n }}{{ k === 'cintura' && cfg.metaCintura ? ' · meta ' + num(cfg.metaCintura) + ' cm' : '' }}</span><b>{{ num(medidas[0][k]) }} cm<small v-if="medidas[1] && medidas[1][k]"> ({{ medidas[0][k] - medidas[1][k] <= 0 ? '' : '+' }}{{ num(medidas[0][k] - medidas[1][k]) }})</small></b></div>
        <small>Última medição: {{ ddmm(medidas[0].data) }}</small></template></section>
    <section class="f3-card"><div class="f3-cab"><span class="tj-et">FOTOS DO PROGRESSO</span><label v-if="!bloqueado" class="fc-link sd-arq">+ foto do mês<input type="file" accept="image/*" @change="escolherFoto"></label></div>
      <Cadeado v-if="bloqueado"></Cadeado>
      <template v-else>
        <p v-if="!fotos.length" class="dica">Uma foto por mês, mesma luz e posição. Ficam cifradas com a senha, no aparelho e no seu Drive.</p>
        <div class="sd-fotos"><button v-for="f in fotos" :key="f.id" class="sd-foto" :class="{ on: comparar.includes(f.id) }" :aria-pressed="comparar.includes(f.id)" @click="togComp(f)"><img :src="f.img" :alt="'Foto de ' + ddmm(f.data)"><small>{{ ddmm(f.data) }}</small></button></div>
        <small v-if="fotos.length > 1">Toque em duas para comparar lado a lado.</small>
        <div v-if="fotosComp.length === 2" class="sd-comp"><figure v-for="f in fotosComp" :key="f.id"><img :src="f.img" :alt="'Foto de ' + ddmm(f.data)"><figcaption>{{ ddmm(f.data) }} · <button class="fc-link" @click="apagarFoto(f)">excluir</button></figcaption></figure></div></template></section>
    <Modal v-if="ed.peso" titulo="Registrar peso" @fechar="ed.peso = null">
      <div class="es5-3"><label class="campo">Data<input v-model="ed.peso.data" type="date"></label><label class="campo">Peso (kg)<input v-model="ed.peso.kg" inputmode="decimal" placeholder="82,4"></label></div>
      <p class="dica ajuda">Melhor de manhã, em jejum, uma vez por semana.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ed.peso = null">Cancelar</button><button class="btn primario" @click="salvarPeso">Salvar</button></div></Modal>
    <Modal v-if="ed.med" titulo="Medidas do mês (cm)" @fechar="ed.med = null">
      <label class="campo">Data<input v-model="ed.med.data" type="date"></label>
      <div class="es5-3"><label v-for="[k, n] in MEDIDAS" :key="k" class="campo">{{ n }}<input v-model="ed.med[k]" inputmode="decimal"></label></div>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ed.med = null">Cancelar</button><button class="btn primario" @click="salvarMed">Salvar</button></div></Modal>
    <Modal v-if="ed.cfg" titulo="Altura e metas" @fechar="ed.cfg = null">
      <div class="es5-3"><label class="campo">Altura (cm)<input v-model="ed.cfg.altura" inputmode="numeric" placeholder="180"></label><label class="campo">Meta de cintura (cm)<input v-model="ed.cfg.metaCintura" inputmode="decimal"></label></div>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ed.cfg = null">Cancelar</button><button class="btn primario" @click="salvarCfg">Salvar</button></div></Modal>
  </div>`
};

// ---------- Médico ----------
export const SaudeMedico = {
  components: { Modal, Cadeado },
  setup() {
    const hoje = hojeStr();
    const sos = vivo(() => S.lerFicha('sos'), { ...S.FICHA_SOS });
    const priv = vivo(async () => { void C.estado.aberto; return S.lerFicha('privada'); }, { ...S.FICHA_PRIV });
    const consultas = vivo(async () => (await db.sConsultas.toArray()).filter((c) => !c.excluido).sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora)), []);
    const sintomas = vivo(async () => { void C.estado.aberto; return (await db.sSintomas.toArray()).filter((s) => !s.excluido && !s._bloq).sort((a, b) => b.data.localeCompare(a.data)); }, []);
    const exames = vivo(async () => { void C.estado.aberto; return (await db.sExames.toArray()).filter((s) => !s.excluido && !s._bloq).sort((a, b) => b.data.localeCompare(a.data)); }, []);
    const missoes = vivo(async () => (await db.sMissoes.toArray()).filter((m) => !m.excluido && !m.concluidaEm), []);
    const pad = computed(() => S.padroesSintomas(sintomas.value, hoje));
    const futuras = computed(() => consultas.value.filter((c) => !c.feita && c.data >= hoje).reverse());
    const passadas = computed(() => consultas.value.filter((c) => c.feita || c.data < hoje).slice(0, 8));
    const ed = reactive({ tipo: null, v: null });
    const abrir = (tipo, v) => { if (['priv', 'sintoma', 'exame'].includes(tipo) && bloq()) return avisar('Abra com a senha para ver e editar'); ed.tipo = tipo; ed.v = JSON.parse(JSON.stringify(v)); };
    async function salvar() {
      const v = ed.v, t = ed.tipo;
      if (t === 'sos') await S.salvarFicha(v);
      else if (t === 'priv') await S.salvarFicha(v);
      else if (t === 'consulta') { if (!v.data) return avisar('Informe a data'); await S.salvarConsulta(v); }
      else if (t === 'sintoma') { if (!v.nome?.trim()) return avisar('Qual sintoma?'); await S.salvarSintoma(v); }
      else if (t === 'exame') { if (!v.nome?.trim()) return avisar('Qual exame?'); if (v.link && !/^https?:\/\//i.test(v.link)) return avisar('O link precisa começar com https://'); await S.salvarExame(v); }
      ed.tipo = null; avisar('Salvo');
    }
    async function excluir() {
      if (!(await confirmar({ titulo: 'Excluir?', ok: 'Excluir', perigo: true }))) return;
      const v = ed.v; if (ed.tipo === 'consulta') await S.excluirConsulta(v.id); if (ed.tipo === 'sintoma') await S.excluirSintoma(v.id); if (ed.tipo === 'exame') await S.excluirExame(v.id); ed.tipo = null;
    }
    async function marcarFeita(c) { await S.salvarConsulta({ ...c, feita: !c.feita }); avisar(c.feita ? 'Consulta desmarcada' : 'Consulta feita · conta como Chamado de Vigor'); }
    return { hoje, sos, priv, futuras, passadas, sintomas, exames, missoes, pad, ed, abrir, salvar, excluir, marcarFeita, ddmm, bloqueado: computed(() => bloq()), completa: computed(() => S.fichaCompleta(sos.value)),
      novaConsulta: () => abrir('consulta', { data: hoje, hora: '', medico: '', especialidade: '', preparo: '', feita: false, nota: '', missaoId: '' }),
      novoSintoma: () => abrir('sintoma', { data: hoje, hora: new Date().toTimeString().slice(0, 5), nome: '', intensidade: 'media', obs: '' }),
      novoExame: () => abrir('exame', { data: hoje, nome: '', status: 'pendente', resultado: '', link: '' }) };
  },
  template: `
  <div class="f3">
    <section class="f3-card sd-sos"><div class="f3-cab"><span class="tj-et">FICHA MÉDICA · SOS</span><button class="fc-link" @click="abrir('sos', sos)">editar</button></div>
      <div class="ra-nums f3-tudo"><div><b>{{ sos.sangue || '–' }}</b><small>tipo sanguíneo</small></div><div><b class="sd-alerg">{{ sos.alergias || 'nenhuma' }}</b><small>alergias</small></div></div>
      <small>Emergência: <b>{{ sos.contatoNome || '–' }}</b>{{ sos.contatoTel ? ' · ' + sos.contatoTel : '' }}{{ sos.planoNome ? ' · plano ' + sos.planoNome + (sos.planoNumero ? ' nº ' + sos.planoNumero : '') : '' }}</small>
      <small v-if="!completa" class="alerta">Complete tipo sanguíneo e telefone de emergência: a Enfermaria do Refúgio fica 25% mais barata.</small>
      <small>A ficha SOS fica sem senha, para alguém ver numa emergência.</small>
      <button class="fc-link" style="align-self:flex-start" @click="abrir('priv', priv)">{{ bloqueado ? '🔒 ' : '' }}Remédios contínuos, condições e médicos (cifrado)</button></section>
    <section class="f3-card"><div class="f3-cab"><span class="tj-et">CONSULTAS</span><button class="fc-link" @click="novaConsulta">+ consulta</button></div>
      <p v-if="!futuras.length && !passadas.length" class="dica">Nenhuma consulta registrada.</p>
      <div v-for="c in futuras" :key="c.id" class="es5-item"><button class="es5-ck" :class="{ ok: c.feita }" style="--c:#E0A458" :aria-label="'Marcar consulta como feita'" @click="marcarFeita(c)">{{ c.feita ? '✓' : '' }}</button>
        <button class="es5-txt" @click="abrir('consulta', c)"><b>{{ c.especialidade || 'Consulta' }}{{ c.medico ? ' · ' + c.medico : '' }}</b><small>{{ ddmm(c.data) }}{{ c.hora ? ' · ' + c.hora : '' }}{{ c.preparo ? ' · ' + c.preparo : '' }}</small></button><em class="es5-tag" style="--c:#E0A458">agendada</em></div>
      <div v-for="c in passadas" :key="c.id" class="es5-item"><button class="es5-ck" :class="{ ok: c.feita }" style="--c:#8FC27A" :aria-label="c.feita ? 'Desmarcar consulta' : 'Marcar consulta como feita'" @click="marcarFeita(c)">{{ c.feita ? '✓' : '' }}</button>
        <button class="es5-txt" @click="abrir('consulta', c)"><b :class="{ feito: c.feita }">{{ c.especialidade || 'Consulta' }}{{ c.medico ? ' · ' + c.medico : '' }}</b><small>{{ ddmm(c.data) }}{{ c.nota ? ' · ' + c.nota : '' }}</small></button></div></section>
    <section class="f3-card"><div class="f3-cab"><span class="tj-et">SINTOMAS</span><button v-if="!bloqueado" class="fc-link" @click="novoSintoma">+ sintoma</button></div>
      <Cadeado v-if="bloqueado"></Cadeado>
      <template v-else><p v-if="!sintomas.length" class="dica">Registre na hora: o app mostra padrões e um resumo para levar na consulta.</p>
        <div v-for="p in pad" :key="p.nome" class="f3-linha"><span>{{ p.nome }} <small>{{ p.n }}× em 30 dias{{ p.tarde ? ' · ' + p.tarde + ' à tarde' : '' }}{{ p.noite ? ' · ' + p.noite + ' à noite' : '' }}</small></span><b :class="p.forte ? 'neg' : ''">{{ p.forte ? p.forte + ' forte' + (p.forte > 1 ? 's' : '') : '' }}</b></div>
        <button v-for="s in sintomas.slice(0, 6)" :key="s.id" class="es5-txt sd-lin" @click="abrir('sintoma', s)"><b>{{ s.nome }}</b><small>{{ ddmm(s.data) }}{{ s.hora ? ' · ' + s.hora : '' }} · {{ { leve: 'leve', media: 'média', forte: 'forte' }[s.intensidade] }}{{ s.obs ? ' · ' + s.obs : '' }}</small></button></template></section>
    <section class="f3-card"><div class="f3-cab"><span class="tj-et">EXAMES</span><button v-if="!bloqueado" class="fc-link" @click="novoExame">+ exame</button></div>
      <Cadeado v-if="bloqueado"></Cadeado>
      <template v-else><p v-if="!exames.length" class="dica">Pedidos e resultados. Guarde o PDF no Drive e cole o link.</p>
        <button v-for="e in exames" :key="e.id" class="es5-txt sd-lin" @click="abrir('exame', e)"><b>{{ e.nome }}</b><small>{{ ddmm(e.data) }} · {{ e.status === 'feito' ? 'feito' : 'pendente' }}{{ e.resultado ? ' · ' + e.resultado : '' }}</small></button></template></section>
    <Modal v-if="ed.tipo" :titulo="{ sos: 'Ficha SOS', priv: 'Ficha médica (cifrada)', consulta: 'Consulta', sintoma: 'Sintoma', exame: 'Exame' }[ed.tipo]" @fechar="ed.tipo = null">
      <template v-if="ed.tipo === 'sos'">
        <div class="es5-3"><label class="campo">Tipo sanguíneo<input v-model="ed.v.sangue" placeholder="O+"></label><label class="campo" style="grid-column: span 2">Alergias<input v-model="ed.v.alergias" placeholder="Ex.: dipirona"></label></div>
        <div class="es5-3"><label class="campo">Contato de emergência<input v-model="ed.v.contatoNome"></label><label class="campo">Telefone<input v-model="ed.v.contatoTel" inputmode="tel"></label></div>
        <div class="es5-3"><label class="campo">Plano de saúde<input v-model="ed.v.planoNome"></label><label class="campo">Nº da carteirinha<input v-model="ed.v.planoNumero"></label></div></template>
      <template v-else-if="ed.tipo === 'priv'">
        <label class="campo">Remédios contínuos<textarea v-model="ed.v.remedios" rows="2"></textarea></label><label class="campo">Condições / diagnósticos<textarea v-model="ed.v.condicoes" rows="2"></textarea></label>
        <label class="campo">Cirurgias<textarea v-model="ed.v.cirurgias" rows="2"></textarea></label><label class="campo">Médicos (nome, especialidade, contato)<textarea v-model="ed.v.medicos" rows="3"></textarea></label></template>
      <template v-else-if="ed.tipo === 'consulta'">
        <div class="es5-3"><label class="campo">Data<input v-model="ed.v.data" type="date"></label><label class="campo">Hora<input v-model="ed.v.hora" type="time"></label></div>
        <div class="es5-3"><label class="campo">Especialidade<input v-model="ed.v.especialidade" placeholder="Dentista"></label><label class="campo">Médico(a)<input v-model="ed.v.medico"></label></div>
        <label class="campo">Preparo / levar<input v-model="ed.v.preparo" placeholder="Ex.: jejum de 8 h, levar raio-X"></label>
        <label v-if="missoes.length" class="campo">Faz parte de uma missão<select v-model="ed.v.missaoId"><option value="">—</option><option v-for="m in missoes" :key="m.id" :value="m.id">{{ m.ico }} {{ m.nome }}</option></select></label>
        <label class="campo">Anotações (o que o médico disse)<textarea v-model="ed.v.nota" rows="2"></textarea></label>
        <label class="campo campo-check"><input v-model="ed.v.feita" type="checkbox"> Consulta feita</label></template>
      <template v-else-if="ed.tipo === 'sintoma'">
        <label class="campo">Sintoma<input v-model="ed.v.nome" placeholder="Ex.: dor de cabeça"></label>
        <div class="es5-3"><label class="campo">Data<input v-model="ed.v.data" type="date"></label><label class="campo">Hora<input v-model="ed.v.hora" type="time"></label>
          <label class="campo">Intensidade<select v-model="ed.v.intensidade"><option value="leve">Leve</option><option value="media">Média</option><option value="forte">Forte</option></select></label></div>
        <label class="campo">Observações<input v-model="ed.v.obs"></label></template>
      <template v-else>
        <label class="campo">Exame<input v-model="ed.v.nome"></label>
        <div class="es5-3"><label class="campo">Data<input v-model="ed.v.data" type="date"></label><label class="campo">Situação<select v-model="ed.v.status"><option value="pendente">Pendente</option><option value="feito">Feito</option></select></label></div>
        <label class="campo">Resultado (resumo)<input v-model="ed.v.resultado"></label><label class="campo">Link do arquivo (Drive)<input v-model="ed.v.link" type="url" placeholder="https://"></label>
        <a v-if="ed.v.link" class="fc-link" :href="ed.v.link" target="_blank" rel="noopener noreferrer">abrir arquivo ›</a></template>
      <div class="acoes"><button v-if="ed.v.id && !['sos','priv'].includes(ed.tipo)" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.tipo = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
