// MAPA DA JORNADA (v2.37.0): mapa ilustrado em pixel art por região, névoa em 10 camadas (uma por posto), céu da hora e do clima, Ocos perto do posto atual.
// Ao conquistar um posto, o próximo fica pronto no mapa e a névoa só abre quando você toca em "Viajar para cá". Isso é só visual: quem avança é o jogo.
import { ref, computed, watch, onBeforeUnmount } from '../../lib/vue.esm-browser.prod.js';
import { ultimaPrevisao, naHora, tempo } from '../servicos/clima-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { jogoVivo } from './jogo-servico.js';
import { diasPosto, desafiosPosto, NOMES_POSTOS, POSTO_MORAL, DESAFIO, REGIOES, MORAL } from './config.js';
import { MAPAS_POS } from '../dados/mapas-pos.js';
import { periodo } from '../modulos/abertura.js';
import { avisar } from '../ui.js';
import { REGIOES_LORE, LORES as LORES_F } from '../dados/lore-postos.js';
const LORES = LORES_F(); // as 10 regiões têm mapa


export default {
  emits: ['ir'],
  setup() {
    const { estado: E, jogo } = jogoVivo();
    const P = computed(() => E.value?.postoInfo || null);
    const ler = (k) => { try { const v = localStorage.getItem(k); return v == null ? null : +v; } catch { return null; } };
    const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ok */ } };
    // "global" = posto de 0 a 100 em toda a jornada. visto = até onde a névoa já foi aberta neste aparelho.
    const global = computed(() => (!P.value ? null : P.value.chegou ? 100 : P.value.regiao * 10 + P.value.idx));
    const visto = ref(ler('mapaVisto') ?? ler('mapa3dVisto'));
    watch(global, (g) => {
      if (g == null) return;
      if (visto.value == null || visto.value > g || Math.floor(visto.value / 10) !== Math.floor(g / 10)) {
        if (visto.value > g) avisar('A Névoa avançou: vocês recuaram um posto');
        visto.value = g; gravar('mapaVisto', g);
      }
    }, { immediate: true });
    const regVer = ref(null); // região escolhida na lista (só as já abertas)
    const regAtual = computed(() => Math.min(LORES.length - 1, P.value?.regiao ?? 0));
    const regMapa = computed(() => regVer.value ?? regAtual.value);
    const real = computed(() => (P.value?.chegou || regMapa.value < regAtual.value ? 10 : P.value?.idx ?? 0));       // onde o jogo está
    const atual = computed(() => (regMapa.value < regAtual.value ? 10 : Math.min(real.value, (visto.value ?? 0) - regMapa.value * 10))); // até onde a névoa abriu
    const TXT = { feito: 'Visitado', atual: 'Vocês estão aqui', prox: 'Próximo destino', pronto: 'Caminho livre', nevoa: 'Coberto pela névoa' };
    const st = (i) => (i < atual.value ? 'feito' : i === atual.value ? 'atual' : i === atual.value + 1 ? (real.value > atual.value ? 'pronto' : 'prox') : 'nevoa');
    const postos = computed(() => MAPAS_POS[regMapa.value].map(([x, y], i) => ({ i, x, y, st: st(i), nome: NOMES_POSTOS[regMapa.value][i] })));
    const casal = computed(() => MAPAS_POS[regMapa.value][Math.max(0, Math.min(9, atual.value))]);
    const camadas = computed(() => MAPAS_POS[regMapa.value].map(([x, y], i) => ({ k: 'r' + (regMapa.value + 1) + '-' + i, src: `img/nevoa/r${regMapa.value + 1}-${String(i).padStart(2, '0')}.png`, limpa: i <= atual.value, origem: x + '% ' + y + '%' })).reverse());
    const sel = ref(null);
    const info = computed(() => {
      if (sel.value == null) return null;
      const i = sel.value, p = postos.value[i], v = LORES[regMapa.value][i], aberto = p.st === 'feito' || p.st === 'atual';
      const extras = desafiosPosto(regMapa.value, i).map((s) => DESAFIO[s]?.nome).filter(Boolean);
      const dias = diasPosto(regMapa.value, i), lim = POSTO_MORAL.base + POSTO_MORAL.porRegiao * regMapa.value; // o limite sobe +2 por região
      const naFrente = p.st === 'atual' && i === real.value && !P.value?.chegou && regMapa.value === regAtual.value;
      return { ...p, aberto, txt: TXT[p.st], titulo: aberto ? p.nome : 'Posto ' + (i + 1), img: aberto ? `img/postos/p${regMapa.value * 10 + i}.webp` : null,
        diario: aberto ? v.diario : p.st === 'pronto' ? 'A névoa abriu. Dá para seguir viagem.' : 'O rádio não pega nada daqui. Só se revela quando vocês chegarem.',
        radio: aberto ? v.radio : '', trad: aberto ? v.trad : '',
        desafio: `${dias} dias com moral ${lim} ou mais (não precisam ser seguidos)` + (extras.length ? ' + ' + extras.join(' e ') : ''),
        prog: naFrente && P.value ? { n: P.value.progresso, t: dias } : null };
    });
    const tocar = (i) => { sel.value = sel.value === i ? null : i; };
    const trad = ref(false); watch(sel, () => { trad.value = false; });
    function viajar() {
      const g = regMapa.value * 10 + atual.value + 1; visto.value = g; gravar('mapaVisto', g);
      // celular: o cartão sai da frente enquanto a névoa se abre
      if (matchMedia('(max-width: 899px)').matches) { sel.value = null; setTimeout(() => { if (sel.value == null) sel.value = g % 10; }, 2600); } else sel.value = g % 10;
      avisar('Vocês chegaram ao posto ' + (g % 10 + 1));
    }
    // PC: o cartão do posto fica sempre aberto ao lado do mapa
    if (matchMedia('(min-width: 900px)').matches) { const parar = watch(real, () => { if (P.value) { sel.value = Math.min(9, Math.max(0, atual.value)); parar(); } }, { flush: 'post' }); watch(P, (p) => { if (p && sel.value == null) sel.value = Math.min(9, Math.max(0, atual.value)); }, { immediate: true }); }
    const regioes = computed(() => REGIOES.map((n, i) => ({ n, i, aberta: i <= regAtual.value, atual: i === regAtual.value, lore: REGIOES_LORE[i] })));
    const verRegiao = (i) => { if (i > regAtual.value) return avisar(`Região ${i + 1} fechada até concluir a região ${i}`); regVer.value = i === regAtual.value ? null : i; sel.value = null; };
    const faixa = computed(() => { const m = E.value?.moralSemana; return m == null ? null : m >= MORAL.firme ? ['Firme', '#8FC27A'] : m >= MORAL.abalada ? ['Abalada', '#F2C14A'] : ['Crítica', '#E8695C']; });

    // céu da hora e do clima por cima do mapa
    const ORDEM = ['auto', 'amanhecer', 'dia', 'entardecer', 'noite'], escolha = ref('auto'), relogio = ref(0);
    const t = setInterval(() => { relogio.value++; }, 60000); onBeforeUnmount(() => clearInterval(t));
    const hora = computed(() => { relogio.value; const d = new Date(); return escolha.value === 'auto' ? periodo(d.getHours() * 60 + d.getMinutes()) : escolha.value; });
    const trocarHora = () => { escolha.value = ORDEM[(ORDEM.indexOf(escolha.value) + 1) % ORDEM.length]; };
    const clima = computed(() => { relogio.value; const p = ultimaPrevisao(), h = p && naHora(p, hojeStr(), new Date().toTimeString().slice(0, 5)); if (!h) return { c: 'limpo', txt: '' };
      const c = +h.code; return { c: c >= 51 && c !== 71 && c < 77 || c >= 80 ? 'chuva' : c === 45 || c === 48 ? 'neblina' : 'limpo', txt: h.temp + '° · ' + tempo(c).jn }; });

    // Ocos: Rastros 1, Rondando 3, Cerco 6, em volta do posto atual; vultos parados na névoa
    const nOcos = computed(() => { const v = E.value?.ocosHoje?.v || 0; return regMapa.value !== regAtual.value ? 0 : v >= 75 ? 6 : v >= 50 ? 3 : v >= 25 ? 1 : 0; });
    const VOLTA = [[-15, 3], [14, 5], [-9, 9], [10, -7], [-17, -5], [3, 11]];
    const preso = (v, a, b) => Math.max(a, Math.min(b, v));
    const ocos = computed(() => VOLTA.slice(0, nOcos.value).map(([dx, dy], i) => ({ i: i + 1, x: preso(casal.value[0] + dx, 6, 94), y: preso(casal.value[1] + dy, 8, 97) })));
    const vultos = computed(() => (nOcos.value ? [2, 4, 6].map((d, i) => ({ d, n: (regMapa.value + d) % 6 + 1, p: MAPAS_POS[regMapa.value][atual.value + d] })).filter((x) => x.p).slice(0, nOcos.value > 1 ? 3 : 1).map((x) => ({ n: x.n, x: preso(x.p[0] + 9, 6, 94), y: preso(x.p[1] + 3, 8, 97) })) : []));
    return { E, jogo, P, MORAL, regVer, regMapa, regAtual, real, atual, postos, casal, camadas, sel, info, tocar, trad, viajar, regioes, verRegiao, faixa, hora, escolha, trocarHora, clima, ocos, vultos, nomeReg: computed(() => REGIOES[regMapa.value]), feitos: computed(() => Math.min(10, real.value)) };
  },
  template: `
  <section class="mp">
    <div v-if="jogo && !jogo.inicio" class="cartao vz"><img src="img/lua/sentada.webp" alt=""><b>O mapa ainda está fechado</b><span>Ele abre quando a jornada começa.</span><button class="btn primario" @click="$emit('ir', 'refugio')">Ir ao Refúgio</button></div>
    <template v-else>
    <div class="mp-regs" role="list" aria-label="Regiões"><button v-for="r in regioes" :key="r.i" role="listitem" :class="{ on: r.i === regMapa, off: !r.aberta }" :aria-current="r.i === regMapa" :aria-label="'Região ' + (r.i + 1) + (r.aberta ? ': ' + r.n : ', fechada')" @click="verRegiao(r.i)">{{ r.i + 1 }}</button></div>
    <div class="mp-cols">
      <div class="mp-mapa" :class="['h-' + hora, 'cl-' + clima.c]">
        <img class="mp-img" :src="'img/jogo/mapa-r' + (regMapa + 1) + '.webp'" :alt="'Mapa da região ' + nomeReg">
        <img v-for="o in ocos" :key="'o' + o.i" class="mp-oco" :src="'img/figuras/oco-' + o.i + '.webp'" alt="" aria-hidden="true" :style="{ left: o.x + '%', top: o.y + '%', animationDelay: o.i * -.7 + 's' }">
        <img v-for="n in camadas" :key="n.k" class="mp-nev" :class="{ limpa: n.limpa }" :src="n.src" alt="" aria-hidden="true" :style="{ transformOrigin: n.origem }">
        <img v-for="v in vultos" :key="'v' + v.n" class="mp-vulto" :src="'img/figuras/vulto-' + v.n + '.webp'" alt="" aria-hidden="true" :style="{ left: v.x + '%', top: v.y + '%' }">
        <i class="mp-ceu" aria-hidden="true"></i><i class="mp-tempo" aria-hidden="true"></i>
        <template v-for="p in postos" :key="p.i"><button v-if="p.st !== 'nevoa'" class="mp-ponto" :class="[p.st, { sel: sel === p.i }]" :style="{ left: p.x + '%', top: p.y + '%' }" :aria-label="'Posto ' + (p.i + 1) + (p.st === 'feito' || p.st === 'atual' ? ': ' + p.nome : '')" :aria-pressed="sel === p.i" @click="tocar(p.i)"><span>{{ p.i + 1 }}</span></button></template>
        <div v-if="atual < 10" class="mp-casal" aria-hidden="true" :style="{ left: casal[0] + '%', top: casal[1] + '%' }"><img src="img/jogo/bernardo.webp" alt=""><img src="img/jogo/lavinia.webp" alt=""><img src="img/jogo/lua.webp" alt=""></div>
        <button class="mp-hora" :aria-label="'Céu do mapa: ' + (escolha === 'auto' ? 'hora real' : hora) + '. Toque para trocar'" @click="trocarHora"><span>{{ hora }}{{ escolha === 'auto' ? '' : ' · fixo' }}</span><small v-if="clima.txt">{{ clima.txt }}</small></button>
      </div>
      <div class="mp-lado">
        <p v-if="E && E.nevoa && regVer == null" class="tj-nevoa"><b>A Névoa avançou.</b> Faça {{ MORAL.resgateDias }} dias seguidos com moral {{ MORAL.resgateMin }} ou mais para recuperar o posto.</p>
        <section v-if="info" class="mp-ficha" :class="info.st" role="dialog" aria-label="Posto selecionado">
          <header><span class="mp-num" :class="info.st">{{ info.i + 1 }}</span><div><h2>{{ info.titulo }}</h2><small>{{ info.txt }}</small></div><button class="btn mp-x" aria-label="Fechar" @click="sel = null">×</button></header>
          <div class="mp-rolar">
            <img v-if="info.img" class="mp-foto" :src="info.img" :alt="info.nome">
            <p class="mp-diario">{{ info.diario }}</p>
            <p v-if="info.radio" class="mp-radio">{{ info.radio }}<button v-if="info.trad" class="tj-link" @click="trad = !trad">{{ trad ? 'esconder tradução' : 'ver tradução' }}</button><small v-if="trad">{{ info.trad }}</small></p>
            <div v-if="info.prog" class="mp-des"><small>PARA SEGUIR VIAGEM</small><b>{{ info.desafio }}</b><div class="tj-pts"><i v-for="n in info.prog.t" :key="n" :class="{ on: n <= info.prog.n }"></i></div><small>{{ info.prog.n }} de {{ info.prog.t }} dias</small></div>
          </div>
          <button v-if="info.st === 'pronto'" class="btn primario" @click="viajar">Viajar para cá</button>
        </section>
        <section class="cartao mp-reg-cx"><header><h2>{{ nomeReg }}</h2><small>{{ feitos }} de 10 postos</small></header>
          <div class="mp-bar" role="progressbar" aria-label="Postos concluídos" aria-valuemin="0" aria-valuemax="10" :aria-valuenow="feitos"><i :style="{ width: feitos * 10 + '%' }"></i></div>
          <small v-if="faixa && regVer == null">Moral da semana: <b :style="{ color: faixa[1] }">{{ faixa[0] }} · {{ E.moralSemana }}</b></small>
          <p>{{ regioes[regMapa].lore }}</p>
          <button v-if="regVer != null" class="btn" @click="verRegiao(regAtual)">Voltar para onde estamos</button></section>
        <section class="cartao mp-lista"><h2>Regiões</h2><div><button v-for="r in regioes" :key="r.i" :class="{ on: r.i === regMapa, off: !r.aberta }" @click="verRegiao(r.i)"><b>{{ r.i + 1 }}</b><span>{{ r.aberta ? r.n : 'Região ' + (r.i + 1) }}</span><small>{{ r.atual ? 'aqui' : r.aberta ? 'atravessada' : 'fechada' }}</small></button></div></section>
      </div>
    </div>
    </template>
  </section>`
};
