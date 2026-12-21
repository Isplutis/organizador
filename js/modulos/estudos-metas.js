// Estudos › Metas: metas pessoais automáticas (dados do app) ou manuais, com prazo anual, trimestral, mensal ou livre.
import { reactive, ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { lerNumero, fmtNum } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as F from '../servicos/fin-servico.js';
import * as P from '../servicos/pessoal-servico.js';
import { metasVivas, focosVivos } from '../servicos/metas-vivas.js';
import { imagensVivas, ImagemPicker } from '../servicos/imagens-servico.js';
import { difDias } from '../servicos/rotina-servico.js';

const PERIODOS = { mes: 'Mês', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Ano', livre: 'Livre' };
// v2.33.0: 4 prazos, cada um com seu período (mês, trimestre, semestre, ano)
const VISTAS = [{ k: 'mes', n: 'Mês', p: 'curto', tam: 1 }, { k: 'trimestre', n: 'Trimestre', p: 'medio', tam: 3 }, { k: 'semestre', n: 'Semestre', p: 'semestral', tam: 6 }, { k: 'ano', n: 'Ano', p: 'longo', tam: 12 }];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
// v2.36.0: Mês/Trimestre/Semestre em linhas compactas, agrupadas pelo que pedem de você
const GRUPOS = [{ k: 'atrasada', n: 'Precisa de você' }, { k: 'ritmo', n: 'No ritmo' }, { k: 'espera', n: 'Ainda não começou' }, { k: 'concluida', n: 'Feitas' }, { k: 'encerrada', n: 'Prazo encerrado' }];
const grupoDe = (m) => (m.estado === 'atrasada' || m.estado === 'ritmo' || m.estado === 'concluida' || m.estado === 'encerrada' ? m.estado : 'espera');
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
      const grupos = vista.value === 'ano' ? [] : GRUPOS.map((g) => ({ ...g, itens: L.filter((m) => grupoDe(m) === g.k) })).filter((g) => g.itens.length);
      return { L, grupos, total: L.length, feitas: L.filter((m) => m.estado === 'concluida').length };
    });
    // focos do ano (escolhidos na Ficha) e árvore dos Pactos na aba Ano (v2.36.0)
    const focosPref = focosVivos(), focoIds = computed(() => P.focosDe(focosPref.value, MVv.lista.value, hoje).ids);
    const nFoco = (m) => focoIds.value.indexOf(m.grupoId || m.id) + 1;
    const sala = computed(() => P.salaDe(P.focosDe(focosPref.value, MVv.lista.value, hoje).trofeus, MVv.lista.value, hoje.slice(0, 4)));
    const nTrofeus = computed(() => sala.value.reduce((s, a) => s + a.total, 0));
    const vv = (m, x) => (m.unidade === 'R$' ? 'R$ ' + fmtNum(Math.round(x)) : fmtNum(Math.round(x * 10) / 10));
    function arvore(p) {
      const K = lista.value.filter((x) => x.paiId === p.id), ord = (L) => L.sort((a, b) => a.inicio.localeCompare(b.inicio));
      const S = ord(K.filter((x) => x.periodo === 'semestre')), T = ord(K.filter((x) => x.periodo === 'trimestre')), M = ord(K.filter((x) => x.periodo === 'mes'));
      const dentro = (x, y) => x.inicio >= y.inicio && x.fim <= y.fim, rf = hoje < p.inicio ? p.inicio : hoje, out = [];
      const no = (x, n, ult, pre, rot) => {
        const agora = x.periodo === 'mes' && x.inicio <= hoje && x.fim >= hoje, [feito, alvo] = P.doMes(x), falta = Math.max(0, alvo - feito);
        out.push({ id: x.id, m: x, n, ult, pre, agora, rot: rot + (agora && x.estado !== 'concluida' ? ' · faltam ' + vv(x, falta) : ''), val: agora ? vv(x, feito) + ' / ' + vv(x, alvo) : vv(x, alvo),
          dot: x.estado === 'concluida' ? '#8FC27A' : x.fim < hoje ? '#E8695C' : x.inicio <= hoje ? (x.estado === 'atrasada' ? '#E8695C' : '#8FC27A') : '' });
      };
      const pz = (k) => P.PRAZOS[k].nome.slice(0, -1);
      if (!S.length) { M.forEach((x, i) => no(x, 0, i === M.length - 1, 'Mês', MESES[+x.inicio.slice(5, 7) - 1])); return out; }
      S.forEach((s, i) => {
        no(s, 0, i === S.length - 1, pz('semestral'), (i + 1) + 'º semestre');
        const Ts = T.filter((t) => dentro(t, s));
        Ts.forEach((t, j) => {
          no(t, 1, j === Ts.length - 1, pz('medio'), ((+t.inicio.slice(5, 7) - 1) / 3 + 1) + 'º trimestre');
          if (t.inicio <= rf && t.fim >= rf) { const Ms = M.filter((x) => dentro(x, t)); Ms.forEach((x, k) => no(x, 2, k === Ms.length - 1, pz('curto'), MESES[+x.inicio.slice(5, 7) - 1])); }
        });
      });
      return out;
    }
    const abertos = ref([]);
    const abrirPacto = (id) => { abertos.value = abertos.value.includes(id) ? abertos.value.filter((x) => x !== id) : [...abertos.value, id]; };
    const pactos = computed(() => {
      if (vista.value !== 'ano') return { foco: [], outros: [] };
      const fo = (m) => nFoco(m) || 99, L = [...doPer.value.L].sort((a, b) => fo(a) - fo(b) || a.fim.localeCompare(b.fim));
      const item = (m) => ({ m, n: nFoco(m), arv: arvore(m) });
      // v2.38.0: os demais separados por ritmo, como nas outras abas
      const ordem_ = (m) => GRUPOS.findIndex((g) => g.k === grupoDe(m));
      const outros = L.filter((m) => !nFoco(m)).sort((a, b) => ordem_(a) - ordem_(b)).map((m, i, l) => ({ ...item(m), cab: i && ordem_(l[i - 1]) === ordem_(m) ? '' : GRUPOS[ordem_(m)].n }));
      return { foco: L.filter((m) => nFoco(m)).map(item), outros };
    });
    // linha compacta: texto de baixo, valor da direita, cor e o que o toque abre
    const COR = { atrasada: '#E8695C', ritmo: '#8FC27A', concluida: '#F2A24A' };
    const corDe = (m) => COR[m.estado] || 'rgba(236, 230, 220, .25)';
    const sub = (m) => (m.bloqueado ? '🔒 abra Finanças com a senha' : m.estado === 'concluida' ? (m.concluidaEm ? 'Batida em ' + fd(m.concluidaEm) : 'Meta batida') : m.estado === 'aguardando' ? 'A contagem ainda não começou' : m.estado === 'encerrada' ? m.pct + '% feito até ' + fd(m.fim) : ritmo(m) + falta_(m));
    const valor = (m) => { if (m.bloqueado) return ['–', '']; const [a, t] = P.doMes(m).map((x) => fmtNum(Math.round(x * 10) / 10)); return [a, '/' + t + (m.unidade === '%' ? '%' : '')]; };
    function dividir(m) { editar(m); if (podeDividir.value) { ed.v.dividida = true; replanejar(); } }
    const tocar = (m) => (m.tipo === 'manual' && m.estado !== 'concluida' && !m.bloqueado ? abrirProgresso(m) : editar(m));
    const paiDe = (m) => lista.value.find((x) => x.id === m.paiId) || null;
    const tagPai = (m) => { const p = paiDe(m); if (!p) return ''; const n = focoIds.value.indexOf(p.id) + 1; return '↑ ' + (n ? 'Foco ' + n : P.PRAZOS[p.prazo].nome.slice(0, -1)); };
    async function combinadas() { const n = await (doJogo ? P.usarMetasJogo() : P.usarMetasCombinadas()); avisar(n ? `${n} metas de 2027 adicionadas` : 'As metas combinadas já estão aqui'); }
    const visiveis = computed(() => (filtro.value === 'concluidas' ? concluidas.value : encerradas.value).filter(passa));
    const icone = (m) => (m.tipo === 'manual' ? ICONES.manual : ICONES[m.fonte] || '🎯');
    // quanto falta e em que ritmo para bater no prazo
    const falta_ = (m) => { const i = (paiDe(m) || m).itens?.find((x) => !x.feito); return i ? ' · falta: ' + i.t + (i.valor ? ' (' + fmtV(m, i.valor) + ')' : '') : ''; };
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
    function nova() { Object.assign(ed, { aberto: true, v: { nome: '', tipo: 'auto', fonte: doJogo ? 'jPosto' : 'estudo', caixinhaId: '', filtroTipo: '', ref: '', alvo: '', unidade: '', periodo: vista.value, ano: anoAtual, tri: triAtual, sem: semAtual, mes: hoje.slice(0, 7), inicio: hoje, fim: '', itens: [], dividida: false, plano: [], deTxt: '', repete: false } }); }
    function editar(m) {
      const raw = metas.value.find((x) => x.id === (m.paiId || m.grupoId || m.id)) || m; // parte de meta dividida ou repetida: edita a meta de origem
      Object.assign(ed, { aberto: true, v: { id: raw.id, nome: raw.nome, tipo: raw.tipo, fonte: raw.fonte || 'estudo', caixinhaId: raw.caixinhaId || '', filtroTipo: raw.filtroTipo || '', ref: raw.ref || '', alvo: String(raw.alvo).replace('.', ','), unidade: raw.unidade, periodo: raw.periodo === 'custom' ? 'livre' : raw.periodo, ano: raw.inicio.slice(0, 4), tri: String(Math.floor((+raw.inicio.slice(5, 7) - 1) / 3) + 1), sem: +raw.inicio.slice(5, 7) <= 6 ? '1' : '2', mes: raw.inicio.slice(0, 7), inicio: raw.inicio, fim: raw.fim,
        dividida: !!raw.dividida, plano: [...(raw.plano || [])], deTxt: raw.de != null ? String(raw.de).replace('.', ',') : '', repete: !!raw.repete, itens: (raw.itens || []).map((i) => ({ ...i })) } });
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
      const v = ed.v, itens = v.tipo === 'manual' ? v.itens.filter((i) => i.t.trim()).map((i) => ({ ...i, valor: lerNumero(String(i.valor ?? '')) || null })) : [];
      // lista sem valor em todos: a meta conta itens (1/2), não um número à parte
      if (itens.length && !itens.every((i) => i.valor > 0)) Object.assign(v, { alvo: String(itens.length), unidade: '' });
      const alvo = lerNumero(v.alvo);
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
      await P.salvarMeta({ ...v, itens, alvo, dividida, plano: dividida ? v.plano : null, de: dividida && contaEd.value === 'chegar' ? deEd() : null }); ed.aberto = false;
      avisar(dividida ? (v.periodo === 'ano' ? 'Meta salva e dividida em 12 meses, 4 trimestres e 2 semestres' : `Meta salva e dividida em ${v.plano.length} meses`) : v.repete && v.periodo === 'mes' ? 'Meta salva para todos os meses até dezembro' : 'Meta salva');
    }
    async function excluir() { if (!(await confirmar({ titulo: `Excluir a meta “${ed.v.nome}”?`, ok: 'Excluir', perigo: true }))) return; await P.excluirMeta(ed.v.id); ed.aberto = false; avisar('Meta excluída'); }
    const novoItem = () => ed.v.itens.push({ id: crypto.randomUUID(), t: '', valor: null, feito: false });
    const itensPm = computed(() => metas.value.find((x) => x.id === pm.m?.id)?.itens || []);
    const marcarItem = (i) => P.marcarItem(pm.m.id, i.id);
    const pm = reactive({ aberto: false, m: null, valor: '' });
    const abrirProgresso = (m) => { const x = (m.paiId && paiDe(m)) || m; Object.assign(pm, { aberto: true, m: x, valor: String(x.atual).replace('.', ',') }); };
    async function somar(n) { await P.progressoManual(pm.m.id, (pm.m.atual || 0) + n); pm.aberto = false; avisar('Progresso atualizado'); }
    async function definir() { const v = lerNumero(pm.valor); if (!(v >= 0)) return avisar('Valor inválido'); await P.progressoManual(pm.m.id, v); pm.aberto = false; avisar('Progresso atualizado'); }

    const fmtV = (m, x) => m.unidade === 'R$' ? F.fmtR(x) : fmtNum(Math.round(x * 10) / 10) + (m.unidade ? ' ' + m.unidade : '');
    const fd = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(2, 4);
    const perTxt = (m) => m.periodo === 'ano' ? 'Ano ' + m.inicio.slice(0, 4) : m.periodo === 'semestre' ? `${+m.inicio.slice(5, 7) <= 6 ? 1 : 2}º sem ${m.inicio.slice(0, 4)}` : m.periodo === 'trimestre' ? `${Math.floor((+m.inicio.slice(5, 7) - 1) / 3) + 1}º tri ${m.inicio.slice(0, 4)}` : m.periodo === 'mes' ? new Date(m.inicio + 'T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : `${fd(m.inicio)} a ${fd(m.fim)}`;
    const estTxt = { concluida: 'Concluída 🏆', encerrada: 'Prazo encerrado', futura: 'Ainda não começou', ritmo: 'No ritmo', atrasada: 'Abaixo do ritmo', aguardando: 'Aguardando dados' };
    const caixasOpc = computed(() => caixas.value ? Object.entries(caixas.value).map(([id, x]) => ({ id, nome: x.nome })) : []);
    return { sala, nTrofeus, novoItem, itensPm, marcarItem, VISTAS, MES3, pactos, abertos, abrirPacto, corDe, sub, valor, tocar, dividir, PRAZOS: P.PRAZOS, PARTE: P.PARTE, vista, irVista, V, desl, per, doPer, paiDe, tagPai, contaEd, replanejar, mudarMes, podeDividir, mesesEd, porMes, tri, sem, busca, ordem, mudarOrdem, recolhidos, alternarGrupo, imgs, picker, metas, fd, ativas, concluidas, encerradas, icone, ritmo, visiveis, filtro, ed, nova, editar, salvar, excluir, pm, abrirProgresso, somar, definir, fmtV, perTxt, estTxt, FONTES: P.FONTES, fontesEsc, doJogo, TIPOS: P.TIPOS_LEIT, PERIODOS, caixasOpc, finLiberado, fmtNum, combinadas, temCombinadas: computed(() => (doJogo ? P.IDS_JOGO : P.IDS_COMBINADAS).every((id) => metas.value.some((m) => m.id === id))), novasComb: computed(() => doJogo ? 0 : P.IDS_COMBINADAS.filter((id) => !metas.value.some((m) => m.id === id)).length + (metas.value.some((m) => m.id === 'meta27-jur-xadrez' && m.tipo === 'manual' && !m.excluido) ? 1 : 0)), nomesAtiv: computed(() => atividades.value.filter((a) => !a.excluido).map((a) => a.nome)), nomesCh: computed(() => jCh.value.filter((c) => !c.excluido).map((c) => c.nome)) };
  },
  template: `
  <div class="pilha metas">
    <div class="seg-visao"><button :class="{ ativo: filtro==='ativas' }" @click="filtro='ativas'">Por prazo</button><button :class="{ ativo: filtro==='concluidas' }" @click="filtro='concluidas'">Concluídas · {{ concluidas.length }}</button><button :class="{ ativo: filtro==='encerradas' }" @click="filtro='encerradas'">Encerradas · {{ encerradas.length }}</button><button v-if="!doJogo" :class="{ ativo: filtro==='trofeus' }" @click="filtro='trofeus'">🏆 Troféus · {{ nTrofeus }}</button></div>
    <div v-if="filtro!=='trofeus'" class="met-ferr"><input v-model="busca" type="search" placeholder="Buscar meta" aria-label="Buscar meta">
      <select :value="ordem" aria-label="Ordenar metas" @change="mudarOrdem($event.target.value)"><option value="prazo">Prazo final</option><option value="progresso">Progresso</option><option value="nome">Nome</option></select></div>
    <template v-if="filtro==='ativas'">
      <button v-if="!temCombinadas || novasComb" class="btn met-comb" @click="combinadas">{{ doJogo ? 'Usar as metas do jogo sugeridas para 2027' : metas.some((m) => m.id.startsWith('meta27-')) ? 'Adicionar ' + novasComb + ' metas novas (Duolingo e Chess.com)' : 'Usar as metas combinadas de 2027' }}</button>
      <div class="met-vista" role="tablist" aria-label="Prazo"><button v-for="x in VISTAS" :key="x.k" role="tab" :class="{ on: vista === x.k }" :aria-selected="vista === x.k" @click="irVista(x.k)">{{ x.n }}<small>{{ PRAZOS[x.p].nome }}</small></button></div>
      <div class="met-per"><button class="met-seta" aria-label="Período anterior" @click="desl--">‹</button><span><b>{{ per.rot }}</b><small>{{ doPer.feitas }} de {{ doPer.total }} cumpridas{{ per.resta ? ' · ' + per.resta + (per.resta === 1 ? ' dia restante' : ' dias restantes') : '' }}</small></span><button class="met-seta" aria-label="Próximo período" @click="desl++">›</button></div>
      <p v-if="doJogo" class="met-lore">"{{ PRAZOS[V.p].lore }}" · metas do jogo valem baú e troféu, sem XP (para não empurrar o próprio jogo)</p>
      <p v-else class="met-lore">"{{ PRAZOS[V.p].lore }}" · ao concluir: +{{ PRAZOS[V.p].xp }} XP e baú<template v-if="PARTE[V.p]"> · parte de meta do ano: +{{ PARTE[V.p].xp }} XP</template></p>
      <div v-if="!doPer.total" class="caixa pilha cur-vazio"><span class="cur-vazio-ico">🎯</span><b>Nenhuma meta neste período</b><p class="suave">Metas automáticas contam sozinhas com os dados do app. Uma meta do ano pode ser dividida em meses, trimestres e semestres.</p><button class="btn primario" @click="nova">+ Nova meta</button></div>
      <template v-if="vista !== 'ano'"><section v-for="g in doPer.grupos" :key="g.k" class="pilha-p">
        <button class="met-gcab" :aria-expanded="!recolhidos.includes(g.k)" @click="alternarGrupo(g.k)"><span class="met-gt"><b :class="'g-' + g.k">{{ g.n }} <em>{{ g.itens.length }}</em></b></span><span class="suave">{{ recolhidos.includes(g.k) ? 'mostrar ▾' : 'recolher ▴' }}</span></button>
        <div v-if="!recolhidos.includes(g.k)" class="ml-lista"><template v-for="m in g.itens" :key="m.id"><div class="ml" :style="{ '--c': corDe(m) }" role="button" tabindex="0" @click="tocar(m)" @keyup.enter="tocar(m)"><span class="ml-ic">{{ icone(m) }}</span><span class="ml-t"><b>{{ m.nome }}</b><small><em v-if="m.paiId" class="ml-up">{{ tagPai(m) }}</em><em v-else-if="m.grupoId || m.repete" class="ml-up">↻ todo mês</em> {{ sub(m) }}</small><span class="met-barra ml-bar"><i :style="{ width: (m.bloqueado ? 0 : Math.min(100, m.pct || 0)) + '%', background: corDe(m) }"></i><em v-if="m.estado==='ritmo' || m.estado==='atrasada'" :style="{ left: m.espPct + '%' }"></em></span></span><span class="ml-v">{{ valor(m)[0] }}<small>{{ valor(m)[1] }}</small></span></div></template></div>
      </section></template>
      <template v-else>
        <section v-if="pactos.foco.length" class="pilha-p"><div class="met-gcab"><span class="met-gt"><b>Metas em foco <em>{{ pactos.foco.length }}</em></b></span></div>
          <template v-for="x in pactos.foco" :key="x.m.id"><article class="pac"><div class="pac-cab" role="button" tabindex="0" :style="imgs['meta:' + x.m.id] ? { backgroundImage: 'linear-gradient(180deg, rgba(15, 13, 12, 0.35), rgba(15, 13, 12, 0.9)), url(' + imgs['meta:' + x.m.id] + ')' } : null" @click="tocar(x.m)" @keyup.enter="tocar(x.m)">
            <span class="pac-top"><span class="pac-et">{{ x.n ? '★ Foco ' + x.n : 'Pacto' }}{{ x.m.periodo !== 'ano' ? ' · até ' + fd(x.m.fim).slice(0, 5) : '' }}</span><span class="met-est" :class="x.m.estado">{{ estTxt[x.m.estado] }}</span></span>
            <b class="pac-n">{{ x.m.nome }}</b>
            <span class="met-barra ml-bar"><i :style="{ width: (x.m.bloqueado ? 0 : Math.min(100, x.m.pct || 0)) + '%', background: corDe(x.m) }"></i><em v-if="x.m.estado==='ritmo' || x.m.estado==='atrasada'" :style="{ left: x.m.espPct + '%' }"></em></span>
            <small>{{ x.m.bloqueado ? '🔒 abra Finanças com a senha' : fmtV(x.m, x.m.atual) + ' de ' + fmtV(x.m, x.m.alvo) + ' · ' + sub(x.m) }}</small></div>
          <div v-if="x.arv.length" class="pac-arv"><button v-for="y in x.arv" :key="y.id" class="pac-no" :class="{ agora: y.agora, ult: y.ult }" :style="{ '--n': y.n }" @click="tocar(y.m)"><span><i>{{ y.pre }}</i>{{ y.rot }}</span><span class="pac-v">{{ y.val }}<span v-if="y.dot" class="pac-dot" :style="{ background: y.dot }"></span></span></button></div>
          <p v-else class="pac-sem">Sem divisão em meses. <button class="fc-link" @click="dividir(x.m)">Dividir em meses ›</button></p></article></template></section>
        <p v-else-if="!doJogo && doPer.total" class="met-lore">Escolha até 5 metas em foco na Ficha › Juramentos (Focos do ano). Eles aparecem aqui abertos, com a árvore de semestres, trimestres e meses.</p>
        <section v-if="pactos.outros.length" class="pilha-p"><div class="met-gcab"><span class="met-gt"><b>{{ pactos.foco.length ? 'Outros Pactos' : 'Pactos' }} <em>{{ pactos.outros.length }}</em></b></span></div>
          <template v-for="x in pactos.outros" :key="x.m.id">
            <small v-if="x.cab" class="suave">{{ x.cab }}</small>
            <template v-if="abertos.includes(x.m.id)"><button class="fc-link pac-fechar" @click="abrirPacto(x.m.id)">recolher ▴</button><article class="pac"><div class="pac-cab" role="button" tabindex="0" :style="imgs['meta:' + x.m.id] ? { backgroundImage: 'linear-gradient(180deg, rgba(15, 13, 12, 0.35), rgba(15, 13, 12, 0.9)), url(' + imgs['meta:' + x.m.id] + ')' } : null" @click="tocar(x.m)" @keyup.enter="tocar(x.m)">
            <span class="pac-top"><span class="pac-et">{{ x.n ? '★ Foco ' + x.n : 'Pacto' }}{{ x.m.periodo !== 'ano' ? ' · até ' + fd(x.m.fim).slice(0, 5) : '' }}</span><span class="met-est" :class="x.m.estado">{{ estTxt[x.m.estado] }}</span></span>
            <b class="pac-n">{{ x.m.nome }}</b>
            <span class="met-barra ml-bar"><i :style="{ width: (x.m.bloqueado ? 0 : Math.min(100, x.m.pct || 0)) + '%', background: corDe(x.m) }"></i><em v-if="x.m.estado==='ritmo' || x.m.estado==='atrasada'" :style="{ left: x.m.espPct + '%' }"></em></span>
            <small>{{ x.m.bloqueado ? '🔒 abra Finanças com a senha' : fmtV(x.m, x.m.atual) + ' de ' + fmtV(x.m, x.m.alvo) + ' · ' + sub(x.m) }}</small></div>
          <div v-if="x.arv.length" class="pac-arv"><button v-for="y in x.arv" :key="y.id" class="pac-no" :class="{ agora: y.agora, ult: y.ult }" :style="{ '--n': y.n }" @click="tocar(y.m)"><span><i>{{ y.pre }}</i>{{ y.rot }}</span><span class="pac-v">{{ y.val }}<span v-if="y.dot" class="pac-dot" :style="{ background: y.dot }"></span></span></button></div>
          <p v-else class="pac-sem">Sem divisão em meses. <button class="fc-link" @click="dividir(x.m)">Dividir em meses ›</button></p></article></template>
            <div v-else class="ml pac-lin" :style="{ '--c': corDe(x.m) }" role="button" tabindex="0" :aria-expanded="false" @click="abrirPacto(x.m.id)" @keyup.enter="abrirPacto(x.m.id)"><span class="ml-ic">{{ icone(x.m) }}</span><span class="ml-t"><b>{{ x.m.nome }}</b><small>{{ x.m.bloqueado ? '🔒 abra Finanças com a senha' : fmtV(x.m, x.m.atual) + ' de ' + fmtV(x.m, x.m.alvo) + (x.arv.length ? '' : ' · sem divisão') }}</small><span class="met-barra ml-bar"><i :style="{ width: (x.m.bloqueado ? 0 : Math.min(100, x.m.pct || 0)) + '%', background: corDe(x.m) }"></i><em v-if="x.m.estado==='ritmo' || x.m.estado==='atrasada'" :style="{ left: x.m.espPct + '%' }"></em></span></span><span class="ml-v">{{ x.m.bloqueado ? '–' : Math.round(x.m.pct || 0) }}<small>{{ x.m.bloqueado ? '' : '%' }} ▾</small></span></div>
          </template></section>
      </template>
    </template>
    <template v-else-if="filtro==='trofeus'">
      <section v-for="a in sala" :key="a.ano" class="sala">
        <h3>Sala de troféus · {{ a.ano }}</h3><p class="suave">{{ a.total }} {{ a.total === 1 ? 'troféu' : 'troféus' }}</p>
        <p v-if="!a.total" class="vazio">A prateleira está vazia. Bata um foco do ano para ganhar o primeiro troféu.</p>
        <div v-else class="sala-g">
          <article v-for="t in a.cartoes" :key="t.id" class="sala-c" :class="{ larga: t.repete }">
            <span class="sala-ic" aria-hidden="true">🏆</span><b>{{ t.m.nome }}</b>
            <small class="suave">{{ t.repete ? '×' + t.n + ' · um por mês batido' : PRAZOS[t.m.prazo]?.nome.slice(0, -1) + ' · ' + fd(t.m.concluidaEm || t.m.fim).slice(0, 5) }}</small>
            <span v-if="t.repete" class="sala-m"><i v-for="(n, k) in MES3" :key="n" :class="{ ok: t.ganhos.has(k + 1) }" :aria-label="n + (t.ganhos.has(k + 1) ? ': batido' : ': sem troféu')">{{ n }}</i></span>
          </article>
        </div>
      </section>
    </template>
    <template v-else>
      <p v-if="!visiveis.length" class="vazio">{{ filtro==='concluidas' ? 'Nenhuma meta concluída ainda.' : 'Nenhuma meta encerrada sem bater.' }}</p>
      <div class="ml-lista"><template v-for="m in visiveis" :key="m.id"><div class="ml" :style="{ '--c': corDe(m) }" role="button" tabindex="0" @click="tocar(m)" @keyup.enter="tocar(m)"><span class="ml-ic">{{ icone(m) }}</span><span class="ml-t"><b>{{ m.nome }}</b><small><em v-if="m.paiId" class="ml-up">{{ tagPai(m) }}</em><em v-else-if="m.grupoId || m.repete" class="ml-up">↻ todo mês</em> {{ sub(m) }}</small><span class="met-barra ml-bar"><i :style="{ width: (m.bloqueado ? 0 : Math.min(100, m.pct || 0)) + '%', background: corDe(m) }"></i><em v-if="m.estado==='ritmo' || m.estado==='atrasada'" :style="{ left: m.espPct + '%' }"></em></span></span><span class="ml-v">{{ valor(m)[0] }}<small>{{ valor(m)[1] }}</small></span></div></template></div>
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
      <div v-if="ed.v.tipo==='manual'" class="pilha-p">
        <div v-for="(i, n) in ed.v.itens" :key="i.id" style="display:flex;gap:6px;align-items:center"><input type="checkbox" v-model="i.feito" :aria-label="'Feito: ' + i.t"><input v-model="i.t" placeholder="Item (ex.: pia)" style="flex:1;min-width:0"><input v-model="i.valor" inputmode="decimal" placeholder="valor" style="width:84px"><button class="btn-icone" aria-label="Remover item" @click="ed.v.itens.splice(n, 1)">×</button></div>
        <button class="fc-link" @click="novoItem">+ item da lista</button>
        <small v-if="ed.v.itens.length" class="suave">Todos com valor: a barra soma os valores feitos. Sem valor: a meta conta os itens (ex.: 1/2).</small>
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
      <div v-if="itensPm.length" class="pilha-p"><label v-for="i in itensPm" :key="i.id" class="met-chk"><input type="checkbox" :checked="i.feito" @change="marcarItem(i)"> {{ i.t }}<small v-if="i.valor" class="suave"> · {{ fmtV(pm.m, i.valor) }}</small></label></div>
      <template v-else><div class="acoes"><button class="btn" @click="somar(-1)">− 1</button><button class="btn primario" @click="somar(1)">+ 1</button></div>
      <label class="campo">Ou defina o total ({{ pm.m.unidade || 'número' }}) <input v-model="pm.valor" inputmode="decimal"></label></template>
      <div class="acoes"><button class="btn" @click="pm.aberto=false; editar(pm.m)">Editar meta</button><span class="espaco"></span><button class="btn" @click="pm.aberto=false">{{ itensPm.length ? 'Fechar' : 'Cancelar' }}</button><button v-if="!itensPm.length" class="btn primario" @click="definir">Salvar</button></div>
    </Modal>
  </div>`
};
