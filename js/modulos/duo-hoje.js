// "Duolingo de hoje" (v2.5.7): um cartão só, no Refúgio e no Alemão.
// Diz se hoje é Alemão ou Xadrez, mostra a ofensiva (editável) e marca a lição. O Desafio do Seu Tomás só na aba Alemão (no Refúgio ele já vem da Rotina).
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as E from '../servicos/estudos-servico.js';
import * as EH from '../servicos/estudos-hub.js';
import { hojeStr, somaDias, marcar } from '../servicos/rotina-servico.js';
import { usarOfensiva } from './duo-ofensiva.js';

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export default {
  components: { Modal },
  props: { links: { type: Boolean, default: true } },
  emits: ['ir'],
  setup(props, { emit }) {
    const hoje = hojeStr(), o = usarOfensiva();
    const xadrez = EH.diaDeXadrez(hoje), idioma = xadrez ? 'Xadrez' : 'Alemão';
    const amanha = EH.diaDeXadrez(somaDias(hoje, 1)) ? 'Xadrez' : 'Alemão';
    const desafios = vivo(() => db.eDesafio.toArray(), []);
    const desafioFeito = computed(() => EH.diasDesafio(desafios.value).has(hoje));
    const noite = new Date().getHours() >= 20;
    async function alternarDuo() { await E.marcarDuo(hoje, !o.feitoHoje.value); avisar(o.feitoHoje.value ? '↺ Duolingo desmarcado' : '✓ Duolingo de hoje feito · 🔥 ' + (o.ofen.value + 1)); }
    async function alternarDesafio() { await EH.marcarDesafio(hoje, !desafioFeito.value); avisar(desafioFeito.value ? '↺ Desafio desmarcado' : '✓ Desafio do Seu Tomás feito'); }
    const ed = ref(null);
    async function salvarOf() { const n = parseInt(ed.value, 10); if (!(n >= 0)) return avisar('Número inválido'); await E.corrigirOfensiva(n, o.feitoHoje.value); ed.value = null; avisar('Ofensiva atualizada'); }
    const ir = (k) => { location.hash = k; emit('ir', k); };
    const proxXadrez = computed(() => { const d = EH.proximoDiaXadrez(hoje); return DIAS[new Date(d + 'T12:00').getDay()] + ' ' + d.slice(8) + '/' + d.slice(5, 7); });
    // v2.38.0: congelar hoje ou ontem (o mesmo limite de edição da Rotina)
    const ontem = somaDias(hoje, -1);
    const gelos = computed(() => [['hoje', hoje], ['ontem', ontem]].map(([n, d]) => ({ n, d, on: o.gelo.value.has(d), feito: o.feitos.value.has(d) })));
    const usosAno = computed(() => [...o.gelo.value].filter((d) => d.slice(0, 4) === hoje.slice(0, 4) && !o.feitos.value.has(d)).length);
    async function congelar(g) { await marcar(g.d, E.DUO_GELO, '', g.on ? null : 'f'); avisar(g.on ? '↺ Congelamento de ' + g.n + ' desfeito' : '🧊 Ofensiva de ' + g.n + ' congelada'); }
    return { ...o, anoTxt: hoje.slice(0, 4), gelos, usosAno, congelar, xadrez, idioma, amanha, desafioFeito, noite, alternarDuo, alternarDesafio, ed, salvarOf, ir, proxXadrez };
  },
  template: `
  <section class="dh" :class="xadrez ? 'xad' : 'ale'">
    <div class="dh-top">
      <span class="dh-et">DUOLINGO DE HOJE · {{ idioma.toUpperCase() }}</span>
      <button class="dh-of" :title="'recorde ' + recorde + ' · toque para editar'" @click="ed = String(ofen)">🔥 {{ ofen }} {{ ofen === 1 ? 'dia' : 'dias' }}</button>
    </div>
    <button class="dh-l" :class="{ ok: feitoHoje }" :aria-pressed="feitoHoje" @click="alternarDuo">
      <span class="dh-ck">{{ feitoHoje ? '✓' : '' }}</span>
      <span class="dh-t"><b>{{ feitoHoje ? 'Lição de hoje feita' : 'Fazer 1 lição de ' + idioma }}</b><small>{{ feitoHoje ? 'ofensiva garantida · amanhã é ' + amanha : noite ? 'não perca os ' + ofen + ' dias: o dia acaba à meia-noite' : 'mantém a ofensiva · amanhã é ' + amanha }}</small></span>
    </button>
    <button v-if="!links" class="dh-l" :class="{ ok: desafioFeito }" :aria-pressed="desafioFeito" @click="alternarDesafio">
      <span class="dh-ck">{{ desafioFeito ? '✓' : '' }}</span>
      <span class="dh-t"><b>Desafio do Seu Tomás</b><small>{{ desafioFeito ? 'feito hoje' : 'chess.com e Duolingo · 7 seguidos = baú' }}</small></span>
    </button>
    <div v-if="links" class="dh-links"><button class="tj-link" @click="ir(xadrez ? 'xadrez' : 'alemao')">Abrir {{ idioma }} ›</button><span>recorde {{ recorde }}</span></div>
    <Modal v-if="ed !== null" titulo="Editar ofensiva" @fechar="ed = null">
      <label class="campo">Ofensiva atual (como aparece no Duolingo) <input v-model="ed" inputmode="numeric" @keyup.enter="salvarOf"></label>
      <p class="dica">Daqui para frente o app soma 1 a cada dia marcado. Hoje {{ feitoHoje ? 'já está marcado e conta neste número.' : 'ainda não está marcado: ao marcar, soma 1.' }}</p>
      <p class="dica">🧊 Congelamentos em {{ anoTxt }}: <b>{{ usosAno }}</b>. O dia congelado mantém a ofensiva e conta nas metas, sem somar dia.</p>
      <div class="acoes"><button v-for="g in gelos" :key="g.d" class="btn" :disabled="g.feito && !g.on" @click="congelar(g)">{{ g.on ? '↺ Descongelar ' : '🧊 Congelar ' }}{{ g.n }}</button></div>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="ed = null">Cancelar</button><button class="btn primario" @click="salvarOf">Salvar</button></div>
    </Modal>
  </section>`
};
