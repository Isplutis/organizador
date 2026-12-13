// Alemão (Fase 10 · "Frequência estrangeira"): Hoje | Vocabulário (Revisar, Palavras, Frases do dia) | Gramática | Imersão (registro, Materiais) | Trilha (Unidades, Progresso, Score)
import { ref, reactive, computed, inject, watch } from '../../lib/vue.esm-browser.prod.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as I from '../servicos/idiomas-servico.js';
import { GRAMATICA_DE } from '../dados/gramatica-de.js';
import { Teclas, Falar, Artigo, EditorItem, CapturaRapida } from './duo-comum.js';
import Treino from './duo-treino.js';
import { Materiais } from './estudos-materiais.js';
import { db, vivo } from '../db.js';
import * as FR from '../servicos/frentes-servico.js';
import Ofensiva from './duo-ofensiva.js';
import DuoHoje from './duo-hoje.js';
import { somaDias as somaR } from '../servicos/rotina-servico.js';

const SUBS = [['unidades', '📚', 'Unidades'], ['palavras', '🔤', 'Palavras'], ['treinar', '🎯', 'Treinar'], ['gramatica', '📐', 'Gramática'], ['diario', '📔', 'Diário'], ['progresso', '📈', 'Progresso'], ['materiais', '🔗', 'Materiais']];
const NIVEIS = ['A1', 'A1–A2', 'A2–B1'];
// abas de cima e as sub-seções de cada uma (as sub-seções antigas continuam, só mudaram de lugar)
const TABS = [['hoje', 'Hoje'], ['estudar', 'Estudar'], ['imersao', 'Imersão'], ['progresso', 'Progresso']]; // v2.5.7: 4 abas no mesmo padrão do Xadrez
const SUBTABS = { estudar: [['treinar', 'Revisar'], ['palavras', 'Palavras'], ['gramatica', 'Gramática'], ['diario', 'Frases do dia']], imersao: [['imersao', 'Registro'], ['materiais', 'Materiais']], progresso: [['progresso', 'Score e ofensiva'], ['unidades', 'Unidades']] };
const TAB_DE = { hoje: 'hoje', treinar: 'estudar', palavras: 'estudar', diario: 'estudar', gramatica: 'estudar', imersao: 'imersao', materiais: 'imersao', unidades: 'progresso', progresso: 'progresso' };

