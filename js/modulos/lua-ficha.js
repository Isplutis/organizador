// Ficha completa da Lua para imprimir / salvar em PDF (diálogo de impressão do navegador).
import { computed, inject, onMounted, onUnmounted, Teleport } from '../../lib/vue.esm-browser.prod.js';
import { fmtNum } from '../db.js';
import * as L from '../servicos/lua-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';

const fda = (s) => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—';
const fR = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default {
  components: { Teleport },
  emits: ['fechar'],
  setup(_, { emit }) {
    const { D, perfil, cfg } = inject('lua');
    const P = computed(() => perfil.value || {});
    const vet = (id) => D.value.vetPor[id]?.nome || '';
    const prev = computed(() => D.value.planos.filter((p) => p.cat !== 'remedio').map((p) => ({ ...p, hist: D.value.aplicacoes.filter((a) => a.planoId === p.id) })));
    const trat = computed(() => D.value.planos.filter((p) => p.cat === 'remedio').sort((a, b) => (b.inicio || '').localeCompare(a.inicio || '')));
    const pass30 = computed(() => { const d = D.value.passeios.filter((p) => p.data >= new Date(Date.now() - 30 * 864e5).toLocaleDateString('sv-SE')); return { n: d.length, min: d.reduce((a, p) => a + (p.min || 0), 0) }; });
    const totalGastos = computed(() => D.value.custos.reduce((a, r) => a + r.valor, 0));
    const imprimir = () => { document.body.classList.add('imp-lua'); setTimeout(() => window.print(), 50); };
    const depois = () => document.body.classList.remove('imp-lua');
    onMounted(() => window.addEventListener('afterprint', depois));
    onUnmounted(() => { window.removeEventListener('afterprint', depois); depois(); });
    return { D, P, cfg, vet, prev, trat, pass30, totalGastos, imprimir, fechar: () => emit('fechar'), fda, fR, fmtNum, CATS: L.CATS, hoje: fda(hojeStr()), idade: computed(() => P.value.nascimento ? L.idadeTxt(P.value.nascimento) : '') };
  },
  template: `
  <Teleport to="body">
  <div class="lua-ficha-fundo">
    <div class="lua-ficha-barra nao-imprimir"><button class="btn" @click="fechar">‹ Voltar</button><span>No celular: Compartilhar/Imprimir › Salvar como PDF</span><button class="btn primario" @click="imprimir">📄 Salvar PDF</button></div>
    <article class="lua-ficha">
      <header class="lf-cab"><div class="lf-foto"><img v-if="P.foto" :src="P.foto" alt="Foto"><span v-else>🐾</span></div>
        <div><h1>{{ P.nome || 'Lua' }}</h1><p>{{ [P.especie, P.sexo, P.raca, idade].filter(Boolean).join(' · ') }}</p><small>Ficha gerada em {{ hoje }}</small></div></header>

      <h2>Identificação</h2>
      <table class="lf-t"><tbody>
        <tr><th>Nascimento</th><td>{{ fda(P.nascimento) }}</td><th>Adoção</th><td>{{ fda(P.adocao) }}</td></tr>
        <tr><th>Pelagem</th><td>{{ P.pelagem || '—' }}</td><th>Castrada</th><td>{{ P.castrada ? 'Sim' : 'Não' }}</td></tr>
        <tr><th>Microchip</th><td>{{ P.microchip || '—' }}</td><th>Tipo sanguíneo</th><td>{{ P.sangue || '—' }}</td></tr>
        <tr><th>Plano de saúde</th><td>{{ P.plano || '—' }}</td><th>Peso atual</th><td>{{ D.pesoAtual != null ? fmtNum(D.pesoAtual) + ' kg' : '—' }}{{ P.pesoMin && P.pesoMax ? ' (ideal ' + fmtNum(P.pesoMin) + '–' + fmtNum(P.pesoMax) + ')' : '' }}</td></tr>
        <tr><th>Tutor(a)</th><td>{{ P.tutor || '—' }}</td><th>Telefone</th><td>{{ P.telefone || '—' }}</td></tr>
        <tr><th>Alergias</th><td colspan="3">{{ P.alergias || 'Nenhuma informada' }}</td></tr>
      </tbody></table>
      <template v-if="(P.docs || []).length"><h3>Documentos</h3><table class="lf-t"><tbody><tr v-for="d in P.docs" :key="d.nome"><th>{{ d.nome }}</th><td>{{ d.numero || '—' }}</td><td>{{ d.validade ? 'validade ' + fda(d.validade) : '' }}</td></tr></tbody></table></template>

      <h2>Vacinas e preventivos</h2>
      <table class="lf-t lf-l"><thead><tr><th>Item</th><th>Tipo</th><th>Aplicações</th><th>Próxima</th></tr></thead><tbody>
        <tr v-for="p in prev" :key="p.id"><td>{{ p.nome }}</td><td>{{ CATS[p.cat]?.n }}</td><td>{{ p.hist.length ? p.hist.map((a) => fda(a.data) + (a.lote ? ' (lote ' + a.lote + ')' : '') + (vet(a.vetId) ? ' · ' + vet(a.vetId) : '')).join('; ') : '—' }}</td><td>{{ p.proxima ? fda(p.proxima) : '—' }}</td></tr>
        <tr v-if="!prev.length"><td colspan="4">Nenhum cadastrado.</td></tr></tbody></table>

      <h2>Remédios e tratamentos</h2>
      <table class="lf-t lf-l"><thead><tr><th>Remédio</th><th>Dose e horários</th><th>Período</th><th>Motivo</th></tr></thead><tbody>
        <tr v-for="t in trat" :key="t.id"><td>{{ t.nome }}</td><td>{{ t.dose || '—' }} · {{ (t.horarios || []).join(', ') }}</td><td>{{ fda(t.inicio) }} – {{ t.fim ? fda(t.fim) : 'contínuo' }}</td><td>{{ t.motivo || '—' }}</td></tr>
        <tr v-if="!trat.length"><td colspan="4">Nenhum.</td></tr></tbody></table>

      <h2>Consultas</h2>
      <table class="lf-t lf-l"><thead><tr><th>Data</th><th>Motivo / veterinário</th><th>Diagnóstico e receita</th><th>Retorno</th></tr></thead><tbody>
        <tr v-for="c in D.consultas" :key="c.id"><td>{{ fda(c.data) }}</td><td>{{ c.motivo }}<br><small>{{ vet(c.vetId) }}</small></td><td>{{ c.diagnostico || '—' }}<br><small>{{ c.receita }}</small></td><td>{{ c.retorno ? fda(c.retorno) : '—' }}</td></tr>
        <tr v-if="!D.consultas.length"><td colspan="4">Nenhuma.</td></tr></tbody></table>

      <h2>Exames</h2>
      <table class="lf-t lf-l"><thead><tr><th>Data</th><th>Exame</th><th>Resultado</th><th>Referência</th></tr></thead><tbody>
        <tr v-for="e in D.exames" :key="e.id"><td>{{ fda(e.data) }}</td><td>{{ e.nome }}</td><td>{{ e.resultado || '—' }}</td><td>{{ e.ref || '—' }}</td></tr>
        <tr v-if="!D.exames.length"><td colspan="4">Nenhum.</td></tr></tbody></table>

      <div class="lf-2">
        <section><h2>Peso</h2><table class="lf-t lf-l"><tbody><tr v-for="p in D.pesos.slice(0, 12)" :key="p.id"><td>{{ fda(p.data) }}</td><td>{{ fmtNum(p.kg) }} kg</td></tr><tr v-if="!D.pesos.length"><td>Sem registros.</td></tr></tbody></table></section>
        <section><h2>Sintomas</h2><table class="lf-t lf-l"><tbody><tr v-for="s in D.sintomas.slice(0, 15)" :key="s.id"><td>{{ fda(s.data) }}</td><td>{{ s.desc }} <small>({{ s.intens }})</small></td></tr><tr v-if="!D.sintomas.length"><td>Sem registros.</td></tr></tbody></table></section>
      </div>

      <h2>Rotina</h2>
      <table class="lf-t"><tbody>
        <tr><th>Ração</th><td>{{ cfg.refeicoes.racao || '—' }}{{ cfg.refeicoes.gDia ? ' · ' + fmtNum(cfg.refeicoes.gDia) + ' g/dia' : '' }}</td><th>Refeições</th><td>{{ (cfg.refeicoes.horarios || []).join(', ') || '—' }}</td></tr>
        <tr><th>Passeios (meta)</th><td>{{ cfg.passeios.meta }}/dia · {{ cfg.passeios.minutos }} min</td><th>Últimos 30 dias</th><td>{{ pass30.n }} passeios · {{ pass30.min }} min</td></tr>
        <tr><th>Escovação</th><td>{{ D.escov.length ? 'última em ' + fda(D.escov[0].data) : '—' }}</td><th>Gastos registrados</th><td>{{ fR(totalGastos) }}</td></tr>
      </tbody></table>

      <h2>Veterinários</h2>
      <table class="lf-t lf-l"><tbody><tr v-for="v in D.vets" :key="v.id"><td><b>{{ v.nome }}</b><br><small>{{ [v.clinica, v.esp].filter(Boolean).join(' · ') }}</small></td><td>{{ v.tel || '—' }}</td><td>{{ v.endereco || '' }}</td></tr><tr v-if="!D.vets.length"><td>Nenhum cadastrado.</td></tr></tbody></table>
      <footer class="lf-rod">Organizador · ficha da {{ P.nome || 'Lua' }}</footer>
    </article>
  </div>
  </Teleport>`
};
