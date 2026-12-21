// Alemão ("Frequência estrangeira", v2.21.0): uma tela só. O Duolingo faz o curso; aqui ficam a lição do dia,
// o Score (Pacto "Score 30"), a unidade atual (metas de unidades) e o mês em quadradinhos.
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar, Modal } from '../ui.js';
import { db, vivo } from '../db.js';
import * as I from '../servicos/idiomas-servico.js';
import * as FR from '../servicos/frentes-servico.js';
import * as E from '../servicos/estudos-servico.js';
import DuoHoje from './duo-hoje.js';
import { hojeStr } from '../servicos/rotina-servico.js';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const fd = (d) => d.split('-').reverse().slice(0, 2).join('/');

export default {
  components: { Modal, DuoHoje },
  setup() {
    const hoje = hojeStr();
    // ---------- Score do Duolingo ----------
    const scores = vivo(() => db.lScore.toArray(), []);
    const sc = computed(() => FR.scoreAtual(scores.value)), plano = computed(() => FR.planoScore(scores.value, 30, '2027-10-31', hoje));
    const scGraf = computed(() => { const L = scores.value.filter((x) => !x.excluido).sort((a, b) => a.data.localeCompare(b.data)).slice(-12); if (L.length < 2) return null; const W = 316, H = 90; return L.map((x, i) => `${(10 + i * (W - 20) / (L.length - 1)).toFixed(0)},${(H - 10 - x.valor / 30 * (H - 20)).toFixed(0)}`).join(' '); });
    const scEd = reactive({ aberto: false, v: '' });
    const abrirScore = () => Object.assign(scEd, { aberto: true, v: sc.value ? String(sc.value.valor).replace('.', ',') : '' });
    async function salvarSc() { try { const v = await FR.salvarScore(scEd.v, hoje); scEd.aberto = false; avisar('Score ' + String(v).replace('.', ',') + ' salvo'); } catch (e) { avisar(e.message); } }
    // ---------- unidade atual (as metas "unidades de alemão" contam por aqui) ----------
    const unidades = vivo(async () => (await db.lUnidades.toArray()).filter((u) => !u.excluido && (u.idioma || 'de') === 'de').sort((a, b) => a.secao - b.secao || a.numero - b.numero), []);
    const atual = computed(() => [...unidades.value].reverse().find((u) => u.status !== 'concluida') || null);
    const ultima = computed(() => unidades.value[unidades.value.length - 1] || null);
    const noMes = computed(() => unidades.value.filter((u) => u.status === 'concluida' && (u.fim || '').startsWith(hoje.slice(0, 7))).length);
    const uEd = reactive({ aberto: false, secao: 1, numero: 1 });
    const abrirU = () => { const u = atual.value || ultima.value; Object.assign(uEd, { aberto: true, secao: u?.secao || 1, numero: atual.value ? u.numero : (u ? u.numero + 1 : 1) }); };
    async function salvarU() { if (atual.value) await I.salvarUnidade({ ...atual.value, secao: uEd.secao, numero: uEd.numero }); else await I.salvarUnidade({ secao: uEd.secao, numero: uEd.numero }); uEd.aberto = false; avisar('Unidade atual: S' + uEd.secao + ' · U' + uEd.numero); }
    async function concluirU() {
      const u = atual.value; if (!u) return abrirU();
      await I.concluirUnidade(u, true); await I.salvarUnidade({ secao: u.secao, numero: u.numero + 1 }); // já abre a próxima
      avisar('Unidade concluída! 🏁 Agora: S' + u.secao + ' · U' + (u.numero + 1));
    }
    // ---------- mês: dias com Duolingo ----------
    const marc = vivo(() => db.marcacoes.where('atividadeId').anyOf([...E.DUO_IDS, E.DUO_GELO]).toArray(), []);
    const dias_ = (g) => new Set(marc.value.filter((m) => (m.valor === 'f' || m.valor === 'o') && (m.atividadeId === E.DUO_GELO) === g).map((m) => m.data));
    const feitos = computed(() => dias_(false)), gelo = computed(() => dias_(true));
    const desl = ref(0), mover = (d) => { desl.value = Math.min(0, desl.value + d); };
    const cal = computed(() => {
      const b = new Date(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1 + desl.value, 1), a = b.getFullYear(), m = b.getMonth(), z = (n) => String(n).padStart(2, '0');
      const dias = [...Array(b.getDay()).fill(null), ...Array.from({ length: new Date(a, m + 1, 0).getDate() }, (_, i) => { const d = `${a}-${z(m + 1)}-${z(i + 1)}`; return { d, duo: feitos.value.has(d), gelo: !feitos.value.has(d) && gelo.value.has(d), futuro: d > hoje }; })];
      const ok = dias.filter((c) => c && !c.futuro);
      return { titulo: MESES[m] + ' ' + a, atual: desl.value === 0, dias, duo: ok.filter((c) => c.duo).length, passados: ok.length };
    });
    return { hoje, sc, plano, scGraf, scEd, abrirScore, salvarSc, atual, noMes, uEd, abrirU, salvarU, concluirU, cal, mover, fd, nomeU: I.nomeUnidade };
  },
  template: `
  <div class="pilha fz">
    <DuoHoje :links="false"></DuoHoje>
    <section class="fz-hero ale">
      <div class="fz-tl"><span class="tj-et">FREQUÊNCIA ESTRANGEIRA · RUMO AO A2</span></div>
      <div class="fz-big"><b>{{ sc ? String(sc.valor).replace('.', ',') : '—' }}</b><span><b>Duolingo Score</b><small>{{ atual ? nomeU(atual) : 'informe a unidade atual' }}</small></span></div>
      <span class="fz-bar"><i :style="{ width: (plano ? plano.pct : 0) + '%' }"></i></span>
      <small class="fz-mut">{{ plano ? 'Meta de 2027: Score 30 (início do A2) · precisa de +' + String(plano.precisa).replace('.', ',') + '/mês' + (plano.noRitmo === true ? ' · no ritmo' : plano.noRitmo === false ? ' · abaixo do ritmo' : '') : 'Informe seu Score do Duolingo para acompanhar o caminho até o A2.' }} · <button class="fz-link" @click="abrirScore">{{ sc ? 'atualizar Score' : 'informar Score' }}</button></small>
    </section>
    <section class="fz-card">
      <div class="fz-tl"><span class="tj-et ale">UNIDADE DO DUOLINGO</span><button class="fz-link" @click="abrirU">editar</button></div>
      <div class="fz-l"><span>Fazendo agora</span><b>{{ atual ? nomeU(atual) : '—' }}</b></div>
      <div class="fz-l"><span>Concluídas neste mês</span><b>{{ noMes }}</b></div>
      <button class="tj-btn2" @click="concluirU">{{ atual ? 'Terminei esta unidade' : 'Informar a unidade atual' }}</button>
      <small class="fz-mut">Um toque ao terminar a unidade no Duolingo. As metas de unidades contam sozinhas por aqui.</small>
    </section>
    <section class="fz-card">
      <div class="fz-tl"><span class="tj-et ale">DUOLINGO SCORE · ATÉ O A2</span><button class="fz-link" @click="abrirScore">{{ sc ? 'atualizar' : 'informar' }}</button></div>
      <svg v-if="scGraf" viewBox="0 0 316 90" class="fz-graf" role="img" aria-label="Evolução do Score do Duolingo"><line x1="0" x2="316" y1="80" y2="80" stroke="rgba(236,230,220,.15)"/><line x1="0" x2="316" y1="10" y2="10" stroke="rgba(242,162,74,.4)" stroke-dasharray="5 5"/><text x="262" y="22" fill="#B3AA9C" font-size="10">Score 30</text><polyline :points="scGraf" fill="none" stroke="#6FB3C8" stroke-width="3"/></svg>
      <div class="fz-l"><span>Score atual</span><b>{{ sc ? String(sc.valor).replace('.', ',') + ' · ' + fd(sc.data) : '—' }}</b></div>
      <div v-if="plano" class="fz-l"><span>Precisa por mês (até out/27)</span><b>+{{ String(plano.precisa).replace('.', ',') }}</b></div>
      <div v-if="plano && plano.ritmo != null" class="fz-l"><span>Seu ritmo (90 dias)</span><b :class="plano.noRitmo ? 'fz-ok' : 'fz-al'">{{ plano.ritmo >= 0 ? '+' : '' }}{{ String(plano.ritmo).replace('.', ',') }}/mês</b></div>
      <small class="fz-mut">O Pacto "Score 30" em Metas conta sozinho por aqui.</small>
    </section>
    <div class="caixa pilha calm">
      <div class="entre"><button class="btn-icone" aria-label="Mês anterior" @click="mover(-1)">‹</button><b>{{ cal.titulo }}</b><button class="btn-icone" aria-label="Próximo mês" :disabled="cal.atual" @click="mover(1)">›</button></div>
      <div class="calm-g"><small v-for="(x, k) in ['D','S','T','Q','Q','S','S']" :key="'h' + k">{{ x }}</small>
        <span v-for="(c, k) in cal.dias" :key="k" :class="c ? [c.duo ? 'n2' : c.gelo ? 'n1' : 'n0', { futuro: c.futuro, hoje: c.d === hoje }] : 'vazio'" :aria-label="c ? fd(c.d) + (c.duo ? ', Duolingo feito' : c.gelo ? ', congelado' : '') : null">{{ c ? +c.d.slice(8) : '' }}</span></div>
      <small class="suave">No mês: {{ cal.duo }} de {{ cal.passados }} dias com Duolingo.</small>
    </div>
    <Modal v-if="scEd.aberto" titulo="Duolingo Score" @fechar="scEd.aberto=false">
      <label class="campo">Score de hoje (aparece no perfil do curso de alemão) <input v-model="scEd.v" inputmode="decimal" placeholder="2,4" autofocus @keyup.enter="salvarSc"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="scEd.aberto=false">Cancelar</button><button class="btn primario" @click="salvarSc">Salvar</button></div>
    </Modal>
    <Modal v-if="uEd.aberto" titulo="Unidade atual do Duolingo" @fechar="uEd.aberto=false">
      <div class="acoes"><label class="campo">Seção <input v-model.number="uEd.secao" type="number" min="1" inputmode="numeric"></label><label class="campo">Unidade <input v-model.number="uEd.numero" type="number" min="1" inputmode="numeric"></label></div>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="uEd.aberto=false">Cancelar</button><button class="btn primario" @click="salvarU">Salvar</button></div>
    </Modal>
  </div>`
};
