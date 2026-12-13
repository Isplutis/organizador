// MAPA DA JORNADA: a carta do batedor em 3D (v2.12.0), região por região, com o mapa ilustrado como modo leve. Toque num posto para ver a história, a transmissão e o desafio.
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from '../../lib/vue.esm-browser.prod.js';
import { AREAS } from './config.js';
import { ultimaPrevisao, naHora, tempo } from '../servicos/clima-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { somLigado } from './sons.js';
import { jogoVivo } from './jogo-servico.js';
import { diasPosto, desafiosPosto, NOMES_POSTOS, POSTOS_VALE, POSTO_DIAS, POSTO_MORAL, DESAFIO_POSTO, DESAFIO, REGIOES, MORAL } from './config.js';
import { REGIOES_LORE, LORES as LORES_F } from '../dados/lore-postos.js';
const LORES = LORES_F(); // as 10 regiões têm mapa

const COR_REG = ['#C9B48A', '#8C8270', '#5D8794', '#4E6B3A', '#B05A50', '#A0603A', '#5A5A66', '#C8A86A', '#7A8A92', '#AEBDBA'];

export default {
  emits: ['ir'],
  setup() {
    const { estado: E, jogo } = jogoVivo();
    const P = computed(() => E.value?.postoInfo || null);
    const regVer = ref(null); // região escolhida na lista (só as já abertas)
    const regMapa = computed(() => Math.min(LORES.length - 1, regVer.value ?? P.value?.regiao ?? 0)); // região mostrada no mapa
    const noVale = computed(() => regMapa.value === 0);
    const atual = computed(() => (P.value?.chegou ? 10 : (P.value?.regiao ?? 0) === regMapa.value ? (P.value?.idx ?? 0) : 10)); // região já passada: todos conquistados
    const postos = computed(() => LORES[regMapa.value].map((v, i) => ({ i, nome: NOMES_POSTOS[regMapa.value][i], x: v.x / 354 * 100, y: v.y / 620 * 100, st: i < atual.value ? 'feito' : i === atual.value ? 'atual' : 'bloq' })));
    const estrada = computed(() => 'M' + LORES[regMapa.value].map((v) => v.x + ' ' + v.y).join(' L'));
    const sel = ref(null);
    watch(atual, (a) => { if (sel.value == null) sel.value = Math.min(a, 9); }, { immediate: true });
    const info = computed(() => {
      const i = sel.value ?? 0, p = postos.value[i], v = LORES[regMapa.value][i], aberto = p.st !== 'bloq';
      const extras = desafiosPosto(regMapa.value, i).map((s) => DESAFIO[s]?.nome).filter(Boolean);
      const dias = diasPosto(regMapa.value, i), lim = POSTO_MORAL.base + POSTO_MORAL.porRegiao * regMapa.value; // o limite sobe +2 por região
      return {
        ...p, aberto, diario: aberto ? v.diario : 'Ainda não explorado. Conquiste o posto anterior para chegar até aqui.',
        radio: aberto ? v.radio : '', trad: aberto ? v.trad : '',
        desafio: `${dias} dias com moral ${lim} ou mais (não precisam ser seguidos)` + (extras.length ? ' + ' + extras.join(' e ') : ''),
        estado: p.st === 'feito' ? 'CONQUISTADO' : p.st === 'atual' ? 'VOCÊ ESTÁ AQUI' : 'A EXPLORAR',
        cor: p.st === 'feito' ? '#F2A24A' : p.st === 'atual' ? '#FFE2A0' : '#B3AA9C',
        prog: p.st === 'atual' && E.value ? { n: E.value.postoInfo.progresso, t: dias } : null
      };
    });
    const regioes = computed(() => REGIOES.map((n, i) => ({ n, i, cor: COR_REG[i], atual: (P.value?.regiao ?? 0) === i, aberta: i <= (P.value?.regiao ?? 0), lore: REGIOES_LORE[i] })));
    const faixa = computed(() => { const m = E.value?.moralSemana; return m == null ? null : m >= MORAL.firme ? ['Firme', '#8FC27A'] : m >= MORAL.abalada ? ['Abalada', '#F2C14A'] : ['Crítica', '#E8695C']; });
    const corReg = computed(() => COR_REG[regMapa.value]);

    // ---------- carta 3D ----------
    const ler = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
    const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* */ } };
    const modo = ref(ler('mapaModo', '3d')), caixa = ref(null), agulha = ref(null), pronto = ref(false), falhou = ref(false), cheia = ref(false), intro = ref(false);
    const aviso = ref(''), toque = ref(null), horaAuto = ref(true), hora = ref('');
    let mapa = null, tAviso = 0;
    const horaReal = () => { const h = new Date().getHours(); return h >= 5 && h < 8 ? 'amanhecer' : h >= 8 && h < 17 ? 'dia' : h >= 17 && h < 19 ? 'entardecer' : 'noite'; };
    const climaReal = () => { const p = ultimaPrevisao(), h = p && naHora(p, hojeStr(), new Date().toTimeString().slice(0, 5)); if (!h) return { c: 'limpo', txt: '' };
      const c = +h.code, tp = tempo(c); return { c: c >= 51 && c !== 71 && c < 77 || c >= 80 ? 'chuva' : c === 45 || c === 48 ? 'neblina' : 'limpo', txt: h.temp + '° · ' + tp.jn.toUpperCase() }; };
    const clima = ref(climaReal());
    const dadosMapa = () => ({ regiao: regMapa.value, atual: atual.value, lore: LORES[regMapa.value], hora: hora.value, clima: clima.value.c, imgs: { bernardo: 'img/jogo/bernardo.webp', lavinia: 'img/jogo/lavinia.webp', lua: 'img/jogo/lua.webp' } });
    const avisar = (t) => { aviso.value = t; clearTimeout(tAviso); tAviso = setTimeout(() => { aviso.value = ''; }, 2800); };
    const globalDe = () => (P.value?.chegou ? 100 : (P.value?.regiao ?? 0) * 10 + (P.value?.idx ?? 0));
    async function abrir3D() {
      if (mapa || modo.value !== '3d' || !caixa.value || !P.value) return;
      try {
        const m = await import('./mapa3d.js');
        if (!m.temWebGL()) throw new Error('sem webgl');
        hora.value = horaReal();
        mapa = await m.criarMapa3D(caixa.value, {
          aoTocar: (i, st) => { sel.value = i; toque.value = { i, st }; },
          aoIntro: (v) => { intro.value = v; },
          aoGirar: (a) => agulha.value?.setAttribute('transform', `rotate(${(-a * 180 / Math.PI).toFixed(1)} 29 29)`)
        });
        if (modo.value !== '3d') { mapa.destruir(); mapa = null; return; }
        const primeira = !sessionStorage.getItem('mapa3dIntro'); sessionStorage.setItem('mapa3dIntro', '1');
        mapa.mostrar(dadosMapa(), { introducao: primeira });
        pronto.value = true; chegada();
      } catch (e) { console.warn('mapa 3D', e); falhou.value = true; modo.value = 'leve'; }
    }
    // chegou a um posto novo (ou a Névoa avançou) desde a última visita: a Névoa se mexe e o rádio sintoniza
    function chegada() {
      const g = globalDe(), visto = +ler('mapa3dVisto', g); gravar('mapa3dVisto', g);
      if (visto === g || regVer.value != null) return;
      const som = somLigado(), rAnt = Math.floor(visto / 10), rAgora = Math.floor(g / 10);
      if (rAnt === rAgora && rAgora === regMapa.value) { setTimeout(() => mapa?.mover(visto % 10, g % 10, som), 900); }
      else if (som) mapa.sintonizar();
      avisar(g > visto ? (rAgora > rAnt ? 'NOVA REGIÃO: ' + (REGIOES[rAgora] || 'O FAROL').toUpperCase() : 'A NÉVOA RECUOU') : 'A NÉVOA AVANÇOU');
    }
    function fechar3D() { if (mapa) { mapa.destruir(); mapa = null; } pronto.value = false; cheia.value = false; }
    function trocarModo(m) { modo.value = m; gravar('mapaModo', m); if (m === '3d') { falhou.value = false; nextTick(abrir3D); } else fechar3D(); }
    function trocarHora() { const ordem = ['auto', 'amanhecer', 'dia', 'entardecer', 'noite'], i = (ordem.indexOf(horaAuto.value ? 'auto' : hora.value) + 1) % ordem.length;
      horaAuto.value = ordem[i] === 'auto'; hora.value = horaAuto.value ? horaReal() : ordem[i];
      mapa?.tempo(hora.value, clima.value.c, horaAuto.value); }
    const verRegiao = (i) => { if (i > (P.value?.regiao ?? 0)) return; regVer.value = i === (P.value?.regiao ?? 0) ? null : i; toque.value = null; sel.value = atual.value >= 10 ? 9 : atual.value; scrollTo({ top: 0, behavior: 'smooth' }); };
    watch(regMapa, () => { if (mapa) mapa.mostrar(dadosMapa()); });
    watch(() => P.value && globalDe(), (g, a) => { if (a == null && g != null) nextTick(abrir3D); else if (mapa && g !== a) { mapa.mostrar(dadosMapa()); chegada(); } });
    onMounted(() => nextTick(abrir3D));
    onBeforeUnmount(() => { fechar3D(); clearTimeout(tAviso); });
    const focarAtual = () => { const i = Math.min(9, atual.value); sel.value = i; toque.value = { i, st: atual.value >= 10 ? 'feito' : 'atual' }; mapa?.focar(i); };
    const lerDiario = () => { cheia.value = false; nextTick(() => document.querySelector('.mp-info')?.scrollIntoView({ behavior: 'smooth' })); };
    const nivel = computed(() => E.value?.nivel || null);
    const recursos = computed(() => Object.values(AREAS).map((a) => ({ n: a.rnome, cor: a.cor, v: Math.round(E.value?.recursos?.[a.recurso] || 0) })));
    const radio = computed(() => {
      const l = [], p = P.value, v = LORES[regMapa.value]?.[Math.min(9, atual.value)];
      if (p && !p.chegou) l.push(`CARTA DO BATEDOR: posto ${p.idx + 1} de 10 · ${p.progresso} de ${diasPosto(p.regiao, p.idx)} dias com moral ${POSTO_MORAL.base + POSTO_MORAL.porRegiao * p.regiao}+`);
      if (faixa.value) l.push(`Moral da semana: ${faixa.value[0].toLowerCase()} (${E.value.moralSemana})`);
      if (clima.value.txt) l.push('Céu de agora: ' + clima.value.txt.toLowerCase());
      if (v?.radio && regMapa.value === (p?.regiao ?? 0)) l.push(v.radio);
      l.push(REGIOES_LORE[regMapa.value]);
      return l;
    });
    // com "reduzir movimento" ligado no sistema (comum no Windows), a faixa não rola: troca de linha a cada 6 s
    const semRolar = matchMedia('(prefers-reduced-motion: reduce)').matches, linhaR = ref(0);
    const tLinha = semRolar ? setInterval(() => { linhaR.value++; }, 6000) : 0;
    onBeforeUnmount(() => clearInterval(tLinha));
    const radioTxt = computed(() => (semRolar ? radio.value[linhaR.value % radio.value.length] : radio.value.join('   ///   ')));
    const toqueInfo = computed(() => { const t = toque.value; if (!t) return null; const nv = t.st === 'nevoa';
      return { et: nv ? 'SOB A NÉVOA' : t.st === 'atual' ? 'VOCÊ ESTÁ AQUI' : 'POSTO ALCANÇADO', nome: nv ? 'Posto ' + (t.i + 1) : NOMES_POSTOS[regMapa.value][t.i],
        txt: nv ? 'O rádio não pega nada daqui. Só se revela quando você chegar.' : '', img: nv ? null : 'img/postos/p' + (regMapa.value * 10 + t.i) + '.webp' }; });
    return { regMapa, E, jogo, P, postos, sel, info, regioes, faixa, noVale, MORAL, estrada, corReg, nomeReg: computed(() => REGIOES[regMapa.value]),
      modo, caixa, agulha, pronto, falhou, cheia, intro, aviso, toqueInfo, toque, horaAuto, hora, clima, nivel, recursos, radioTxt, semRolar, regVer,
      trocarModo, trocarHora, verRegiao, focarAtual, lerDiario, pularIntro: () => mapa?.pularIntro() };
  },
  template: `
  <section class="mp">
    <p v-if="jogo && !jogo.inicio" class="vazio">O mapa abre quando a jornada começa (Refúgio › Começar a jornada).</p>
    <template v-else>
    <header class="mp-cab">
      <div><span class="tj-et">REGIÃO {{ regMapa + 1 }} DE 10</span><h2>{{ nomeReg }}</h2>
        <small v-if="regVer != null">Região já atravessada · <button class="lnk" @click="verRegiao(P.regiao)">voltar para onde estou</button></small>
        <small v-else>{{ P ? (P.chegou ? 'Você chegou ao Farol' : 'Posto ' + (P.idx + 1) + ' de 10') : '' }}</small></div>
      <span v-if="faixa" class="mp-moral" :style="{ color: faixa[1] }">{{ faixa[0].toUpperCase() }} · {{ E.moralSemana }}</span>
    </header>
    <div v-if="E && E.nevoa" class="tj-nevoa"><b>A Névoa avançou.</b> Você recuou um posto. Faça {{ MORAL.resgateDias }} dias seguidos com moral {{ MORAL.resgateMin }} ou mais para recuperar.</div>
    <div v-if="modo === '3d'" ref="caixa" class="m3d" :class="{ cheia, intro }">
      <i class="m3d-crt"></i><i class="m3d-c c1"></i><i class="m3d-c c2"></i><i class="m3d-c c3"></i><i class="m3d-c c4"></i>
      <div class="m3d-topo esc">
        <div class="m3d-tit"><small>CARTA DO BATEDOR · REGIÃO {{ regMapa + 1 }}</small><b>{{ nomeReg.toUpperCase() }}</b><span>{{ P?.chegou ? 'NO FAROL' : regVer != null ? 'ATRAVESSADA' : 'POSTO ' + ((P?.idx ?? 0) + 1) + '/10' }}</span></div>
        <div class="m3d-dir">
          <svg class="m3d-bus" viewBox="0 0 58 58" role="img" aria-label="Bússola"><circle cx="29" cy="29" r="26" fill="rgba(14,12,10,.72)" stroke="rgba(242,162,74,.6)" stroke-width="1.5"/><g ref="agulha"><path d="M29 7 L33 29 L29 26 L25 29 Z" fill="#F2A24A"/><path d="M29 51 L33 29 L29 32 L25 29 Z" fill="#6b6256"/></g><text x="29" y="6" text-anchor="middle" font-size="6" font-weight="600" fill="#FFC27A">N</text></svg>
          <div class="m3d-clima">{{ clima.txt || 'SEM PREVISÃO' }}<br>{{ hora.toUpperCase() }}{{ horaAuto ? ' · HORA REAL' : '' }}</div>
        </div>
      </div>
      <div v-if="E" class="m3d-sob esc" aria-label="Painel do sobrevivente">
        <template v-if="E.moralSemana != null"><div class="l"><span>MORAL</span><b>{{ E.moralSemana }}</b></div><div class="barra"><i :style="{ width: Math.min(100, E.moralSemana) + '%', background: faixa?.[1] }"></i></div></template>
        <template v-if="nivel"><div class="l"><span>NÍVEL {{ nivel.nivel }}</span><b>{{ nivel.xpNoNivel }}/{{ nivel.xpProx }}</b></div><div class="barra"><i :style="{ width: nivel.pct + '%', background: '#7FCB9B' }"></i></div></template>
        <div class="m3d-rec" :aria-label="recursos.map((r) => r.n + ' ' + r.v).join(', ')"><span v-for="r in recursos" :key="r.n" :title="r.n"><i :style="{ background: r.cor }"></i>{{ r.v }}</span></div>
      </div>
      <div v-if="toqueInfo" class="m3d-painel" role="status" aria-live="polite">
        <small>{{ toqueInfo.et }}</small><b>{{ toqueInfo.nome }}</b><img v-if="toqueInfo.img" :src="toqueInfo.img" alt=""><p v-if="toqueInfo.txt">{{ toqueInfo.txt }}</p>
        <button v-if="toqueInfo.img" class="m3d-ler" @click="lerDiario">Ler o diário ↓</button>
        <button class="m3d-x" aria-label="Fechar" @click="toque = null">×</button>
      </div>
      <div class="m3d-aviso" :class="{ on: aviso }" aria-live="assertive">{{ aviso }}</div>
      <div class="m3d-radio esc" :class="{ parado: semRolar }"><b>● AO VIVO</b><div><span>{{ radioTxt }}</span></div></div>
      <div class="m3d-acoes esc">
        <button @click="trocarHora">{{ horaAuto ? 'Hora real' : hora }}</button>
        <button @click="focarAtual">Posto atual</button>
        <button :aria-pressed="cheia" @click="cheia = !cheia">{{ cheia ? 'Sair da tela' : 'Tela cheia' }}</button>
        <button @click="trocarModo('leve')">Ilustrado</button>
      </div>
      <button v-if="intro" class="m3d-pular" @click="pularIntro">PULAR SOBREVOO</button>
      <div v-if="!pronto" class="m3d-carr">SINTONIZANDO A CARTA…</div>
    </div>
    <template v-else>
    <p v-if="falhou" class="dica">Este aparelho não abriu o mapa 3D, então ele aparece ilustrado.</p>
    <button v-else class="bt sec m3d-volta" @click="trocarModo('3d')">Ver a carta em 3D</button>
    <div class="mp-mapa">
      <img v-if="!noVale" :src="'img/jogo/mapa-r' + (regMapa + 1) + '.webp'" :alt="'Mapa ilustrado da região ' + nomeReg + ': o caminho sobe do sul ao norte pelos 10 postos'">
      <img v-else src="img/jogo/mapa-vale.webp" alt="Mapa ilustrado do Vale: a torre ao sul, o lago, a estrada, a vila em ruínas, a antena e a serra coberta pela Névoa ao norte">
      <button v-for="p in postos" :key="p.i" class="mp-pt" :class="[p.st, { sel: sel === p.i }]" :style="{ left: p.x + '%', top: p.y + '%' }"
        :aria-label="'Posto ' + (p.i + 1) + ': ' + p.nome" :aria-pressed="sel === p.i" @click="sel = p.i">
        <span v-if="p.st === 'atual'" class="mp-grupo"><img src="img/jogo/lavinia.webp" alt=""><img src="img/jogo/lua.webp" alt=""></span><span v-else>{{ p.i + 1 }}</span>
      </button>
    </div>
    </template>
    <div class="mp-leg"><span><i class="feito"></i>Conquistado</span><span><i class="atual"></i>Você, Lavinia e a Lua</span><span><i class="bloq"></i>A explorar</span></div>
    <section class="mp-info">
      <div class="fc-cab"><span class="tj-et" :style="{ color: info.cor }">POSTO {{ info.i + 1 }} · {{ info.estado }}</span><small>toque nos postos</small></div>
      <h3>{{ info.nome }}</h3>
      <p class="mp-diario">"{{ info.diario }}"</p>
      <p v-if="info.radio" class="mp-radio">📻 {{ info.radio }}<small v-if="info.trad">Tradução: {{ info.trad }}</small></p>
      <div class="mp-des"><span class="tj-et" style="color:#B3AA9C">DESAFIO</span><b>{{ info.desafio }}</b>
        <template v-if="info.prog"><div class="tj-pts"><i v-for="n in info.prog.t" :key="n" :class="{ on: n <= info.prog.n }"></i></div><small>{{ info.prog.n }} de {{ info.prog.t }} dias</small></template></div>
    </section>
    <h3 class="mp-tit">A jornada até o Farol</h3>
    <div class="mp-reg">
      <div v-for="r in regioes" :key="r.i" class="mp-r" :class="{ atual: r.atual, off: !r.aberta, ver: r.i === regMapa }" :role="r.aberta ? 'button' : null" :tabindex="r.aberta ? 0 : null"
        @click="verRegiao(r.i)" @keydown.enter="verRegiao(r.i)">
        <span class="mp-r-img" :style="{ background: r.aberta ? 'linear-gradient(180deg,rgba(11,13,16,0),rgba(11,13,16,.6)), url(img/jogo/' + (r.i ? 'cena-r' + (r.i + 1) : 'vale') + '.webp) center / cover' : 'linear-gradient(160deg,' + r.cor + '66,#15181A)' }">{{ r.aberta ? '' : '🔒' }}</span>
        <small>REGIÃO {{ String(r.i + 1).padStart(2, '0') }}</small><b>{{ r.n }}</b><em v-if="r.aberta">{{ r.lore }}</em>
      </div>
    </div>
    </template>
  </section>`
};
