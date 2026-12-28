// Trabalho (Fase 11 · "Oficina do Posto"): Hoje | Agenda | Quadro | Semana (v2.26.0: Agenda estilo Teams, check-ins no almoço e no encerramento, + Demanda; o Foco/Pomodoro saiu). Desde a v2.6.0, Começar/Encerrar o trabalho estão na Rotina (seg a sex).
// As 3 missões do dia são escolhidas no "Encerrar o dia" anterior e são as que valem XP.
import { ref, reactive, computed, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as W from '../servicos/trabalho-servico.js';
import { estadoHabito } from '../servicos/detox-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import Agenda, { hhmm } from './trabalho-agenda.js';
import * as N from '../servicos/notif-servico.js';
import { marcar, versaoEm } from '../servicos/rotina-servico.js';
import { podeConcluir } from './checar-rotina.js';
import { ehUtil, nomeFolga, marcarFolga, proximasFolgas } from '../servicos/folgas.js';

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
    const detox = computed(() => (habito.value && !habito.value.excluido ? estadoHabito(habito.value, recaidas.value, hoje) : null));
    const planoAmanha = computed(() => W.planoDe(planos.value, W.proximoDiaUtil(hoje)));
    const definidoTxt = computed(() => { const p = plano.value; if (!p) return ''; const d = new Date(p.definidoEm); return (p.definidoDia === hoje ? 'escolhidas hoje' : 'escolhidas em ' + fd(p.definidoDia)) + ' às ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); });
    async function alternarFeita(t) { await W.moverTarefa(t, t.status === 'feito' ? 'afazer' : 'feito'); if (t.status !== 'feito') avisar('✓ ' + t.titulo); }

    // ---------- caixa de entrada ----------
    const virarTarefa = (t) => editar({ ...t, status: 'afazer' });
    const virarRapido = (t) => W.moverTarefa(t, 'afazer'); // dentro do Encerrar o dia: sem abrir outro modal
    async function descartar(t) { await W.excluirTarefa(t.id); }

    // ---------- editar tarefa ----------
    const ed = reactive({ aberto: false, v: null, h: [], antes: [] });
    const nova = (status = 'afazer') => Object.assign(ed, { aberto: true, v: { titulo: '', status, prioridade: 'importante', prazo: '', tipo: 'analise', notas: '' }, h: [], antes: [] });
    const editar = (t) => Object.assign(ed, { aberto: true, v: JSON.parse(JSON.stringify(t)), ...periodosDe(t.id) });
    // v2.53.3: tempo trabalhado na tarefa, uma linha por período; lançamento sem horário tem só o tempo
    function periodosDe(id) { const antes = JSON.parse(JSON.stringify(horas.value.filter((h) => !h.excluido && h.tarefaId === id))).sort((a, b) => a.data.localeCompare(b.data) || (a.periodos?.[0][0] ?? 1440) - (b.periodos?.[0][0] ?? 1440));
      return { antes, h: antes.flatMap((h) => (h.periodos || [[null, null]]).map(([ini, fim]) => ({ hid: h.id, ck: { 'checkin-manha': 'check-in da manhã', 'checkin-tarde': 'check-in da tarde' }[h.origem] || '', data: h.data, ini, fim, min: ini != null ? fim - ini : h.minutos }))) }; }
    function edHora(l, lado, v) { l[lado] = minDeHora(v); if (l.ini != null && l.fim > l.ini) l.min = l.fim - l.ini; }
    function edTempo(l, el) { const m = minutosDe(el.value); if (!(m > 0) || (l.ini ?? 0) + m >= 24 * 60) { el.value = l.min ? hm(l.min) : ''; return avisar('Ex.: 1:30, 1h30, 1,5 ou 45min'); } l.min = m; if (l.ini != null) l.fim = l.ini + m; el.value = hm(m); }
    const edMais = () => ed.h.push({ hid: null, ck: '', data: ed.v.status === 'feito' && ed.v.feitoEm || hoje, ini: null, fim: null, min: 0 });
    const edSoma = computed(() => ed.h.reduce((a, l) => a + (l.min || 0), 0));
    const edSobre = computed(() => [...new Set(ed.h.map((l) => l.data))].some((d) => W.sobrepostos(ed.h.filter((l) => l.data === d && l.ini != null && l.fim > l.ini).map((l) => [l.ini, l.fim]))));
    async function salvarEd() { if (!ed.v.titulo.trim()) return avisar('Dê um nome para a tarefa');
      if (ed.h.some((l) => !l.data || l.data > hoje || !(l.min > 0) || (l.ini == null) !== (l.fim == null) || (l.ini != null && l.fim <= l.ini))) return avisar('Confira o tempo trabalhado: dia até hoje e fim depois do começo (ou só o tempo)');
      const id = await W.salvarTarefa(ed.v); await W.salvarPeriodos(id, ed.v.tipo || 'outro', ed.h, ed.antes); ed.aberto = false; }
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
    const pedirEnc = () => { let v; try { v = sessionStorage.getItem('abrirEncerrar'); if (!['1', 'hoje', 'checkin-manha', 'checkin-tarde', 'revisao'].includes(v)) return; sessionStorage.removeItem('abrirEncerrar'); } catch { return; }
      setTimeout(() => (v === 'revisao' ? abrirRv() : v === 'checkin-manha' ? abrirCk('manha') : v === 'checkin-tarde' ? abrirCk('tarde', true) : abrirEnc(v === 'hoje')), 700); }; // 'hoje': trocar as missões de hoje (Refúgio)
    onMounted(() => { pedirEnc(); window.addEventListener('abrir-encerrar', pedirEnc); }); onUnmounted(() => window.removeEventListener('abrir-encerrar', pedirEnc));

    // ---------- agenda no Hoje ----------
    const minAgora = () => new Date().getHours() * 60 + new Date().getMinutes(), relogio = ref(minAgora());
    const tRel = setInterval(() => { relogio.value = minAgora(); }, 30000); onUnmounted(() => clearInterval(tRel));
    const agoraAg = computed(() => { const m = relogio.value, b = agenda.value.filter((x) => !x.excluido && x.data === hoje && (x.aberto || x.ini + x.dur > m)).sort((a, b) => a.ini - b.ini)[0];
      const t = b && tarefas.value.find((x) => x.id === b.tarefaId); return t ? { ...b, t, agora: b.ini <= m } : null; });

    // ---------- check-ins (almoço = manhã; encerrar = tarde) ----------
    const ck = reactive({ aberto: false, per: 'manha', sel: [], plan: {}, ini: 0, fim: 0, total: 0, pers: {}, exato: {}, nova: '', tipoNova: 'analise', encerrar: false });
    const ckItens = computed(() => tarefas.value.filter((t) => t.status === 'afazer' || t.status === 'fazendo' || (t.status === 'feito' && t.feitoEm === hoje)).sort(ordem));
    function abrirCk(per, encerrar = false) {
      const P = W.PERIODOS[per], fim = P.fim ?? Math.min(23 * 60, minAgora()), total = Math.max(0, fim - P.ini);
      if (!total) { avisar('A tarde ainda não começou: nada para registrar'); if (encerrar) abrirEnc(false); return; }
      const plan = W.planejadoNo(agenda.value.map((b) => ({ ...b, dur: W.fimBloco(b, hoje, minAgora()) - b.ini })), hoje, P.ini, fim);
      Object.assign(ck, { aberto: true, per, plan, total, ini: P.ini, fim, pers: {}, exato: {}, sel: Object.keys(plan).filter((id) => ckItens.value.some((t) => t.id === id)), nova: '', tipoNova: 'analise', encerrar });
      for (const id of ck.sel) { ck.pers[id] = plan[id].map((x) => [...x]); ck.exato[id] = true; }
    }
    // v2.53.2: cada tarefa tem o período exato. O que veio da agenda ou foi digitado fica fixo; o resto divide o tempo livre entre si
    const ckOk = ([i, f]) => i != null && f != null && f > i;
    const ckTodos = computed(() => ck.sel.flatMap((id) => ck.pers[id] || []).filter(ckOk));
    const ckHoras = computed(() => Object.fromEntries(ck.sel.map((id) => [id, (ck.pers[id] || []).filter(ckOk).reduce((a, [i, f]) => a + f - i, 0)])));
    const ckSoma = computed(() => Object.values(ckHoras.value).reduce((a, m) => a + m, 0)), ckSobre = computed(() => W.sobrepostos(ckTodos.value));
    function ckDividir() { const autos = ck.sel.filter((id) => !ck.exato[id]), fixos = ck.sel.filter((id) => ck.exato[id]).flatMap((id) => ck.pers[id]).filter(ckOk);
      W.repartir(ck.ini, ck.fim, fixos, autos.length).forEach((ps, k) => { ck.pers[autos[k]] = ps.length ? ps : [[null, null]]; }); }
    function ckMarcar(id) { const i = ck.sel.indexOf(id); if (i >= 0) { ck.sel.splice(i, 1); delete ck.exato[id]; delete ck.pers[id]; } else { ck.sel.push(id); if (ck.plan[id]) { ck.pers[id] = ck.plan[id].map((x) => [...x]); ck.exato[id] = true; } } ckDividir(); }
    const minDeHora = (v) => (v ? +v.slice(0, 2) * 60 + +v.slice(3, 5) : null);
    function ckHora(id, k, lado, v) { ck.pers[id][k][lado] = minDeHora(v); ck.exato[id] = true; ckDividir(); }
    function ckTempo(id, k, el) { const m = minutosDe(el.value), p = ck.pers[id][k]; if (!(m > 0)) { el.value = ckOk(p) ? hm(p[1] - p[0]) : ''; return avisar('Ex.: 1:30, 1h30, 1,5 ou 45min'); }
      const ini = p[0] ?? ck.ini; if (ini + m >= 24 * 60) { el.value = ckOk(p) ? hm(p[1] - p[0]) : ''; return avisar('Esse tempo passa da meia-noite'); } p[0] = ini; p[1] = ini + m; el.value = hm(m); ck.exato[id] = true; ckDividir(); }
    function ckMais(id) { ck.exato[id] = true; ck.pers[id].push([null, null]); ckDividir(); }
    function ckMenos(id, k) { ck.exato[id] = true; ck.pers[id].splice(k, 1); ckDividir(); }
    async function ckAdd() { const t = ck.nova.trim(); if (!t) return; const id = await W.salvarTarefa({ titulo: t, status: 'fazendo', prioridade: 'importante', tipo: ck.tipoNova, origem: 'eu' }); ck.nova = ''; if (!ck.sel.includes(id)) ckMarcar(id); }
    async function salvarCk() {
      if (!ck.sel.length) return avisar('Marque pelo menos 1');
      const ruim = ck.sel.find((id) => !ck.pers[id]?.length || !ck.pers[id].every(ckOk));
      if (ruim) return avisar('Confira o horário de "' + (tarefas.value.find((x) => x.id === ruim)?.titulo || 'tarefa') + '": o fim precisa ser depois do começo');
      const soma = ckSoma.value, itens = ck.sel.map((id) => ({ tarefaId: id, tipo: tarefas.value.find((x) => x.id === id)?.tipo || 'outro', minutos: ckHoras.value[id], periodos: ck.pers[id].map((x) => [...x]) }));
      await W.registrarCheckin(hoje, ck.per, itens);
      for (const id of ck.sel) { const t = tarefas.value.find((x) => x.id === id); if (t?.status === 'afazer') await W.moverTarefa(t, 'fazendo'); }
      ck.aberto = false; avisar(hm(soma) + ' registradas · +10 XP');
      if (ck.encerrar) setTimeout(() => abrirEnc(false), 400);
    }

    // ---------- + Anotar (v2.40.0): sem detalhes vai para a caixa de entrada; com detalhes vira demanda (urgente troca uma missão sem perder XP) ----------
    const dm = reactive({ aberto: false, titulo: '', origem: 'superior', prazo: '', tipo: 'analise', urgente: false, novaId: '', trocar: false, det: false });
    const abrirDm = () => Object.assign(dm, { aberto: true, titulo: '', origem: 'superior', prazo: '', tipo: 'analise', urgente: false, novaId: '', trocar: false, det: false });
    async function salvarDm() {
      if (!dm.titulo.trim()) return avisar('O que chegou?');
      if (!dm.det) { await W.anotar(dm.titulo); dm.aberto = false; return avisar('Anotado: você organiza ao fechar o dia'); }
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
    async function salvarRv() { if (!rv.entreguei.trim() && !rv.travou.trim()) return avisar('Preencha pelo menos o que entregou'); await W.salvarRevisao({ entreguei: rv.entreguei.trim(), travou: rv.travou.trim(), proxima: rv.proxima.trim() }, hoje); rv.aberto = false; if (await db.atividades.get('r27-revisao')) await marcar(hoje, 'r27-revisao', horaDe('r27-revisao'), 'f'); avisar('Revisão da semana feita: baú 🎁'); }
    const ehFimSemana = new Date(hoje + 'T12:00').getDay() >= 5 || new Date(hoje + 'T12:00').getDay() === 0;
    const metasProf = computed(() => metas.value.filter((m) => !m.excluido && !m.concluidaEm && /promo|aumento|certifica|portf|carreira|trabalho|power ?bi|consult|youtube|tiktok/i.test(m.nome || '')));
    const irMetas = () => { location.hash = 'metas'; };

    // ---------- Hoje: uma ação principal conforme a hora (v2.40.0) ----------
    const diaSem = ![0, 6].includes(new Date(hoje + 'T12:00').getDay()), util = computed(() => ehUtil(hoje));
    async function folgaHoje() { const on = util.value; await marcarFolga(hoje, on); avisar(on ? 'Folga: o trabalho saiu do dia' : 'O trabalho voltou para hoje'); }
    const folgas = computed(() => proximasFolgas(hoje)), nf = reactive({ d: '', nome: '' });
    async function porFolga() { if (!nf.d || nf.d < hoje) return avisar('Escolha uma data de hoje em diante'); await marcarFolga(nf.d, true, nf.nome.trim()); Object.assign(nf, { d: '', nome: '' }); avisar('Folga marcada'); }
    const sexta = new Date(hoje + 'T12:00').getDay() === 5;
    const ativs = vivo(() => db.atividades.toArray(), []), marcs = vivo(() => db.marcacoes.where('data').equals(hoje).toArray(), []);
    const horasDe = (id) => { const a = ativs.value.find((x) => x.id === id && !x.excluido && !x.desativadoEm); return (a && versaoEm(a.versoes, hoje)?.horarios?.[new Date(hoje + 'T12:00').getDay()]) || []; };
    const horaDe = (id) => horasDe(id)[0] || '';
    const hIni = computed(() => horasDe('r27-abrir').find((h) => h < '12:00') || ''), hFim = computed(() => horasDe('r27-abrir').find((h) => h >= '12:00') || '');
    const marcada = (h) => !!h && marcs.value.some((m) => m.atividadeId === 'r27-abrir' && m.hora === h && m.valor);
    const paraMin = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
    const vistos = reactive((() => { try { const v = JSON.parse(localStorage.getItem('trabVistos')); return v?.d === hoje ? v : { d: hoje }; } catch { return { d: hoje }; } })());
    const visto = (k) => { vistos[k] = true; try { localStorage.setItem('trabVistos', JSON.stringify(vistos)); } catch { /* ok */ } };
    const prazosAm = computed(() => W.prazosDeAmanha(tarefas.value, hoje).filter((t) => !(planoAmanha.value?.ids || []).includes(t.id)));
    const missaoAgora = computed(() => (mis.value?.its || []).find((t) => t.status !== 'feito') || null);
    const acao = computed(() => {
      const m = relogio.value, fim = paraMin(hFim.value || '19:30'), ini = paraMin(hIni.value || '09:30'), mi = missaoAgora.value;
      if (!util.value) return { k: 'folga', c: '#8FC27A', t: 'Hoje não tem trabalho', s: (diaSem ? nomeFolga(hoje) + ': sem missões e sem lembretes do trabalho.' : 'Sem lembretes no fim de semana.') + ' O Quadro continua à mão.' };
      if (sexta && m >= 20 * 60 + 30 && !revAtual.value) return { k: 'revisao', c: '#8FC27A', t: 'Revisão da semana', s: '5 minutos: o que entregou, o que travou e o que vem. Feita = baú.' };
      const ckT = W.checkinFeito(horas.value, hoje, 'tarde');
      if (ckT && planoAmanha.value) return { k: 'fim', c: '#8FC27A', t: 'Dia encerrado', s: 'Amanhã já está planejado. Bom descanso.' };
      if (m < ini - 5 && !marcada(hIni.value)) return { k: 'antes', c: '#B3AA9C', t: 'O trabalho começa às ' + (hIni.value || '09:30'), s: plano.value ? 'As missões de hoje já foram escolhidas.' : 'Nenhuma missão escolhida ainda.' };
      if (m >= fim) return { k: 'fechar', c: '#F2A24A', t: 'Fechar o dia', s: ckT ? 'Falta escolher as 3 missões de amanhã e anotar onde parou.' : 'Diga o que fez à tarde, escolha as 3 missões de amanhã e anote onde parou.' };
      if (!plano.value) return { k: 'escolher', c: '#F2A24A', t: 'Escolha as missões de hoje', s: podeTrocar() ? 'Até as 11h elas valem XP.' : 'Depois das 11h não valem XP, mas ajudam a manter o foco.' };
      if (hIni.value && !marcada(hIni.value) && m < 12 * 60 + 30) return { k: 'confirmar', c: '#F2A24A', t: 'Confirme as missões de hoje', s: 'Troque se algo mudou desde ontem.' };
      if (m >= 12 * 60 + 30 && !W.checkinFeito(horas.value, hoje, 'manha')) return { k: 'manha', c: '#E2B6C4', t: 'O que você fez de manhã?', s: 'Check-in de 1 minuto, das 09:30 às 12:30. As horas entram sozinhas. +10 XP.' };
      if (m >= 16 * 60 && m < 17 * 60 && mi && !vistos.cafe) return { k: 'cafe', c: '#6FB7E0', t: 'Pausa para o café. A missão andou?', s: mi.titulo };
      if (m >= 17 * 60 && prazosAm.value.length && !vistos['pz' + prazosAm.value[0].id]) return { k: 'prazo', c: '#F3A39A', t: prazosAm.value.length === 1 ? '1 prazo vence amanhã' : prazosAm.value.length + ' prazos vencem amanhã', s: prazosAm.value[0].titulo, tarefa: prazosAm.value[0] };
      if (mi) return { k: 'missao', c: '#B08AD8', t: mi.titulo, s: 'Sua missão agora. ' + (W.TIPOS[mi.tipo]?.n || '') + '.', tarefa: mi };
      return { k: 'livre', c: '#8FC27A', t: 'Missões do dia prontas', s: 'O que vier agora é lucro. Veja o Quadro se quiser adiantar algo.' };
    });
    async function confirmarMis() { if (await podeConcluir('r27-abrir', hIni.value, hoje, false)) { await marcar(hoje, 'r27-abrir', hIni.value, 'f'); avisar('Bom trabalho'); } }
    async function fecharDia() {
      if (hFim.value && !marcada(hFim.value)) { if (!(await podeConcluir('r27-abrir', hFim.value, hoje, false))) return; await marcar(hoje, 'r27-abrir', hFim.value, 'f'); }
      if (W.checkinFeito(horas.value, hoje, 'tarde')) abrirEnc(false); else abrirCk('tarde', true);
    }
    async function andou() { const t = missaoAgora.value; visto('cafe'); if (t?.status === 'afazer') await W.moverTarefa(t, 'fazendo'); avisar('Boa, segue nela'); }
    const tv = reactive({ aberto: false, t: null, txt: '' });
    const travou = () => Object.assign(tv, { aberto: true, t: missaoAgora.value, txt: '' });
    async function salvarTv() { if (!tv.txt.trim()) return avisar('Escreva o que travou'); await W.salvarTarefa({ ...tv.t, notas: [tv.t.notas, fd(hoje) + ' travou: ' + tv.txt.trim()].filter(Boolean).join('\n') }); visto('cafe'); tv.aberto = false; avisar('Anotado na tarefa'); }
    function prazoAmanha() { const id = acao.value.tarefa.id; abrirEnc(false); if (!enc.ids.includes(id) && enc.ids.length < 3) enc.ids.push(id); }
    // lembretes do dia (os mesmos de Ajustes › Notificações)
    const notif = vivo(() => N.lerCfg(), null), notifAqui = N.inscrito();
    const lembretes = computed(() => (!notif.value || !util.value ? [] : ['missoes', 'checkin', 'cafe', 'prazos', 'encerrar', ...(sexta ? ['revisao'] : [])].map((k) => { const h = N.horaNoDia(k, notif.value.itens[k].h, hoje); return { k, h, n: N.LEMBRETES.find((l) => l.k === k).n, on: notif.value.itens[k].on, foi: paraMin(h) <= relogio.value }; }).sort((a, b) => a.h.localeCompare(b.h))));
    async function alternarLem(l) { const c = JSON.parse(JSON.stringify(notif.value)); c.itens[l.k].on = !l.on; await N.salvarCfg(c); avisar(l.on ? 'Lembrete desligado' : 'Lembrete ligado'); }
    const irNotif = () => { sessionStorage.setItem('cfgSec', 'notif'); location.hash = 'mais'; };

    return { util, diaSem, folgaHoje, folgas, nf, porFolga, marcarFolga, acao, confirmarMis, fecharDia, andou, tv, travou, salvarTv, prazoAmanha, visto, lembretes, alternarLem, notifAqui, irNotif, hoje, aba, irAba, tarefas, plano, mis, valeXp, podeTrocar, atrasadas, fazendo, caixa, detox, definidoTxt, alternarFeita, virarTarefa, virarRapido, descartar,
      ed, nova, editar, edHora, edTempo, edMais, edSoma, edSobre, diaTxt: (d) => DS[new Date(d + 'T12:00').getDay()] + ' ' + fd(d), salvarEd, excluirEd, mover, rp, abrirRp, salvarRp, filtro, colunas, enc, candidatas, abrirEnc, marcarEnc, addNova, salvarEnc,
      agoraAg, hhmm, ck, ckItens, abrirCk, ckHoras, ckSoma, ckSobre, ckOk, ckHora, ckTempo, ckMais, ckMenos, ckMarcar, ckAdd, salvarCk, dm, abrirDm, salvarDm, trocarPor, ORIGENS: W.ORIGENS, diasLongos, mediaSem, topTarefas,
      semanaDias, porTipoSem, mxSem, hr, abrirHr, salvarHr, revAtual, rv, abrirRv, salvarRv, ehFimSemana, metasProf, irMetas,
      P: W.PRIORIDADES, TIPOS: W.TIPOS, STATUS: W.STATUS, fd, hm};
  },
  template: `
  <section class="pilha fz of">
    <div class="seg-visao fz-abas of-abas" role="tablist" aria-label="Seções do Trabalho"><button v-for="[k, n] in [['hoje','Hoje'],['agenda','Agenda'],['quadro','Quadro'],['semana','Semana']]" :key="k" role="tab" :aria-selected="String(aba===k)" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}</button></div>

    <!-- HOJE -->
    <div v-if="aba==='hoje'" class="tb-grid">
      <div class="tb-col">
        <section class="pdia-agora" :style="{ '--c': acao.c }">
          <h2>{{ acao.t }}</h2><p>{{ acao.s }}</p>
          <div v-if="!['folga','fim','antes','livre'].includes(acao.k)" class="pdia-bts">
            <template v-if="acao.k==='confirmar'"><button class="btn primario" @click="confirmarMis">Confirmar e começar</button><button class="btn" @click="abrirEnc(true)">Trocar</button></template>
            <button v-else-if="acao.k==='escolher'" class="btn primario" @click="abrirEnc(true)">Escolher</button>
            <button v-else-if="acao.k==='manha'" class="btn primario" @click="abrirCk('manha')">Fazer o check-in</button>
            <template v-else-if="acao.k==='cafe'"><button class="btn primario" @click="andou">Andou</button><button class="btn" @click="travou">Travou</button></template>
            <template v-else-if="acao.k==='prazo'"><button class="btn primario" @click="prazoAmanha">Pôr nas missões de amanhã</button><button class="btn" @click="abrirRp(acao.tarefa)">Mudar o prazo</button><button class="btn" @click="visto('pz' + acao.tarefa.id)">Está no controle</button></template>
            <button v-else-if="acao.k==='fechar'" class="btn primario" @click="fecharDia">Fechar o dia</button>
            <button v-else-if="acao.k==='revisao'" class="btn primario" @click="abrirRv">Fazer a revisão</button>
            <button v-else-if="acao.k==='missao'" class="btn primario" @click="alternarFeita(acao.tarefa)">Concluir</button>
          </div>
          <p v-if="agoraAg">{{ agoraAg.agora ? 'Agora na agenda' : 'Na agenda' }}: <b>{{ agoraAg.t.titulo }}</b>, {{ agoraAg.aberto ? 'desde ' + hhmm(agoraAg.ini) : hhmm(agoraAg.ini) + ' às ' + hhmm(agoraAg.ini + agoraAg.dur) }}</p>
        </section>
        <button v-if="diaSem" class="fz-link" @click="folgaHoje">{{ util ? 'Hoje é folga' : 'Vou trabalhar hoje' }}</button>
        <section v-if="atrasadas.length" class="fz-card of-atraso">
          <h2 class="tb-h">Atrasadas</h2>
          <div v-for="t in atrasadas" :key="t.id" class="fz-it of-at"><span class="fz-vn"><b>{{ t.titulo }}</b><small>prazo {{ fd(t.prazo) }}{{ t.vezesReplanejada ? ' · replanejada ' + t.vezesReplanejada + '×' : '' }}</small></span><button class="fz-btn" @click="abrirRp(t)">Replanejar</button></div>
        </section>
        <section v-if="util || mis" class="fz-card">
          <div class="fz-tl"><h2 class="tb-h">Missões de hoje</h2><b class="pdia-n">{{ mis ? mis.feitas + '/' + mis.total : '0' }}</b></div>
          <p v-if="!mis || !mis.its.length" class="fz-mut">Sem missões para hoje.</p>
          <div v-for="t in (mis ? mis.its : [])" :key="t.id" class="fz-t" :class="{ ok: t.status==='feito' }"><button class="fz-ck" :aria-pressed="String(t.status==='feito')" :aria-label="(t.status==='feito' ? 'Desmarcar ' : 'Marcar ') + t.titulo" @click="alternarFeita(t)">{{ t.status==='feito' ? '✓' : '' }}</button><button class="fz-vn tb-ed" @click="editar(t)"><b>{{ t.titulo }}</b><small>{{ TIPOS[t.tipo] ? TIPOS[t.tipo].n : '' }}{{ t.prazo ? ' · prazo ' + fd(t.prazo) : '' }}</small></button></div>
          <small v-if="plano && plano.ondeParei" class="fz-mut">Onde parei: {{ plano.ondeParei }}</small>
          <small v-if="plano" class="fz-mut">{{ definidoTxt }}. {{ valeXp ? 'Cumprir todas: +60 XP.' : 'Não valem XP.' }} <button v-if="podeTrocar()" class="fz-link" @click="abrirEnc(true)">trocar</button></small>
          <small v-if="caixa.length" class="fz-mut">{{ caixa.length }} {{ caixa.length === 1 ? 'anotação esperando' : 'anotações esperando' }}. Você organiza ao fechar o dia.</small>
          <small v-if="detox" class="fz-mut">📵 {{ detox.atual }} {{ detox.atual === 1 ? 'dia' : 'dias' }} sem celular no trabalho</small>
        </section>
      </div>
      <section v-if="lembretes.length" class="fz-card"><h2 class="tb-h">Lembretes de hoje</h2>
        <div v-for="l in lembretes" :key="l.k" class="tb-lem" :class="{ foi: l.foi }"><span class="pdia-n">{{ l.h }}</span><span>{{ l.n }}</span><label class="ap-sw"><input type="checkbox" :checked="l.on" @change="alternarLem(l)" :aria-label="'Lembrete das ' + l.h + ': ' + l.n"><i></i></label></div>
        <p v-if="!notifAqui" class="tb-aviso">As notificações não estão ativas neste aparelho. <button class="fz-link" @click="irNotif">Ativar em Ajustes › Notificações</button></p>
        <p v-else class="fz-mut">Chegam em todos os aparelhos com notificação ativa. Horários em Ajustes › Notificações.</p>
      </section>
    </div>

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
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et of">REVISÃO DA SEMANA</span><small>{{ revAtual ? 'feita ✓' : 'sexta às 20:30' }}</small></div>
        <template v-if="revAtual"><div class="fz-l"><span>Entreguei</span><b class="of-txt">{{ revAtual.entreguei || '—' }}</b></div><div class="fz-l"><span>Travou</span><b class="of-txt">{{ revAtual.travou || '—' }}</b></div><div class="fz-l"><span>Semana que vem</span><b class="of-txt">{{ revAtual.proxima || '—' }}</b></div></template>
        <small v-else class="fz-mut">5 minutos: o que entregou, o que travou e o que vem. Feita = baú.</small>
        <button class="btn" :class="{ primario: !revAtual && ehFimSemana }" @click="abrirRv">{{ revAtual ? 'Editar a revisão' : 'Fazer a revisão' }}</button>
      </section>
      <section class="fz-card">
        <span class="tj-et of">FOLGAS E FERIADOS</span>
        <small class="fz-mut">Nos dias ligados o trabalho sai da Rotina e os lembretes dele não tocam.</small>
        <div v-for="x in folgas.slice(0, 3)" :key="x.d" class="tb-lem"><span class="pdia-n">{{ fd(x.d) }}</span><span>{{ x.nome }}</span><label class="ap-sw"><input type="checkbox" :checked="x.on" @change="marcarFolga(x.d, !x.on)" :aria-label="x.nome + ', ' + fd(x.d) + ': sem trabalho'"><i></i></label></div>
        <details v-if="folgas.length > 3"><summary class="fz-mut">Ver as outras {{ folgas.length - 3 }}</summary><div v-for="x in folgas.slice(3)" :key="x.d" class="tb-lem"><span class="pdia-n">{{ fd(x.d) }}</span><span>{{ x.nome }}</span><label class="ap-sw"><input type="checkbox" :checked="x.on" @change="marcarFolga(x.d, !x.on)" :aria-label="x.nome + ', ' + fd(x.d) + ': sem trabalho'"><i></i></label></div></details>
        <form class="dx-gat-add" @submit.prevent="porFolga"><input type="date" v-model="nf.d" :min="hoje" aria-label="Dia da folga"><input v-model="nf.nome" placeholder="Motivo (opcional)" aria-label="Motivo da folga"><button class="btn" type="submit">Pôr</button></form>
      </section>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et of">METAS PROFISSIONAIS</span><button class="fz-link" @click="irMetas">Metas ›</button></div>
        <p v-if="!metasProf.length" class="fz-mut">Crie em Metas (promoção, certificação, portfólio, canal de vídeos…) e elas aparecem aqui.</p>
        <div v-for="m in metasProf" :key="m.id" class="fz-l"><span>{{ m.nome }}</span><b class="fz-mut">{{ m.fim ? 'até ' + fd(m.fim) : '' }}</b></div>
      </section>
    </template>

    <button v-if="aba !== 'agenda'" class="fab of-fab" aria-label="Anotar algo do trabalho" @click="abrirDm">+</button>

    <Modal v-if="ck.aberto" :titulo="ck.per === 'manha' ? 'O que você fez de manhã?' : 'O que você fez à tarde?'" @fechar="ck.aberto=false">
      <p class="suave">{{ ck.per === 'manha' ? '09:30 às 12:30' : 'das 13:30 até agora' }} · {{ hm(ck.total) }}. O que estava na agenda já vem marcado. Ajuste o começo e o fim, ou digite só o tempo; o que você não mexer divide o que sobra.</p>
      <template v-for="t in ckItens" :key="t.id"><button class="ck-it" :class="{ on: ck.sel.includes(t.id) }" :aria-pressed="ck.sel.includes(t.id)" @click="ckMarcar(t.id)"><span class="fz-ck">{{ ck.sel.includes(t.id) ? '✓' : '' }}</span><span><b>{{ t.titulo }}</b><small>{{ TIPOS[t.tipo] ? TIPOS[t.tipo].n : '' }}{{ ck.plan[t.id] ? ' · estava na agenda' : '' }}</small></span><span v-if="ck.sel.includes(t.id)" class="ck-h">{{ hm(ckHoras[t.id] || 0) }}</span></button>
        <div v-if="ck.sel.includes(t.id)" class="ck-per">
          <div v-for="(p, k) in ck.pers[t.id]" :key="k" class="ck-pl"><label>De<input type="time" :value="p[0] == null ? '' : hhmm(p[0])" @change="ckHora(t.id, k, 0, $event.target.value)" :aria-label="'Começo de ' + t.titulo"></label><label>até<input type="time" :value="p[1] == null ? '' : hhmm(p[1])" @change="ckHora(t.id, k, 1, $event.target.value)" :aria-label="'Fim de ' + t.titulo"></label><label>Tempo<input type="text" :value="ckOk(p) ? hm(p[1] - p[0]) : ''" placeholder="1h30" @change="ckTempo(t.id, k, $event.target)" :aria-label="'Tempo de ' + t.titulo"></label><button v-if="ck.pers[t.id].length > 1" class="ck-x" aria-label="Tirar este período" @click="ckMenos(t.id, k)">×</button></div>
          <button class="fz-link" @click="ckMais(t.id)">+ outro período</button>
        </div></template>
      <form class="dx-gat-add" style="margin-top:8px" @submit.prevent="ckAdd"><input v-model="ck.nova" placeholder="Outra coisa (fora do quadro)" aria-label="Outra coisa"><button class="btn" type="submit">Pôr</button></form>
      <div class="fz-sub"><button v-for="(t, k) in TIPOS" :key="k" class="chip" :class="{ ativo: ck.tipoNova===k }" @click="ck.tipoNova = k">{{ t.n }}</button></div>
      <p v-if="ckSobre" class="tb-aviso">Há horários sobrepostos: o mesmo tempo seria contado duas vezes.</p>
      <p v-else-if="ck.sel.length && ckSoma !== ck.total" class="suave">{{ ckSoma < ck.total ? 'Ficam ' + hm(ck.total - ckSoma) + ' sem registro.' : hm(ckSoma - ck.total) + ' além do período.' }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ck.aberto=false">Depois</button><button class="btn primario" :disabled="!ck.sel.length" @click="salvarCk">Registrar {{ hm(ckSoma) }}</button></div>
    </Modal>
    <Modal v-if="dm.aberto" :titulo="dm.trocar ? 'Sai qual missão?' : 'Anotar'" @fechar="dm.aberto=false">
      <template v-if="!dm.trocar">
        <label class="campo">O que chegou? <input v-model="dm.titulo" autofocus placeholder="ex.: atualizar a base de clientes" @keyup.enter="salvarDm"></label>
        <label class="pdia-op"><input type="checkbox" v-model="dm.det"> Já sei o prazo ou de quem veio</label>
        <p v-if="!dm.det" class="dica">Fica guardado para organizar ao fechar o dia.</p>
        <template v-if="dm.det">
        <span class="rotulo">De onde veio</span>
        <div class="fz-sub"><button v-for="k in ['superior','email','teams','reuniao']" :key="k" class="chip" :class="{ ativo: dm.origem===k }" @click="dm.origem = k">{{ ORIGENS[k] }}</button></div>
        <div class="grade-2"><label class="campo">Prazo <input type="date" v-model="dm.prazo"></label><label class="campo">Tipo <select v-model="dm.tipo"><option v-for="(t, k) in TIPOS" :key="k" :value="k">{{ t.n }}</option></select></label></div>
        <button class="ck-it" :class="{ on: dm.urgente }" :aria-pressed="dm.urgente" @click="dm.urgente = !dm.urgente"><span class="fz-ck">{{ dm.urgente ? '✓' : '' }}</span><span><b>Urgente</b><small>entra hoje no lugar de uma missão, sem perder XP</small></span></button>
        </template>
        <div class="acoes"><span class="espaco"></span><button class="btn" @click="dm.aberto=false">Cancelar</button><button class="btn primario" @click="salvarDm">Guardar</button></div>
      </template>
      <template v-else>
        <p class="suave">"{{ dm.titulo }}" entra nas missões de hoje. A que sair volta para o Quadro.</p>
        <button v-for="t in (mis ? mis.its : [])" :key="t.id" class="ck-it" @click="trocarPor(t.id)"><span class="fz-ck"></span><span><b>{{ t.titulo }}</b></span></button>
        <div class="acoes"><span class="espaco"></span><button class="btn" @click="dm.aberto=false">Agora não (fica no Quadro)</button></div>
      </template>
    </Modal>
    <Modal v-if="tv.aberto" titulo="O que travou?" @fechar="tv.aberto=false">
      <p class="suave">{{ tv.t.titulo }}</p>
      <label class="campo">Em uma frase <input v-model="tv.txt" autofocus placeholder="ex.: falta o acesso à base" @keyup.enter="salvarTv"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="tv.aberto=false">Cancelar</button><button class="btn primario" @click="salvarTv">Anotar</button></div>
    </Modal>
    <Modal v-if="ed.aberto" :titulo="ed.v.id ? 'Editar tarefa' : 'Nova tarefa'" @fechar="ed.aberto=false">
      <label class="campo">Tarefa <input v-model="ed.v.titulo" autofocus></label>
      <div class="grade-2"><label class="campo">Prioridade <select v-model="ed.v.prioridade"><option v-for="(p, k) in P" :key="k" :value="k">{{ p.n }}</option></select></label><label class="campo">Prazo <input type="date" v-model="ed.v.prazo"></label></div>
      <div class="grade-2"><label class="campo">Tipo <select v-model="ed.v.tipo"><option v-for="(t, k) in TIPOS" :key="k" :value="k">{{ t.n }}</option></select></label><label class="campo">Situação <select v-model="ed.v.status"><option v-for="(n, k) in STATUS" :key="k" :value="k">{{ n }}</option><option value="caixa">Caixa de entrada</option></select></label></div>
      <label class="campo">De onde veio <select v-model="ed.v.origem"><option value="">—</option><option v-for="(n, k) in ORIGENS" :key="k" :value="k">{{ n }}</option></select></label>
      <div class="ed-tt"><span class="rotulo">Tempo trabalhado</span><b v-if="edSoma">{{ hm(edSoma) }}</b></div>
      <div v-for="(l, k) in ed.h" :key="k" class="ed-per"><small v-if="l.ck">{{ diaTxt(l.data) }} · {{ l.ck }}</small><input v-else type="date" v-model="l.data" :max="hoje" aria-label="Dia">
        <div class="ck-pl"><label>De<input type="time" :value="l.ini == null ? '' : hhmm(l.ini)" @change="edHora(l, 'ini', $event.target.value)"></label><label>até<input type="time" :value="l.fim == null ? '' : hhmm(l.fim)" @change="edHora(l, 'fim', $event.target.value)"></label><label>Tempo<input type="text" :value="l.min ? hm(l.min) : ''" placeholder="1h30" @change="edTempo(l, $event.target)"></label><button class="ck-x" aria-label="Tirar este período" @click="ed.h.splice(k, 1)">×</button></div></div>
      <p v-if="edSobre" class="tb-aviso">Há horários sobrepostos: o mesmo tempo seria contado duas vezes.</p>
      <button class="fz-link" @click="edMais">+ período</button>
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
