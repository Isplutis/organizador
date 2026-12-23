// Finanças › Contas (v2.29.0): saldo de cada conta com "conferir" (digita o saldo do app do banco; a diferença vira acerto no
// saldo inicial, sem contar como receita ou despesa) + o resumo de cofre, cartões e vencimentos que já existia.
import { reactive, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { db, lerNumero, agora } from '../db.js';
import { avisar, Modal } from '../ui.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';
import Resumo from './fin-resumo.js';

const R = (n) => F.fmtR(n, 2), ddmm = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');

// acerto: o saldo do app passa a ser o informado (só em R$; conta em dólar mostra o total convertido e não é ajustada aqui)
export async function conferirSaldo(conta, saldoApp, saldoBanco) {
  const dif = Math.round((saldoBanco - saldoApp) * 100) / 100, hoje = hojeStr(), c = await db.fContas.get(conta.id);
  await db.fContas.put({ ...c, saldoInicial: { ...(c.saldoInicial || {}), BRL: Math.round(((c.saldoInicial?.BRL || 0) + dif) * 100) / 100 }, conferidoEm: hoje, atualizadoEm: agora() });
  if (new Date(hoje + 'T12:00').getDay() === 0) { const m = (await db.meta.get('finJogo')) || { chave: 'finJogo', dias: {}, meses: {} }; m.conferido = { ...(m.conferido || {}), [hoje]: true }; await db.meta.put({ ...m, atualizadoEm: agora() }); }
  return dif;
}

// lista de contas com o "conferir" (usada em Contas e na Revisão de domingo)
export const Conferir = {
  components: { Modal },
  setup() {
    const { fin } = inject('fin');
    const contas = computed(() => (fin.value?.contas || []).filter((c) => !c.excluido));
    const cf = reactive({ aberto: false, c: null, valor: '' });
    const abrir = (c) => Object.assign(cf, { aberto: true, c, valor: '' });
    const dif = computed(() => { const v = lerNumero(cf.valor); return cf.valor !== '' && !isNaN(v) ? Math.round((v - cf.c.brl) * 100) / 100 : null; });
    async function salvar() {
      const v = lerNumero(cf.valor); if (cf.valor === '' || isNaN(v)) return avisar('Digite o saldo que aparece no banco');
      const d = await conferirSaldo(cf.c, cf.c.brl, v); cf.aberto = false;
      avisar(Math.abs(d) < 0.01 ? 'Bateu certinho' : 'Saldo acertado em ' + R(d) + (new Date().getDay() === 0 ? ' · +15 XP' : ''));
    }
    return { contas, cf, abrir, dif, salvar, R, ddmm };
  },
  template: `
    <section class="f3-card">
      <span class="tj-et">SALDOS · CONFERIR COM O BANCO</span>
      <div v-for="c in contas" :key="c.id" class="f4-fat">
        <span class="f4-t"><b>{{ c.nome }}</b><small>{{ c.conferidoEm ? 'conferido em ' + ddmm(c.conferidoEm) : 'nunca conferido' }}{{ c.usd ? ' · inclui US$ convertido' : '' }}{{ c.totalCx ? ' · caixinhas ' + R(c.totalCx) : '' }}</small></span>
        <span class="f4-v">{{ R(c.totalBRL) }}</span><button class="f4-conf" :aria-label="'Conferir ' + c.nome" @click="abrir(c)">conferir</button>
      </div>
      <small class="dica">Digite o saldo que aparece no app do banco. Se não bater, o app acerta a diferença (sem virar receita ou despesa). Domingo é dia de conferir: +15 XP.</small>
    </section>
    <Modal v-if="cf.aberto" :titulo="'Conferir ' + cf.c.nome" @fechar="cf.aberto=false">
      <p class="suave">No app: {{ R(cf.c.brl) }} (em reais, fora as caixinhas). Qual saldo aparece no banco agora?</p>
      <label class="campo">Saldo no banco (R$)<input v-model="cf.valor" inputmode="decimal" placeholder="0,00" autofocus></label>
      <p v-if="dif != null" class="f4-dif">{{ Math.abs(dif) < 0.01 ? 'Bateu certinho.' : 'Diferença de ' + R(dif) + ': vou acertar o saldo para bater com o banco.' }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="cf.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Confirmar</button></div>
    </Modal>`
};

export default {
  components: { Conferir, Resumo },
  template: `<div class="f3"><Conferir></Conferir><h3 class="f3-tit">Cofre, cartões e vencimentos</h3><Resumo></Resumo></div>`
};
