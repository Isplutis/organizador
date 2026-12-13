// Telas dos desafios de conhecimento (modais): transmissão em alemão, partida com Seu Tomás, máquina pensante.
import { ref, reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar, Modal } from '../ui.js';
import { Chess } from '../../lib/chess.mjs';
import Tabuleiro from '../modulos/xadrez-tabuleiro.js';
import * as D from './desafios-servico.js';
import { DESAFIO } from './config.js';
import { Falar } from '../modulos/duo-comum.js';

// ---------- alemão ----------
export const DesafioAlemao = {
  components: { Modal },
  props: { regiao: Number, posto: Number, vocab: Array },
  emits: ['fechar'],
  setup(props, { emit }) {
    const qs = D.montarAlemao(props.regiao, props.posto, props.vocab || []);
    const st = reactive({ i: 0, escolha: null, acertos: 0, fim: false });
    const q = computed(() => qs[st.i]);
    function escolher(k) { if (st.escolha != null) return; st.escolha = k; if (k === q.value.certa) st.acertos++; }
    async function proxima() {
      if (st.i < qs.length - 1) { st.i++; st.escolha = null; return; }
      st.fim = true; const ok = st.acertos >= DESAFIO.alemao.acertos;
      await D.registrarDesafio(props.posto, 'alemao', ok);
      avisar(ok ? 'Transmissão decifrada! O posto está aberto.' : 'O rádio repete a transmissão amanhã.');
    }
    return { qs, st, q, escolher, proxima, DESAFIO };
  },
  template: `
  <Modal titulo="Transmissão em alemão" @fechar="$emit('fechar')">
    <template v-if="!st.fim">
      <p class="dica">O segundo transmissor do Farol fala alemão. Decifre {{ DESAFIO.alemao.acertos }} de {{ qs.length }} trechos. ({{ st.i + 1 }}/{{ qs.length }})</p>
      <div class="dz-radio">"…{{ q.de }}…"</div>
      <button v-for="(o, k) in q.opcoes" :key="k" class="dz-op" :class="{ certa: st.escolha != null && k === q.certa, errada: st.escolha === k && k !== q.certa }" @click="escolher(k)">{{ o }}</button>
      <div class="acoes"><span class="espaco"></span><button class="btn primario" :disabled="st.escolha == null" @click="proxima">{{ st.i < qs.length - 1 ? 'Próximo trecho' : 'Terminar' }}</button></div>
    </template>
    <template v-else>
      <p class="dz-res">{{ st.acertos }} de {{ qs.length }} trechos decifrados.</p>
      <p class="dica">{{ st.acertos >= DESAFIO.alemao.acertos ? 'As coordenadas batem com o próximo posto. Caminho aberto.' : 'Chiado demais. O rádio repete a transmissão amanhã — treine na aba Alemão.' }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn primario" @click="$emit('fechar')">Fechar</button></div>
    </template>
  </Modal>`
};

