// Começar 2027: mostra o que sai e o que fica, baixa um backup e só então apaga. Aparece sozinha a partir de 01/01/2027, até ser respondida;
// antes disso dá para ver a lista em Ajustes › Início e limpeza (sem apagar).
import { ref, reactive, computed, watch, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { db } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { sync, sincronizar } from '../sync.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { baixarBackup } from '../servicos/backup-servico.js';
import { estado as cripto } from '../servicos/cripto-servico.js';
import * as C from '../servicos/comeco-servico.js';

const LS = 'comecoDepois';
export default {
  components: { Modal },
  emits: ['aberto', 'ir'],
  setup(_, { emit }) {
    const aberto = ref(false), ocupado = ref(false), n = ref({}), on = reactive(Object.fromEntries(C.GRUPOS.map((g) => [g.k, true])));
    const jaPode = hojeStr() >= C.CORTE;
    const ks = computed(() => C.GRUPOS.filter((g) => on[g.k]).map((g) => g.k));
    const total = computed(() => ks.value.reduce((a, k) => a + (n.value[k] || 0), 0));
    // com o Drive ligado, só apaga em dia com ele: outro aparelho pode já ter respondido
    const semDrive = computed(() => sync.conectado && navigator.onLine && sync.estado !== 'ok');
    const semSenha = computed(() => { cripto.aberto; return C.precisaSenha(ks.value); });
    watch(aberto, (v) => emit('aberto', v));
    async function abrir() { n.value = await C.contar(); aberto.value = true; }
    async function conferir() {
      const depois = (() => { try { return localStorage.getItem(LS); } catch { return null; } })();
      if (!jaPode || depois === hojeStr() || await db.meta.get('comeco2027')) { aberto.value = false; return; }
      if (aberto.value) return;
      await abrir(); if (!Object.values(n.value).some(Boolean)) aberto.value = false;
    }
    onMounted(() => { setTimeout(conferir, sync.conectado ? 4000 : 800); });
    if (jaPode) watch(() => sync.estado, (e) => { if (e === 'ok') conferir(); });
    window.addEventListener('ver-comeco-2027', abrir);
    function depois() { if (jaPode) { try { localStorage.setItem(LS, hojeStr()); } catch { /* ok */ } } aberto.value = false; }
    async function manter() { if (await confirmar({ titulo: 'Não apagar nada?', texto: 'O jogo e os percentuais já contam a partir de 01/01. Os registros do teste continuam guardados.', ok: 'Não apagar' })) { await C.comecar([]); aberto.value = false; } }
    async function apagar() {
      if (!(await confirmar({ titulo: `Apagar ${total.value} registros?`, texto: 'Um backup é baixado antes. Para voltar atrás: Ajustes › Backup › Restaurar › Substituir tudo.', ok: 'Baixar e apagar', perigo: true }))) return;
      ocupado.value = true;
      try { await baixarBackup(); const t = await C.comecar(ks.value); aberto.value = false; avisar('Pronto: ' + t + ' registros apagados. Bem-vindo a 2027'); } catch (e) { avisar(e.message); } finally { ocupado.value = false; }
    }
    const irFin = () => { aberto.value = false; emit('ir', 'financas'); };
    return { aberto, ocupado, n, on, jaPode, total, semDrive, semSenha, depois, manter, apagar, irFin, entrar: () => sincronizar({ interativo: true }), G: C.GRUPOS, FICA: C.FICA, fmt: (x) => (x || 0).toLocaleString('pt-BR') };
  },
  template: `
  <Modal v-if="aberto" titulo="Começar 2027" class="cm27" @fechar="depois">
    <p class="suave">{{ jaPode ? 'O período de teste acabou. Confira o que sai e o que fica.' : 'É isto que vai sair em 01/01/2027. Por enquanto é só para conferir: nada é apagado agora.' }}</p>
    <h3>Sai</h3>
    <div class="ap-card"><label v-for="g in G" :key="g.k" class="ap-l" :class="{ off: !on[g.k] }"><span class="ap-t"><b>{{ g.n }} · {{ fmt(n[g.k]) }}</b><small>{{ g.d }}</small></span><span class="ap-sw"><input type="checkbox" v-model="on[g.k]" :aria-label="'Apagar ' + g.n"><i></i></span></label></div>
    <h3>Fica</h3>
    <ul class="cm27-fica"><li v-for="x in FICA" :key="x">{{ x }}</li></ul>
    <template v-if="jaPode">
      <p v-if="semDrive" class="tb-aviso">Conecte o Google antes, para não apagar com dados desatualizados. <button class="fz-link" @click="entrar">Conectar</button></p>
      <p v-else-if="semSenha" class="tb-aviso">Finanças está bloqueada. Abra com a senha e volte aqui, ou desligue Finanças na lista. <button class="fz-link" @click="irFin">Abrir Finanças</button></p>
      <div class="acoes"><button class="btn" :disabled="ocupado" @click="manter">Não apagar nada</button><span class="espaco"></span><button class="btn" :disabled="ocupado" @click="depois">Depois</button><button class="btn perigo" :disabled="ocupado || !total || semDrive || semSenha" @click="apagar">{{ ocupado ? 'Apagando…' : 'Apagar ' + fmt(total) }}</button></div>
    </template>
    <div v-else class="acoes"><span class="espaco"></span><button class="btn primario" @click="depois">Fechar</button></div>
  </Modal>`
};
