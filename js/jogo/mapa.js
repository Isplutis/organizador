// MAPA DA JORNADA: a carta do batedor em 3D (v2.12.0), região por região, com o mapa ilustrado como modo leve. Toque num posto para ver a história, a transmissão e o desafio.
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from '../../lib/vue.esm-browser.prod.js';
import { AREAS } from './config.js';
import { ultimaPrevisao, naHora, tempo } from '../servicos/clima-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { jogoVivo } from './jogo-servico.js';
import { diasPosto, desafiosPosto, NOMES_POSTOS, POSTO_MORAL, DESAFIO, REGIOES, MORAL } from './config.js';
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
    // v2.17.0: o 3D ocupa a aba inteira (entre o cabeçalho do app e a barra de baixo); posto e regiões abrem em gavetas
    const gaveta = ref(''), alturaTela = ref('70vh');
    const medirTela = () => { const el = caixa.value; if (!el) return; const nav = document.querySelector('nav.menu'), r = nav?.getBoundingClientRect(), navH = r && r.top > innerHeight / 2 ? r.height : 0;
      alturaTela.value = Math.max(420, innerHeight - el.getBoundingClientRect().top - window.scrollY - navH) + 'px'; };
    addEventListener('resize', medirTela); onBeforeUnmount(() => removeEventListener('resize', medirTela));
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
          aoTocar: (i) => { sel.value = i; gaveta.value = 'posto'; },
          aoIntro: (v) => { intro.value = v; },
          aoGirar: (a) => agulha.value?.setAttribute('transform', `rotate(${(-a * 180 / Math.PI).toFixed(1)} 29 29)`)
        });
        if (modo.value !== '3d') { mapa.destruir(); mapa = null; return; }
        const primeira = !sessionStorage.getItem('mapa3dIntro'); sessionStorage.setItem('mapa3dIntro', '1');
        mapa.mostrar(dadosMapa(), { introducao: primeira });
        pronto.value = true; chegada();
      } catch (e) { console.warn('mapa 3D', e); falhou.value = true; modo.value = 'leve'; }
    }
    // chegou a um posto novo (ou a Névoa avançou) desde a última visita: a Névoa se mexe
    function chegada() {
      const g = globalDe(), visto = +ler('mapa3dVisto', g); gravar('mapa3dVisto', g);
      if (visto === g || regVer.value != null) return;
      const rAnt = Math.floor(visto / 10), rAgora = Math.floor(g / 10);
      if (rAnt === rAgora && rAgora === regMapa.value) { setTimeout(() => mapa?.mover(visto % 10, g % 10), 900); }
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
    onMounted(() => nextTick(() => { medirTela(); abrir3D(); }));
    onBeforeUnmount(() => { fechar3D(); clearTimeout(tAviso); });
    // arrastar a gaveta para os lados troca de posto e a câmera acompanha a trilha
    let gx = null, arrastou = false;
    const passar = (d) => { const n = Math.max(0, Math.min(9, (sel.value ?? 0) + d)); if (n === sel.value) return; sel.value = n; mapa?.trilha(n); };
    const gavIni = (e) => { gx = gaveta.value === 'regioes' ? null : [e.clientX, e.clientY]; arrastou = false; };
    const gavFim = (e) => { if (!gx) return; const dx = e.clientX - gx[0], dy = e.clientY - gx[1]; gx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { arrastou = true; passar(dx < 0 ? 1 : -1); } };
    const gavCab = () => { if (arrastou) { arrastou = false; return; } gaveta.value = gaveta.value ? '' : 'posto'; };
    const focarAtual = () => { sel.value = Math.min(9, atual.value); gaveta.value = ''; mapa?.trilha(); };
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
    // Ocos (v2.23.0): vultos na borda do mapa quando rondam (3) ou cercam (6) — só no lugar onde você está
    const vultos = computed(() => { const v = E.value?.ocosHoje?.v || 0; return regVer.value != null ? 0 : v >= 75 ? 6 : v >= 50 ? 3 : 0; });
    return { vultos, regMapa, E, jogo, P, postos, sel, info, regioes, faixa, noVale, MORAL, estrada, corReg, nomeReg: computed(() => REGIOES[regMapa.value]),
      gaveta, alturaTela, modo, caixa, agulha, pronto, falhou, cheia, intro, aviso, toqueInfo, toque, horaAuto, hora, clima, nivel, recursos, radioTxt, semRolar, regVer,
      trocarModo, trocarHora, verRegiao, focarAtual, passar, gavIni, gavFim, gavCab, lerDiario, pularIntro: () => mapa?.pularIntro() };
  },
  template: `
  <section class="mp">
    <p v-if="jogo && !jogo.inicio" class="vazio">O mapa abre quando a jornada começa (Refúgio › Começar a jornada).</p>
    <template v-else>
    <div v-if="modo === '3d'" ref="caixa" class="m3d m3d-tela" :class="{ intro }" :style="{ height: alturaTela }">
      <i class="m3d-crt"></i>
      <div v-if="vultos" class="oc-vultos" :class="{ cerco: vultos > 3 }" role="img" :aria-label="vultos > 3 ? 'Ocos cercando o posto' : 'Ocos rondando o posto'"><i v-for="n in vultos" :key="n" :style="{ left: (6 + (n * 37) % 88) + '%', animationDelay: n * .4 + 's', transform: 'scale(' + (.7 + (n % 3) * .15) + ')' }"></i></div>
      <div class="m3d-topo esc">
        <div class="m3d-tit m3d-cart"><small>CARTA DO BATEDOR · REGIÃO {{ regMapa + 1 }}</small><b>{{ nomeReg.toUpperCase() }} <span>· {{ P?.chegou ? 'NO FAROL' : regVer != null ? 'ATRAVESSADA' : 'POSTO ' + ((P?.idx ?? 0) + 1) + '/10' }}</span></b>
          <em v-if="E && E.nevoa && regVer == null"><i class="led v"></i>Névoa avançou · {{ MORAL.resgateDias }} dias com moral {{ MORAL.resgateMin }}+</em>
          <em v-else-if="faixa"><i class="led" :style="{ background: faixa[1], boxShadow: '0 0 6px ' + faixa[1] }"></i>Moral da semana {{ E.moralSemana }}</em>
          <button v-if="regVer != null" class="lnk" @click="verRegiao(P.regiao)">voltar para onde estou</button></div>
        <div class="m3d-dir">
          <svg class="m3d-bus" viewBox="0 0 58 58" role="img" aria-label="Bússola: a carta segue a trilha, a agulha aponta o norte"><circle cx="29" cy="29" r="26" fill="rgba(14,12,10,.72)" stroke="rgba(242,162,74,.6)" stroke-width="1.5"/><g ref="agulha"><path d="M29 7 L33 29 L29 26 L25 29 Z" fill="#F2A24A"/><path d="M29 51 L33 29 L29 32 L25 29 Z" fill="#6b6256"/><text x="29" y="6" text-anchor="middle" font-size="6" font-weight="600" fill="#FFC27A">N</text></g></svg>
          <div class="m3d-clima">{{ clima.txt || 'SEM PREVISÃO' }}<br>{{ hora.toUpperCase() }}{{ horaAuto ? ' · HORA REAL' : '' }}</div>
        </div>
      </div>
      <div class="m3d-lado esc">
        <button aria-label="Regiões" @click="gaveta = gaveta === 'regioes' ? '' : 'regioes'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5l-9 5l-9-5zM3 13l9 5l9-5"/></svg></button>
        <button :aria-label="'Hora do céu: ' + (horaAuto ? 'hora real' : hora)" @click="trocarHora"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v2M12 18v2M4 12h2M18 12h2M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6"/></svg></button>
        <button aria-label="Voltar ao posto atual, olhando a trilha" @click="focarAtual"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6"/></svg></button>
        <button aria-label="Mapa ilustrado" @click="trocarModo('leve')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 15l5-5l5 5l3-3l3 3"/></svg></button>
      </div>
      <div class="m3d-aviso" :class="{ on: aviso }" aria-live="assertive">{{ aviso }}</div>
      <div v-show="!gaveta" class="m3d-radio esc" :class="{ parado: semRolar }"><b>● AO VIVO</b><div><span>{{ radioTxt }}</span></div></div>
      <section class="m3d-gav esc" :class="{ aberta: !!gaveta }" aria-label="Gaveta do mapa" @pointerdown="gavIni" @pointerup="gavFim" @pointercancel="gavFim">
        <button v-if="gaveta !== 'regioes'" class="m3d-gav-seta" aria-label="Posto anterior" :disabled="info.i <= 0" @click="passar(-1)">‹</button>
        <button v-if="gaveta !== 'regioes'" class="m3d-gav-seta dir" aria-label="Próximo posto" :disabled="info.i >= 9" @click="passar(1)">›</button>
        <button class="m3d-gav-cab" :aria-expanded="!!gaveta" @click="gavCab">
          <i class="m3d-alca"></i>
          <span class="m3d-gav-l"><small :style="{ color: gaveta === 'regioes' ? '#F2A24A' : info.cor }">{{ gaveta === 'regioes' ? 'A JORNADA ATÉ O FAROL' : 'POSTO ' + (info.i + 1) + ' · ' + info.estado }}</small><em>{{ gaveta ? 'fechar ▾' : 'abrir ▴' }}</em></span>
          <span class="m3d-gav-l"><b>{{ gaveta === 'regioes' ? '10 regiões' : info.nome }}</b><em v-if="gaveta !== 'regioes' && info.prog">{{ info.prog.n }}/{{ info.prog.t }} dias</em></span>
          <span v-if="gaveta !== 'regioes' && info.prog" class="m3d-gav-bar"><i :style="{ width: info.prog.n / info.prog.t * 100 + '%' }"></i></span>
        </button>
        <div v-if="gaveta === 'posto'" class="m3d-gav-corpo mp-info">
          <img v-if="info.aberto" class="m3d-gav-img" :src="'img/postos/p' + (regMapa * 10 + info.i) + '.webp'" alt="">
          <p class="mp-diario">"{{ info.diario }}"</p>
          <p v-if="info.radio" class="mp-radio">📻 {{ info.radio }}<small v-if="info.trad">Tradução: {{ info.trad }}</small></p>
          <div class="mp-des"><span class="tj-et" style="color:#B3AA9C">DESAFIO</span><b>{{ info.desafio }}</b>
            <template v-if="info.prog"><div class="tj-pts"><i v-for="n in info.prog.t" :key="n" :class="{ on: n <= info.prog.n }"></i></div><small>{{ info.prog.n }} de {{ info.prog.t }} dias</small></template></div>
        </div>
        <div v-if="gaveta === 'regioes'" class="m3d-gav-corpo">
          <button v-for="r in regioes" :key="r.i" class="m3d-reg" :class="{ atual: r.atual, ver: r.i === regMapa }" :disabled="!r.aberta" @click="verRegiao(r.i); gaveta = ''">
            <span class="m3d-reg-n">{{ r.aberta ? String(r.i + 1).padStart(2, '0') : '' }}<svg v-if="!r.aberta" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3"/></svg></span>
            <span><b>{{ r.n }}</b><small>{{ r.atual ? 'você está aqui' : r.aberta ? 'atravessada · ver de novo' : 'região ' + String(r.i + 1).padStart(2, '0') }}</small></span>
          </button>
        </div>
      </section>
      <button v-if="intro" class="m3d-pular" @click="pularIntro">PULAR SOBREVOO</button>
      <div v-if="!pronto" class="m3d-carr">SINTONIZANDO A CARTA…</div>
    </div>
    <template v-else>
    <header class="mp-cab">
      <div><span class="tj-et">REGIÃO {{ regMapa + 1 }} DE 10</span><h2>{{ nomeReg }}</h2>
        <small v-if="regVer != null">Região já atravessada · <button class="lnk" @click="verRegiao(P.regiao)">voltar para onde estou</button></small>
        <small v-else>{{ P ? (P.chegou ? 'Você chegou ao Farol' : 'Posto ' + (P.idx + 1) + ' de 10') : '' }}</small></div>
      <span v-if="faixa" class="mp-moral" :style="{ color: faixa[1] }">{{ faixa[0].toUpperCase() }} · {{ E.moralSemana }}</span>
    </header>
    <div v-if="E && E.nevoa" class="tj-nevoa"><b>A Névoa avançou.</b> Você recuou um posto. Faça {{ MORAL.resgateDias }} dias seguidos com moral {{ MORAL.resgateMin }} ou mais para recuperar.</div>
    <p v-if="falhou" class="dica">Este aparelho não abriu o mapa 3D, então ele aparece ilustrado.</p>
    <button v-else class="bt sec m3d-volta" @click="trocarModo('3d')">Ver a carta em 3D</button>
    <div class="mp-mapa">
      <img v-if="!noVale" :src="'img/jogo/mapa-r' + (regMapa + 1) + '.webp'" :alt="'Mapa ilustrado da região ' + nomeReg + ': o caminho sobe do sul ao norte pelos 10 postos'">
      <div v-if="vultos" class="oc-vultos" :class="{ cerco: vultos > 3 }" role="img" :aria-label="vultos > 3 ? 'Ocos cercando o posto' : 'Ocos rondando o posto'"><i v-for="n in vultos" :key="n" :style="{ left: (6 + (n * 37) % 88) + '%', animationDelay: n * .4 + 's', transform: 'scale(' + (.7 + (n % 3) * .15) + ')' }"></i></div>
      <img v-else src="img/jogo/mapa-vale.webp" alt="Mapa ilustrado do Vale: a torre ao sul, o lago, a estrada, a vila em ruínas, a antena e a serra coberta pela Névoa ao norte">
      <button v-for="p in postos" :key="p.i" class="mp-pt" :class="[p.st, { sel: sel === p.i }]" :style="{ left: p.x + '%', top: p.y + '%' }"
        :aria-label="'Posto ' + (p.i + 1) + ': ' + p.nome" :aria-pressed="sel === p.i" @click="sel = p.i">
        <span v-if="p.st === 'atual'" class="mp-grupo"><img src="img/jogo/lavinia.webp" alt=""><img src="img/jogo/lua.webp" alt=""></span><span v-else>{{ p.i + 1 }}</span>
      </button>
    </div>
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
    </template>
  </section>`
};
