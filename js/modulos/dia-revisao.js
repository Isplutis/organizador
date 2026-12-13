// Revisão da noite: 1) hoje (resumo + pendências) · 2) diário · 3) amanhã (plano previsto + hora de dormir).
// Abre sozinha na primeira abertura após o horário configurado (padrão 21h) e pelo botão do To-Do.
import { ref, reactive, computed, watch, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import * as R from '../servicos/rotina-servico.js';
import * as D from '../servicos/diario-servico.js';
import * as C from '../servicos/cripto-servico.js';
import { diasDeEstudo, lerDuracao, hm } from '../servicos/estudos-servico.js';
import { lerMeta as lerMetaSono, fmtDur, minutosEntre } from '../servicos/sono-servico.js';
import { salvarCompromisso } from '../servicos/extras-servico.js';
import { fmtR } from '../servicos/fin-servico.js';
import PlanoCampos from './plano-campos.js';
import { salvarTela, META_TELA } from '../servicos/detox-servico.js';
import Passos from './passos.js';
import DiarioForm, { Cadeado } from './diario-form.js';

export default {
  components: { Modal, PlanoCampos, DiarioForm, Cadeado, Passos },
  setup() {
    const cfg = vivo(() => DS.lerCfg(), null), planos = vivo(() => DS.lerPlanos(), {});
    const atividades = vivo(() => db.atividades.toArray(), []), marcacoes = vivo(() => db.marcacoes.toArray(), []), agua = vivo(() => db.agua.toArray(), []);
    const aguaCfg = vivo(() => R.lerCfgAgua(), null), viagens = vivo(() => db.viagens.toArray(), []), sessoes = vivo(() => db.sessoes.toArray(), []);
    const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const luaHoje = vivo(() => db.luaReg.where('data').equals(R.hojeStr()).toArray(), []);
    const lancs = vivo(() => db.fLanc.where('data').equals(R.hojeStr()).toArray(), []);
    const sono = vivo(() => db.sSono.toArray(), []), metaSono = vivo(() => lerMetaSono(), 480);
    const casaDados = casaVivo();
    const aberto = ref(false), passo = ref(1), dia = ref(R.hojeStr());
    const e = reactive(D.vazio(dia.value));
    const f = reactive({ acordei: '', tipo: 'normal', pular: [], horas: {}, extras: [], nome: '', hora: '' });
    const tl = reactive({ cel: '', red: '' }); // tempo de tela de hoje (Detox), em minutos
    const amanha = computed(() => DS.amanha(dia.value));

    const calc = computed(() => aguaCfg.value && R.criarCalc({ casa: casaDados.value, planos: planos.value, diaCfg: cfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: aguaCfg.value, hoje: dia.value, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value), inicio: inicioCont.value?.data || '' }));
    const resumo = computed(() => {
      const c = calc.value; if (!c) return null;
      const d = c.dia(dia.value), litros = c.litros(dia.value), meta = c.cfgEm(dia.value).limiar;
      const vivos = luaHoje.value.filter((r) => !r.excluido), pas = vivos.filter((r) => r.tipo === 'passeio');
      const gastos = C.finAberta() ? lancs.value.filter((l) => !l.excluido && !l._bloq && l.tipo === 'desp').reduce((a, l) => a + (l.valorBRL ?? l.valor ?? 0), 0) : null;
      return { p: d.t ? Math.round(d.f / d.t * 100) : null, f: d.f, t: d.t, litros, meta, passeios: pas.length, minLua: pas.reduce((a, p) => a + (p.min || 0), 0), refeicoes: vivos.filter((r) => r.tipo === 'refeicao').length, gastos };
    });
    const pendentes = computed(() => (calc.value ? calc.value.ocorrencias(dia.value).filter((o) => !o.a.agua && calc.value.status(o, dia.value) === 'p') : []));
    async function marcarP(o, v) { await R.marcar(dia.value, o.a.id, o.horaOrig ?? o.hora, v); }
    async function paraAmanha(o) {
      await salvarCompromisso({ tipo: 'comp', titulo: o.a.nome, data: amanha.value, hora: o.hora || '' });
      const p = planos.value[dia.value] || {};
      await DS.salvarPlano(dia.value, { ...p, dispensado: false, pular: [...new Set([...(p.pular || []), o.a.id])] });
      avisar(o.a.nome + ' → amanhã');
    }
    // sono da última noite (para o diário)
    const sonoTxt = computed(() => { const n = sono.value.filter((s) => !s.excluido && s.levantou && s.data === dia.value)[0]; return n ? fmtDur(minutosEntre(n.deitou, n.levantou)) + ' dormidas' : ''; });
    const estadoDi = computed(() => D.estado());
    const deitar = computed(() => (f.acordei ? DS.hhmm((DS.min(f.acordei) - (metaSono.value || 480) + 1440) % 1440) : ''));

    async function abrir() {
      dia.value = R.hojeStr(); passo.value = 1;
      Object.assign(e, D.vazio(dia.value)); if (D.estado() !== 'bloqueado') Object.assign(e, await D.ler(dia.value));
      const p = planos.value[amanha.value], c = cfg.value || DS.CFG_PADRAO;
      Object.assign(f, { acordei: p?.acordei || c.acordar, tipo: p?.tipo || DS.tipoPadrao(c, amanha.value), pular: [...(p?.pular || [])], horas: { ...(p?.horas || {}) }, extras: [], nome: '', hora: '' });
      Object.assign(tl, { cel: '', red: '' }); try { const t = await db.dTela.get(dia.value); if (t) Object.assign(tl, { cel: t.celular ? hm(t.celular) : '', red: t.redes ? hm(t.redes) : '' }); } catch { /* ok */ }
      aberto.value = true;
    }
    const etapas = computed(() => ['hoje', ...(estadoDi.value === 'bloqueado' ? ['cadeado'] : ['humor', 'escalas', 'textos1', 'textos2']), 'tela', 'acordar', 'tipo', 'extras']);
    const etapa = computed(() => etapas.value[passo.value - 1]);
    async function irPara(n) {
      if (D.estado() !== 'bloqueado' && !D.temConteudo(e)) Object.assign(e, await D.ler(dia.value)); // abriu o cadeado agora
      passo.value = Math.max(1, Math.min(n, etapas.value.length));
    }
    async function concluir() {
      if (D.estado() !== 'bloqueado' && D.temConteudo(e)) await D.salvar(e);
      if (tl.cel !== '' || tl.red !== '') { const c = tl.cel === '' ? 0 : lerDuracao(tl.cel), r = tl.red === '' ? 0 : lerDuracao(tl.red); if (isNaN(c) || isNaN(r)) avisar('Tempo de tela não salvo: use 220, 3h40 ou 1h30min1s'); else await salvarTela(dia.value, Math.round(c), Math.round(r)); }
      if (f.nome.trim()) f.extras.push({ nome: f.nome.trim(), hora: f.hora });
      const p = planos.value[amanha.value];
      await DS.salvarPlano(amanha.value, { acordei: f.acordei, tipo: f.tipo, pular: f.pular, horas: f.horas, dispensado: false, previsto: !(p && !p.previsto && !p.dispensado) });
      for (const x of f.extras) await salvarCompromisso({ tipo: 'comp', titulo: x.nome, data: amanha.value, hora: x.hora || '' });
      await DS.marcarRevisao(dia.value, { feita: true });
      aberto.value = false; avisar('Boa noite! Amanhã está planejado' + (deitar.value ? ' · deite às ' + deitar.value : ''));
    }
    async function depois() { if (!(await DS.lerRevisao(dia.value))) await DS.marcarRevisao(dia.value, { dispensada: true }); aberto.value = false; }

    const conferir = async (abertura = false) => {
      const c = cfg.value; if (!c || c.revisar === false || aberto.value) return;
      const d = new Date(), agoraM = d.getHours() * 60 + d.getMinutes();
      if (agoraM < DS.min(c.revisaoHora || '21:00')) return;
      const r = await DS.lerRevisao(R.hojeStr());
      if (!r || (abertura && !r.feita)) abrir();
    };
    watch(aberto, (v) => window.dispatchEvent(new CustomEvent('questionario', { detail: { aberto: v, tipo: 'revisao' } })));
    let t = null; const ev = () => abrir(), evc = (e) => conferir(!!e?.detail?.abertura);
    onMounted(() => { t = setInterval(() => conferir(), 30000); setTimeout(() => conferir(), 2000); window.addEventListener('abrir-revisao', ev); window.addEventListener('conferir-questionario', evc); });
    onUnmounted(() => { clearInterval(t); window.removeEventListener('abrir-revisao', ev); window.removeEventListener('conferir-questionario', evc); });
    return { tl, META_TELA, etapas, etapa, cfg, aberto, passo, dia, amanha, e, f, resumo, pendentes, marcarP, paraAmanha, sonoTxt, estadoDi, deitar, metaSono, irPara, concluir, depois, fmtR, fmtDur, hm };
  },
  template: `
  <Passos v-if="aberto && cfg" titulo="🌙 Revisão da noite" :total="etapas.length" :passo="passo" @update:passo="irPara" fechar="Depois" concluir="Boa noite ✓" @fechar="depois" @concluir="concluir">
    <template v-if="etapa==='hoje'">
      <h3 class="pz-perg">Como foi hoje</h3>
      <div v-if="resumo" class="rv-res">
        <div><b>{{ resumo.p == null ? '–' : resumo.p + '%' }}</b><small>do dia · {{ resumo.f }}/{{ resumo.t }}</small></div>
        <div><b>{{ resumo.litros.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) }} L</b><small>água · meta {{ resumo.meta.toLocaleString('pt-BR') }}</small></div>
        <div><b>{{ resumo.passeios }} · {{ resumo.minLua }} min</b><small>passeios da Lua</small></div>
        <div><b>{{ resumo.gastos == null ? '🔒' : fmtR(resumo.gastos) }}</b><small>gastos de hoje</small></div>
      </div>
      <div class="pz-sub">{{ pendentes.length ? 'Ficou pendente (' + pendentes.length + ')' : 'Nada pendente 🎉' }}</div>
      <div class="rv-lista">
        <div v-for="o in pendentes" :key="o.id" class="rv-pend">
          <span class="cresce">{{ o.a.nome }}<small v-if="o.hora"> · {{ o.hora }}</small></span>
          <button class="btn-st f" @click="marcarP(o, 'f')" aria-label="Fiz">✓</button>
          <button class="btn-st n" @click="marcarP(o, 'n')" aria-label="Não fiz">✕</button>
          <button class="btn-st rv-am" @click="paraAmanha(o)" aria-label="Passar para amanhã">→</button>
        </div>
      </div>
      <p v-if="pendentes.length" class="pz-info">→ passa para amanhã e não conta no % de hoje.</p>
    </template>
    <template v-else-if="etapa==='cadeado'"><h3 class="pz-perg">Diário</h3><Cadeado></Cadeado><p class="pz-info">Ou toque em Pular para ir ao plano de amanhã.</p></template>
    <template v-else-if="etapa==='tela'"><h3 class="pz-perg">Tempo de tela de hoje</h3>
      <p class="pz-info">Abra o "Bem-estar digital" do celular e copie os números (ex.: 3h40, 1h30min1s, 1:30 ou 220 minutos). Pode pular.</p>
      <div class="acoes" style="gap:10px"><label class="campo" style="flex:1">Celular<input v-model="tl.cel" type="text" :placeholder="'meta ' + hm(META_TELA.celular)"></label><label class="campo" style="flex:1">Redes sociais<input v-model="tl.red" type="text" :placeholder="'meta ' + hm(META_TELA.redes)"></label></div></template>
    <DiarioForm v-else-if="['humor','escalas','textos1','textos2'].includes(etapa)" :e="e" :sono-txt="sonoTxt" :parte="etapa"></DiarioForm>
    <template v-else>
      <PlanoCampos :f="f" :dia="amanha" :cfg="cfg" :parte="etapa" :pergunta="etapa==='acordar' ? 'A que horas pretende acordar amanhã?' : ''"></PlanoCampos>
      <div v-if="etapa==='acordar' && deitar" class="rv-dormir">🛏 Para dormir {{ fmtDur(metaSono) }}, deite às <b>{{ deitar }}</b></div>
    </template>
  </Passos>`
};