// ---------- Seu Tomás ----------
export const DesafioTome = {
  components: { Modal, Tabuleiro },
  props: { regiao: Number, posto: Number },
  emits: ['fechar'],
  setup(props) {
    const pz = D.montarTome(props.regiao, props.posto);
    const st = reactive({ i: 0, fen: pz[0].fen, passo: 0, msg: '', fim: false, ok: false, ocupado: false });
    const atual = computed(() => pz[st.i]);
    async function terminar(ok) { st.fim = true; st.ok = ok; await D.registrarDesafio(props.posto, 'tome', ok); avisar(ok ? 'Xeque-mate! Seu Tomás entregou o mapa.' : 'Seu Tomás guarda o tabuleiro até amanhã.'); }
    function proximoPuzzle() { if (st.i < pz.length - 1) { st.i++; st.fen = pz[st.i].fen; st.passo = 0; st.msg = ''; } else terminar(true); }
    function lance(m) {
      if (st.ocupado || st.fim) return;
      const ch = new Chess(st.fen); const mv = ch.move({ from: m.from, to: m.to, promotion: 'q' }); if (!mv) return;
      const P = atual.value;
      if (P.tipo === 'm1' || st.passo === 1) {
        if (ch.isCheckmate()) { st.fen = ch.fen(); st.msg = 'Xeque-mate!'; st.ocupado = true; setTimeout(() => { st.ocupado = false; proximoPuzzle(); }, 900); }
        else { st.fen = ch.fen(); st.msg = 'Não foi mate.'; terminar(false); }
        return;
      }
      // mate em 2: o 1º lance precisa ser o certo; Seu Tomás responde
      if (mv.san !== P.sol) { st.fen = ch.fen(); st.msg = 'Seu Tomás escapou.'; terminar(false); return; }
      st.fen = ch.fen(); st.msg = 'Boa. Seu Tomás responde…'; st.ocupado = true;
      setTimeout(() => { const r = ch.moves(); ch.move(r[Math.floor(r.length / 2)]); st.fen = ch.fen(); st.passo = 1; st.msg = 'Agora, o mate.'; st.ocupado = false; }, 700);
    }
    return { pz, st, atual, lance };
  },
  template: `
  <Modal titulo="Partida com Seu Tomás" @fechar="$emit('fechar')">
    <template v-if="!st.fim">
      <p class="dica">"Quer o mapa? Me dê xeque-mate." Brancas jogam. {{ atual.tipo === 'm1' ? 'Mate em 1 lance' : 'Mate em 2 lances' }} · puzzle {{ st.i + 1 }} de {{ pz.length }}</p>
      <Tabuleiro :fen="st.fen" :interativo="!st.ocupado" @lance="lance"/>
      <p class="dz-msg">{{ st.msg }}</p>
    </template>
    <template v-else>
      <p class="dz-res">{{ st.ok ? 'Mapa conquistado.' : 'Seu Tomás venceu desta vez.' }}</p>
      <p class="dica">{{ st.ok ? 'O caminho para a próxima região está marcado no mapa.' : 'Ele guarda o tabuleiro até amanhã. Treine os padrões na aba Xadrez.' }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn primario" @click="$emit('fechar')">Fechar</button></div>
    </template>
  </Modal>`
};

// ---------- máquina pensante ----------
export const DesafioMaquina = {
  components: { Modal },
  props: { nivel: Number },
  emits: ['fechar'],
  setup(props) {
    const N = D.montarMaquina(props.nivel);
    const st = reactive({ i: 0, escolha: null, acertos: 0, fim: false });
    const q = computed(() => N.perguntas[st.i]);
    function escolher(k) { if (st.escolha != null) return; st.escolha = k; if (k === q.value.certa) st.acertos++; }
    async function proxima() {
      if (st.i < N.perguntas.length - 1) { st.i++; st.escolha = null; return; }
      st.fim = true; const ok = st.acertos >= DESAFIO.maquina.acertos;
      await D.registrarMaquina(props.nivel, ok);
      avisar(ok ? `Máquina pensante: nível ${props.nivel} — ${N.poder}` : 'A máquina apagou. Tente de novo amanhã.');
    }
    return { N, st, q, escolher, proxima, DESAFIO };
  },
  template: `
  <Modal :titulo="'Máquina pensante · ' + N.nome" @fechar="$emit('fechar')">
    <template v-if="!st.fim">
      <p class="dica">A máquina só responde a quem fala a língua dela. Acerte {{ DESAFIO.maquina.acertos }} de {{ N.perguntas.length }}. ({{ st.i + 1 }}/{{ N.perguntas.length }})</p>
      <p class="dz-perg">{{ q.p }}</p>
      <button v-for="(o, k) in q.opcoes" :key="k" class="dz-op" :class="{ certa: st.escolha != null && k === q.certa, errada: st.escolha === k && k !== q.certa }" @click="escolher(k)">{{ o }}</button>
      <p v-if="st.escolha != null" class="dz-exp">{{ q.exp }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn primario" :disabled="st.escolha == null" @click="proxima">{{ st.i < N.perguntas.length - 1 ? 'Próxima' : 'Terminar' }}</button></div>
    </template>
    <template v-else>
      <p class="dz-res">{{ st.acertos }} de {{ N.perguntas.length }}.</p>
      <p class="dica">{{ st.acertos >= DESAFIO.maquina.acertos ? 'Os circuitos acenderam. Novo poder: ' + N.poder + '.' : 'Faíscas e silêncio. Estude o curso e volte amanhã.' }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn primario" @click="$emit('fechar')">Fechar</button></div>
    </template>
  </Modal>`
};

