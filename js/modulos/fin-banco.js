// Finanças › Banco: caixa de entrada do Open Finance (Pluggy), histórico de 6 meses (só leitura), alertas e contas conectadas.
import { ref, reactive, computed, inject, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, lerNumero } from '../db.js';
import { avisar, Modal, confirmar as confirmarUi } from '../ui.js';
import * as F from '../servicos/fin-servico.js';
import * as P from '../servicos/pluggy-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import CatPicker, { emojiCat, INTERNO } from './fin-catpicker.js';

const fd = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(2, 4) : '';
export default {
  components: { Modal, CatPicker },
  setup() {
    const { fin, D, cot, irAba } = inject('fin');
    const imports = vivo(() => db.fImport.toArray(), []);
    const cfgP = vivo(() => P.lerCfgPluggy(), { mapa: {}, regras: [], contas: [] });
    const seg = ref(sessionStorage.getItem('bancoSeg') === 'hist' ? 'hist' : 'entrada');
    const irSeg = (k) => { seg.value = k; sessionStorage.setItem('bancoSeg', k); };
    const est = reactive({ ocupado: false, erro: P.estadoPluggy.erro, ultima: P.estadoPluggy.ultima });
    async function atualizar() {
      est.ocupado = true; est.erro = '';
      try { const r = await P.atualizarPluggy(); await P.absorverParcelas(); avisar(r.novas ? `${r.novas} nova(s) movimentação(ões) na caixa de entrada` : 'Nada novo na caixa de entrada'); }
      catch (e) { avisar('Erro: ' + e.message); }
      Object.assign(est, { ocupado: false, erro: P.estadoPluggy.erro, ultima: P.estadoPluggy.ultima });
    }
    // busca sozinha ao abrir se a última busca tiver mais de 6 h (a Pluggy sincroniza o banco 1x por dia)
    onMounted(() => { if (!est.ocupado && (!est.ultima || Date.now() - new Date(est.ultima) > 6 * 36e5)) atualizar(); });
    const ctx = computed(() => ({ caixinhas: D.caixinhas.value, mapa: cfgP.value?.mapa || {}, regras: cfgP.value?.regras || [], categorias: D.categorias.value, cartoes: D.cartoes.value, contas: D.contas.value, lancs: D.lancs.value, importados: imports.value }));
    const contaInfo = computed(() => Object.fromEntries((cfgP.value?.contas || []).flatMap((it) => (it.contas || []).map((c) => [c.id, c]))));
    const pendentes = computed(() => imports.value.filter((x) => x.status === 'pendente').sort((a, b) => b.data.localeCompare(a.data)).map((x) => ({ ...x, s: P.sugerir(x, ctx.value) })));

    // opções de seleção
    const optOrigem = computed(() => [...fin.value.todasContas.filter((c) => !c.excluido).map((c) => ({ v: 'c:' + c.id, t: c.nome })), ...fin.value.todosCartoes.filter((k) => !k.excluido).map((k) => ({ v: 'k:' + k.id, t: k.nome + ' (crédito)' })),
      ...(ed.v?.tipo === 'rec' || !ed.v ? fin.value.todasContas.filter((c) => !c.excluido && fin.value.caixinhas.some((x) => x.contaId === c.id)).flatMap((c) => [{ v: 'xs:' + c.id, t: '▣ Caixinhas ' + c.nome + ' (dividir)' }, ...fin.value.caixinhas.filter((x) => x.contaId === c.id).map((x) => ({ v: 'x:' + x.id, t: '▣ ' + x.nome }))]) : [])]);
    const optConta = computed(() => [...fin.value.todasContas.filter((c) => !c.excluido).flatMap((c) => c.moedas.map((m) => ({ v: `c:${c.id}:${m}`, t: c.nome + (c.moedas.length > 1 ? (m === 'USD' ? ' · US$' : ' · R$') : '') }))), ...D.caixinhas.value.filter((x) => !x.excluido).map((x) => ({ v: 'x:' + x.id, t: 'Caixinha ' + x.nome }))]);
    const optPara = computed(() => {
      const hoje = hojeStr(), out = [...optConta.value];
      for (const k of fin.value.todosCartoes.filter((k) => !k.excluido)) for (const i of [-2, -1, 0, 1]) { const f = F.addMes(F.faturaDe(k, hoje), i); out.push({ v: `f:${k.id}:${f}`, t: `Fatura ${k.nome} ${f.slice(5)}/${f.slice(0, 4)}` }); }
      return out;
    });
    const optCats = (tipo) => D.categorias.value.filter((c) => !c.excluido && c.tipo === tipo).sort((a, b) => (a.paiId || a.id).localeCompare(b.paiId || b.id) || (a.paiId ? 1 : -1)).map((c) => ({ id: c.id, t: c.paiId ? '   › ' + c.nome : c.nome }));
    const nomeCat = (id) => { const c = D.categorias.value.find((x) => x.id === id); if (!c) return '—'; const p = c.paiId && D.categorias.value.find((x) => x.id === c.paiId); return p ? p.nome + ' › ' + c.nome : c.nome; };
    const nomeRef = (ref) => [...optOrigem.value, ...optPara.value].find((o) => o.v === ref)?.t || '—';

    // editor da caixa de entrada: tudo editável antes de confirmar
    const ed = reactive({ aberto: false, x: null, v: {} });
    function abrir(x) {
      const s = x.s, de = s.transf?.de || (x.saida ? (s.origem.startsWith('c:') ? s.origem + ':BRL' : '') : ''), para = s.transf?.para || (!x.saida && s.origem.startsWith('c:') ? s.origem + ':BRL' : '');
      Object.assign(ed, { aberto: true, x, v: { obs: '', tipo: s.ignorar ? (x.saida ? 'desp' : 'rec') : s.tipo, nome: s.nome, valor: String(x.valor).replace('.', ','), valorTotal: String(s.valorTotal).replace('.', ','), data: x.data, origem: s.origem, de, para,
        categoriaId: s.categoriaId || '', parcelas: String(s.parcelas || 1), juntar: s.juntar || '', usarJuntar: !!s.juntar, parId: s.parId || null, criarRegra: false, padrao: P.padraoDe(x.descricao), motivo: s.motivo, ignorarSug: s.ignorar } });
    }
    const ehCartao = computed(() => (ed.v.origem || '').startsWith('k:'));
    const lancJuntar = computed(() => ed.v.juntar ? D.lancs.value.find((l) => l.id === ed.v.juntar) : null);
    async function confirmar() {
      const v = ed.v, valor = lerNumero(v.valor);
      if (!v.usarJuntar) {
        if (!v.nome.trim()) return avisar('Informe o nome');
        if (!(valor > 0)) return avisar('Valor inválido');
        if (!v.data) return avisar('Informe a data');
        if (v.tipo !== 'transf' && !v.categoriaId) return avisar('Escolha a categoria');
      }
      try {
        await P.confirmar(ed.x, { tipo: v.tipo, nome: v.nome.trim(), valor, valorTotal: lerNumero(v.valorTotal) || valor, data: v.data, origem: v.origem, de: v.de, para: v.para, categoriaId: v.categoriaId,
          parcelas: Math.max(1, parseInt(v.parcelas, 10) || 1), juntar: v.usarJuntar ? v.juntar : null, parId: v.parId, criarRegra: v.criarRegra, padrao: v.padrao });
        ed.aberto = false; await P.absorverParcelas(); avisar(v.usarJuntar ? 'Juntado ao lançamento existente' : 'Lançamento confirmado');
      } catch (e) { avisar('Erro: ' + e.message); }
    }
    // confirmação rápida: aceita a sugestão sem abrir a janela (só quando ela está completa)
    const valoresDe = (x) => { const s2 = x.s, de = s2.transf?.de || (x.saida ? (s2.origem.startsWith('c:') ? s2.origem + ':BRL' : '') : ''), para = s2.transf?.para || (!x.saida && s2.origem.startsWith('c:') ? s2.origem + ':BRL' : '');
      return { tipo: s2.tipo, nome: s2.nome, valor: x.valor, valorTotal: s2.valorTotal || x.valor, data: x.data, origem: s2.origem, de, para, categoriaId: s2.categoriaId || '', parcelas: s2.parcelas || 1, juntar: s2.juntar || null, parId: s2.parId || null, criarRegra: false, padrao: '' }; };
    const pronto = (x) => { if (x.s.ignorar) return false; if (x.s.juntar) return true; const v = valoresDe(x); return v.tipo === 'transf' ? !!(v.de && v.para) : !!(v.origem && v.categoriaId && v.nome); };
    async function rapido(x) {
      try { await P.confirmar(x, valoresDe(x)); await P.absorverParcelas(); avisar(x.s.juntar ? 'Juntado ao lançamento existente' : 'Confirmado: ' + x.s.nome); } catch (e) { avisar('Erro: ' + e.message); }
    }
    async function ignorarRapido(x) { await P.ignorar(x); avisar('Ignorado'); }
    const prontos = computed(() => pendentes.value.filter(pronto));
    async function confirmarTodos() {
      const l = prontos.value; if (!l.length) return;
      if (!(await confirmarUi({ titulo: 'Confirmar sugestões', texto: `Lançar ${l.length} movimentação(ões) com a sugestão do app? Os itens sem sugestão completa continuam na caixa de entrada.`, ok: 'Confirmar todos' }))) return;
      let n = 0; for (const x of l) { try { await P.confirmar(x, valoresDe(x)); n++; } catch { /* segue */ } }
      await P.absorverParcelas(); avisar(`${n} lançamento(s) confirmados`);
    }
    const nomeOrigem = (ref) => { const [t, id] = String(ref || '').split(':'); if (t === 'xs') return '▣ caixinhas ' + (fin.value.todasContas.find((c) => c.id === id)?.nome || ''); if (t === 'x') return '▣ ' + (fin.value.caixinhas.find((c) => c.id === id)?.nome || ''); return t === 'k' ? (fin.value.todosCartoes.find((k) => k.id === id)?.nome || '') : t === 'c' ? (fin.value.todasContas.find((c) => c.id === id)?.nome || '') : ''; };
    async function ignorar() { await P.ignorar(ed.x); ed.aberto = false; avisar('Ignorado'); }
    const ignorados = computed(() => imports.value.filter((x) => x.status === 'ignorado').sort((a, b) => b.data.localeCompare(a.data)).slice(0, 30));
    const verIgnorados = ref(false);
    async function restaurar(x) { await P.desfazer(x); avisar('Voltou para a caixa de entrada'); }

    // histórico (só leitura; categoria editável)
    const mesH = ref(F.addMes(hojeStr().slice(0, 7), 0));
    const filtroH = reactive({ texto: '', cat: '', ordem: 'data', valor: '' });
    // valor: "49,90" (exato), ">100", "<50" ou "100-200"
    const filtroValor = computed(() => { const t = filtroH.valor.replace(/\s/g, '').replace(/\./g, '').replace(',', '.'); if (!t) return null; let m;
      if ((m = t.match(/^>(\d+(?:\.\d+)?)$/))) return (v) => v > +m[1]; if ((m = t.match(/^<(\d+(?:\.\d+)?)$/))) return (v) => v < +m[1];
      if ((m = t.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/))) return (v) => v >= +m[1] && v <= +m[2]; if ((m = t.match(/^(\d+(?:\.\d+)?)$/))) return (v) => Math.abs(v - +m[1]) < 0.005; return null; });
    const paiDe = (id) => D.categorias.value.find((c) => c.id === id)?.paiId || '';
    const emo = (id) => id === INTERNO ? '↔' : emojiCat(D.categorias.value.find((c) => c.id === id), D.categorias.value);
    const optFiltro = computed(() => { const cs = D.categorias.value.filter((c) => !c.excluido); const ord = (a, b) => (a.ordem ?? 99) - (b.ordem ?? 99) || a.nome.localeCompare(b.nome, 'pt-BR'); const out = [];
      for (const [tipo, rot] of [['desp', 'Despesas'], ['rec', 'Receitas']]) out.push({ rot, itens: cs.filter((c) => !c.paiId && c.tipo === tipo).sort(ord).flatMap((t) => [{ id: t.id, t: emojiCat(t, cs) + ' ' + t.nome + ' (todas)' }, ...cs.filter((s) => s.paiId === t.id).sort(ord).map((s) => ({ id: s.id, t: '\u00a0\u00a0\u00a0\u00a0' + emojiCat(s, cs) + ' ' + s.nome }))]) });
      return out; });
    const histTodos = computed(() => imports.value.filter((x) => x.status === 'historico' && x.data.slice(0, 7) === mesH.value).sort((a, b) => b.data.localeCompare(a.data))
      .map((x) => { const interno = P.internoDe(x, ctx.value.regras); return { ...x, interno, cat: interno ? '' : (x.categoriaApp || P.aplicaRegra(ctx.value.regras, x.descricao)?.categoriaId || P.sugerir({ ...x }, ctx.value).categoriaId) }; }));
    const histMes = computed(() => { const t = P.norm(filtroH.texto), fv = filtroValor.value; const ord = filtroH.ordem; const l = histTodos.value.filter((x) => (!fv || fv(x.valor)) && (!t || P.norm(x.descricao).includes(t)) && (!filtroH.cat || (filtroH.cat === '__interno' ? x.interno : filtroH.cat === '__sem' ? (!x.interno && !x.cat) : (x.cat === filtroH.cat || paiDe(x.cat) === filtroH.cat)))); ; return ord === 'maior' ? l.slice().sort((a, b) => b.valor - a.valor) : ord === 'menor' ? l.slice().sort((a, b) => a.valor - b.valor) : l; });
    const resumoH = computed(() => { const t = {}; let e = 0, s = 0, i = 0; for (const x of histTodos.value) { if (x.interno) { i++; continue; } if (x.saida) { s += x.valor; const n = nomeCat(x.cat).split(' › ')[0]; t[n] = (t[n] || 0) + x.valor; } else e += x.valor; } return { e, s, i, cats: Object.entries(t).sort((a, b) => b[1] - a[1]) }; });
    const catsTopo = computed(() => D.categorias.value.filter((c) => !c.excluido && !c.paiId).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    // saldo das contas no fim do mês: saldo atual do banco menos o que entrou/saiu depois
    const saldosFim = computed(() => {
      const [a, m] = mesH.value.split('-').map(Number), fim = `${mesH.value}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}`, atual = mesH.value === hojeStr().slice(0, 7);
      const lista = [];
      for (const it of cfgP.value?.contas || []) for (const c of it.contas || []) {
        if (c.tipo !== 'BANK' || c.saldo == null) continue;
        const movs = imports.value.filter((x) => x.conta === c.id);
        const primeira = movs.reduce((m, x) => (!m || x.data < m ? x.data : m), '');
        if (!atual && (!primeira || fim < primeira.slice(0, 7) + '-00')) continue; // conta ainda não usada nesse mês
        // reservado = cofrinhos/caixinhas automáticas que o banco tira do saldo disponível
        const res = c.reservado > 0 && cfgP.value?.somaReservado?.[c.id] ? c.reservado : 0, base = c.saldo + res;
        const depois = movs.filter((x) => x.data > fim && !(res && P.internoDe(x, ctx.value.regras))).reduce((s2, x) => s2 + (x.saida ? -x.valor : x.valor), 0);
        lista.push({ nome: it.banco, saldo: atual ? base : base - depois, res: atual ? res : 0 });
      }
      return { atual, lista, total: lista.reduce((s2, x) => s2 + x.saldo, 0) };
    });
    // transferências: é para uma conta sua ou para terceiros?
    const pedeTransf = (x) => !x.interno && !x.categoriaManual && !x.terceiros && P.ehTransferencia(x);
    async function marcarMinha(x) { await P.categorizarHistorico(x, '__interno'); avisar('Marcada como entre suas contas (fora dos totais)'); }
    async function marcarTerc(x) { await P.marcarTerceiros(x); avisar(x.saida ? 'Ok: conta como saída' : 'Ok: conta como entrada'); }
    async function alternarSoma(c, ev) { await P.somarReservado(c.id, ev.target.checked); }
    const lote = reactive({ ativo: false, sel: new Set(), aberto: false, cat: '' });
    const selLista = computed(() => histMes.value.filter((y) => lote.sel.has(y.id)));
    const tipoLote = computed(() => selLista.value.length && selLista.value.every((y) => !y.saida) ? 'rec' : 'desp');
    function alternarSel(x) {
      const s2 = new Set(lote.sel);
      if (!s2.has(x.id) && selLista.value.length && selLista.value[0].saida !== x.saida) return avisar('Selecione só saídas ou só entradas');
      s2.has(x.id) ? s2.delete(x.id) : s2.add(x.id); lote.sel = s2;
    }
    const selTodos = () => { const sai = histMes.value.some((x) => x.saida); lote.sel = new Set(histMes.value.filter((x) => x.saida === sai).map((x) => x.id)); };
    async function aplicarLote() {
      if (!lote.cat) return avisar('Escolha a categoria');
      for (const x of selLista.value) await P.categorizarHistorico(x, lote.cat);
      avisar(`${lote.sel.size} lançamento(s) recategorizados`); Object.assign(lote, { aberto: false, ativo: false, sel: new Set(), cat: '' });
    }
    const optCatsDesp = computed(() => optCats('desp'));
    const hc = reactive({ aberto: false, x: null, cat: '', regra: false, padrao: '' });
    const abrirHist = (x) => Object.assign(hc, { aberto: true, x, cat: x.interno ? INTERNO : (x.cat || ''), regra: false, padrao: P.padraoDe(x.descricao) });
    async function salvarHist() {
      if (!hc.cat) return avisar('Escolha a categoria');
      await P.categorizarHistorico(hc.x, hc.cat);
      if (hc.regra && hc.padrao.trim()) await P.salvarRegra({ padrao: P.padraoDe(hc.padrao), categoriaId: hc.cat, nome: '' });
      hc.aberto = false; avisar(hc.regra ? 'Categoria salva e regra criada' : 'Categoria salva');
    }

    // alertas
    const vistosA = ref((() => { try { return new Set(JSON.parse(localStorage.getItem('alertasVistos') || '[]')); } catch { return new Set(); } })());
    const listaAlertas = computed(() => P.alertas({ importados: imports.value, lancs: D.lancs.value, categorias: D.categorias.value, fixas: D.fixas.value, regras: ctx.value.regras }).filter((a) => !vistosA.value.has(a.chave)));
    const det = reactive({ aberto: false, a: null });
    const detItens = computed(() => (det.a?.refs || []).map((r) => {
      if (r.imp) { const x = imports.value.find((y) => y.id === r.imp); return x ? { k: r.imp, x, data: x.data, nome: x.descricao, valor: x.valor, saida: x.saida, onde: x.banco + (x.tipoConta === 'CREDIT' ? ' cartão' : ' conta'), status: x.status } : null; }
      if (r.lanc) { const l = D.lancs.value.find((y) => y.id === r.lanc); return l ? { k: r.lanc, l, data: l.data, nome: l.descricao || 'Lançamento', valor: l.valorBRL ?? l.valor, saida: l.tipo === 'desp', onde: nomeCat(l.categoriaId), status: 'lancado' } : null; }
      return null;
    }).filter(Boolean).sort((a, b) => b.data.localeCompare(a.data)));
    function abrirAlerta(a) { Object.assign(det, { aberto: true, a }); }
    function abrirItemAlerta(it) {
      if (!it.x) return;
      if (it.x.status === 'historico') { det.aberto = false; abrirHist({ ...it.x, cat: it.x.categoriaApp || P.sugerir({ ...it.x }, ctx.value).categoriaId }); }
      else if (it.x.status === 'pendente') { det.aberto = false; abrir({ ...it.x, s: P.sugerir(it.x, ctx.value) }); }
    }
    function cadastrarAssinatura(a) { sessionStorage.setItem('assinNova', JSON.stringify({ nome: a.nome, valor: Math.round(a.valor * 100) / 100, dia: a.dia || 1 })); det.aberto = false; irAba('assin'); }
    const stTxt = { historico: 'histórico', pendente: 'na caixa de entrada', confirmado: 'confirmado', ignorado: 'ignorado', lancado: 'lançamento' };
    const verAlertas = ref(false);
    // saldo do banco linha a linha (contas, não cartões), andando para trás a partir do saldo no fim do mês
    const saldoLinha = computed(() => {
      if (!saldosFim.value.lista.length) return {};
      let s2 = saldosFim.value.total; const m = {};
      for (const x of histTodos.value) { if (x.tipoConta === 'CREDIT') continue; m[x.id] = s2; s2 -= x.saida ? -x.valor : x.valor; }
      return m;
    });
    // gráfico do mês: entradas e saídas por dia (fora os movimentos entre suas contas) e resultado acumulado
    const grafH = computed(() => {
      const [y, m] = mesH.value.split('-').map(Number), n = new Date(y, m, 0).getDate(), dias = Array.from({ length: n }, (_, i) => ({ d: i + 1, e: 0, s: 0 }));
      for (const x of histTodos.value) { if (x.interno || x.data.slice(0, 7) !== mesH.value) continue; const k = +x.data.slice(8, 10) - 1; if (x.saida) dias[k].s += x.valor; else dias[k].e += x.valor; }
      let acc = 0; const mx = Math.max(1, ...dias.map((d) => Math.max(d.e, d.s)));
      const pts = dias.map((d, i) => { acc += d.e - d.s; return { ...d, acc }; });
      const amin = Math.min(0, ...pts.map((p) => p.acc)), amax = Math.max(1, ...pts.map((p) => p.acc));
      const w = 330 / n, yA = (v) => (8 + (amax - v) / (amax - amin || 1) * 64).toFixed(1);
      return { w, mx, dias: pts, linha: pts.map((p, i) => `${(i * w + w / 2).toFixed(1)},${yA(p.acc)}`).join(' '), y0: yA(0) };
    });
    const fv2 = (v) => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    function dispensar(a) { const s = new Set(vistosA.value); s.add(a.chave); vistosA.value = s; try { localStorage.setItem('alertasVistos', JSON.stringify([...s].slice(-400))); } catch { /* */ } }

    // contas conectadas: vínculo e conferência de saldo
    const finTudo = computed(() => F.criarFin({ contas: D.contas.value, cartoes: D.cartoes.value, categorias: D.categorias.value, caixinhas: D.caixinhas.value, fixas: D.fixas.value, lancs: D.lancs.value, cotacao: cot.value.valor, hoje: hojeStr(), inicio: D.inicio.value?.data || '' }, 'tudo'));
    function saldoApp(refV) {
      const [t, id] = String(refV || '').split(':');
      if (t === 'c') { const c = finTudo.value.contas.find((x) => x.id === id); return c ? c.brl : null; }
      if (t === 'k') { const k = finTudo.value.cartoes.find((x) => x.id === id); return k ? k.usado : null; }
      return null;
    }
    async function vincular(c, v) { await P.salvarVinculo(c.id, v); avisar('Vínculo salvo'); }
    const regras = computed(() => cfgP.value?.regras || []);
    async function excluirRegra(r) { if (confirm(`Excluir a regra "${r.padrao}"?`)) await P.excluirRegra(r.padrao); }
    const abrirMeuPluggy = () => window.open('https://meu.pluggy.ai', '_blank', 'noopener');
    const ultTxt = computed(() => est.ultima ? new Date(est.ultima).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca');
    return { grafH, verAlertas, saldoLinha, fv2, pronto, rapido, ignorarRapido, prontos, confirmarTodos, nomeOrigem, filtroValor, marcarMinha, marcarTerc, pedeTransf, alternarSoma, optFiltro, emo, tipoLote, det, detItens, abrirAlerta, abrirItemAlerta, cadastrarAssinatura, stTxt, filtroH, histTodos, catsTopo, saldosFim, lote, alternarSel, selTodos, aplicarLote, optCatsDesp, seg, irSeg, est, atualizar, pendentes, contaInfo, ed, abrir, ehCartao, lancJuntar, confirmar, ignorar, ignorados, verIgnorados, restaurar, optOrigem, optConta, optPara, optCats, nomeCat, nomeRef,
      mesH, histMes, resumoH, hc, abrirHist, salvarHist, listaAlertas, dispensar, cfgP, saldoApp, vincular, regras, excluirRegra, abrirMeuPluggy, ultTxt, fd, fmtR: F.fmtR, addMes: F.addMes, nomeMes: F.nomeMes };
  },
  template: `
  <div class="lv-banco">
    <div class="lv-bx-topo"><span class="suave">Banco atualizado: {{ ultTxt }}</span><button class="lv-btn-p" :disabled="est.ocupado" @click="atualizar">{{ est.ocupado ? 'Buscando…' : '↻ Atualizar' }}</button></div>
    <p v-if="est.erro" class="lv-alerta">{{ est.erro }}</p>

    <div v-if="listaAlertas.length" class="lv-alertas">
      <div v-for="a in (verAlertas ? listaAlertas : listaAlertas.slice(0, 2))" :key="a.chave" class="lv-al" :class="a.nivel">
        <button class="lv-al-t" @click="abrirAlerta(a)"><span>{{ a.nivel==='alto' ? '⚠' : a.nivel==='medio' ? '!' : 'ℹ' }}</span>{{ a.texto }}</button>
        <button class="lv-al-x" aria-label="Dispensar alerta" @click="dispensar(a)">×</button>
      </div>
      <button v-if="listaAlertas.length > 2" class="lv-link" @click="verAlertas=!verAlertas">{{ verAlertas ? 'mostrar menos' : 'ver mais ' + (listaAlertas.length - 2) + ' alerta(s)' }}</button>
    </div>

    <div class="lv-tipos"><button :class="{ on: seg==='entrada' }" @click="irSeg('entrada')">Caixa de entrada <b v-if="pendentes.length" class="lv-badge">{{ pendentes.length }}</b></button><button :class="{ on: seg==='hist' }" @click="irSeg('hist')">Histórico do banco</button></div>

    <template v-if="seg==='entrada'">
      <section class="lv-pag lv-pag-t">
        <div class="lv-tit-l"><h3 class="lv-tit">A confirmar</h3><button v-if="prontos.length > 1" class="lv-btn-p" @click="confirmarTodos">✓ Confirmar {{ prontos.length }} sugeridos</button></div>
        <p v-if="!pendentes.length" class="suave pequeno lv-vazio">Caixa de entrada vazia. Toque em “Atualizar” para buscar no banco (a Pluggy atualiza os dados 1x por dia).</p>
        <table v-else class="lv-tab lv-bxtab">
          <thead><tr><th>Data</th><th>Banco → sugestão</th><th class="d">Valor</th><th></th></tr></thead>
          <tbody><tr v-for="x in pendentes" :key="x.id" @click="abrir(x)">
            <td class="num">{{ fd(x.data).slice(0, 5) }}</td>
            <td><small class="lv-bx-orig">{{ x.descricao }} · {{ x.banco }} {{ x.tipoConta==='CREDIT' ? 'cartão' : 'conta' }}{{ x.parcela ? ' · ' + x.parcela.n + '/' + x.parcela.total : '' }}</small>
              <span class="lv-h">→ <template v-if="x.s.ignorar">ignorar</template><template v-else-if="x.s.tipo==='transf'">⇄ {{ x.s.nome }}</template><template v-else>{{ x.s.categoriaId ? emo(x.s.categoriaId) + ' ' : '' }}{{ x.s.nome }}</template></span>
              <small>{{ x.s.tipo==='transf' || x.s.ignorar ? '' : (x.s.categoriaId ? nomeCat(x.s.categoriaId) : 'sem categoria') + (nomeOrigem(x.s.origem) ? ' · ' + nomeOrigem(x.s.origem) : '') }}</small>
              <small v-if="x.s.motivo" class="lv-med">{{ x.s.motivo }}</small></td>
            <td class="d num" :class="x.saida ? 'lv-sai' : 'lv-ent'">{{ x.saida ? '−' : '+' }}{{ fv2(x.valor) }}</td>
            <td class="lv-bx-ac" @click.stop><button v-if="pronto(x)" class="lv-ok-bt" :aria-label="'Confirmar ' + x.s.nome" @click="rapido(x)">✓</button><button v-else-if="x.s.ignorar" class="lv-ok-bt ign" aria-label="Ignorar" @click="ignorarRapido(x)">✕</button><button v-else class="lv-btn-p" @click="abrir(x)">ajustar</button></td>
          </tr></tbody>
        </table>
        <small v-if="pendentes.length" class="suave">✓ lança com a sugestão · toque na linha para conferir e editar antes.</small>
      </section>
      <button v-if="ignorados.length" class="lv-link" @click="verIgnorados=!verIgnorados">{{ verIgnorados ? 'esconder ignorados' : 'ver ignorados (' + ignorados.length + ')' }}</button>
      <section v-if="verIgnorados" class="lv-pag"><div v-for="x in ignorados" :key="x.id" class="lv-l"><span class="suave">{{ fd(x.data) }} · {{ x.descricao }}</span><i></i><b class="num lv-fraco">{{ fmtR(x.valor) }}</b><button class="lv-btn-p" @click="restaurar(x)">voltar</button></div></section>
    </template>

    <template v-else>
      <div class="lv-folha-cab"><button class="lv-seta" @click="mesH=addMes(mesH,-1)" aria-label="Mês anterior">‹</button><div class="lv-mes"><b>{{ nomeMes(mesH) }}</b><small>extrato do banco · só consulta</small></div><button class="lv-seta" @click="mesH=addMes(mesH,1)" aria-label="Próximo mês">›</button></div>
      <div class="lv-bx-cols">
      <section class="lv-pag">
        <h3 class="lv-tit">Balancete do banco</h3>
        <div class="lv-l"><span>Entradas</span><i></i><b class="num lv-ent">{{ fmtR(resumoH.e) }}</b></div>
        <div class="lv-l"><span>Saídas</span><i></i><b class="num lv-sai">− {{ fmtR(resumoH.s) }}</b></div>
        <div class="lv-l"><span>Resultado</span><i></i><b class="num" :class="resumoH.e - resumoH.s >= 0 ? 'lv-ent' : 'lv-sai'">{{ fmtR(resumoH.e - resumoH.s) }}</b></div>
        <div class="lv-l lv-total"><span>{{ saldosFim.atual ? 'Saldo atual' : 'Saldo no fim do mês' }}</span><i></i><b class="num">{{ saldosFim.lista.length ? fmtR(saldosFim.total) : '—' }}</b></div>
        <template v-if="resumoH.cats.length"><h3 class="lv-tit lv-tit2">Maiores saídas</h3><div v-for="[n, v] in resumoH.cats.slice(0, 5)" :key="n" class="lv-l lv-sub"><span>{{ n }}</span><i></i><b class="num">{{ fmtR(v) }}</b></div></template>
        <small v-if="resumoH.i" class="suave">{{ resumoH.i }} movimento(s) entre suas contas/caixinhas fora dos totais.</small>
        <h3 class="lv-tit lv-tit2">Dia a dia</h3>
        <svg class="lv-bxg" viewBox="0 0 330 96" role="img" aria-label="Entradas e saídas por dia e resultado acumulado">
          <line x1="0" :y1="grafH.y0" x2="330" :y2="grafH.y0" stroke="#3D2329"/>
          <g v-for="(d, i) in grafH.dias" :key="d.d"><rect v-if="d.e" :x="i * grafH.w + 1" :y="80 - d.e / grafH.mx * 70" :width="Math.max(1, grafH.w / 2 - 1)" :height="d.e / grafH.mx * 70" fill="#6FD3A2" opacity=".75"/><rect v-if="d.s" :x="i * grafH.w + grafH.w / 2" :y="80 - d.s / grafH.mx * 70" :width="Math.max(1, grafH.w / 2 - 1)" :height="d.s / grafH.mx * 70" fill="#F08A7E" opacity=".75"/><rect :x="i * grafH.w" y="0" :width="grafH.w" height="84" class="hit" fill="transparent" :data-tip="d.d + '/' + mesH.slice(5, 7) + ': +' + fmtR(d.e) + ' · −' + fmtR(d.s) + ' · acumulado ' + fmtR(d.acc)"/></g>
          <polyline :points="grafH.linha" fill="none" stroke="#E3BF6A" stroke-width="2"/>
          <text x="2" y="94" class="lv-bxg-t">1</text><text x="328" y="94" text-anchor="end" class="lv-bxg-t">{{ grafH.dias.length }}</text>
        </svg>
        <small class="suave"><b class="lv-ent">▮</b> entradas · <b class="lv-sai">▮</b> saídas · <b style="color:#E3BF6A">—</b> resultado acumulado</small>
      </section>
      <section class="lv-pag lv-pag-t">
        <div class="lv-filtros">
          <input v-model="filtroH.texto" class="campo-busca lv-busca" type="search" placeholder="Buscar descrição…" aria-label="Buscar no histórico">
          <div class="lv-sels">
            <select v-model="filtroH.cat" aria-label="Filtrar categoria"><option value="">Todas as categorias</option><optgroup v-for="g in optFiltro" :key="g.rot" :label="g.rot"><option v-for="c in g.itens" :key="c.id" :value="c.id">{{ c.t }}</option></optgroup><optgroup label="Outros"><option value="__sem">❔ Sem categoria</option><option value="__interno">↔ Minhas contas e caixinhas</option></optgroup></select>
            <select v-model="filtroH.ordem" aria-label="Ordenar"><option value="data">Mais recentes</option><option value="maior">Maior valor</option><option value="menor">Menor valor</option></select>
          </div>
          <div class="lv-sels"><input v-model="filtroH.valor" inputmode="decimal" placeholder="Valor: 49,90 · >100 · 50-200" aria-label="Filtrar por valor" :class="{ 'campo-erro': filtroH.valor && !filtroValor }">
            <span class="lv-lote"><button v-if="histMes.length" class="lv-btn-p" @click="lote.ativo = !lote.ativo; lote.sel = new Set()">{{ lote.ativo ? 'cancelar' : 'selecionar vários' }}</button><template v-if="lote.ativo"><button class="lv-btn-p" @click="selTodos">todos</button><button class="lv-btn-p" :disabled="!lote.sel.size" @click="lote.aberto = true">categoria ({{ lote.sel.size }})</button></template></span></div>
        </div>
        <p v-if="!histMes.length" class="suave pequeno lv-vazio">{{ histTodos.length ? 'Nada com esse filtro.' : 'Sem histórico neste mês.' }}</p>
        <table v-else class="lv-tab lv-razao lv-hbx">
          <thead><tr><th>Data</th><th>Descrição <small class="lv-moeda">em R$</small></th><th class="d c-ent">Entrada</th><th class="d c-sai">Saída</th><th class="d c-val">Valor</th><th class="d">Saldo</th></tr></thead>
          <tbody><template v-for="x in histMes" :key="x.id">
            <tr :class="{ sel: lote.sel.has(x.id), int: x.interno }" @click="lote.ativo ? alternarSel(x) : abrirHist(x)">
              <td class="num"><span v-if="lote.ativo" class="lv-chk">{{ lote.sel.has(x.id) ? '☑' : '☐' }}</span>{{ fd(x.data).slice(0, 5) }}</td>
              <td><span class="lv-h">{{ x.interno ? '↔' : emo(x.cat) }} {{ x.descricao }}</span><small>{{ x.banco }}{{ x.tipoConta==='CREDIT' ? ' cartão' : '' }} · {{ x.interno ? 'entre suas contas (fora dos totais)' : nomeCat(x.cat) + (x.categoriaManual ? ' ✓' : '') }}</small>
                <span v-if="!lote.ativo && pedeTransf(x)" class="lv-pt-tr" @click.stop><small>{{ x.saida ? 'Foi para' : 'Veio de' }}:</small><button class="lv-btn-p" @click.stop="marcarMinha(x)">conta minha</button><button class="lv-btn-p" @click.stop="marcarTerc(x)">outra pessoa</button></span></td>
              <td class="d num c-ent" :class="x.interno ? 'lv-fraco' : 'lv-ent'">{{ !x.saida ? fv2(x.valor) : '' }}</td>
              <td class="d num c-sai" :class="x.interno ? 'lv-fraco' : 'lv-sai'">{{ x.saida ? fv2(x.valor) : '' }}</td>
              <td class="d num c-val" :class="x.interno ? 'lv-fraco' : x.saida ? 'lv-sai' : 'lv-ent'">{{ x.saida ? '−' : '+' }}{{ fv2(x.valor) }}</td>
              <td class="d num lv-sc">{{ saldoLinha[x.id] != null ? fv2(saldoLinha[x.id]) : (x.tipoConta==='CREDIT' ? 'cartão' : '') }}</td>
            </tr></template></tbody>
        </table>
        <small class="suave">Saldo = soma das contas conectadas depois de cada movimento (compras no cartão não mexem no saldo). Toque para corrigir a categoria.</small>
      </section>
      </div>
    </template>

    <Modal v-if="ed.aberto" titulo="Confirmar movimentação" @fechar="ed.aberto=false">
      <p class="dica bx-orig">Banco: <b>{{ ed.x.descricao }}</b> · {{ fd(ed.x.data) }} · {{ ed.x.saida ? 'saída' : 'entrada' }} {{ fmtR(ed.x.valor) }}{{ ed.x.categoriaBanco ? ' · categoria do banco: ' + ed.x.categoriaBanco : '' }}{{ ed.x.metodo ? ' · ' + ed.x.metodo : '' }}{{ ed.x.contraparte ? ' · ' + ed.x.contraparte : '' }}</p>
      <p v-if="ed.v.motivo" class="bx-motivo">Sugestão: {{ ed.v.motivo }}</p>
      <label v-if="lancJuntar" class="caixa-linha"><input type="checkbox" v-model="ed.v.usarJuntar"> Juntar com “{{ lancJuntar.descricao || 'lançamento' }}” de {{ fd(lancJuntar.data) }} (não cria outro)</label>
      <template v-if="!ed.v.usarJuntar">
        <div class="abas-seg"><button :class="{ ativo: ed.v.tipo==='desp' }" @click="ed.v.tipo='desp'">Despesa</button><button :class="{ ativo: ed.v.tipo==='rec' }" @click="ed.v.tipo='rec'">Receita</button><button :class="{ ativo: ed.v.tipo==='transf' }" @click="ed.v.tipo='transf'">Transferência</button></div>
        <label class="campo">Nome <input v-model="ed.v.nome"></label>
        <label class="campo">Descrição (opcional) <textarea v-model="ed.v.obs" rows="2" placeholder="O que foi esse gasto? Ex.: presente da mãe, peça do carro"></textarea></label>
        <div class="grade-2">
          <label class="campo">Valor <input v-model="ed.v.valor" inputmode="decimal"></label>
          <label class="campo">Data <input type="date" v-model="ed.v.data"></label>
        </div>
        <template v-if="ed.v.tipo!=='transf'">
          <label class="campo">Conta / cartão <select v-model="ed.v.origem"><option value="">Escolha…</option><option v-for="o in optOrigem" :key="o.v" :value="o.v">{{ o.t }}</option></select></label>
          <div v-if="ehCartao && ed.v.tipo==='desp'" class="grade-2">
            <label class="campo">Parcelas <input v-model="ed.v.parcelas" inputmode="numeric"></label>
            <label v-if="+ed.v.parcelas > 1" class="campo">Valor total da compra <input v-model="ed.v.valorTotal" inputmode="decimal"></label>
          </div>
          <div class="campo"><span>Categoria</span><CatPicker v-model="ed.v.categoriaId" :tipo="ed.v.tipo"></CatPicker></div>
          <label class="caixa-linha"><input type="checkbox" v-model="ed.v.criarRegra"> Sempre categorizar assim</label>
          <label v-if="ed.v.criarRegra" class="campo">Quando a descrição contiver <input v-model="ed.v.padrao"></label>
        </template>
        <template v-else>
          <label class="campo">De <select v-model="ed.v.de"><option value="">Escolha…</option><option v-for="o in optConta" :key="o.v" :value="o.v">{{ o.t }}</option></select></label>
          <label class="campo">Para <select v-model="ed.v.para"><option value="">Escolha…</option><option v-for="o in optPara" :key="o.v" :value="o.v">{{ o.t }}</option></select></label>
        </template>
      </template>
      <div class="acoes"><button class="btn" @click="ignorar">Ignorar</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Depois</button><button class="btn primario" @click="confirmar">Confirmar</button></div>
    </Modal>

    <Modal v-if="det.aberto" titulo="Detalhes do alerta" @fechar="det.aberto=false">
      <p class="dica">{{ det.a.texto }}</p>
      <p v-if="!detItens.length" class="vazio">Não encontrei os lançamentos deste alerta.</p>
      <button v-for="it in detItens" :key="it.k" class="linha bx-item" @click="abrirItemAlerta(it)">
        <div class="linha-info"><strong>{{ it.nome }}</strong><span class="suave">{{ fd(it.data) }} · {{ it.onde }} · {{ stTxt[it.status] }}</span></div>
        <b class="num" :class="it.saida ? 'neg' : 'pos'">{{ it.saida ? '−' : '+' }} {{ fmtR(it.valor) }}</b>
      </button>
      <p class="dica">Toque num item do histórico para corrigir a categoria, ou num item da caixa de entrada para confirmar/ignorar.</p>
      <div class="acoes">
        <button v-if="det.a.acao==='assinatura'" class="btn primario" @click="cadastrarAssinatura(det.a)">Cadastrar como assinatura</button>
        <button class="btn" @click="dispensar(det.a); det.aberto=false">{{ det.a.tipo==='dup' ? 'Não é duplicado' : 'Dispensar alerta' }}</button>
        <button class="btn" @click="det.aberto=false">Fechar</button>
      </div>
    </Modal>

    <Modal v-if="lote.aberto" :titulo="'Mudar categoria de ' + lote.sel.size + ' lançamento(s)'" @fechar="lote.aberto=false">
      <CatPicker v-model="lote.cat" :tipo="tipoLote" interno></CatPicker>
      <div class="acoes"><button class="btn" @click="lote.aberto=false">Cancelar</button><button class="btn primario" @click="aplicarLote">Aplicar</button></div>
    </Modal>

    <Modal v-if="hc.aberto" titulo="Categoria (histórico)" @fechar="hc.aberto=false">
      <p class="dica">{{ hc.x.descricao }} · {{ fd(hc.x.data) }} · {{ fmtR(hc.x.valor) }} · {{ hc.x.banco }}</p>
      <CatPicker v-model="hc.cat" :tipo="hc.x.saida ? 'desp' : 'rec'" interno></CatPicker>
      <label class="caixa-linha"><input type="checkbox" v-model="hc.regra"> Aplicar a todos parecidos (criar regra)</label>
      <label v-if="hc.regra" class="campo">Quando a descrição contiver <input v-model="hc.padrao"></label>
      <div class="acoes"><button class="btn" @click="hc.aberto=false">Cancelar</button><button class="btn primario" @click="salvarHist">Salvar</button></div>
    </Modal>
  </div>`
};

// Ajustes › Banco: contas conectadas (vínculo, saldo) e regras de categoria
export const BancoConexoes = {
  setup() {
    const { fin, D, cot } = inject('fin');
    const cfgP = vivo(() => P.lerCfgPluggy(), { mapa: {}, regras: [], contas: [] });
    const optOrigem = computed(() => [...fin.value.todasContas.filter((c) => !c.excluido).map((c) => ({ v: 'c:' + c.id, t: c.nome })), ...fin.value.todosCartoes.filter((k) => !k.excluido).map((k) => ({ v: 'k:' + k.id, t: k.nome + ' (crédito)' }))]);
    const finTudo = computed(() => F.criarFin({ contas: D.contas.value, cartoes: D.cartoes.value, categorias: D.categorias.value, caixinhas: D.caixinhas.value, fixas: D.fixas.value, lancs: D.lancs.value, cotacao: cot.value.valor, hoje: hojeStr(), inicio: D.inicio.value?.data || '' }, 'tudo'));
    function saldoApp(refV) { const [t, id] = String(refV || '').split(':'); if (t === 'c') { const c = finTudo.value.contas.find((x) => x.id === id); return c ? c.brl : null; } if (t === 'k') { const k = finTudo.value.cartoes.find((x) => x.id === id); return k ? k.usado : null; } return null; }
    async function vincular(c, v) { await P.salvarVinculo(c.id, v); avisar('Vínculo salvo'); }
    async function alternarSoma(c, ev) { await P.somarReservado(c.id, ev.target.checked); }
    const regras = computed(() => cfgP.value?.regras || []);
    const nomeCat = (id) => { if (id === '__interno') return '↔ entre suas contas'; const c = D.categorias.value.find((x) => x.id === id); if (!c) return '—'; const p = c.paiId && D.categorias.value.find((x) => x.id === c.paiId); return p ? p.nome + ' › ' + c.nome : c.nome; };
    async function excluirRegra(r) { if (await confirmarUi({ titulo: 'Excluir regra', texto: `Excluir a regra “${r.padrao}”?`, ok: 'Excluir', perigo: true })) await P.excluirRegra(r.padrao); }
    const abrirMeuPluggy = () => window.open('https://meu.pluggy.ai', '_blank', 'noopener');
    const srv = reactive({ url: '', segredo: '', ok: null, erro: '', testando: false });
    P.lerCfg().then((c) => { srv.url = c?.url || ''; srv.segredo = c?.segredo || ''; });
    async function testarSrv() {
      if (!/^https:\/\//.test(srv.url.trim())) return avisar('O endereço deve começar com https://');
      if (srv.segredo.trim().length < 12) return avisar('A chave deve ter pelo menos 12 caracteres');
      await P.salvarServidor(srv.url, srv.segredo); srv.testando = true; srv.erro = ''; srv.ok = null;
      try { srv.ok = await P.testarServidor(); } catch (e) { srv.erro = e.message; }
      srv.testando = false;
    }
    return { srv, testarSrv, cfgP, optOrigem, saldoApp, vincular, alternarSoma, regras, nomeCat, excluirRegra, abrirMeuPluggy, fd, fmtR: F.fmtR };
  },
  template: `
  <div class="pilha">
    <details class="caixa pilha" :open="!srv.url"><summary><b>Servidor (Cloudflare)</b> <span class="suave">{{ srv.url ? 'configurado' : 'não configurado' }}</span></summary>
      <label class="campo">Endereço do servidor <input v-model="srv.url" inputmode="url" placeholder="https://organizador-online.SEU-NOME.workers.dev"></label>
      <label class="campo">Chave do app (a mesma CHAVE_APP do Cloudflare) <input v-model="srv.segredo" type="password" autocomplete="off"></label>
      <p class="dica">A chave fica neste aparelho e na pasta privada do app no seu Google Drive.</p>
      <button class="btn" :disabled="srv.testando" @click="testarSrv">{{ srv.testando ? 'Testando…' : 'Salvar e testar' }}</button>
      <b v-if="srv.ok" class="pos">Servidor conectado ✓</b><b v-if="srv.erro" class="neg">Erro: {{ srv.erro }}</b>
    </details>
    <p class="dica">Bancos conectados pelo Meu Pluggy. Vincule cada conta do banco à conta ou ao cartão do app.</p>
    <div v-for="it in cfgP.contas || []" :key="it.itemId" class="caixa pilha">
      <div class="entre"><b>{{ it.banco || it.itemId }}</b><span class="suave">{{ it.erro ? 'erro' : (it.status === 'UPDATED' ? 'conectado ✓' : it.status) }}</span></div>
      <p v-if="it.erro" class="alerta">{{ it.erro }}</p>
      <p v-if="it.consentimentoAte" class="dica">Autorização válida até {{ fd(it.consentimentoAte.slice(0,10)) }} · dados do banco de {{ it.atualizadoEm ? new Date(it.atualizadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—' }}</p>
      <div v-for="c in it.contas || []" :key="c.id" class="pilha bx-conta">
        <div class="entre"><span>{{ c.tipo === 'CREDIT' ? 'Cartão' : 'Conta' }} {{ c.apelido || c.nome }} <small class="suave">{{ c.numero }}</small></span><b class="num">{{ c.tipo === 'CREDIT' ? 'fatura ' + fmtR(c.saldo) : fmtR(c.saldo) }}</b></div>
        <template v-if="c.reservado > 0"><span class="dica">O banco informa {{ fmtR(c.reservado) }} rendendo/reservado{{ cfgP.somaReservado?.[c.id] ? ' · somado: total ' + fmtR(c.saldo + c.reservado) : ' (já incluído no saldo)' }}</span>
          <label class="caixa-linha"><input type="checkbox" :checked="!!cfgP.somaReservado?.[c.id]" @change="alternarSoma(c, $event)"> Somar ao saldo (marque só se o app do banco mostra esse valor separado do saldo)</label></template>
        <label class="campo">Vincular a <select :value="(cfgP.mapa || {})[c.id] || ''" @change="vincular(c, $event.target.value)"><option value="">— não importar —</option><option v-for="o in optOrigem" :key="o.v" :value="o.v">{{ o.t }}</option></select></label>
        <span v-if="saldoApp((cfgP.mapa || {})[c.id]) != null" class="dica">No app: {{ c.tipo === 'CREDIT' ? 'usado ' : 'saldo ' }}{{ fmtR(saldoApp((cfgP.mapa || {})[c.id])) }}<template v-if="c.tipo==='CREDIT' && c.limite"> · limite no banco {{ fmtR(c.limite) }}, disponível {{ fmtR(c.disponivel) }}</template></span>
      </div>
    </div>
    <p v-if="!(cfgP.contas || []).length" class="vazio">Nenhuma conta ainda. Toque em “Atualizar” na aba Banco.</p>
    <button class="btn" @click="abrirMeuPluggy">Abrir meu.pluggy.ai (reconectar ou forçar atualização)</button>
    <h3 class="rotulo">Regras de categoria</h3>
    <p v-if="!regras.length" class="dica">Nenhuma regra. Crie ao confirmar ou ao corrigir uma categoria no Banco.</p>
    <div v-for="r in regras" :key="r.padrao" class="entre bx-ign"><span>“{{ r.padrao }}” → {{ nomeCat(r.categoriaId) }}{{ r.nome ? ' · nome: ' + r.nome : '' }}</span><button class="btn-x" aria-label="Excluir regra" @click="excluirRegra(r)">×</button></div>
  </div>`
};
