// Módulo Finanças: Resumo do Reconstrução (v2.54.0) e as telas da v2.51.0 (Agora · Gastos · Próximos · Plano). Compras mora aqui e funciona com o cofre fechado.
import { ref, computed, watch } from '../../lib/vue.esm-browser.prod.js';
import * as C from '../servicos/cripto-servico.js';
import * as F from '../servicos/fin-servico.js';
import { iniciarBanco } from '../servicos/banco-servico.js';
import { rec } from '../servicos/resumo-servico.js';
import Resumo from './fin-resumo.js';
import Senha from './fin-senha.js';
import Estoque from './estoque.js';
import Agora from './fin-agora.js';
import Gastos from './fin-gastos.js';
import Proximos from './fin-proximos.js';
import Plano from './fin-plano.js';
import Ajustes from './fin-ajustes.js';
import { JanelaGasto, JanelaEntrada, JanelaSaldos, JanelaItem, JanelaCategoria } from './fin-janelas.js';
import { R0 } from './fin-ui.js';

const ABAS = [['resumo', 'Resumo'], ['agora', 'Agora'], ['gastos', 'Gastos'], ['prox', 'Próximos'], ['plano', 'Plano']];
const lerS = (k, apaga) => { try { const v = sessionStorage.getItem(k); if (apaga) sessionStorage.removeItem(k); return v; } catch { return null; } };
const porS = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* sem armazenamento */ } };
// Compras manda "Mercado" ou "Compras"; o gasto já abre na categoria certa
const CAT_DE = { Mercado: 'mercado--0', Compras: 'n-online' };

