// Módulo Rotina: carrega os dados, abas (Semana | Histórico | Falhas | Água) e o cadastro.
import { ref, computed, provide, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { criarCalc, hojeStr, lerCfgAgua } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import { diasDeEstudo } from '../servicos/estudos-servico.js';
import { fmtR } from '../servicos/fin-servico.js';
import { rec } from '../servicos/resumo-servico.js';
import Form from './rotina-form.js';
import Ajustes from './rotina-atividades.js';
import { AjCab } from './aj-ui.js';
import Viagem from './rotina-viagem.js';
import { RotDia } from './rotina-cal.js';
import { Painel } from './rotina-painel.js';
import RotSem7 from './rotina-sem7.js';

export default {
  emits: ['ir'],
  components: { AjCab, Form, Ajustes, Viagem, RotDia, RotSem7, Painel },
  setup(_, { emit }) {
    const atividades = vivo(() => db.atividades.toArray(), []);
    const marcacoes = vivo(() => db.marcacoes.toArray(), []);
    const agua = vivo(() => db.agua.toArray(), []);
    const cfg = vivo(() => lerCfgAgua(), null);
    const viagens = vivo(() => db.viagens.toArray(), []);
    const sessoes = vivo(() => db.sessoes.toArray(), []);
    const finJogo = vivo(() => db.meta.get('finJogo'), null); // com o cofre trancado só há as datas
    const contasHoje = computed(() => (rec.dados ? rec.dados.vence.filter((x) => x.data === hoje.value).map((x) => ({ id: x.nome, nome: x.nome, valorTxt: fmtR(x.v / 100) })) : (finJogo.value?.vence || []).filter((d) => d === hoje.value).map((d) => ({ id: d, _bloq: true, valorTxt: '' }))));
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
    const hoje = ref(hojeStr());
    const t = setInterval(() => { hoje.value = hojeStr(); }, 60000); // vira o dia com o app aberto
    onUnmounted(() => clearInterval(t));
    const casaDados = casaVivo(), planosDia = vivo(() => DS.lerPlanos(), {}), diaCfg = vivo(() => DS.lerCfg(), DS.CFG_PADRAO);
    const calc = computed(() => cfg.value && criarCalc({ casa: casaDados.value, planos: planosDia.value, diaCfg: diaCfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: cfg.value, hoje: hoje.value, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value), inicio: inicioCont.value?.data || '' }));

    const aba = ref(((a) => (a === 'agua' || a === 'atividades' || a === 'semana7' || a === 'semanas' || a === 'diario') ? 'semana' : (a === 'historico' || a === 'falhas') ? 'mes' : a)(sessionStorage.getItem('rotinaAba') || 'semana'));
    const ajustes = ref(sessionStorage.getItem('rotinaAjustes') === '1');
    const deAj = ref(sessionStorage.getItem('ajDe') === 'rotina' ? sessionStorage.getItem('ajVolta') || 'mais' : ''); if (deAj.value) { sessionStorage.removeItem('ajDe'); sessionStorage.removeItem('ajVolta'); } // para onde o voltar leva: Ajustes ou Rádio
    const abrirAjustes = (v) => { if (!v && deAj.value) { const para = deAj.value; deAj.value = ''; sessionStorage.setItem('rotinaAjustes', '0'); return emit('ir', para); } ajustes.value = v; sessionStorage.setItem('rotinaAjustes', v ? '1' : '0'); window.scrollTo(0, 0); };
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('rotinaAba', k); };
    const form = ref(null); // null = fechado; {} = nova; atividade = editar
    const viagem = ref(null); // null = fechado; { inicio } = nova; viagem = editar
    provide('rot', { contasHoje, calc, atividades, agua, cfg, hoje, editar: (a) => { form.value = a || {}; window.scrollTo(0, 0); }, abrirViagem: (v) => { viagem.value = v; }, irAba });

    const abas = [['semana', 'Dia'], ['sem7', 'Semana'], ['mes', 'Mês']]; // v2.40.0: Semana voltou, com gráficos e mapa de horários
    const comp = { semana: 'RotDia', sem7: 'RotSem7', mes: 'Painel' };
    const alerta = computed(() => false); // bolinha no ícone de ajustes quando algo precisar de atenção
    return { deAj, calc, aba, irAba, abas, comp, form, viagem, ajustes, abrirAjustes, alerta, editar: (a) => { form.value = a || {}; window.scrollTo(0, 0); } };
  },
  template: `
  <section v-if="form" class="pilha rot-pag">
    <Form :atividade="form" :voltar="ajustes ? 'Ajustes' : 'Rotina'" @fechar="form=null"></Form>
  </section>
  <section v-if="ajustes" v-show="!form" class="pilha rot-pag">
    <AjCab :voltar="deAj === 'radio' ? 'Rádio' : deAj ? 'Ajustes' : 'Rotina'" area="ESCALA DE TURNOS" titulo="Rotina" sub="Atividades, regras de contagem e o seu dia." @voltar="abrirAjustes(false)"></AjCab>
    <Ajustes v-if="calc"></Ajustes>
  </section>
  <section v-show="!form && !ajustes" class="pilha">
    <div class="rot-topo">
      <div class="abas-seg cresce">
        <button v-for="[k, n] in abas" :key="k" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}</button>
      </div>
      <button class="btn-engr rot-aj-btn" @click="abrirAjustes(true)" aria-label="Ajustes da Rotina"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="18" r="2"/></svg><span v-if="alerta" class="dot-aviso"></span></button>
    </div>
    <component v-if="calc" :is="comp[aba]"></component>
    <button v-if="aba === 'mes'" class="fab" @click="editar()" aria-label="Nova atividade">+</button>
    <Viagem v-if="viagem" :viagem="viagem" @fechar="viagem=null"></Viagem>
  </section>`
};
