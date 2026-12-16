// Estudos › Metas: metas pessoais automáticas (dados do app) ou manuais, com prazo anual, trimestral, mensal ou livre.
import { reactive, ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { lerNumero, fmtNum } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as F from '../servicos/fin-servico.js';
import * as P from '../servicos/pessoal-servico.js';
import { metasVivas } from '../servicos/metas-vivas.js';
import { imagensVivas, ImagemPicker } from '../servicos/imagens-servico.js';
import { difDias } from '../servicos/rotina-servico.js';

const PERIODOS = { mes: 'Mês', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Ano', livre: 'Livre' };
// v2.33.0: 4 prazos, cada um com seu período (mês, trimestre, semestre, ano)
const VISTAS = [{ k: 'mes', n: 'Mês', p: 'curto', tam: 1 }, { k: 'trimestre', n: 'Trimestre', p: 'medio', tam: 3 }, { k: 'semestre', n: 'Semestre', p: 'semestral', tam: 6 }, { k: 'ano', n: 'Ano', p: 'longo', tam: 12 }];
const MES3 = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const ICONES = { estudo: '⏱', duo: '🔥', agua: '💧', rotina: '✅', leituras: '📚', caixinha: '💰', manual: '✍️', pos: '🎓', posDias: '📘', atividade: '✅', chamado: '📻' };
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export default {
  components: { Modal, ImagemPicker },
  props: { escopo: { type: String, default: 'vida' } }, // v2.35.0: 'jogo' = aba Jogo da Ficha (só metas do jogo)
  setup(props) {
    const imgs = imagensVivas(), picker = ref(null); // foto da meta (cartão no estilo "Meu sonho")
    const MVv = metasVivas(), { hoje, metas, caixas, finLiberado, atividades, jCh } = MVv;
    const doJogo = props.escopo === 'jogo', noEscopo = (m) => P.ehJogo(m) === doJogo;
    const lista = computed(() => MVv.lista.value.filter(noEscopo));
    const fontesEsc = Object.fromEntries(Object.entries(P.FONTES).filter(([, f]) => !!f.jogo === doJogo));
    const filtro = ref('ativas');
    const ativas = computed(() => lista.value.filter((m) => m.estado !== 'concluida' && m.estado !== 'encerrada').sort((a, b) => a.fim.localeCompare(b.fim)));
    const concluidas = computed(() => lista.value.filter((m) => m.estado === 'concluida').sort((a, b) => (b.concluidaEm || b.fim).localeCompare(a.concluidaEm || a.fim)));
    const encerradas = computed(() => lista.value.filter((m) => m.estado === 'encerrada').sort((a, b) => b.fim.localeCompare(a.fim)));
    // busca, filtro por prazo, ordenação e grupos que recolhem (Fase 6)
    const busca = ref(''), ordem = ref(localStorage.getItem('metasOrdem') || 'prazo');
    const recolhidos = ref((() => { try { return JSON.parse(localStorage.getItem('metasRecolhidos')) || []; } catch { return []; } })());
    const alternarGrupo = (k) => { recolhidos.value = recolhidos.value.includes(k) ? recolhidos.value.filter((x) => x !== k) : [...recolhidos.value, k]; try { localStorage.setItem('metasRecolhidos', JSON.stringify(recolhidos.value)); } catch { /* sem armazenamento */ } };
    const mudarOrdem = (v) => { ordem.value = v; try { localStorage.setItem('metasOrdem', v); } catch { /* sem armazenamento */ } };
    const passa = (m) => { const q = norm(busca.value.trim()); return !q || norm(m.nome).includes(q); };
    const ordenar = (L) => [...L].sort(ordem.value === 'progresso' ? (a, b) => (b.pct || 0) - (a.pct || 0) : ordem.value === 'nome' ? (a, b) => a.nome.localeCompare(b.nome, 'pt-BR') : (a, b) => a.fim.localeCompare(b.fim));
    // prazo e período escolhidos (setas andam de período em período)
    const vista = ref(sessionStorage.getItem('metasVista') || 'mes'), desl = ref(0);
    const irVista = (k) => { vista.value = k; desl.value = 0; try { sessionStorage.setItem('metasVista', k); } catch { /* sem armazenamento */ } };
    const V = computed(() => VISTAS.find((x) => x.k === vista.value) || VISTAS[0]);
    const per = computed(() => {
      const tam = V.value.tam, i0 = Math.floor((+hoje.slice(5, 7) - 1) / tam) * tam + desl.value * tam;
      const y = +hoje.slice(0, 4) + Math.floor(i0 / 12), m0 = ((i0 % 12) + 12) % 12, mf = m0 + tam - 1, pad = (n) => String(n).padStart(2, '0');
      const inicio = `${y}-${pad(m0 + 1)}-01`, fim = `${y}-${pad(mf + 1)}-${new Date(y, mf + 1, 0).getDate()}`;
      const rot = tam === 1 ? new Date(y, m0, 15).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : tam === 3 ? `${m0 / 3 + 1}º trimestre ${y}` : tam === 6 ? `${m0 / 6 + 1}º semestre ${y}` : String(y);
      return { inicio, fim, rot, resta: hoje >= inicio && hoje <= fim ? difDias(fim, hoje) + 1 : 0 };
    });
    const doPer = computed(() => {
      const { inicio, fim } = per.value, pz = V.value.p;
      const L = ordenar(lista.value.filter((m) => m.prazo === pz && m.inicio <= fim && m.fim >= inicio && passa(m)));
      const grupos = [{ k: 'parte', n: 'Parte de uma meta maior', itens: L.filter((m) => m.paiId) }, { k: 'todo', n: 'Todo mês', itens: L.filter((m) => !m.paiId && (m.grupoId || m.repete)) },
        { k: 'solta', n: vista.value === 'ano' ? 'Metas do ano' : 'Só deste período', itens: L.filter((m) => !m.paiId && !m.grupoId && !m.repete) }].filter((g) => g.itens.length);
      return { grupos, total: L.length, feitas: L.filter((m) => m.estado === 'concluida').length };
    });
    const paiDe = (m) => lista.value.find((x) => x.id === m.paiId) || null;
    const tagPai = (m) => { const p = paiDe(m); return p ? '↑ ' + P.PRAZOS[p.prazo].nome.slice(0, -1) + ' · ' + fmtV(p, p.alvo) + (p.periodo === 'ano' ? '' : ' até ' + fd(p.fim)) : ''; };
    // faixa dos 12 meses de uma meta dividida
    const faixa = (m) => lista.value.filter((x) => x.paiId === m.id && x.periodo === 'mes').sort((a, b) => a.inicio.localeCompare(b.inicio))
      .map((x) => ({ id: x.id, l: MES3[+x.inicio.slice(5, 7) - 1][0], c: x.estado === 'concluida' ? 'ok' : x.inicio <= hoje && x.fim >= hoje ? 'now' : x.fim < hoje ? 'nao' : '', t: MES3[+x.inicio.slice(5, 7) - 1] + ': ' + fmtV(x, x.alvo) + ' · ' + estTxt[x.estado] }));
    async function combinadas() { const n = await (doJogo ? P.usarMetasJogo() : P.usarMetasCombinadas()); avisar(n ? `${n} metas de 2027 adicionadas` : 'As metas combinadas já estão aqui'); }
    const visiveis = computed(() => (filtro.value === 'concluidas' ? concluidas.value : encerradas.value).filter(passa));
    const icone = (m) => (m.tipo === 'manual' ? ICONES.manual : ICONES[m.fonte] || '🎯');
    // quanto falta e em que ritmo para bater no prazo
    function ritmo(m) {
      if (m.estado === 'concluida' || m.estado === 'encerrada' || m.estado === 'aguardando' || m.bloqueado) return '';
      if (m.estado === 'futura') return 'começa em ' + fd(m.inicio).slice(0, 5);
      if (m.fonte === 'rotina') return m.atual >= m.alvo ? 'acima do alvo' : `faltam ${m.alvo - m.atual} pts na média`;
      const falta = Math.max(0, m.alvo - m.atual), dias = Math.max(1, m.restamDias + 1), ps = P.passoSemana(m); // v2.32.0: passo da semana
      if (m.paiId && m.de != null) return `${m.unidade === 'R$' ? 'guardar' : '+'} ${fmtV(m, m.alvo - m.de)} no mês · faltam ${fmtV(m, falta)}` + (ps ? ` · passo da semana: ${fmtV(m, ps)}` : '');
      if (m.unidade === 'dias') return falta > dias ? `faltam ${fmtNum(falta)} dias e restam ${dias} no prazo: não dá mais para bater` : `faltam ${fmtNum(falta)} ${falta === 1 ? 'dia' : 'dias'} · passo da semana: ${ps} ${ps === 1 ? 'dia' : 'dias'}`;
      return `faltam ${fmtV(m, falta)}` + (ps ? ` · passo da semana: ${m.unidade === 'h' ? hmH(ps) : fmtV(m, ps)}` : '');
    }
    const hmH = (h) => { const min = Math.round(h * 60); return min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min} min`; };

    const ed = reactive({ aberto: false, v: {} });
    const anoAtual = hoje.slice(0, 4), triAtual = String(Math.floor((+hoje.slice(5, 7) - 1) / 3) + 1);
    const semAtual = +hoje.slice(5, 7) <= 6 ? '1' : '2';
    function nova() { Object.assign(ed, { aberto: true, v: { nome: '', tipo: 'auto', fonte: doJogo ? 'jPosto' : 'estudo', caixinhaId: '', filtroTipo: '', ref: '', alvo: '', unidade: '', periodo: vista.value, ano: anoAtual, tri: triAtual, sem: semAtual, mes: hoje.slice(0, 7), inicio: hoje, fim: '', dividida: false, plano: [], deTxt: '', repete: false } }); }
    function editar(m) {
      const raw = metas.value.find((x) => x.id === (m.paiId || m.grupoId || m.id)) || m; // parte de meta dividida ou repetida: edita a meta de origem
      Object.assign(ed, { aberto: true, v: { id: raw.id, nome: raw.nome, tipo: raw.tipo, fonte: raw.fonte || 'estudo', caixinhaId: raw.caixinhaId || '', filtroTipo: raw.filtroTipo || '', ref: raw.ref || '', alvo: String(raw.alvo).replace('.', ','), unidade: raw.unidade, periodo: raw.periodo === 'custom' ? 'livre' : raw.periodo, ano: raw.inicio.slice(0, 4), tri: String(Math.floor((+raw.inicio.slice(5, 7) - 1) / 3) + 1), sem: +raw.inicio.slice(5, 7) <= 6 ? '1' : '2', mes: raw.inicio.slice(0, 7), inicio: raw.inicio, fim: raw.fim,
        dividida: !!raw.dividida, plano: [...(raw.plano || [])], deTxt: raw.de != null ? String(raw.de).replace('.', ',') : '', repete: !!raw.repete } });
    }
    // divisão do ano (v2.33.0)
    const contaEd = computed(() => P.contaDe(ed.v));
    const decEd = () => (ed.v.tipo === 'auto' && P.FONTES[ed.v.fonte]?.unidade === 'h' ? 1 : 0);
    const deEd = () => (contaEd.value === 'chegar' ? lerNumero(ed.v.deTxt) || 0 : 0);
    // meses do plano: o ano inteiro ou, com datas fixas, os meses até a data (v2.34.0)
    const podeDividir = computed(() => (ed.v.periodo === 'ano' || ed.v.periodo === 'livre') && !(ed.v.tipo === 'auto' && ed.v.fonte === 'rotina'));
    const mesesEd = computed(() => (ed.v.periodo === 'ano' ? MES3.map((n) => ({ n })) : ed.v.inicio && ed.v.fim && ed.v.fim >= ed.v.inicio ? P.mesesDe(ed.v.inicio, ed.v.fim).map((x) => ({ n: MES3[+x.inicio.slice(5, 7) - 1] + '/' + x.inicio.slice(2, 4) })) : []));
    function replanejar() { const alvo = lerNumero(ed.v.alvo), n = mesesEd.value.length; ed.v.plano = ed.v.dividida && alvo > 0 && n ? P.dividirPlano(contaEd.value, deEd(), alvo, decEd(), 0, [], n) : []; }
    const porMes = computed(() => { const n = ed.v.plano.length; return n ? (contaEd.value === 'chegar' ? (lerNumero(ed.v.alvo) - deEd()) / n : lerNumero(ed.v.alvo) / n) : 0; });
    function mudarMes(i, txt) { const v = lerNumero(txt); if (!(v >= 0) || i === ed.v.plano.length - 1) return replanejar(); ed.v.plano = P.reajustarPlano(contaEd.value, deEd(), lerNumero(ed.v.alvo), ed.v.plano, i, v, decEd()); }
    const tri = (q) => P.planoTri(contaEd.value, ed.v.plano, q), sem = (s) => P.planoSem(contaEd.value, ed.v.plano, s);
    async function salvar() {
      const v = ed.v, alvo = lerNumero(v.alvo);
      if (!v.nome.trim()) return avisar('Informe o nome');
      if (!(alvo > 0)) return avisar('Informe o alvo');
      if (v.tipo === 'auto' && v.fonte === 'caixinha' && !v.caixinhaId) return avisar(finLiberado ? 'Escolha a caixinha' : 'Abra Finanças (senha) para escolher a caixinha');
      if (v.fonte === 'ccRating' && !v.ref) v.ref = 'rapida';
      if (v.tipo === 'auto' && P.FONTES[v.fonte]?.ref && !String(v.ref || '').trim()) return avisar('Informe o nome da atividade ou do Chamado');
      if (v.periodo === 'livre' && (!v.inicio || !v.fim || v.fim < v.inicio)) return avisar('Datas inválidas');
      const dividida = podeDividir.value && v.dividida;
      if (dividida) { // o plano tem que fechar no alvo (alvo ou datas mudaram depois de dividir: reparte de novo)
        const fecha = contaEd.value === 'chegar' ? v.plano[v.plano.length - 1] : v.plano.reduce((a, x) => a + x, 0);
        if (v.plano.length !== mesesEd.value.length || Math.abs(fecha - alvo) > 0.01) replanejar();
      }
      await P.salvarMeta({ ...v, alvo, dividida, plano: dividida ? v.plano : null, de: dividida && contaEd.value === 'chegar' ? deEd() : null }); ed.aberto = false;
      avisar(dividida ? (v.periodo === 'ano' ? 'Meta salva e dividida em 12 meses, 4 trimestres e 2 semestres' : `Meta salva e dividida em ${v.plano.length} meses`) : v.repete && v.periodo === 'mes' ? 'Meta salva para todos os meses até dezembro' : 'Meta salva');
    }
    async function excluir() { if (!(await confirmar({ titulo: `Excluir a meta “${ed.v.nome}”?`, ok: 'Excluir', perigo: true }))) return; await P.excluirMeta(ed.v.id); ed.aberto = false; avisar('Meta excluída'); }
    const pm = reactive({ aberto: false, m: null, valor: '' });
    const abrirProgresso = (m) => { const x = (m.paiId && paiDe(m)) || m; Object.assign(pm, { aberto: true, m: x, valor: String(x.atual).replace('.', ',') }); };
    async function somar(n) { await P.progressoManual(pm.m.id, (pm.m.atual || 0) + n); pm.aberto = false; avisar('Progresso atualizado'); }
    async function definir() { const v = lerNumero(pm.valor); if (!(v >= 0)) return avisar('Valor inválido'); await P.progressoManual(pm.m.id, v); pm.aberto = false; avisar('Progresso atualizado'); }

    const fmtV = (m, x) => m.unidade === 'R$' ? F.fmtR(x) : fmtNum(Math.round(x * 10) / 10) + (m.unidade ? ' ' + m.unidade : '');
    const fd = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(2, 4);
    const perTxt = (m) => m.periodo === 'ano' ? 'Ano ' + m.inicio.slice(0, 4) : m.periodo === 'semestre' ? `${+m.inicio.slice(5, 7) <= 6 ? 1 : 2}º sem ${m.inicio.slice(0, 4)}` : m.periodo === 'trimestre' ? `${Math.floor((+m.inicio.slice(5, 7) - 1) / 3) + 1}º tri ${m.inicio.slice(0, 4)}` : m.periodo === 'mes' ? new Date(m.inicio + 'T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : `${fd(m.inicio)} a ${fd(m.fim)}`;
    const estTxt = { concluida: 'Concluída 🏆', encerrada: 'Prazo encerrado', futura: 'Ainda não começou', ritmo: 'No ritmo', atrasada: 'Abaixo do ritmo', aguardando: 'Aguardando dados' };
    const caixasOpc = computed(() => caixas.value ? Object.entries(caixas.value).map(([id, x]) => ({ id, nome: x.nome })) : []);
    return { VISTAS, MES3, PRAZOS: P.PRAZOS, PARTE: P.PARTE, vista, irVista, V, desl, per, doPer, paiDe, tagPai, faixa, contaEd, replanejar, mudarMes, podeDividir, mesesEd, porMes, tri, sem, MARCOS: P.MARCOS, temMarcos: P.temMarcos, busca, ordem, mudarOrdem, recolhidos, alternarGrupo, imgs, picker, metas, fd, ativas, concluidas, encerradas, icone, ritmo, visiveis, filtro, ed, nova, editar, salvar, excluir, pm, abrirProgresso, somar, definir, fmtV, perTxt, estTxt, FONTES: P.FONTES, fontesEsc, doJogo, TIPOS: P.TIPOS_LEIT, PERIODOS, caixasOpc, finLiberado, fmtNum, combinadas, temCombinadas: computed(() => (doJogo ? P.IDS_JOGO : P.IDS_COMBINADAS).every((id) => metas.value.some((m) => m.id === id))), novasComb: computed(() => doJogo ? 0 : P.IDS_COMBINADAS.filter((id) => !metas.value.some((m) => m.id === id)).length + (metas.value.some((m) => m.id === 'meta27-jur-xadrez' && m.tipo === 'manual' && !m.excluido) ? 1 : 0)), nomesAtiv: computed(() => atividades.value.filter((a) => !a.excluido).map((a) => a.nome)), nomesCh: computed(() => jCh.value.filter((c) => !c.excluido).map((c) => c.nome)) };
  },
  template: `
  <div class="pilha metas">
    <div class="seg-visao"><button :class="{ ativo: filtro==='ativas' }" @click="filtro='ativas'">Por prazo</button><button :class="{ ativo: filtro==='concluidas' }" @click="filtro='concluidas'">Concluídas · {{ concluidas.length }}</button><button :class="{ ativo: filtro==='encerradas' }" @click="filtro='encerradas'">Encerradas · {{ encerradas.length }}</button></div>
    <div class="met-ferr"><input v-model="busca" type="search" placeholder="Buscar meta" aria-label="Buscar meta">
      <select :value="ordem" aria-label="Ordenar metas" @change="mudarOrdem($event.target.value)"><option value="prazo">Prazo final</option><option value="progresso">Progresso</option><option value="nome">Nome</option></select></div>
    <template v-if="filtro==='ativas'">
      <button v-if="!temCombinadas || novasComb" class="btn met-comb" @click="combinadas">{{ doJogo ? 'Usar as metas do jogo sugeridas para 2027' : metas.some((m) => m.id.startsWith('meta27-')) ? 'Adicionar ' + novasComb + ' metas novas (Duolingo e Chess.com)' : 'Usar as metas combinadas de 2027' }}</button>
      <div class="met-vista" role="tablist" aria-label="Prazo"><button v-for="x in VISTAS" :key="x.k" role="tab" :class="{ on: vista === x.k }" :aria-selected="vista === x.k" @click="irVista(x.k)">{{ x.n }}<small>{{ PRAZOS[x.p].nome }}</small></button></div>
      <div class="met-per"><button class="met-seta" aria-label="Período anterior" @click="desl--">‹</button><span><b>{{ per.rot }}</b><small>{{ doPer.feitas }} de {{ doPer.total }} cumpridas{{ per.resta ? ' · ' + per.resta + (per.resta === 1 ? ' dia restante' : ' dias restantes') : '' }}</small></span><button class="met-seta" aria-label="Próximo período" @click="desl++">›</button></div>
      <p v-if="doJogo" class="met-lore">"{{ PRAZOS[V.p].lore }}" · metas do jogo valem baú e troféu, sem XP (para não empurrar o próprio jogo)</p>
      <p v-else class="met-lore">"{{ PRAZOS[V.p].lore }}" · ao concluir: +{{ PRAZOS[V.p].xp }} XP e baú<template v-if="PARTE[V.p]"> · parte de meta do ano: +{{ PARTE[V.p].xp }} XP</template></p>
      <div v-if="!doPer.total" class="caixa pilha cur-vazio"><span class="cur-vazio-ico">🎯</span><b>Nenhuma meta neste período</b><p class="suave">Metas automáticas contam sozinhas com os dados do app. Uma meta do ano pode ser dividida em meses, trimestres e semestres.</p><button class="btn primario" @click="nova">+ Nova meta</button></div>
      <section v-for="g in doPer.grupos" :key="g.k" class="pilha-p">
        <button class="met-gcab" :aria-expanded="!recolhidos.includes(g.k)" @click="alternarGrupo(g.k)"><span class="met-gt"><b>{{ g.n }} <em>{{ g.itens.length }}</em></b></span><span class="suave">{{ recolhidos.includes(g.k) ? 'expandir ▾' : 'recolher ▴' }}</span></button>
        <template v-if="!recolhidos.includes(g.k)">
        <div class="met-grade"><template v-for="m in g.itens" :key="m.id"><div class="met-card" :class="m.estado" role="button" tabindex="0" @click="editar(m)" @keyup.enter="editar(m)">
          <div v-if="imgs['meta:' + m.id]" class="met-img" :style="{ backgroundImage: 'linear-gradient(180deg,rgba(11,13,16,0) 40%,rgba(11,13,16,.6)),url(' + imgs['meta:' + m.id] + ')' }"><button class="met-img-bt" @click.stop="picker = m">trocar foto</button></div>
          <div class="met-topo">
            <span class="anel cur-anel met-anel" :style="{ '--p': m.bloqueado ? 0 : m.pct }"><b>{{ icone(m) }}</b></span>
            <span class="cresce pilha-p"><b>{{ m.nome }}</b><small class="suave">{{ perTxt(m) }} · {{ m.tipo==='auto' ? 'automática' : 'manual' }}{{ m.tipo==='manual' && m.ini > m.inicio ? ' · desde ' + fd(m.ini).slice(0, 5) : '' }}</small></span>
            <button v-if="m.tipo==='manual' && m.estado!=='concluida'" class="btn mini" @click.stop="abrirProgresso(m)">Atualizar</button>
          </div>
          <template v-if="m.bloqueado"><span class="suave">🔒 Abra Finanças com a senha para ver esta meta.</span></template>
          <template v-else>
            <div class="entre"><b class="num">{{ fmtV(m, m.atual) }} <small class="suave">de {{ fmtV(m, m.alvo) }}</small></b><span class="met-est" :class="m.estado">{{ estTxt[m.estado] }}</span></div>
            <span class="met-barra"><i :style="{ width: m.pct + '%' }"></i><em v-if="m.estado==='ritmo' || m.estado==='atrasada'" :style="{ left: m.espPct + '%' }" :data-tip="'Esperado hoje: ' + fmtV(m, m.esperado)"></em><b v-for="p in (temMarcos(m) ? MARCOS : [])" :key="p" class="met-mc" :class="{ ok: m.marcos && m.marcos[p] }" :style="{ left: p + '%' }" :title="'Marco de ' + p + '%'"></b></span>
            <small class="suave">{{ m.estado==='concluida' ? (m.concluidaEm ? 'Batida em ' + fd(m.concluidaEm) : 'Meta batida') : m.estado==='aguardando' ? 'A contagem ainda não começou (período de teste).' : m.estado==='encerrada' ? m.pct + '% feito até ' + fd(m.fim) : m.pct + '% feito · ' + ritmo(m) }}</small>
            <span v-if="m.paiId" class="met-pai">{{ tagPai(m) }}</span>
            <span v-if="m.dividida" class="met-faixa" role="img" :aria-label="faixa(m).map((x) => x.t).join('; ')"><i v-for="x in faixa(m)" :key="x.id" :class="x.c" :title="x.t">{{ x.l }}</i></span>
          </template>
        </div></template></div></template>
      </section>
    </template>
    <template v-else>
      <p v-if="!visiveis.length" class="vazio">{{ filtro==='concluidas' ? 'Nenhuma meta concluída ainda.' : 'Nenhuma meta encerrada sem bater.' }}</p>
      <div class="met-grade"><template v-for="m in visiveis" :key="m.id"><div class="met-card" :class="m.estado" role="button" tabindex="0" @click="editar(m)" @keyup.enter="editar(m)">
          <div v-if="imgs['meta:' + m.id]" class="met-img" :style="{ backgroundImage: 'linear-gradient(180deg,rgba(11,13,16,0) 40%,rgba(11,13,16,.6)),url(' + imgs['meta:' + m.id] + ')' }"><button class="met-img-bt" @click.stop="picker = m">trocar foto</button></div>
          <div class="met-topo">
            <span class="anel cur-anel met-anel" :style="{ '--p': m.bloqueado ? 0 : m.pct }"><b>{{ icone(m) }}</b></span>
            <span class="cresce pilha-p"><b>{{ m.nome }}</b><small class="suave">{{ perTxt(m) }} · {{ m.tipo==='auto' ? 'automática' : 'manual' }}{{ m.tipo==='manual' && m.ini > m.inicio ? ' · desde ' + fd(m.ini).slice(0, 5) : '' }}</small></span>
            <button v-if="m.tipo==='manual' && m.estado!=='concluida'" class="btn mini" @click.stop="abrirProgresso(m)">Atualizar</button>
          </div>
          <template v-if="m.bloqueado"><span class="suave">🔒 Abra Finanças com a senha para ver esta meta.</span></template>
          <template v-else>
            <div class="entre"><b class="num">{{ fmtV(m, m.atual) }} <small class="suave">de {{ fmtV(m, m.alvo) }}</small></b><span class="met-est" :class="m.estado">{{ estTxt[m.estado] }}</span></div>
            <span class="met-barra"><i :style="{ width: m.pct + '%' }"></i><em v-if="m.estado==='ritmo' || m.estado==='atrasada'" :style="{ left: m.espPct + '%' }" :data-tip="'Esperado hoje: ' + fmtV(m, m.esperado)"></em><b v-for="p in (temMarcos(m) ? MARCOS : [])" :key="p" class="met-mc" :class="{ ok: m.marcos && m.marcos[p] }" :style="{ left: p + '%' }" :title="'Marco de ' + p + '%'"></b></span>
            <small class="suave">{{ m.estado==='concluida' ? (m.concluidaEm ? 'Batida em ' + fd(m.concluidaEm) : 'Meta batida') : m.estado==='aguardando' ? 'A contagem ainda não começou (período de teste).' : m.estado==='encerrada' ? m.pct + '% feito até ' + fd(m.fim) : m.pct + '% feito · ' + ritmo(m) }}</small>
          </template>
        </div></template></div>
    </template>
    <button class="fab" @click="nova" aria-label="Nova meta">+</button>
    <Modal v-if="ed.aberto" :titulo="ed.v.id ? 'Editar meta' : 'Nova meta'" @fechar="ed.aberto=false">
      <label class="campo">Nome <input v-model="ed.v.nome" placeholder="Ex.: Estudar 200 h, Ler 12 livros"></label>
      <div v-if="!doJogo" class="abas-seg"><button :class="{ ativo: ed.v.tipo==='auto' }" @click="ed.v.tipo='auto'">Automática</button><button :class="{ ativo: ed.v.tipo==='manual' }" @click="ed.v.tipo='manual'">Manual</button></div>
      <template v-if="ed.v.tipo==='auto'">
        <label class="campo">Medir por <select v-model="ed.v.fonte"><option v-for="(f,k) in fontesEsc" :key="k" :value="k">{{ f.nome }}</option></select></label>
        <label v-if="ed.v.fonte==='caixinha'" class="campo">Caixinha <select v-model="ed.v.caixinhaId" :disabled="!finLiberado"><option value="">{{ finLiberado ? 'Escolha…' : '🔒 abra Finanças (senha)' }}</option><option v-for="c in caixasOpc" :key="c.id" :value="c.id">{{ c.nome }}</option></select></label>
        <label v-if="ed.v.fonte==='ccRating'" class="campo">Ritmo <select v-model="ed.v.ref"><option value="rapida">Rápida</option><option value="blitz">Blitz</option><option value="bullet">Bullet</option></select></label>
        <label v-else-if="FONTES[ed.v.fonte]?.ref" class="campo">{{ FONTES[ed.v.fonte].ref }} <input v-model="ed.v.ref" :list="ed.v.fonte==='atividade' ? 'met-ativ' : 'met-ch'" placeholder="Ex.: Apagar as luzes"></label>
        <datalist id="met-ativ"><option v-for="n in nomesAtiv" :key="n" :value="n"></option></datalist><datalist id="met-ch"><option v-for="n in nomesCh" :key="n" :value="n"></option></datalist>
        <label v-if="ed.v.fonte==='leituras'" class="campo">Tipo <select v-model="ed.v.filtroTipo"><option value="">Todos</option><option v-for="(n,k) in TIPOS" :key="k" :value="k">{{ n }}</option></select></label>
      </template>
      <div class="grade-2">
        <label class="campo">Alvo ({{ ed.v.tipo==='auto' ? FONTES[ed.v.fonte].unidade : 'número' }}) <input v-model="ed.v.alvo" inputmode="decimal" @change="ed.v.dividida && replanejar()"></label>
        <label v-if="ed.v.tipo==='manual'" class="campo">Unidade <input v-model="ed.v.unidade" placeholder="ex.: km, viagens"></label>
      </div>
      <label class="campo">Prazo <select v-model="ed.v.periodo"><option v-for="(n,k) in PERIODOS" :key="k" :value="k">{{ n }}</option></select></label>
      <div class="grade-2">
        <label v-if="ed.v.periodo==='ano' || ed.v.periodo==='trimestre' || ed.v.periodo==='semestre'" class="campo">Ano <input v-model="ed.v.ano" inputmode="numeric"></label>
        <label v-if="ed.v.periodo==='semestre'" class="campo">Semestre <select v-model="ed.v.sem"><option value="1">1º</option><option value="2">2º</option></select></label>
        <label v-if="ed.v.periodo==='trimestre'" class="campo">Trimestre <select v-model="ed.v.tri"><option v-for="q in ['1','2','3','4']" :key="q" :value="q">{{ q }}º</option></select></label>
        <label v-if="ed.v.periodo==='mes'" class="campo">Mês <input type="month" v-model="ed.v.mes"></label>
        <label v-if="ed.v.periodo==='livre'" class="campo">Início <input type="date" v-model="ed.v.inicio" @change="ed.v.dividida && replanejar()"></label>
        <label v-if="ed.v.periodo==='livre'" class="campo">Fim <input type="date" v-model="ed.v.fim" @change="ed.v.dividida && replanejar()"></label>
      </div>
      <label v-if="ed.v.periodo==='mes'" class="met-chk"><input type="checkbox" v-model="ed.v.repete"> Repetir todo mês até dezembro</label>
      <template v-if="podeDividir">
        <label class="met-chk"><input type="checkbox" v-model="ed.v.dividida" @change="replanejar"> {{ ed.v.periodo === 'ano' ? 'Dividir em meses, trimestres e semestres' : 'Dividir em meses até a data' }}</label>
        <template v-if="ed.v.dividida">
          <small class="suave">{{ contaEd==='chegar' ? 'Chegar a um valor: cada mês pede o valor do fim do mês.' : 'Somar no período: cada mês pede uma quantidade, e o trimestre é a soma dos 3 meses.' }} Mude um mês e os seguintes se ajustam para fechar o ano.</small>
          <label v-if="contaEd==='chegar'" class="campo">Hoje (ponto de partida) <input v-model="ed.v.deTxt" inputmode="decimal" @change="replanejar"></label>
          <small v-if="ed.v.plano.length" class="suave">≈ {{ ed.v.tipo === 'manual' ? (ed.v.unidade === 'R$' ? 'R$ ' : '') : '' }}{{ fmtNum(Math.round(porMes * 10) / 10) }}{{ ed.v.unidade && ed.v.unidade !== 'R$' ? ' ' + ed.v.unidade : '' }} por mês{{ ed.v.unidade === 'R$' ? ' para guardar' : '' }}</small>
          <div v-if="ed.v.periodo !== 'ano' && ed.v.plano.length" class="met-plano">
            <label v-for="(x, i) in mesesEd" :key="i" class="met-pm"><span>{{ x.n }}</span><input :value="String(ed.v.plano[i]).replace('.', ',')" :aria-label="x.n" :disabled="i === ed.v.plano.length - 1" inputmode="decimal" @change="mudarMes(i, $event.target.value)"></label>
            <button class="fc-link" @click="replanejar">repartir igual</button>
          </div>
          <div v-if="ed.v.periodo === 'ano' && ed.v.plano.length === 12" class="met-plano">
            <template v-for="s in [0, 1]" :key="'s' + s"><div class="met-pg"><span>{{ s + 1 }}º semestre · {{ PRAZOS.semestral.nome.slice(0, -1) }}</span><b>{{ fmtNum(sem(s)) }}</b></div>
              <template v-for="q in [s * 2, s * 2 + 1]" :key="'q' + q"><div class="met-pt"><span>T{{ q + 1 }} · {{ PRAZOS.medio.nome.slice(0, -1) }}</span><b>{{ fmtNum(tri(q)) }}</b></div>
                <label v-for="i in [q * 3, q * 3 + 1, q * 3 + 2]" :key="i" class="met-pm"><span>{{ MES3[i] }}</span><input :value="String(ed.v.plano[i]).replace('.', ',')" :aria-label="MES3[i]" :disabled="i === 11" inputmode="decimal" @change="mudarMes(i, $event.target.value)"></label></template></template>
            <button class="fc-link" @click="replanejar">repartir igual</button>
          </div>
        </template>
      </template>
      <button v-if="ed.v.id" class="btn" style="width:100%;margin-top:6px" @click="picker = ed.v">{{ imgs['meta:' + ed.v.id] ? 'Trocar a foto da meta' : '+ Foto da meta' }}</button>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
    <ImagemPicker v-if="picker" :chave="'meta:' + picker.id" titulo="Foto da meta" :tem-imagem="!!imgs['meta:' + picker.id]" @fechar="picker = null"/>
    <Modal v-if="pm.aberto" :titulo="pm.m.nome" @fechar="pm.aberto=false">
      <div class="acoes"><button class="btn" @click="somar(-1)">− 1</button><button class="btn primario" @click="somar(1)">+ 1</button></div>
      <label class="campo">Ou defina o total ({{ pm.m.unidade || 'número' }}) <input v-model="pm.valor" inputmode="decimal"></label>
      <div class="acoes"><button class="btn" @click="pm.aberto=false">Cancelar</button><button class="btn primario" @click="definir">Salvar</button></div>
    </Modal>
  </div>`
};
