// Finanças › Plano (v2.51.0): o ano inteiro, meses certos × provisórios, e o ajuste de cada mês (grava sozinho).
import { computed, reactive, ref, watch, nextTick } from '../../lib/vue.esm-browser.prod.js';
import { avisar, confirmar } from '../ui.js';
import { lerValor, r2, soma } from '../servicos/fin-conta.js';
import * as F from '../servicos/fin-servico.js';
import { GR, R0, mesN, mesC, mesL, mesAno, campo, Tag } from './fin-ui.js';

// arquivo do plano: os valores não ficam no código do app, que é público
export async function abrirArquivoPlano(ev) {
  const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return null;
  try {
    const p = F.lerArquivoPlano(await f.text()), m = Object.keys(p.meses).sort(), g = soma(p.caixinhas.map((x) => x.saldo));
    if (!(await confirmar({ titulo: 'Importar o plano', texto: `${m.length} meses (${mesAno(m[0])} a ${mesAno(m.at(-1))}), ${p.itens.length} contas e gastos futuros, ${R0(g)} guardados. Troca o plano desses meses, os saldos e as datas dos cartões. Contas fixas do cadastro antigo saem. Gastos já lançados não mudam.`, ok: 'Importar' }))) return null;
    await F.importarPlano(p); avisar('Plano importado'); return m[0];
  } catch (e) { avisar(e.message); return null; }
}