// ---------- transmissão da Anna (último posto de cada região) ----------
export const DesafioDecifrar = {
  components: { Modal, Falar },
  props: { regiao: Number, posto: Number },
  emits: ['fechar'],
  setup(props) {
    const T = D.montarDecifrar(props.regiao);
    const st = reactive({ i: 0, escolha: null, acertos: 0, fim: false, lendo: true });
    const q = computed(() => T.perguntas[st.i]);
    function escolher(k) { if (st.escolha != null) return; st.escolha = k; if (k === q.value.certa) st.acertos++; }
    async function proxima() {
      if (st.i < T.perguntas.length - 1) { st.i++; st.escolha = null; return; }
      st.fim = true; const ok = st.acertos >= DESAFIO.decifrar.acertos;
      await D.registrarDesafio(props.posto, 'decifrar', ok);
      avisar(ok ? 'Transmissão decifrada! A tradução foi para o Arquivo do Rádio.' : 'Chiado demais. A Anna repete amanhã.');
    }
    return { T, st, q, escolher, proxima, DESAFIO, texto: T.de.join(' ') };
  },
  template: `
  <Modal :titulo="'Transmissão da Anna · ' + T.nivel" @fechar="$emit('fechar')">
    <p class="dica">A antena pegou a voz da Anna, só em alemão. Leia (ou ouça) e responda {{ DESAFIO.decifrar.acertos }} de {{ T.perguntas.length }} perguntas. A tradução só aparece depois de decifrar.</p>
    <div class="dz-radio dz-trans">{{ texto }} <Falar :texto="texto"></Falar></div>
    <template v-if="st.lendo"><div class="acoes"><span class="espaco"></span><button class="btn primario" @click="st.lendo = false">Responder</button></div></template>
    <template v-else-if="!st.fim">
      <p class="dz-perg"><b>{{ st.i + 1 }}/{{ T.perguntas.length }} · {{ q.p }}</b></p>
      <button v-for="(o, k) in q.opcoes" :key="k" class="dz-op" :class="{ certa: st.escolha != null && k === q.certa, errada: st.escolha === k && k !== q.certa }" @click="escolher(k)">{{ o }}</button>
      <div class="acoes"><span class="espaco"></span><button class="btn primario" :disabled="st.escolha == null" @click="proxima">{{ st.i < T.perguntas.length - 1 ? 'Próxima' : 'Terminar' }}</button></div>
    </template>
    <template v-else>
      <p class="dz-res">{{ st.acertos }} de {{ T.perguntas.length }} certas.</p>
      <template v-if="st.acertos >= DESAFIO.decifrar.acertos">
        <div class="dz-trad"><p>{{ T.pt.join(" ") }}</p></div>
        <p class="dica ajuda">Decifrada. Com ela, o mapa do Seu Tomás e a Pós em dia, a estrada para a próxima zona abre.</p></template>
      <p v-else class="dica">A Anna repete a transmissão amanhã. Treine na aba Alemão (palavras e gramática) e tente de novo.</p>
      <div class="acoes"><span class="espaco"></span><button class="btn primario" @click="$emit('fechar')">Fechar</button></div>
    </template>
  </Modal>`
};
