// Lua: abas Saúde, Rotina e Vet.
import { ref, reactive, computed, inject, onMounted, onUnmounted, watch } from '../../lib/vue.esm-browser.prod.js';
import { fmtNum, lerNumero } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as L from '../servicos/lua-servico.js';
import { hojeStr, somaDias, difDias } from '../servicos/rotina-servico.js';

const fd = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '';
const fda = (s) => s ? fd(s) + '/' + s.slice(2, 4) : '';
const fR = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (t) => { const v = lerNumero(String(t ?? '').trim() || '0'); return v >= 0 ? v : NaN; };
const usarFab = (fn) => { const h = (e) => fn(e.detail); onMounted(() => window.addEventListener('lua-fab', h)); onUnmounted(() => window.removeEventListener('lua-fab', h)); };

// toque num card de "Próximos cuidados": vai para a seção dele e abre o registro (quem consome é a aba de destino)
export function irCuidado(p, irAba) {
  const banho = p.cat === 'banho';
  sessionStorage.setItem('luaAbrir', p.id); sessionStorage.setItem(banho ? 'luaRotSec' : 'luaSaudeSec', banho ? 'banho' : 'prev');
  irAba(banho ? 'rotina' : 'saude');
}
function abrirPedido(lista, abrir) {
  watch(lista, (l) => { const p = l.find((x) => x.id === sessionStorage.getItem('luaAbrir')); if (p) { sessionStorage.removeItem('luaAbrir'); abrir(p); } }, { immediate: true });
}
// ---------------- SAÚDE ----------------
export const LuaSaude = {
  components: { Modal },
  setup() {
    const { D, perfil, oferecerFinancas, regs, irAba } = inject('lua');
    const sec = ref(sessionStorage.getItem('luaSaudeSec') || 'prev');
    const irSec = (k) => { sec.value = k; sessionStorage.setItem('luaSaudeSec', k); };
    // planos (vacinas/preventivos/banho/tártaro)
    const pl = reactive({ aberto: false, id: null, cat: 'vacina', nome: '', intervalo: '365', proxima: hojeStr(), obs: '' });
    const abrirPlano = (p, cat = 'vacina') => Object.assign(pl, { aberto: true, id: p?.id || null, cat: p?.cat || cat, nome: p?.nome || '', intervalo: String(p?.intervaloDias ?? (cat === 'antipulgas' ? 30 : cat === 'vermifugo' ? 90 : 365)), proxima: p?.proxima || hojeStr(), obs: p?.obs || '' });
    async function salvarPlano() { if (!pl.nome.trim()) return avisar('Informe o nome'); await L.salvarPlano({ id: pl.id || undefined, cat: pl.cat, nome: pl.nome.trim(), intervaloDias: parseInt(pl.intervalo, 10) || 0, proxima: pl.proxima || null, obs: pl.obs.trim(), ativo: true }); pl.aberto = false; avisar('Salvo'); }
    async function excluirPlano() { if (await confirmar({ titulo: 'Excluir', texto: `Excluir “${pl.nome}”? O histórico de aplicações continua.`, ok: 'Excluir', perigo: true })) { await L.excluirPlano(pl.id); pl.aberto = false; } }
    const sug = reactive({ aberto: false, lista: [] });
    const abrirSug = () => { const ex = new Set(D.value.planos.map((p) => p.nome.toLowerCase())); sug.lista = L.SUG_PLANOS.map(([cat, nome, int]) => ({ cat, nome, int, on: !ex.has(nome.toLowerCase()), existe: ex.has(nome.toLowerCase()), proxima: hojeStr() })); sug.aberto = true; };
    async function aplicarSug() { const l = sug.lista.filter((x) => x.on && !x.existe); for (const x of l) await L.salvarPlano({ cat: x.cat, nome: x.nome, intervaloDias: x.int, proxima: x.proxima || null }); sug.aberto = false; avisar(`${l.length} item(ns) criado(s)`); }
    // aplicar
    const ap = reactive({ aberto: false, plano: null, data: hojeStr(), vetId: '', lote: '', valor: '', obs: '' });
    const abrirAp = (p) => Object.assign(ap, { aberto: true, plano: p, data: hojeStr(), vetId: '', lote: '', valor: '', obs: '' });
    abrirPedido(computed(() => D.value.planos.filter((p) => p.cat !== 'banho')), abrirAp);
    const tocarCrono = (id) => { const p = D.value.planos.find((x) => x.id === id); if (!p) return; if (p.cat === 'banho') return irCuidado(p, irAba); irSec('prev'); abrirAp(p); };
    async function salvarAp() {
      const valor = num(ap.valor); if (Number.isNaN(valor)) return avisar('Valor inválido');
      const id = await L.aplicar(ap.plano, { data: ap.data, vetId: ap.vetId || null, lote: ap.lote.trim(), valor, obs: ap.obs.trim() });
      ap.aberto = false; avisar(ap.plano.intervaloDias ? `Feito · próxima em ${fda(somaDias(ap.data, ap.plano.intervaloDias))}` : 'Feito');
      if (valor > 0) await oferecerFinancas({ id, tipo: 'aplicacao', planoId: ap.plano.id, cat: ap.plano.cat, nome: ap.plano.nome, data: ap.data, valor, proxAntes: ap.plano.proxima }, `${ap.plano.nome} (Lua)`, ap.plano.cat === 'banho' ? 'lua--3' : ap.plano.cat === 'vermifugo' || ap.plano.cat === 'antipulgas' ? 'lua--1' : 'lua--2');
    }
    const historico = (p) => D.value.aplicacoes.filter((a) => a.planoId === p.id).slice(0, 3);
    const prevPlanos = computed(() => D.value.planos.filter((p) => p.cat !== 'remedio' && p.cat !== 'banho').sort((a, b) => (a.proxima || '9999').localeCompare(b.proxima || '9999')));
    // remédios / tratamentos
    const tr = reactive({ aberto: false, id: null, nome: '', dose: '', horarios: '', inicio: hojeStr(), fim: '', motivo: '' });
    const abrirTr = (p) => Object.assign(tr, { aberto: true, id: p?.id || null, nome: p?.nome || '', dose: p?.dose || '', horarios: (p?.horarios || []).join(', '), inicio: p?.inicio || hojeStr(), fim: p?.fim || '', motivo: p?.motivo || '' });
    async function salvarTr() {
      const hs = tr.horarios.split(/[,;\s]+/).filter((x) => /^\d{1,2}:\d{2}$/.test(x)).map((x) => x.padStart(5, '0')).sort();
      if (!tr.nome.trim() || !hs.length) return avisar('Informe o remédio e ao menos um horário');
      if (tr.fim && tr.fim < tr.inicio) return avisar('Fim antes do início');
      await L.salvarPlano({ id: tr.id || undefined, cat: 'remedio', nome: tr.nome.trim(), dose: tr.dose.trim(), horarios: hs, inicio: tr.inicio, fim: tr.fim || null, motivo: tr.motivo.trim(), ativo: true });
      tr.aberto = false; avisar('Tratamento salvo · as doses aparecem no Hoje e no To-Do');
    }
    async function encerrarTr() { if (await confirmar({ titulo: 'Encerrar tratamento', texto: `Encerrar “${tr.nome}” hoje?`, ok: 'Encerrar' })) { const p0 = D.value.planos.find((p) => p.id === tr.id); await L.salvarPlano({ ...p0, fim: somaDias(hojeStr(), -1) }); tr.aberto = false; } }
    const dosesDe = (p) => { const regs = D.value.dosesHoje.filter((r) => r.planoId === p.id); return (p.horarios || []).map((h) => ({ h, ok: regs.some((r) => r.hora === h) })); };
    const adesao = (p) => { const ini = p.inicio > somaDias(hojeStr(), -6) ? p.inicio : somaDias(hojeStr(), -6); const dias = Math.max(1, difDias(hojeStr(), ini) + 1); const total = dias * (p.horarios || []).length; return total ? Math.min(100, Math.round(L_doses(p, ini) / total * 100)) : 0; };
    const L_doses = (p, ini) => (regs.value || []).filter((r) => !r.excluido && r.tipo === 'dose' && r.planoId === p.id && r.data >= ini).length;
    // peso, sintomas, exames, escovação
    const ps = reactive({ aberto: false, data: hojeStr(), kg: '' });
    async function salvarPeso() { const kg = num(ps.kg); if (!(kg > 0)) return avisar('Informe o peso'); await L.salvarReg({ tipo: 'peso', data: ps.data, kg }); ps.aberto = false; }
    const pesoGraf = computed(() => {
      const l = D.value.pesos.slice(0, 12).reverse(); if (l.length < 2) return null;
      const vs = l.map((p) => p.kg), mn = Math.min(...vs, perfil.value.pesoMin || Infinity) - 0.5, mx = Math.max(...vs, perfil.value.pesoMax || 0) + 0.5;
      const y = (v) => (90 - (v - mn) / (mx - mn) * 80).toFixed(1);
      return { pts: l.map((p, i) => ({ x: (10 + i * (310 / (l.length - 1))).toFixed(1), y: y(p.kg), p })), faixa: perfil.value.pesoMin && perfil.value.pesoMax ? { y1: y(perfil.value.pesoMax), y2: y(perfil.value.pesoMin) } : null };
    });
    const sn = reactive({ aberto: false, id: null, data: hojeStr(), desc: '', intens: 'leve', obs: '' });
    const abrirSn = (s) => Object.assign(sn, { aberto: true, id: s?.id || null, data: s?.data || hojeStr(), desc: s?.desc || '', intens: s?.intens || 'leve', obs: s?.obs || '' });
    async function salvarSn() { if (!sn.desc.trim()) return avisar('Descreva o sintoma'); await L.salvarReg({ id: sn.id || undefined, tipo: 'sintoma', data: sn.data, desc: sn.desc.trim(), intens: sn.intens, obs: sn.obs.trim() }); sn.aberto = false; }
    const ex = reactive({ aberto: false, id: null, data: hojeStr(), nome: '', resultado: '', ref: '', valor: '', vetId: '' });
    const abrirEx = (e) => Object.assign(ex, { aberto: true, id: e?.id || null, data: e?.data || hojeStr(), nome: e?.nome || '', resultado: e?.resultado || '', ref: e?.ref || '', valor: e?.valor ? String(e.valor).replace('.', ',') : '', vetId: e?.vetId || '' });
    async function salvarEx() {
      if (!ex.nome.trim()) return avisar('Informe o exame'); const valor = num(ex.valor); if (Number.isNaN(valor)) return avisar('Valor inválido');
      const reg = { id: ex.id || undefined, tipo: 'exame', data: ex.data, nome: ex.nome.trim(), resultado: ex.resultado.trim(), ref: ex.ref.trim(), valor, vetId: ex.vetId || null };
      const id = await L.salvarReg(reg); const novo = !ex.id; ex.aberto = false;
      if (novo && valor > 0) await oferecerFinancas({ ...reg, id }, `Exame ${reg.nome} (Lua)`, 'lua--2');
    }
    async function excluir(r, nome) { if (await confirmar({ titulo: 'Excluir', texto: `Excluir ${nome}?`, ok: 'Excluir', perigo: true })) { await L.excluirReg(r.id); sn.aberto = false; ex.aberto = false; } }
    const escovar = async () => { if (D.value.escov.some((e) => e.data === hojeStr())) return avisar('Já registrada hoje'); await L.salvarReg({ tipo: 'escovacao', data: hojeStr() }); avisar('Escovação registrada 🦷'); };
    const bucal = computed(() => { const e = D.value.escov; const d30 = e.filter((x) => x.data > somaDias(hojeStr(), -30)).length; let seq = 0; for (let d = e.some((x) => x.data === hojeStr()) ? hojeStr() : somaDias(hojeStr(), -1); e.some((x) => x.data === d); d = somaDias(d, -1)) seq++; return { d30, seq, ult: e[0]?.data || null }; });
    // Enfermaria da Farejadora (Fase 9): contagem regressiva dos próximos cuidados e doses dos últimos 7 dias
    const cronos = computed(() => D.value.prev.filter((p) => p.proxima).slice(0, 6).map((p) => ({ k: p.id, ic: L.CATS[p.cat]?.ic || '🐾', t: p.nome, d: p.proxima, dias: p.dias, sub: (L.CATS[p.cat]?.n || '') + (p.intervaloDias ? ' · a cada ' + (p.intervaloDias % 30 === 0 ? p.intervaloDias / 30 + ' mês(es)' : p.intervaloDias + ' dias') : '') })));
    const doses7 = computed(() => {
      const dias = Array.from({ length: 7 }, (_, i) => somaDias(hojeStr(), i - 6)), R = regs.value.filter((r) => !r.excluido && r.tipo === 'dose');
      return D.value.planos.filter((p) => p.cat === 'remedio' && p.ativo !== false && (p.horarios || []).length && (!p.fim || p.fim >= dias[0])).map((p) => ({ id: p.id, nome: p.nome + (p.dose ? ' ' + p.dose : ''), hs: p.horarios.join(' e '),
        dias: dias.map((d) => ((p.inicio && d < p.inicio) || (p.fim && d > p.fim) ? 'x' : p.horarios.every((h) => R.some((r) => r.planoId === p.id && r.data === d && r.hora === h)) ? 'ok' : d === hojeStr() ? 'hoje' : 'falta')) }));
    });
    const mesSemAtraso = computed(() => doses7.value.length && doses7.value.every((x) => !x.dias.includes('falta')) && !D.value.prev.some((p) => p.dias < 0));
    const menu = ref(false);
    usarFab((aba) => { if (aba === 'saude') menu.value = true; });
    const escolher = (k) => { menu.value = false; ({ prev: () => abrirPlano(null), trat: () => abrirTr(null), peso: () => { Object.assign(ps, { aberto: true, data: hojeStr(), kg: '' }); }, sint: () => abrirSn(null), exame: () => abrirEx(null) })[k](); };
    return { tocarCrono, D, perfil, sec, irSec, pl, abrirPlano, salvarPlano, excluirPlano, sug, abrirSug, aplicarSug, ap, abrirAp, salvarAp, historico, prevPlanos, tr, abrirTr, salvarTr, encerrarTr, dosesDe, adesao,
      cronos, doses7, mesSemAtraso, ps, salvarPeso, pesoGraf, sn, abrirSn, salvarSn, ex, abrirEx, salvarEx, excluir, escovar, bucal, menu, escolher, CATS: L.CATS, fd, fda, fR, fmtNum };
  },
  template: `
  <div class="lua-s pilha">
    <section v-if="cronos.length" class="lua-pag"><h3 class="lua-tit">Próximos cuidados</h3>
      <div class="lfz-cronos"><button type="button" v-for="x in cronos" :key="x.k" @click="tocarCrono(x.k)" class="lfz-crono" :class="{ perto: x.dias <= 14 && x.dias >= 0, atras: x.dias < 0 }"><div class="lua-tit-l"><b>{{ x.ic }} {{ x.t }}</b><b class="num">{{ x.dias < 0 ? 'atrasado' : x.dias === 0 ? 'hoje' : x.dias + ' d' }}</b></div><small>{{ x.sub }} · {{ fd(x.d) }}</small><span class="lfz-bar"><i :style="{ width: Math.max(4, 100 - Math.min(100, Math.max(0, x.dias) / 60 * 100)) + '%' }"></i></span></button></div>
    </section>
    <section v-if="doses7.length" class="lua-pag"><h3 class="lua-tit">Remédios contínuos · últimos 7 dias</h3>
      <div v-for="x in doses7" :key="x.id" class="lfz-dose"><span><b>{{ x.nome }}</b><small>{{ x.hs }}</small></span><span class="lfz-dots"><i v-for="(d, i) in x.dias" :key="i" :class="d" :title="d === 'ok' ? 'todas as doses' : d === 'falta' ? 'faltou dose' : ''"></i></span></div>
      <small :class="mesSemAtraso ? 'lfz-ok' : 'suave'">{{ mesSemAtraso ? 'Sem atraso na semana: a caminho do Guardião da Lua' : 'Um mês inteiro sem atraso rende o troféu Guardião da Lua' }}</small>
    </section>
    <div class="lua-chips"><button v-for="[k, n] in [['prev','Vacinas e preventivos'],['trat','Remédios'],['peso','Peso'],['sint','Sintomas'],['exame','Exames'],['bucal','Bucal']]" :key="k" :class="{ on: sec===k }" @click="irSec(k)">{{ n }}</button></div>

    <template v-if="sec==='prev'">
      <button v-if="!prevPlanos.length" class="lua-sug" @click="abrirSug">✨ Adicionar vacinas e preventivos sugeridos<small>V10, raiva, gripe, giárdia, vermífugo, antipulgas, check-up · você edita antes</small></button>
      <section v-for="p in prevPlanos" :key="p.id" class="lua-pag lua-plano" :class="{ atras: p.proxima && p.proxima < fdHoje(), perto: p.proxima && !(p.proxima < fdHoje()) }">
        <div class="lua-plano-cab"><button class="lua-plano-t" @click="abrirPlano(p)"><span>{{ CATS[p.cat]?.ic }}</span><b>{{ p.nome }}</b><small>{{ CATS[p.cat]?.n }} · {{ p.intervaloDias ? 'a cada ' + (p.intervaloDias % 30 === 0 ? p.intervaloDias / 30 + ' mês(es)' : p.intervaloDias + ' dias') : 'dose única' }}</small></button><button class="lua-btn-p" @click="abrirAp(p)">✓ aplicar</button></div>
        <div class="lua-l"><span>Próxima</span><i></i><b>{{ p.proxima ? fda(p.proxima) : '—' }}</b></div>
        <small v-for="a in historico(p)" :key="a.id" class="suave lua-hist">✓ {{ fda(a.data) }}{{ a.lote ? ' · lote ' + a.lote : '' }}{{ a.vetId && D.vetPor[a.vetId] ? ' · ' + D.vetPor[a.vetId].nome : '' }}{{ a.valor ? ' · ' + fR(a.valor) : '' }}</small>
      </section>
      <div class="lua-acoes"><button class="lua-btn-p" @click="abrirPlano(null)">+ vacina ou preventivo</button><button v-if="prevPlanos.length" class="lua-btn-p" @click="abrirSug">✨ sugeridos</button></div>
    </template>

    <template v-else-if="sec==='trat'">
      <p v-if="!D.trat.length" class="vazio">Nenhum tratamento ativo. Toque em + para cadastrar (dose, horários, início e fim).</p>
      <section v-for="p in D.trat" :key="p.id" class="lua-pag">
        <div class="lua-plano-cab"><button class="lua-plano-t" @click="abrirTr(p)"><span>💊</span><b>{{ p.nome }}</b><small>{{ p.dose || 'sem dose' }} · {{ p.fim ? 'até ' + fda(p.fim) : 'contínuo' }}{{ p.motivo ? ' · ' + p.motivo : '' }}</small></button></div>
        <div class="lua-doses"><span v-for="d in dosesDe(p)" :key="d.h" :class="{ ok: d.ok }">{{ d.ok ? '✓' : '○' }} {{ d.h }}</span></div>
        <small class="suave">Adesão nos últimos 7 dias: {{ adesao(p) }}% · marque as doses no Hoje ou no To-Do</small>
      </section>
      <button class="lua-btn-p" @click="abrirTr(null)">+ tratamento</button>
      <section v-if="D.tratEnc.length" class="lua-pag"><h3 class="lua-tit">Encerrados</h3><button v-for="p in D.tratEnc" :key="p.id" class="lua-l lua-btn-l" @click="abrirTr(p)"><span>{{ p.nome }}</span><i></i><b>{{ fda(p.inicio) }} – {{ fda(p.fim) }}</b></button></section>
    </template>

    <template v-else-if="sec==='peso'">
      <section class="lua-pag">
        <div class="lua-tit-l"><h3 class="lua-tit">Peso {{ D.pesoAtual != null ? '· ' + fmtNum(D.pesoAtual) + ' kg' : '' }}</h3><button class="lua-btn-p" @click="ps.aberto=true; ps.data=new Date().toLocaleDateString('sv-SE'); ps.kg=''">+ pesar</button></div>
        <svg v-if="pesoGraf" class="lua-graf" viewBox="0 0 330 100" role="img" aria-label="Evolução do peso">
          <rect v-if="pesoGraf.faixa" x="0" :y="pesoGraf.faixa.y1" width="330" :height="pesoGraf.faixa.y2 - pesoGraf.faixa.y1" fill="#FFFFFF" opacity=".07"/>
          <polyline :points="pesoGraf.pts.map((p) => p.x + ',' + p.y).join(' ')" fill="none" stroke="#FFFFFF" stroke-width="2"/>
          <g v-for="p in pesoGraf.pts" :key="p.p.id"><circle :cx="p.x" :cy="p.y" r="3.5" fill="#FFFFFF"/><circle :cx="p.x" :cy="p.y" r="12" class="hit" :data-tip="fda(p.p.data) + ': ' + fmtNum(p.p.kg) + ' kg'"/></g>
        </svg>
        <small v-if="perfil.pesoMin && perfil.pesoMax" class="suave">Faixa ideal (área clara): {{ fmtNum(perfil.pesoMin) }}–{{ fmtNum(perfil.pesoMax) }} kg</small>
        <div v-for="p in D.pesos.slice(0, 8)" :key="p.id" class="lua-l"><span>{{ fda(p.data) }}</span><i></i><b>{{ fmtNum(p.kg) }} kg</b></div>
        <p v-if="!D.pesos.length" class="suave pequeno">Nenhuma pesagem ainda.</p>
      </section>
    </template>

    <template v-else-if="sec==='sint'">
      <section class="lua-pag"><div class="lua-tit-l"><h3 class="lua-tit">Diário de sintomas</h3><button class="lua-btn-p" @click="abrirSn(null)">+ sintoma</button></div>
        <p v-if="!D.sintomas.length" class="suave pequeno">Registre vômito, diarreia, coceira, falta de apetite… com data. Ajuda o veterinário a entender “desde quando”.</p>
        <button v-for="s in D.sintomas.slice(0, 30)" :key="s.id" class="lua-l lua-btn-l" @click="abrirSn(s)"><span><b class="lua-int" :class="s.intens">●</b> {{ s.desc }}</span><i></i><b>{{ fda(s.data) }}</b></button></section>
    </template>

    <template v-else-if="sec==='exame'">
      <section class="lua-pag"><div class="lua-tit-l"><h3 class="lua-tit">Exames</h3><button class="lua-btn-p" @click="abrirEx(null)">+ exame</button></div>
        <p v-if="!D.exames.length" class="suave pequeno">Hemograma, bioquímico, raio-x, ultrassom… com resultado resumido. Dica: cadastre “Check-up anual” em Vacinas e preventivos para ser lembrado.</p>
        <button v-for="e in D.exames" :key="e.id" class="lua-ex" @click="abrirEx(e)"><span class="lua-ex-t"><b>{{ e.nome }}</b><small>{{ fda(e.data) }}{{ e.vetId && D.vetPor[e.vetId] ? ' · ' + D.vetPor[e.vetId].nome : '' }}</small></span><span class="lua-ex-r">{{ e.resultado || '—' }}<small v-if="e.ref">ref. {{ e.ref }}</small></span></button></section>
    </template>

    <template v-else>
      <section class="lua-pag">
        <div class="lua-tit-l"><h3 class="lua-tit">Escovação</h3><button class="lua-btn-p" @click="escovar">🦷 escovei hoje</button></div>
        <div class="lua-l"><span>Sequência</span><i></i><b>{{ bucal.seq }} dia(s)</b></div>
        <div class="lua-l"><span>Últimos 30 dias</span><i></i><b>{{ bucal.d30 }} vez(es)</b></div>
        <div class="lua-l"><span>Última</span><i></i><b>{{ bucal.ult ? fda(bucal.ult) : '—' }}</b></div>
        <p class="dica ajuda">A limpeza de tártaro no veterinário entra em Vacinas e preventivos (tipo “Limpeza de tártaro”).</p>
      </section>
    </template>

    <Modal v-if="menu" titulo="Registrar" @fechar="menu=false">
      <div class="lua-menu"><button @click="escolher('prev')">💉 Vacina ou preventivo</button><button @click="escolher('trat')">💊 Tratamento</button><button @click="escolher('peso')">⚖️ Peso</button><button @click="escolher('sint')">🤒 Sintoma</button><button @click="escolher('exame')">🧪 Exame</button></div>
    </Modal>
    <Modal v-if="pl.aberto" :titulo="pl.id ? 'Editar' : 'Novo preventivo'" @fechar="pl.aberto=false">
      <label class="campo">Tipo <select v-model="pl.cat"><option value="vacina">💉 Vacina</option><option value="vermifugo">🪱 Vermífugo</option><option value="antipulgas">🐜 Antipulgas/carrapato</option><option value="checkup">🩺 Check-up</option><option value="bucal">🦷 Limpeza de tártaro</option><option value="banho">🛁 Banho e tosa</option></select></label>
      <label class="campo">Nome <input v-model="pl.nome" placeholder="Ex.: V10, Bravecto, Simparic" autofocus></label>
      <div class="grade-2"><label class="campo">Repetir a cada (dias, 0 = única) <input v-model="pl.intervalo" inputmode="numeric"></label><label class="campo">Próxima dose <input type="date" v-model="pl.proxima"></label></div>
      <label class="campo">Observação <input v-model="pl.obs"></label>
      <div class="acoes"><button v-if="pl.id" class="btn perigo" @click="excluirPlano">Excluir</button><span class="espaco"></span><button class="btn" @click="pl.aberto=false">Cancelar</button><button class="btn primario" @click="salvarPlano">Salvar</button></div>
    </Modal>
    <Modal v-if="sug.aberto" titulo="Preventivos sugeridos" @fechar="sug.aberto=false">
      <p class="dica ajuda">Desmarque o que não quer e ajuste a data da próxima dose (a da carteira de vacinação).</p>
      <div v-for="x in sug.lista" :key="x.nome" class="lua-sug-l" :class="{ off: !x.on }"><input type="checkbox" v-model="x.on" :disabled="x.existe"><span>{{ CATS[x.cat].ic }} {{ x.nome }}<small>{{ x.existe ? 'já cadastrado' : 'a cada ' + x.int + ' dias' }}</small></span><input v-if="!x.existe" type="date" v-model="x.proxima" :aria-label="'Próxima dose de ' + x.nome"></div>
      <div class="acoes"><button class="btn" @click="sug.aberto=false">Cancelar</button><button class="btn primario" @click="aplicarSug">Criar</button></div>
    </Modal>
    <Modal v-if="ap.aberto" :titulo="'Aplicar · ' + ap.plano.nome" @fechar="ap.aberto=false">
      <div class="lua-l"><span>Marcado para</span><i></i><b>{{ ap.plano.proxima ? fda(ap.plano.proxima) : '—' }}</b></div>
      <button class="lua-link" @click="ap.aberto=false; abrirPlano(ap.plano)">mudar a data marcada ›</button>
      <p class="dica">Já foi feito? Informe o dia e o valor.</p>
      <div class="grade-2"><label class="campo">Data <input type="date" v-model="ap.data"></label><label class="campo">Valor (R$, opcional) <input v-model="ap.valor" inputmode="decimal"></label></div>
      <div class="grade-2"><label class="campo">Veterinário <select v-model="ap.vetId"><option value="">—</option><option v-for="v in D.vets" :key="v.id" :value="v.id">{{ v.nome }}</option></select></label><label class="campo">Lote <input v-model="ap.lote"></label></div>
      <label class="campo">Observação <input v-model="ap.obs"></label>
      <p v-if="ap.plano.intervaloDias" class="dica">Próxima dose: {{ fda(new Date(new Date(ap.data + 'T12:00').getTime() + ap.plano.intervaloDias * 864e5).toLocaleDateString('sv-SE')) }}</p>
      <div class="acoes"><button class="btn" @click="ap.aberto=false">Cancelar</button><button class="btn primario" @click="salvarAp">Salvar</button></div>
    </Modal>
    <Modal v-if="tr.aberto" :titulo="tr.id ? 'Tratamento' : 'Novo tratamento'" @fechar="tr.aberto=false">
      <label class="campo">Remédio <input v-model="tr.nome" autofocus></label>
      <div class="grade-2"><label class="campo">Dose <input v-model="tr.dose" placeholder="Ex.: 1 comprimido, 5 gotas"></label><label class="campo">Horários <input v-model="tr.horarios" placeholder="08:00, 20:00"></label>
        <label class="campo">Início <input type="date" v-model="tr.inicio"></label><label class="campo">Fim (vazio = contínuo) <input type="date" v-model="tr.fim"></label></div>
      <label class="campo">Motivo <input v-model="tr.motivo" placeholder="Ex.: otite, pós-cirúrgico"></label>
      <div class="acoes"><button v-if="tr.id" class="btn" @click="encerrarTr">Encerrar</button><span class="espaco"></span><button class="btn" @click="tr.aberto=false">Cancelar</button><button class="btn primario" @click="salvarTr">Salvar</button></div>
    </Modal>
    <Modal v-if="ps.aberto" titulo="Pesagem" @fechar="ps.aberto=false">
      <div class="grade-2"><label class="campo">Data <input type="date" v-model="ps.data"></label><label class="campo">Peso (kg) <input v-model="ps.kg" inputmode="decimal" autofocus></label></div>
      <div class="acoes"><button class="btn" @click="ps.aberto=false">Cancelar</button><button class="btn primario" @click="salvarPeso">Salvar</button></div>
    </Modal>
    <Modal v-if="sn.aberto" :titulo="sn.id ? 'Sintoma' : 'Novo sintoma'" @fechar="sn.aberto=false">
      <label class="campo">O que aconteceu <input v-model="sn.desc" placeholder="Ex.: vomitou 2x, coçando a orelha" autofocus></label>
      <div class="grade-2"><label class="campo">Data <input type="date" v-model="sn.data"></label><label class="campo">Intensidade <select v-model="sn.intens"><option value="leve">Leve</option><option value="media">Média</option><option value="forte">Forte</option></select></label></div>
      <label class="campo">Observação <input v-model="sn.obs"></label>
      <div class="acoes"><button v-if="sn.id" class="btn perigo" @click="excluir(sn, 'este sintoma')">Excluir</button><span class="espaco"></span><button class="btn" @click="sn.aberto=false">Cancelar</button><button class="btn primario" @click="salvarSn">Salvar</button></div>
    </Modal>
    <Modal v-if="ex.aberto" :titulo="ex.id ? 'Exame' : 'Novo exame'" @fechar="ex.aberto=false">
      <div class="grade-2"><label class="campo">Exame <input v-model="ex.nome" placeholder="Hemograma, raio-x…" autofocus></label><label class="campo">Data <input type="date" v-model="ex.data"></label></div>
      <label class="campo">Resultado (resumo) <textarea v-model="ex.resultado" rows="2"></textarea></label>
      <div class="grade-2"><label class="campo">Referência <input v-model="ex.ref"></label><label class="campo">Valor (R$) <input v-model="ex.valor" inputmode="decimal"></label></div>
      <label class="campo">Veterinário <select v-model="ex.vetId"><option value="">—</option><option v-for="v in D.vets" :key="v.id" :value="v.id">{{ v.nome }}</option></select></label>
      <div class="acoes"><button v-if="ex.id" class="btn perigo" @click="excluir(ex, 'este exame')">Excluir</button><span class="espaco"></span><button class="btn" @click="ex.aberto=false">Cancelar</button><button class="btn primario" @click="salvarEx">Salvar</button></div>
    </Modal>
  </div>`,
  methods: { fdHoje: () => hojeStr() }
};