export default {
  components: { Tag }, props: { fin: Object, anoIni: String }, emits: ['entrada'],
  setup(p) {
    const ano = ref(p.anoIni), P = computed(() => p.fin.plano(ano.value)), M = computed(() => P.value.meses);
    const sel = ref(p.fin.mesHoje.startsWith(ano.value) ? p.fin.mesHoje : ano.value + '-01'), m = computed(() => M.value.find((x) => x.m === sel.value) || M.value[0]);
    const mudar = (n) => { ano.value = String(+ano.value + n); sel.value = ano.value + '-01'; };
    const meta = computed(() => p.fin.meta), mx = computed(() => Math.max(1, meta.value, ...M.value.map((x) => x.total || 0)) * 1.04), H = 150;
    const dez = computed(() => M.value[11]), certos = computed(() => M.value.filter((x) => x.certo)), prov = computed(() => M.value.filter((x) => !x.certo && !x.vazio)), cred = computed(() => M.value.filter((x) => x.combinado > 0 && x.m >= p.fin.mesHoje));
    const num = (n) => (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace('-', '−');
    // ---------- editor ----------
    const E = reactive({ renda: '', casa: '', bolsa: '', gl: '', tetos: {}, fat: {}, credito: false, rep: false }), erro = ref('');
    const carregar = () => { const c = F.campos(p.fin, sel.value); for (const k of ['renda', 'casa', 'bolsa', 'gl']) E[k] = campo(c[k]); E.tetos = Object.fromEntries(p.fin.cats.map((x) => [x.id, campo(+c.tetos[x.id] || 0)])); E.fat = Object.fromEntries(p.fin.cartoes.map((k) => [k.id, campo(+c.fat[k.id] || 0)])); E.credito = c.credito; erro.value = ''; };
    watch(sel, () => { E.rep = false; carregar(); }, { immediate: true });
    // o plano pode mudar por fora (importação, outro aparelho): recarrega se ninguém estiver digitando
    watch(() => JSON.stringify(F.campos(p.fin, sel.value)), () => { if (!document.activeElement?.closest?.('#fn-ed')) carregar(); });
    async function gravar(extra = {}) {
      const val = (t) => (String(t).trim() === '' ? 0 : lerValor(t)), c = { renda: val(E.renda), casa: val(E.casa), bolsa: val(E.bolsa), gl: val(E.gl), tetos: {}, fat: {}, credito: E.credito, certo: m.value.certo };
      const tet = F.campos(p.fin, sel.value).tetos; // mantém o teto de categoria apagada: ela pode voltar
      for (const [k, v] of Object.entries(E.tetos)) c.tetos[k] = val(v); for (const [k, v] of Object.entries(E.fat)) c.fat[k] = val(v);
      if ([c.renda, c.casa, c.bolsa, c.gl, ...Object.values(c.tetos), ...Object.values(c.fat)].some(Number.isNaN)) return (erro.value = 'Não entendi um dos valores. Use 1234,56.');
      erro.value = ''; c.tetos = { ...tet, ...c.tetos };
      try { await F.salvarMeses({ [sel.value]: { ...c, ...extra } }); if (E.rep) await F.repetirNosProvisorios(p.fin, sel.value, c); } catch (e) { erro.value = e.message; }
    }
    async function marcar() { const c = !m.value.certo; await gravar({ certo: c }); if (!erro.value) avisar(`${mesN(sel.value)} agora é ${c ? 'certo' : 'provisório'}`); }
    const temOrig = computed(() => M.value.some((x) => p.fin.planoDe(x.m).orig));
    async function voltar() { if (await confirmar({ titulo: 'Voltar ao plano aprovado', texto: `Salário, bolsa, contas da casa e tetos de ${ano.value} voltam ao arquivo importado. Entradas, gastos e contas cadastradas não mudam.`, ok: 'Voltar' })) { await F.voltarAoAprovado(ano.value); await nextTick(); setTimeout(carregar, 200); avisar('Plano aprovado de volta'); } }
    async function ir(x) { sel.value = x; await nextTick(); document.getElementById('fn-ed')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    const partes = computed(() => { const x = m.value; const B = [['Casa', '#8a5a30', x.casa], ['Fixos', '#D9C27A', x.fixo], ['Faturas', '#E8695C', r2(x.fat + x.credAnt)], ['Avulsos', '#B9A0E6', x.extra], ['Dia a dia', '#6FB4D2', x.dia], ['Ajuda à Lavinia', '#E2B6C4', x.ajuda], ['Sobra', '#8FC27A', Math.max(0, x.sobra)]].filter((b) => b[2] > 0), t = soma(B.map((b) => b[2])) || 1; return B.map(([n, c, v]) => ({ n, c, v, p: v / t * 100 })); });
    const lav = computed(() => { const x = m.value, bo = x.bol.n ? x.bol.v : +F.campos(p.fin, sel.value).bolsa, gl = +F.campos(p.fin, sel.value).gl, s = bo - gl; if (!bo && !gl) return 'Preencha quando souberem o valor da bolsa.'; return (x.bol.n ? `Bolsa recebida: ${R0(bo)}. ` : '') + (s >= 0 ? `Ela consegue guardar ${R0(s)} neste mês, e isso entra no total de vocês.` : `Faltam ${R0(-s)}. Você cobre essa diferença, e o plano já desconta.`); });
    async function importar(ev) { const r = await abrirArquivoPlano(ev); if (r) { ano.value = r.slice(0, 4); sel.value = r; setTimeout(carregar, 200); } }
    const dif = computed(() => { const r = p.fin.reserva(); return ano.value === p.fin.mesHoje.slice(0, 4) && r.esp != null && Math.abs(r.dif) > 100 && P.value.base.m < p.fin.mesHoje ? r.dif : 0; });
    async function refazer() { if (await confirmar({ titulo: 'Refazer a projeção', texto: `O plano passa a contar a partir dos ${R0(p.fin.guardado)} guardados hoje. Os meses que já passaram ficam sem total.`, ok: 'Refazer' })) { await F.partirDeHoje(p.fin); avisar('Projeção refeita a partir de hoje'); } }
    const grupos = computed(() => Object.entries(GR).map(([k, g]) => ({ k, n: g[0], c: g[1], L: p.fin.cats.filter((c) => c.paiId === k) })).filter((g) => g.L.length));
    return { ano, P, M, sel, m, mudar, meta, mx, H, dez, certos, prov, cred, num, E, erro, gravar, marcar, temOrig, voltar, ir, partes, lav, dif, refazer, importar, grupos, R0, mesN, mesC, mesL, mesAno };
  },
  template: `
  <div>
    <div class="fn-mes"><button aria-label="Ano anterior" @click="mudar(-1)">‹</button><b>{{ ano }}</b><button aria-label="Próximo ano" @click="mudar(1)">›</button></div>
    <div class="fn-duas"><div>
      <section class="fn-card m"><div class="fn-t"><h2>{{ dez.total != null ? 'Dezembro fecha com ' + R0(dez.total) : 'Sem plano para ' + ano }}</h2></div><div class="fn-b">
        <p v-if="dez.total == null" class="s">Importe o arquivo do plano ou preencha um mês no quadro de ajuste.</p>
        <p v-else class="s"><template v-if="meta">{{ P.bate ? 'A reserva de ' + R0(meta) + ' sai em ' + mesL(P.bate) + '. ' : 'A reserva de ' + R0(meta) + ' não sai em ' + ano + '. ' }}</template><template v-if="dez.dela > 0">{{ R0(dez.dela) }} disso vêm da Lavinia. </template><template v-for="x in cred" :key="x.m">{{ mesN(x.m) }} precisa de {{ R0(x.combinado) }} no crédito. </template></p>
        <template v-if="dez.total != null"><div class="fn-pa" :style="{ height: H + 'px' }"><span v-if="meta" :style="{ bottom: meta / mx * H + 'px' }"></span><button v-for="x in M" :key="x.m" :aria-label="mesN(x.m) + ', ' + (x.total == null ? 'fora do plano' : R0(x.total) + ', ' + (x.certo ? 'certo' : 'provisório'))" @click="ir(x.m)"><b class="d" :style="{ height: x.dela / mx * H + 'px' }"></b><b :class="{ certo: x.certo, on: x.m === sel }" :style="{ height: Math.max(0, (x.total || 0) - x.dela) / mx * H + 'px' }"></b></button></div>
        <div class="fn-pam"><span v-for="x in M" :key="x.m">{{ mesC(x.m) }}</span></div><p v-if="meta" class="s">A linha tracejada é a meta de {{ R0(meta) }}.</p>
        <div class="fn-leg"><span style="--c:#8FC27A">Certo</span><span style="--c:#8a7048">Provisório</span><span v-if="dez.dela > 0" style="--c:#E2B6C4">Guardado pela Lavinia</span></div></template>
        <p v-if="dif" class="s">O guardado está {{ R0(Math.abs(dif)) }} {{ dif < 0 ? 'abaixo' : 'acima' }} do que o plano esperava hoje. <button class="fn-link" @click="refazer">Refazer a projeção com o saldo de hoje</button></p>
        <div class="fn-ac"><label class="btn fn-arq">Importar arquivo do plano<input type="file" accept=".json,application/json" @change="importar"></label><button v-if="temOrig" class="btn" @click="voltar">Voltar ao plano aprovado</button></div></div></section>
      <section v-for="[t, L] in [['Certo', certos], ['Provisório', prov]]" :key="t" v-show="L.length" class="fn-card" :class="{ pv: t !== 'Certo' }"><div class="fn-t"><h2>{{ t }}</h2><span class="n">{{ L.length }} {{ L.length === 1 ? 'mês' : 'meses' }}</span></div><div class="fn-b">
        <p v-if="t !== 'Certo'" class="s">Contas feitas com a previsão de hoje. Toque em um mês para ajustar e depois marcar como certo.</p>
        <table class="fn-pt"><thead><tr><th>Mês</th><th>Entra</th><th>Sai</th><th>Guarda</th><th>Total</th></tr></thead><tbody><tr v-for="x in L" :key="x.m" :aria-selected="x.m === sel"><td><button @click="ir(x.m)">{{ mesC(x.m) }}</button></td><td class="n">{{ num(x.renda) }}</td><td class="n">{{ num(x.sai) }}</td><td class="n" :class="x.mostra < 0 ? 'ruim' : 'bom'">{{ num(x.mostra) }}</td><td class="n">{{ x.total == null ? '–' : num(x.total) }}</td></tr></tbody></table></div></section>
    </div>
    <section id="fn-ed" class="fn-card m"><div class="fn-t"><h2>Ajustar {{ mesL(sel) }}</h2><Tag :r="m.certo ? { k: '', n: 'Certo' } : { k: 'z', n: m.vazio ? 'Sem plano' : 'Provisório' }"/></div><div class="fn-b" @change="$event.target.closest('.fn-nao') || gravar()">
      <div class="fn-st"><b v-for="x in partes" :key="x.n" :style="{ '--c': x.c, width: x.p + '%' }"></b></div><div class="fn-leg"><span v-for="x in partes" :key="x.n" :style="{ '--c': x.c }">{{ x.n }}: {{ num(x.v) }}</span></div>
      <h3>Dinheiro que entra</h3><div class="fn-cam"><label class="fn-f">Salário previsto, líquido<input v-model="E.renda" inputmode="decimal"></label><button class="btn" @click="$emit('entrada', null, sel)">Informar recebido</button></div>
      <p class="s">{{ m.sal.n ? 'Caíram ' + R0(m.sal.v) + '. O plano usa esse valor no lugar da previsão.' : 'Ainda não recebido: o plano usa a previsão.' }}{{ m.out.n ? ' Mais ' + R0(m.out.v) + ' de outras entradas.' : '' }}</p>
      <h3>Lavinia na outra cidade</h3><div class="fn-cam"><label class="fn-f">Bolsa por mês<input v-model="E.bolsa" inputmode="decimal"></label><label class="fn-f">Gastos dela lá<input v-model="E.gl" inputmode="decimal"></label></div><p class="s">{{ lav }}</p>
      <h3>Tetos do mês</h3><div class="fn-cam"><label class="fn-f">Contas da casa<input v-model="E.casa" inputmode="decimal"></label><p class="s">Dia a dia<br><b class="n fn-tt">{{ R0(m.teto) }}</b></p></div>
      <details><summary>Mudar teto de cada categoria</summary><div v-for="g in grupos" :key="g.k" class="fn-tg" :style="{ '--c': g.c }"><b>{{ g.n }}</b><div class="fn-cam"><label v-for="c in g.L" :key="c.id" class="fn-f">{{ c.nome }}<input v-model="E.tetos[c.id]" inputmode="decimal"></label></div></div></details>
      <details><summary>Faturas e crédito</summary><p class="s">O que já estava contratado antes do app em cada fatura que vence neste mês. Compras e assinaturas lançadas aqui entram sozinhas.</p><div class="fn-cam"><label v-for="k in fin.cartoes" :key="k.id" class="fn-f">Fatura {{ k.nome }}<input v-model="E.fat[k.id]" inputmode="decimal"></label></div><label class="fn-ck"><input type="checkbox" v-model="E.credito">Se faltar dinheiro, o mercado pode ir para o crédito</label></details>
      <label class="fn-ck fn-nao"><input type="checkbox" v-model="E.rep" @change="gravar()">Repetir nos meses provisórios seguintes</label>
      <p v-if="erro" class="ruim" role="alert">{{ erro }}</p>
      <div class="fn-ac"><button class="btn primario" @click="marcar">{{ m.certo ? 'Voltar para provisório' : 'Marcar como certo' }}</button></div></div></section></div>
  </div>`
};
