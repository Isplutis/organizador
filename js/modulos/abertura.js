// Tela de abertura: aparece ao abrir o app. Paisagem que muda com a hora, saudação, próxima atividade e frase do dia.
// Arrastar para o lado (ou tocar em "Arraste para o Início") toca a transição do horário e revela o Início.
import { ref, computed, watch, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { criarCalc, hojeStr, lerCfgAgua } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import { diasDeEstudo } from '../servicos/estudos-servico.js';
import { TRANS } from './abertura-dados.js';

export const FRASES = ['Um passo de cada vez ainda é caminhar.', 'Feito é melhor que perfeito.', 'O dia de hoje é a única coisa que você controla.', 'Pequenas vitórias também contam.',
  'Comece pelo mais fácil. O resto vem junto.', 'Constância vence intensidade.', 'Você não precisa de motivação, só do primeiro minuto.', 'Cuide de você como cuida das suas coisas.'];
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
    const svgs = ref({});
    const garantir = () => mix.value.camadas.forEach(async (c) => { if (!svgs.value[c.k]) { const t = await carregarCena(c.k); svgs.value = { ...svgs.value, [c.k]: t }; } });
    garantir();
    const tm2 = setInterval(garantir, 60000);
    // texto
    const h = computed(() => agora.value.getHours());
    const saud = computed(() => (h.value >= 5 && h.value < 12 ? 'Bom dia' : h.value >= 12 && h.value < 18 ? 'Boa tarde' : 'Boa noite'));
    const z = (n) => String(n).padStart(2, '0');
    const dataTxt = computed(() => { const d = agora.value; return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} · ${z(d.getHours())}:${z(d.getMinutes())}`; });
    const claro = computed(() => dom.value === 'dia');
    const fi = ref(Math.floor(Math.random() * FRASES.length));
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
    // palco 390×844 ajustado à tela (as transições foram desenhadas nessa medida)
    const esc = ref(1);
    const medir = () => { esc.value = Math.min(innerWidth / 390, innerHeight / 844); };
    medir(); addEventListener('resize', medir);
    const palco = computed(() => ({ transform: `translate(-50%,-50%) scale(${esc.value})`, '--e': esc.value }));
    // transição
    const anim = animLigada();
    const fase = ref('ab'), trans = ref(dom.value);
    watch(dom, (k) => { if (fase.value === 'ab') trans.value = k; });
    // as peças da transição já ficam prontas (escondidas) e as imagens já carregadas, para não engasgar no início
    const fx = computed(() => (anim ? TRANS[trans.value].html : ''));
    const precarregar = (k) => (TRANS[k].html.match(/img\/abertura\/[\w.-]+\.webp/g) || []).concat('img/abertura/' + k + '.webp').forEach((u) => { const im = new Image(); im.src = u; im.decode?.().catch(() => {}); });
    if (anim) precarregar(trans.value); watch(trans, (k) => anim && precarregar(k));
    let tFim = null;
    const arrasto = ref(0), segurando = ref(false);
    function ir() {
      if (fase.value !== 'ab') return;
      arrasto.value = 0; segurando.value = false;
      fase.value = 'indo';
      const dur = anim ? TRANS[trans.value].dur * 1000 : 450;
      tFim = setTimeout(() => emit('fechar'), dur + 60);
    }
    let x0 = null, y0 = 0;
    const pDown = (e) => { if (fase.value !== 'ab') return; x0 = e.clientX; y0 = e.clientY; segurando.value = true; };
    const pMove = (e) => { if (x0 == null) return; const dx = e.clientX - x0; if (Math.abs(e.clientY - y0) > 60 && Math.abs(dx) < 30) { x0 = null; arrasto.value = 0; segurando.value = false; return; } arrasto.value = Math.min(0, dx) / esc.value; };
    const pUp = () => { if (x0 == null) return; x0 = null; segurando.value = false; if (arrasto.value < -60) ir(); else arrasto.value = 0; };
    const tecla = (e) => { if (['ArrowRight', 'ArrowLeft', 'Enter', 'Escape', ' '].includes(e.key)) { e.preventDefault(); ir(); } };
    onMounted(() => addEventListener('keydown', tecla));
    onUnmounted(() => { clearInterval(tm); clearInterval(tm2); clearTimeout(tFim); removeEventListener('resize', medir); removeEventListener('keydown', tecla); });
    const estiloIn = computed(() => ({ background: FUNDO[dom.value], transform: fase.value === 'ab' && arrasto.value ? `translateX(${(arrasto.value * 0.35).toFixed(1)}px)` : null, transition: segurando.value ? 'none' : null }));
    return { mix, dom, svgs, saud, dataTxt, claro, frase, outra, card, palco, fase, trans, fx, ir, pDown, pMove, pUp, estiloIn, anim, entrando: computed(() => props.entrando) };
  },
  template: `
  <div class="abt" :class="[anim ? 'tr-' + trans : 'simples', 'f-' + fase, { entra: entrando }]" role="dialog" aria-label="Tela de abertura"
       @pointerdown="pDown" @pointermove="pMove" @pointerup="pUp" @pointercancel="pUp">
    <div class="abt-fundo" :style="{ backgroundColor: '#0B1530', backgroundImage: 'url(img/abertura/' + dom + '.webp)' }"></div>
    <div class="abt-palco" :style="palco">
      <div class="ab"><div class="ab-in" :style="estiloIn">
        <div v-for="c in mix.camadas" :key="c.k" class="viva" :style="{ opacity: c.op }" v-html="svgs[c.k] || ''"></div>
        <img class="r" :src="'img/abertura/' + trans + '.webp'" alt="">
        <h1 class="g1" :style="{ color: claro ? '#0F2236' : '#fff' }">{{ saud }}, Bernardo</h1>
        <p class="data" :style="{ color: claro ? '#25415E' : '#E2E6F5' }">{{ dataTxt }}</p>
        <div v-if="card" class="agora"><div class="lb" :style="{ color: card.cor }"><i class="pt" :style="{ background: card.cor }"></i>{{ card.etiqueta }}</div>
          <div class="lin"><b>{{ card.nome }}</b><span>{{ card.quando }}</span></div></div>
        <button class="frase" @click.stop="outra" @pointerdown.stop aria-label="Mostrar outra frase"><span>“{{ frase }}”</span><small>↻ toque para outra frase</small></button>
        <button class="arraste" @click.stop="ir" @pointerdown.stop aria-label="Ir para o Início"><span class="dots"><i class="on"></i><i></i></span><span class="seta">Arraste para o Início <b>›</b></span></button>
      </div></div>
      <div class="fxs" v-html="fx"></div>
    </div>
  </div>`
};
