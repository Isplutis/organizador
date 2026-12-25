// Finanças › Banco (v2.52.0): o que o banco mostra e ainda não foi lançado, fatura fechada e os ajustes da conferência.
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar } from '../ui.js';
import { db, vivo } from '../db.js';
import { salvo } from './aj-ui.js';
import * as F from '../servicos/fin-servico.js';
import * as B from '../servicos/banco-servico.js';
import { R, R0, mesC, mesL, mesN } from './fin-ui.js';

const quando = (iso, hoje) => { if (!iso) return ''; const d = new Date(iso), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), n = Math.round((new Date(hoje + 'T12:00') - new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)) / 864e5); return (n <= 0 ? 'hoje' : n === 1 ? 'ontem' : 'em ' + d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })) + ', ' + h; };
const usarIgnorados = () => vivo(() => db.fImport.where('status').equals('ig').filter((x) => !x.excluido).toArray(), []);

export const CartaoBanco = {
  props: { fin: Object }, emits: ['gasto'],
  setup(p, { emit }) {
    const ign = usarIgnorados(), r = computed(() => B.resumoBanco(p.fin, ign.value.filter((x) => !x._bloq))), todas = ref(false), abre = ref(''), indo = ref('');
    const vis = computed(() => (todas.value ? r.value.pend : r.value.pend.slice(0, 3)));
    const onde = (x) => (x.credito ? p.fin.cartoes.find((k) => 'k:' + k.id === x.onde)?.nome + ', crédito' : { 'c-nubank': 'Nubank', 'c-mp': 'Mercado Pago' }[x.conta] + ', Pix ou débito');
    const cat = (id) => p.fin.catPor[id]?.nome || '';
    // um toque por vez: dois toques rápidos não lançam duas vezes
    async function fazer(x, fn, txt) { if (indo.value) return; indo.value = x.id || x.m; try { await fn(); abre.value = ''; if (txt) avisar(txt); } catch (e) { avisar(e.message); } finally { indo.value = ''; } }
    const lancar = (x) => (x.cat ? fazer(x, () => B.lancarDireto(x), `${R(x.total)} em ${cat(x.cat)}`) : emit('gasto', B.paraJanela(x)));
    return { banco: B.banco, r, todas, vis, abre, indo, onde, cat, lancar, quando, R, R0, mesC, mesL, mesN,
      abrirJanela: (x) => emit('gasto', B.paraJanela(x)), atualizar: () => B.buscar(p.fin),
      conta: (x) => fazer(x, () => B.eConta(x), `${x.agenda.x.nome} marcada como paga`), ignorar: (x) => fazer(x, () => B.ignorar(x)), nunca: (x) => fazer(x, () => B.nuncaMais(p.fin, x), `“${x.nome}” não aparece mais aqui`),
      usar: (f) => fazer(f, () => B.usarFatura(p.fin, f), `Fatura de ${mesL(f.m)}: ${R(f.banco)}`) };
  },
  template: `
  <section v-if="banco.tem && !fin.cfg.bancoOff" class="fn-card" :class="{ m: r && r.pend.length }" aria-label="Banco"><div class="fn-t"><span class="pxi ia-financas" aria-hidden="true"></span><h2>{{ !r ? 'Banco' : r.pend.length ? r.pend.length + (r.pend.length === 1 ? ' movimento' : ' movimentos') + ' sem lançar' : 'Banco: tudo lançado' }}</h2><button class="btn" :disabled="banco.ocupado" @click="atualizar">{{ banco.ocupado ? 'Buscando…' : 'Buscar' }}</button></div>
    <div class="fn-b">
      <p v-if="banco.erro" class="ruim" role="alert">{{ banco.erro }}</p>
      <template v-if="r"><p v-for="a in r.avisos" :key="a" class="ruim">{{ a }}</p>
      <div v-for="f in r.faturas" :key="f.k.id + f.m" class="fn-bc"><p><b>A fatura {{ f.k.nome }} de {{ mesL(f.m) }} fechou em <span class="n">{{ R(f.banco) }}</span>.</b><small>No app está {{ R(f.app) }}.<template v-if="f.base < 0"> As compras lançadas aqui já passam do total do banco: veja se alguma foi para o cartão ou o dia errado.</template></small></p>
        <button v-if="f.base >= 0" class="btn primario" :disabled="!!indo" @click="usar(f)">Usar o valor do banco</button></div>
      <div v-for="x in vis" :key="x.id" class="fn-bc">
        <div class="fn-pr e"><span class="fn-da">{{ +x.data.slice(8) }}<small>{{ mesC(x.data) }}</small></span><button v-if="x.tipo !== 'fatura'" class="fn-no" @click="abrirJanela(x)">{{ x.nome }}<small>{{ onde(x) }}<template v-if="x.parcelas > 1">, em {{ x.parcelas }} vezes</template><template v-if="x.tipo === 'estorno'">, devolução</template></small></button><span v-else class="fn-no">{{ x.agenda.x.nome }}<small>paga pela conta {{ x.conta === 'c-mp' ? 'Mercado Pago' : 'Nubank' }}</small></span><span class="n" :class="{ bom: x.tipo === 'estorno' }">{{ R(x.total) }}</span></div>
        <div class="fn-ac"><button v-if="x.agenda" class="btn primario" :disabled="!!indo" @click="conta(x)">{{ x.tipo === 'fatura' ? 'Marcar como paga' : 'É “' + x.agenda.x.nome + '”: marcar paga' }}</button>
          <button v-if="x.tipo !== 'fatura'" class="btn" :class="{ primario: !x.agenda }" :disabled="!!indo" @click="lancar(x)">{{ x.cat ? 'Lançar em ' + cat(x.cat) : 'Escolher categoria' }}</button>
          <button class="btn" :aria-expanded="abre === x.id" @click="abre = abre === x.id ? '' : x.id">Ignorar</button></div>
        <div v-if="abre === x.id" class="fn-ac"><button class="btn" :disabled="!!indo" @click="ignorar(x)">Só este</button><button v-if="x.tipo !== 'fatura'" class="btn" :disabled="!!indo" @click="nunca(x)">Sempre que for “{{ x.nome }}”</button></div>
      </div>
      <button v-if="r.pend.length > 3" class="fn-link" @click="todas = !todas">{{ todas ? 'Mostrar só 3' : 'Ver todos os ' + r.pend.length }}</button>
      <p class="s">Dados do banco de {{ quando(r.dataMin, fin.hoje) || 'data desconhecida' }}.<template v-if="r.pend.length"> Toque no nome para ajustar valor, dia ou marcar impulso.</template></p>
      <p v-if="r.semCaixinha" class="s">Para o saldo da caixinha do Nubank acompanhar o banco, cole o worker.js novo no Cloudflare.</p></template>
      <p v-else-if="!banco.erro" class="s" role="status">Buscando o que o banco mostra…</p>
    </div></section>`
};