// ---------------- ROTINA (passeios, alimentação, banho) ----------------
export const LuaRotina = {
  components: { Modal },
  setup() {
    const { D, cfg, regs, oferecerFinancas } = inject('lua');
    const sec = ref(sessionStorage.getItem('luaRotSec') || 'passeios');
    const irSec = (k) => { sec.value = k; sessionStorage.setItem('luaRotSec', k); };
    const dias = computed(() => { const g = {}; for (const p of D.value.passeios.slice(0, 80)) (g[p.data] ||= []).push(p); return Object.entries(g).map(([d, ps]) => ({ d, ps: ps.sort((a, b) => (a.inicio || '').localeCompare(b.inicio || '')), min: ps.reduce((a, p) => a + (p.min || 0), 0) })); });
    const stats = computed(() => { const d30 = D.value.passeios.filter((p) => p.data > somaDias(hojeStr(), -30)); const diasMeta = new Set(); const porDia = {}; for (const p of d30) porDia[p.data] = (porDia[p.data] || 0) + 1; for (const [d, n] of Object.entries(porDia)) if (n >= L.metaPasseio(cfg.value, d).meta) diasMeta.add(d); const quem = {}; for (const p of d30) quem[p.quem || 'Eu'] = (quem[p.quem || 'Eu'] || 0) + 1; return { n: d30.length, min: d30.reduce((a, p) => a + (p.min || 0), 0), media: (() => { const c = d30.filter((p) => p.min > 0); return c.length ? Math.round(c.reduce((a, p) => a + p.min, 0) / c.length) : 0; })(), diasMeta: diasMeta.size, quem: Object.entries(quem).sort((a, b) => b[1] - a[1]) }; });
    async function excluirPasseio(p) { if (await confirmar({ titulo: 'Excluir passeio', texto: `Excluir o passeio de ${fd(p.data)} ${p.inicio || ''}? A marcação na Rotina também é ajustada.`, ok: 'Excluir', perigo: true })) { await L.excluirReg(p.id); await L.sincPasseiosRotina(p.data); } }
    // alimentação
    const trocas = computed(() => (regs.value || []).filter((r) => !r.excluido && r.tipo === 'racao').sort((a, b) => b.data.localeCompare(a.data)));
    const rc = reactive({ aberto: false, data: hojeStr(), nome: '', motivo: '' });
    async function salvarTroca() { if (!rc.nome.trim()) return avisar('Informe a ração'); await L.salvarReg({ tipo: 'racao', data: rc.data, nome: rc.nome.trim(), motivo: rc.motivo.trim() }); const c = JSON.parse(JSON.stringify(cfg.value)); c.refeicoes.racao = rc.nome.trim(); await L.salvarCfg(c); rc.aberto = false; avisar('Ração atualizada'); }
    const ref7 = computed(() => Array.from({ length: 7 }, (_, i) => { const d = somaDias(hojeStr(), i - 6); return { d, n: (regs.value || []).filter((r) => !r.excluido && r.tipo === 'refeicao' && r.data === d).length }; }));
    // banho
    const banhos = computed(() => D.value.planos.filter((p) => p.cat === 'banho'));
    const histBanho = computed(() => D.value.aplicacoes.filter((a) => a.cat === 'banho').slice(0, 10));
    const bn = reactive({ aberto: false, id: null, nome: 'Banho', intervalo: '15', proxima: hojeStr(), local: '' });
    const abrirBn = (p) => Object.assign(bn, { aberto: true, id: p?.id || null, nome: p?.nome || 'Banho', intervalo: String(p?.intervaloDias ?? 15), proxima: p?.proxima || hojeStr(), local: p?.obs || '' });
    async function salvarBn() { await L.salvarPlano({ id: bn.id || undefined, cat: 'banho', nome: bn.nome.trim() || 'Banho', intervaloDias: parseInt(bn.intervalo, 10) || 0, proxima: bn.proxima || null, obs: bn.local.trim(), ativo: true }); bn.aberto = false; }
    const fb = reactive({ aberto: false, plano: null, data: hojeStr(), valor: '' });
    const abrirFb = (p) => Object.assign(fb, { aberto: true, plano: p, data: hojeStr(), valor: '' });
    abrirPedido(banhos, abrirFb);
    async function feitoBanho() { const valor = num(fb.valor); if (Number.isNaN(valor)) return avisar('Valor inválido'); const id = await L.aplicar(fb.plano, { data: fb.data, valor }); fb.aberto = false; if (valor > 0) await oferecerFinancas({ id, tipo: 'aplicacao', planoId: fb.plano.id, cat: 'banho', nome: fb.plano.nome, data: fb.data, valor, proxAntes: fb.plano.proxima }, `${fb.plano.nome} (Lua)`, 'lua--3'); }
    return { D, cfg, sec, irSec, dias, stats, excluirPasseio, trocas, rc, salvarTroca, ref7, banhos, histBanho, bn, abrirBn, salvarBn, fb, abrirFb, feitoBanho, fd, fda, fR, fmtNum };
  },
  template: `
  <div class="lua-r pilha">
    <div class="lua-chips"><button v-for="[k, n] in [['passeios','Passeios'],['comida','Alimentação'],['banho','Banho e tosa']]" :key="k" :class="{ on: sec===k }" @click="irSec(k)">{{ n }}</button></div>
    <template v-if="sec==='passeios'">
      <section class="lua-pag"><h3 class="lua-tit">Últimos 30 dias</h3>
        <div class="lua-l"><span>Passeios</span><i></i><b>{{ stats.n }}</b></div><div class="lua-l"><span>Tempo total</span><i></i><b>{{ Math.floor(stats.min / 60) }}h{{ String(stats.min % 60).padStart(2, '0') }}</b></div>
        <div class="lua-l"><span>Duração média</span><i></i><b>{{ stats.media }} min</b></div><div class="lua-l"><span>Dias com a meta</span><i></i><b>{{ stats.diasMeta }}</b></div>
        <div v-if="stats.quem.length > 1" class="lua-l"><span>Quem levou</span><i></i><b>{{ stats.quem.map(([q, n]) => q + ' ' + n).join(' · ') }}</b></div></section>
      <p v-if="!dias.length" class="vazio com-lua">Nenhum passeio ainda. Use “Saí com a Lua” no Hoje.</p>
      <section v-for="g in dias" :key="g.d" class="lua-pag lua-dia">
        <div class="lua-tit-l"><h3 class="lua-tit">{{ fda(g.d) }}</h3><small class="suave">{{ g.ps.length }} passeio(s) · {{ g.min }} min</small></div>
        <div v-for="p in g.ps" :key="p.id" class="lua-ps"><span class="num">{{ p.inicio || '—' }}</span><span>{{ p.min ? p.min + ' min' : 'sem tempo' }} {{ p.xixi ? '💧' : '' }}{{ p.coco ? '💩' : '' }}<small v-if="p.quem && p.quem !== 'Eu'"> · {{ p.quem }}</small><small v-if="p.obs"> · {{ p.obs }}</small></span><button class="btn-x" aria-label="Excluir passeio" @click="excluirPasseio(p)">×</button></div>
      </section>
    </template>
    <template v-else-if="sec==='comida'">
      <section class="lua-pag"><div class="lua-tit-l"><h3 class="lua-tit">Ração atual</h3><button class="lua-btn-p" @click="rc.aberto=true; rc.nome=''; rc.motivo=''; rc.data=new Date().toLocaleDateString('sv-SE')">trocar</button></div>
        <div class="lua-l"><span>Ração</span><i></i><b>{{ cfg.refeicoes.racao || '—' }}</b></div>
        <div class="lua-l"><span>Por dia</span><i></i><b>{{ cfg.refeicoes.gDia ? fmtNum(cfg.refeicoes.gDia) + ' g' : '—' }}</b></div>
        <div class="lua-l"><span>Refeições</span><i></i><b>{{ (cfg.refeicoes.horarios || []).join(' · ') || '—' }}</b></div>
        <div class="lua-sem lua-sem-r"><div v-for="x in ref7" :key="x.d" class="lua-sem-c" :data-tip="fd(x.d) + ': ' + x.n + '/' + (cfg.refeicoes.horarios || []).length + ' refeições'"><i :class="{ ok: x.n >= (cfg.refeicoes.horarios || []).length && x.n > 0 }" :style="{ height: Math.max(6, x.n / Math.max(1, (cfg.refeicoes.horarios || []).length) * 100) + '%' }"></i><small>{{ fd(x.d).slice(0, 2) }}</small></div></div>
        <p class="dica ajuda">Horários, ração e gramas: ajustes da Lua. O estoque da ração (quando acaba) fica em Compras, item da categoria Pet.</p></section>
      <section v-if="trocas.length" class="lua-pag"><h3 class="lua-tit">Trocas de ração</h3><div v-for="t in trocas" :key="t.id" class="lua-l"><span>{{ t.nome }}<small v-if="t.motivo" class="suave"> · {{ t.motivo }}</small></span><i></i><b>{{ fda(t.data) }}</b></div></section>
    </template>
    <template v-else>
      <section v-for="p in banhos" :key="p.id" class="lua-pag">
        <div class="lua-plano-cab"><button class="lua-plano-t" @click="abrirBn(p)"><span>🛁</span><b>{{ p.nome }}</b><small>a cada {{ p.intervaloDias }} dias{{ p.obs ? ' · ' + p.obs : '' }}</small></button><button class="lua-btn-p" @click="abrirFb(p)">✓ feito</button></div>
        <div class="lua-l"><span>Próximo</span><i></i><b>{{ p.proxima ? fda(p.proxima) : '—' }}</b></div>
      </section>
      <button class="lua-btn-p" @click="abrirBn(null)">+ agenda de banho/tosa</button>
      <section v-if="histBanho.length" class="lua-pag"><h3 class="lua-tit">Histórico</h3><div v-for="a in histBanho" :key="a.id" class="lua-l"><span>{{ a.nome }}</span><i></i><b>{{ fda(a.data) }}</b><small v-if="a.valor" class="suave">{{ fR(a.valor) }}</small></div></section>
    </template>
    <Modal v-if="rc.aberto" titulo="Trocar ração" @fechar="rc.aberto=false">
      <label class="campo">Nova ração <input v-model="rc.nome" autofocus></label>
      <div class="grade-2"><label class="campo">Desde <input type="date" v-model="rc.data"></label><label class="campo">Motivo <input v-model="rc.motivo" placeholder="Ex.: indicação do vet"></label></div>
      <div class="acoes"><button class="btn" @click="rc.aberto=false">Cancelar</button><button class="btn primario" @click="salvarTroca">Salvar</button></div>
    </Modal>
    <Modal v-if="bn.aberto" :titulo="bn.id ? 'Banho e tosa' : 'Nova agenda de banho'" @fechar="bn.aberto=false">
      <label class="campo">Nome <input v-model="bn.nome" placeholder="Banho, Banho e tosa"></label>
      <div class="grade-2"><label class="campo">A cada (dias) <input v-model="bn.intervalo" inputmode="numeric"></label><label class="campo">Próximo <input type="date" v-model="bn.proxima"></label></div>
      <label class="campo">Pet shop <input v-model="bn.local"></label>
      <div class="acoes"><button class="btn" @click="bn.aberto=false">Cancelar</button><button class="btn primario" @click="salvarBn">Salvar</button></div>
    </Modal>
    <Modal v-if="fb.aberto" :titulo="fb.plano.nome + ' feito'" @fechar="fb.aberto=false">
      <div class="lua-l"><span>Marcado para</span><i></i><b>{{ fb.plano.proxima ? fda(fb.plano.proxima) : '—' }}</b></div>
      <button class="lua-link" @click="fb.aberto=false; abrirBn(fb.plano)">mudar a data marcada ›</button>
      <p class="dica">Já foi feito? Informe o dia e o valor.</p>
      <div class="grade-2"><label class="campo">Data <input type="date" v-model="fb.data"></label><label class="campo">Valor (R$) <input v-model="fb.valor" inputmode="decimal"></label></div>
      <div class="acoes"><button class="btn" @click="fb.aberto=false">Cancelar</button><button class="btn primario" @click="feitoBanho">Salvar</button></div>
    </Modal>
  </div>`
};

