// Xadrez (Fase 10 · "Lances do Seu Tomás"): Hoje | Partidas | Táticas (Mates e táticas, Progresso) | Aberturas (Repertório, Materiais) | Análises
import { ref, reactive, computed, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { Chess } from '../../lib/chess.mjs';
import * as X from '../servicos/xadrez-servico.js';
import * as E from '../servicos/estudos-servico.js';
import { hojeStr, inicioSemana, somaDias } from '../servicos/rotina-servico.js';
import * as I from '../servicos/idiomas-servico.js';
import { ABERTURAS_SUG } from '../dados/xadrez-aberturas.js';
import { PADROES, TEMAS } from '../dados/xadrez-padroes.js';
import Tabuleiro from './xadrez-tabuleiro.js';
import { Materiais, Desafio } from './estudos-materiais.js';
import { Visualizador, Gravador, TreinoAbertura, TreinoPadrao } from './xadrez-pecas.js';
import * as FR from '../servicos/frentes-servico.js';
import Ofensiva from './duo-ofensiva.js';
import DuoHoje from './duo-hoje.js';

const SUBS = [['aberturas', '📖', 'Aberturas'], ['taticas', '⚔️', 'Mates e táticas'], ['partidas', '🗒️', 'Partidas'], ['progresso', '📈', 'Progresso'], ['materiais', '🔗', 'Materiais']];
const TABS = [['hoje', 'Hoje'], ['treinar', 'Treinar'], ['partidas', 'Partidas'], ['progresso', 'Progresso']]; // v2.5.7: mesmo padrão do Alemão
const SUBTABS = { treinar: [['taticas', 'Táticas'], ['aberturas', 'Aberturas'], ['materiais', 'Materiais']], partidas: [['partidas', 'Partidas'], ['analises', 'Análises']], progresso: [['resumo', 'Rating e desafio'], ['progresso', 'Táticas']] };
const TAB_DE = { hoje: 'hoje', taticas: 'treinar', aberturas: 'treinar', materiais: 'treinar', partidas: 'partidas', analises: 'partidas', resumo: 'progresso', progresso: 'progresso' };
const pergunta = (titulo, texto = '') => confirmar({ titulo, texto, ok: 'Excluir', perigo: true });
const fimDe = (lances, fen) => { const c = fen ? new Chess(fen) : new Chess(); let u = null; for (const m of lances || []) { try { u = c.move(m); } catch { break; } } return { fen: c.fen(), ult: u ? [u.from, u.to] : [] }; };
const fd = (d) => d ? d.split('-').reverse().join('/') : '';

export default {
  components: { Modal, Tabuleiro, Visualizador, Gravador, TreinoAbertura, TreinoPadrao, Materiais, Desafio, Ofensiva, DuoHoje },
  setup() {
    const sub = ref(TAB_DE[sessionStorage.getItem('xadrezSub')] ? sessionStorage.getItem('xadrezSub') : 'hoje');
    const irSub = (k) => { sub.value = k; sessionStorage.setItem('xadrezSub', k); tela.tipo = ''; window.scrollTo(0, 0); };
    const tab = computed(() => TAB_DE[sub.value] || 'hoje');
    const irTab = (t) => irSub(SUBTABS[t] ? SUBTABS[t][0][0] : t);
    const aberturas = vivo(() => db.xAberturas.toArray(), []), partidas = vivo(() => db.xPartidas.toArray(), []), treinos = vivo(() => db.xTreinos.toArray(), []);
    const pad = vivo(() => X.lerPadroes(), { liberados: [], srs: {}, notas: {}, proprios: [] });
    const ratings = vivo(() => db.duoRating.filter((r) => !r.excluido).sortBy('data'), []);
    const cc = vivo(() => db.meta.get('chesscomCache'), null), cfg = vivo(() => I.lerCfg(), { chesscom: '' });
    const hoje = hojeStr();
    const minhas = computed(() => aberturas.value.filter((a) => !a.excluido).sort((a, b) => a.cor.localeCompare(b.cor) || a.nome.localeCompare(b.nome, 'pt-BR')));
    const pendAb = computed(() => X.linhasPendentes(minhas.value, hoje));
    const pendDe = (a) => X.linhasPendentes([a], hoje).length;
    const sugestoes = computed(() => ABERTURAS_SUG.filter((s) => !minhas.value.some((a) => a.origem === 'sugestao:' + s.id)));
    // telas internas: '', 'abertura', 'editarAb', 'treinoAb', 'padrao', 'novoPadrao', 'treinoPad', 'partida', 'fimTreino'
    const tela = reactive({ tipo: '', a: null, l: null, p: null, fila: [], res: null, volta: '' });
    // ---------- aberturas ----------
    const abrirAb = (a) => Object.assign(tela, { tipo: 'abertura', a, l: a.linhas?.[0] || null });
    const edAb = reactive({ v: null, linha: null });
    function novaAb() { edAb.v = { nome: '', cor: 'w', ideia: '', armadilhas: '', link: '', notas: '', linhas: [] }; edAb.linha = { nome: 'Linha principal', lances: [] }; tela.tipo = 'editarAb'; }
    function editarAb(a) { edAb.v = JSON.parse(JSON.stringify(a)); edAb.linha = null; tela.tipo = 'editarAb'; }
    function novaLinha(a) { edAb.v = JSON.parse(JSON.stringify(a)); edAb.linha = { nome: 'Variante ' + ((a.linhas || []).length + 1), lances: [...(tela.l?.lances || []).slice(0, 4)] }; tela.tipo = 'editarAb'; }
    function editarLinha(a, l) { edAb.v = JSON.parse(JSON.stringify(a)); edAb.linha = JSON.parse(JSON.stringify(l)); tela.tipo = 'editarAb'; }
    async function salvarAb() {
      const v = edAb.v; if (!v.nome.trim()) return avisar('Dê um nome à abertura');
      if (edAb.linha) { if (!edAb.linha.lances.length) return avisar('Grave pelo menos um lance na linha'); const ls = (v.linhas || []).filter((l) => l.id !== edAb.linha.id); v.linhas = [...ls, edAb.linha]; }
      const id = await X.salvarAbertura(v); avisar('Abertura salva');
      const a = await db.xAberturas.get(id); abrirAb(a); if (edAb.linha?.id) tela.l = a.linhas.find((l) => l.id === edAb.linha.id) || a.linhas[0]; else tela.l = a.linhas[a.linhas.length - 1];
    }
    async function excluirLinha(a, l) { if (!(await pergunta('Excluir esta linha?', 'O treino dela também é apagado.'))) return; await X.salvarAbertura({ ...a, linhas: a.linhas.filter((x) => x.id !== l.id) }); const n = await db.xAberturas.get(a.id); abrirAb(n); }
    async function excluirAb(a) { if (!(await pergunta('Excluir a abertura “' + a.nome + '”?', 'Linhas e treinos dela saem do repertório.'))) return; await X.excluirAbertura(a.id); tela.tipo = ''; }
    async function marcarDominada(a) { await X.salvarAbertura({ ...a, status: a.status === 'dominada' ? 'aprendendo' : 'dominada' }); tela.a = await db.xAberturas.get(a.id); }
    const sugAberta = ref('');
    // repertório: linhas dominadas (caixa 5) e próxima revisão
    const infoAb = (a) => { const ls = a.linhas || []; const dom = ls.filter((l) => (l.srs?.caixa || 1) >= 5).length; const prox = ls.map((l) => l.srs?.proxima || hoje).sort()[0]; return { n: ls.length, dom, prox, pend: pendDe(a) }; };
    const verMaisSug = reactive({ w: false, b: false });
    const sugPorCor = computed(() => ({ w: sugestoes.value.filter((x) => x.cor === 'w'), b: sugestoes.value.filter((x) => x.cor === 'b') }));
    async function addSug(s) { await X.adicionarSugestao(s); avisar(s.nome + ' entrou no seu repertório'); sugAberta.value = ''; }
    function treinarAb(lista, volta = 'aberturas') { if (!lista.length) return avisar('Nada para revisar agora 🎉'); Object.assign(tela, { tipo: 'treinoAb', fila: lista.slice(0, 15), volta }); }
    // ---------- padrões ----------
    const todos = computed(() => X.todosPadroes(pad.value));
    const lib = computed(() => new Set(pad.value.liberados));
    const pendPad = computed(() => X.padroesPendentes(pad.value, hoje));
    const grupo = (tipo) => todos.value.filter((p) => (p.tipo === tipo) && !p.proprio).sort((a, b) => a.nivel - b.nivel);
    const proprios = computed(() => todos.value.filter((p) => p.proprio));
    const abrirPad = (p) => Object.assign(tela, { tipo: 'padrao', p, nota: pad.value.notas[p.id] || '' });
    const notaPad = ref('');
    async function liberar(p) { await X.liberarPadrao(p.id); abrirPad(p); notaPad.value = ''; }
    async function salvarNota(p) { await X.salvarNotaPadrao(p.id, notaPad.value); avisar('Anotação salva'); }
    function treinarPad(lista) { if (!lista.length) return avisar('Nada para treinar agora. Libere padrões ou volte amanhã.'); Object.assign(tela, { tipo: 'treinoPad', fila: lista.slice(0, 15), volta: 'taticas' }); }
    const novoP = reactive({ v: null, fenOk: true });
    function novoPadrao() { novoP.v = { nome: '', tipo: 'tatica', tema: 'Garfo', fen: '', solucao: [], reconhecer: '' }; tela.tipo = 'novoPadrao'; }
    const fenValida = computed(() => { try { if (!novoP.v?.fen) return false; new Chess(novoP.v.fen.trim()); return true; } catch { return false; } });
    async function salvarPadrao() {
      const v = novoP.v; if (!v.nome.trim()) return avisar('Dê um nome'); if (!fenValida.value) return avisar('Posição (FEN) inválida'); if (!v.solucao.length) return avisar('Jogue a solução no tabuleiro');
      const c = new Chess(v.fen.trim()); for (const m of v.solucao) c.move(m);
      if (v.tipo === 'mate' && !c.isCheckmate()) return avisar('A solução não termina em mate');
      await X.salvarProprio({ ...v, fen: v.fen.trim() }); avisar('Posição salva'); tela.tipo = '';
    }
    async function excluirProprio(p) { if (!(await pergunta('Excluir esta posição?'))) return; await X.excluirProprio(p.id); tela.tipo = ''; }
    const temaErro = ref('');
    const verErros = ref(false);
    const padLib = computed(() => todos.value.filter((p) => !p.proprio && lib.value.has(p.id)).sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nivel - b.nivel));
    const padBlq = computed(() => [['mate', 'Padrões de mate'], ['tatica', 'Táticas']].map(([t, nome]) => ({ t, nome, itens: grupo(t).filter((p) => !lib.value.has(p.id)) })).filter((g) => g.itens.length));
    const totPad = computed(() => todos.value.filter((p) => !p.proprio).length);
    async function erroManual(t) { await X.registrarErroManual(t); avisar('Anotado: errei ' + t.toLowerCase()); }
    // ---------- partidas ----------
    const est = computed(() => X.estatPartidas(partidas.value));
    const fP = ref('todas');
    const listaP = computed(() => partidas.value.filter((p) => !p.excluido && (fP.value === 'todas' || (fP.value === 'manual' ? p.origem === 'manual' : fP.value === 'cc' ? p.origem === 'chesscom' : p.resultado === fP.value))).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 60));
    const edP = reactive({ aberto: false, v: {} });
    const novaPartida = () => Object.assign(edP, { aberto: true, v: { data: hoje, cor: 'w', resultado: 'v', adversario: '', ratingAdv: '', abertura: '', link: '', pgn: '', licao: '' } });
    const editarPartida = (p) => Object.assign(edP, { aberto: true, v: { ...p } });
    async function salvarPartida() { if (edP.v.pgn) { const r = X.lerTextoLances(edP.v.pgn); if (!r.ok) return avisar('PGN inválido: ' + r.erro); } const pid = await X.salvarPartida(edP.v); if ((edP.v.licao || '').trim()) { await FR.licaoNoCaderno({ ...edP.v, id: pid, licao: edP.v.licao.trim() }); avisar('Lição no caderno: volta para revisão amanhã'); } edP.aberto = false; avisar('Partida salva'); if (tela.tipo === 'partida') tela.p = await db.xPartidas.get(edP.v.id) || tela.p; }
    async function excluirPartida() { if (!(await pergunta('Excluir esta partida?'))) return; await X.excluirPartida(edP.v.id); edP.aberto = false; tela.tipo = ''; }
    const lancesPartida = (p) => p?.pgn ? X.lerTextoLances(p.pgn).lances : [];
    const ccEst = reactive({ ocupado: false });
    async function atualizarCC() { ccEst.ocupado = true; try { const r = await X.atualizarChesscom(); avisar(r.novas ? r.novas + ' partida(s) nova(s) do Chess.com' : 'Chess.com atualizado (nada novo)'); } catch (e) { avisar(e.message); } ccEst.ocupado = false; }
    const userCC = reactive({ aberto: false, v: '' });
    async function salvarUserCC() { await I.salvarCfg({ chesscom: userCC.v.trim() }); userCC.aberto = false; }
    // ---------- progresso ----------
    const fracos = computed(() => X.pontosFracos(treinos.value, hoje));
    const maxFraco = computed(() => Math.max(1, ...fracos.value.map((f) => f.er)));
    const t30 = computed(() => { const d = treinos.value.filter((t) => !t.excluido && t.data > new Date(Date.now() - 30 * 864e5).toLocaleDateString('sv-SE') && t.tipo !== 'manual'); return { n: d.length, ok: d.filter((t) => t.ok).length }; });
    const rating = computed(() => ratings.value[ratings.value.length - 1]);
    const evol = computed(() => ratings.value.slice(-12));
    const maxR = computed(() => Math.max(...evol.value.map((r) => r.valor), 1)), minR = computed(() => Math.min(...evol.value.map((r) => r.valor)));
    const edR = reactive({ aberto: false, v: '' });
    async function salvarRating() { const n = parseInt(edR.v, 10); if (!(n >= 0)) return avisar('Número inválido'); await E.salvarRating(n); edR.aberto = false; }
    function treinarTema(t) { const ps = todos.value.filter((p) => p.tema === t); const lib2 = ps.filter((p) => lib.value.has(p.id)); if (!ps.length) return avisar('Ainda não há posições desse tema. Crie uma em Mates e táticas.'); if (!lib2.length) { irSub('taticas'); return avisar('Libere as posições de "' + t + '" para treinar'); } treinarPad(lib2); }
    // gráfico do rating: Duolingo (ratings) e Chess.com (meuRating das partidas)
    const serie = (pts) => {
      if (pts.length < 1) return null;
      const W = 320, H = 90, ds = pts.map((x) => x.d), d0 = new Date(ds[0]).getTime(), d1 = Math.max(new Date(ds[ds.length - 1]).getTime(), d0 + 864e5);
      const vs = pts.map((x) => x.v), v0 = Math.min(...vs) - 15, v1 = Math.max(...vs) + 15;
      const px = (d) => (pts.length === 1 ? W / 2 : 8 + (new Date(d).getTime() - d0) / (d1 - d0) * (W - 16)), py = (v) => H - 8 - (v - v0) / (v1 - v0) * (H - 16);
      const ult = pts[pts.length - 1], prim = pts[0];
      return { W, H, d: pts.length > 1 ? pts.map((x, i) => (i ? 'L' : 'M') + px(x.d).toFixed(1) + ' ' + py(x.v).toFixed(1)).join(' ') : '', pts: pts.map((x) => ({ x: px(x.d), y: py(x.v), tip: fd(x.d) + ': ' + x.v })), ult: ult.v, dif: ult.v - prim.v, n: pts.length };
    };
    // gráficos do rating: Duolingo e Chess.com em escalas próprias (os números não são comparáveis)
    const grafico = computed(() => ({
      duo: serie(ratings.value.map((r) => ({ d: r.data, v: r.valor }))),
      cc: serie(partidas.value.filter((p) => !p.excluido && p.meuRating).map((p) => ({ d: p.data, v: p.meuRating })).sort((a, b) => a.d.localeCompare(b.d)))
    }));
    // treinos por semana (8 semanas, domingo a sábado)
    const semanas = computed(() => { const ini0 = inicioSemana(hoje); const arr = Array.from({ length: 8 }, (_, i) => { const a = somaDias(ini0, -7 * (7 - i)), b = somaDias(a, 6); const l = treinos.value.filter((t) => !t.excluido && t.tipo !== 'manual' && t.data >= a && t.data <= b); return { a, n: l.length, ok: l.filter((t) => t.ok).length }; }); const mx = Math.max(1, ...arr.map((x) => x.n)); return arr.map((x) => ({ ...x, h: Math.round(x.n / mx * 100), tip: 'semana de ' + fd(x.a).slice(0, 5) + ': ' + x.n + ' treino(s)' })); });
    // ---------- Fase 10: Hoje e Análises ----------
    const ratingAtual = computed(() => { const c = cc.value; if (c?.rapida) return { v: +c.rapida, src: 'Chess.com · rápida' }; const g = grafico.value.cc; if (g) return { v: g.ult, src: 'Chess.com (pelas partidas)' }; const r = rating.value; return r ? { v: r.valor, src: 'Duolingo' } : null; });
    const mes = hoje.slice(0, 7);
    const doMes = computed(() => partidas.value.filter((p) => !p.excluido && p.data.slice(0, 7) === mes));
    const estMes = computed(() => { const L = doMes.value, v = L.filter((p) => p.resultado === 'v').length, e = L.filter((p) => p.resultado === 'e').length, d = L.filter((p) => p.resultado === 'd').length; return { v, e, d, n: L.length, pct: L.length ? Math.round((v + e / 2) / L.length * 100) : null }; });
    const difMes = computed(() => { const L = doMes.value.filter((p) => p.meuRating).sort((a, b) => a.data.localeCompare(b.data)); return L.length > 1 ? L[L.length - 1].meuRating - L[0].meuRating : null; });
    const taticasHoje = computed(() => treinos.value.filter((t) => !t.excluido && t.tipo === 'padrao' && t.data === hoje).length);
    const seqTaticas = computed(() => { const dt = FR.diasTaticas(treinos.value); let n = 0, d = (dt[hoje] || 0) >= 10 ? hoje : somaDias(hoje, -1); while ((dt[d] || 0) >= 10) { n++; d = somaDias(d, -1); } return n; });
    const aAnalisar = computed(() => partidas.value.filter((p) => !p.excluido && !p.licao && p.data >= somaDias(hoje, -30)).sort((a, b) => b.data.localeCompare(a.data)));
    const analisadas = computed(() => partidas.value.filter((p) => !p.excluido && p.licao).sort((a, b) => b.data.localeCompare(a.data)));
    const analisarHoje = computed(() => partidas.value.some((p) => !p.excluido && p.licao && p.data === hoje));
    const pctMeta = computed(() => (ratingAtual.value ? Math.min(100, Math.round(ratingAtual.value.v / 800 * 100)) : 0));
    function fimTreino(r) { Object.assign(tela, { tipo: 'fimTreino', res: r }); }
    // atalho vindo da aba Hoje
    onMounted(() => { const k = sessionStorage.getItem('xadrezIniciar'); if (!k) return; sessionStorage.removeItem('xadrezIniciar'); setTimeout(() => { if (k === 'aberturas') treinarAb(pendAb.value); else treinarPad(pendPad.value); }, 300); });
    return { TABS, SUBTABS, tab, irTab, ratingAtual, estMes, difMes, taticasHoje, seqTaticas, aAnalisar, analisadas, analisarHoje, pctMeta, infoAb, verMaisSug, sugPorCor, verErros, padLib, padBlq, totPad, grafico, semanas, SUBS, sub, irSub, tela, minhas, pendAb, pendDe, sugestoes, abrirAb, edAb, novaAb, editarAb, novaLinha, editarLinha, salvarAb, excluirLinha, excluirAb, marcarDominada, sugAberta, addSug, treinarAb,
      todos, lib, pendPad, grupo, proprios, abrirPad, notaPad, liberar, salvarNota, treinarPad, novoP, novoPadrao, fenValida, salvarPadrao, excluirProprio, temaErro, erroManual, TEMAS,
      est, fP, listaP, edP, novaPartida, editarPartida, salvarPartida, excluirPartida, lancesPartida, ccEst, atualizarCC, userCC, salvarUserCC, cc, cfg,
      fracos, maxFraco, t30, rating, evol, maxR, minR, edR, salvarRating, treinarTema, fimTreino, fimDe, fd, pad, X };
  },
  template: `
  <div class="pilha xadrez fz xad">
    <template v-if="!tela.tipo.startsWith('treino')">
      <div class="seg-visao fz-abas" role="tablist" aria-label="Seções do Xadrez"><button v-for="t in TABS" :key="t[0]" role="tab" :aria-selected="String(tab===t[0])" :class="{ ativo: tab===t[0] }" @click="irTab(t[0])">{{ t[1] }}</button></div>
      <div v-if="SUBTABS[tab]" class="fz-sub"><button v-for="x in SUBTABS[tab]" :key="x[0]" class="chip" :class="{ ativo: sub===x[0] }" :aria-pressed="String(sub===x[0])" @click="irSub(x[0])">{{ x[1] }}</button></div>
    </template>

    <!-- HOJE -->
    <template v-if="sub==='hoje' && !tela.tipo">
      <DuoHoje :links="false"></DuoHoje>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et xad">HOJE NO TABULEIRO</span><small>{{ [taticasHoje >= 10, !pendAb.length, analisarHoje].filter(Boolean).length }} de 3</small></div>
        <div class="fz-t" :class="{ ok: taticasHoje >= 10 }"><button class="fz-ck" aria-label="Treinar táticas" @click="pendPad.length ? treinarPad(pendPad) : irSub('taticas')">{{ taticasHoje >= 10 ? '✓' : '' }}</button><span><b>10 táticas</b><small>{{ taticasHoje }} de 10 hoje{{ pendPad.length ? ' · ' + pendPad.length + ' para revisar' : '' }} · 7 dias seguidos = baú</small></span></div>
        <div class="fz-t" :class="{ ok: !pendAb.length }"><button class="fz-ck" aria-label="Revisar aberturas" @click="pendAb.length ? treinarAb(pendAb) : irSub('aberturas')">{{ !pendAb.length ? '✓' : '' }}</button><span><b>{{ pendAb.length ? 'Revisar ' + pendAb.length + (pendAb.length === 1 ? ' linha' : ' linhas') + ' de abertura' : 'Aberturas em dia' }}</b><small>repertório · repetição espaçada</small></span><span class="pill-xad">REVISÃO</span></div>
        <div class="fz-t" :class="{ ok: analisarHoje }"><button class="fz-ck" aria-label="Analisar uma partida" @click="irSub('analises')">{{ analisarHoje ? '✓' : '' }}</button><span><b>1 partida + análise</b><small>{{ aAnalisar.length ? aAnalisar.length + ' partida(s) esperando a lição' : 'jogue e anote o erro principal' }}</small></span></div>
      </section>
    </template>

    <!-- PROGRESSO › RATING E DESAFIO (v2.5.7) -->
    <template v-if="sub==='resumo' && !tela.tipo">
      <section class="fz-hero xad">
        <div class="fz-tl"><span class="tj-et">LANCES DO SEU TOMÁS · RUMO A 800</span><span v-if="seqTaticas" class="fz-fogo">🎯 {{ seqTaticas }} {{ seqTaticas === 1 ? 'DIA' : 'DIAS' }}</span></div>
        <div class="fz-big"><b>{{ ratingAtual ? ratingAtual.v : '—' }}</b><span><b>Rating</b><small>{{ ratingAtual ? ratingAtual.src : 'busque suas partidas do Chess.com em Partidas' }}{{ difMes != null ? ' · ' + (difMes >= 0 ? '+' : '') + difMes + ' no mês' : '' }}</small></span></div>
        <span class="fz-bar"><i :style="{ width: pctMeta + '%' }"></i></span>
        <small class="fz-mut">Juramento de 2027: rating 800 no Chess.com (sonho 1.000). Marcos 600, 700 e 800 viram troféus.</small>
        <svg v-if="grafico.cc && grafico.cc.d" :viewBox="'0 0 ' + grafico.cc.W + ' ' + grafico.cc.H" class="fz-graf" role="img" aria-label="Rating do Chess.com"><path :d="grafico.cc.d" fill="none" stroke="#8FC27A" stroke-width="3"></path></svg>
      </section>
      <Desafio></Desafio>
      <section class="fz-card">
        <span class="tj-et xad">MÊS EM PARTIDAS</span>
        <div class="fz-tres"><div><small>vitórias</small><b class="fz-ok">{{ estMes.v }}</b></div><div><small>derrotas</small><b class="fz-al">{{ estMes.d }}</b></div><div><small>empates</small><b>{{ estMes.e }}</b></div></div>
        <small class="fz-mut">{{ estMes.n ? estMes.pct + '% de aproveitamento em ' + estMes.n + ' partidas' : 'Nenhuma partida neste mês ainda.' }}</small>
      </section>
      <Ofensiva cor="xad"></Ofensiva>
    </template>

    <!-- ANÁLISES -->
    <template v-if="sub==='analises' && !tela.tipo">
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et" style="color:#F2A24A">ESPERANDO A LIÇÃO · 30 DIAS</span><small>{{ aAnalisar.length }}</small></div>
        <p v-if="!aAnalisar.length" class="fz-mut">Nenhuma partida recente sem lição. Jogue, busque no Chess.com (Partidas) ou anote uma partida.</p>
        <div v-for="p in aAnalisar.slice(0, 12)" :key="p.id" class="fz-it"><span class="x-res" :class="p.resultado">{{ p.resultado.toUpperCase() }}</span><span class="fz-vn"><b>{{ p.adversario || 'partida' }}{{ p.ratingAdv ? ' (' + p.ratingAdv + ')' : '' }}</b><small>{{ fd(p.data) }} · {{ p.cor === 'w' ? 'brancas' : 'pretas' }}{{ p.abertura ? ' · ' + p.abertura : '' }}{{ p.ritmo ? ' · ' + p.ritmo : '' }}</small></span><button class="fz-btn" @click="editarPartida(p)">Analisar</button></div>
      </section>
      <section class="fz-card">
        <div class="fz-tl"><span class="tj-et xad">LIÇÕES APRENDIDAS</span><small>{{ analisadas.length }}</small></div>
        <p v-if="!analisadas.length" class="fz-mut">Cada lição vira uma pergunta no caderno e volta para revisão (1, 3, 7, 14 e 30 dias).</p>
        <button v-for="p in analisadas.slice(0, 20)" :key="p.id" class="fz-it" @click="editarPartida(p)"><span class="x-res" :class="p.resultado">{{ p.resultado.toUpperCase() }}</span><span class="fz-vn"><b>{{ p.licao }}</b><small>{{ fd(p.data) }}{{ p.abertura ? ' · ' + p.abertura : '' }} · no caderno ✓</small></span></button>
      </section>
      <button class="btn" @click="novaPartida">+ Anotar partida e lição</button>
    </template>

    <!-- TREINOS E RESULTADO -->
    <TreinoAbertura v-if="tela.tipo==='treinoAb'" :fila="tela.fila" @fim="fimTreino"></TreinoAbertura>
    <TreinoPadrao v-else-if="tela.tipo==='treinoPad'" :fila="tela.fila" @fim="fimTreino"></TreinoPadrao>
    <div v-else-if="tela.tipo==='fimTreino'" class="caixa centro-col pilha"><span class="t-emo">{{ tela.res.total && tela.res.acertos/tela.res.total >= .8 ? '🏆' : '♟️' }}</span><b class="grande-3">{{ tela.res.acertos }} / {{ tela.res.total }}</b><small class="suave">sem ajuda / concluídos</small><button class="btn primario" @click="tela.tipo=''">Fechar</button></div>

    <!-- ABERTURAS -->
    <template v-else-if="sub==='hoje' || sub==='analises'"></template>
    <template v-else-if="sub==='aberturas'">
      <template v-if="tela.tipo==='abertura'">
        <div class="entre"><button class="btn-link" @click="tela.tipo=''">‹ Aberturas</button><span class="suave">{{ tela.a.cor==='w' ? '⚪ de brancas' : '⚫ de pretas' }}</span></div>
        <h3 class="x-titulo">{{ tela.a.nome }} <small v-if="tela.a.status==='dominada'" class="pos">✓ dominada</small></h3>
        <div v-if="tela.a.linhas.length > 1" class="sub-abas"><button v-for="l in tela.a.linhas" :key="l.id" class="chip" :class="{ ativo: tela.l && tela.l.id===l.id }" @click="tela.l = l">{{ l.nome || 'linha' }}</button></div>
        <Visualizador v-if="tela.l" :key="tela.l.id" :lances="tela.l.lances" :orientacao="tela.a.cor"></Visualizador>
        <p v-if="tela.a.ideia" class="dica">💡 {{ tela.a.ideia }}</p>
        <p v-if="tela.a.armadilhas" class="dica">⚠️ {{ tela.a.armadilhas }}</p>
        <p v-if="tela.a.notas" class="dica">📝 {{ tela.a.notas }}</p>
        <a v-if="tela.a.link" :href="tela.a.link" target="_blank" rel="noopener" class="btn-link">Abrir link de estudo ↗</a>
        <div class="chips"><button class="chip ativo" @click="treinarAb(X.linhasPendentes([tela.a], '', true))">🎯 Treinar</button><button class="chip" @click="novaLinha(tela.a)">+ Variante</button><button v-if="tela.l" class="chip" @click="editarLinha(tela.a, tela.l)">Editar linha</button><button class="chip" @click="editarAb(tela.a)">Editar abertura</button><button class="chip" @click="marcarDominada(tela.a)">{{ tela.a.status==='dominada' ? 'Voltar a aprender' : 'Marcar dominada' }}</button></div>
        <div class="acoes"><button v-if="tela.l && tela.a.linhas.length > 1" class="btn mini perigo" @click="excluirLinha(tela.a, tela.l)">Excluir linha</button><button class="btn mini perigo" @click="excluirAb(tela.a)">Excluir abertura</button></div>
      </template>
      <template v-else-if="tela.tipo==='editarAb'">
        <div class="entre"><button class="btn-link" @click="tela.tipo = tela.a ? 'abertura' : ''">‹ Voltar</button><b>{{ edAb.v.id ? 'Editar' : 'Nova abertura' }}</b></div>
        <label class="campo">Nome <input v-model="edAb.v.nome" placeholder="ex.: Italiana"></label>
        <div class="campo"><span>Você joga com</span><div class="seg-visao"><button :class="{ ativo: edAb.v.cor==='w' }" @click="edAb.v.cor='w'">⚪ Brancas</button><button :class="{ ativo: edAb.v.cor==='b' }" @click="edAb.v.cor='b'">⚫ Pretas</button></div></div>
        <template v-if="edAb.linha"><label class="campo">Nome da linha <input v-model="edAb.linha.nome"></label><Gravador v-model="edAb.linha.lances" :orientacao="edAb.v.cor"></Gravador></template>
        <label class="campo">Ideia / plano <input v-model="edAb.v.ideia"></label>
        <label class="campo">Armadilhas <input v-model="edAb.v.armadilhas"></label>
        <label class="campo">Link (Lichess, Chess.com, vídeo) <input v-model="edAb.v.link" inputmode="url"></label>
        <label class="campo">Anotações <input v-model="edAb.v.notas"></label>
        <div class="acoes"><button class="btn" @click="tela.tipo = tela.a ? 'abertura' : ''">Cancelar</button><button class="btn primario" @click="salvarAb">Salvar</button></div>
      </template>
      <template v-else>
        <div class="caixa entre"><div class="pilha-p"><b class="grande-3">{{ pendAb.length }}</b><small class="suave">linhas para revisar hoje</small></div><button class="btn" :class="pendAb.length ? 'primario' : ''" @click="treinarAb(pendAb.length ? pendAb : X.linhasPendentes(minhas, '', true))">{{ pendAb.length ? 'Revisar' : 'Treinar todas' }}</button></div>
        <div class="x-duas">
          <div class="pilha">
            <div class="entre"><h3 class="rotulo">Meu repertório</h3><button class="btn mini primario" @click="tela.a=null; novaAb()">+ Abertura</button></div>
            <button v-for="a in minhas" :key="a.id" class="x-ab-card" :class="{ dom: a.status==='dominada' }" @click="abrirAb(a)">
              <span class="x-cor" :class="a.cor">{{ a.cor==='w' ? '♔' : '♚' }}</span>
              <span class="cresce pilha-p"><b>{{ a.nome }}</b>
                <small class="suave">{{ infoAb(a).n }} {{ infoAb(a).n === 1 ? 'linha' : 'linhas' }} · {{ infoAb(a).dom }} dominada{{ infoAb(a).dom === 1 ? '' : 's' }}{{ a.status==='dominada' ? ' · abertura dominada ✓' : '' }}</small>
                <span class="x-dom"><i :style="{ width: (infoAb(a).n ? infoAb(a).dom / infoAb(a).n * 100 : 0) + '%' }"></i></span></span>
              <span class="x-prox" :class="{ hoje: infoAb(a).pend }">{{ infoAb(a).pend ? infoAb(a).pend + ' hoje' : 'próx. ' + fd(infoAb(a).prox).slice(0, 5) }}</span>
            </button>
            <p v-if="!minhas.length" class="vazio">Escolha nas sugestões ou grave a sua jogando no tabuleiro.</p>
          </div>
          <div class="pilha">
            <h3 class="rotulo">Sugestões</h3>
            <template v-for="c in ['w','b']" :key="c">
              <small class="x-sub-rot">{{ c==='w' ? '♔ Para jogar de brancas' : '♚ Para jogar de pretas' }} · {{ sugPorCor[c].length }}</small>
              <div v-for="s in (verMaisSug[c] ? sugPorCor[c] : sugPorCor[c].slice(0, 3))" :key="s.id" class="caixa pilha-p x-sug">
                <button class="entre btn-sem" @click="sugAberta = sugAberta===s.id ? '' : s.id"><b>{{ s.nome }}</b><small class="suave">{{ sugAberta===s.id ? 'fechar' : 'ver' }}</small></button>
                <template v-if="sugAberta===s.id"><Visualizador :lances="s.lances" :orientacao="s.cor"></Visualizador><p class="dica">💡 {{ s.ideia }}</p><button class="btn primario" @click="addSug(s)">Adicionar ao repertório</button></template>
              </div>
              <button v-if="sugPorCor[c].length > 3" class="btn-link" @click="verMaisSug[c] = !verMaisSug[c]">{{ verMaisSug[c] ? 'ver menos' : 'ver mais ' + (sugPorCor[c].length - 3) }}</button>
            </template>
          </div>
        </div>
      </template>
    </template>

    <!-- MATES E TÁTICAS -->
    <template v-else-if="sub==='taticas'">
      <template v-if="tela.tipo==='padrao'">
        <div class="entre"><button class="btn-link" @click="tela.tipo=''">‹ Mates e táticas</button><small class="suave">{{ tela.p.tema }}</small></div>
        <h3 class="x-titulo">{{ tela.p.nome }}</h3>
        <Tabuleiro :fen="tela.p.fen" :orientacao="tela.p.fen.split(' ')[1]" :interativo="false"></Tabuleiro>
        <p class="dica">🔎 {{ tela.p.reconhecer }}</p>
        <label class="campo">Minha anotação <input v-model="notaPad" :placeholder="pad.notas[tela.p.id] || ''"></label>
        <div class="acoes"><button v-if="tela.p.proprio" class="btn mini perigo" @click="excluirProprio(tela.p)">Excluir</button><button v-else class="btn mini" @click="X.esconderPadrao(tela.p.id); tela.tipo=''">Esconder</button><button class="btn mini" @click="salvarNota(tela.p)">Salvar anotação</button><button class="btn mini primario" @click="treinarPad([tela.p])">Resolver</button></div>
      </template>
      <template v-else-if="tela.tipo==='novoPadrao'">
        <div class="entre"><button class="btn-link" @click="tela.tipo=''">‹ Voltar</button><b>Nova posição</b></div>
        <label class="campo">Nome <input v-model="novoP.v.nome"></label>
        <div class="grade-2"><label class="campo">Tipo <select v-model="novoP.v.tipo"><option value="tatica">Tática</option><option value="mate">Mate</option></select></label><label class="campo">Tema <select v-model="novoP.v.tema"><option v-for="t in TEMAS" :key="t">{{ t }}</option></select></label></div>
        <label class="campo">Posição (FEN) <input v-model="novoP.v.fen" placeholder="cole o FEN (Lichess/Chess.com: Compartilhar › FEN)" @input="novoP.v.solucao=[]"></label>
        <template v-if="fenValida"><p class="dica ajuda">Agora jogue a solução (os lances dos dois lados):</p><Gravador :key="novoP.v.fen" v-model="novoP.v.solucao" :fen="novoP.v.fen.trim()" :orientacao="novoP.v.fen.trim().split(' ')[1]"></Gravador></template>
        <p v-else-if="novoP.v.fen" class="alerta">FEN inválido.</p>
        <label class="campo">Como reconhecer <input v-model="novoP.v.reconhecer"></label>
        <div class="acoes"><button class="btn" @click="tela.tipo=''">Cancelar</button><button class="btn primario" @click="salvarPadrao">Salvar</button></div>
      </template>
      <template v-else>
        <div class="caixa entre"><div class="pilha-p"><b class="grande-3">{{ pendPad.length }}</b><small class="suave">posições para revisar hoje</small></div><button class="btn" :class="pendPad.length ? 'primario' : ''" @click="treinarPad(pendPad.length ? pendPad : X.padroesPendentes(pad, '', { todos: true }))">{{ pendPad.length ? 'Revisar' : 'Treinar liberadas' }}</button></div>
        <div class="entre"><span class="dica">Libere cada posição quando quiser estudar o padrão.</span><b class="num x-cont">{{ padLib.length }} de {{ totPad }}</b></div>
        <template v-if="padLib.length"><h3 class="rotulo">Liberados</h3>
          <button v-for="p in padLib" :key="p.id" class="linha bx-item" @click="abrirPad(p)"><span class="bx-emo">{{ p.tipo==='mate' ? '♚' : '⚔️' }}</span><div class="linha-info"><strong>{{ p.nome }}</strong><span class="suave">{{ '★'.repeat(p.nivel) }} · {{ p.tipo==='mate' ? (p.solucao.length > 1 ? 'mate em ' + Math.ceil(p.solucao.length/2) : 'mate em 1') : p.tema }}</span></div></button></template>
        <section v-for="g in padBlq" :key="g.t" class="pilha-p">
          <h3 class="rotulo">🔒 {{ g.nome }} <span class="suave">· {{ g.itens.length }}</span></h3>
          <div class="gram-blq"><div v-for="p in g.itens" :key="p.id" class="gram-linha"><span class="cresce">{{ p.nome }} <small class="suave">{{ '★'.repeat(p.nivel) }}</small></span><button class="btn mini" @click="liberar(p)">Liberar</button></div></div>
        </section>
        <div class="entre"><h3 class="rotulo">Minhas posições</h3><button class="btn mini" @click="novoPadrao">+ Posição</button></div>
        <button v-for="p in proprios" :key="p.id" class="linha bx-item" @click="abrirPad(p)"><span class="bx-emo">✏️</span><div class="linha-info"><strong>{{ p.nome }}</strong><span class="suave">{{ p.tema }}</span></div></button>
        <button class="x-erro-btn" @click="verErros=!verErros"><span>✍️ Errei um problema no Duolingo</span><span class="suave">{{ verErros ? '▴' : '▾' }}</span></button>
        <div v-if="verErros" class="caixa pilha-p"><small class="suave">Toque no tema para anotar. Vira estatística em Progresso › Pontos fracos.</small>
          <div class="chips"><button v-for="t in TEMAS" :key="t" class="chip" @click="erroManual(t)">{{ t }}</button></div></div>
      </template>
    </template>

    <!-- PARTIDAS -->
    <template v-else-if="sub==='partidas'">
      <template v-if="tela.tipo==='partida'">
        <div class="entre"><button class="btn-link" @click="tela.tipo=''">‹ Partidas</button><button class="btn mini" @click="editarPartida(tela.p)">Editar</button></div>
        <h3 class="x-titulo">{{ tela.p.resultado==='v' ? 'Vitória' : tela.p.resultado==='d' ? 'Derrota' : 'Empate' }} {{ tela.p.cor==='w' ? 'de brancas' : 'de pretas' }}<small class="suave"> · {{ fd(tela.p.data) }}</small></h3>
        <p class="suave">{{ tela.p.adversario || 'adversário' }}{{ tela.p.ratingAdv ? ' (' + tela.p.ratingAdv + ')' : '' }}{{ tela.p.abertura ? ' · ' + tela.p.abertura : '' }}{{ tela.p.ritmo ? ' · ' + tela.p.ritmo : '' }}</p>
        <Visualizador v-if="lancesPartida(tela.p).length" :lances="lancesPartida(tela.p)" :orientacao="tela.p.cor" :inicio="0"></Visualizador>
        <p v-if="tela.p.licao" class="dica">📝 {{ tela.p.licao }}</p>
        <a v-if="tela.p.link" :href="tela.p.link" target="_blank" rel="noopener" class="btn-link">Abrir no Chess.com ↗</a>
      </template>
      <template v-else>
        <div class="x-placar">
          <div class="x-pl v"><b class="num">{{ est.total.v }}</b><small>{{ est.total.v === 1 ? 'vitória' : 'vitórias' }}</small></div>
          <div class="x-pl e"><b class="num">{{ est.total.e }}</b><small>{{ est.total.e === 1 ? 'empate' : 'empates' }}</small></div>
          <div class="x-pl d"><b class="num">{{ est.total.d }}</b><small>{{ est.total.d === 1 ? 'derrota' : 'derrotas' }}</small></div>
          <div class="x-pl t"><b class="num">{{ est.total.pct != null ? est.total.pct + '%' : '—' }}</b><small>aproveitamento</small></div>
        </div>
        <div class="caixa pilha-p">
          <div class="meta-l"><span>♔ De brancas</span><div class="barra-prog"><i :style="{ width: (est.brancas.pct || 0) + '%' }"></i></div><b class="num">{{ est.brancas.pct ?? '—' }}{{ est.brancas.pct != null ? '%' : '' }}</b></div>
          <div class="meta-l"><span>♚ De pretas</span><div class="barra-prog"><i :style="{ width: (est.pretas.pct || 0) + '%' }"></i></div><b class="num">{{ est.pretas.pct ?? '—' }}{{ est.pretas.pct != null ? '%' : '' }}</b></div>
          <small class="suave">Aproveitamento = vitórias + metade dos empates.</small>
        </div>
        <template v-if="est.aberturas.length"><h3 class="rotulo">Aberturas · aproveitamento</h3>
          <div v-for="a in est.aberturas" :key="a.nome" class="meta-l x-ab-l" :data-tip="a.nome + ': ' + a.v + 'V ' + a.e + 'E ' + a.d + 'D'"><span class="x-ab">{{ a.nome }} <small class="suave">· {{ a.n }}</small></span><div class="barra-prog"><i :style="{ width: a.pct + '%' }"></i></div><b class="num">{{ a.pct }}%</b></div></template>
        <div class="caixa pilha-p"><div class="entre"><div class="pilha-p"><small class="suave">Chess.com</small><b>{{ cfg.chesscom || 'não informado' }}</b></div><button class="btn mini" @click="userCC.v = cfg.chesscom || ''; userCC.aberto = true">{{ cfg.chesscom ? 'Alterar' : 'Informar' }}</button></div>
          <button class="btn" :disabled="ccEst.ocupado || !cfg.chesscom" @click="atualizarCC">{{ ccEst.ocupado ? 'Buscando…' : '↻ Buscar partidas (últimos 3 meses)' }}</button></div>
        <div class="entre"><div class="sub-abas x-filtros"><button v-for="f in [['todas','Todas'],['v','Vitórias'],['d','Derrotas'],['e','Empates'],['cc','Chess.com'],['manual','Manuais']]" :key="f[0]" class="chip" :class="{ ativo: fP===f[0] }" @click="fP=f[0]">{{ f[1] }}</button></div></div>
        <button class="btn" @click="novaPartida">+ Anotar partida</button>
        <button v-for="p in listaP" :key="p.id" class="linha bx-item" @click="Object.assign(tela, { tipo: 'partida', p })"><span class="x-res" :class="p.resultado">{{ p.resultado.toUpperCase() }}</span><div class="linha-info"><strong>{{ p.adversario || 'partida' }}{{ p.ratingAdv ? ' (' + p.ratingAdv + ')' : '' }}</strong><span class="suave">{{ fd(p.data) }} · {{ p.cor==='w' ? '♔ brancas' : '♚ pretas' }}{{ p.abertura ? ' · ' + p.abertura : '' }}{{ p.licao ? ' · 📝' : '' }}</span></div></button>
        <p v-if="!listaP.length" class="vazio">Nenhuma partida ainda. Quando voltar a jogar no Chess.com, toque em “Buscar partidas”.</p>
      </template>
    </template>

    <!-- PROGRESSO -->
    <Materiais v-else-if="sub==='materiais'" trilha="xadrez"></Materiais>
    <template v-else-if="sub==='progresso'">
      <div class="caixa entre"><div class="pilha-p"><small class="suave">Rating do Xadrez (Duolingo)</small><b class="grande-3">{{ rating ? rating.valor : '—' }}</b><small class="suave" v-if="rating">em {{ fd(rating.data) }}</small></div><button class="btn" @click="edR.v = rating ? String(rating.valor) : ''; edR.aberto = true">Atualizar</button></div>
      <div v-for="g in [['cc', 'Chess.com (pelas suas partidas)', 'l-cc', 'p-cc'], ['duo', 'Duolingo', 'l-duo', 'p-duo']].filter((x) => grafico[x[0]] && grafico[x[0]].n > 1)" :key="g[0]" class="caixa pilha-p x-graf">
        <div class="entre"><b>Rating · {{ g[1] }}</b><span class="num" :class="grafico[g[0]].dif >= 0 ? 'x-sobe' : 'x-desce'">{{ grafico[g[0]].ult }} <small>{{ grafico[g[0]].dif >= 0 ? '▲' : '▼' }} {{ Math.abs(grafico[g[0]].dif) }}</small></span></div>
        <svg :viewBox="'0 0 ' + grafico[g[0]].W + ' ' + grafico[g[0]].H" class="x-svg" role="img" :aria-label="'Gráfico do rating ' + g[1]">
          <path :d="grafico[g[0]].d" :class="g[2]"></path>
          <circle v-for="(p, i) in grafico[g[0]].pts" :key="i" :cx="p.x" :cy="p.y" r="3" :class="g[3]" :data-tip="p.tip"></circle>
        </svg>
      </div>
      <div v-if="cc && cc.quando" class="bx-resumo">
        <div v-for="k in [['rapida','Rápida'],['blitz','Blitz'],['bullet','Bullet'],['diaria','Diária'],['problemas','Problemas']].filter(k => cc[k[0]])" :key="k[0]" class="mini-cartao"><small>Chess.com · {{ k[1] }}</small><b class="num">{{ cc[k[0]] }}</b></div>
      </div>
      <div class="bx-resumo"><div class="mini-cartao"><small>Treinos (30 dias)</small><b class="num">{{ t30.n }}</b><small class="suave">{{ t30.n ? Math.round(t30.ok / t30.n * 100) + '% sem ajuda' : '' }}</small></div>
        <div class="mini-cartao"><small>Repertório</small><b class="num">{{ minhas.length }}</b><small class="suave">{{ minhas.filter(a => a.status==='dominada').length }} {{ minhas.filter(a => a.status==='dominada').length === 1 ? 'dominada' : 'dominadas' }}</small></div></div>
      <div class="caixa pilha-p"><b>Treinos por semana</b>
        <div class="x-sem"><div v-for="w in semanas" :key="w.a" class="x-sem-c" :data-tip="w.tip"><span><i :style="{ height: w.h + '%' }"></i></span><small>{{ w.n }}</small></div></div>
        <small class="suave">Últimas 8 semanas (domingo a sábado), sem contar erros anotados.</small></div>
      <h3 class="rotulo">Pontos fracos (30 dias)</h3>
      <div v-for="f in fracos" :key="f.tema" class="fraco"><div class="meta-l" :data-tip="f.tema + ': ' + f.er + ' erro(s), ' + f.ac + ' acerto(s)'"><span>{{ f.tema }}</span><div class="barra-prog verm"><i :style="{ width: (f.er / maxFraco * 100) + '%' }"></i></div><b class="num">{{ f.er }}</b></div><button class="btn mini" @click="treinarTema(f.tema)">Treinar</button></div>
      <p v-if="!fracos.length" class="vazio">Sem erros registrados. Eles aparecem aqui quando você erra um treino ou anota um erro do Duolingo.</p>
    </template>

    <Modal v-if="edP.aberto" :titulo="edP.v.id ? 'Editar partida' : 'Anotar partida'" @fechar="edP.aberto=false">
      <div class="grade-2"><label class="campo">Data <input type="date" v-model="edP.v.data"></label><label class="campo">Cor <select v-model="edP.v.cor"><option value="w">Brancas</option><option value="b">Pretas</option></select></label></div>
      <div class="seg-visao"><button v-for="r in [['v','Vitória'],['e','Empate'],['d','Derrota']]" :key="r[0]" :class="{ ativo: edP.v.resultado===r[0] }" @click="edP.v.resultado=r[0]">{{ r[1] }}</button></div>
      <div class="grade-2"><label class="campo">Adversário <input v-model="edP.v.adversario"></label><label class="campo">Rating dele <input v-model="edP.v.ratingAdv" inputmode="numeric"></label></div>
      <label class="campo">Abertura <input v-model="edP.v.abertura" list="x-abs"><datalist id="x-abs"><option v-for="a in minhas" :key="a.id" :value="a.nome"></option></datalist></label>
      <label class="campo">Lição aprendida <input v-model="edP.v.licao" placeholder="ex.: deixei o cavalo solto"></label>
      <label class="campo">PGN (opcional) <textarea v-model="edP.v.pgn" rows="2"></textarea></label>
      <label class="campo">Link (opcional) <input v-model="edP.v.link" inputmode="url"></label>
      <div class="acoes"><button v-if="edP.v.id" class="btn perigo" @click="excluirPartida">Excluir</button><span class="espaco"></span><button class="btn" @click="edP.aberto=false">Cancelar</button><button class="btn primario" @click="salvarPartida">Salvar</button></div>
    </Modal>
    <Modal v-if="userCC.aberto" titulo="Usuário do Chess.com" @fechar="userCC.aberto=false">
      <label class="campo">Nome de usuário (público, sem senha) <input v-model="userCC.v" autocapitalize="off" autocomplete="off"></label>
      <div class="acoes"><button class="btn" @click="userCC.aberto=false">Cancelar</button><button class="btn primario" @click="salvarUserCC">Salvar</button></div>
    </Modal>
    <Modal v-if="edR.aberto" titulo="Rating do Xadrez (Duolingo)" @fechar="edR.aberto=false">
      <label class="campo">Rating atual <input v-model="edR.v" inputmode="numeric" @keyup.enter="salvarRating"></label>
      <div class="acoes"><button class="btn" @click="edR.aberto=false">Cancelar</button><button class="btn primario" @click="salvarRating">Salvar</button></div>
    </Modal>
  </div>`
};
