// Xadrez ("Lances do Seu Tomás", v2.21.0): uma tela só. O desafio diário (chess.com e Duolingo),
// o rating do Chess.com (Juramento 800 e troféus) e o mês em partidas, lidos sozinhos do Chess.com.
import { reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as X from '../servicos/xadrez-servico.js';
import * as E from '../servicos/estudos-servico.js';
import * as H from '../servicos/estudos-hub.js';
import * as I from '../servicos/idiomas-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { AjCab, salvo } from './aj-ui.js';

const fd = (d) => d.split('-').reverse().slice(0, 2).join('/');

// cartão do desafio diário: link, sequência e últimos 7 dias de xadrez
export const Desafio = {
  setup() {
    const hoje = hojeStr();
    const regs = vivo(() => db.eDesafio.toArray(), []);
    const set = computed(() => H.diasDesafio(regs.value));
    const feito = computed(() => set.value.has(hoje));
    const seq = computed(() => H.sequencia(set.value, hoje)), rec = computed(() => H.recordeSeq(set.value));
    const ult7 = computed(() => H.ultimosDiasXadrez(hoje).map((s) => ({ s, ok: set.value.has(s), hoje: s === hoje })));
    const noite = new Date().getHours() >= 21;
    async function marcar() { await H.marcarDesafio(hoje, !feito.value); avisar(feito.value ? 'Desmarcado' : '♟ Desafio resolvido · ' + (seq.value + 1) + ' dias'); }
    return { feito, seq, rec, ult7, noite, marcar, URL: H.DESAFIO_URL };
  },
  template: `
  <section class="es5-desafio" :class="{ feito, noite: noite && !feito }">
    <div class="f3-cab"><span class="tj-et">DESAFIO DIÁRIO · CHESS.COM E DUOLINGO</span><b>{{ seq }} dia{{ seq === 1 ? '' : 's' }}</b></div>
    <span>{{ feito ? 'Resolvido hoje ✓ Volte amanhã para manter a sequência.' : noite ? 'Ainda não resolvido e já passou das 21h: dá tempo até meia-noite.' : 'Ainda não resolvido hoje.' }}</span>
    <div class="es5-7"><i v-for="d in ult7" :key="d.s" :class="{ ok: d.ok, hoje: d.hoje }" :title="d.s"></i><small>recorde {{ rec }}</small></div>
    <div class="es5-bts"><a class="tj-btn" :href="URL" target="_blank" rel="noopener noreferrer">Abrir desafio</a><button class="tj-btn2" :class="{ ok: feito }" @click="marcar">{{ feito ? 'Desmarcar' : 'Resolvi' }}</button></div>
  </section>`
};

export default {
  emits: ['ir'],
  components: { Modal, AjCab, Desafio },
  setup(_, { emit }) {
    const hoje = hojeStr(), mes = hoje.slice(0, 7);
    const cc = vivo(() => db.meta.get('chesscomCache'), null), cfg = vivo(() => I.lerCfg(), { chesscom: '' });
    const partidas = vivo(async () => (await db.xPartidas.toArray()).filter((p) => !p.excluido), []);
    const ratings = vivo(() => db.duoRating.filter((r) => !r.excluido).sortBy('data'), []);
    // rating rápida do Chess.com (Juramento 800); sem cache, a última partida rápida
    const rapidas = computed(() => partidas.value.filter((p) => p.meuRating && (p.ritmo || 'rapid') === 'rapid').sort((a, b) => a.data.localeCompare(b.data)));
    const ratingAtual = computed(() => (cc.value?.rapida ? +cc.value.rapida : rapidas.value.length ? +rapidas.value[rapidas.value.length - 1].meuRating : null));
    const pctMeta = computed(() => (ratingAtual.value ? Math.min(100, Math.round(ratingAtual.value / 800 * 100)) : 0));
    const graf = computed(() => {
      const L = rapidas.value.slice(-30); if (L.length < 2) return null;
      const W = 316, H = 90, vs = L.map((p) => +p.meuRating), v0 = Math.min(...vs) - 15, v1 = Math.max(...vs) + 15;
      return L.map((p, i) => `${(8 + i * (W - 16) / (L.length - 1)).toFixed(1)},${(H - 8 - (vs[i] - v0) / (v1 - v0) * (H - 16)).toFixed(1)}`).join(' ');
    });
    const estMes = computed(() => { const L = partidas.value.filter((p) => p.data.slice(0, 7) === mes), v = L.filter((p) => p.resultado === 'v').length, e = L.filter((p) => p.resultado === 'e').length; return { v, e, d: L.length - v - e, n: L.length, pct: L.length ? Math.round((v + e / 2) / L.length * 100) : null }; });
    const st = reactive({ ocupado: false });
    async function atualizar() { if (!cfg.value.chesscom) return abrirCfg(); st.ocupado = true; try { const r = await X.atualizarChesscom(); avisar(r.novas ? r.novas + ' partida(s) nova(s) do Chess.com' : 'Chess.com atualizado'); } catch (e) { avisar(e.message); } st.ocupado = false; }
    // rating do xadrez no Duolingo (manual)
    const duoR = computed(() => ratings.value[ratings.value.length - 1] || null);
    const edR = reactive({ aberto: false, v: '' });
    async function salvarRating() { const n = parseInt(edR.v, 10); if (!(n >= 0)) return avisar('Número inválido'); await E.salvarRating(n); edR.aberto = false; avisar('Rating do Duolingo salvo'); }
    // ajustes: usuário do Chess.com (aberto pela engrenagem ou por Ajustes)
    const aj = reactive({ aberto: false, deAj: false, v: '' });
    if (sessionStorage.getItem('duoChessCfg')) { sessionStorage.removeItem('duoChessCfg'); aj.deAj = true; I.lerCfg().then((c) => { aj.v = c?.chesscom || ''; aj.aberto = true; }); }
    function abrirCfg() { aj.v = cfg.value.chesscom || ''; aj.aberto = true; }
    async function salvarCfg() { await I.salvarCfg({ chesscom: aj.v.trim() }); salvo(); }
    const fecharCfg = () => { aj.aberto = false; if (aj.deAj) emit('ir', 'mais'); };
    return { cc, cfg, ratingAtual, pctMeta, graf, estMes, st, atualizar, duoR, edR, salvarRating, aj, abrirCfg, salvarCfg, fecharCfg, fd };
  },
  template: `
  <section v-if="aj.aberto" class="ap">
    <AjCab :voltar="aj.deAj ? 'Ajustes' : 'Xadrez'" area="LANCES DO SEU TOMÁS" titulo="Xadrez" sub="Conta usada para ler o rating e as partidas." @voltar="fecharCfg"></AjCab>
    <section class="ap-sec"><h3>Chess.com</h3><div class="ap-card">
      <label class="ap-l"><span class="ap-t"><b>Usuário</b><small>público, sem senha</small></span><input v-model="aj.v" autocapitalize="off" autocomplete="off" placeholder="seu usuário" @change="salvarCfg"></label>
    </div><p class="ap-nota">Salva sozinho ao sair do campo.</p></section>
  </section>
  <div v-else class="pilha fz">
    <Desafio></Desafio>
    <section class="fz-hero xad">
      <div class="fz-tl"><span class="tj-et">LANCES DO SEU TOMÁS · RUMO A 800</span><button class="fz-link" aria-label="Ajustes do Xadrez" @click="abrirCfg">⚙</button></div>
      <div class="fz-big"><b>{{ ratingAtual || '—' }}</b><span><b>Rating no Chess.com</b><small>{{ cfg.chesscom ? 'rápida · ' + cfg.chesscom + (cc && cc.quando ? ' · lido em ' + fd(cc.quando.slice(0, 10)) : '') : 'informe seu usuário do Chess.com' }}</small></span></div>
      <span class="fz-bar"><i :style="{ width: pctMeta + '%' }"></i></span>
      <svg v-if="graf" viewBox="0 0 316 90" class="fz-graf" role="img" aria-label="Rating do Chess.com nas partidas rápidas"><polyline :points="graf" fill="none" stroke="#8FC27A" stroke-width="3"/></svg>
      <small class="fz-mut">Juramento de 2027: rating 800 (sonho 1.000). Marcos 600, 700 e 800 viram troféus. · <button class="fz-link" :disabled="st.ocupado" @click="atualizar">{{ st.ocupado ? 'lendo…' : 'atualizar do Chess.com' }}</button></small>
    </section>
    <section class="fz-card">
      <span class="tj-et xad">MÊS EM PARTIDAS</span>
      <div class="fz-tres"><div><small>vitórias</small><b class="fz-ok">{{ estMes.v }}</b></div><div><small>derrotas</small><b class="fz-al">{{ estMes.d }}</b></div><div><small>empates</small><b>{{ estMes.e }}</b></div></div>
      <small class="fz-mut">{{ estMes.n ? estMes.pct + '% de aproveitamento em ' + estMes.n + ' partidas (as metas de partidas contam por aqui)' : 'Nenhuma partida neste mês ainda. Toque em "atualizar do Chess.com".' }}</small>
    </section>
    <section class="fz-card">
      <div class="fz-tl"><span class="tj-et xad">RATING DO XADREZ NO DUOLINGO</span><button class="fz-link" @click="edR.v = duoR ? String(duoR.valor) : ''; edR.aberto = true">{{ duoR ? 'atualizar' : 'informar' }}</button></div>
      <div class="fz-l"><span>Último</span><b>{{ duoR ? duoR.valor + ' · ' + fd(duoR.data) : '—' }}</b></div>
    </section>
    <Modal v-if="edR.aberto" titulo="Rating no Duolingo" @fechar="edR.aberto = false">
      <label class="campo">Rating de hoje <input v-model="edR.v" inputmode="numeric" autofocus @keyup.enter="salvarRating"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="edR.aberto = false">Cancelar</button><button class="btn primario" @click="salvarRating">Salvar</button></div>
    </Modal>
  </div>`
};
