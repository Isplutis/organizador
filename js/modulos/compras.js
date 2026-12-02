// Módulo Lista de compras: itens automáticos + manuais, comprar, exportar texto.
import { computed, reactive, ref } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum, lerNumero } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as S from '../servicos/estoque-servico.js';
import { UNIDADES, SeletorUnidade } from './unidades.js';
import * as PR from '../servicos/precos-servico.js';
import * as HC from '../servicos/historico-compras-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { corCat, emoCat } from './estoque-itemform.js';

export default {
  components: { Modal, SeletorUnidade },
  setup() {
    const brutos = vivo(() => db.lista.where('status').equals('pendente').filter((l) => !l.excluido).toArray(), []);
    const cats = vivo(() => db.categorias.filter((c) => !c.excluido).toArray(), []);

    // Esconde duplicatas do mesmo item (podem surgir na sincronização entre aparelhos).
    const lista = computed(() => {
      const vistos = new Set();
      return brutos.value
        .sort((a, b) => a.atualizadoEm.localeCompare(b.atualizadoEm))
        .filter((l) => !l.itemId || (!vistos.has(l.itemId) && vistos.add(l.itemId)))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    });

    const regs = vivo(() => db.precosMercado.toArray(), []);
    const itensEst = vivo(() => db.itens.filter((i) => !i.excluido).toArray(), []);
    const saldosL = vivo(() => S.mapaSaldos(), {});
    const movsL = vivo(() => db.movimentos.toArray(), []);
    const acabando = computed(() => {
      const p = S.previsoes(S.filtrarConsumo(movsL.value, itensEst.value), saldosL.value), naLista = new Set(lista.value.map((l) => l.itemId));
      return itensEst.value.filter((i) => p[i.id] && (saldosL.value[i.id] || 0) > 0 && p[i.id].dias <= 3 && !naLista.has(i.id))
        .map((i) => ({ ...i, txt: S.textoPrevisao(p[i.id]) }));
    });
    async function adicionarAcabando(i) { await S.addManual(i.nome, i.qtdReposicaoPadrao || 1, i.unidade); avisar(i.nome + ' adicionado à lista'); }
    const hist = (l) => PR.historico(regs.value, l);
    // linha com preço previsto (o digitado ou o último pago) e subtotal em unidade cheia
    const linhas = computed(() => lista.value.map((l) => {
      const h = hist(l), b = PR.base(l.unidade), preco = l.precoEst ?? h?.ult ?? null, it = l.itemId ? itensEst.value.find((i) => i.id === l.itemId) : null;
      return { ...l, h, b, preco, marcaV: l.marca || it?.marca || '', marcaItem: it?.marca || '', contV: l.conteudo || it?.conteudo || null, contItem: it?.conteudo || null, catId: (it ? it.categoriaId : l.categoriaId) || null, subIdV: (it ? it.subId : l.subId) || null, locaisV: (it ? it.locais : l.locais) || [], melhor: melhorMarca(h, l.marca || it?.marca || ''), sub: preco != null ? l.qtd / b.fator * preco : null };
    }));
    // marca mais em conta (por kg/L quando houver conteúdo; senão preço médio por unidade)
    function melhorMarca(h, atual) {
      const ms = (h?.marcas || []).filter((m) => m.marca !== '—'); if (ms.length < 2) return null;
      const b = ms[0]; if (b.marca === atual) return null;
      return { marca: b.marca, txt: b.kg ? PR.fmtR(b.kg.v) + '/' + b.kg.base : PR.fmtR(b.media) };
    }
    // corredores: agrupa por categoria › sub (do item do estoque ou da própria entrada manual)
    // busca dentro da lista (nome, marca, subcategoria)
    const busca = ref('');
    const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    // filtro por local: itens sem local definido aparecem em qualquer lugar
    const soLocal = ref(sessionStorage.getItem('cmSoLocal') === '1');
    const alternarSoLocal = () => { soLocal.value = !soLocal.value; sessionStorage.setItem('cmSoLocal', soLocal.value ? '1' : '0'); };
    const doLocal = (l) => !soLocal.value || !locais.value.atual || !l.locaisV.length || l.locaisV.includes(locais.value.atual);
    const ocultosLocal = computed(() => (soLocal.value && locais.value.atual ? linhas.value.filter((l) => !doLocal(l)).length : 0));
    const casa = (l) => { const q = norm(busca.value.trim()); return !q || norm(`${l.nome} ${l.marcaV} ${l.subNome || ''}`).includes(q); };
    const corredores = computed(() => {
      const porId = Object.fromEntries(cats.value.map((c) => [c.id, c])), itPor = Object.fromEntries(itensEst.value.map((i) => [i.id, i]));
      const g = {};
      for (const l of linhas.value.filter(casa).filter(doLocal)) {
        const c = porId[l.catId] && !porId[l.catId].paiId ? porId[l.catId] : null;
        const k = c?.id || '_sem';
        const x = (g[k] ||= { c: c || { id: k, nome: 'Sem categoria', emoji: '❔' }, itens: [], sub: 0 });
        const sb = l.subIdV && porId[l.subIdV] ? porId[l.subIdV].nome : '';
        x.itens.push({ ...l, subNome: sb }); x.sub += l.sub || 0;
      }
      return Object.values(g).sort((a, b) => a.c.id.startsWith('_') ? 1 : b.c.id.startsWith('_') ? -1 : a.c.nome.localeCompare(b.c.nome, 'pt-BR'))
        .map((x) => ({ ...x, cor: corCat(x.c), itens: x.itens.sort((a, b) => (a.subNome || '~').localeCompare(b.subNome || '~', 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR')) }));
    });
    const compradosHoje = vivo(() => db.lista.where('status').equals('comprado').filter((l) => !l.excluido && l.atualizadoEm && new Date(l.atualizadoEm).toLocaleDateString('sv-SE') === hojeStr()).toArray(), []);
    const optCats = computed(() => tops.value.map((t) => ({ t, subs: cats.value.filter((x) => x.paiId === t.id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) })));
    const tops = computed(() => cats.value.filter((c) => !c.paiId).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    const campoNovo = ref(null);
    const focarNovo = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => campoNovo.value?.focus(), 250); };
    const total = computed(() => ({ v: linhas.value.reduce((s, l) => s + (l.sub || 0), 0), sem: linhas.value.filter((l) => l.sub == null).length }));

    const novo = reactive({ nome: '', qtd: '1', unidade: 'un', preco: '', marca: '', cat: '' });
    const novoItem = computed(() => itensEst.value.find((i) => PR.chave(i.nome) === PR.chave(novo.nome)));
    const novoBase = computed(() => PR.base(novoItem.value?.unidade || novo.unidade).base);
    const novoHist = computed(() => novo.nome.trim() ? hist({ itemId: novoItem.value?.id, nome: novo.nome }) : null);
    async function adicionar() {
      const qtd = lerNumero(novo.qtd);
      if (!novo.nome.trim()) return;
      if (!(qtd > 0)) return avisar('Quantidade inválida');
      const p = novo.preco.trim() ? lerNumero(novo.preco) : null;
      if (p != null && !(p > 0)) return avisar('Preço inválido');
      const [nc, ns] = (novo.cat || '|').split('|'); const r = await S.addManual(novo.nome, qtd, novo.unidade, p, novo.marca, nc || null, ns || null);
      if (r.duplicado) { if (r.marcou) Object.assign(novo, { nome: '', marca: '', preco: '' }); return avisar(r.marcou ? 'Já estava na lista · marca atualizada' : 'Esse item já está na lista'); }
      if (r.vinculado) avisar('Vinculado ao item do estoque');
      Object.assign(novo, { nome: '', qtd: '1', unidade: 'un', preco: '', marca: '', cat: '' });
    }

    async function mudarQtd(l, txt) {
      const v = lerNumero(txt);
      if (v > 0) await S.editarEntrada(l.id, { qtd: v });
      else avisar('Quantidade inválida');
    }
    // unidade editável na lista: item ligado ao estoque muda também lá (saldo mantido como número)
    async function mudarUn(l, u) {
      if (!u || u === l.unidade) return;
      await S.editarEntrada(l.id, { unidade: u });
      if (l.itemId) { await db.itens.update(l.itemId, { unidade: u, atualizadoEm: new Date().toISOString() }); avisar(`${l.nome}: unidade agora é ${u} também no estoque — confira o saldo`); }
    }
    async function remover(l) { await S.editarEntrada(l.id, { excluido: true }); }

    // Comprar: item do estoque repõe direto; item manual pergunta se cadastra.
    const perg = reactive({ aberto: false, l: null, categoriaId: '', unidade: '' });
    // Comprei: pede o preço pago por unidade cheia (obrigatório) antes de repor o estoque
    const pc = reactive({ aberto: false, l: null, qtd: '', preco: '', marca: '', padrao: false, contQtd: '', contUn: 'g' });
    function comprar(l) { Object.assign(pc, { aberto: true, l, qtd: String(l.qtd).replace('.', ','), preco: l.preco != null ? String(l.preco).replace('.', ',') : '', marca: l.marcaV, padrao: !!l.itemId && !l.marcaItem, contQtd: l.contV?.qtd ? String(l.contV.qtd).replace('.', ',') : '', contUn: l.contV?.un || 'g' }); }
    const pcCont = computed(() => (lerNumero(pc.contQtd) > 0 ? { qtd: lerNumero(pc.contQtd), un: pc.contUn } : null));
    const pcKg = computed(() => PR.porKg(lerNumero(pc.preco), pcCont.value));
    const pcSub = computed(() => { const q = lerNumero(pc.qtd), p = lerNumero(pc.preco); return pc.l && q > 0 && p > 0 ? q / pc.l.b.fator * p : null; });
    async function confirmarCompra() {
      const q = lerNumero(pc.qtd), p = lerNumero(pc.preco);
      if (!(q > 0)) return avisar('Quantidade inválida');
      if (!(p > 0)) return avisar('Informe o preço pago por ' + pc.l.b.base);
      const l = pc.l;
      const marca = pc.marca.trim();
      const conteudo = pcCont.value;
      if (q !== l.qtd || marca !== (l.marca || '') || JSON.stringify(conteudo) !== JSON.stringify(l.conteudo || null)) await S.editarEntrada(l.id, { qtd: q, marca, conteudo });
      const local = locais.value.atual || '';
      await PR.registrar({ itemId: l.itemId, nome: l.nome, unidade: l.unidade, qtd: q, valor: p, marca, local, conteudo });
      await HC.adicionarAoCarrinho({ entradaId: l.id, itemId: l.itemId || null, nome: l.nome, marca, qtd: q, unidade: l.unidade, base: l.b.base, fator: l.b.fator, valor: p, local, conteudo, categoriaId: l.catId || null, subId: l.subIdV || null });
      if (pc.padrao && marca && l.itemId) await db.itens.update(l.itemId, { marca, atualizadoEm: new Date().toISOString() });
      if (conteudo && l.itemId && !l.contItem) await db.itens.update(l.itemId, { conteudo, atualizadoEm: new Date().toISOString() }); // 1º conteúdo informado vira o padrão do item
      pc.aberto = false;
      await efetivar({ ...l, qtd: q });
    }
    async function efetivar(l) {
      const r = await S.comprar(l.id);
      if (r.precisaCadastro) Object.assign(perg, { aberto: true, l, categoriaId: l.categoriaId || '', unidade: l.unidade });
      else avisar(`${l.nome}: +${fmtNum(l.qtd)} ${l.unidade} no estoque`);
    }
    async function responder(sim) {
      if (sim && !perg.unidade.trim()) return avisar('Informe a unidade');
      await S.resolverManual(perg.l.id, sim, { categoriaId: perg.categoriaId || null, unidade: perg.unidade.trim() });
      avisar(sim ? `${perg.l.nome} cadastrado no estoque` : `${perg.l.nome} saiu da lista`);
      perg.aberto = false;
    }

    // Exportação em texto simples (WhatsApp)
    const texto = computed(() => 'Lista de compras – ' + new Date().toLocaleDateString('pt-BR') + '\n' +
      lista.value.map((l) => `- ${l.nome}: ${fmtNum(l.qtd)} ${l.unidade}`).join('\n'));
    async function compartilhar() {
      if (!lista.value.length) return avisar('A lista está vazia');
      if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
        try { await navigator.share({ text: texto.value }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      try { await navigator.clipboard.writeText(texto.value); avisar('Lista copiada. Cole no WhatsApp.'); }
      catch { avisar('Não foi possível copiar'); }
    }

    const hoje = hojeStr();
    // local da compra (topo da Lista) e carrinho aberto → Finalizar compra
    const locais = vivo(() => HC.lerLocais(), { lista: [], atual: '' });
    const carrinho = vivo(() => HC.aberta(), null);
    const loc = reactive({ novo: false, nome: '' });
    async function trocarLocal(v) { if (v === '__novo') { loc.novo = true; loc.nome = ''; return; } await HC.usarLocal(v); }
    async function salvarNovoLocal() { if (!loc.nome.trim()) return avisar('Informe o local'); await HC.usarLocal(loc.nome); loc.novo = false; }
    const fz = reactive({ aberto: false, local: '', data: '', itens: [], fin: sessionStorage.getItem('cmFin') !== '0' });
    function abrirFinalizar() { const c = carrinho.value; if (!c) return; Object.assign(fz, { aberto: true, local: c.local || locais.value.atual || '', data: c.data || hoje, itens: JSON.parse(JSON.stringify(c.itens || [])) }); }
    const fzTotal = computed(() => fz.itens.reduce((a, x) => a + (x.subtotal || 0), 0));
    async function finalizar() {
      if (!fz.itens.length) return avisar('Nenhum item na compra');
      await HC.finalizar(carrinho.value.id, { local: fz.local, data: fz.data, itens: fz.itens });
      fz.aberto = false; avisar('Compra salva no histórico · ' + PR.fmtR(fzTotal.value));
      sessionStorage.setItem('cmFin', fz.fin ? '1' : '0');
      if (fz.fin) { sessionStorage.setItem('finNovo', JSON.stringify({ tipo: 'desp', descricao: 'Mercado' + (fz.local ? ' · ' + fz.local : ''), catNome: 'Mercado', valor: Math.round(fzTotal.value * 100) / 100, data: fz.data })); location.hash = 'financas'; }
    }
    const gastoHoje = computed(() => Math.round(regs.value.filter((r) => !r.excluido && r.data === hoje).reduce((s, r) => s + (r.total || 0), 0) * 100) / 100);
    function lancarGasto() { sessionStorage.setItem('finNovo', JSON.stringify({ tipo: 'desp', descricao: 'Mercado', catNome: 'Mercado', ...(gastoHoje.value > 0 ? { valor: gastoHoje.value } : {}) })); location.hash = 'financas'; }

    // histórico de preços (gráfico, média, mínimo) + preço previsto
    const ph = reactive({ aberto: false, l: null, prev: '', marca: '', cat: '', locais: [] });
    function abrirHist(l) { Object.assign(ph, { aberto: true, l, prev: l.precoEst != null ? String(l.precoEst).replace('.', ',') : '', marca: l.marca || '', cat: (l.catId || '') + '|' + (l.subIdV || ''), locais: [...(l.locaisV || [])] }); }
    const phH = computed(() => ph.l ? hist(ph.l) : null);
    const grafico = computed(() => {
      const h = phH.value; if (!h) return null;
      const v = h.regs.map((r) => r.valor), lo = Math.min(...v), hi = Math.max(...v), sp = hi - lo || 1, W = 326, H = 110, pad = 10;
      const y = (x) => +(pad + (H - 2 * pad) * (1 - (x - lo) / sp)).toFixed(1);
      const pts = v.map((x, i) => ({ x: v.length === 1 ? W / 2 : +(i * W / (v.length - 1)).toFixed(1), y: y(x), tip: fd(h.regs[i].data) + ': ' + PR.fmtR(x) }));
      const linha = pts.map((p) => p.x + ',' + p.y).join(' ');
      return { pts, linha, area: `${pts[0].x},${H} ${linha} ${pts[pts.length - 1].x},${H}`, yMedia: y(h.media) };
    });
    const altLocal = (n) => { const i = ph.locais.indexOf(n); if (i >= 0) ph.locais.splice(i, 1); else ph.locais.push(n); };
    async function salvarPrev() {
      const p = ph.prev.trim() ? lerNumero(ph.prev) : null;
      if (p != null && !(p > 0)) return avisar('Preço inválido');
      const [c, sb] = (ph.cat || '|').split('|'), extra = { categoriaId: c || null, subId: sb || null, locais: [...ph.locais] };
      await S.editarEntrada(ph.l.id, { precoEst: p, marca: ph.marca.trim(), ...(ph.l.itemId ? {} : extra) });
      if (ph.l.itemId) await db.itens.update(ph.l.itemId, { ...extra, atualizadoEm: new Date().toISOString() }); // ligado ao estoque: categoria e locais valem para o item
      ph.aberto = false; avisar('Salvo');
    }
    async function apagarReg(r) { if (await confirmar({ titulo: 'Apagar preço', texto: 'Apagar este registro de preço?', ok: 'Apagar', perigo: true })) await PR.excluir(r.id); }
    const fd = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(2, 4);
    return { soLocal, alternarSoLocal, ocultosLocal, optCats, altLocal, UNIDADES, mudarUn, busca, pcKg, fmtCont: PR.fmtCont, porKg: PR.porKg, locais, carrinho, loc, trocarLocal, salvarNovoLocal, fz, abrirFinalizar, fzTotal, finalizar, corredores, compradosHoje, tops, campoNovo, focarNovo, corCat, emoCat, acabando, adicionarAcabando, linhas, total, novoBase, novoHist, pc, pcSub, confirmarCompra, gastoHoje, ph, abrirHist, phH, grafico, salvarPrev, apagarReg, fd, fmtR: PR.fmtR, lancarGasto, lista, cats, novo, adicionar, mudarQtd, remover, comprar, perg, responder, compartilhar, fmtNum, UNIDADES };
  },
  template: `
  <section class="pilha">
    <div class="cm-local">
      <span>📍 Onde estou</span>
      <select v-if="!loc.novo" :value="locais.atual" @change="trocarLocal($event.target.value)" aria-label="Local da compra"><option value="">— escolher —</option><option v-for="x in locais.lista" :key="x" :value="x">{{ x }}</option><option value="__novo">+ Novo local…</option></select>
      <template v-else><input v-model="loc.nome" placeholder="Ex.: Assaí, Feira, Farmácia" @keyup.enter="salvarNovoLocal"><button class="btn mini primario" @click="salvarNovoLocal">OK</button><button class="btn mini" @click="loc.novo=false">×</button></template>
      <button v-if="locais.atual && !loc.novo" class="cm-sololocal" :class="{ on: soLocal }" @click="alternarSoLocal" :title="'Mostrar só itens de ' + locais.atual">{{ soLocal ? '✓ só daqui' : 'só daqui' }}</button>
    </div>
    <p v-if="ocultosLocal" class="dica cm-ocultos">{{ ocultosLocal }} item(ns) de outros locais escondido(s).</p>
    <div class="cm-lbusca"><span>🔍</span><input v-model="busca" placeholder="Buscar na lista" aria-label="Buscar na lista"><button v-if="busca" class="btn-x" aria-label="Limpar busca" @click="busca=''">×</button></div>
    <p v-if="busca && !corredores.length" class="suave">Nada encontrado na lista.</p>
    <button v-if="carrinho && carrinho.itens && carrinho.itens.length" class="cm-finalizar" @click="abrirFinalizar">🧾 Finalizar compra · {{ carrinho.itens.length }} item(ns) · <b>{{ fmtR(carrinho.total) }}</b></button>
    <form class="linha-form" @submit.prevent="adicionar">
      <input ref="campoNovo" v-model="novo.nome" placeholder="Adicionar item" aria-label="Nome do item" class="cresce">
      <input v-model="novo.qtd" inputmode="decimal" aria-label="Quantidade" class="curto">
      <span class="curto-un"><SeletorUnidade v-model="novo.unidade"></SeletorUnidade></span>
      <input v-model="novo.marca" placeholder="Marca (opcional)" aria-label="Marca" class="cm-marca-in">
      <select v-model="novo.cat" class="cm-cat-in" aria-label="Categoria"><option value="">Categoria (opcional)</option><template v-for="o in optCats" :key="o.t.id"><option :value="o.t.id + '|'">{{ emoCat(o.t) }} {{ o.t.nome }}</option><option v-for="sb in o.subs" :key="sb.id" :value="o.t.id + '|' + sb.id">&nbsp;&nbsp;&nbsp;› {{ sb.nome }}</option></template></select>
      <input v-model="novo.preco" inputmode="decimal" :placeholder="'Preço R$/' + novoBase + (novoHist ? ' (último ' : ' (opcional)') + (novoHist ? '' + novoHist.ult.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ')' : '')" :aria-label="'Preço previsto por ' + novoBase" class="cresce">
      <button class="btn primario" type="submit">Adicionar</button>
    </form>

    <div v-if="acabando.length" class="caixa pilha acabando">
      <span class="rotulo">Vão acabar em breve</span>
      <div v-for="i in acabando" :key="i.id" class="entre"><span>{{ i.nome }} <small class="suave">· {{ i.txt }}</small></span><button class="btn mini" @click="adicionarAcabando(i)">+ Lista</button></div>
    </div>
    <div v-if="linhas.length" class="cm-tot"><span>{{ linhas.length }} {{ linhas.length === 1 ? 'item' : 'itens' }} · total estimado<small v-if="total.sem"> ({{ total.sem }} sem preço)</small></span><b class="num">{{ fmtR(total.v) }}</b></div>
    <p v-if="!lista.length" class="vazio">Lista vazia. Itens zerados no estoque entram sozinhos; use o campo acima para acrescentar.</p>
    <div v-for="g in corredores" :key="g.c.id" class="cm-grupo">
      <h2 class="cm-gcab"><i class="cm-pt" :style="{ background: g.cor }"></i>{{ emoCat(g.c) }} {{ g.c.nome }}<small>{{ g.itens.length }} · {{ g.sub ? fmtR(g.sub) : 'sem preço' }}</small></h2>
      <div v-for="l in g.itens" :key="l.id" class="linha cm-li">
        <button class="check" @click="comprar(l)" :aria-label="'Marcar ' + l.nome + ' como comprado'"></button>
        <button class="linha-info" @click="abrirHist(l)" :aria-label="'Preços de ' + l.nome">
          <strong>{{ l.nome }}<small v-if="l.marcaV" class="cm-marca">· {{ l.marcaV }}</small><small v-if="l.contV" class="cm-marca">· {{ fmtCont(l.contV) }}</small><small v-if="l.melhor" class="cm-melhor">💡 {{ l.melhor.marca }} {{ l.melhor.txt }}</small><small v-if="l.subNome" class="cm-subtag">{{ l.subNome }}</small></strong>
          <span class="suave preco-linha"><template v-if="l.preco != null"><b class="num">{{ fmtR(l.preco) }}/{{ l.b.base }}</b>{{ l.precoEst != null ? ' previsto' : '' }}<template v-if="l.sub != null"> · <b class="num">{{ fmtR(l.sub) }}</b></template><template v-if="l.h"> · mín {{ fmtR(l.h.min) }}</template></template><template v-else>{{ l.itemId ? 'do estoque' : 'manual' }} · sem preço</template></span>
        </button>
        <input class="qtd" :value="fmtNum(l.qtd)" inputmode="decimal" :aria-label="'Quantidade de ' + l.nome" @change="mudarQtd(l, $event.target.value)">
        <select class="un-sel" :value="l.unidade" @change="mudarUn(l, $event.target.value)" :aria-label="'Unidade de ' + l.nome"><option v-for="u in [...new Set([...UNIDADES, l.unidade])]" :key="u" :value="u">{{ u }}</option></select>
        <button class="btn-x" @click="remover(l)" :aria-label="'Remover ' + l.nome">×</button>
      </div>
    </div>
    <div v-if="compradosHoje.length" class="cm-grupo cm-comprados">
      <h2 class="cm-gcab">✓ Comprados hoje<small>{{ compradosHoje.length }}</small></h2>
      <div v-for="l in compradosHoje" :key="l.id" class="cm-comp"><s>{{ l.nome }}</s><small class="suave">{{ fmtNum(l.qtd) }} {{ l.unidade }}</small></div>
    </div>
    <button class="fab cm-fab" aria-label="Adicionar à lista" @click="focarNovo">+</button>
    <Modal v-if="fz.aberto" titulo="🧾 Finalizar compra" @fechar="fz.aberto=false">
      <div class="grade-2"><label class="campo">Local <input v-model="fz.local" list="cm-locais" placeholder="Ex.: Assaí"></label><label class="campo">Data <input type="date" v-model="fz.data"></label></div>
      <datalist id="cm-locais"><option v-for="x in locais.lista" :key="x" :value="x"></option></datalist>
      <div class="cm-fz-lista">
        <div v-for="(x, i) in fz.itens" :key="i" class="cm-fz-it"><span class="cresce"><b>{{ x.nome }}</b><small class="suave">{{ x.marca ? x.marca + ' · ' : '' }}{{ fmtNum(x.qtd) }} {{ x.unidade }} · {{ fmtR(x.valor) }}/{{ x.base }}</small></span><b class="num">{{ fmtR(x.subtotal) }}</b><button class="btn-x" aria-label="Tirar da compra" @click="fz.itens.splice(i, 1)">×</button></div>
      </div>
      <div class="cm-fz-tot"><span>Total</span><b class="num">{{ fmtR(fzTotal) }}</b></div>
      <label class="cm-chk"><input type="checkbox" v-model="fz.fin"> Lançar em Finanças (abre o lançamento preenchido para você confirmar)</label>
      <div class="acoes"><button class="btn" @click="fz.aberto=false">Continuar comprando</button><span class="espaco"></span><button class="btn primario" @click="finalizar">Finalizar</button></div>
    </Modal>

    <button class="btn primario largo" @click="compartilhar">Compartilhar no WhatsApp</button>
    <button class="btn largo" @click="lancarGasto">Lançar gasto da compra em Finanças{{ gastoHoje > 0 ? ' (' + fmtR(gastoHoje) + ' hoje)' : '' }}</button>

    <Modal v-if="pc.aberto" :titulo="'Comprei: ' + pc.l.nome" @fechar="pc.aberto=false">
      <div class="grade-2">
        <label class="campo">Quantidade ({{ pc.l.unidade }}) <input v-model="pc.qtd" inputmode="decimal"></label>
        <label class="campo">Preço por {{ pc.l.b.base }} (R$) <input v-model="pc.preco" inputmode="decimal" autofocus></label>
      </div>
      <div class="grade-2"><label class="campo">Marca <small class="suave">(opcional)</small> <input v-model="pc.marca" placeholder="Ex.: Itambé"></label>
      <label class="campo">Conteúdo de 1 {{ pc.l.unidade }} <small class="suave">(opcional)</small><span class="cm-cont"><input v-model="pc.contQtd" inputmode="decimal" placeholder="Ex.: 170"><select v-model="pc.contUn"><option v-for="u in ['g','kg','ml','L']" :key="u" :value="u">{{ u }}</option></select></span></label></div>
      <p v-if="pcKg" class="cm-kg">≈ <b>{{ fmtR(pcKg.v) }}</b> por {{ pcKg.base }}</p>
      <label v-if="pc.l.itemId && pc.marca.trim() && pc.marca.trim() !== pc.l.marcaItem" class="cm-chk"><input type="checkbox" v-model="pc.padrao"> Usar como marca preferida do item no estoque</label>
      <p class="dica">Preço sempre por unidade cheia (1 {{ pc.l.b.base }}).<template v-if="pc.l.h"> Último: {{ fmtR(pc.l.h.ult) }} · média {{ fmtR(pc.l.h.media) }} · mín {{ fmtR(pc.l.h.min) }}</template></p>
      <p v-if="pcSub != null" class="suave">Subtotal: <b class="num">{{ fmtR(pcSub) }}</b></p>
      <div class="acoes"><button class="btn" @click="pc.aberto=false">Cancelar</button><button class="btn primario" @click="confirmarCompra">Confirmar</button></div>
    </Modal>

    <Modal v-if="ph.aberto" :titulo="ph.l.nome" @fechar="ph.aberto=false">
      <template v-if="phH">
        <div class="on-stats"><div><span>Último</span><b class="num">{{ fmtR(phH.ult) }}</b></div><div><span>Média</span><b class="num">{{ fmtR(phH.media) }}</b></div><div><span>Mínimo</span><b class="num">{{ fmtR(phH.min) }}</b></div></div>
        <p class="dica">Valores por 1 {{ phH.base }}. Linha tracejada = média.</p>
        <div v-if="phH.marcas.length > 1 || (phH.marcas[0] && phH.marcas[0].marca !== '—')" class="cm-marcas"><div class="cm-marcas-cab">Por marca <small>{{ phH.marcas.some(m => m.kg) ? '(por kg/L · por unidade)' : '(média · mínimo)' }}</small></div><div v-for="(m, i) in phH.marcas" :key="m.marca" class="cm-marcas-l"><span>{{ i === 0 && phH.marcas.length > 1 ? '🏷️ ' : '' }}{{ m.marca === '—' ? 'sem marca' : m.marca }} <small class="suave">{{ m.n }}x</small></span><b class="num">{{ m.kg ? fmtR(m.kg.v) + '/' + m.kg.base : fmtR(m.media) }}</b><small class="num suave">{{ m.kg ? fmtR(m.media) + '/un' : fmtR(m.min) }}</small></div></div>
        <svg v-if="grafico" viewBox="0 0 326 110" class="on-big"><line x1="0" :y1="grafico.yMedia" x2="326" :y2="grafico.yMedia" class="alvo"/><polygon :points="grafico.area" class="ar"/><polyline :points="grafico.linha" class="ln"/><circle v-for="(p,i) in grafico.pts" :key="i" :cx="p.x" :cy="p.y" r="3" class="pt"/><circle v-for="(p,i) in grafico.pts" :key="'h'+i" :cx="p.x" :cy="p.y" r="12" class="hit" :data-tip="p.tip"/></svg>
        <div class="on-regs"><div v-for="r in phH.regs.slice().reverse()" :key="r.id"><span class="suave">{{ fd(r.data) }} · {{ fmtNum(r.qtdBase) }} {{ r.unidadeBase }}{{ r.marca ? ' · ' + r.marca : '' }}{{ r.conteudo ? ' · ' + fmtCont(r.conteudo) + ' (' + fmtR(porKg(r.valor, r.conteudo).v) + '/' + porKg(r.valor, r.conteudo).base + ')' : '' }}</span><b class="num">{{ fmtR(r.valor) }}</b><button class="btn-x" aria-label="Apagar registro" @click="apagarReg(r)">×</button></div></div>
      </template>
      <p v-else class="suave">Ainda sem compras registradas. O preço entra no histórico quando você marca o item como comprado.</p>
      <label class="campo">Preço previsto para esta compra (por {{ ph.l.b.base }}) <input v-model="ph.prev" inputmode="decimal" placeholder="opcional"></label>
      <label class="campo">Marca desta compra <input v-model="ph.marca" :placeholder="ph.l.marcaItem ? 'preferida: ' + ph.l.marcaItem : 'opcional'"></label>
      <label class="campo">Categoria{{ ph.l.itemId ? ' (vale para o item do estoque)' : '' }} <select v-model="ph.cat"><option value="|">Sem categoria</option><template v-for="o in optCats" :key="o.t.id"><option :value="o.t.id + '|'">{{ emoCat(o.t) }} {{ o.t.nome }}</option><option v-for="sb in o.subs" :key="sb.id" :value="o.t.id + '|' + sb.id">&nbsp;&nbsp;&nbsp;› {{ sb.nome }}</option></template></select></label>
      <div v-if="locais.lista.length" class="campo"><span>Onde comprar <small class="suave">(vazio = qualquer lugar)</small></span><div class="cm-locchips"><button v-for="n in locais.lista" :key="n" type="button" :class="{ on: ph.locais.includes(n) }" @click="altLocal(n)">{{ n }}</button></div></div>
      <div class="acoes"><button class="btn" @click="ph.aberto=false">Fechar</button><button class="btn primario" @click="salvarPrev">Salvar</button></div>
    </Modal>

    <Modal v-if="perg.aberto" :titulo="'“' + perg.l.nome + '” não está no estoque'" @fechar="perg.aberto=false">
      <p class="suave">Quer cadastrar no estoque com {{ fmtNum(perg.l.qtd) }}?</p>
      <div class="grade-2">
        <label class="campo">Categoria
          <select v-model="perg.categoriaId">
            <option value="">Sem categoria</option>
            <option v-for="c in tops" :key="c.id" :value="c.id">{{ emoCat(c) }} {{ c.nome }}</option>
          </select>
        </label>
        <label class="campo">Unidade <SeletorUnidade v-model="perg.unidade"></SeletorUnidade></label>
      </div>
      <div class="acoes">
        <button class="btn" @click="responder(false)">Não, só tirar da lista</button>
        <button class="btn primario" @click="responder(true)">Cadastrar</button>
      </div>
    </Modal>
  </section>`
};