export default {
  components: { Modal, Teclas, Falar, Artigo, EditorItem, CapturaRapida, Treino, Materiais, Ofensiva, DuoHoje },
  setup() {
    const idi = inject('idi'), duo = inject('duo', null);
    const sub = idi.subAlemao;
    const irSub = (k) => { sub.value = k; sessionStorage.setItem('alemaoSub', k); };
    if (!TAB_DE[sub.value]) irSub('hoje');
    const tab = computed(() => TAB_DE[sub.value] || 'hoje');
    const irTab = (t) => irSub(t === 'hoje' ? 'hoje' : SUBTABS[t][0][0]);
    // ---------- Fase 10: Hoje, imersão e Score ----------
    const imersao = vivo(() => db.lImersao.toArray(), []), scores = vivo(() => db.lScore.toArray(), []);
    const imVivas = computed(() => imersao.value.filter((x) => !x.excluido).sort((a, b) => b.data.localeCompare(a.data)));
    const minDia = computed(() => FR.minutosPorDia(imersao.value));
    const semanaMin = computed(() => { const h = idi.hoje.value, dow = new Date(h + 'T12:00').getDay(), ini = somaR(h, -dow); return Array.from({ length: 7 }, (_, i) => { const d = somaR(ini, i); return { d, min: (minDia.value[d] || 0) + (duo?.hist?.value?.find((x) => x.s === d && x.feito && !x.xadrez) ? 10 : 0), hoje: d === h, l: 'DSTQQSS'[i] }; }); });
    const totSemana = computed(() => semanaMin.value.reduce((a, x) => a + x.min, 0));
    const mxSemana = computed(() => Math.max(30, ...semanaMin.value.map((x) => x.min)));
    const imMes = computed(() => imVivas.value.filter((x) => x.data.slice(0, 7) === idi.hoje.value.slice(0, 7)).reduce((a, x) => a + (+x.minutos || 0), 0));
    const sc = computed(() => FR.scoreAtual(scores.value)), plano = computed(() => FR.planoScore(scores.value, 30, '2027-10-31', idi.hoje.value));
    const scHist = computed(() => scores.value.filter((x) => !x.excluido).sort((a, b) => a.data.localeCompare(b.data)).slice(-12));
    const scGraf = computed(() => { const L = scHist.value; if (L.length < 2) return null; const mx = 30, W = 316, H = 90; return L.map((x, i) => `${(10 + i * (W - 20) / (L.length - 1)).toFixed(0)},${(H - 10 - x.valor / mx * (H - 20)).toFixed(0)}`).join(' '); });
    const diarioHojeFeito = computed(() => idi.diario.value.some((e) => !e.excluido && e.data === idi.hoje.value && e.texto));
    const imHoje = computed(() => minDia.value[idi.hoje.value] || 0);
    const im = reactive({ aberto: false, v: {} });
    const novaIm = () => Object.assign(im, { aberto: true, v: { data: idi.hoje.value, tipo: 'podcast', titulo: '', minutos: 15, link: '' } });
    const editarIm = (x) => Object.assign(im, { aberto: true, v: { ...x } });
    async function salvarIm() { if (!im.v.titulo.trim()) return avisar('O que você ouviu, viu ou leu?'); if (!(+im.v.minutos > 0)) return avisar('Quantos minutos?'); await FR.salvarImersao({ ...im.v, titulo: im.v.titulo.trim() }); im.aberto = false; avisar('Imersão registrada 🎧'); }
    async function excluirIm() { await FR.excluirImersao(im.v.id); im.aberto = false; }
    const scEd = reactive({ aberto: false, v: '' });
    const abrirScore = () => Object.assign(scEd, { aberto: true, v: sc.value ? String(sc.value.valor).replace('.', ',') : '' });
    async function salvarSc() { try { const v = await FR.salvarScore(scEd.v, idi.hoje.value); scEd.aberto = false; avisar('Score ' + String(v).replace('.', ',') + ' salvo'); } catch (e) { avisar(e.message); } }
    // marcos de vocabulário: 25 dominadas = baú (a data fica gravada ao abrir o Alemão)
    watch(() => idi.est.value.dominados, (n) => { if (n >= 25) FR.registrarMarcosVocab(n, idi.hoje.value).catch(() => {}); }, { immediate: true });
    const proxMarco = computed(() => (Math.floor((idi.est.value.dominados || 0) / 25) + 1) * 25);
    // editores
    const ed = reactive({ item: null }); const cap = ref(false);
    const novo = (tipo = 'palavra', extra = {}) => { ed.item = { tipo, ...extra }; };
    // ---------- unidades ----------
    const uEd = reactive({ aberto: false, v: {} });
    const novaUnidade = () => { const u = idi.unidadeAtual.value; Object.assign(uEd, { aberto: true, v: { secao: u?.secao || 1, numero: u ? u.numero + 1 : 1, titulo: '', notas: '' } }); };
    const editarUnidade = (u) => Object.assign(uEd, { aberto: true, v: { ...u } });
    async function salvarUnidade() {
      if (!(+uEd.v.numero >= 0)) return avisar('Número da unidade inválido');
      if (idi.unidades.value.some((u) => !u.excluido && u.id !== uEd.v.id && +u.secao === +uEd.v.secao && +u.numero === +uEd.v.numero)) return avisar('Essa unidade já existe');
      await I.salvarUnidade(uEd.v); uEd.aberto = false;
    }
    async function excluirUnidade() { if (!(await confirmar({ titulo: 'Excluir a unidade?', texto: 'As palavras dela continuam guardadas, como “sem unidade”.', ok: 'Excluir', perigo: true }))) return; await I.excluirUnidade(uEd.v.id); uEd.aberto = false; uAberta.value = ''; }
    const uAberta = ref('');
    async function concluirU(u) { const f = u.status !== 'concluida'; await I.concluirUnidade(u, f); if (f) avisar('Unidade concluída! 🏁'); }
    const estatU = computed(() => Object.fromEntries(idi.est.value.porUnidade.map((p) => [p.u.id, p])));
    const itensDaU = (id) => idi.itens.value.filter((i) => !i.excluido && (id === '__sem' ? !i.unidadeId : i.unidadeId === id));
    const semUnidade = computed(() => itensDaU('__sem').length);
    // ---------- palavras ----------
    const f = reactive({ texto: '', tipo: 'todos', unidade: sessionStorage.getItem('alemaoFiltroU') || '', ordem: sessionStorage.getItem('alemaoOrdem') || 'recentes' });
    watch(() => f.ordem, (v) => sessionStorage.setItem('alemaoOrdem', v));
    const menuP = ref(false);
    const verPalavrasU = (id) => { f.unidade = id; f.texto = ''; f.tipo = 'todos'; gAb[id] = true; irSub('palavras'); };
    const lista = computed(() => {
      const t = I.norm(f.texto);
      return idi.itens.value.filter((i) => !i.excluido)
        .filter((i) => f.tipo === 'todos' || (f.tipo === 'completar' ? !i.completo || (i.tipo !== 'erro' && !i.traducao) : f.tipo === 'dominados' ? I.dominado(i) : i.tipo === f.tipo))
        .filter((i) => !t || [i.termo, i.traducao, i.plural, i.errado, i.certo, i.notas].some((x) => I.norm(x).includes(t)))
        .filter((i) => !f.unidade || (f.unidade === '__sem' ? !i.unidadeId : i.unidadeId === f.unidade))
        .sort(f.ordem === 'az' ? (a, b) => I.norm(a.termo || a.certo).localeCompare(I.norm(b.termo || b.certo)) : f.ordem === 'menos' ? (a, b) => I.nivel(a) - I.nivel(b) : (a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || ''));
    });
    // agrupado por unidade (a mais recente primeiro); só sem busca
    const gAb = reactive({});
    const grupos = computed(() => {
      const ord = [...idi.unidadesOrd.value].reverse();
      const out = ord.map((u) => ({ id: u.id, nome: I.nomeUnidade(u), atual: idi.unidadeAtual.value?.id === u.id, itens: lista.value.filter((i) => i.unidadeId === u.id) }));
      out.push({ id: '__sem', nome: 'Sem unidade', itens: lista.value.filter((i) => !i.unidadeId || !ord.some((u) => u.id === i.unidadeId)) });
      return out.filter((g) => g.itens.length);
    });
    const aberto = (g) => gAb[g.id] ?? (g.atual || grupos.value.length <= 2 || !!f.unidade);
    const nomeFiltroU = computed(() => (f.unidade === '__sem' ? 'Sem unidade' : I.nomeUnidade(idi.unidades.value.find((u) => u.id === f.unidade))));
    const contaTipo = computed(() => { const v = idi.itens.value.filter((i) => !i.excluido); return { todos: v.length, palavra: v.filter((i) => i.tipo === 'palavra').length, frase: v.filter((i) => i.tipo === 'frase').length, erro: v.filter((i) => i.tipo === 'erro').length, completar: v.filter((i) => !i.completo || (i.tipo !== 'erro' && !i.traducao)).length, dominados: v.filter(I.dominado).length }; });
    const bolinhas = (it) => Math.round(I.nivel(it));
    const temXadrez = computed(() => idi.unidades.value.some((u) => !u.excluido && u.titulo === 'Extra: xadrez em alemão'));
    async function baralhoXadrez() { await I.criarBaralhoXadrez(); avisar('Baralho de xadrez em alemão criado (unidade Extra)'); }
    // ---------- gramática ----------
    const gAberta = ref('');
    const nota = reactive({});
    const liberadas = computed(() => new Set(idi.gram.value.liberadas || []));
    async function liberar(id) { await I.salvarGram({ liberadas: [...liberadas.value, id] }); gAberta.value = id; }
    async function esconder(id) { await I.salvarGram({ liberadas: [...liberadas.value].filter((x) => x !== id) }); gAberta.value = ''; }
    function abrirG(id) { gAberta.value = gAberta.value === id ? '' : id; if (nota[id] == null) nota[id] = idi.gram.value.notas?.[id] || ''; }
    async function salvarNota(id) { await I.salvarGram({ notas: { ...(idi.gram.value.notas || {}), [id]: nota[id] } }); avisar('Anotação salva'); }
    const livre = reactive({ aberto: false, v: {} });
    const novaLivre = () => Object.assign(livre, { aberto: true, v: { id: 'l' + Date.now().toString(36), titulo: '', texto: '' } });
    const editarLivre = (l) => Object.assign(livre, { aberto: true, v: { ...l } });
    async function salvarLivre() { if (!livre.v.titulo.trim()) return avisar('Dê um título'); const ls = (idi.gram.value.livres || []).filter((x) => x.id !== livre.v.id); await I.salvarGram({ livres: [...ls, { ...livre.v, titulo: livre.v.titulo.trim() }] }); livre.aberto = false; }
    async function excluirLivre() { await I.salvarGram({ livres: (idi.gram.value.livres || []).filter((x) => x.id !== livre.v.id) }); livre.aberto = false; }
    // ---------- diário ----------
    const di = reactive({ id: null, texto: '', traducao: '', data: idi.hoje.value });
    const diarioHoje = computed(() => idi.diario.value.find((e) => !e.excluido && e.data === di.data));
    function carregarDia() { const e = diarioHoje.value; Object.assign(di, { id: e?.id || null, texto: e?.texto || '', traducao: e?.traducao || '' }); }
    carregarDia();
    async function salvarDiario() { if (!di.texto.trim()) return avisar('Escreva pelo menos uma frase'); di.id = await I.salvarDiario({ ...di }); avisar('Diário salvo'); }
    const previaDia = computed(() => I.marcarTexto(di.texto, idi.itens.value));
    const diarioLista = computed(() => idi.diario.value.filter((e) => !e.excluido && e.data !== di.data).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 30).map((e) => ({ e, m: I.marcarTexto(e.texto, idi.itens.value) })));
    // ---------- progresso ----------
    const metas = reactive({ aberto: false, novas: 20, rev: 20 });
    const abrirMetas = () => Object.assign(metas, { aberto: true, novas: idi.cfg.value.metaNovas, rev: idi.cfg.value.metaRevisoes });
    async function salvarMetas() { await I.salvarCfg({ metaNovas: Math.max(1, +metas.novas || 1), metaRevisoes: Math.max(1, +metas.rev || 1) }); metas.aberto = false; }
    const fd = (d) => d.split('-').reverse().slice(0, 2).join('/');
    // calendário do mês (v2.8.0): domingo a sábado, com o número do dia e ‹ › para trocar de mês
    const MESES_CAL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const calDesl = ref(0), mesCal = (d) => { calDesl.value = Math.min(0, calDesl.value + d); };
    const calMes = computed(() => {
      const h = idi.hoje.value, base = new Date(+h.slice(0, 4), +h.slice(5, 7) - 1 + calDesl.value, 1), a = base.getFullYear(), m = base.getMonth();
      const nd = new Date(a, m + 1, 0).getDate(), pre = base.getDay(), z = (n) => String(n).padStart(2, '0');
      const dias = [...Array(pre).fill(null), ...Array.from({ length: nd }, (_, i) => idi.est.value.calDia(`${a}-${z(m + 1)}-${z(i + 1)}`))];
      const ok = dias.filter((c) => c && !c.futuro);
      return { titulo: MESES_CAL[m] + ' ' + a, atual: calDesl.value === 0, dias, duo: ok.filter((c) => c.duo).length, rev: ok.reduce((t, c) => t + c.rev, 0), estudou: ok.filter((c) => c.n).length, passados: ok.length };
    });
    // sequência de dias com diário (até hoje ou ontem)
    const seqDiario = computed(() => { const ds = new Set(idi.diario.value.filter((e) => !e.excluido && e.texto).map((e) => e.data)); let d = ds.has(idi.hoje.value) ? idi.hoje.value : somaD(idi.hoje.value, -1), n = 0; while (ds.has(d)) { n++; d = somaD(d, -1); } return n; });
    const somaD = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    // conquistas: as 3 mais perto em destaque
    const verConq = ref(false);
    const proximas = computed(() => idi.est.value.conquistas.filter((c) => !c.ok).sort((a, b) => b.val / b.alvo - a.val / a.alvo).slice(0, 3));
    const outrasConq = computed(() => idi.est.value.conquistas.filter((c) => c.ok || !proximas.value.includes(c)));
    // gramática por nível
    const gramGrupos = computed(() => {
      const lib = GRAMATICA_DE.filter((g) => liberadas.value.has(g.id));
      const blq = NIVEIS.map((n) => ({ n, itens: GRAMATICA_DE.filter((g) => !liberadas.value.has(g.id) && g.nivel === n) })).filter((x) => x.itens.length);
      const outros = GRAMATICA_DE.filter((g) => !liberadas.value.has(g.id) && !NIVEIS.includes(g.nivel));
      if (outros.length) blq.push({ n: 'Outros', itens: outros });
      return { lib, blq };
    });
    return { calMes, mesCal, TABS, SUBTABS, tab, irTab, duo, imVivas, semanaMin, totSemana, mxSemana, imMes, sc, plano, scHist, scGraf, diarioHojeFeito, imHoje, im, novaIm, editarIm, salvarIm, excluirIm, scEd, abrirScore, salvarSc, proxMarco, TIPOS_IM: FR.TIPOS_IMERSAO, menuP, verPalavrasU, gAb, grupos, aberto, nomeFiltroU, seqDiario, verConq, proximas, outrasConq, gramGrupos, concluirU, idi, SUBS, sub, irSub, ed, cap, novo, uEd, novaUnidade, editarUnidade, salvarUnidade, excluirUnidade, uAberta, estatU, itensDaU, semUnidade, f, lista, contaTipo, bolinhas, temXadrez, baralhoXadrez,
      GRAMATICA_DE, gAberta, nota, liberadas, liberar, esconder, abrirG, salvarNota, livre, novaLivre, editarLivre, salvarLivre, excluirLivre,
      di, carregarDia, salvarDiario, previaDia, diarioLista, metas, abrirMetas, salvarMetas, fd, nomeU: I.nomeUnidade, dominado: I.dominado, modosDe: I.modosDe };
  },
  template: `
  <div class="pilha alemao fz ale" @click="menuP=false">
    <div class="seg-visao fz-abas" role="tablist" aria-label="Seções do Alemão"><button v-for="t in TABS" :key="t[0]" role="tab" :aria-selected="String(tab===t[0])" :class="{ ativo: tab===t[0] }" @click="irTab(t[0])">{{ t[1] }}</button></div>
    <div v-if="SUBTABS[tab]" class="fz-sub"><button v-for="s in SUBTABS[tab]" :key="s[0]" class="chip" :class="{ ativo: sub===s[0] }" :aria-pressed="String(sub===s[0])" @click="irSub(s[0])">{{ s[1] }}</button></div>

    <!-- HOJE -->
    <template v-if="sub==='hoje'">
      <DuoHoje :links="false"></DuoHoje>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et ale">HOJE NA FREQUÊNCIA</span><small>{{ [duo && !duo.pend.value, diarioHojeFeito, imHoje >= 15].filter(Boolean).length }} de 3</small></div>
        <div class="fz-t" :class="{ ok: duo && !duo.pend.value }"><button class="fz-ck" @click="irSub('treinar')" aria-label="Revisar o vocabulário">{{ duo && !duo.pend.value ? '✓' : '' }}</button><span><b>{{ duo && duo.pend.value ? 'Revisar ' + duo.pend.value + (duo.pend.value === 1 ? ' carta' : ' cartas') : 'Revisões em dia' }}</b><small>vocabulário · repetição espaçada</small></span><span class="pill-ale">REVISÃO</span></div>
        <div class="fz-t" :class="{ ok: diarioHojeFeito }"><button class="fz-ck" @click="irSub('diario')" aria-label="Escrever a frase do dia">{{ diarioHojeFeito ? '✓' : '' }}</button><span><b>Frase do dia</b><small>{{ duo && duo.pdd.value ? 'use a palavra: ' + duo.pdd.value.termo + ' (' + duo.pdd.value.traducao + ')' : 'escreva 1 frase com uma palavra nova' }}</small></span></div>
        <div class="fz-t" :class="{ ok: imHoje >= 15 }"><button class="fz-ck" @click="novaIm" aria-label="Registrar imersão">{{ imHoje >= 15 ? '✓' : '' }}</button><span><b>15 min de imersão</b><small>{{ imHoje ? imHoje + ' min hoje' : 'podcast, série, música ou leitura' }}</small></span></div>
      </section>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et ale">SEMANA · MINUTOS EM ALEMÃO</span><b class="fz-num">{{ Math.floor(totSemana / 60) }}h {{ String(totSemana % 60).padStart(2, '0') }}</b></div>
        <div class="fz-sem"><div v-for="x in semanaMin" :key="x.d" :class="{ hoje: x.hoje }"><span><i :style="{ height: Math.max(4, x.min / mxSemana * 100) + '%' }" :class="{ on: x.min }"></i></span><small>{{ x.l }}</small></div></div>
        <small class="fz-mut">Imersão registrada + 10 min por dia de Duolingo de alemão.</small>
      </section>
    </template>

    <!-- IMERSÃO -->
    <template v-if="sub==='imersao'">
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et ale">IMERSÃO · {{ ['JANEIRO','FEVEREIRO','MARÇO','ABRIL','MAIO','JUNHO','JULHO','AGOSTO','SETEMBRO','OUTUBRO','NOVEMBRO','DEZEMBRO'][+idi.hoje.value.slice(5, 7) - 1] }}</span><b class="fz-num">{{ Math.floor(imMes / 60) }}h {{ String(imMes % 60).padStart(2, '0') }}</b></div>
        <p v-if="!imVivas.length" class="fz-mut">Nada registrado ainda. Podcasts, séries com legenda em alemão, músicas, leituras e conversas contam.</p>
        <button v-for="x in imVivas.slice(0, 30)" :key="x.id" class="fz-it" @click="editarIm(x)"><span class="fz-ic">{{ (TIPOS_IM[x.tipo] || '✨').split(' ')[0] }}</span><span class="fz-vn"><b>{{ x.titulo }}</b><small>{{ (TIPOS_IM[x.tipo] || '').split(' ').slice(1).join(' ').toLowerCase() }} · {{ x.minutos }} min · {{ fd(x.data) }}</small></span></button>
        <button class="btn primario" @click="novaIm">+ Registrar imersão</button>
      </section>
    </template>

    <!-- UNIDADES -->
    <template v-if="sub==='unidades'">
      <div class="entre"><span class="suave">Siga a ordem do Duolingo: crie a unidade quando chegar nela.</span><button class="btn mini primario nowrap" @click="novaUnidade">+ Unidade</button></div>
      <div v-for="p in idi.est.value.porUnidade" :key="p.u.id" class="caixa pilha uni" :class="{ concluida: p.u.status==='concluida', atual: idi.unidadeAtual.value && idi.unidadeAtual.value.id===p.u.id }">
        <button class="uni-cab btn-sem" @click="uAberta = uAberta===p.u.id ? '' : p.u.id">
          <span class="anel uni-anel" :style="{ '--p': p.pct }"><b class="num">{{ p.pct }}%</b></span>
          <span class="cresce pilha-p"><small class="uni-tag">Seção {{ p.u.secao }} · Unidade {{ p.u.numero }}<em v-if="p.u.status==='concluida'"> · concluída ✓</em><em v-else-if="idi.unidadeAtual.value && idi.unidadeAtual.value.id===p.u.id" class="uni-atual">atual</em></small>
            <b>{{ p.u.titulo || 'sem título' }}</b>
            <small class="suave">{{ itensDaU(p.u.id).filter((i) => i.tipo==='palavra').length }} palavras · {{ itensDaU(p.u.id).filter((i) => i.tipo==='frase').length }} frases · {{ p.dom }} dominadas</small></span>
          <span class="suave">{{ uAberta===p.u.id ? '▴' : '▾' }}</span>
        </button>
        <template v-if="uAberta===p.u.id">
          <p v-if="p.u.notas" class="dica">{{ p.u.notas }}</p>
          <div class="chips"><button class="chip" @click="novo('palavra', { unidadeId: p.u.id })">+ Palavra</button><button class="chip" @click="novo('frase', { unidadeId: p.u.id })">+ Frase</button><button class="chip" @click="novo('erro', { unidadeId: p.u.id })">+ Erro</button></div>
          <button v-for="it in itensDaU(p.u.id)" :key="it.id" class="linha bx-item" @click="ed.item = it">
            <div class="linha-info"><strong><Artigo :a="it.artigo"></Artigo> {{ it.termo || it.errado }}</strong><span class="suave">{{ it.traducao || it.certo || '— a completar' }}</span></div><span class="nivel" :title="'nível ' + bolinhas(it)"><i v-for="n in 5" :key="n" :class="{ on: n <= bolinhas(it) }"></i></span></button>
          <div class="acoes"><button class="btn mini" @click="verPalavrasU(p.u.id)">Ver palavras</button><button class="btn mini" @click="editarUnidade(p.u)">Editar</button><button class="btn mini" @click="idi.irTreino('revisao', p.u.id)">Treinar</button>
            <button class="btn mini" :class="p.u.status==='concluida' ? '' : 'primario'" @click="concluirU(p.u)">{{ p.u.status==='concluida' ? 'Reabrir' : 'Concluir unidade' }}</button></div>
        </template>
      </div>
      <button v-if="semUnidade" class="linha bx-item" @click="irSub('palavras')"><div class="linha-info"><strong>Sem unidade</strong><span class="suave">{{ semUnidade }} itens</span></div></button>
      <p v-if="!idi.est.value.porUnidade.length" class="vazio">Crie a unidade em que você está no Duolingo e vá adicionando as palavras.</p>
    </template>

    <!-- PALAVRAS -->
    <template v-if="sub==='palavras'">
      <div class="al-acoes" @click.stop>
        <button class="btn primario" @click="novo()">+ Adicionar</button><button class="btn" @click="cap = true">⚡ Anotar</button>
        <div class="aj-mais"><button class="btn-icone" aria-label="Mais opções" @click="menuP=!menuP">⋯</button>
          <div v-if="menuP" class="aj-menu"><button :disabled="temXadrez" @click="menuP=false; baralhoXadrez()">♟️ {{ temXadrez ? 'Baralho de xadrez já criado' : 'Criar baralho “xadrez em alemão”' }}</button></div></div>
      </div>
      <input v-model="f.texto" class="campo-busca" type="search" placeholder="Buscar em alemão ou português" lang="de" aria-label="Buscar palavra">
      <div class="sub-abas"><button v-for="t in [['todos','Todos'],['palavra','Palavras'],['frase','Frases'],['erro','Erros'],['completar','A completar'],['dominados','Dominados']]" :key="t[0]" class="chip" :class="{ ativo: f.tipo===t[0] }" @click="f.tipo=t[0]">{{ t[1] }} <small>{{ contaTipo[t[0]] }}</small></button></div>
      <div class="entre al-ordem">
        <span v-if="f.unidade" class="chip ativo filtro-u" @click="f.unidade=''">{{ nomeFiltroU }} ✕</span><span v-else></span>
        <label class="suave">Ordem <select v-model="f.ordem"><option value="recentes">Recentes</option><option value="az">A–Z</option><option value="menos">Menos dominadas</option></select></label>
      </div>
      <template v-if="f.texto">
        <div class="al-lista"><button v-for="it in lista" :key="it.id" class="linha bx-item" @click="ed.item = it">
          <div class="linha-info"><strong><Artigo :a="it.artigo"></Artigo> {{ it.tipo==='erro' ? it.certo : it.termo }}<small v-if="it.plural && it.plural!=='-'" class="suave"> · pl. {{ it.plural }}</small></strong>
            <span class="suave">{{ it.tipo==='erro' ? '✗ ' + it.errado : (it.traducao || '— falta tradução') }}{{ it.falsoAmigo ? ' · ⚠️ falso amigo' : '' }}{{ !it.completo && it.tipo==='palavra' ? ' · completar' : '' }}</span></div>
          <Falar :texto="it.tipo==='erro' ? it.certo : ((it.artigo ? it.artigo + ' ' : '') + it.termo)"></Falar><span class="nivel" :data-tip="'nível ' + bolinhas(it) + ' de 5'"><i v-for="n in 5" :key="n" :class="{ on: n <= bolinhas(it) }"></i></span></button></div>
      </template>
      <template v-else>
        <section v-for="g in grupos" :key="g.id" class="al-grupo">
          <button class="al-grupo-cab" @click="gAb[g.id] = !aberto(g)"><b>{{ g.nome }}</b><em v-if="g.atual" class="uni-atual">atual</em><span class="suave">{{ g.itens.length }}</span><span class="espaco"></span><span class="suave">{{ aberto(g) ? '▴' : '▾' }}</span></button>
          <div v-if="aberto(g)" class="al-lista"><button v-for="it in g.itens" :key="it.id" class="linha bx-item" @click="ed.item = it">
            <div class="linha-info"><strong><Artigo :a="it.artigo"></Artigo> {{ it.tipo==='erro' ? it.certo : it.termo }}<small v-if="it.plural && it.plural!=='-'" class="suave"> · pl. {{ it.plural }}</small></strong>
              <span class="suave">{{ it.tipo==='erro' ? '✗ ' + it.errado : (it.traducao || '— falta tradução') }}{{ it.falsoAmigo ? ' · ⚠️ falso amigo' : '' }}{{ !it.completo && it.tipo==='palavra' ? ' · completar' : '' }}</span></div>
            <Falar :texto="it.tipo==='erro' ? it.certo : ((it.artigo ? it.artigo + ' ' : '') + it.termo)"></Falar><span class="nivel" :data-tip="'nível ' + bolinhas(it) + ' de 5'"><i v-for="n in 5" :key="n" :class="{ on: n <= bolinhas(it) }"></i></span></button></div>
        </section>
      </template>
      <p v-if="!lista.length" class="vazio">{{ f.texto || f.tipo!=='todos' || f.unidade ? 'Nada com esse filtro.' : 'Seu vocabulário começa aqui: adicione as palavras da unidade atual do Duolingo.' }}</p>
    </template>

    <!-- TREINAR -->
    <Treino v-if="sub==='treinar'" :key="idi.treinoChave.value" :inicial="idi.treinoInicial.value"></Treino>

    <!-- GRAMÁTICA -->
    <template v-if="sub==='gramatica'">
      <div class="entre"><span class="dica">Libere cada tabela quando chegar no tema no Duolingo.</span><b class="num gram-cont">{{ gramGrupos.lib.length }} de {{ GRAMATICA_DE.length }}</b></div>
      <template v-if="gramGrupos.lib.length">
        <h3 class="rotulo">Liberados</h3>
        <div v-for="g in gramGrupos.lib" :key="g.id" class="caixa pilha gram">
        <div class="entre"><button class="btn-sem pilha-p" @click="abrirG(g.id)"><b>📐 {{ g.titulo }}</b><small class="suave">nível {{ g.nivel }}{{ idi.gram.value.notas?.[g.id] ? ' · tem anotação' : '' }}</small></button><span class="suave">{{ gAberta===g.id ? '▴' : '▾' }}</span></div>
        <template v-if="gAberta===g.id">
          <p v-if="g.intro" class="dica">{{ g.intro }}</p>
          <div v-for="(t, ti) in g.tabelas" :key="ti" class="pilha-p"><b v-if="t.titulo" class="rotulo">{{ t.titulo }}</b>
            <div class="tab-rol"><table class="tab-gram"><thead><tr><th v-for="c in t.cab" :key="c">{{ c }}</th></tr></thead><tbody><tr v-for="(l, li) in t.linhas" :key="li"><td v-for="(c, ci) in l" :key="ci" :class="ci && ['der','die','das'].includes(c) ? 'art-' + c : ''">{{ c }}</td></tr></tbody></table></div></div>
          <p v-for="d in g.dicas" :key="d" class="dica">💡 {{ d }}</p>
          <label class="campo">Minha anotação <textarea v-model="nota[g.id]" rows="3" lang="de"></textarea></label>
          <div class="acoes"><button class="btn mini" @click="esconder(g.id)">Esconder de novo</button><button class="btn mini primario" @click="salvarNota(g.id)">Salvar anotação</button></div>
        </template>
        </div>
      </template>
      <section v-for="grp in gramGrupos.blq" :key="grp.n" class="pilha-p">
        <h3 class="rotulo">🔒 Nível {{ grp.n }} <span class="suave">· {{ grp.itens.length }}</span></h3>
        <div class="gram-blq"><div v-for="g in grp.itens" :key="g.id" class="gram-linha"><span class="cresce">{{ g.titulo }}</span><button class="btn mini" @click="liberar(g.id)">Liberar</button></div></div>
      </section>
      <div class="entre"><h3 class="rotulo">Minhas anotações</h3><button class="btn mini" @click="novaLivre">+ Tema</button></div>
      <button v-for="l in idi.gram.value.livres || []" :key="l.id" class="linha bx-item" @click="editarLivre(l)"><div class="linha-info"><strong>✏️ {{ l.titulo }}</strong><span class="suave">{{ l.texto.slice(0, 80) }}</span></div></button>
    </template>

    <!-- DIÁRIO -->
    <template v-if="sub==='diario'">
      <div class="caixa pilha">
        <div class="entre"><b>📔 {{ di.data===idi.hoje.value ? 'Hoje' : fd(di.data) }}</b><span class="dia-seq" v-if="seqDiario">✍️ {{ seqDiario }} {{ seqDiario === 1 ? 'dia' : 'dias seguidos' }}</span><input type="date" v-model="di.data" @change="carregarDia" class="mini-data"></div>
        <p class="dica ajuda">1 a 3 frases sobre o seu dia, em alemão. As palavras do seu vocabulário ficam destacadas.</p>
        <Teclas></Teclas>
        <textarea v-model="di.texto" class="campo-txt" rows="4" lang="de" placeholder="Heute habe ich…"></textarea>
        <input v-model="di.traducao" class="campo-busca" placeholder="Tradução (opcional)">
        <p v-if="di.texto" class="diario-txt"><template v-for="(p, i) in previaDia.partes" :key="i"><mark v-if="p.it" :data-tip="p.it.traducao">{{ p.t }}</mark><template v-else>{{ p.t }}</template></template></p>
        <div class="entre"><small class="suave">{{ previaDia.usados }} {{ previaDia.usados === 1 ? 'palavra' : 'palavras' }} do seu vocabulário</small><button class="btn primario" @click="salvarDiario">Salvar</button></div>
      </div>
      <div v-for="x in diarioLista" :key="x.e.id" class="caixa pilha-p"><small class="suave">{{ fd(x.e.data) }} · {{ x.m.usados }} do vocabulário</small>
        <p class="diario-txt"><template v-for="(p, i) in x.m.partes" :key="i"><mark v-if="p.it" :data-tip="p.it.traducao">{{ p.t }}</mark><template v-else>{{ p.t }}</template></template></p>
        <small v-if="x.e.traducao" class="suave">{{ x.e.traducao }}</small></div>
    </template>

    <!-- PROGRESSO -->
    <Materiais v-if="sub==='materiais'" trilha="alemao"></Materiais>
    <template v-if="sub==='progresso'">
      <section class="fz-hero ale">
        <div class="fz-tl"><span class="tj-et">FREQUÊNCIA ESTRANGEIRA · RUMO AO A2</span><span v-if="duo" class="fz-fogo" :title="'recorde ' + duo.recorde.value">🔥 {{ duo.ofen.value }} {{ duo.ofen.value === 1 ? 'DIA' : 'DIAS' }}</span></div>
        <div class="fz-big"><b>{{ sc ? String(sc.valor).replace('.', ',') : '—' }}</b><span><b>Duolingo Score</b><small>{{ idi.unidadeAtual.value ? nomeU(idi.unidadeAtual.value) : 'cadastre a unidade atual em Trilha' }}</small></span></div>
        <span class="fz-bar"><i :style="{ width: (plano ? plano.pct : 0) + '%' }"></i></span>
        <small class="fz-mut">{{ plano ? 'Meta de 2027: Score 30 (início do A2) · precisa de +' + String(plano.precisa).replace('.', ',') + '/mês' + (plano.noRitmo === true ? ' · no ritmo' : plano.noRitmo === false ? ' · abaixo do ritmo' : '') : 'Informe seu Score do Duolingo para acompanhar o caminho até o A2.' }} · <button class="fz-link" @click="abrirScore">{{ sc ? 'atualizar Score' : 'informar Score' }}</button></small>
      </section>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et ale">DUOLINGO SCORE · ATÉ O A2</span><button class="fz-link" @click="abrirScore">{{ sc ? 'atualizar' : 'informar' }}</button></div>
        <svg v-if="scGraf" viewBox="0 0 316 90" class="fz-graf" role="img" aria-label="Evolução do Score do Duolingo"><line x1="0" x2="316" y1="80" y2="80" stroke="rgba(236,230,220,.15)"/><line x1="0" x2="316" y1="10" y2="10" stroke="rgba(242,162,74,.4)" stroke-dasharray="5 5"/><text x="262" y="22" fill="#B3AA9C" font-size="10">Score 30</text><polyline :points="scGraf" fill="none" stroke="#6FB3C8" stroke-width="3"/></svg>
        <div class="fz-l"><span>Score atual</span><b>{{ sc ? String(sc.valor).replace('.', ',') + ' · ' + fd(sc.data) : '—' }}</b></div>
        <div v-if="plano" class="fz-l"><span>Precisa por mês (até out/27)</span><b>+{{ String(plano.precisa).replace('.', ',') }}</b></div>
        <div v-if="plano && plano.ritmo != null" class="fz-l"><span>Seu ritmo (90 dias)</span><b :class="plano.noRitmo ? 'fz-ok' : 'fz-al'">{{ plano.ritmo >= 0 ? '+' : '' }}{{ String(plano.ritmo).replace('.', ',') }}/mês</b></div>
        <small class="fz-mut">O Juramento "Score 30" em Metas conta sozinho por aqui. Próximo baú de vocabulário: {{ proxMarco }} palavras dominadas ({{ idi.est.value.dominados }} agora).</small>
      </section>
      <Ofensiva cor="ale"></Ofensiva>
      <section v-if="duo" class="fz-card">
        <span class="tj-et ale">ÚLTIMOS 14 DIAS</span>
        <div class="fz-hist"><button v-for="h in duo.hist.value" :key="h.s" :class="{ feito: h.feito, x: h.xadrez, hoje: h.hoje }" :disabled="!(h.hoje || h.s === duo.ontem.value)" :title="h.tit" @click="duo.alternarDia(h)">{{ h.l }}</button></div>
        <small class="fz-mut">Hoje e ontem podem ser ajustados (toque). X = dia de xadrez.</small>
      </section>
      <div class="bx-resumo">
        <div class="mini-cartao"><small>Palavras</small><b class="num">{{ idi.est.value.palavras }}</b><small class="suave">{{ idi.est.value.frases }} frases · {{ idi.est.value.erros }} erros</small></div>
        <div class="mini-cartao"><small>Dominados</small><b class="num">{{ idi.est.value.dominados }}</b><small class="suave">todas as cartas na caixa 5</small></div>
        <div class="mini-cartao"><small>Acerto (30 dias)</small><b class="num">{{ idi.est.value.taxa30 != null ? idi.est.value.taxa30 + '%' : '—' }}</b><small class="suave">{{ idi.est.value.rev30 }} respostas</small></div>
        <div class="mini-cartao"><small>Revisando seguido</small><b class="num">{{ idi.est.value.seq }} 🔥</b><small class="suave">recorde {{ idi.est.value.recorde }}</small></div>
      </div>
      <div class="caixa pilha">
        <div class="entre"><b>Metas</b><button class="btn-link" @click="abrirMetas">alterar</button></div>
        <div class="meta-l"><span>Novas na semana</span><div class="barra-prog"><i :style="{ width: Math.min(100, idi.est.value.novasSemana / idi.cfg.value.metaNovas * 100) + '%' }"></i></div><b class="num">{{ idi.est.value.novasSemana }}/{{ idi.cfg.value.metaNovas }}</b></div>
        <div class="meta-l"><span>Revisões hoje</span><div class="barra-prog"><i :style="{ width: Math.min(100, idi.est.value.revHoje / idi.cfg.value.metaRevisoes * 100) + '%' }"></i></div><b class="num">{{ idi.est.value.revHoje }}/{{ idi.cfg.value.metaRevisoes }}</b></div>
      </div>
      <div class="caixa pilha calm">
        <div class="entre"><button class="btn-icone" aria-label="Mês anterior" @click="mesCal(-1)">‹</button><b>{{ calMes.titulo }}</b><button class="btn-icone" aria-label="Próximo mês" :disabled="calMes.atual" @click="mesCal(1)">›</button></div>
        <div class="calm-g"><small v-for="(x, k) in ['D','S','T','Q','Q','S','S']" :key="'h' + k">{{ x }}</small>
          <span v-for="(c, k) in calMes.dias" :key="k" :class="c ? ['n' + c.n, { futuro: c.futuro, hoje: c.d === idi.hoje.value }] : 'vazio'" :aria-label="c ? fd(c.d) + (c.duo ? ', Duolingo feito' : '') + (c.rev ? ', ' + c.rev + ' revisões' : '') : null" :data-tip="c && !c.futuro ? fd(c.d) + (c.duo ? ' · Duolingo ✓' : '') + (c.rev ? ' · ' + c.rev + ' revisões' : '') + (!c.duo && !c.rev ? ' · sem estudo' : '') : null">{{ c ? +c.d.slice(8) : '' }}<i v-if="c && c.duo" aria-hidden="true"></i></span></div>
        <div class="calm-leg"><span><b class="n1"></b>Duolingo ou revisão</span><span><b class="n2"></b>os dois</span><span><b class="n3"></b>+ meta de revisões</span></div>
        <small class="suave">No mês: {{ calMes.duo }} dia{{ calMes.duo === 1 ? '' : 's' }} com Duolingo · {{ calMes.rev }} revisões · {{ calMes.estudou }} de {{ calMes.passados }} dias com estudo</small>
      </div>
      <h3 v-if="idi.est.value.porUnidade.length" class="rotulo">Por unidade</h3>
      <div v-for="p in idi.est.value.porUnidade" :key="p.u.id" class="meta-l"><span>S{{ p.u.secao }}·U{{ p.u.numero }}</span><div class="barra-prog"><i :style="{ width: p.pct + '%' }"></i></div><b class="num">{{ p.dom }}/{{ p.n }}</b></div>
      <template v-if="idi.est.value.erradas.length"><h3 class="rotulo">Mais difíceis para você</h3>
        <button v-for="x in idi.est.value.erradas" :key="x.it.id" class="linha bx-item" @click="ed.item = x.it"><div class="linha-info"><strong><Artigo :a="x.it.artigo"></Artigo> {{ x.it.termo || x.it.certo }}</strong><span class="suave">{{ x.it.traducao }}</span></div><b class="num neg">{{ x.er }}/{{ x.tot }}</b></button></template>
      <h3 class="rotulo">Próximas conquistas</h3>
      <div class="conq-prox"><div v-for="c in proximas" :key="c.id" class="conq-p"><span>{{ c.emoji }}</span><div class="cresce pilha-p"><b>{{ c.nome }}</b><div class="barra-prog"><i :style="{ width: Math.min(100, c.val / c.alvo * 100) + '%' }"></i></div></div><b class="num">{{ c.val }}/{{ c.alvo }}</b></div></div>
      <button class="btn-link" @click="verConq=!verConq">{{ verConq ? 'Esconder' : 'Ver todas as conquistas' }} ({{ idi.est.value.conquistas.filter((c) => c.ok).length }} de {{ idi.est.value.conquistas.length }})</button>
      <div v-if="verConq" class="conq-grade"><div v-for="c in outrasConq" :key="c.id" class="conq" :class="{ ok: c.ok }"><span>{{ c.emoji }}</span><small>{{ c.nome }}</small><small class="suave" v-if="!c.ok">{{ c.val }}/{{ c.alvo }}</small></div></div>
      <section class="fz-card">
        <span class="tj-et" style="color:#F2A24A">PRÓXIMA TRANSMISSÃO</span>
        <div class="fz-tx"><span>📻</span><span><b>Mensagem da Anna no fim da região</b><small>sem pistas: o que você estudou é o que vai decifrar. Arquivo do Rádio guarda as que já chegaram.</small></span></div>
      </section>
    </template>

    <EditorItem v-if="ed.item" :item="ed.item" @fechar="ed.item = null"></EditorItem>
    <CapturaRapida v-if="cap" @fechar="cap = false"></CapturaRapida>
    <Modal v-if="uEd.aberto" :titulo="uEd.v.id ? 'Editar unidade' : 'Nova unidade'" @fechar="uEd.aberto=false">
      <div class="grade-2"><label class="campo">Seção <input v-model="uEd.v.secao" inputmode="numeric"></label><label class="campo">Unidade <input v-model="uEd.v.numero" inputmode="numeric"></label></div>
      <label class="campo">Título (como no Duolingo) <input v-model="uEd.v.titulo" placeholder="ex.: Pedir comida"></label>
      <label class="campo">Anotações <input v-model="uEd.v.notas"></label>
      <div class="acoes"><button v-if="uEd.v.id" class="btn perigo" @click="excluirUnidade">Excluir</button><span class="espaco"></span><button class="btn" @click="uEd.aberto=false">Cancelar</button><button class="btn primario" @click="salvarUnidade">Salvar</button></div>
    </Modal>
    <Modal v-if="livre.aberto" titulo="Anotação de gramática" @fechar="livre.aberto=false">
      <label class="campo">Tema <input v-model="livre.v.titulo"></label><Teclas></Teclas>
      <label class="campo">Texto <textarea v-model="livre.v.texto" rows="6" lang="de"></textarea></label>
      <div class="acoes"><button class="btn perigo" @click="excluirLivre">Excluir</button><span class="espaco"></span><button class="btn primario" @click="salvarLivre">Salvar</button></div>
    </Modal>
    <Modal v-if="metas.aberto" titulo="Metas do alemão" @fechar="metas.aberto=false">
      <div class="grade-2"><label class="campo">Novas por semana <input v-model="metas.novas" inputmode="numeric"></label><label class="campo">Revisões por dia <input v-model="metas.rev" inputmode="numeric"></label></div>
      <div class="acoes"><button class="btn" @click="metas.aberto=false">Cancelar</button><button class="btn primario" @click="salvarMetas">Salvar</button></div>
    </Modal>
    <Modal v-if="im.aberto" :titulo="im.v.id ? 'Editar imersão' : 'Registrar imersão'" @fechar="im.aberto=false">
      <label class="campo">O que foi <input v-model="im.v.titulo" placeholder="Slow German #12, Dark ep. 3…" autofocus></label>
      <div class="grade-2"><label class="campo">Tipo <select v-model="im.v.tipo"><option v-for="(n, k) in TIPOS_IM" :key="k" :value="k">{{ n }}</option></select></label><label class="campo">Minutos <input v-model="im.v.minutos" type="number" min="1" inputmode="numeric"></label></div>
      <div class="grade-2"><label class="campo">Dia <input v-model="im.v.data" type="date" :max="idi.hoje.value"></label><label class="campo">Link (opcional) <input v-model="im.v.link" inputmode="url"></label></div>
      <div class="acoes"><button v-if="im.v.id" class="btn perigo" @click="excluirIm">Excluir</button><span class="espaco"></span><button class="btn" @click="im.aberto=false">Cancelar</button><button class="btn primario" @click="salvarIm">Salvar</button></div>
    </Modal>
    <Modal v-if="scEd.aberto" titulo="Duolingo Score" @fechar="scEd.aberto=false">
      <label class="campo">Score de hoje (aparece no perfil do curso de alemão) <input v-model="scEd.v" inputmode="decimal" placeholder="2,4" autofocus @keyup.enter="salvarSc"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="scEd.aberto=false">Cancelar</button><button class="btn primario" @click="salvarSc">Salvar</button></div>
    </Modal>
  </div>`
};
