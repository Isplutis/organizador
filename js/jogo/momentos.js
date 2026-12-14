// Momentos importantes (v2.1): telas cheias que aparecem uma vez e ficam na Lore para rever.
// Primeiro dia · posto conquistado · nova região (3 telas) · trava resolvida (selo) · Névoa e resgate · marco de nível · fim da jornada · retrospectiva do mês.
// "Vistos" ficam na meta momentosVistos (sincroniza: não repete em outro aparelho). Na primeira vez, tudo o que já passou é marcado sem mostrar.
import { ref, computed, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora } from '../db.js';
import { jogoVivo } from './jogo-servico.js';
import { REGIOES, NOMES_POSTOS, tituloNivel, MORAL } from './config.js';
import { LORES, REGIOES_LORE } from '../dados/lore-postos.js';
import { tocar } from './sons.js';
import { retroDoMes } from './logbook.js';

const INICIO_REAL = '2027-01-01';
export default {
  setup() {
    const { estado: E, jogo, hoje } = jogoVivo();
    const vistosM = vivo(async () => (await db.meta.get('momentosVistos')) || null, undefined); // undefined = carregando; null = nunca gravado
    const L = LORES();
    const lista = computed(() => {
      const e = E.value, j = jogo.value; if (!e || !j?.inicio) return [];
      const r = [], perto = (d) => d >= j.inicio;
      if (j.inicio >= INICIO_REAL && hoje >= j.inicio) r.push({ id: 'inicio|' + j.inicio, tipo: 'inicio' });
      for (const ev of e.eventos) {
        if (!perto(ev.data)) continue;
        if (ev.tipo === 'posto') {
          const g = ev.posto, reg = Math.floor(g / 10), i = g % 10;
          if (g === 99) r.push({ id: 'final', tipo: 'final', data: ev.data });
          else if (i === 9) r.push({ id: 'regiao|' + (reg + 1), tipo: 'regiao', de: reg, para: reg + 1, data: ev.data });
          else { const p = L[reg][i + 1]; r.push({ id: 'posto|' + g + '|' + ev.data, tipo: 'posto', reg, n: i + 2, img: 'img/postos/p' + (g + 1) + '.webp', nome: NOMES_POSTOS[reg]?.[i + 1], diario: p?.diario, radio: p?.radio, data: ev.data }); }
        } else if (ev.tipo === 'nevoa') r.push({ id: 'nevoa|' + ev.data, tipo: 'nevoa', data: ev.data });
        else if (ev.tipo === 'resgate') r.push({ id: 'resgate|' + ev.data, tipo: 'resgate', data: ev.data });
      }
      const pi = e.postoInfo;
      if (pi && pi.desafios?.length && !pi.faltam?.length && !pi.chegou) r.push({ id: 'trava|' + pi.global, tipo: 'trava', desafios: pi.desafios, n: pi.idx + 1 });
      for (let n = 10; n <= (e.nivel?.nivel || 0); n += 10) r.push({ id: 'nivel|' + n, tipo: 'nivel', n, titulo: tituloNivel(n) });
      if (+hoje.slice(8, 10) <= 7) { const mes = new Date(hoje.slice(0, 7) + '-15T12:00'); mes.setMonth(mes.getMonth() - 1); const m = mes.toISOString().slice(0, 7); if (m + '-01' >= j.inicio.slice(0, 7) + '-01' && j.inicio >= INICIO_REAL) { const rt = retroDoMes(e, m); if (rt) r.push({ id: 'retro|' + m, tipo: 'retro', ...rt }); } }
      return r;
    });
    // posto já visto não volta se o jogo recalcular a data da chegada (o id leva a data)
    const pend = computed(() => { const v = vistosM.value; if (v === undefined || !v) return []; const s = new Set(v.ids || []), ids = [...s]; return lista.value.filter((m) => !s.has(m.id) && !(m.tipo === 'posto' && ids.some((x) => x.startsWith(m.id.split('|').slice(0, 2).join('|') + '|')))); });
    // primeira vez (ou outro aparelho sem a meta): marca tudo o que já existe como visto, sem mostrar
    watch([vistosM, lista], async ([v, l]) => { if (v === null && l.length) await db.meta.put({ chave: 'momentosVistos', ids: l.filter((m) => m.tipo !== 'inicio').map((m) => m.id), atualizadoEm: agora() }); });
    const atual = computed(() => pend.value[0] || null);
    const passo = ref(1);
    const tocados = new Set(); // o som toca uma vez por momento (a lista é recalculada a cada mudança)
    watch(atual, (m) => { passo.value = 1; if (!m || tocados.has(m.id)) return; tocados.add(m.id); try { navigator.vibrate?.([60, 40, 60]); } catch { /* ok */ }
      tocar(...({ inicio: ['radio', 'fogueira'], posto: ['bau'], regiao: ['vento', 'radio'], nevoa: ['vento'], resgate: ['radio'], nivel: ['bau'], final: ['fogueira', 'radio'], trava: ['bau'], retro: ['radio'] }[m.tipo] || [])); });
    async function fechar() {
      const m = atual.value; if (!m) return;
      if (m.tipo === 'regiao' && passo.value < 3) { passo.value++; if (passo.value === 3) tocar('vento'); return; }
      const v = vistosM.value || { ids: [] };
      await db.meta.put({ chave: 'momentosVistos', ids: [...new Set([...(v.ids || []), m.id])], atualizadoEm: agora() });
    }
    const irLore = async () => { await fechar(); sessionStorage.setItem('loreAba', 'jornada'); location.hash = 'lore'; };
    const final = computed(() => { const e = E.value; if (!e) return null; const h = e.historico.filter((x) => !x.viagem && x.moral != null);
      return { firmes: h.filter((x) => x.moral >= MORAL.firme).length, nivel: e.nivel?.nivel || 0, xp: e.xp, baus: e.baus.length, dias: h.length }; });
    const DES = { alemao: ['Transmissão decifrada', 'A trava em alemão deste posto foi resolvida.'], tome: ['Lances do Seu Tomás', 'Xeque-mate. O mapa da próxima zona é seu.'], pos: ['Pós em dia', '2 semanas seguidas com 5 h: o caminho está livre.'], decifrar: ['Transmissão da região decifrada', 'A mensagem da região foi entendida.'] };
    return { atual, passo, fechar, irLore, final, REGIOES, REGIOES_LORE, MORAL, DES, fd: (s) => (s ? s.split('-').reverse().join('/') : '') };
  },
  template: `
  <div v-if="atual" class="mo-fundo" role="dialog" aria-modal="true" :aria-label="'Momento: ' + atual.tipo">
    <section class="mo" :class="'mo-' + atual.tipo">
      <template v-if="atual.tipo === 'inicio'">
        <span class="tj-et">{{ fd(atual.id.split('|')[1]) }} · DIA 1</span><div class="mo-cena"></div>
        <h2>Depois da Queda</h2><small class="mo-sub">a jornada começa hoje</small>
        <p class="mo-cit">Ninguém concorda sobre quando começou. Os mais velhos chamam de A Queda: uma tempestade solar apagou as redes, veio a Febre Cinza, que deixou os Ocos, e uma Névoa pesada passou a descer das serras.</p>
        <p class="mo-cit">Seis anos depois, você fez de uma velha torre, na beira de um vale, o seu Refúgio. A Lavinia guarda a fogueira. A Lua apareceu na primeira noite e nunca mais foi embora.</p>
        <p class="mo-rad">📻 …aqui é o Farol. Zona segura no topo da Serra do Sinal. Se você ouve isso, ainda dá tempo…</p>
        <div class="mo-bts"><button class="btn primario" @click="fechar">Começar a jornada</button></div>
      </template>
      <template v-else-if="atual.tipo === 'posto'">
        <span class="tj-et">POSTO CONQUISTADO · {{ REGIOES[atual.reg].toUpperCase() }}</span><div class="mo-cena mo-posto" :style="{ backgroundImage: 'url(' + atual.img + ')' }"></div>
        <h2>Posto {{ atual.n }} · {{ atual.nome }}</h2><small class="mo-sub">+150 XP · capítulo novo no logbook</small>
        <p class="mo-cit">"{{ (atual.diario || '').split('. ')[0] }}…"</p>
        <div class="mo-bts"><button class="btn" @click="irLore">Ler no logbook</button><button class="btn primario" @click="fechar">Seguir</button></div>
      </template>
      <template v-else-if="atual.tipo === 'regiao'">
        <template v-if="passo === 1"><span class="tj-et">{{ REGIOES[atual.de].toUpperCase() }}</span><div class="mo-mapa">10/10 POSTOS ✓</div><h2>Região concluída</h2><small class="mo-sub">o caminho segue para o norte</small></template>
        <template v-else-if="passo === 2"><span class="tj-et">REGIÃO {{ atual.para + 1 }} DE 10</span><h2 class="mo-gr">{{ REGIOES[atual.para] }}</h2><p class="mo-cit">{{ REGIOES_LORE[atual.para] }}</p></template>
        <template v-else><span class="tj-et">{{ REGIOES[atual.para].toUpperCase() }}</span><div class="mo-cena mo-cena-g"></div><small class="mo-sub">O Refúgio, o fundo do app e a abertura agora mostram a região nova.</small></template>
        <div class="mo-bts"><button class="btn primario" @click="fechar">{{ passo < 3 ? 'Continuar' : 'Explorar' }}</button></div>
      </template>
      <template v-else-if="atual.tipo === 'trava'">
        <span class="tj-et" style="color:#8FC27A">CAMINHO ABERTO · POSTO {{ atual.n }}</span>
        <div v-for="d in atual.desafios" :key="d" class="mo-selo"><span>✓</span><b>{{ (DES[d] || [d])[0] }}</b><small>{{ (DES[d] || ['', ''])[1] }}</small></div>
        <small class="mo-sub">Agora só faltam os dias com moral.</small>
        <div class="mo-bts"><button class="btn primario" @click="fechar">Seguir</button></div>
      </template>
      <template v-else-if="atual.tipo === 'nevoa'">
        <span class="tj-et" style="color:#9FB0AD">A NÉVOA AVANÇOU</span><div class="mo-nevoa"></div>
        <h2>Você recuou um posto</h2><small class="mo-sub">3 dias seguidos com moral crítica</small>
        <p class="mo-cit">Para recuperar: {{ MORAL.resgateDias }} dias seguidos com moral {{ MORAL.resgateMin }} ou mais.</p>
        <div class="mo-bts"><button class="btn primario" @click="fechar">Entendi</button></div>
      </template>
      <template v-else-if="atual.tipo === 'resgate'">
        <span class="tj-et">O RÁDIO REACENDEU</span><h2>Posto recuperado</h2><small class="mo-sub">{{ MORAL.resgateDias }} dias seguidos com moral {{ MORAL.resgateMin }}+</small>
        <div class="mo-bts"><button class="btn primario" @click="fechar">Seguir</button></div>
      </template>
      <template v-else-if="atual.tipo === 'nivel'">
        <span class="tj-et">NÍVEL {{ atual.n }}</span><h2>Novo título: {{ atual.titulo }}</h2><small class="mo-sub">aparece na sua Ficha</small>
        <div class="mo-bts"><button class="btn primario" @click="fechar">Seguir</button></div>
      </template>
      <template v-else-if="atual.tipo === 'retro'">
        <span class="tj-et">RETROSPECTIVA · {{ atual.nome.toUpperCase() }}</span><h2>Seu {{ atual.nome }}</h2>
        <div class="mo-nums"><div><b>{{ atual.firmes }}</b><small>dias firmes</small></div><div><b>{{ atual.postos }}</b><small>postos</small></div><div><b>{{ atual.cresceu }}</b><small>mais cresceu</small></div></div>
        <div class="fz-l"><span>Melhor semana</span><b>{{ atual.melhor }}</b></div><div class="fz-l"><span>Pilar mais fraco</span><b>{{ atual.fraco }}</b></div>
        <div class="mo-bts"><button class="btn primario" @click="fechar">Seguir</button></div>
      </template>
      <template v-else-if="atual.tipo === 'final' && final">
        <span class="tj-et">O FIM DA JORNADA</span><div class="mo-cena mo-cena-g"></div><h2>Vocês chegaram</h2>
        <div class="mo-nums"><div><b>{{ final.firmes }}</b><small>dias firmes</small></div><div><b>{{ final.nivel }}</b><small>nível</small></div><div><b>{{ final.baus }}</b><small>baús</small></div></div>
        <small class="mo-sub">O último capítulo está no logbook.</small>
        <div class="mo-bts"><button class="btn" @click="irLore">Ler o último capítulo</button><button class="btn primario" @click="fechar">Seguir</button></div>
      </template>
    </section>
  </div>`
};
