// Lore (logbook, 07/12/2026): tudo o que você já desbloqueou para reler, e o que vem pela frente, travado.
// Jornada (100 capítulos dos postos) · Rádio (transmissões em alemão e Arquivo do Farol) · Registros (expedições, estante, viajante).
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { jogoVivo } from '../jogo/jogo-servico.js';
import { REGIOES, NOMES_POSTOS } from '../jogo/config.js';
import { MAPAS_POS } from '../dados/mapas-pos.js';
import { LORES, REGIOES_LORE } from '../dados/lore-postos.js';
import Arquivo from '../jogo/arquivo.js';
import { capituloPais } from '../servicos/viagens-servico.js';
import { linhaDoTempo, diarioSemanas, retrospectivas } from '../jogo/logbook.js';
import { hojeStr } from '../servicos/rotina-servico.js';

const fd = (s) => (s ? s.split('-').reverse().join('/') : '');
export default {
  components: { Arquivo },
  setup() {
    const { estado: E, jogo } = jogoVivo();
    const aba = ref(sessionStorage.getItem('loreAba') || 'jornada');
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('loreAba', k); };
    const L = LORES();
    // o posto mais longe que você já chegou (a Névoa não apaga o que você leu)
    const alcance = computed(() => { const e = E.value; if (!e) return -1; if (e.postoInfo?.chegou) return 99; return Math.max(e.posto || 0, e.nevoa ? e.postoAntesNevoa || 0 : 0); });
    const regAtual = computed(() => Math.floor(Math.max(0, alcance.value) / 10));
    const aberta = ref(null);
    const regioes = computed(() => REGIOES.map((nome, r) => ({
      r, nome, aberta: alcance.value >= 0 && r <= regAtual.value, lore: REGIOES_LORE[r],
      postos: L[r].map((p, i) => { const g = r * 10 + i; return { g, n: i + 1, nome: NOMES_POSTOS[r]?.[i] || 'Posto ' + (i + 1), ok: g <= alcance.value, ...p }; })
    })));
    const lidos = computed(() => Math.max(0, alcance.value + 1));
    const trad = ref({});
    // registros do Diário do Vale
    const leituras = vivo(() => db.pLeituras.toArray(), []), paises = vivo(() => db.vPaises.toArray(), []);
    const ini = computed(() => jogo.value?.inicio || '9999');
    const estante = computed(() => leituras.value.filter((l) => !l.excluido && l.status === 'concluido' && (l.tipo || 'livro') === 'livro' && (l.fim || '') >= ini.value).sort((a, b) => (b.fim || '').localeCompare(a.fim || '')));
    const viajante = computed(() => paises.value.filter((p) => !p.excluido && p.status === 'fui' && p.desde && p.desde >= ini.value).sort((a, b) => b.desde.localeCompare(a.desde)));
    const REL = ['Voltamos antes da Névoa, com a mochila pesada e as botas gastas.', 'Uma semana inteira na estrada. A Lua dormiu a viagem de volta inteira.', 'Mapa atualizado, mantimentos no depósito, ninguém ferido.', 'Saímos com dúvida e voltamos com sobra. O Refúgio comeu bem esta noite.', 'O rádio ficou ligado a semana toda esperando a nossa volta. Voltamos.'];
    const relatorios = computed(() => (E.value?.baus || []).filter((b) => String(b.id).startsWith('expedicao|')).map((b, i) => ({ id: b.id, data: b.data, txt: REL[i % REL.length] })).reverse());
    const hoje = hojeStr();
    const tempo = computed(() => linhaDoTempo(E.value, jogo.value?.inicio));
    const semanas = computed(() => diarioSemanas(E.value, jogo.value?.inicio, hoje));
    const retros = computed(() => retrospectivas(E.value, jogo.value?.inicio, hoje));
    // paisagens: recortes do mapa novo de cada região; cada um abre quando o posto dele é alcançado
    const paisagens = computed(() => REGIOES.map((nome, r) => ({ r, nome, ok: alcance.value >= 0 && r <= regAtual.value,
      fotos: [0, 3, 6, 9].map((i) => { const [x, y] = MAPAS_POS[r][i], img = `img/jogo/mapa-r${r + 1}.webp`, pos = (v, z) => Math.max(0, Math.min(100, (v / 100 * z - .5) / (z - 1) * 100)).toFixed(1) + '%';
        return { i, ok: alcance.value >= r * 10 + i, img, estilo: { backgroundImage: `url(${img})`, backgroundSize: '300% auto', backgroundPosition: pos(x, 3) + ' ' + pos(y, 5.33) } }; }) })));
    const ver = ref(null);
    return { paisagens, ver, tempo, semanas, retros, capituloPais, aba, irAba, jogo, regioes, lidos, aberta, trad, estante, viajante, relatorios, fd };
  },
  template: `
  <section class="pilha fz lo">
    <section class="fz-hero lo-hero"><span class="tj-et" style="color:#C9B48A">LOGBOOK DO BATEDOR</span>
      <div class="fz-big"><b>{{ lidos }}/100</b><span><b>capítulos da jornada</b><small>o que você já viveu fica aqui para reler; o resto abre andando</small></span></div>
      <span class="fz-bar"><i :style="{ width: lidos + '%', background: '#C9B48A' }"></i></span></section>
    <div class="seg-visao fz-abas lo-abas" role="tablist" aria-label="Seções da Lore"><button v-for="[k, n] in [['jornada','Jornada'],['tempo','Tempo'],['radio','Rádio'],['registros','Registros']]" :key="k" role="tab" :aria-selected="String(aba===k)" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}</button></div>

    <template v-if="aba==='jornada'">
      <section class="fz-card lo-ini"><span class="tj-et" style="color:#C9B48A">O COMEÇO</span>
        <p>Ninguém concorda sobre quando começou. Os mais velhos chamam de A Queda: uma tempestade solar apagou as redes, veio a Febre Cinza, que deixou os Ocos, e o clima enlouqueceu. Uma Névoa pesada desce das serras.</p>
        <p>Seis anos depois, você fez de uma velha torre de observação, na beira de um vale, o seu Refúgio. A Lavinia guarda a fogueira; a Lua, a Farejadora, apareceu na primeira noite e nunca mais foi embora. Numa noite, o rádio captou uma voz: uma zona segura no topo da Serra do Sinal, o Farol.</p></section>
      <p v-if="jogo && !jogo.inicio" class="fz-mut">A jornada ainda não começou.</p>
      <section v-for="g in regioes" :key="g.r" class="fz-card lo-reg" :class="{ off: !g.aberta }">
        <button class="lo-reg-cab" :aria-expanded="String(aberta === g.r)" @click="aberta = aberta === g.r ? null : g.r">
          <span><small class="tj-et" style="color:#C9B48A">REGIÃO {{ String(g.r + 1).padStart(2, '0') }}</small><b>{{ g.aberta ? g.nome : '🔒 Região travada' }}</b></span>
          <em>{{ g.postos.filter((p) => p.ok).length }}/10 {{ aberta === g.r ? '▴' : '▾' }}</em></button>
        <template v-if="aberta === g.r">
          <p v-if="g.aberta" class="fz-mut">{{ g.lore }}</p>
          <div v-for="p in g.postos" :key="p.g" class="lo-p" :class="{ ok: p.ok }">
            <template v-if="p.ok">
              <span class="lo-p-cab"><b>{{ p.n }}. {{ p.nome }}</b></span>
              <img class="lo-p-img" :src="'img/postos/p' + p.g + '.webp'" :alt="'Ilustração do posto ' + p.nome" loading="lazy">
              <p class="lo-diario">"{{ p.diario }}"</p>
              <p class="lo-radio">📻 {{ p.radio }}<button v-if="p.trad" class="fz-link" @click="trad[p.g] = !trad[p.g]">{{ trad[p.g] ? 'esconder tradução' : 'ver tradução' }}</button><small v-if="p.trad && trad[p.g]">{{ p.trad }}</small></p>
            </template>
            <span v-else class="lo-p-cab lo-trav">🔒 {{ p.n }}. {{ g.aberta ? p.nome : '???' }} · ainda não explorado</span>
          </div>
        </template>
      </section>
    </template>

    <section v-else-if="aba==='tempo'" class="fz-card"><span class="tj-et" style="color:#C9B48A">LINHA DO TEMPO DA JORNADA</span>
      <p v-if="!tempo.length" class="fz-mut">A linha do tempo começa no dia 1 da jornada.</p>
      <div v-for="(x, i) in tempo" :key="i" class="lo-lt"><i :style="{ background: x.c }"></i><span><b>{{ x.t }}</b><small>{{ x.s }}</small></span><em>{{ fd(x.data).slice(0, 5) }}</em></div></section>
    <Arquivo v-else-if="aba==='radio'"></Arquivo>

    <template v-else>
      <section class="fz-card"><div class="fz-tl"><span class="tj-et" style="color:#C9B48A">PAISAGENS</span><small>{{ paisagens.filter((p) => p.ok).length }}/10</small></div>
        <div v-for="g in paisagens" :key="g.r" class="lo-pais"><b>{{ g.ok ? g.nome : '🔒 Região ' + (g.r + 1) }}</b>
          <div v-if="g.ok" class="lo-pais-g"><button v-for="f in g.fotos" :key="f.i" :disabled="!f.ok" :style="f.ok ? f.estilo : null" :aria-label="f.ok ? g.nome + ', posto ' + (f.i + 1) : 'Ainda não alcançado'" @click="ver = { estilo: f.estilo, t: g.nome + ' · posto ' + (f.i + 1) }"><small>{{ f.ok ? 'Posto ' + (f.i + 1) : '🔒' }}</small></button></div>
          <small v-else class="fz-mut">abre quando você chegar</small></div></section>
      <div v-if="ver" class="lo-ver" role="dialog" :aria-label="ver.t" @click="ver = null"><div :style="ver.estilo"></div><span>{{ ver.t }} · toque para fechar</span></div>
      <section class="fz-card"><div class="fz-tl"><span class="tj-et" style="color:#E0A458">DIÁRIO DA SEMANA</span><small>{{ semanas.length }}</small></div>
        <p v-if="!semanas.length" class="fz-mut">🔒 Todo domingo, uma página da semana que passou.</p>
        <div v-for="w in semanas.slice(0, 12)" :key="w.dom" class="lo-sem"><small class="tj-et" style="color:#B3AA9C">{{ fd(w.dom).slice(0, 5) }} A {{ fd(w.fim).slice(0, 5) }}</small><p class="lo-diario">"{{ w.txt }}"</p></div></section>
      <section class="fz-card"><div class="fz-tl"><span class="tj-et" style="color:#C9B48A">RETROSPECTIVAS DO MÊS</span><small>{{ retros.length }}</small></div>
        <p v-if="!retros.length" class="fz-mut">🔒 No dia 1º de cada mês, o resumo do mês anterior.</p>
        <div v-for="r in retros" :key="r.mes" class="lo-sem"><b style="text-transform:capitalize">{{ r.nome }} {{ r.mes.slice(0, 4) }}</b>
          <div class="fz-l"><span>Dias firmes · postos</span><b>{{ r.firmes }} · {{ r.postos }}</b></div><div class="fz-l"><span>Melhor semana</span><b>{{ r.melhor }}</b></div><div class="fz-l"><span>Mais cresceu · mais fraco</span><b>{{ r.cresceu }} · {{ r.fraco }}</b></div></div></section>
      <section class="fz-card"><div class="fz-tl"><span class="tj-et" style="color:#C9A27A">RELATÓRIOS DE EXPEDIÇÃO</span><small>{{ relatorios.length }}</small></div>
        <p v-if="!relatorios.length" class="fz-mut">🔒 Cumpra as 3 etapas de uma Expedição da semana (Rádio) para o primeiro relatório.</p>
        <p v-for="r in relatorios" :key="r.id" class="lo-diario">"{{ r.txt }}" <small>{{ fd(r.data) }}</small></p></section>
      <section class="fz-card"><div class="fz-tl"><span class="tj-et" style="color:#E2B6C4">ESTANTE DO REFÚGIO</span><small>{{ estante.length }}</small></div>
        <p v-if="!estante.length" class="fz-mut">🔒 Cada livro terminado em Hobbies ganha uma página aqui.</p>
        <p v-for="l in estante" :key="l.id" class="lo-diario">{{ l.titulo || l.nome }} <small>{{ fd(l.fim) }}</small></p></section>
      <section class="fz-card"><div class="fz-tl"><span class="tj-et" style="color:#E0A458">MAPA DO VIAJANTE</span><small>{{ viajante.length }}</small></div>
        <p v-if="!viajante.length" class="fz-mut">🔒 Cada país novo marcado como "já fui" em Viagens vira um capítulo.</p>
        <p v-for="p in viajante" :key="p.id" class="lo-diario">"{{ capituloPais(p) }}" <small>{{ fd(p.desde) }}</small></p></section>
    </template>
  </section>`
};
