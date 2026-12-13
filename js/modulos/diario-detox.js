// Diário › Detox (hábitos a abandonar, tempo de tela, ano em grade) e Diário › Ocorrências (cifradas).
import { ref, computed, reactive, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import * as X from '../servicos/detox-servico.js';
import * as D from '../servicos/diario-servico.js';
import * as C from '../servicos/cripto-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import { lerDuracao, hm } from '../servicos/estudos-servico.js';
import { Cadeado } from './diario-form.js';

const hmTxt = (m) => (m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : m + ' min');

export const Detox = {
  components: { Modal },
  setup() {
    onMounted(() => X.garantirHabitos());
    const hoje = hojeStr();
    const habitos = vivo(async () => (await db.dHabitos.toArray()).filter((h) => !h.excluido).sort((a, b) => (a.inicio || '').localeCompare(b.inicio || '') || a.nome.localeCompare(b.nome)), []);
    const recaidas = vivo(() => db.dRecaidas.toArray(), []);
    // v2.5.8: dá para registrar o dia anterior (esqueceu de marcar ontem)
    const ontem = somaDias(hoje, -1), dia = ref('hoje');
    const dataSel = computed(() => (dia.value === 'ontem' ? ontem : hoje));
    const quando = computed(() => (dia.value === 'ontem' ? 'ontem' : 'hoje'));
    const telas = vivo(async () => (await db.dTela.where('id').anyOf([hoje, ontem]).toArray()).filter((t) => !t.excluido), []);
    const telaHoje = computed(() => telas.value.find((t) => t.id === dataSel.value) || null);
    const recaiuEm = (x) => recaidas.value.some((r) => !r.excluido && r.id === x.h.id + '|' + dataSel.value);
    const lista = computed(() => habitos.value.map((h) => ({ h, e: X.estadoHabito(h, recaidas.value, hoje) })));
    const ano = ref(null); const novo = ref(''); const criando = ref(false);
    // ano em 12 mini-calendários (domingo primeiro), legível no celular
    const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const mesesGrade = computed(() => { const g = grade.value; if (!g) return []; const out = MES.map((n) => ({ n, dias: [] }));
      for (const d of g.dias) { if (!d.d) continue; const m = +d.d.slice(5, 7) - 1; if (!out[m].dias.length) { const off = new Date(d.d + 'T12:00').getDay(); for (let k = 0; k < off; k++) out[m].dias.push({ st: 'fora' }); } out[m].dias.push(d); }
      return out; });
    const grade = computed(() => { if (!ano.value) return null; const x = lista.value.find((l) => l.h.id === ano.value); return x ? { nome: x.h.nome, ...X.gradeAno(x.h, x.e.rs, hoje.slice(0, 4), hoje) } : null; });
    const tela = reactive({ abrir: false, cel: 0, red: 0 });
    const abrirTela = () => { tela.cel = telaHoje.value?.celular ? hm(telaHoje.value.celular) : ''; tela.red = telaHoje.value?.redes ? hm(telaHoje.value.redes) : ''; tela.abrir = true; };
    async function salvarTela() { const c = tela.cel === '' ? 0 : lerDuracao(tela.cel), r = tela.red === '' ? 0 : lerDuracao(tela.red); if (isNaN(c) || isNaN(r)) return avisar('Use 220, 3h40 ou 1h30min1s'); await X.salvarTela(dataSel.value, Math.round(c), Math.round(r)); tela.abrir = false; avisar('Tempo de tela salvo'); }
    async function recair(x) {
      const d = dataSel.value, q = quando.value;
      if (recaiuEm(x)) { await X.desfazerRecaida(x.h.id, d); return avisar('Recaída de ' + q + ' desfeita'); }
      if (!await confirmar({ titulo: 'Recaiu ' + q + ' em "' + x.h.nome + '"?', texto: 'O contador recomeça a partir do dia seguinte. Nada é tirado do jogo: só o próximo baú fica mais longe.', ok: 'Registrar' })) return;
      await X.recair(x.h.id, d); avisar(q === 'hoje' ? 'Registrado. Amanhã é dia 1 de novo.' : 'Recaída de ontem registrada.');
    }
    async function criar() { if (!novo.value.trim()) return; await X.novoHabito(novo.value); novo.value = ''; criando.value = false; avisar('Hábito adicionado'); }
    async function apagar(x) { if (!await confirmar({ titulo: 'Remover "' + x.h.nome + '"?', texto: 'Some da lista (as recaídas registradas ficam guardadas).', ok: 'Remover', perigo: true })) return; await X.excluirHabito(x.h.id); ano.value = null; }
    return { dia, quando, ontemTxt: ontem.slice(8) + '/' + ontem.slice(5, 7), recaiuEm, lista, telaHoje, tela, abrirTela, salvarTela, recair, ano, grade, mesesGrade, novo, criando, criar, apagar, hmTxt, META: X.META_TELA };
  },
  template: `
  <div class="f3">
    <div class="dx-dia" role="tablist" aria-label="Dia a registrar"><button role="tab" :aria-selected="dia === 'hoje'" :class="{ on: dia === 'hoje' }" @click="dia = 'hoje'">Hoje</button><button role="tab" :aria-selected="dia === 'ontem'" :class="{ on: dia === 'ontem' }" @click="dia = 'ontem'">Ontem · {{ ontemTxt }}</button></div>
    <section class="f3-card"><div class="f3-cab"><span class="tj-et">TEMPO DE TELA {{ quando.toUpperCase() }}</span><button class="fc-link" @click="abrirTela">{{ telaHoje ? 'editar' : 'registrar' }}</button></div>
      <div class="dx-tela">
        <div><small>CELULAR</small><b>{{ telaHoje ? hmTxt(telaHoje.celular) : '–' }}</b><small v-if="telaHoje" :class="telaHoje.celular > META.celular ? 'neg' : 'ok'">meta {{ hmTxt(META.celular) }}{{ telaHoje.celular > META.celular ? ' · passou ' + hmTxt(telaHoje.celular - META.celular) : ' · ok' }}</small></div>
        <div><small>REDES SOCIAIS</small><b>{{ telaHoje ? hmTxt(telaHoje.redes) : '–' }}</b><small v-if="telaHoje" :class="telaHoje.redes > META.redes ? 'neg' : 'ok'">meta {{ hmTxt(META.redes) }}{{ telaHoje.redes > META.redes ? ' · passou ' + hmTxt(telaHoje.redes - META.redes) : ' · ok' }}</small></div>
      </div>
      <small>O app não lê o celular sozinho: copie os números do "Bem-estar digital" à noite. A revisão do dia também pergunta.</small></section>
    <section class="f3-card"><div class="f3-cab"><span class="tj-et">HÁBITOS A ABANDONAR</span><button class="fc-link" @click="criando = !criando">+ hábito</button></div>
      <div v-if="criando" class="acoes"><input v-model="novo" placeholder="Ex.: Celular no banheiro" style="flex:1" aria-label="Novo hábito" @keyup.enter="criar"><button class="btn primario" @click="criar">Adicionar</button></div>
      <div v-for="x in lista" :key="x.h.id" class="dx-hab">
        <div class="f3-cab"><b>{{ x.h.nome }}</b><b class="dx-dias" :class="recaiuEm(x) ? 'neg' : x.e.atual >= 7 ? 'ok' : 'alerta'">{{ x.e.atual }} dia{{ x.e.atual === 1 ? '' : 's' }}</b></div>
        <small>{{ recaiuEm(x) ? 'recaiu ' + quando : 'sem recair ' + quando }} · recorde {{ x.e.recorde }} dia{{ x.e.recorde === 1 ? '' : 's' }}{{ x.e.novoRecorde ? ' · novo recorde!' : '' }}</small>
        <div class="dx-14"><i v-for="d in x.e.ult14" :key="d.d" :class="d.st" :title="d.d"></i></div>
        <div class="dx-bts"><button class="tj-btn2" :class="{ neg: !recaiuEm(x) }" @click="recair(x)">{{ recaiuEm(x) ? 'Desfazer recaída de ' + quando : 'Recaí ' + quando }}</button><button class="tj-btn2" @click="ano = ano === x.h.id ? null : x.h.id">{{ ano === x.h.id ? 'Fechar o ano' : 'Ver o ano' }}</button></div>
      </div></section>
    <section v-if="grade" class="f3-card"><span class="tj-et">{{ grade.nome.toUpperCase() }} · {{ new Date().getFullYear() }}</span>
      <div class="dx-meses"><div v-for="m in mesesGrade" :key="m.n" class="dx-mes"><b>{{ m.n }}</b><div class="dx-g"><i v-for="(d, i) in m.dias" :key="i" :class="d.st" :title="d.d ? d.d.split('-').reverse().join('/') : ''"></i></div></div></div>
      <small>Verde = dia limpo · vermelho = recaída · cinza = antes de começar ou ainda por vir. {{ grade.limpos }} dias limpos no ano.</small>
      <button class="fc-link" style="align-self:flex-start;color:#E8695C" @click="apagar(lista.find((l) => l.h.id === ano))">Remover este hábito</button></section>
    <section class="f3-card f3-jogo"><span class="tj-et">NO JOGO</span><small>Cada 7 dias limpos num hábito rende um baú. Uma semana e um mês limpos viram troféus. Recair não tira nada: o contador só recomeça.</small></section>
    <Modal v-if="tela.abrir" :titulo="'Tempo de tela de ' + quando" @fechar="tela.abrir = false">
      <label class="campo">Celular<input v-model="tela.cel" type="text" placeholder="ex.: 3h40 ou 220"></label>
      <label class="campo">Redes sociais<input v-model="tela.red" type="text" placeholder="ex.: 1h30min1s"></label>
      <p class="dica ajuda">Ex.: 3h40 = 220 minutos.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="tela.abrir = false">Cancelar</button><button class="btn primario" @click="salvarTela">Salvar</button></div>
    </Modal>
  </div>`
};

export const Ocorrencias = {
  components: { Modal, Cadeado },
  setup() {
    const estado = computed(() => D.estado());
    const lista = vivo(async () => { void C.estado.aberto; return (await db.dOcorr.toArray()).filter((o) => !o.excluido && !o._bloq).sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || ''))); }, []);
    const diario = vivo(async () => { void C.estado.aberto; return D.lista(); }, []);
    const pad = computed(() => X.padroes(lista.value, [], diario.value));
    const ed = ref(null);
    const novo = () => { const d = new Date(); ed.value = { data: hojeStr(), hora: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), tipo: X.TIPOS_OCORR[0], outro: '', intensidade: 3, oQue: '', gatilhos: [], ajudou: '' }; };
    // gatilhos: os padrão + os que você já usou (ficam só dentro dos registros, cifrados) + os novos deste registro
    const gatilhos = computed(() => { const s = new Set(X.GATILHOS); for (const o of lista.value) for (const g of o.gatilhos || []) s.add(g); for (const g of ed.value?.gatilhos || []) s.add(g); return [...s]; });
    const novoGat = ref('');
    const addGat = () => { const g = novoGat.value.trim().toLowerCase(); if (!g) return; if (!ed.value.gatilhos.includes(g)) ed.value.gatilhos.push(g); novoGat.value = ''; };
    const alternar = (g) => { const l = ed.value.gatilhos, i = l.indexOf(g); if (i >= 0) l.splice(i, 1); else l.push(g); };
    async function salvar() { const v = ed.value; if (v.tipo === 'outro' && !v.outro.trim()) return avisar('Diga o tipo'); await X.salvarOcorr({ ...v, tipo: v.tipo === 'outro' ? v.outro.trim() : v.tipo }); ed.value = null; avisar('Registrado'); }
    async function excluir() { if (!await confirmar({ titulo: 'Excluir este registro?', ok: 'Excluir', perigo: true })) return; await X.excluirOcorr(ed.value.id); ed.value = null; }
    const fmt = (s) => new Date(s + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
    return { estado, lista, pad, ed, novo, alternar, salvar, excluir, fmt, TIPOS: X.TIPOS_OCORR, GATILHOS: gatilhos, novoGat, addGat };
  },
  template: `
  <div class="f3">
    <Cadeado v-if="estado === 'bloqueado'" class="cartao"></Cadeado>
    <template v-else>
      <button class="tj-btn f3-salvar" @click="novo">+ Registrar o que aconteceu</button>
      <section class="f3-card"><span class="tj-et">PADRÕES DOS ÚLTIMOS 30 DIAS</span>
        <p v-if="!pad.n" class="dica">Nenhum registro ainda. Registrar logo depois ajuda a enxergar o que dispara cada episódio.</p>
        <template v-else><p>{{ pad.n }} ocorrência{{ pad.n > 1 ? 's' : '' }}{{ pad.sonoRuim ? ' · ' + pad.sonoRuim + ' em dias de sono ruim' : '' }}{{ pad.tarde ? ' · ' + pad.tarde + ' entre 14h e 18h' : '' }}{{ pad.noite ? ' · ' + pad.noite + ' depois das 22h' : '' }}.</p>
          <small v-if="pad.gat">Gatilho mais comum: <b>{{ pad.gat[0] }}</b> ({{ pad.gat[1] }}×).<template v-if="pad.aj"> Depois, o mais comum: <b>{{ pad.aj[0] }}</b>.</template></small></template></section>
      <section v-if="lista.length" class="f3-card">
        <button v-for="o in lista" :key="o.id" class="dx-oc" @click="ed = JSON.parse(JSON.stringify({ ...o, outro: '' }))">
          <span class="f3-cab"><b>{{ o.tipo }}</b><small>{{ fmt(o.data) }}{{ o.hora ? ' · ' + o.hora : '' }}</small></span>
          <span v-if="o.oQue">{{ o.oQue }}</span><small v-if="o.gatilhos && o.gatilhos.length">gatilhos: {{ o.gatilhos.join(', ') }}</small><small v-if="o.ajudou" class="ok">depois: {{ o.ajudou }}</small></button></section>
      <p class="dica ajuda">Cifrado com a senha de Finanças, como o Diário. Não entra no jogo: é só para você enxergar padrões (e, se quiser, levar na avaliação de TDAH).</p>
    </template>
    <Modal v-if="ed" :titulo="ed.id ? 'Editar registro' : 'O que aconteceu?'" @fechar="ed = null">
      <label class="campo">Tipo<select v-model="ed.tipo"><option v-for="t in TIPOS" :key="t" :value="t">{{ t }}</option><option v-if="ed.id && !TIPOS.includes(ed.tipo)" :value="ed.tipo">{{ ed.tipo }}</option><option value="outro">Outro…</option></select></label>
      <label v-if="ed.tipo === 'outro'" class="campo">Qual?<input v-model="ed.outro"></label>
      <div class="acoes" style="gap:8px"><label class="campo" style="flex:1">Dia<input v-model="ed.data" type="date"></label><label class="campo" style="flex:1">Hora<input v-model="ed.hora" type="time"></label></div>
      <label class="campo">Intensidade: {{ ed.intensidade }} de 5<input v-model.number="ed.intensidade" type="range" min="1" max="5"></label>
      <label class="campo">O que aconteceu<textarea v-model="ed.oQue" rows="2"></textarea></label>
      <div class="campo">Gatilhos<div class="di-tags dx-gat"><button v-for="g in GATILHOS" :key="g" type="button" :class="{ on: ed.gatilhos.includes(g) }" @click="alternar(g)">{{ g }}</button></div>
        <form class="dx-gat-add" @submit.prevent="addGat"><input v-model="novoGat" placeholder="+ outro gatilho" aria-label="Novo gatilho"><button class="btn" type="submit">Pôr</button></form></div>
      <label class="campo">O que aconteceu depois<input v-model="ed.ajudou" placeholder="Ex.: parei e saí para andar · perdi a tarde · consegui voltar"></label>
      <div class="acoes"><button v-if="ed.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </div>`
};