export default {
  emits: ['ir'],
  components: { Resumo, Senha, Estoque, Agora, Gastos, Proximos, Plano, Ajustes, JanelaGasto, JanelaEntrada, JanelaSaldos, JanelaItem, JanelaCategoria },
  setup(_, { emit }) {
    const liberado = computed(() => C.estado.carregado && C.estado.ativo && C.estado.aberto), { fin, contas } = F.usarFin();
    const aba = ref(lerS('finAba')); if (aba.value !== 'compras' && !ABAS.some((a) => a[0] === aba.value)) aba.value = rec.marca() ? 'resumo' : 'agora';
    const seg = ref(0), irAba = (k) => { seg.value = 0; aba.value = k; porS('finAba', k); window.scrollTo(0, 0); };
    const verFatura = () => { irAba('gastos'); seg.value = 2; };
    // na virada do ano, com o plano só no ano que vem, Próximos e Plano já abrem nele
    const anoIni = computed(() => { const f = fin.value, a = f.mesHoje.slice(0, 4), s = String(+a + 1); return f.planoDe(f.mesHoje).vazio && !f.planoDe(s + '-01').vazio ? s : a; });
    // janelas: { t: tipo, x: o que está sendo editado, m: mês }
    const jan = ref(null), abrir = (t, x = null, m = '') => { jan.value = { t, x, m: m || fin.value.mesHoje }; };
    const pend = lerS('finNovo', true); if (pend) try { const x = JSON.parse(pend); const v = +x.valor; jan.value = { t: 'gasto', x: { valor: v > 0 ? v : 0, data: x.data, descricao: x.descricao, categoriaId: CAT_DE[x.catNome] || '' } }; if (aba.value === 'compras' || aba.value === 'resumo') aba.value = 'agora'; } catch { /* pedido inválido: ignora */ }
    // ajustes
    const ajustes = ref(lerS('finAjAberto', true) === '1'), deAj = ref(lerS('ajDe') === 'financas'); if (deAj.value) lerS('ajDe', true);
    const sairAj = () => { ajustes.value = false; if (deAj.value) { deAj.value = false; emit('ir', 'mais'); } };
    const mercado = computed(() => (liberado.value && fin.value && !fin.value.planoDe(fin.value.mesHoje).vazio ? fin.value.grupos(fin.value.mesHoje).find((g) => g.id === 'mercado') : null));
    watch(liberado, (v) => { if (!v) jan.value = null; });
    watch(() => liberado.value && !!fin.value && !rec.marca(), (v) => { if (v) iniciarBanco(fin.value).catch((e) => console.error('[banco]', e)); }, { immediate: true }); // abriu o cofre: confere com o banco. Com o Reconstrução ligado, quem lê o banco é ele
    return { liberado, fin, contas, aba, irAba, ABAS, seg, verFatura, anoIni, jan, abrir, ajustes, deAj, sairAj, mercado, R0, rec };
  },
  template: `
  <section v-if="aba === 'compras'" class="pilha">
    <div class="fn fn-volta"><button class="btn" @click="irAba('agora')">‹ Finanças</button><span v-if="mercado" class="s">Mercado: {{ R0(mercado.gasto) }} de {{ R0(mercado.teto) }} neste mês</span></div>
    <Estoque @ir="$emit('ir', $event)"></Estoque>
  </section>
  <template v-else-if="!liberado"><Senha></Senha><p class="fn fn-c"><button class="fn-link" @click="irAba('compras')">Abrir Compras (lista e despensa) sem senha</button></p></template>
  <section v-else class="fn">
    <p v-if="!fin" class="s fn-c" role="status">Abrindo o cofre…</p>
    <Ajustes v-else-if="ajustes" :fin="fin" :voltar-txt="deAj ? 'Ajustes' : 'Finanças'" @sair="sairAj" @saldos="abrir('saldos')" @categoria="abrir('categoria', fin.catPor[$event] || null)"></Ajustes>
    <template v-else>
      <div class="fn-topo"><button class="btn" @click="irAba('compras')">Compras</button><button class="btn" @click="ajustes = true">Ajustes</button></div>
      <nav class="fn-abas" aria-label="Seções de Finanças"><button v-for="[k, n] in ABAS" :key="k" :aria-current="aba === k ? 'page' : null" @click="irAba(k)">{{ n }}</button></nav>
      <Resumo v-if="aba === 'resumo'"></Resumo>
      <Agora v-else-if="aba === 'agora'" :fin="fin" @gasto="abrir('gasto', $event)" @aba="irAba" @entrada="abrir('entrada', $event)" @saldos="abrir('saldos')" @categoria="abrir('categoria', fin.catPor[$event] || null)" @item="abrir('item', $event)" @fatura="verFatura"></Agora>
      <Gastos v-else-if="aba === 'gastos'" :key="seg" :fin="fin" :contas="contas" :seg-ini="seg" @editar="abrir('gasto', $event)"></Gastos>
      <Proximos v-else-if="aba === 'prox'" :fin="fin" :ano-ini="anoIni" @item="(x, m) => abrir('item', x, m)" @fatura="verFatura"></Proximos>
      <Plano v-else :fin="fin" :ano-ini="anoIni" @entrada="(x, m) => abrir('entrada', x, m)"></Plano>
      <button v-if="aba === 'agora' || aba === 'gastos'" class="btn primario fn-mais" aria-label="Lançar gasto" @click="abrir('gasto')">+</button>
    </template>
    <template v-if="fin && jan">
      <JanelaGasto v-if="jan.t === 'gasto'" :fin="fin" :contas="contas" :inicial="jan.x" @fechar="jan = null"></JanelaGasto>
      <JanelaEntrada v-else-if="jan.t === 'entrada'" :contas="contas" :inicial="jan.x" :mes="jan.m" @fechar="jan = null"></JanelaEntrada>
      <JanelaSaldos v-else-if="jan.t === 'saldos'" :fin="fin" :contas="contas" @fechar="jan = null"></JanelaSaldos>
      <JanelaItem v-else-if="jan.t === 'item'" :fin="fin" :inicial="jan.x" :mes="jan.m" @fechar="jan = null"></JanelaItem>
      <JanelaCategoria v-else :fin="fin" :inicial="jan.x" @fechar="jan = null"></JanelaCategoria>
    </template>
  </section>`
};
