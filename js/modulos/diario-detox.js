// Detox: hábitos a abandonar, tempo de tela e o ano em grade (área própria desde a v2.21.0; o Diário saiu).
import { ref, computed, reactive, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import * as X from '../servicos/detox-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import { lerDuracao, hm } from '../servicos/estudos-servico.js';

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
      <small>O app não lê o celular sozinho: copie os números do "Bem-estar digital" à noite. O lembrete "Tempo de tela" avisa às 21:30 se faltar.</small></section>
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
