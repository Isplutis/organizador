// Saúde › Sono: deitei/levantei, qualidade, despertares, cochilos (à parte) e indicadores.
import { reactive, computed, ref, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as S from '../servicos/sono-servico.js';
import { hojeStr, pd } from '../servicos/rotina-servico.js';

export default {
  components: { Modal },
  setup() {
    const noites = vivo(() => db.sSono.toArray(), []), cochilos = vivo(() => db.sCochilos.toArray(), []);
    const meta = vivo(() => S.lerMeta(), S.META_PADRAO);
    const A = computed(() => S.analisar(noites.value, cochilos.value, meta.value));
    const ed = reactive({ aberto: false, v: {} });
    async function dormir() { await S.dormirAgora(); avisar('Boa noite! Ao acordar, toque em “Acordei”.'); }
    function acordei() { const n = A.value.aberta; Object.assign(ed, { aberto: true, v: { id: n.id, deitou: n.deitou, levantou: S.agoraLocal(), qualidade: 0, despertares: '0', obs: '' } }); }
    function nova() { const h = hojeStr(); Object.assign(ed, { aberto: true, v: { deitou: `${new Date(Date.now() - 864e5).toLocaleDateString('sv-SE')}T23:00`, levantou: `${h}T07:00`, qualidade: 0, despertares: '0', obs: '' } }); }
    function editar(n) { Object.assign(ed, { aberto: true, v: { id: n.id, deitou: n.deitou, levantou: n.levantou || '', qualidade: n.qualidade || 0, despertares: String(n.despertares ?? ''), obs: n.obs || '' } }); }
    const durEd = computed(() => ed.v.deitou && ed.v.levantou ? S.minutosEntre(ed.v.deitou, ed.v.levantou) : null);
    async function salvar() {
      const v = ed.v;
      if (!v.deitou || !v.levantou) return avisar('Informe quando deitou e quando levantou');
      const d = S.minutosEntre(v.deitou, v.levantou);
      if (!(d > 0) || d > 20 * 60) return avisar('Horários inválidos (o sono deve ter entre 1 min e 20 h)');
      const sob = S.sobreposta(noites.value, v);
      if (sob) {
        const ok = await confirmar({ titulo: 'Noite sobreposta', texto: `Já existe uma noite de ${fdh(sob.deitou)} até ${hm(sob.levantou)} (${S.fmtDur(S.minutosEntre(sob.deitou, sob.levantou))}). Substituir pela nova?`, ok: 'Substituir', perigo: true });
        if (!ok) return;
        await S.excluirNoite(sob.id);
      }
      await S.salvarNoite({ ...v, despertares: v.despertares === '' ? null : Math.max(0, parseInt(v.despertares, 10) || 0) });
      ed.aberto = false; avisar(`Noite salva: ${S.fmtDur(d)}`);
    }
    async function excluir() { if (!(await confirmar({ titulo: 'Excluir noite', texto: 'Excluir este registro de sono?', ok: 'Excluir', perigo: true }))) return; await S.excluirNoite(ed.v.id); ed.aberto = false; }
    const cc = reactive({ aberto: false, v: {} });
    const novoCochilo = () => Object.assign(cc, { aberto: true, v: { data: hojeStr(), inicio: '13:30', fim: '14:00' } });
    const editarCochilo = (c) => Object.assign(cc, { aberto: true, v: { ...c } });
    async function salvarCochilo() { if (!cc.v.inicio || !cc.v.fim || cc.v.fim <= cc.v.inicio) return avisar('Horários inválidos'); await S.salvarCochilo(cc.v); cc.aberto = false; avisar('Cochilo salvo'); }
    async function excluirCochilo() { await S.excluirCochilo(cc.v.id); cc.aberto = false; }
    const listaCochilos = computed(() => cochilos.value.filter((c) => !c.excluido).sort((a, b) => (b.data + b.inicio).localeCompare(a.data + a.inicio)).slice(0, 10));
    const me = reactive({ aberto: false, h: '' });
    const abrirMeta = () => Object.assign(me, { aberto: true, h: `${Math.floor(meta.value / 60)}:${String(meta.value % 60).padStart(2, '0')}` });
    async function salvarMeta() { const [h, m] = me.h.split(':').map(Number); const t = h * 60 + (m || 0); if (!(t >= 240 && t <= 720)) return avisar('Meta entre 4h e 12h'); await S.salvarMeta(t); me.aberto = false; }
    const maxG = computed(() => Math.max(meta.value + 60, ...A.value.grafico.map((g) => g.dur)));
    const fdh = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
    const hm = (iso) => iso ? iso.slice(11, 16) : '';
    const regTxt = (r) => r == null ? '—' : r <= 30 ? `regular (±${Math.round(r)} min)` : r <= 60 ? `razoável (±${Math.round(r)} min)` : `irregular (±${Math.round(r)} min)`;
    // relógio para "dormindo há"
    const agoraMs = ref(Date.now()); const tm = setInterval(() => { agoraMs.value = Date.now(); }, 60000); onUnmounted(() => clearInterval(tm));
    const dormindoHa = computed(() => A.value.aberta ? Math.max(0, Math.round((agoraMs.value - new Date(A.value.aberta.deitou).getTime()) / 60000)) : 0);
    const R0 = 46, CIRC = 2 * Math.PI * R0;
    const anel = computed(() => { const u = A.value.ultima; const f = u ? Math.min(1, u.dur / meta.value) : 0; return { dash: (f * CIRC).toFixed(1) + ' ' + CIRC.toFixed(1), pct: u ? Math.round(u.dur / meta.value * 100) : 0 }; });
    const estrelas = (q) => '★'.repeat(q || 0) + '☆'.repeat(5 - (q || 0));
    const desp = (x) => x == null ? '' : x === 0 ? 'não acordou' : x === 1 ? 'acordou 1x' : `acordou ${x}x`;
    // registros + cochilos agrupados por semana (domingo)
    const iniSem = (d) => { const x = pd(d); x.setDate(x.getDate() - x.getDay()); return x.toLocaleDateString('sv-SE'); };
    const semanas = computed(() => {
      const it = [...A.value.fechadas.map((n) => ({ tipo: 'n', k: n.levantou, d: n.data, n })), ...cochilos.value.filter((c) => !c.excluido).map((c) => ({ tipo: 'c', k: c.data + 'T' + c.inicio, d: c.data, c, dur: Math.max(0, S.minutosEntre('2000-01-01T' + c.inicio, '2000-01-01T' + c.fim)) }))].sort((a, b) => b.k.localeCompare(a.k));
      const g = []; for (const x of it) { const s0 = iniSem(x.d); let w = g.find((y) => y.ini === s0); if (!w) g.push(w = { ini: s0, itens: [], soma: 0, nn: 0 }); w.itens.push(x); if (x.tipo === 'n') { w.soma += x.n.dur; w.nn++; } }
      return g.slice(0, 6).map((w, i) => { const f = pd(w.ini); f.setDate(f.getDate() + 6); return { ...w, rot: i === 0 && w.ini === iniSem(hojeStr()) ? 'Esta semana' : `${w.ini.slice(8, 10)}/${w.ini.slice(5, 7)} – ${f.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`, media: w.nn ? w.soma / w.nn : 0 }; });
    });
    const abertas = reactive({}); const semAberta = (w, i) => abertas[w.ini] ?? i === 0;
    const ehSob = (n) => !!S.sobreposta(noites.value, n);
    // gráfico: duração ou horário
    const graf = ref((() => { try { return localStorage.getItem('sonoGraf') || 'dur'; } catch { return 'dur'; } })());
    const mudarGraf = (v) => { graf.value = v; try { localStorage.setItem('sonoGraf', v); } catch {} };
    const janela = computed(() => { const g = A.value.grafico.filter((x) => x.ini != null); if (!g.length) return { a: 600, b: 1200, horas: [] }; const a = Math.floor((Math.min(...g.map((x) => x.ini)) - 30) / 60) * 60, b = Math.ceil((Math.max(...g.map((x) => x.fim)) + 30) / 60) * 60; const horas = []; for (let t = a; t <= b; t += 120) horas.push({ t, y: (t - a) / (b - a) * 100, rot: String(((t / 60) + 12) % 24).padStart(2, '0') + 'h' }); return { a, b, horas }; });
    const yJ = (t) => (t - janela.value.a) / (janela.value.b - janela.value.a) * 100;
    const mm = (h) => { if (!h) return null; const [a, b] = h.split(':').map(Number); return ((a * 60 + b) - 720 + 1440) % 1440; };
    const DSEM = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    const icoIns = (t) => t.includes('qualidade') ? '⭐' : t.includes('varia') ? '⏰' : t.includes('fim de semana') ? '📅' : t.includes('Débito') ? '⚠️' : '💡';
    return { dormindoHa, R0, CIRC, anel, estrelas, desp, semanas, abertas, semAberta, ehSob, graf, mudarGraf, janela, yJ, mm, DSEM, icoIns, A, meta, dormir, acordei, nova, editar, ed, durEd, salvar, excluir, cc, novoCochilo, editarCochilo, salvarCochilo, excluirCochilo, listaCochilos, me, abrirMeta, salvarMeta, maxG, fdh, hm, regTxt, fmtDur: S.fmtDur };
  },
  template: `
  <div class="pilha sono">
    <div class="sn-hero">
      <template v-if="A.aberta">
        <div class="sn-dorm"><span class="sn-lua">🌙</span><div><small>Dormindo há</small><b class="num">{{ fmtDur(dormindoHa) }}</b><small>desde {{ hm(A.aberta.deitou) }}</small></div></div>
        <button class="btn sn-btn" @click="acordei">☀ Acordei</button>
      </template>
      <template v-else-if="A.ultima">
        <div class="sn-topo">
          <div class="sn-anel">
            <svg viewBox="0 0 110 110" aria-hidden="true"><defs><linearGradient id="snGrad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#C07A3A"/><stop offset="1" stop-color="#FFD08A"/></linearGradient></defs>
              <circle cx="55" cy="55" :r="R0" class="sn-trilha"></circle><circle cx="55" cy="55" :r="R0" class="sn-prog" :stroke-dasharray="anel.dash" transform="rotate(-90 55 55)"></circle></svg>
            <div class="sn-centro"><b class="num">{{ fmtDur(A.ultima.dur) }}</b><small>{{ anel.pct }}% da meta</small></div>
          </div>
          <div class="sn-info">
            <span class="rotulo sem-margem">Última noite</span>
            <b class="sn-hora num">{{ hm(A.ultima.deitou) }} → {{ hm(A.ultima.levantou) }}</b>
            <span class="sn-est" :aria-label="(A.ultima.qualidade || 0) + ' estrelas'">{{ estrelas(A.ultima.qualidade) }}</span>
            <small class="suave">{{ desp(A.ultima.despertares) || 'sem nota de despertares' }} · meta {{ fmtDur(meta) }} <button class="btn-link" @click="abrirMeta">alterar</button></small>
          </div>
          <button class="btn mini sn-ed" @click="editar(A.ultima)">Editar</button>
        </div>
        <button class="btn sn-btn" @click="dormir">🌙 Vou dormir agora</button>
      </template>
      <template v-else><p class="suave">Nenhuma noite registrada ainda.</p><button class="btn sn-btn" @click="dormir">🌙 Vou dormir agora</button></template>
      <div class="grade-2"><button class="btn" @click="nova">+ Registrar noite</button><button class="btn" @click="novoCochilo">☀ Cochilo</button></div>
    </div>

    <div class="sn-cols">
      <div class="pilha">
        <div class="sn-kpis">
          <div class="sn-kpi"><small>Média 7 noites</small><b class="num">{{ A.media7 ? fmtDur(A.media7) : '—' }}</b><small class="suave">30 noites: {{ A.media30 ? fmtDur(A.media30) : '—' }}</small></div>
          <div class="sn-kpi" :class="{ alerta: A.n7 && A.deficit7 > 120 }"><small>Débito da semana</small><b class="num">{{ A.n7 ? (A.deficit7 > 0 ? '−' : '+') + fmtDur(Math.abs(A.deficit7)) : '—' }}</b><small class="suave">{{ A.noMeta != null ? A.noMeta + '% das noites na meta' : 'vs meta' }}</small></div>
          <div class="sn-kpi"><small>Qualidade</small><b class="num">{{ A.qualidade ? A.qualidade.toFixed(1).replace('.', ',') + ' ★' : '—' }}</b><small class="suave">{{ A.despertares != null ? 'acorda ' + A.despertares.toFixed(1).replace('.', ',') + 'x/noite' : '' }}</small></div>
          <div class="sn-kpi"><small>Horário</small><b class="num">{{ A.deitarMedio || '—' }} → {{ A.acordarMedio || '—' }}</b><small class="suave">{{ regTxt(A.regularidade) }}</small></div>
        </div>
        <div class="entre"><h3 class="rotulo sem-margem">Últimas 14 noites</h3>
          <div class="sn-seg"><button :class="{ on: graf==='dur' }" @click="mudarGraf('dur')">Duração</button><button :class="{ on: graf==='hor' }" @click="mudarGraf('hor')">Horário</button></div></div>
        <div v-if="graf==='dur'" class="sn-graf">
          <em class="sn-meta" :style="{ bottom: 'calc(18px + ' + (meta / maxG) + ' * (100% - 18px))' }"><span>meta {{ fmtDur(meta) }}</span></em>
          <div v-for="g in A.grafico" :key="g.d" class="sn-col" :data-tip="g.d.split('-').reverse().slice(0,2).join('/') + ': ' + (g.dur ? fmtDur(g.dur) + (g.q ? ' · ' + '★'.repeat(g.q) : '') : 'sem registro')">
            <div class="sn-area"><i v-if="g.dur" :class="'q' + (g.q || 0)" :style="{ height: (g.dur / maxG * 100) + '%' }"></i><i v-else class="vazio"></i></div>
            <small>{{ g.d.slice(8) }}</small><small class="sn-dow">{{ DSEM[g.dow] }}</small>
          </div>
        </div>
        <div v-else class="sn-hor">
          <div class="sn-eixo"><span v-for="h in janela.horas" :key="h.t" :style="{ top: h.y + '%' }">{{ h.rot }}</span></div>
          <div class="sn-plot">
            <em v-if="mm(A.deitarMedio) != null" class="sn-ref" :style="{ top: yJ(mm(A.deitarMedio)) + '%' }"></em>
            <em v-if="mm(A.acordarMedio) != null" class="sn-ref" :style="{ top: yJ(mm(A.acordarMedio)) + '%' }"></em>
            <div v-for="g in A.grafico" :key="g.d" class="sn-hc" :data-tip="g.d.split('-').reverse().slice(0,2).join('/') + ': ' + (g.ini != null ? fmtDur(g.dur) + (g.q ? ' · ' + '★'.repeat(g.q) : '') : 'sem registro')"><i v-if="g.ini != null" :class="'q' + (g.q || 0)" :style="{ top: yJ(g.ini) + '%', height: (yJ(g.fim) - yJ(g.ini)) + '%' }"></i><i v-else class="vazio"></i></div>
          </div>
          <span></span>
          <div class="sn-rots"><span v-for="g in A.grafico" :key="g.d"><small>{{ g.d.slice(8) }}</small><small class="sn-dow">{{ DSEM[g.dow] }}</small></span></div>
        </div>
        <div class="sn-leg"><span><i class="q1"></i>ruim</span><span><i class="q3"></i>ok</span><span><i class="q5"></i>ótima</span><span><i class="vazio"></i>sem registro</span><span>{{ graf==='dur' ? '--- meta' : '--- horário médio' }}</span></div>
        <div v-if="A.insights.length || (A.melhor && A.n30 >= 5)" class="sn-ins">
          <div v-for="t in A.insights" :key="t" class="sn-insc"><span>{{ icoIns(t) }}</span><p>{{ t }}</p></div>
          <div v-if="A.melhor && A.pior && A.n30 >= 5" class="sn-insc"><span>🏆</span><p>Melhor noite: {{ fdh(A.melhor.levantou) }} · {{ fmtDur(A.melhor.dur) }}. Pior: {{ fdh(A.pior.levantou) }} · {{ fmtDur(A.pior.dur) }}.</p></div>
        </div>
      </div>
      <div class="pilha">
        <h3 class="rotulo sem-margem">Registros</h3>
        <p v-if="!semanas.length" class="vazio">Nenhuma noite registrada. Use “Vou dormir agora” ou “+ Registrar noite”.</p>
        <div v-for="(w, i) in semanas" :key="w.ini" class="sn-sem">
          <button class="sn-sem-cab" @click="abertas[w.ini] = !semAberta(w, i)"><span>{{ semAberta(w, i) ? '▾' : '▸' }} {{ w.rot }}</span><small class="suave">{{ w.nn }} {{ w.nn === 1 ? 'noite' : 'noites' }}<template v-if="w.nn"> · média {{ fmtDur(w.media) }}</template></small></button>
          <div v-if="semAberta(w, i)" class="sn-itens">
            <template v-for="x in w.itens" :key="x.tipo + (x.n ? x.n.id : x.c.id)">
              <button v-if="x.tipo==='n'" class="sn-reg" :class="{ sob: ehSob(x.n) }" @click="editar(x.n)">
                <div class="sn-reg-i"><strong>{{ fdh(x.n.levantou).split(',')[0] }} · {{ hm(x.n.deitou) }} → {{ hm(x.n.levantou) }}</strong><small><span class="sn-est-p">{{ estrelas(x.n.qualidade) }}</span>{{ x.n.despertares != null ? ' · ' + desp(x.n.despertares) : '' }}<template v-if="ehSob(x.n)"> · ⚠ sobreposta</template></small></div>
                <b class="num" :class="{ curta: x.n.dur < meta - 60 }">{{ fmtDur(x.n.dur) }}</b>
              </button>
              <button v-else class="sn-reg coch" @click="editarCochilo(x.c)"><div class="sn-reg-i"><strong>☀ Cochilo · {{ x.c.inicio }} → {{ x.c.fim }}</strong><small>{{ x.c.data.split('-').reverse().slice(0, 2).join('/') }} · não conta nas horas de sono</small></div><b class="num">{{ fmtDur(x.dur) }}</b></button>
            </template>
          </div>
        </div>
      </div>
    </div>

    <Modal v-if="ed.aberto" :titulo="ed.v.id && ed.v.levantou ? 'Noite de sono' : 'Registrar noite'" @fechar="ed.aberto=false">
      <div class="grade-2">
        <label class="campo">Deitei <input type="datetime-local" v-model="ed.v.deitou"></label>
        <label class="campo">Levantei <input type="datetime-local" v-model="ed.v.levantou"></label>
      </div>
      <p class="dica">Duração: <b>{{ fmtDur(durEd) }}</b></p>
      <div class="campo"><span>Qualidade ao acordar</span><div class="estrelas-ed"><button v-for="n in 5" :key="n" :class="{ on: n <= ed.v.qualidade }" :aria-label="n + ' estrelas'" @click="ed.v.qualidade = ed.v.qualidade===n ? 0 : n">★</button></div></div>
      <label class="campo">Acordei durante a noite (vezes) <input v-model="ed.v.despertares" inputmode="numeric"></label>
      <label class="campo">Observação (opcional) <input v-model="ed.v.obs" placeholder="ex.: café tarde, treino, estresse"></label>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
    <Modal v-if="cc.aberto" titulo="Cochilo" @fechar="cc.aberto=false">
      <label class="campo">Dia <input type="date" v-model="cc.v.data"></label>
      <div class="grade-2"><label class="campo">Início <input type="time" v-model="cc.v.inicio"></label><label class="campo">Fim <input type="time" v-model="cc.v.fim"></label></div>
      <p class="dica ajuda">Cochilos ficam à parte: não entram nas horas de sono.</p>
      <div class="acoes"><button v-if="cc.v.id" class="btn perigo" @click="excluirCochilo">Excluir</button><span class="espaco"></span><button class="btn" @click="cc.aberto=false">Cancelar</button><button class="btn primario" @click="salvarCochilo">Salvar</button></div>
    </Modal>
    <Modal v-if="me.aberto" titulo="Meta de sono" @fechar="me.aberto=false">
      <label class="campo">Horas por noite <input type="time" v-model="me.h"></label>
      <div class="acoes"><button class="btn" @click="me.aberto=false">Cancelar</button><button class="btn primario" @click="salvarMeta">Salvar</button></div>
    </Modal>
  </div>`
};