export const AjBanco = {
  props: { fin: Object },
  setup(p) {
    const ign = usarIgnorados(), ini = ref(B.desdeDe(p.fin)), nunca = computed(() => p.fin.cfg.bancoNunca || []);
    const itens = computed(() => (B.banco.dados?.itens || []).filter((i) => !i.erro).map((i) => ({ n: /mercado/i.test((i.contas || []).map((c) => c.nome).join()) ? 'Mercado Pago' : 'Nubank', em: quando(i.atualizadoEm, p.fin.hoje), ate: (i.consentimentoAte || '').slice(0, 10).split('-').reverse().join('/') })));
    const ligar = async (e) => { await F.salvarCfg({ bancoOff: !e.target.checked }); salvo(); if (e.target.checked) B.iniciarBanco({ ...p.fin, cfg: { ...p.fin.cfg, bancoOff: false } }); };
    const desde = async () => { if (!/^20\d\d-\d\d-\d\d$/.test(ini.value) || ini.value > p.fin.hoje) return avisar('Escolha um dia até hoje'); await F.salvarCfg({ bancoDesde: ini.value }); salvo(); B.buscar({ ...p.fin, cfg: { ...p.fin.cfg, bancoDesde: ini.value } }); };
    const volta = async (n) => { await F.salvarCfg({ bancoNunca: nunca.value.filter((x) => x !== n) }); salvo(); };
    return { banco: B.banco, ign, ini, nunca, itens, ligar, desde, volta, mostrar: async () => { await B.mostrarIgnorados(); salvo(); } };
  },
  template: `
  <section class="ap-sec"><h3>Banco</h3><div class="ap-card">
    <p v-if="!banco.tem" class="fn-b s">Este aparelho ainda não tem o endereço do servidor. Preencha em Ajustes › Notificações › Servidor.</p>
    <template v-else><label class="ap-l"><span class="ap-t"><b>Conferir com o banco</b><small>mostra o que falta lançar; nada é lançado sozinho</small></span><input type="checkbox" class="fn-ajk" :checked="!fin.cfg.bancoOff" @change="ligar"></label>
    <template v-if="!fin.cfg.bancoOff"><label class="ap-l"><span class="ap-t"><b>Conferir a partir de</b><small>compras de antes não aparecem</small></span><input type="date" class="fn-ajd" v-model="ini" :max="fin.hoje" @change="desde"></label>
      <div v-for="i in itens" :key="i.n" class="ap-l"><span class="ap-t"><b>{{ i.n }}</b><small>dados de {{ i.em }}<template v-if="i.ate"> · autorização até {{ i.ate }}</template></small></span></div>
      <button v-if="ign.length" class="ap-l" @click="mostrar"><span class="ap-t"><b>{{ ign.length }} {{ ign.length === 1 ? 'movimento ignorado' : 'movimentos ignorados' }}</b><small>toque para voltar a mostrar</small></span></button>
      <button v-for="n in nunca" :key="n" class="ap-l" @click="volta(n)"><span class="ap-t"><b>{{ n }}</b><small>sempre ignorado; toque para voltar a mostrar</small></span></button></template></template>
  </div></section>`
};
