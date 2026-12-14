// Módulo Rotina: carrega os dados, abas (Semana | Histórico | Falhas | Água) e o cadastro.
import { ref, computed, provide, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { criarCalc, hojeStr, lerCfgAgua } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import { diasDeEstudo } from '../servicos/estudos-servico.js';
import { fixasDeHoje, fmtR, fmtU } from '../servicos/fin-servico.js';
import Semana from './rotina-semana.js';
import Historico from './rotina-historico.js';
import Falhas from './rotina-falhas.js';
import Agua from './agua.js';
import Form from './rotina-form.js';
import Ajustes from './rotina-atividades.js';
import { AjCab } from './aj-ui.js';
import Viagem from './rotina-viagem.js';
import Diario from './rotina-diario.js';
import { RotDia, RotSemana7, RotMes } from './rotina-cal.js';
import { Painel, Semanas as RotSemanas } from './rotina-painel.js';

export default {
  emits: ['ir'],
  components: { AjCab, Semana, Historico, Falhas, Agua, Form, Ajustes, Viagem, Diario, RotDia, RotSemana7, RotMes, Painel, RotSemanas },
  props: { fixa: { type: String, default: '' }, sem: { type: String, default: '' } },
  setup(props, { emit }) {
    const atividades = vivo(() => db.atividades.toArray(), []);
    const marcacoes = vivo(() => db.marcacoes.toArray(), []);
    const agua = vivo(() => db.agua.toArray(), []);
    const cfg = vivo(() => lerCfgAgua(), null);
    const viagens = vivo(() => db.viagens.toArray(), []);
    const sessoes = vivo(() => db.sessoes.toArray(), []);
    const fixasFin = vivo(() => db.fFixas.toArray(), []), lancsFin = vivo(() => db.fLanc.toArray(), []);
    const contasHoje = computed(() => fixasDeHoje(fixasFin.value, lancsFin.value, hoje.value).map((f) => ({ ...f, nome: f._bloq ? (f.assinatura ? '🔁 Assinatura a renovar' : '💰 Conta a vencer') : f.nome, valorTxt: f._bloq ? '' : f.moeda === 'USD' ? fmtU(f.valor) : fmtR(f.valor) })));
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
    const hoje = ref(hojeStr());
    const t = setInterval(() => { hoje.value = hojeStr(); }, 60000); // vira o dia com o app aberto
    onUnmounted(() => clearInterval(t));
    const casaDados = casaVivo(), planosDia = vivo(() => DS.lerPlanos(), {}), diaCfg = vivo(() => DS.lerCfg(), DS.CFG_PADRAO);
    const calc = computed(() => cfg.value && criarCalc({ casa: casaDados.value, planos: planosDia.value, diaCfg: diaCfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: cfg.value, hoje: hoje.value, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value), inicio: inicioCont.value?.data || '' }));

    const aba = ref(((a) => (a === 'agua' || a === 'atividades' || a === 'semana7') ? 'semana' : (a === 'historico' || a === 'falhas') ? 'mes' : a)(sessionStorage.getItem('rotinaAba') || 'semana'));
    const ajustes = ref(!props.fixa && sessionStorage.getItem('rotinaAjustes') === '1'); // Diário (fixa) não herda Ajustes da Rotina
    const deAj = ref(sessionStorage.getItem('ajDe') === 'rotina'); if (deAj.value) sessionStorage.removeItem('ajDe');
    const abrirAjustes = (v) => { if (!v && deAj.value) { deAj.value = false; sessionStorage.setItem('rotinaAjustes', '0'); return emit('ir', 'mais'); } ajustes.value = v; sessionStorage.setItem('rotinaAjustes', v ? '1' : '0'); window.scrollTo(0, 0); };
    const irAba = (k) => { aba.value = k; if (!props.fixa) sessionStorage.setItem('rotinaAba', k); };
    if (props.fixa) aba.value = props.fixa; else if (props.sem && aba.value === props.sem) aba.value = 'semana';
    const form = ref(null); // null = fechado; {} = nova; atividade = editar
    const viagem = ref(null); // null = fechado; { inicio } = nova; viagem = editar
    provide('rot', { contasHoje, calc, atividades, agua, cfg, hoje, editar: (a) => { form.value = a || {}; window.scrollTo(0, 0); }, abrirViagem: (v) => { viagem.value = v; }, irAba });

    // Fase 4: Dia (Lista ou Grade por hora) · Semana · Mês (Histórico + humor + Constância). Diário é área própria na Mochila.
    const abas = [['semana', 'Dia'], ['mes', 'Mês'], ['semanas', 'Semanas'], ['diario', 'Diário']] // v2.15.0: Mês virou painel; Semanas por área do jogo
     .filter(([k]) => k !== props.sem); // Atividades foi para Ajustes; Água para Saúde
    const comp = { semana: 'RotDia', semana7: 'RotSemana7', mes: 'Painel', semanas: 'RotSemanas', historico: 'Painel', falhas: 'Painel', agua: 'Agua', diario: 'Diario' };
    const alerta = computed(() => false); // bolinha no ícone de ajustes quando algo precisar de atenção
    return { deAj, calc, aba, irAba, abas, comp, form, viagem, ajustes, abrirAjustes, alerta, editar: (a) => { form.value = a || {}; window.scrollTo(0, 0); } };
  },
  template: `
  <section v-if="form" class="pilha rot-pag">
    <Form :atividade="form" :voltar="ajustes ? 'Ajustes' : 'Rotina'" @fechar="form=null"></Form>
  </section>
  <section v-if="ajustes" v-show="!form" class="pilha rot-pag">
    <AjCab :voltar="deAj ? 'Ajustes' : 'Rotina'" area="ESCALA DE TURNOS" titulo="Rotina" sub="Atividades, regras de contagem e o seu dia." @voltar="abrirAjustes(false)"></AjCab>
    <Ajustes v-if="calc"></Ajustes>
  </section>
  <section v-show="!form && !ajustes" class="pilha">
    <div v-if="!fixa" class="rot-topo">
      <div class="abas-seg cresce">
        <button v-for="[k, n] in abas" :key="k" :class="{ ativo: aba===k }" @click="irAba(k)">{{ n }}</button>
      </div>
      <button class="btn-engr rot-aj-btn" @click="abrirAjustes(true)" aria-label="Ajustes da Rotina"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="18" r="2"/></svg><span v-if="alerta" class="dot-aviso"></span></button>
    </div>
    <component v-if="calc" :is="comp[aba]"></component>
    <button v-if="aba !== 'diario' && aba !== 'semana'" class="fab" @click="editar()" aria-label="Nova atividade">+</button>
    <Viagem v-if="viagem" :viagem="viagem" @fechar="viagem=null"></Viagem>
  </section>`
};
