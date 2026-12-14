// Estudos > Duolingo: Hoje | Alemão | Xadrez. Hoje = ofensiva, idioma do dia, revisões e palavra do dia.
import { AjCab, salvo } from './aj-ui.js';
import { ref, reactive, computed, inject, provide, watch } from '../../lib/vue.esm-browser.prod.js';
import * as I from '../servicos/idiomas-servico.js';
import { garantirAtividadeFlash, conferirFlashHoje } from '../servicos/idiomas-rotina.js';
import Alemao from './duo-alemao.js';
import Xadrez from './xadrez.js';
import * as XS from '../servicos/xadrez-servico.js';
import { Falar, Artigo, CapturaRapida } from './duo-comum.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as R from '../servicos/rotina-servico.js';
import * as E from '../servicos/estudos-servico.js';

export default {
  emits: ['ir'],
  components: { Modal, AjCab, Alemao, Xadrez, Falar, Artigo, CapturaRapida },
  props: { foco: { type: String, default: '' } },
  setup(props, { emit }) {
    const est = inject('est');
    const marc = vivo(() => db.marcacoes.where('atividadeId').anyOf('duolingo', 'r27-duo').toArray(), []);
    const base = vivo(() => db.meta.get('duoBase'), null);
    const ratings = vivo(() => db.duoRating.filter((r) => !r.excluido).sortBy('data'), []);
    const hoje = computed(() => est.hoje.value);
    const feitos = computed(() => new Set(marc.value.filter((m) => m.valor === 'f' || m.valor === 'o').map((m) => m.data)));
    const feitoHoje = computed(() => feitos.value.has(hoje.value));
    const ofen = computed(() => E.ofensiva(base.value, feitos.value, hoje.value));
    const idioma = computed(() => E.duoIdioma(hoje.value));
    const hist = computed(() => Array.from({ length: 14 }, (_, i) => { const s = R.somaDias(hoje.value, i - 13); const id = E.duoIdioma(s); return { s, l: id[0], feito: feitos.value.has(s), hoje: s === hoje.value, xadrez: id === 'Xadrez', tit: R.pd(s).toLocaleDateString('pt-BR') + ' · ' + id }; }));
    const rating = computed(() => ratings.value[ratings.value.length - 1]);
    const evol = computed(() => ratings.value.slice(-12));
    const maxR = computed(() => Math.max(...evol.value.map((r) => r.valor), 1));
    const minR = computed(() => Math.min(...evol.value.map((r) => r.valor)));

    // ---------- idiomas ----------
    const itens = vivo(() => db.lItens.toArray(), []), unidades = vivo(() => db.lUnidades.toArray(), []), dias = vivo(() => db.lRevDia.toArray(), []), diario = vivo(() => db.lDiario.toArray(), []);
    const cfg = vivo(() => I.lerCfg(), { metaNovas: 20, metaRevisoes: 20, idiomas: I.IDIOMAS_PADRAO, chesscom: '' }), gram = vivo(() => I.lerGram(), { liberadas: [], notas: {} });
    const unidadesOrd = computed(() => unidades.value.filter((u) => !u.excluido).sort((a, b) => a.secao - b.secao || a.numero - b.numero));
    const unidadeAtual = computed(() => { const l = unidadesOrd.value.filter((u) => u.status !== 'concluida' && u.secao > 0); return l[l.length - 1] || unidadesOrd.value[unidadesOrd.value.length - 1] || null; });
    const estI = computed(() => I.estat({ itens: itens.value, unidades: unidades.value, dias: dias.value, diario: diario.value, cfg: cfg.value, hoje: hoje.value, duoFeitos: feitos.value }));
    const pend = computed(() => I.pendentes(itens.value.filter((i) => !i.excluido), hoje.value).length);
    const pdd = computed(() => I.palavraDoDia(itens.value, hoje.value));
    const aba = ref(props.foco || sessionStorage.getItem('duoAba') || 'hoje');
    const irAba = (k) => { aba.value = k; if (!props.foco) sessionStorage.setItem('duoAba', k); };
    const subAlemao = ref(sessionStorage.getItem('alemaoSub') || 'hoje');
    const treinoInicial = ref(''), treinoChave = ref(0);
    function irTreino(tipo = '', unidadeId = '') { treinoInicial.value = tipo; treinoChave.value++; subAlemao.value = 'treinar'; sessionStorage.setItem('alemaoSub', 'treinar'); irAba('alemao'); }
    async function aposTreino() { await conferirFlashHoje(); }
    provide('idi', { itens, unidades, unidadesOrd, unidadeAtual, dias, diario, cfg, gram, hoje, est: estI, subAlemao, treinoInicial, treinoChave, irTreino, aposTreino });
    watch(() => itens.value.length, async (n) => { if (n) { await garantirAtividadeFlash(); await conferirFlashHoje(); } }, { immediate: true });
    const cap = ref(false);
    const xAb = vivo(() => db.xAberturas.toArray(), []), xPad = vivo(() => XS.lerPadroes(), { liberados: [], srs: {}, proprios: [] });
    const xPend = computed(() => ({ ab: XS.linhasPendentes(xAb.value, hoje.value).length, pad: XS.padroesPendentes(xPad.value, hoje.value).length, tem: xAb.value.some((a) => !a.excluido) || xPad.value.liberados.length > 0 }));
    function irXadrez(k) { sessionStorage.setItem('xadrezSub', k === 'pad' ? 'taticas' : 'aberturas'); sessionStorage.setItem('xadrezIniciar', k === 'pad' ? 'taticas' : 'aberturas'); irAba('xadrez'); }
    const chess = reactive({ aberto: false, v: '' });
    if (sessionStorage.getItem('duoChessCfg')) { sessionStorage.removeItem('duoChessCfg'); I.lerCfg().then((c) => { chess.v = c?.chesscom || ''; chess.aberto = true; }); } // aberto por Ajustes
    async function salvarChess() { await I.salvarCfg({ chesscom: chess.v.trim() }); salvo(); } // v2.19.0: página de ajustes, salva ao sair do campo
    const sairChess = () => { chess.aberto = false; emit('ir', 'mais'); };

    async function concluir() {
      await E.marcarDuo(hoje.value, !feitoHoje.value);
      if (!feitoHoje.value) avisar('Duolingo feito! Ofensiva atualizada.');
    }
    // ontem pode ser ajustado (esqueceu de marcar no app)
    const ontem = computed(() => R.somaDias(hoje.value, -1));
    const feitoOntem = computed(() => feitos.value.has(ontem.value));
    async function alternarDia(h) {
      if (h.s !== hoje.value && h.s !== ontem.value) return avisar('Só hoje e ontem podem ser ajustados');
      await E.marcarDuo(h.s, !h.feito);
      avisar(h.feito ? 'Desmarcado' : (h.s === ontem.value ? 'Ontem marcado como feito' : 'Duolingo feito!'));
    }
    const ed = reactive({ tipo: null, v: '' });
    // recorde: maior entre a ofensiva atual e a maior sequência de dias feitos no histórico
    const recorde = computed(() => { const d = [...feitos.value].sort(); let m = 0, run = 0, ant = null; for (const x of d) { run = ant && R.somaDias(ant, 1) === x ? run + 1 : 1; m = Math.max(m, run); ant = x; } return Math.max(m, ofen.value); });
    const hora = ref(new Date().getHours()); setInterval(() => { hora.value = new Date().getHours(); }, 60000);
    const avisoNoite = computed(() => !feitoHoje.value && hora.value >= 18);
    const menu = ref(false);
    const irPalavras = () => { idiSub('palavras'); };
    function idiSub(k) { subAlemao.value = k; sessionStorage.setItem('alemaoSub', k); irAba('alemao'); }
    const xTotal = computed(() => xPend.value.ab + xPend.value.pad);
    const anelRev = computed(() => Math.min(100, Math.round(estI.value.revHoje / (cfg.value.metaRevisoes || 1) * 100)));
    async function salvar() {
      const n = parseInt(ed.v, 10);
      if (!(n >= 0)) return avisar('Número inválido');
      if (ed.tipo === 'rating') await E.salvarRating(n); else await E.corrigirOfensiva(n, feitoHoje.value);
      ed.tipo = null; avisar('Atualizado');
    }
    // Fase 10: as abas Alemão e Xadrez têm o próprio Hoje (ofensiva, revisões, rating) — recebem estes dados
    provide('duo', { ofen, recorde, feitoHoje, concluir, avisoNoite, hist, alternarDia, ontem, feitoOntem, pend, pdd, estI, cfg, anelRev, irTreino, abrirCaptura: () => { cap.value = true; }, xPend, irXadrez, ratings, rating });
    return { ontem, feitoOntem, alternarDia, recorde, avisoNoite, menu, irPalavras, xTotal, anelRev, xPend, irXadrez, aba, irAba, estI, pend, pdd, cfg, cap, chess, salvarChess, sairChess, irTreino, ofen, idioma, feitoHoje, hist, rating, evol, maxR, minR, concluir, ed, salvar };
  },
  template: `
  <section v-if="chess.aberto" class="ap">
    <AjCab area="LANCES DO SEU TOMÁS" titulo="Xadrez" sub="Conta usada para ler as suas partidas." @voltar="sairChess"></AjCab>
    <section class="ap-sec"><h3>Chess.com</h3><div class="ap-card">
      <label class="ap-l"><span class="ap-t"><b>Usuário</b><small>público, sem senha</small></span><input v-model="chess.v" autocapitalize="off" autocomplete="off" placeholder="seu usuário" @change="salvarChess"></label>
    </div><p class="ap-nota">Salva sozinho ao sair do campo.</p></section>
  </section>
  <div v-else class="pilha duo">
    <div v-if="!foco" class="seg-visao duo-abas"><button :class="{ ativo: aba==='hoje' }" @click="irAba('hoje')">Hoje</button><button v-if="foco !== 'xadrez'" :class="{ ativo: aba==='alemao' }" @click="irAba('alemao')">🇩🇪 Alemão</button><button v-if="foco !== 'alemao'" :class="{ ativo: aba==='xadrez' }" @click="irAba('xadrez')">♟️ Xadrez</button></div>
    <template v-if="aba==='hoje'">
      <div class="duo-hero" :class="{ feito: feitoHoje, x: idioma==='Xadrez' }" @click="menu=false">
        <div class="duo-hero-top">
          <div class="cresce"><small>Hoje o app escolheu</small><h2>{{ idioma==='Xadrez' ? '♟️' : '🇩🇪' }} {{ idioma }}</h2></div>
          <div class="duo-fogo" :data-tip="'Recorde: ' + recorde + ' dias'"><span>🔥</span><b class="num">{{ ofen }}</b><small>recorde {{ recorde }}</small></div>
          <div class="aj-mais" @click.stop>
            <button class="btn-icone" aria-label="Opções do Duolingo" @click="menu=!menu">⋯</button>
            <div v-if="menu" class="aj-menu"><button @click="menu=false; ed.tipo='ofensiva'; ed.v=String(ofen)">Corrigir ofensiva</button></div>
          </div>
        </div>
        <p v-if="avisoNoite" class="duo-noite">Ainda não marcado hoje: conclua para não perder os {{ ofen }} dias.</p>
        <button class="btn duo-concluir" :class="feitoHoje ? 'feito' : 'primario'" @click="concluir">{{ feitoHoje ? 'Feito hoje ✓' : 'Concluir o dia' }}</button>
        <div class="duo-hist"><span v-for="h in hist" :key="h.s" :class="{ feito: h.feito, x: h.xadrez, hoje: h.hoje, edit: h.hoje || h.s===ontem }" :data-tip="h.tit + (h.hoje || h.s===ontem ? ' · toque para ajustar' : '')" :role="h.hoje || h.s===ontem ? 'button' : null" @click="alternarDia(h)">{{ h.l }}</span></div>
        <button v-if="!feitoOntem" class="btn-link duo-ontem" @click="alternarDia({ s: ontem, feito: false })">Esqueci de marcar ontem → marcar como feito</button>
        <small class="duo-leg"><span><i class="la"></i> Alemão</span><span><i class="lx"></i> Xadrez</span><span>apagado = não feito · também marca pela Rotina</span></small>
      </div>

      <div class="duo-cards">
        <div class="caixa pilha duo-hoje-al">
          <div class="entre"><b>🇩🇪 Alemão</b><button class="btn mini" @click="cap = true">⚡ Anotar</button></div>
          <div class="duo-al-top">
            <div class="anel duo-anel" :style="{ '--p': anelRev }"><div><b class="num">{{ estI.revHoje }}</b><small>de {{ cfg.metaRevisoes }}</small></div></div>
            <div class="cresce pilha-p"><b class="grande-3">{{ pend }}</b><small class="suave">{{ pend ? (pend === 1 ? 'carta para revisar hoje' : 'cartas para revisar hoje') : 'nada vencido hoje' }}</small>
              <button class="btn" :class="pend ? 'primario' : ''" @click="irTreino(pend ? 'revisao' : '')">{{ pend ? 'Revisar agora' : 'Treinar' }}</button></div>
          </div>
          <div v-if="pdd" class="pdd"><small class="suave">Palavra do dia</small><b><Artigo :a="pdd.artigo"></Artigo> {{ pdd.termo }} <Falar :texto="(pdd.artigo ? pdd.artigo + ' ' : '') + pdd.termo"></Falar></b><small>{{ pdd.traducao }}{{ pdd.exemplo ? ' · ' + pdd.exemplo : '' }}</small></div>
          <div class="meta-l"><span>Novas na semana</span><div class="barra-prog"><i :style="{ width: Math.min(100, estI.novasSemana / cfg.metaNovas * 100) + '%' }"></i></div><b class="num">{{ estI.novasSemana }}/{{ cfg.metaNovas }}</b></div>
          <button v-if="estI.aCompletar" class="duo-anot" @click="irPalavras">✏️ {{ estI.aCompletar }} {{ estI.aCompletar === 1 ? 'anotação para completar' : 'anotações para completar' }} <span>›</span></button>
        </div>
        <div class="caixa pilha duo-hoje-x">
          <b>♟️ Xadrez</b>
          <template v-if="xPend.tem">
            <div class="duo-x-nums"><span><b class="num">{{ xPend.ab }}</b><small>linhas de abertura</small></span><span><b class="num">{{ xPend.pad }}</b><small>mates e táticas</small></span></div>
            <button class="btn" :class="xTotal ? 'primario' : ''" @click="irXadrez(xPend.ab ? 'ab' : 'pad')">{{ xTotal ? 'Treinar · ' + xTotal : 'Nada pendente · abrir' }}</button>
          </template>
          <small v-else class="suave">Monte seu repertório e libere os padrões na aba Xadrez.</small>
        </div>
      </div>
    </template>
    <Alemao v-else-if="aba==='alemao'"></Alemao>
    <Xadrez v-else></Xadrez>
    <Modal v-if="ed.tipo" :titulo="ed.tipo==='rating' ? 'Rating do Xadrez' : 'Corrigir ofensiva'" @fechar="ed.tipo=null">
      <label class="campo">{{ ed.tipo==='rating' ? 'Rating atual' : 'Ofensiva atual (como aparece no Duolingo)' }} <input v-model="ed.v" inputmode="numeric" autofocus @keyup.enter="salvar"></label>
      <div class="acoes"><button class="btn" @click="ed.tipo=null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
    <CapturaRapida v-if="cap" @fechar="cap = false"></CapturaRapida>
  </div>`
};