// ---------------- VET (veterinários, consultas, gastos) ----------------
export const LuaVet = {
  components: { Modal },
  setup() {
    const { D, oferecerFinancas } = inject('lua');
    const sec = ref(sessionStorage.getItem('luaVetSec') || 'consultas');
    const irSec = (k) => { sec.value = k; sessionStorage.setItem('luaVetSec', k); };
    const vt = reactive({ aberto: false, id: null, nome: '', clinica: '', tel: '', endereco: '', esp: '', obs: '' });
    const abrirVet = (v) => Object.assign(vt, { aberto: true, id: v?.id || null, nome: v?.nome || '', clinica: v?.clinica || '', tel: v?.tel || '', endereco: v?.endereco || '', esp: v?.esp || '', obs: v?.obs || '' });
    async function salvarVet() { if (!vt.nome.trim()) return avisar('Informe o nome'); await L.salvarVet({ id: vt.id || undefined, nome: vt.nome.trim(), clinica: vt.clinica.trim(), tel: vt.tel.trim(), endereco: vt.endereco.trim(), esp: vt.esp.trim(), obs: vt.obs.trim() }); vt.aberto = false; }
    async function excluirVet() { if (await confirmar({ titulo: 'Excluir veterinário', texto: `Excluir “${vt.nome}”? Consultas antigas continuam.`, ok: 'Excluir', perigo: true })) { await L.excluirVet(vt.id); vt.aberto = false; } }
    const cs = reactive({ aberto: false, id: null, data: hojeStr(), vetId: '', motivo: '', diagnostico: '', receita: '', retorno: '', valor: '' });
    const abrirCs = (c) => Object.assign(cs, { aberto: true, id: c?.id || null, data: c?.data || hojeStr(), vetId: c?.vetId || D.value.vets[0]?.id || '', motivo: c?.motivo || '', diagnostico: c?.diagnostico || '', receita: c?.receita || '', retorno: c?.retorno || '', valor: c?.valor ? String(c.valor).replace('.', ',') : '' });
    async function salvarCs() {
      if (!cs.motivo.trim()) return avisar('Informe o motivo'); const valor = num(cs.valor); if (Number.isNaN(valor)) return avisar('Valor inválido');
      const reg = { id: cs.id || undefined, tipo: 'consulta', data: cs.data, vetId: cs.vetId || null, motivo: cs.motivo.trim(), diagnostico: cs.diagnostico.trim(), receita: cs.receita.trim(), retorno: cs.retorno || null, valor };
      const novo = !cs.id, id = await L.salvarReg(reg); cs.aberto = false;
      if (novo && valor > 0) await oferecerFinancas({ ...reg, id }, `Consulta ${reg.motivo} (Lua)`, 'lua--2');
    }
    async function excluirCs() { if (await confirmar({ titulo: 'Excluir consulta', texto: 'Excluir esta consulta?', ok: 'Excluir', perigo: true })) { await L.excluirReg(cs.id); cs.aberto = false; } }
    // gastos: valores guardados na Lua por mês
    const mes = ref(hojeStr().slice(0, 7));
    const gastos = computed(() => D.value.custos.filter((r) => r.data.slice(0, 7) === mes.value).map((r) => ({ ...r, desc: r.tipo === 'consulta' ? 'Consulta: ' + (r.motivo || '') : r.tipo === 'exame' ? 'Exame: ' + r.nome : r.nome })));
    const totMes = computed(() => gastos.value.reduce((a, r) => a + r.valor, 0));
    const meses6 = computed(() => Array.from({ length: 6 }, (_, i) => { const d = new Date(+mes.value.slice(0, 4), +mes.value.slice(5, 7) - 6 + i, 1); const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; return { m, v: D.value.custos.filter((r) => r.data.slice(0, 7) === m).reduce((a, r) => a + r.valor, 0), rot: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') }; }));
    const mx6 = computed(() => Math.max(1, ...meses6.value.map((x) => x.v)));
    const pend = computed(() => D.value.custos.filter((r) => r.finPend && !r.lancado));
    const lancar = (r) => oferecerFinancas(r, r.tipo === 'consulta' ? `Consulta ${r.motivo} (Lua)` : `${r.nome} (Lua)`, r.cat === 'banho' ? 'lua--3' : 'lua--2');
    const addMes = (n) => { const d = new Date(+mes.value.slice(0, 4), +mes.value.slice(5, 7) - 1 + n, 1); mes.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
    const nomeMes = computed(() => { const t = new Date(+mes.value.slice(0, 4), +mes.value.slice(5, 7) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); });
    usarFab((aba) => { if (aba === 'vet') { if (sec.value === 'vets') abrirVet(null); else abrirCs(null); } });
    return { D, sec, irSec, vt, abrirVet, salvarVet, excluirVet, cs, abrirCs, salvarCs, excluirCs, gastos, totMes, meses6, mx6, pend, lancar, addMes, nomeMes, fd, fda, fR };
  },
  template: `
  <div class="lua-v pilha">
    <div class="lua-chips"><button v-for="[k, n] in [['consultas','Consultas'],['vets','Veterinários'],['gastos','Gastos']]" :key="k" :class="{ on: sec===k }" @click="irSec(k)">{{ n }}<b v-if="k==='gastos' && pend.length" class="lua-badge">{{ pend.length }}</b></button></div>
    <template v-if="sec==='consultas'">
      <p v-if="!D.consultas.length" class="vazio">Nenhuma consulta. Toque em + para registrar (motivo, diagnóstico, receita, retorno e valor).</p>
      <button v-for="c in D.consultas" :key="c.id" class="lua-pag lua-cs" @click="abrirCs(c)">
        <div class="lua-tit-l"><b>{{ c.motivo }}</b><small class="suave">{{ fda(c.data) }}</small></div>
        <small class="suave">{{ c.vetId && D.vetPor[c.vetId] ? D.vetPor[c.vetId].nome : 'sem veterinário' }}{{ c.valor ? ' · ' + fR(c.valor) : '' }}</small>
        <p v-if="c.diagnostico" class="lua-cs-p"><b>Diagnóstico:</b> {{ c.diagnostico }}</p><p v-if="c.receita" class="lua-cs-p"><b>Receita:</b> {{ c.receita }}</p>
        <small v-if="c.retorno" :class="c.retorno >= new Date().toLocaleDateString('sv-SE') ? 'lua-ret' : 'suave'">↻ retorno {{ fda(c.retorno) }}</small>
      </button>
    </template>
    <template v-else-if="sec==='vets'">
      <p v-if="!D.vets.length" class="vazio">Nenhum veterinário. Toque em + para cadastrar.</p>
      <section v-for="v in D.vets" :key="v.id" class="lua-pag lua-vt">
        <button class="lua-plano-t" @click="abrirVet(v)"><span>🩺</span><b>{{ v.nome }}</b><small>{{ [v.clinica, v.esp].filter(Boolean).join(' · ') }}</small></button>
        <div class="lua-vt-a"><a v-if="v.tel" class="lua-btn-p" :href="'tel:' + v.tel.replace(/[^+\\d]/g, '')">📞 {{ v.tel }}</a><a v-if="v.tel" class="lua-btn-p" :href="'https://wa.me/55' + v.tel.replace(/\\D/g, '').replace(/^55/, '')" target="_blank" rel="noopener">WhatsApp</a><a v-if="v.endereco" class="lua-btn-p" :href="'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v.endereco)" target="_blank" rel="noopener">📍 mapa</a></div>
      </section>
    </template>
    <template v-else>
      <div class="lua-mes"><button class="lua-seta" aria-label="Mês anterior" @click="addMes(-1)">‹</button><b>{{ nomeMes }}</b><button class="lua-seta" aria-label="Próximo mês" @click="addMes(1)">›</button></div>
      <section class="lua-pag"><div class="lua-tit-l"><h3 class="lua-tit">Gastos registrados na Lua</h3><b class="num">{{ fR(totMes) }}</b></div>
        <div class="lua-sem lua-sem-g"><div v-for="x in meses6" :key="x.m" class="lua-sem-c" :data-tip="x.rot + ': ' + fR(x.v)"><i :class="{ ok: x.m === meses6[5].m }" :style="{ height: Math.max(4, x.v / mx6 * 100) + '%' }"></i><small>{{ x.rot }}</small></div></div>
        <p v-if="!gastos.length" class="suave pequeno">Nenhum valor neste mês.</p>
        <div v-for="r in gastos" :key="r.id" class="lua-l"><span>{{ fd(r.data) }} · {{ r.desc }}</span><i></i><b>{{ fR(r.valor) }}</b><small :class="r.lancado ? 'lua-ok' : 'suave'">{{ r.lancado ? '✓ Finanças' : '' }}</small></div>
        <p class="dica ajuda">Consultas, exames, vacinas e banhos com valor. Ração comprada no mercado fica em Finanças (categoria Lua › Ração).</p></section>
      <section v-if="pend.length" class="lua-pag"><h3 class="lua-tit">Ainda não lançados em Finanças</h3>
        <div v-for="r in pend" :key="r.id" class="lua-l"><span>{{ fd(r.data) }} · {{ r.tipo === 'consulta' ? r.motivo : r.nome }}</span><i></i><b>{{ fR(r.valor) }}</b><button class="lua-btn-p" @click="lancar(r)">lançar</button></div></section>
    </template>
    <Modal v-if="vt.aberto" :titulo="vt.id ? 'Veterinário' : 'Novo veterinário'" @fechar="vt.aberto=false">
      <div class="grade-2"><label class="campo">Nome <input v-model="vt.nome" autofocus></label><label class="campo">Clínica <input v-model="vt.clinica"></label><label class="campo">Telefone <input v-model="vt.tel" inputmode="tel"></label><label class="campo">Especialidade <input v-model="vt.esp" placeholder="Clínico, dermato…"></label></div>
      <label class="campo">Endereço <input v-model="vt.endereco"></label><label class="campo">Observação <input v-model="vt.obs" placeholder="Horário, plantão 24h…"></label>
      <div class="acoes"><button v-if="vt.id" class="btn perigo" @click="excluirVet">Excluir</button><span class="espaco"></span><button class="btn" @click="vt.aberto=false">Cancelar</button><button class="btn primario" @click="salvarVet">Salvar</button></div>
    </Modal>
    <Modal v-if="cs.aberto" :titulo="cs.id ? 'Consulta' : 'Nova consulta'" @fechar="cs.aberto=false">
      <div class="grade-2"><label class="campo">Data <input type="date" v-model="cs.data"></label><label class="campo">Veterinário <select v-model="cs.vetId"><option value="">—</option><option v-for="v in D.vets" :key="v.id" :value="v.id">{{ v.nome }}</option></select></label></div>
      <label class="campo">Motivo <input v-model="cs.motivo" placeholder="Ex.: coceira, check-up" autofocus></label>
      <label class="campo">Diagnóstico <textarea v-model="cs.diagnostico" rows="2"></textarea></label><label class="campo">Receita / orientações <textarea v-model="cs.receita" rows="2"></textarea></label>
      <div class="grade-2"><label class="campo">Retorno <input type="date" v-model="cs.retorno"></label><label class="campo">Valor (R$) <input v-model="cs.valor" inputmode="decimal"></label></div>
      <p class="dica ajuda">Remédios receitados: cadastre em Saúde › Remédios para as doses aparecerem no Hoje e na Rotina.</p>
      <div class="acoes"><button v-if="cs.id" class="btn perigo" @click="excluirCs">Excluir</button><span class="espaco"></span><button class="btn" @click="cs.aberto=false">Cancelar</button><button class="btn primario" @click="salvarCs">Salvar</button></div>
    </Modal>
  </div>`
};
