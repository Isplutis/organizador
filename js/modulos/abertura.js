// Tela de abertura: aparece ao abrir o app. Paisagem que muda com a hora, saudação, próxima atividade e frase do dia.
// Arrastar para o lado (ou tocar em "Arraste para o Início") toca a transição do horário e revela o Início.
import { FRASES, fraseDoDia } from '../dados/frases.js';
import { ref, computed, watch, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { criarCalc, hojeStr, lerCfgAgua } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import { diasDeEstudo, ofensiva } from '../servicos/estudos-servico.js';
import * as SO from '../servicos/sono-servico.js';
import { TRANS } from './abertura-dados.js';

export { FRASES };
const hojeLocal = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const FUNDO = { amanhecer: '#171A36', dia: '#13283A', entardecer: '#1C1430', noite: '#0B1530' };
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const animLigada = () => localStorage.getItem('aberturaAnim') !== '0';
// Viradas do dia (minutos): a troca entre cenas leva 1 hora, centrada na virada.
const VIRADAS = [[300, 'noite', 'amanhecer'], [480, 'amanhecer', 'dia'], [1020, 'dia', 'entardecer'], [1140, 'entardecer', 'noite']];
export const periodo = (m) => (m >= 1140 || m < 300) ? 'noite' : m < 480 ? 'amanhecer' : m < 1020 ? 'dia' : 'entardecer';
export function mistura(m) {
  const v = VIRADAS.find(([t]) => Math.abs(m - t) < 30);
  if (!v) return { camadas: [{ k: periodo(m), op: 1 }], dom: periodo(m) };
  const p = (m - (v[0] - 30)) / 60;
  return { camadas: [{ k: v[1], op: 1 }, { k: v[2], op: +p.toFixed(3) }], dom: p >= 0.5 ? v[2] : v[1] };
}
const cache = {};
async function carregarCena(k) {
  if (!cache[k]) cache[k] = fetch('img/abertura/' + k + '.svg').then((r) => (r.ok ? r.text() : '')).catch(() => '');
  return cache[k];
}

export default {
  props: { entrando: Boolean },
  emits: ['fechar'],
  setup(props, { emit }) {
    const minAgora = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
    const agora = ref(new Date()), min = ref(minAgora());
    const tm = setInterval(() => { agora.value = new Date(); min.value = minAgora(); }, 30000);
    const mix = computed(() => mistura(min.value));
    const dom = computed(() => mix.value.dom);
    // PC (tela larga): paisagem larga, texto à esquerda, resumo do dia e transições de ponta a ponta
    const ehPc = () => innerWidth >= 900 && innerWidth / innerHeight >= 1.15;
    const pc = ref(ehPc());
    const pre = computed(() => (pc.value ? 'pc-' : ''));
    const svgs = ref({});
    const garantir = () => mix.value.camadas.forEach(async (c) => { const n = pre.value + c.k; if (!svgs.value[n]) { const t = await carregarCena(n); svgs.value = { ...svgs.value, [n]: t }; } });
    garantir();
    const tm2 = setInterval(garantir, 60000);
    // texto
    const h = computed(() => agora.value.getHours());
    const saud = computed(() => (h.value >= 5 && h.value < 12 ? 'Bom dia' : h.value >= 12 && h.value < 18 ? 'Boa tarde' : 'Boa noite'));
    const z = (n) => String(n).padStart(2, '0');
    const dataTxt = computed(() => { const d = agora.value; return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} · ${z(d.getHours())}:${z(d.getMinutes())}`; });
    const claro = computed(() => dom.value === 'dia');
    const fi = ref(FRASES.indexOf(fraseDoDia(hojeLocal())));
    const frase = computed(() => FRASES[fi.value % FRASES.length]);
    const outra = () => { fi.value += 1 + Math.floor(Math.random() * (FRASES.length - 1)); };
    // próxima atividade (mesmo cálculo do cartão do Início)
    const hoje = hojeStr();
    const atividades = vivo(() => db.atividades.toArray(), []), marcacoes = vivo(() => db.marcacoes.toArray(), []), agua = vivo(() => db.agua.toArray(), []);
    const cfg = vivo(() => lerCfgAgua(), null), viagens = vivo(() => db.viagens.toArray(), []), sessoes = vivo(() => db.sessoes.toArray(), []);
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
    const casaDados = casaVivo(), planosDia = vivo(() => DS.lerPlanos(), {}), diaCfg = vivo(() => DS.lerCfg(), DS.CFG_PADRAO);
    const calc = computed(() => { try { return cfg.value && criarCalc({ casa: casaDados.value, planos: planosDia.value, diaCfg: diaCfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: cfg.value, hoje, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value), inicio: inicioCont.value?.data || '' }); } catch { return null; } });
    const hm2 = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    const card = computed(() => {
      const c = calc.value; if (!c) return null;
      const oc = c.ocorrencias(hoje).filter((o) => !o.a.agua);
      const pend = oc.filter((o) => c.status(o, hoje) === 'p');
      if (!pend.length) return oc.length ? { etiqueta: 'TUDO EM DIA', cor: '#3FB97F', nome: 'Rotina de hoje concluída ✓', quando: '' } : null;
      const comHora = pend.filter((o) => o.hora).sort((a, b) => a.hora.localeCompare(b.hora));
      const x = comHora[0] || pend[0];
      if (x.hora && hm2(x.hora) < min.value) return { etiqueta: 'ATRASADA', cor: '#E5484D', nome: x.a.nome, quando: 'desde ' + x.hora };
      if (!x.hora) return { etiqueta: 'A SEGUIR', cor: '#FF8A5B', nome: x.a.nome, quando: 'sem horário' };
      const d = hm2(x.hora) - min.value;
      return { etiqueta: 'A SEGUIR', cor: '#FF8A5B', nome: x.a.nome, quando: x.hora + ' · daqui a ' + (d < 60 ? d + ' min' : Math.floor(d / 60) + 'h' + (d % 60 ? z(d % 60) : '')) };
    });
    // resumo do dia (só no PC, onde sobra espaço)
    const noites = vivo(() => db.sSono.toArray(), []), cochilos = vivo(() => db.sCochilos.toArray(), []), metaSono = vivo(() => SO.lerMeta(), SO.META_PADRAO);
    const duoBase = vivo(() => db.meta.get('duoBase'), null), revisao = vivo(() => DS.lerRevisao(hoje), null);
    const resumo = computed(() => {
      const c = calc.value; if (!c) return [];
      const L = [];
      try { const d = c.dia(hoje); L.push({ ic: '◔', cor: '#8FB4FF', t: 'Rotina', v: d && d.t ? Math.round(d.f / d.t * 100) + '%' : '–', s: d && d.t ? `${d.f} de ${d.t} feitas` : 'sem atividades' }); } catch { /* nada */ }
      try { const l = c.litros(hoje) || 0, m = c.cfgEm(hoje).meta || 3; L.push({ ic: '💧', cor: '#5FD3E0', t: 'Água', v: String(Math.round(l * 10) / 10).replace('.', ',') + ' L', s: 'meta ' + String(m).replace('.', ',') + ' L' + (l >= m ? ' ✓' : '') }); } catch { /* nada */ }
      try { const so = SO.analisar(noites.value, cochilos.value, metaSono.value, hoje); L.push({ ic: '☾', cor: '#B9A8FF', t: 'Sono', v: so.ultima ? SO.fmtDur(so.ultima.dur) : '–', s: so.media ? 'média ' + SO.fmtDur(so.media) : 'sem registro' }); } catch { /* nada */ }
      try { const f = new Set(marcacoes.value.filter((m) => m.atividadeId === 'duolingo' && (m.valor === 'f' || m.valor === 'o')).map((m) => m.data)); const of = ofensiva(duoBase.value, f, hoje); L.push({ ic: '文', cor: '#7FD38F', t: 'Estudos', v: f.has(hoje) ? 'Duolingo ✓' : 'Duolingo', s: (f.has(hoje) ? '' : 'pendente · ') + 'sequência ' + of + (of === 1 ? ' dia' : ' dias') }); } catch { /* nada */ }
      try { const n = c.ocorrencias(hoje).filter((o) => o.atrasada && c.status(o, hoje) === 'p').length; L.push({ ic: '⌂', cor: '#F5C542', t: 'Casa', v: n ? n + (n === 1 ? ' vencida' : ' vencidas') : 'em dia ✓', s: n ? 'tarefas atrasadas' : 'nenhuma atrasada' }); } catch { /* nada */ }
      const hh = h.value;
      if (hh >= 19 || hh < 4) L.push({ ic: '✎', cor: '#FF8A5B', t: 'Revisão da noite', v: revisao.value?.feita ? 'feita ✓' : 'pendente', s: revisao.value?.feita ? 'bom descanso' : 'feche o dia antes de dormir' });
      else L.push({ ic: '☀', cor: '#FF8A5B', t: 'Planejar o dia', v: planosDia.value?.[hoje] && !planosDia.value[hoje].dispensado ? 'feito ✓' : 'pendente', s: planosDia.value?.[hoje] && !planosDia.value[hoje].dispensado ? 'dia planejado' : 'responda o Bom dia' });
      return L;
    });
    // palco 390×844 ajustado à tela (as transições foram desenhadas nessa medida)
    const esc = ref(1), mx = ref(0), my = ref(0), largo = ref(false);
    const medir = () => {
      if (fase.value === 'ab') { const v = ehPc(); if (v !== pc.value) { pc.value = v; garantir(); } }
      largo.value = pc.value && innerWidth / innerHeight > 1.9;
      if (pc.value) { esc.value = largo.value ? innerHeight / 900 : Math.max(innerWidth / 1600, innerHeight / 900); mx.value = Math.max(0, (1600 - innerWidth / esc.value) / 2); my.value = Math.max(0, (900 - innerHeight / esc.value) / 2); }
      else { esc.value = Math.min(innerWidth / 390, innerHeight / 844); mx.value = my.value = 0; }
    };
    const palco = computed(() => ({ transform: `translate(-50%,-50%) scale(${esc.value})`, '--e': esc.value, '--mx': mx.value + 'px', '--my': my.value + 'px' }));
    // transição
    const anim = false; // animações de transição removidas a pedido (03/12/2026): só esmaece, no celular e no PC
    const fase = ref('ab'), trans = ref(dom.value);
    medir(); addEventListener('resize', medir);
    // no PC não há animação de transição: só a paisagem, que esmaece ao seguir
    const animar = computed(() => anim && !pc.value);
    const TR = computed(() => TRANS);
    watch(dom, (k) => { if (fase.value === 'ab') trans.value = k; });
    // as peças da transição já ficam prontas (escondidas) e as imagens já carregadas, para não engasgar no início
    const fx = computed(() => (animar.value ? TR.value[trans.value].html : ''));
    const precarregar = (k) => (TR.value[k].html.match(/img\/abertura\/[\w.-]+\.webp/g) || []).concat('img/abertura/' + pre.value + k + '.webp').forEach((u) => { const im = new Image(); im.src = u; im.decode?.().catch(() => {}); });
    if (animar.value) precarregar(trans.value); watch([trans, pc], () => animar.value && precarregar(trans.value));
    let tFim = null;
    const arrasto = ref(0), segurando = ref(false);
    function ir() {
      if (fase.value !== 'ab' || questionario.value) return;
      document.body.classList.remove('com-abertura');
      arrasto.value = 0; segurando.value = false;
      fase.value = 'indo';
      const dur = animar.value ? TR.value[trans.value].dur * 1000 : 450;
      tFim = setTimeout(() => emit('fechar'), dur + 60);
    }
    let x0 = null, y0 = 0;
    // arrastar: captura o dedo (o gesto não se perde ao passar por cima da frase ou do botão), aceita arrasto curto ou "peteleco" rápido
    // a captura só começa quando o gesto vira arrasto, para os toques na frase e no botão continuarem funcionando
    let t0 = 0, arrastou = false;
    const pDown = (e) => { if (fase.value !== 'ab') return; x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); arrastou = false; segurando.value = true; };
    const pMove = (e) => { if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; if (Math.abs(dx) > 8 && !arrastou) { arrastou = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ } } if (Math.abs(dy) > 80 && Math.abs(dx) < 30) { x0 = null; arrasto.value = 0; segurando.value = false; return; } arrasto.value = Math.min(0, dx) / esc.value; };
    const pUp = (e) => { if (x0 == null) return; const dx = (e?.clientX ?? x0) - x0, rapido = Date.now() - t0 < 350 && dx < -25; x0 = null; segurando.value = false; if (arrasto.value < -40 || rapido) ir(); else arrasto.value = 0; };
    const toque = (fn) => () => { if (arrastou) { arrastou = false; return; } fn(); };
    // Bom dia / Revisão da noite aparecem por cima da abertura; para seguir ao Início é preciso concluir ou pular.
    const questionario = ref(false); let tQ = null;
    const aoQuestionario = (e) => {
      if (e.detail.aberto) { questionario.value = true; return; }
      if (!questionario.value) return;
      questionario.value = false; clearTimeout(tQ); tQ = setTimeout(ir, 350);
    };
    const tecla = (e) => { if (questionario.value) return; if (['ArrowRight', 'ArrowLeft', 'Enter', 'Escape', ' '].includes(e.key)) { e.preventDefault(); ir(); } };
    onMounted(() => {
      addEventListener('keydown', tecla); addEventListener('questionario', aoQuestionario);
      document.body.classList.add('com-abertura');
      for (const ms of [400, 1200, 2500]) setTimeout(() => window.dispatchEvent(new CustomEvent('conferir-questionario', { detail: { abertura: true } })), ms);
    });
    onUnmounted(() => { clearInterval(tm); clearInterval(tm2); clearTimeout(tFim); clearTimeout(tQ); removeEventListener('resize', medir); removeEventListener('keydown', tecla); removeEventListener('questionario', aoQuestionario); document.body.classList.remove('com-abertura'); });
    const estiloIn = computed(() => ({ background: FUNDO[dom.value], transform: fase.value === 'ab' && arrasto.value ? `translateX(${(arrasto.value * 0.35).toFixed(1)}px)` : null, transition: segurando.value ? 'none' : null }));
    return { animar, questionario, pc, largo, pre, resumo, mix, dom, svgs, saud, dataTxt, claro, frase, outra, card, palco, fase, trans, fx, ir, pDown, pMove, pUp, toque, estiloIn, anim, entrando: computed(() => props.entrando) };
  },
  template: `
  <div class="abt" :class="[pc ? 'abt-pc' : 'abt-cel', { largo }, animar ? 'tr-' + trans : 'simples', 'f-' + fase, { entra: entrando }]" role="dialog" aria-label="Tela de abertura"
       @pointerdown="pDown" @pointermove="pMove" @pointerup="pUp" @pointercancel="pUp">
    <div class="abt-fundo" :style="{ backgroundColor: '#0B1530', backgroundImage: 'url(img/abertura/' + pre + dom + '.webp)' }"></div>
    <div class="abt-palco" :style="palco">
      <div class="ab"><div class="ab-in" :style="estiloIn">
        <div v-for="c in mix.camadas" :key="pre + c.k" class="viva" :style="{ opacity: c.op }" v-html="svgs[pre + c.k] || ''"></div>
        <img class="r" :src="'img/abertura/' + pre + trans + '.webp'" alt="">
        <h1 class="g1" :style="{ color: claro ? '#0F2236' : '#fff' }">{{ saud }}, Bernardo</h1>
        <p class="data" :style="{ color: claro ? '#25415E' : '#E2E6F5' }">{{ dataTxt }}</p>
        <div v-if="card" class="agora"><div class="lb" :style="{ color: card.cor }"><i class="pt" :style="{ background: card.cor }"></i>{{ card.etiqueta }}</div>
          <div class="lin"><b>{{ card.nome }}</b><span>{{ card.quando }}</span></div></div>
        <div v-if="pc && resumo.length" class="resumo"><div v-for="r in resumo" :key="r.t" class="rs"><span class="rs-t" :style="{ color: r.cor }">{{ r.ic }} {{ r.t }}</span><b>{{ r.v }}</b><small>{{ r.s }}</small></div></div>
        <button class="frase" @click.stop="toque(outra)()" aria-label="Mostrar outra frase"><span>“{{ frase.t }}”</span><em v-if="frase.a">— {{ frase.a }}</em><small>↻ toque para outra frase</small></button>
        <button class="arraste" @click.stop="toque(ir)()" aria-label="Ir para o Início"><span class="dots"><i class="on"></i><i></i></span><span class="seta" v-if="questionario">Responda ou pule para seguir</span><span class="seta" v-else>{{ pc ? 'Arraste ou pressione → para o Início' : 'Arraste para o Início' }} <b>›</b></span></button>
      </div></div>
      <div class="fxs" v-html="fx"></div>
    </div>
  </div>`
};
