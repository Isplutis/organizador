// Viagens (Fase 8 · "Rumo ao mar"): Mapa (globo) | Viagens (roteiro, mala, orçamento, SOS) | Calendário.
// Dados claros (o SOS abre sem senha). Dias de viagem pausam a Rotina e o jogo pela tabela antiga `viagens`.
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, lerNumero } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as V from '../servicos/viagens-servico.js';
import * as F from '../servicos/fin-servico.js';
import * as P from '../servicos/pessoal-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';
import Globo, { carregarMapa } from './viagens-globo.js';

const fd = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');
const fdl = (s) => (s ? new Date(s + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '') : '');
const fdia = (s) => new Date(s + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export default {
  components: { Modal, Globo },
  setup() {
    const hoje = hojeStr();
    const paises = vivo(() => db.vPaises.toArray(), []), viagensDb = vivo(() => db.vViagens.toArray(), []);
    const viagens = computed(() => viagensDb.value.filter((v) => !v.excluido).sort((a, b) => (a.feita - b.feita) || (a.inicio || '9').localeCompare(b.inicio || '9')));
    const status = computed(() => V.mapaStatus(paises.value, viagens.value, hoje));
    const nomes = ref({}); carregarMapa().then((g) => { nomes.value = g.nomes; }).catch(() => {});
    const totalPaises = computed(() => Object.keys(nomes.value).length || 177);
    const nums = computed(() => { const v = Object.values(status.value); const fui = v.filter((s) => s === 'fui').length; return { quero: v.filter((s) => s === 'quero').length, marcadas: viagens.value.filter((x) => !x.feita && (x.fim || x.inicio || hoje) >= hoje).length, fui, pct: (fui / totalPaises.value * 100).toFixed(1).replace('.', ',') }; });
    const aba = ref(sessionStorage.getItem('vgAba') || 'mapa');
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('vgAba', k); aberta.value = null; window.scrollTo(0, 0); };

    // ---------- mapa ----------
    const globo = ref(null), sel = ref(null);
    const selInfo = computed(() => {
      if (!sel.value) return null; const st = status.value[sel.value.id], p = paises.value.find((x) => x.id === sel.value.id && !x.excluido);
      const vs = viagens.value.filter((v) => (v.paises || []).includes(sel.value.id));
      return { st, nota: p?.nota || '', desde: p?.desde || '', guardado: p?.status, viagens: vs };
    });
    async function marcar(st) {
      const s = sel.value; if (!s) return;
      const atual = selInfo.value.guardado;
      if (st === 'plan' && !selInfo.value.viagens.length) { avisar('Para "planejada", crie uma viagem com este país (ou use "quero ir").'); }
      await V.marcarPais(s.id, s.nome, atual === st ? null : st);
      if (st === 'fui' && atual !== 'fui') avisar('Mais um país no mapa do batedor 🗺');
    }
    const nota = reactive({ aberto: false, txt: '', desde: '' });
    const abrirNota = () => Object.assign(nota, { aberto: true, txt: selInfo.value?.nota || '', desde: selInfo.value?.desde || '' });
    async function salvarNota() { const s = sel.value, g = selInfo.value.guardado; await V.marcarPais(s.id, s.nome, g || 'quero', { nota: nota.txt.trim(), desde: g === 'fui' ? nota.desde || undefined : undefined }); nota.aberto = false; }
    const marcados = computed(() => Object.keys(status.value).sort((a, b) => (nomes.value[a] || a).localeCompare(nomes.value[b] || b, 'pt-BR')));
    let iMarc = -1;
    function passo(n) { const L = marcados.value; if (!L.length) return avisar('Toque num país para marcar'); iMarc = (iMarc + n + L.length) % L.length; const id = L[iMarc]; sel.value = { id, nome: nomes.value[id] || id }; globo.value?.irPara(id); }
    function escolher(p) { sel.value = p; }
    const listaSt = computed(() => Object.entries(V.STATUS).map(([k, s]) => ({ k, ...s, itens: marcados.value.filter((id) => status.value[id] === k).map((id) => ({ id, nome: nomes.value[id] || id })) })));
    function verNoGlobo(p) { sel.value = p; globo.value?.irPara(p.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }

    // ---------- viagens ----------
    const aberta = ref(null), sub = ref('roteiro');
    const v = computed(() => viagens.value.find((x) => x.id === aberta.value) || null);
    const abrir = (x) => { aberta.value = x.id; sub.value = sessionStorage.getItem('vgSub') || 'roteiro'; window.scrollTo(0, 0); };
    const irSub = (k) => { sub.value = k; sessionStorage.setItem('vgSub', k); };
    const cd = (x) => V.contagem(x, hoje);
    const nomesPaises = (x) => (x.paises || []).map((id) => nomes.value[id] || id).join(', ');
    // formulário
    const f = reactive({ aberto: false, d: null, busca: '' });
    function novaViagem(paisId) { const d = V.novaViagem(); if (paisId) d.paises = [paisId]; Object.assign(f, { aberto: true, d, busca: '' }); }
    const editar = (x) => Object.assign(f, { aberto: true, d: JSON.parse(JSON.stringify(x)), busca: '' });
    const sugestoes = computed(() => { const b = f.busca.trim().toLowerCase(); if (b.length < 2) return []; return Object.entries(nomes.value).filter(([id, n]) => n.toLowerCase().includes(b) && !f.d.paises.includes(id)).slice(0, 6).map(([id, n]) => ({ id, n })); });
    const addPais = (id) => { f.d.paises.push(id); f.busca = ''; };
    async function salvar() {
      const d = f.d; if (!d.nome.trim()) return avisar('Dê um nome para a viagem');
      if (d.inicio && d.fim && d.fim < d.inicio) return avisar('A volta deve ser depois da ida');
      d.nome = d.nome.trim(); d.orcamento.total = lerNumero(String(d.orcamento.total || 0)) || 0;
      const r = await V.salvarViagem(d); f.aberto = false; avisar(r.avisoPausa || 'Viagem salva'); if (!aberta.value && aba.value === 'viagens') aberta.value = r.id;
    }
    async function excluir() {
      if (!(await confirmar({ titulo: 'Excluir viagem', texto: `Excluir “${f.d.nome}”? Roteiro, mala e SOS dela somem. Os países marcados no globo continuam.`, ok: 'Excluir', perigo: true }))) return;
      await V.excluirViagem(f.d); f.aberto = false; aberta.value = null;
    }
    async function voltei() {
      if (!(await confirmar({ titulo: 'Voltei da viagem', texto: 'Marcar a viagem como feita? Os países dela viram "já fui" no globo.', ok: 'Voltei' }))) return;
      await V.concluirViagem(v.value, nomes.value); avisar('Bem-vindo de volta ao Refúgio');
    }
    // roteiro
    const rot = reactive({ dia: null, txt: '' });
    const abrirDia = (d) => Object.assign(rot, { dia: d, txt: v.value.roteiro?.[d] || '' });
    async function salvarDia() { await V.salvarCampo(v.value.id, { roteiro: { ...(v.value.roteiro || {}), [rot.dia]: rot.txt.trim() } }); rot.dia = null; }
    // mala
    const malaN = computed(() => { const m = v.value?.mala || []; return { ok: m.filter((x) => x.ok).length, t: m.length }; });
    const novoItem = ref('');
    async function addItem() { const t = novoItem.value.trim(); if (!t) return; await V.salvarCampo(v.value.id, { mala: [...(v.value.mala || []), { t, ok: false }], malaPronta: null }); novoItem.value = ''; }
    async function tirarItem(i) { const mala = (v.value.mala || []).filter((_, k) => k !== i); await V.salvarCampo(v.value.id, { mala }); }
    async function alternarMala(i) { const antes = v.value.malaPronta; await V.marcarMala(v.value, i, !v.value.mala[i].ok); if (!antes && malaN.value.ok + 1 === malaN.value.t && !v.value.mala[i].ok && v.value.inicio > hoje) avisar('Mala pronta antes da partida 🎒 +XP de Disciplina'); }
    // orçamento (caixinha só com Finanças aberta)
    const finAberta = F.desbloqueadoRecente();
    const finRaw = vivo(async () => (finAberta ? { contas: await db.fContas.toArray(), cartoes: await db.fCartoes.toArray(), categorias: await db.fCategorias.toArray(), caixinhas: await db.fCaixinhas.toArray(), fixas: await db.fFixas.toArray(), lancs: await db.fLanc.toArray(), inicio: await db.meta.get('finInicio') } : null), null);
    const caixas = computed(() => { const r = finRaw.value; if (!r) return null; try { const fin = F.criarFin({ ...r, cotacao: 5.3, hoje, inicio: r.inicio?.data || '' }, 'tudo'); return fin.metas.map((x) => ({ id: x.id, nome: x.nome, saldo: x.saldo })); } catch { return null; } });
    const orc = computed(() => { if (!v.value) return null; const cx = caixas.value?.find((c) => c.id === v.value.orcamento?.caixinhaId); return { ...V.orcamento(v.value, cx ? cx.saldo : null, hoje), cx }; });
    const og = reactive({ aberto: false, total: '', caixinhaId: '' });
    const abrirOrc = () => Object.assign(og, { aberto: true, total: v.value.orcamento?.total || '', caixinhaId: v.value.orcamento?.caixinhaId || '' });
    async function salvarOrc() { await V.salvarCampo(v.value.id, { orcamento: { ...(v.value.orcamento || {}), total: lerNumero(String(og.total || 0)) || 0, caixinhaId: og.caixinhaId } }); og.aberto = false; }
    const gasto = reactive({ aberto: false, desc: '', valor: '', data: hoje });
    const novoGasto = () => Object.assign(gasto, { aberto: true, desc: '', valor: '', data: hoje });
    async function salvarGasto() { const valor = lerNumero(String(gasto.valor)); if (!gasto.desc.trim() || !(valor > 0)) return avisar('Informe o que foi e o valor'); await V.salvarCampo(v.value.id, { orcamento: { ...(v.value.orcamento || {}), gastos: [...(v.value.orcamento?.gastos || []), { desc: gasto.desc.trim(), valor, data: gasto.data }] } }); gasto.aberto = false; }
    async function tirarGasto(i) { await V.salvarCampo(v.value.id, { orcamento: { ...v.value.orcamento, gastos: v.value.orcamento.gastos.filter((_, k) => k !== i) } }); }
    // Juramento: a viagem vira meta de longo prazo ligada à caixinha
    const jur = reactive({ aberto: false, nome: '' });
    const pMetas = vivo(() => db.pMetas.toArray(), []);
    const metaJur = computed(() => (aberta.value ? pMetas.value.find((m) => !m.excluido && m.viagemId === aberta.value) || null : null));
    function abrirJur() { Object.assign(jur, { aberto: true, nome: v.value.comLavinia ? 'Ver o mar com a Lavinia' : 'Viagem: ' + v.value.nome }); }
    async function criarJur() {
      const x = v.value, total = +x.orcamento?.total || 0;
      if (!jur.nome.trim()) return avisar('Dê um nome ao Juramento');
      if (!(total > 0)) return avisar('Defina o orçamento total primeiro');
      const fim = x.inicio && x.inicio > hoje ? somaDias(x.inicio, -1) : somaDias(hoje, 120);
      const cx = x.orcamento?.caixinhaId;
      const id = await P.salvarMeta(cx ? { nome: jur.nome, tipo: 'auto', fonte: 'caixinha', caixinhaId: cx, alvo: total, periodo: 'custom', inicio: hoje, fim } : { nome: jur.nome, tipo: 'manual', unidade: 'R$', alvo: total, periodo: 'custom', inicio: hoje, fim });
      await db.pMetas.update(id, { viagemId: x.id });
      jur.aberto = false; avisar(P.prazoDe({ inicio: hoje, fim }) === 'longo' ? 'Juramento feito diante da fogueira 🔥' : 'Meta criada (vira Juramento quando faltam 4 meses ou mais; agora é ' + P.PRAZOS[P.prazoDe({ inicio: hoje, fim })].nome + ')');
    }
    // SOS
    const sos = reactive({ aberto: false });
    const abrirSos = () => Object.assign(sos, { aberto: true, ...JSON.parse(JSON.stringify(v.value.sos || {})) });
    async function salvarSos() { const { aberto, ...dados } = sos; await V.salvarCampo(v.value.id, { sos: dados }); sos.aberto = false; }
    const tel = (t) => 'tel:' + String(t || '').replace(/[^\d+]/g, '');

    // ---------- calendário ----------
    const ano = ref(+(viagens.value.find((x) => x.inicio >= hoje)?.inicio || hoje).slice(0, 4));
    const diasViagem = computed(() => { const m = {}; for (const x of viagens.value) for (const d of V.diasDe(x)) m[d] = x.feita || x.fim < hoje ? 'f' : 'v'; return m; });
    const meses = computed(() => MESES.map((n, i) => {
      const a = ano.value, pri = new Date(a, i, 1).getDay(), ult = new Date(a, i + 1, 0).getDate(), cel = [];
      for (let k = 0; k < pri; k++) cel.push({ k: 'x' + k, c: 'x' });
      for (let d = 1; d <= ult; d++) { const s = `${a}-${String(i + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; cel.push({ k: s, c: diasViagem.value[s] || (s === hoje ? 'h' : ''), s }); }
      return { n, cel, tem: cel.some((c) => c.c === 'v' || c.c === 'f') };
    }));
    const doAno = computed(() => viagens.value.filter((x) => x.inicio && (x.inicio.startsWith(ano.value) || (x.fim || '').startsWith(ano.value))));

    const fab = () => (aba.value === 'mapa' && sel.value ? novaViagem(sel.value.id) : novaViagem());
    return { hoje, aba, irAba, nums, status, globo, sel, selInfo, escolher, marcar, nota, abrirNota, salvarNota, passo, listaSt, verNoGlobo, STATUS: V.STATUS,
      viagens, aberta, v, abrir, sub, irSub, cd, nomesPaises, f, novaViagem, editar, sugestoes, addPais, salvar, excluir, voltei, nomes,
      rot, abrirDia, salvarDia, diasDe: V.diasDe, malaN, novoItem, addItem, tirarItem, alternarMala,
      finAberta, caixas, orc, og, abrirOrc, salvarOrc, gasto, novoGasto, salvarGasto, tirarGasto, jur, metaJur, abrirJur, criarJur, sos, abrirSos, salvarSos, tel,
      ano, meses, doAno, fab, fd, fdl, fdia, fmtR: F.fmtR };
  },
  template: `
  <section class="pilha vg">
    <nav class="vg-abas" role="tablist" aria-label="Seções de Viagens"><button v-for="[k, n] in [['mapa','Mapa'],['viagens','Viagens'],['cal','Calendário']]" :key="k" role="tab" :aria-selected="String(aba===k)" @click="irAba(k)">{{ n }}</button></nav>
    <div v-if="!aberta" class="vg-nums"><div><small>Quero ir</small><b>{{ nums.quero }}</b></div><div><small>Viagens marcadas</small><b>{{ nums.marcadas }}</b></div><div><small>Países visitados</small><b>{{ nums.fui }}</b></div><div><small>Do mundo</small><b>{{ nums.pct }}%</b></div></div>

    <!-- MAPA -->
    <template v-if="aba==='mapa'">
      <div class="vg-card">
        <span class="vg-et">● Globo do batedor</span>
        <Globo ref="globo" :status="status" :sel="sel && sel.id" @sel="escolher"></Globo>
        <div class="vg-leg"><span v-for="(s, k) in STATUS" :key="k"><i :style="{ background: s.cor }"></i>{{ s.n }}</span></div>
        <div class="vg-ctrl"><button class="btn" aria-label="País marcado anterior" @click="passo(-1)">‹</button><span class="suave pequeno">países marcados</span><button class="btn" aria-label="Próximo país marcado" @click="passo(1)">›</button></div>
      </div>
      <div class="vg-card">
        <span class="vg-et">País selecionado</span>
        <template v-if="sel">
          <h2 class="vg-h2">{{ sel.nome }}</h2>
          <small class="suave">{{ selInfo.st ? STATUS[selInfo.st].n : 'Ainda não marcado. Escolha abaixo.' }}{{ selInfo.st==='fui' && selInfo.desde ? ' · desde ' + fdl(selInfo.desde) : '' }}{{ selInfo.nota ? ' · ' + selInfo.nota : '' }}</small>
          <div class="vg-st"><button v-for="(s, k) in STATUS" :key="k" :style="{ '--c': s.cor }" :aria-pressed="String(selInfo.guardado===k || (k==='plan' && selInfo.st==='plan' && !selInfo.guardado))" @click="marcar(k)">{{ s.n }}</button></div>
          <div class="vg-acoes"><button v-if="selInfo.st" class="lua-link vg-link" @click="abrirNota">{{ selInfo.nota ? 'editar nota' : '+ nota' }}</button><button class="lua-link vg-link" @click="novaViagem(sel.id)">+ planejar viagem para cá</button></div>
          <button v-for="x in selInfo.viagens" :key="x.id" class="vg-linha" @click="irAba('viagens'); abrir(x)"><span>✈ {{ x.nome }}</span><small>{{ cd(x).txt }}</small></button>
        </template>
        <small v-else class="suave">Arraste o globo para girar e toque num país. Os países marcados ficam coloridos.</small>
      </div>
      <div v-for="g in listaSt" :key="g.k" v-show="g.itens.length" class="vg-card">
        <span class="vg-et" :style="{ color: g.cor }">{{ g.n }} · {{ g.itens.length }}</span>
        <div class="vg-chips"><button v-for="p in g.itens" :key="p.id" :style="{ '--c': g.cor }" @click="verNoGlobo(p)">{{ p.nome }}</button></div>
      </div>
    </template>

    <!-- VIAGENS: lista -->
    <template v-else-if="aba==='viagens' && !aberta">
      <div v-if="!viagens.length" class="vg-card vg-vazio"><span>🧭</span><b>Nenhuma viagem ainda</b><small class="suave">Crie a primeira: roteiro dia a dia, mala, orçamento ligado à caixinha e o cartão SOS.</small><button class="btn primario" @click="novaViagem()">+ Nova viagem</button></div>
      <button v-for="x in viagens" :key="x.id" class="vg-viagem" :class="cd(x).fase" @click="abrir(x)">
        <span class="vg-cd"><b class="num">{{ cd(x).n != null && cd(x).n > 0 ? cd(x).n : cd(x).fase==='agora' ? '✈' : cd(x).fase==='feita' ? '✓' : '—' }}</b><small>{{ cd(x).n > 0 ? (cd(x).n === 1 ? 'dia' : 'dias') : cd(x).fase==='agora' ? 'agora' : cd(x).fase==='feita' ? 'feita' : 'sem data' }}</small></span>
        <span class="vg-vt"><b>{{ x.nome }}</b><small>{{ [x.destino || nomesPaises(x), x.inicio ? fd(x.inicio) + (x.fim ? ' a ' + fd(x.fim) + '/' + x.fim.slice(2, 4) : '') : ''].filter(Boolean).join(' · ') }}</small><small v-if="x.malaPronta" class="vg-ok">🎒 mala pronta</small></span>
        <span class="lua-s">›</span>
      </button>
    </template>

    <!-- VIAGENS: detalhe -->
    <template v-else-if="aba==='viagens' && v">
      <button class="btn-voltar" @click="aberta=null">‹ Viagens</button>
      <div class="vg-card vg-cab">
        <span class="vg-et">{{ cd(v).txt }}{{ v.comLavinia ? ' · com a Lavinia' : '' }}</span>
        <h2 class="vg-h2">{{ v.nome }}</h2>
        <small class="suave">{{ [v.destino, nomesPaises(v)].filter(Boolean).join(' · ') }}</small>
        <small class="suave">{{ v.inicio ? fdl(v.inicio) + (v.fim ? ' → ' + fdl(v.fim) : '') : 'sem data' }}{{ v.pausar && v.inicio ? ' · o jogo pausa nesses dias' : '' }}</small>
        <div class="vg-acoes"><button class="lua-link vg-link" @click="editar(v)">editar</button><button v-if="!v.feita && v.inicio && v.inicio <= hoje" class="btn primario" @click="voltei">Voltei</button></div>
      </div>
      <div class="vg-sub"><button v-for="[k, n] in [['roteiro','Roteiro'],['mala','Mala ' + malaN.ok + '/' + malaN.t],['orc','Orçamento'],['sos','SOS']]" :key="k" :aria-pressed="String(sub===k)" @click="irSub(k)">{{ n }}</button></div>

      <div v-if="sub==='roteiro'" class="vg-card">
        <span class="vg-et">Roteiro dia a dia</span>
        <p v-if="!v.inicio || !v.fim" class="suave pequeno">Defina ida e volta (em editar) para montar o roteiro.</p>
        <button v-for="(d, i) in diasDe(v)" :key="d" class="vg-dia" :class="{ hoje: d===hoje }" @click="abrirDia(d)"><span class="vg-dia-n"><b class="num">{{ i + 1 }}</b><small>{{ fdia(d) }}</small></span><span class="vg-dia-t">{{ (v.roteiro && v.roteiro[d]) || '+ planejar o dia' }}</span></button>
      </div>

      <div v-else-if="sub==='mala'" class="vg-card">
        <span class="vg-et">Mala · {{ malaN.ok }}/{{ malaN.t }}</span>
        <span class="vg-bar"><i :style="{ width: (malaN.t ? malaN.ok / malaN.t * 100 : 0) + '%' }"></i></span>
        <p v-if="v.malaPronta" class="vg-ok pequeno">🎒 Mala pronta em {{ fdl(v.malaPronta) }}{{ v.inicio && v.malaPronta <= v.inicio ? ' · antes da partida (+XP)' : '' }}</p>
        <div v-for="(m, i) in v.mala" :key="i" class="vg-chk" :class="{ ok: m.ok }"><button class="vg-chk-b" :aria-pressed="String(m.ok)" :aria-label="(m.ok ? 'Desmarcar ' : 'Marcar ') + m.t" @click="alternarMala(i)">{{ m.ok ? '✓' : '' }}</button><span>{{ m.t }}</span><button class="vg-x" :aria-label="'Tirar ' + m.t" @click="tirarItem(i)">×</button></div>
        <form class="vg-add" @submit.prevent="addItem"><input v-model="novoItem" placeholder="+ item (ex.: adaptador tipo L)" aria-label="Novo item da mala"><button class="btn">Pôr</button></form>
      </div>

      <div v-else-if="sub==='orc'" class="pilha">
        <div class="vg-card">
          <div class="vg-tl"><span class="vg-et">Orçamento</span><button class="lua-link vg-link" @click="abrirOrc">ajustar</button></div>
          <template v-if="orc.total">
            <div class="vg-orc"><div><small>Total</small><b>{{ fmtR(orc.total, 0) }}</b></div><div><small>Guardado</small><b>{{ orc.guardado == null ? '—' : fmtR(orc.guardado, 0) }}</b></div><div><small>Falta por mês</small><b>{{ orc.guardado == null ? '—' : fmtR(orc.porMes, 0) }}</b></div></div>
            <span class="vg-bar"><i :style="{ width: orc.pct + '%' }"></i></span>
            <small class="suave">{{ orc.cx ? 'Caixinha “' + orc.cx.nome + '” · ' + orc.pct + '% · ' + orc.meses + ' mês(es) até a partida' : v.orcamento && v.orcamento.caixinhaId && !finAberta ? 'Abra Finanças (senha) para ver o saldo da caixinha.' : 'Ligue uma caixinha de Finanças para o guardado contar sozinho.' }}</small>
          </template>
          <small v-else class="suave">Defina quanto a viagem custa e, se quiser, a caixinha de Finanças que guarda o dinheiro.</small>
          <div v-if="metaJur" class="vg-jur">🔥 <b>{{ metaJur.nome }}</b><small>meta em Metas · até {{ fdl(metaJur.fim) }}</small></div>
          <button v-else-if="!v.feita" class="btn" @click="abrirJur">🔥 Fazer disto um Juramento</button>
        </div>
        <div class="vg-card">
          <div class="vg-tl"><span class="vg-et">Gastos na viagem · {{ fmtR(orc.gastos, 0) }}</span><button class="lua-link vg-link" @click="novoGasto">+ gasto</button></div>
          <p v-if="!(v.orcamento && v.orcamento.gastos && v.orcamento.gastos.length)" class="suave pequeno">Anote aqui o que gastar durante a viagem (não entra em Finanças sozinho).</p>
          <div v-for="(g, i) in (v.orcamento && v.orcamento.gastos) || []" :key="i" class="vg-linha"><span>{{ g.desc }} <small class="suave">{{ fd(g.data) }}</small></span><span><b>{{ fmtR(g.valor) }}</b> <button class="vg-x" :aria-label="'Tirar ' + g.desc" @click="tirarGasto(i)">×</button></span></div>
        </div>
      </div>

      <div v-else class="vg-card vg-sos">
        <div class="vg-tl"><span class="vg-et">SOS · abre sem senha e sem internet</span><button class="lua-link vg-link" @click="abrirSos">editar</button></div>
        <div class="vg-linha"><span>Emergência local</span><a v-if="v.sos && v.sos.emergencia" :href="tel(v.sos.emergencia)"><b>{{ v.sos.emergencia }}</b></a><small v-else class="suave">—</small></div>
        <div class="vg-linha"><span>Embaixada / consulado</span><span class="vg-dir">{{ (v.sos && v.sos.embaixada) || '—' }}</span></div>
        <div class="vg-linha"><span>Seguro-viagem</span><span class="vg-dir">{{ v.sos && v.sos.seguro ? v.sos.seguro + (v.sos.apolice ? ' · apólice ' + v.sos.apolice : '') : '—' }}</span></div>
        <div class="vg-linha"><span>Hospital perto</span><span class="vg-dir">{{ (v.sos && v.sos.hospital) || '—' }}</span></div>
        <div class="vg-linha"><span>Contatos</span><span class="vg-dir">{{ (v.sos && v.sos.contatos) || '—' }}</span></div>
        <p v-if="v.sos && v.sos.obs" class="pequeno">{{ v.sos.obs }}</p>
        <small class="suave">Não guarde aqui senhas nem números de cartão: o SOS fica aberto para emergências.</small>
      </div>
    </template>

    <!-- CALENDÁRIO -->
    <template v-else-if="aba==='cal'">
      <div class="vg-card">
        <div class="vg-tl"><button class="lua-seta" aria-label="Ano anterior" @click="ano--">‹</button><span class="vg-et">{{ ano }} · dias de viagem</span><button class="lua-seta" aria-label="Próximo ano" @click="ano++">›</button></div>
        <div class="vg-meses"><div v-for="m in meses" :key="m.n" class="vg-mes" :class="{ tem: m.tem }"><b>{{ m.n }}</b><div class="vg-g"><i v-for="c in m.cel" :key="c.k" :class="c.c" :title="c.s ? fd(c.s) : ''"></i></div></div></div>
        <small class="suave">Azul = viagem planejada · dourado = viagem feita. Nos dias de viagem o jogo pausa: a Rotina não cobra e a moral não cai.</small>
      </div>
      <button v-for="x in doAno" :key="x.id" class="vg-linha vg-card" @click="irAba('viagens'); abrir(x)"><span>✈ {{ x.nome }}</span><small>{{ fd(x.inicio) }}{{ x.fim ? ' a ' + fd(x.fim) : '' }} · {{ cd(x).txt }}</small></button>
    </template>

    <button class="fab vg-fab" aria-label="Nova viagem" @click="fab">+</button>

    <Modal v-if="f.aberto" :titulo="f.d.id ? 'Editar viagem' : 'Nova viagem'" @fechar="f.aberto=false">
      <label class="campo">Nome <input v-model="f.d.nome" placeholder="Lua de mel, férias de julho…" autofocus></label>
      <label class="campo">Destino (cidades) <input v-model="f.d.destino" placeholder="Santiago e Atacama"></label>
      <div class="campo">Países
        <div class="vg-chips"><button v-for="id in f.d.paises" :key="id" type="button" @click="f.d.paises = f.d.paises.filter((x) => x !== id)">{{ nomes[id] || id }} ×</button></div>
        <input v-model="f.busca" placeholder="buscar país…" aria-label="Buscar país">
        <div v-if="sugestoes.length" class="vg-sug"><button v-for="s in sugestoes" :key="s.id" type="button" @click="addPais(s.id)">+ {{ s.n }}</button></div>
      </div>
      <div class="grade-2"><label class="campo">Ida <input type="date" v-model="f.d.inicio"></label><label class="campo">Volta <input type="date" v-model="f.d.fim" :min="f.d.inicio"></label></div>
      <label class="caixa-linha"><input type="checkbox" v-model="f.d.comLavinia"> Com a Lavinia</label>
      <label class="caixa-linha"><input type="checkbox" v-model="f.d.pausar"> Pausar a Rotina e o jogo nesses dias</label>
      <p class="dica">A pausa usa os "dias de viagem" da Rotina: nada conta no %, e a moral e a Névoa param.</p>
      <div class="acoes"><button v-if="f.d.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="f.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
    <Modal v-if="nota.aberto" :titulo="sel.nome" @fechar="nota.aberto=false">
      <label class="campo">Nota <input v-model="nota.txt" placeholder="Buenos Aires, 2019 · voltar no inverno…" autofocus></label>
      <label v-if="selInfo.guardado==='fui'" class="campo">Quando foi <input type="date" v-model="nota.desde" :max="hoje"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="nota.aberto=false">Cancelar</button><button class="btn primario" @click="salvarNota">Salvar</button></div>
    </Modal>
    <Modal v-if="rot.dia" :titulo="'Dia ' + (diasDe(v).indexOf(rot.dia) + 1) + ' · ' + fdia(rot.dia)" @fechar="rot.dia=null">
      <label class="campo">O que fazer <textarea v-model="rot.txt" rows="5" placeholder="Manhã: …&#10;Tarde: …&#10;Noite: …" autofocus></textarea></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="rot.dia=null">Cancelar</button><button class="btn primario" @click="salvarDia">Salvar</button></div>
    </Modal>
    <Modal v-if="og.aberto" titulo="Orçamento" @fechar="og.aberto=false">
      <label class="campo">Quanto a viagem custa (R$) <input v-model="og.total" inputmode="decimal" autofocus></label>
      <label v-if="caixas" class="campo">Caixinha de Finanças <select v-model="og.caixinhaId"><option value="">nenhuma</option><option v-for="c in caixas" :key="c.id" :value="c.id">{{ c.nome }} · {{ fmtR(c.saldo, 0) }}</option></select></label>
      <p v-else class="dica">Para ligar uma caixinha, abra Finanças (senha) e volte aqui.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="og.aberto=false">Cancelar</button><button class="btn primario" @click="salvarOrc">Salvar</button></div>
    </Modal>
    <Modal v-if="gasto.aberto" titulo="Gasto na viagem" @fechar="gasto.aberto=false">
      <label class="campo">O que foi <input v-model="gasto.desc" placeholder="Jantar, passeio, táxi…" autofocus></label>
      <div class="grade-2"><label class="campo">Valor (R$) <input v-model="gasto.valor" inputmode="decimal"></label><label class="campo">Data <input type="date" v-model="gasto.data"></label></div>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="gasto.aberto=false">Cancelar</button><button class="btn primario" @click="salvarGasto">Salvar</button></div>
    </Modal>
    <Modal v-if="jur.aberto" titulo="Fazer um Juramento" @fechar="jur.aberto=false">
      <p class="pequeno">Vira uma meta em Metas, com alvo de {{ fmtR(v.orcamento.total || 0, 0) }} até a véspera da partida{{ v.orcamento.caixinhaId ? ', contando sozinha pelo saldo da caixinha' : ' (sem caixinha: você atualiza o valor à mão)' }}. Com 4 meses ou mais pela frente, é um Juramento: +3000 XP e baú ao cumprir.</p>
      <label class="campo">Nome <input v-model="jur.nome" autofocus></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="jur.aberto=false">Cancelar</button><button class="btn primario" @click="criarJur">Jurar</button></div>
    </Modal>
    <Modal v-if="sos.aberto" titulo="SOS da viagem" @fechar="sos.aberto=false">
      <div class="grade-2"><label class="campo">Emergência local <input v-model="sos.emergencia" type="tel" placeholder="131 (Chile)"></label><label class="campo">Hospital perto <input v-model="sos.hospital"></label></div>
      <label class="campo">Embaixada / consulado (endereço e telefone) <input v-model="sos.embaixada"></label>
      <div class="grade-2"><label class="campo">Seguro-viagem <input v-model="sos.seguro" placeholder="seguradora e telefone"></label><label class="campo">Nº da apólice <input v-model="sos.apolice"></label></div>
      <label class="campo">Contatos <input v-model="sos.contatos" placeholder="família, hotel…"></label>
      <label class="campo">Observações <textarea v-model="sos.obs" rows="2" placeholder="alergias, tipo sanguíneo, remédios…"></textarea></label>
      <p class="dica">Fica legível sem senha. Não guarde senhas nem números de cartão aqui.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="sos.aberto=false">Cancelar</button><button class="btn primario" @click="salvarSos">Salvar</button></div>
    </Modal>
  </section>`
};
