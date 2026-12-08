// Estudos (Fase 5): Materiais e links por trilha e o cartão fixo do Desafio diário de xadrez.
import { reactive, computed, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import * as H from '../servicos/estudos-hub.js';
import { hojeStr } from '../servicos/rotina-servico.js';

export const Materiais = {
  components: { Modal },
  props: { trilha: { type: String, required: true } },
  setup(props) {
    onMounted(() => H.garantirMateriais());
    const lista = vivo(async () => (await db.eMat.where('trilha').equals(props.trilha).toArray()).filter((m) => !m.excluido).sort((a, b) => (a.ordem || 0) - (b.ordem || 0)), []);
    const ed = reactive({ v: null });
    const novo = () => { ed.v = { trilha: props.trilha, nome: '', desc: '', url: '' }; };
    async function salvar() {
      if (!ed.v.nome.trim()) return avisar('Dê um nome ao material');
      if (ed.v.url.trim() && !H.urlValida(ed.v.url)) return avisar('O link precisa começar com https://');
      await H.salvarMat(ed.v); ed.v = null; avisar('Material salvo');
    }
    async function apagar() { if (await confirmar({ titulo: 'Excluir material?', texto: ed.v.nome, ok: 'Excluir', perigo: true })) { await H.excluirMat(ed.v.id); ed.v = null; } }
    return { lista, ed, novo, salvar, apagar };
  },
  template: `
  <section class="f3-card es5-mats"><div class="f3-cab"><span class="tj-et">MATERIAIS E LINKS</span><button class="fc-link" @click="novo">+ material</button></div>
    <p v-if="!lista.length" class="dica">Guarde aqui cursos, vídeos, podcasts e apostilas desta trilha.</p>
    <div v-for="m in lista" :key="m.id" class="es5-mat">
      <span><b>{{ m.nome }}</b><small v-if="m.desc">{{ m.desc }}</small></span>
      <a v-if="m.url" class="fc-link" :href="m.url" target="_blank" rel="noopener noreferrer">abrir ›</a>
      <button class="btn-icone" :aria-label="'Editar ' + m.nome" @click="ed.v = { ...m }">✎</button></div>
    <Modal v-if="ed.v" :titulo="ed.v.id ? 'Editar material' : 'Novo material'" @fechar="ed.v = null">
      <label class="campo">Nome<input v-model="ed.v.nome" placeholder="Ex.: Coffee Break German"></label>
      <label class="campo">Descrição (opcional)<input v-model="ed.v.desc" placeholder="Ex.: podcast · 15 min"></label>
      <label class="campo">Link (opcional)<input v-model="ed.v.url" type="url" inputmode="url" placeholder="https://"></label>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="apagar">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.v = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
  </section>`
};

export const Desafio = {
  setup() {
    const hoje = hojeStr();
    const regs = vivo(() => db.eDesafio.toArray(), []);
    const set = computed(() => H.diasDesafio(regs.value));
    const feito = computed(() => set.value.has(hoje));
    const seq = computed(() => H.sequencia(set.value, hoje));
    const rec = computed(() => H.recordeSeq(set.value));
    const ult7 = computed(() => H.ultimosDiasXadrez(hoje).map((s) => ({ s, ok: set.value.has(s), hoje: s === hoje }))); // últimos 7 dias de xadrez
    const diaX = H.diaDeXadrez(hoje), prox = H.proximoDiaXadrez(hoje);
    const proxTxt = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(prox + 'T12:00').getDay()] + ' ' + prox.slice(8, 10) + '/' + prox.slice(5, 7);
    const noite = new Date().getHours() >= 21;
    async function marcar() { await H.marcarDesafio(hoje, !feito.value); avisar(feito.value ? 'Desmarcado' : '♟ Desafio resolvido · ' + (seq.value + 1) + ' dias'); }
    return { feito, seq, rec, ult7, noite, marcar, diaX, proxTxt, URL: H.DESAFIO_URL };
  },
  template: `
  <section v-if="!diaX && !feito" class="es5-desafio feito">
    <div class="f3-cab"><span class="tj-et">DESAFIO DO SEU TOMÁS · DIAS DE XADREZ</span><b>{{ seq }} dia{{ seq === 1 ? '' : 's' }}</b></div>
    <span>Hoje o Duolingo é Alemão: sem desafio. Próximo: <b>{{ proxTxt }}</b>. Dias de Alemão não quebram a sequência.</span>
    <div class="es5-7"><i v-for="d in ult7" :key="d.s" :class="{ ok: d.ok }" :title="d.s"></i><small>recorde {{ rec }}</small></div>
  </section>
  <section v-else class="es5-desafio" :class="{ feito, noite: noite && !feito }">
    <div class="f3-cab"><span class="tj-et">DESAFIO DIÁRIO · DIA DE XADREZ</span><b>{{ seq }} dia{{ seq === 1 ? '' : 's' }}</b></div>
    <span>{{ feito ? 'Resolvido hoje ✓ Volte no próximo dia de xadrez para manter a sequência.' : noite ? 'Ainda não resolvido e já passou das 21h: dá tempo até meia-noite.' : 'Ainda não resolvido hoje. Fica aqui no topo e no Turno até você marcar.' }}</span>
    <div class="es5-7"><i v-for="d in ult7" :key="d.s" :class="{ ok: d.ok, hoje: d.hoje }" :title="d.s"></i><small>recorde {{ rec }}</small></div>
    <div class="es5-bts"><a class="tj-btn" :href="URL" target="_blank" rel="noopener noreferrer">Abrir desafio</a><button class="tj-btn2" :class="{ ok: feito }" @click="marcar">{{ feito ? 'Desmarcar' : '✓ Resolvi' }}</button></div>
  </section>`
};
