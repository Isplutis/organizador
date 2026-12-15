// Trabalho (Fase 11 · "Oficina do Posto"): Hoje | Agenda | Quadro | Semana (v2.26.0: Agenda estilo Teams, check-ins no almoço e no encerramento, + Demanda; o Foco/Pomodoro saiu). Desde a v2.6.0, Começar/Encerrar o trabalho estão na Rotina (seg a sex).
// As 3 missões do dia são escolhidas no "Encerrar o dia" anterior e são as que valem XP. Pomodoro com tempos ajustáveis (os mesmos do estudo).
import { ref, reactive, computed, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as W from '../servicos/trabalho-servico.js';
import { estadoHabito } from '../servicos/detox-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import Agenda, { hhmm } from './trabalho-agenda.js';

const fd = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');
const hm = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}`;
const DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export default {
  components: { Modal, Agenda },
  setup() {
    const hoje = hojeStr();
    const tarefasDb = vivo(() => db.wTarefas.toArray(), []), planos = vivo(() => db.wPlanos.toArray(), []), horas = vivo(() => db.wHoras.toArray(), []);
    const revisoes = vivo(() => db.wRevisao.toArray(), []), metas = vivo(() => db.pMetas.toArray(), []);
    const habito = vivo(() => db.dHabitos.get('dh-celular-trabalho'), null), recaidas = vivo(() => db.dRecaidas.toArray(), []);
    const tarefas = computed(() => tarefasDb.value.filter((t) => !t.excluido));
    const aba = ref(((a) => (a === 'foco' || !a ? 'hoje' : a))(sessionStorage.getItem('trabAba')));
    const agenda = vivo(() => db.wAgenda.toArray(), []);
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('trabAba', k); window.scrollTo(0, 0); };

    // ---------- Hoje ----------
    const plano = computed(() => W.planoDe(planos.value, hoje));
    const mis = computed(() => W.missoesStatus(plano.value, tarefas.value));
    const valeXp = computed(() => W.valeXpPlano(plano.value));
    const podeTrocar = () => new Date().getHours() < 11;
    const atrasadas = computed(() => W.atrasadas(tarefas.value, hoje));
    const fazendo = computed(() => tarefas.value.filter((t) => t.status === 'fazendo' && !(plano.value?.ids || []).includes(t.id)));
    const caixa = computed(() => tarefas.value.filter((t) => t.status === 'caixa').sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || '')));
    const horasHoje = computed(() => W.horasPorTipo(horas.value, hoje, hoje));
    const totHoje = computed(() => Object.values(horasHoje.value).reduce((a, b) => a + b, 0));
    const detox = computed(() => (habito.value && !habito.value.excluido ? estadoHabito(habito.value, recaidas.value, hoje) : null));
    const planoAmanha = computed(() => W.planoDe(planos.value, W.proximoDiaUtil(hoje)));
    const definidoTxt = computed(() => { const p = plano.value; if (!p) return ''; const d = new Date(p.definidoEm); return (p.definidoDia === hoje ? 'escolhidas hoje' : 'escolhidas em ' + fd(p.definidoDia)) + ' às ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); });
    async function alternarFeita(t) { await W.moverTarefa(t, t.status === 'feito' ? 'afazer' : 'feito'); if (t.status !== 'feito') avisar('✓ ' + t.titulo); }

    // ---------- caixa de entrada ----------
    const cx = reactive({ aberto: false, txt: '' });
    async function salvarCx() { if (!cx.txt.trim()) return; await W.anotar(cx.txt); cx.txt = ''; cx.aberto = false; avisar('Na caixa de entrada: triar no fim do dia'); }
    const virarTarefa = (t) => editar({ ...t, status: 'afazer' });
    const virarRapido = (t) => W.moverTarefa(t, 'afazer'); // dentro do Encerrar o dia: sem abrir outro modal
    async function descartar(t) { await W.excluirTarefa(t.id); }

    // ---------- editar tarefa ----------
    const ed = reactive({ aberto: false, v: null });
    const nova = (status = 'afazer') => Object.assign(ed, { aberto: true, v: { titulo: '', status, prioridade: 'importante', prazo: '', tipo: 'analise', notas: '' } });
    const editar = (t) => Object.assign(ed, { aberto: true, v: JSON.parse(JSON.stringify(t)) });
    async function salvarEd() { if (!ed.v.titulo.trim()) return avisar('Dê um nome para a tarefa'); await W.salvarTarefa(ed.v); ed.aberto = false; }
    async function excluirEd() { if (!(await confirmar({ titulo: 'Excluir tarefa', texto: `Excluir “${ed.v.titulo}”?`, ok: 'Excluir', perigo: true }))) return; await W.excluirTarefa(ed.v.id); ed.aberto = false; }
    const prox = { afazer: 'fazendo', fazendo: 'feito', feito: 'afazer' };
    const mover = (t) => W.moverTarefa(t, prox[t.status] || 'afazer');
    // replanejar uma atrasada
    const rp = reactive({ aberto: false, t: null, prazo: '' });
    const abrirRp = (t) => Object.assign(rp, { aberto: true, t, prazo: W.proximoDiaUtil(hoje) });
    async function salvarRp() { if (!rp.prazo) return; await W.replanejar(rp.t, rp.prazo); rp.aberto = false; avisar('Replanejada para ' + fd(rp.prazo)); }

    // ---------- quadro ----------
    const filtro = ref('todas');
    const noFiltro = (t) => filtro.value === 'todas' || (filtro.value === 'urgentes' ? t.prioridade === 'urgente' : filtro.value === 'semana' ? t.prazo && t.prazo <= somaDias(hoje, 7) : !t.prazo);
    const ordem = (a, b) => (['urgente', 'importante', 'espera'].indexOf(a.prioridade) - ['urgente', 'importante', 'espera'].indexOf(b.prioridade)) || (a.prazo || '9').localeCompare(b.prazo || '9');
    const colunas = computed(() => Object.entries(W.STATUS).map(([k, n]) => ({ k, n, itens: tarefas.value.filter((t) => t.status === k && noFiltro(t) && (k !== 'feito' || (t.feitoEm || '') >= somaDias(hoje, -14))).sort(ordem) })));

    // ---------- encerrar o dia ----------
    const enc = reactive({ aberto: false, ids: [], ondeParei: '', paraHoje: false, nova: '' });
    const candidatas = computed(() => tarefas.value.filter((t) => t.status === 'afazer' || t.status === 'fazendo').sort(ordem));
    function abrirEnc(paraHoje = false) { const p = paraHoje ? plano.value : planoAmanha.value; Object.assign(enc, { aberto: true, paraHoje, ids: [...(p?.ids || [])].filter((id) => candidatas.value.some((t) => t.id === id)), ondeParei: p?.ondeParei || '', nova: '' }); }
    const marcarEnc = (t) => { const i = enc.ids.indexOf(t.id); if (i >= 0) enc.ids.splice(i, 1); else if (enc.ids.length < 3) enc.ids.push(t.id); else avisar('São 3 missões: desmarque uma'); };
    async function addNova() { const t = enc.nova.trim(); if (!t) return; const id = await W.salvarTarefa({ titulo: t, status: 'afazer', prioridade: 'importante', tipo: 'analise' }); if (enc.ids.length < 3) enc.ids.push(id); enc.nova = ''; }
    async function salvarEnc() {
      if (!enc.ids.length) return avisar('Escolha de 1 a 3 missões');
      const dia = await W.planejarAmanha({ ids: enc.ids, ondeParei: enc.ondeParei, paraHoje: enc.paraHoje }, hoje);
      enc.aberto = false; avisar(enc.paraHoje ? (W.valeXpPlano({ id: hoje, definidoDia: hoje, definidoEm: new Date().toISOString() }) ? 'Missões de hoje trocadas: continuam valendo XP' : 'Missões de hoje escolhidas (sem XP: depois das 11h)') : 'Missões de ' + DS[new Date(dia + 'T12:00').getDay()] + ' ' + fd(dia) + ' escolhidas 🌙');
    }

    // aviso das 18h30 (avisos-topo.js): abre o Encerrar o dia depois que as tarefas carregarem
    const pedirEnc = () => { let v; try { v = sessionStorage.getItem('abrirEncerrar'); if (!['1', 'hoje', 'checkin-manha', 'checkin-tarde'].includes(v)) return; sessionStorage.removeItem('abrirEncerrar'); } catch { return; }
      setTimeout(() => (v === 'checkin-manha' ? abrirCk('manha') : v === 'checkin-tarde' ? abrirCk('tarde', true) : abrirEnc(v === 'hoje')), 700); }; // 'hoje': trocar as missões de hoje (Refúgio)
    onMounted(() => { pedirEnc(); window.addEventListener('abrir-encerrar', pedirEnc); }); onUnmounted(() => window.removeEventListener('abrir-encerrar', pedirEnc));

    // ---------- agenda no Hoje ----------
    const minAgora = () => new Date().getHours() * 60 + new Date().getMinutes();
    const agoraAg = computed(() => { const m = minAgora(), b = agenda.value.filter((x) => !x.excluido && x.data === hoje && x.ini + x.dur > m).sort((a, b) => a.ini - b.ini)[0];
      const t = b && tarefas.value.find((x) => x.id === b.tarefaId); return t ? { ...b, t, agora: b.ini <= m } : null; });

    // ---------- check-ins (almoço = manhã; encerrar = tarde) ----------
    const ck = reactive({ aberto: false, per: 'manha', sel: [], plan: {}, total: 0, nova: '', tipoNova: 'analise', encerrar: false });
    const ckItens = computed(() => tarefas.value.filter((t) => t.status === 'afazer' || t.status === 'fazendo' || (t.status === 'feito' && t.feitoEm === hoje)).sort(ordem));
    const ckPend = computed(() => { const d = new Date().getDay(), m = minAgora(); if (![1, 2, 3, 4, 5].includes(d)) return null;
      if (m >= 12 * 60 + 30 && !W.checkinFeito(horas.value, hoje, 'manha')) return 'manha'; return null; });
    function abrirCk(per, encerrar = false) {
      const P = W.PERIODOS[per], fim = P.fim ?? Math.min(23 * 60, minAgora()), total = Math.max(0, fim - P.ini);
      if (!total) { avisar('A tarde ainda não começou: nada para registrar'); if (encerrar) abrirEnc(false); return; }
      const plan = W.planejadoNo(agenda.value, hoje, P.ini, fim);
      Object.assign(ck, { aberto: true, per, plan, total, sel: Object.keys(plan).filter((id) => ckItens.value.some((t) => t.id === id)), nova: '', tipoNova: 'analise', encerrar });
    }
    // o que estava na agenda conta as horas do bloco; o que sobra do período é dividido entre o que foi acrescentado
    const ckHoras = computed(() => { const pl = ck.sel.filter((id) => ck.plan[id]), sem = ck.sel.filter((id) => !ck.plan[id]), usado = pl.reduce((a, id) => a + ck.plan[id], 0), resto = Math.max(0, ck.total - usado), r = {};
      for (const id of pl) r[id] = sem.length ? ck.plan[id] : Math.round(ck.plan[id] * ck.total / (usado || 1)); for (const id of sem) r[id] = Math.round(resto / sem.length); return r; });
    const ckMarcar = (id) => { const i = ck.sel.indexOf(id); if (i >= 0) ck.sel.splice(i, 1); else ck.sel.push(id); };
    async function ckAdd() { const t = ck.nova.trim(); if (!t) return; const id = await W.salvarTarefa({ titulo: t, status: 'fazendo', prioridade: 'importante', tipo: ck.tipoNova, origem: 'eu' }); ck.sel.push(id); ck.nova = ''; }
    async function salvarCk() {
      if (!ck.sel.length) return avisar('Marque pelo menos 1');
      const hs = ckHoras.value, itens = ck.sel.map((id) => { const t = tarefas.value.find((x) => x.id === id); return { tarefaId: id, tipo: t?.tipo || 'outro', minutos: hs[id] }; }).filter((x) => x.minutos > 0);
      await W.registrarCheckin(hoje, ck.per, itens);
      for (const id of ck.sel) { const t = tarefas.value.find((x) => x.id === id); if (t?.status === 'afazer') await W.moverTarefa(t, 'fazendo'); }
      ck.aberto = false; avisar(hm(ck.total) + ' registradas · +10 XP');
      if (ck.encerrar) setTimeout(() => abrirEnc(false), 400);
    }

    // ---------- + Demanda (urgente troca uma missão sem perder XP) ----------
    const dm = reactive({ aberto: false, titulo: '', origem: 'superior', prazo: '', tipo: 'analise', urgente: false, novaId: '', trocar: false });
    const abrirDm = () => Object.assign(dm, { aberto: true, titulo: '', origem: 'superior', prazo: '', tipo: 'analise', urgente: false, novaId: '', trocar: false });
    async function salvarDm() {
      if (!dm.titulo.trim()) return avisar('O que é a demanda?');
      const id = await W.salvarTarefa({ titulo: dm.titulo, status: 'afazer', origem: dm.origem, prazo: dm.prazo, tipo: dm.tipo, prioridade: dm.urgente ? 'urgente' : 'importante' });
      if (dm.urgente && plano.value?.ids?.length) { dm.novaId = id; dm.trocar = true; return; }
      if (dm.urgente && !plano.value) await W.planejarAmanha({ ids: [id], paraHoje: true }, hoje);
      dm.aberto = false; avisar(dm.urgente ? 'Urgência nas missões de hoje' : 'Guardada no Quadro');
    }
    async function trocarPor(saiId) { await W.trocarMissao(plano.value, saiId, dm.novaId); dm.aberto = false; avisar('Missão trocada pela urgência · o XP continua valendo'); }

    // ---------- semana ----------
    const dom = somaDias(hoje, -new Date(hoje + 'T12:00').getDay()), sab = somaDias(dom, 6);
    const semanaDias = computed(() => Array.from({ length: 7 }, (_, i) => { const d = somaDias(dom, i); return { d, l: 'DSTQQSS'[i], min: horas.value.filter((h) => !h.excluido && h.data === d).reduce((a, h) => a + h.minutos, 0), hoje: d === hoje }; }));
    const porTipoSem = computed(() => { const r = W.horasPorTipo(horas.value, dom, sab), tot = Object.values(r).reduce((a, b) => a + b, 0); return { tot, itens: Object.entries(r).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, v, pct: tot ? Math.round(v / tot * 100) : 0 })) }; });
    const mxSem = computed(() => Math.max(60, ...semanaDias.value.map((x) => x.min)));
    const diasLongos = computed(() => semanaDias.value.filter((x) => x.min > 9 * 60));
    const mediaSem = computed(() => { const c = semanaDias.value.filter((x) => x.min); return c.length ? Math.round(c.reduce((a, x) => a + x.min, 0) / c.length) : 0; });
    const topTarefas = computed(() => { const r = {}; for (const h of horas.value.filter((x) => !x.excluido && x.tarefaId && x.data >= dom && x.data <= sab)) r[h.tarefaId] = (r[h.tarefaId] || 0) + h.minutos;
      return Object.entries(r).map(([id, m]) => ({ id, m, t: tarefas.value.find((x) => x.id === id)?.titulo || '(tarefa apagada)' })).sort((a, b) => b.m - a.m).slice(0, 5); });
    const hr = reactive({ aberto: false, data: hoje, tipo: 'analise', h: '', tarefaId: '' });
    const abrirHr = () => Object.assign(hr, { aberto: true, data: hoje, tipo: 'analise', h: '', tarefaId: '' });
    function minutosDe(t) { t = String(t).trim().toLowerCase(); const m = /^(\d+)\s*[:h]\s*(\d{1,2})?\s*(min)?$/.exec(t); if (m) return +m[1] * 60 + +(m[2] || 0); if (/min$/.test(t)) return Math.round(parseFloat(t)); const n = parseFloat(t.replace(',', '.')); return n > 12 ? Math.round(n) : Math.round(n * 60); }
    async function salvarHr() { const m = minutosDe(hr.h); if (!(m > 0)) return avisar('Ex.: 1:30, 1h30, 1,5 ou 45min'); await W.lancarHoras({ data: hr.data, tipo: hr.tipo, minutos: m, tarefaId: hr.tarefaId }); hr.aberto = false; avisar(hm(m) + ' lançadas'); }
    const revAtual = computed(() => revisoes.value.find((r) => !r.excluido && r.id === W.sextaDe(hoje)) || null);
    const rv = reactive({ aberto: false, entreguei: '', travou: '', proxima: '' });
    const abrirRv = () => Object.assign(rv, { aberto: true, entreguei: revAtual.value?.entreguei || tarefas.value.filter((t) => t.status === 'feito' && t.feitoEm >= dom).map((t) => t.titulo).join(', '), travou: revAtual.value?.travou || '', proxima: revAtual.value?.proxima || '' });
    async function salvarRv() { if (!rv.entreguei.trim() && !rv.travou.trim()) return avisar('Preencha pelo menos o que entregou'); await W.salvarRevisao({ entreguei: rv.entreguei.trim(), travou: rv.travou.trim(), proxima: rv.proxima.trim() }, hoje); rv.aberto = false; avisar('Revisão da semana feita: baú 🎁'); }
    const ehFimSemana = new Date(hoje + 'T12:00').getDay() >= 5 || new Date(hoje + 'T12:00').getDay() === 0;
    const metasProf = computed(() => metas.value.filter((m) => !m.excluido && !m.concluidaEm && /promo|aumento|certifica|portf|carreira|trabalho|power ?bi|consult|youtube|tiktok/i.test(m.nome || '')));
    const irMetas = () => { location.hash = 'metas'; };

    return { hoje, aba, irAba, tarefas, plano, mis, valeXp, podeTrocar, atrasadas, fazendo, caixa, horasHoje, totHoje, detox, planoAmanha, definidoTxt, alternarFeita, cx, salvarCx, virarTarefa, virarRapido, descartar,
      ed, nova, editar, salvarEd, excluirEd, mover, rp, abrirRp, salvarRp, filtro, colunas, enc, candidatas, abrirEnc, marcarEnc, addNova, salvarEnc,
      agoraAg, hhmm, ck, ckItens, ckPend, abrirCk, ckHoras, ckMarcar, ckAdd, salvarCk, dm, abrirDm, salvarDm, trocarPor, ORIGENS: W.ORIGENS, diasLongos, mediaSem, topTarefas,
      semanaDias, porTipoSem, mxSem, hr, abrirHr, salvarHr, revAtual, rv, abrirRv, salvarRv, ehFimSemana, metasProf, irMetas,
      P: W.PRIORIDADES, TIPOS: W.TIPOS, STATUS: W.STATUS, fd, hm, DS };
  },
  template: `
  <section class="pilha fz of">
    <div class="seg-visao fz-abas of-abas" role="tablist" aria-label="Seções do Trabalho"><button v-for="[k, n] in [['hoje','Hoje'],['agenda','Agenda'],['quadro','Quadro'],['semana','Semana']]" :key="k" role="tab" :aria-selected="String(aba===k)" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}</button></div>

    <!-- HOJE -->
    <template v-if="aba==='hoje'">
      <section class="fz-hero of">
        <div class="fz-tl"><span class="tj-et">OFICINA DO POSTO · MISSÕES DE HOJE</span><span v-if="detox" class="fz-fogo of-detox" :title="'recorde ' + detox.recorde">📵 {{ detox.atual }} {{ detox.atual === 1 ? 'DIA' : 'DIAS' }}</span></div>
        <div class="fz-big"><b>{{ mis ? mis.feitas + '/' + mis.total : '—' }}</b><span><b>{{ valeXp ? 'valem XP' : plano ? 'sem XP hoje' : 'sem missões' }}</b><small>{{ plano ? definidoTxt : 'escolha no Encerrar o dia' }}</small></span></div>
        <span class="fz-bar"><i :style="{ width: (mis ? mis.feitas / mis.total * 100 : 0) + '%' }"></i></span>
        <small class="fz-mut">{{ valeXp ? 'Cumprir todas: +60 XP de Disciplina · sexta: baú.' : plano ? 'Escolhidas depois das 11h: não valem XP.' : 'Nenhuma missão escolhida ontem. ' }}<button v-if="!plano || podeTrocar()" class="fz-link" @click="abrirEnc(true)">{{ podeTrocar() ? (plano ? 'trocar até as 11h (sem perder XP)' : 'escolher agora (vale XP até as 11h)') : 'escolher para hoje (sem XP)' }}</button></small>
      </section>
      <section v-if="atrasadas.length" class="fz-card of-atraso">
        <span class="tj-et" style="color:#F3A39A">ATRASADAS · CHAMADOS URGENTES NO RÁDIO</span>
        <div v-for="t in atrasadas" :key="t.id" class="fz-it of-at"><span class="fz-vn"><b>{{ t.titulo }}</b><small>prazo {{ fd(t.prazo) }}{{ t.vezesReplanejada ? ' · replanejada ' + t.vezesReplanejada + '×' : '' }}</small></span><button class="fz-btn of-sec" @click="abrirRp(t)">Replanejar</button><button class="fz-btn" @click="alternarFeita(t)">Feita</button></div>
      </section>
      <button v-if="ckPend" class="fz-card of-enc" style="text-align:left" @click="abrirCk(ckPend)"><span class="tj-et" style="color:#F2A24A">CHECK-IN DO ALMOÇO</span><small class="fz-mut">O que você fez de manhã? 1 minuto · +10 XP</small></button>
      <section v-if="agoraAg" class="fz-card tb-agora" :style="{ '--c': TIPOS[agoraAg.t.tipo] ? TIPOS[agoraAg.t.tipo].cor : '#B3AA9C' }">
        <div class="fz-tl"><span class="tj-et of">{{ agoraAg.agora ? 'AGORA NA AGENDA' : 'PRÓXIMO NA AGENDA' }}</span><small>{{ hhmm(agoraAg.ini) }}–{{ hhmm(agoraAg.ini + agoraAg.dur) }}</small></div>
        <b>{{ agoraAg.t.titulo }}</b><button class="fz-link" @click="irAba('agenda')">ver agenda ›</button>
      </section>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et of">AS MISSÕES DE HOJE</span><small v-if="plano">{{ valeXp ? 'valem XP' : 'sem XP' }}</small></div>
        <p v-if="!mis || !mis.its.length" class="fz-mut">Sem missões para hoje. No fim do expediente, use <b>Encerrar o dia</b> para escolher as de amanhã.</p>
        <div v-for="t in (mis ? mis.its : [])" :key="t.id" class="fz-t" :class="{ ok: t.status==='feito' }"><button class="fz-ck" :aria-pressed="String(t.status==='feito')" :aria-label="(t.status==='feito' ? 'Desmarcar ' : 'Marcar ') + t.titulo" @click="alternarFeita(t)">{{ t.status==='feito' ? '✓' : '' }}</button><span @click="editar(t)"><b>{{ t.titulo }}</b><small>{{ TIPOS[t.tipo] ? TIPOS[t.tipo].n : '' }}{{ t.prazo ? ' · prazo ' + fd(t.prazo) : '' }}</small></span><span v-if="t.prioridade==='urgente'" class="of-pr u">URGENTE</span></div>
        <small v-if="plano && plano.ondeParei" class="fz-mut">📌 Onde parei: {{ plano.ondeParei }}</small>
      </section>
      <section v-if="fazendo.length || caixa.length" class="fz-card">
        <div class="fz-tl"><span class="tj-et of">TAMBÉM NO QUADRO</span><button class="fz-link" @click="irAba('quadro')">ver quadro ›</button></div>
        <button v-for="t in fazendo.slice(0, 4)" :key="t.id" class="fz-it" @click="editar(t)"><span class="fz-vn"><b>{{ t.titulo }}</b><small>fazendo{{ t.prazo ? ' · prazo ' + fd(t.prazo) : '' }}</small></span></button>
        <div v-if="caixa.length" class="fz-l"><span>⚡ {{ caixa.length }} na caixa de entrada</span><b class="fz-mut">triar no fim do dia</b></div>
      </section>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et of">HORAS DE HOJE</span><b class="fz-num">{{ hm(totHoje) }}</b></div>
        <div class="of-bar"><i v-for="(v, k) in horasHoje" :key="k" :style="{ flex: v, background: TIPOS[k] ? TIPOS[k].cor : '#B3AA9C' }"></i><i v-if="!totHoje" style="flex:1;background:rgba(236,230,220,.1)"></i></div>
        <small class="fz-mut">{{ totHoje ? Object.entries(horasHoje).map(([k, v]) => (TIPOS[k] ? TIPOS[k].n : k) + ' ' + hm(v)).join(' · ') : 'Os check-ins do almoço e do fim do dia lançam as horas sozinhos.' }}</small>
      </section>
      <div class="of-bts"><button class="btn" @click="cx.aberto = true">⚡ Caixa de entrada</button><button class="btn primario" @click="abrirDm">+ Demanda</button></div>
      <section class="fz-card of-enc">
        <div class="fz-tl"><span class="tj-et" style="color:#F2A24A">ENCERRAR O DIA</span><small>{{ planoAmanha ? 'amanhã já planejado ✓' : 'até as 21h vale missão do Turno' }}</small></div>
        <small class="fz-mut">Triar a caixa de entrada, escolher as 3 missões do próximo dia útil e anotar onde parou.</small>
        <button class="btn primario" @click="abrirEnc(false)">{{ planoAmanha ? 'Rever o plano de amanhã' : 'Planejar amanhã' }}</button>
      </section>
    </template>

    <!-- AGENDA -->
    <Agenda v-else-if="aba==='agenda'" :tarefas="tarefas"></Agenda>

    <!-- QUADRO -->
    <template v-else-if="aba==='quadro'">
      <div class="fz-sub"><button v-for="[k, n] in [['todas','Todas'],['urgentes','Urgentes'],['semana','Até 7 dias'],['semprazo','Sem prazo']]" :key="k" class="chip" :class="{ ativo: filtro===k }" :aria-pressed="String(filtro===k)" @click="filtro=k">{{ n }}</button></div>
      <section v-if="caixa.length" class="fz-card">
        <div class="fz-tl"><span class="tj-et" style="color:#F2A24A">CAIXA DE ENTRADA · {{ caixa.length }} PARA TRIAR</span></div>
        <div v-for="t in caixa" :key="t.id" class="fz-it"><span class="fz-vn"><b>{{ t.titulo }}</b><small>anotado {{ fd(t.criadoEm) }}</small></span><button class="fz-btn" @click="virarTarefa(t)">→ tarefa</button><button class="fz-btn of-sec" @click="descartar(t)">descartar</button></div>
      </section>
      <div class="of-quadro">
        <section v-for="c in colunas" :key="c.k" class="fz-card of-col">
          <div class="fz-tl"><span class="tj-et of">{{ c.n.toUpperCase() }}</span><small>{{ c.itens.length }}</small></div>
          <p v-if="!c.itens.length" class="fz-mut">{{ c.k === 'feito' ? 'Nada concluído nos últimos 14 dias.' : 'Vazio.' }}</p>
          <div v-for="t in c.itens" :key="t.id" class="of-kc" :class="t.prioridade">
            <button class="of-kc-t" @click="editar(t)"><b>{{ t.titulo }}</b><small>{{ P[t.prioridade] ? P[t.prioridade].n : '' }}{{ t.prazo ? ' · ' + (t.prazo < hoje && t.status !== 'feito' ? 'atrasada ' : 'prazo ') + fd(t.prazo) : '' }}</small></button>
            <button class="of-mv" :aria-label="'Mover ' + t.titulo + ' para ' + STATUS[{ afazer: 'fazendo', fazendo: 'feito', feito: 'afazer' }[t.status]]" @click="mover(t)">{{ t.status === 'feito' ? '↺' : '→' }}</button>
          </div>
          <button v-if="c.k !== 'feito'" class="fz-link" @click="nova(c.k)">+ tarefa</button>
        </section>
      </div>
    </template>

    <!-- SEMANA -->
    <template v-else>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et of">HORAS · ESTA SEMANA</span><b class="fz-num">{{ hm(porTipoSem.tot) }}</b></div>
        <div class="fz-sem"><div v-for="x in semanaDias" :key="x.d" :class="{ hoje: x.hoje }"><span><i :class="{ on: x.min }" :style="{ height: Math.max(4, x.min / mxSem * 100) + '%' }"></i></span><small>{{ x.l }}</small></div></div>
        <div v-for="x in porTipoSem.itens" :key="x.k" class="fz-l"><span><i class="of-pt" :style="{ background: TIPOS[x.k] ? TIPOS[x.k].cor : '#B3AA9C' }"></i>{{ TIPOS[x.k] ? TIPOS[x.k].n : x.k }}</span><b>{{ hm(x.v) }} · {{ x.pct }}%</b></div>
        <small class="fz-mut">Média {{ hm(mediaSem) }} por dia trabalhado</small>
        <p v-for="x in diasLongos" :key="x.d" class="tb-aviso">{{ ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'][new Date(x.d + 'T12:00').getDay()] }}: {{ hm(x.min) }} trabalhadas. Mais de 9 h: vale encerrar mais cedo.</p>
        <button class="btn" @click="abrirHr">+ Lançar horas</button>
      </section>
      <section v-if="topTarefas.length" class="fz-card">
        <span class="tj-et of">TAREFAS QUE MAIS TOMARAM TEMPO</span>
        <div v-for="x in topTarefas" :key="x.id" class="fz-l"><span>{{ x.t }}</span><b>{{ hm(x.m) }}</b></div>
      </section>
      <section class="fz-card of-enc">
        <div class="fz-tl"><span class="tj-et" style="color:#F2A24A">ENCERRAR O DIA</span><small>{{ planoAmanha ? 'amanhã já planejado ✓' : 'até as 21h' }}</small></div>
        <button class="btn primario" @click="abrirEnc(false)">{{ planoAmanha ? 'Rever o plano de amanhã' : 'Planejar amanhã' }}</button>
      </section>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et of">REVISÃO DA SEMANA · SEXTA</span><small>{{ revAtual ? 'feita ✓' : ehFimSemana ? 'hoje' : 'na sexta' }}</small></div>
        <template v-if="revAtual"><div class="fz-l"><span>Entreguei</span><b class="of-txt">{{ revAtual.entreguei || '—' }}</b></div><div class="fz-l"><span>Travou</span><b class="of-txt">{{ revAtual.travou || '—' }}</b></div><div class="fz-l"><span>Semana que vem</span><b class="of-txt">{{ revAtual.proxima || '—' }}</b></div></template>
        <small v-else class="fz-mut">5 minutos: o que entregou, o que travou e o que vem. Feita = baú.</small>
        <button class="btn" :class="{ primario: !revAtual && ehFimSemana }" @click="abrirRv">{{ revAtual ? 'Editar a revisão' : 'Fazer a revisão' }}</button>
      </section>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et of">METAS PROFISSIONAIS</span><button class="fz-link" @click="irMetas">Metas ›</button></div>
        <p v-if="!metasProf.length" class="fz-mut">Crie em Metas (promoção, certificação, portfólio, canal de vídeos…) e elas aparecem aqui.</p>
        <div v-for="m in metasProf" :key="m.id" class="fz-l"><span>{{ m.nome }}</span><b class="fz-mut">{{ m.fim ? 'até ' + fd(m.fim) : '' }}</b></div>
      </section>
    </template>

    <button v-if="aba !== 'agenda'" class="fab of-fab" aria-label="Nova demanda" @click="abrirDm">+</button>

    <Modal v-if="ck.aberto" :titulo="ck.per === 'manha' ? 'O que você fez de manhã?' : 'O que você fez à tarde?'" @fechar="ck.aberto=false">
      <p class="suave">{{ ck.per === 'manha' ? '09:30–13:00' : '14:00–agora' }} · {{ hm(ck.total) }}. O que estava na agenda já vem marcado; o tempo que sobra é dividido entre o que você acrescentar.</p>
      <button v-for="t in ckItens" :key="t.id" class="ck-it" :class="{ on: ck.sel.includes(t.id) }" :aria-pressed="ck.sel.includes(t.id)" @click="ckMarcar(t.id)"><span class="fz-ck">{{ ck.sel.includes(t.id) ? '✓' : '' }}</span><span><b>{{ t.titulo }}</b><small>{{ TIPOS[t.tipo] ? TIPOS[t.tipo].n : '' }}{{ ck.plan[t.id] ? ' · estava na agenda' : '' }}</small></span><span v-if="ck.sel.includes(t.id)" class="ck-h">{{ hm(ckHoras[t.id] || 0) }}</span></button>
      <form class="dx-gat-add" style="margin-top:8px" @submit.prevent="ckAdd"><input v-model="ck.nova" placeholder="Outra coisa (fora do quadro)" aria-label="Outra coisa"><button class="btn" type="submit">Pôr</button></form>
      <div class="fz-sub"><button v-for="(t, k) in TIPOS" :key="k" class="chip" :class="{ ativo: ck.tipoNova===k }" @click="ck.tipoNova = k">{{ t.n }}</button></div>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ck.aberto=false">Depois</button><button class="btn primario" :disabled="!ck.sel.length" @click="salvarCk">Registrar {{ hm(ck.total) }}</button></div>
    </Modal>
    <Modal v-if="dm.aberto" :titulo="dm.trocar ? 'Sai qual missão?' : 'Nova demanda'" @fechar="dm.aberto=false">
      <template v-if="!dm.trocar">
        <label class="campo">O quê <input v-model="dm.titulo" autofocus placeholder="ex.: atualizar a base de clientes"></label>
        <span class="rotulo">De onde veio</span>
        <div class="fz-sub"><button v-for="k in ['superior','email','teams','reuniao']" :key="k" class="chip" :class="{ ativo: dm.origem===k }" @click="dm.origem = k">{{ ORIGENS[k] }}</button></div>
        <div class="grade-2"><label class="campo">Prazo <input type="date" v-model="dm.prazo"></label><label class="campo">Tipo <select v-model="dm.tipo"><option v-for="(t, k) in TIPOS" :key="k" :value="k">{{ t.n }}</option></select></label></div>
        <button class="ck-it" :class="{ on: dm.urgente }" :aria-pressed="dm.urgente" @click="dm.urgente = !dm.urgente"><span class="fz-ck">{{ dm.urgente ? '✓' : '' }}</span><span><b>Urgente</b><small>entra hoje no lugar de uma missão, sem perder XP</small></span></button>
        <div class="acoes"><span class="espaco"></span><button class="btn" @click="dm.aberto=false">Cancelar</button><button class="btn primario" @click="salvarDm">Guardar</button></div>
      </template>
      <template v-else>
        <p class="suave">"{{ dm.titulo }}" entra nas missões de hoje. A que sair volta para o Quadro.</p>
        <button v-for="t in (mis ? mis.its : [])" :key="t.id" class="ck-it" @click="trocarPor(t.id)"><span class="fz-ck"></span><span><b>{{ t.titulo }}</b></span></button>
        <div class="acoes"><span class="espaco"></span><button class="btn" @click="dm.aberto=false">Agora não (fica no Quadro)</button></div>
      </template>
    </Modal>
    <Modal v-if="cx.aberto" titulo="Caixa de entrada" @fechar="cx.aberto=false">
      <label class="campo">Anote sem organizar <input v-model="cx.txt" placeholder="ideia, pendência, pedido…" autofocus @keyup.enter="salvarCx"></label>
      <p class="dica ajuda">No Encerrar o dia você decide: vira tarefa ou é descartada.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="cx.aberto=false">Cancelar</button><button class="btn primario" @click="salvarCx">Anotar</button></div>
    </Modal>
    <Modal v-if="ed.aberto" :titulo="ed.v.id ? 'Editar tarefa' : 'Nova tarefa'" @fechar="ed.aberto=false">
      <label class="campo">Tarefa <input v-model="ed.v.titulo" autofocus></label>
      <div class="grade-2"><label class="campo">Prioridade <select v-model="ed.v.prioridade"><option v-for="(p, k) in P" :key="k" :value="k">{{ p.n }}</option></select></label><label class="campo">Prazo <input type="date" v-model="ed.v.prazo"></label></div>
      <div class="grade-2"><label class="campo">Tipo <select v-model="ed.v.tipo"><option v-for="(t, k) in TIPOS" :key="k" :value="k">{{ t.n }}</option></select></label><label class="campo">Situação <select v-model="ed.v.status"><option v-for="(n, k) in STATUS" :key="k" :value="k">{{ n }}</option><option value="caixa">Caixa de entrada</option></select></label></div>
      <label class="campo">De onde veio <select v-model="ed.v.origem"><option value="">—</option><option v-for="(n, k) in ORIGENS" :key="k" :value="k">{{ n }}</option></select></label>
      <label class="campo">Notas <textarea v-model="ed.v.notas" rows="2"></textarea></label>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluirEd">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvarEd">Salvar</button></div>
    </Modal>
    <Modal v-if="rp.aberto" :titulo="'Replanejar: ' + rp.t.titulo" @fechar="rp.aberto=false">
      <label class="campo">Novo prazo <input type="date" v-model="rp.prazo" :min="hoje"></label>
      <p class="dica ajuda">Replanejar tira o Chamado urgente do Rádio. Sem punição: o importante é a tarefa ter um dia de verdade.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="rp.aberto=false">Cancelar</button><button class="btn primario" @click="salvarRp">Replanejar</button></div>
    </Modal>
    <Modal v-if="enc.aberto" :titulo="enc.paraHoje ? 'Missões de hoje' : 'Encerrar o dia'" @fechar="enc.aberto=false">
      <template v-if="!enc.paraHoje && caixa.length"><b class="of-et">1. Caixa de entrada ({{ caixa.length }})</b>
        <div v-for="t in caixa" :key="t.id" class="fz-it"><span class="fz-vn"><b>{{ t.titulo }}</b></span><button class="fz-btn" @click="virarRapido(t)">→ tarefa</button><button class="fz-btn of-sec" @click="descartar(t)">descartar</button></div></template>
      <b class="of-et">{{ enc.paraHoje ? 'Escolha até 3' : (caixa.length ? '2. ' : '1. ') + 'As 3 missões do próximo dia útil' }} · {{ enc.ids.length }}/3</b>
      <button v-for="t in candidatas" :key="t.id" class="fz-t of-pick" :class="{ ok: enc.ids.includes(t.id) }" @click="marcarEnc(t)"><span class="fz-ck">{{ enc.ids.includes(t.id) ? '✓' : '' }}</span><span><b>{{ t.titulo }}</b><small>{{ P[t.prioridade] ? P[t.prioridade].n : '' }}{{ t.prazo ? ' · prazo ' + fd(t.prazo) : '' }}</small></span></button>
      <form class="dx-gat-add" @submit.prevent="addNova"><input v-model="enc.nova" placeholder="+ nova tarefa" aria-label="Nova tarefa"><button class="btn" type="submit">Pôr</button></form>
      <label v-if="!enc.paraHoje" class="campo">{{ caixa.length ? '3.' : '2.' }} Como foi o dia / onde parei <textarea v-model="enc.ondeParei" rows="3" placeholder="ex.: entreguei o relatório; faltou testar o filtro de região"></textarea></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="enc.aberto=false">Cancelar</button><button class="btn primario" @click="salvarEnc">Salvar</button></div>
    </Modal>
    <Modal v-if="hr.aberto" titulo="Lançar horas" @fechar="hr.aberto=false">
      <div class="grade-2"><label class="campo">Dia <input type="date" v-model="hr.data" :max="hoje"></label><label class="campo">Tempo <input v-model="hr.h" placeholder="1:30 ou 1,5" inputmode="decimal" autofocus></label></div>
      <label class="campo">Tipo <select v-model="hr.tipo"><option v-for="(t, k) in TIPOS" :key="k" :value="k">{{ t.n }}</option></select></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="hr.aberto=false">Cancelar</button><button class="btn primario" @click="salvarHr">Lançar</button></div>
    </Modal>
    <Modal v-if="rv.aberto" titulo="Revisão da semana" @fechar="rv.aberto=false">
      <label class="campo">O que entreguei <textarea v-model="rv.entreguei" rows="2"></textarea></label>
      <label class="campo">O que travou <textarea v-model="rv.travou" rows="2"></textarea></label>
      <label class="campo">O que vem na semana que vem <textarea v-model="rv.proxima" rows="2"></textarea></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="rv.aberto=false">Cancelar</button><button class="btn primario" @click="salvarRv">Salvar</button></div>
    </Modal>
  </section>`
};
