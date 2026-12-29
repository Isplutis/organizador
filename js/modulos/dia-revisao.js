// Revisão da noite, no diário de campo: 1) hoje (resumo + pendências) · 2) tempo de tela · 3) amanhã (plano previsto + hora de dormir) · 4) carimbo (salva). O Diário saiu na v2.21.0.
// Abre sozinha na primeira abertura após o horário configurado (padrão 21h) e pelo botão do To-Do.
import { ref, reactive, computed, watch, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { podeConcluir } from './checar-rotina.js';
import { db, vivo } from '../db.js';
import { avisar, Modal } from '../ui.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import * as R from '../servicos/rotina-servico.js';
import { diasDeEstudo, lerDuracao, hm } from '../servicos/estudos-servico.js';
import { lerMeta as lerMetaSono, fmtDur } from '../servicos/sono-servico.js';
import { salvarCompromisso } from '../servicos/extras-servico.js';
import { fmtR } from '../servicos/fin-servico.js';
import { rec } from '../servicos/resumo-servico.js';
import PlanoCampos from './plano-campos.js';
import { salvarTela, META_TELA } from '../servicos/detox-servico.js';
import { nomeDe } from '../servicos/passos-servico.js';
import { ATIV_PASSEIO, passeioNoHorario } from '../servicos/lua-servico.js';
import Passos, { ic, rascunho } from './passos.js';

const PARTES = [['hoje', 'Hoje', 'lua'], ['tela', 'Tela', 'cel'], ['acordar', 'Acordar', 'rel'], ['tipo', 'Tipo', 'sol'], ['extras', 'Extras', 'pena'], ['fecho', 'Carimbo', 'selo']].map(([k, aba, i]) => ({ k, aba, ic: i }));

export default {
  components: { Modal, PlanoCampos, Passos },
  setup() {
    const cfg = vivo(() => DS.lerCfg(), null), planos = vivo(() => DS.lerPlanos(), {});
    const atividades = vivo(() => db.atividades.toArray(), []), marcacoes = vivo(() => db.marcacoes.toArray(), []), agua = vivo(() => db.agua.toArray(), []);
    const aguaCfg = vivo(() => R.lerCfgAgua(), null), viagens = vivo(() => db.viagens.toArray(), []), sessoes = vivo(() => db.sessoes.toArray(), []);
    const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const luaHoje = vivo(() => db.luaReg.where('data').equals(R.hojeStr()).toArray(), []);
    const metaSono = vivo(() => lerMetaSono(), 480);
    const casaDados = casaVivo();
    const aberto = ref(false), passo = ref(0), selo = ref(''), dia = ref(R.hojeStr());
    const f = reactive({ acordei: '', tipo: 'normal', pular: [], horas: {}, extras: [], nome: '', hora: '' });
    const tl = reactive({ cel: '', red: '' }); // tempo de tela de hoje (Detox), em minutos
    const amanha = computed(() => DS.amanha(dia.value));

    const calc = computed(() => aguaCfg.value && R.criarCalc({ casa: casaDados.value, planos: planos.value, diaCfg: cfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: aguaCfg.value, hoje: dia.value, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value), inicio: inicioCont.value?.data || '' }));
    const resumo = computed(() => {
      const c = calc.value; if (!c) return null;
      const d = c.dia(dia.value), litros = c.litros(dia.value), meta = c.cfgEm(dia.value).limiar;
      const vivos = luaHoje.value.filter((r) => !r.excluido), pas = vivos.filter((r) => r.tipo === 'passeio');
      const gastos = rec.dados?.lanc ? rec.dados.lanc.reduce((a, l) => a + (l[0] === R.hojeStr() ? l[3] : 0), 0) / 100 : null;
      return { p: d.t ? Math.round(d.f / d.t * 100) : null, f: d.f, t: d.t, litros, meta, passeios: pas.length, minLua: pas.reduce((a, p) => a + (p.min || 0), 0), refeicoes: vivos.filter((r) => r.tipo === 'refeicao').length, gastos };
    });
    const pendentes = computed(() => (calc.value ? calc.value.ocorrencias(dia.value).filter((o) => !o.a.agua && calc.value.status(o, dia.value) === 'p').sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99')) : []));
    const nomeP = (o) => nomeDe(o.a, o.horaOrig ?? o.hora);
    async function marcarP(o, v) { if (v === 'f' && o.a.id === ATIV_PASSEIO) return passeioNoHorario(dia.value, o.horaOrig ?? o.hora); if (v === 'f' && !(await podeConcluir(o.a.id, o.horaOrig ?? o.hora, dia.value))) return; await R.marcar(dia.value, o.a.id, o.horaOrig ?? o.hora, v); }
    async function paraAmanha(o) {
      // a atividade que já existe amanhã não precisa de cópia
      if (!calc.value.ocorrencias(amanha.value).some((x) => x.a.id === o.a.id)) await salvarCompromisso({ tipo: 'comp', titulo: nomeP(o), data: amanha.value, hora: o.hora || '', de: o.a.id });
      const p = planos.value[dia.value] || {};
      await DS.salvarPlano(dia.value, { ...p, dispensado: false, pular: [...new Set([...(p.pular || []), o.a.id + (o.hora ? '|' + (o.horaOrig ?? o.hora) : '')])] });
      avisar(nomeP(o) + ' → amanhã');
    }
    const deitar = computed(() => (f.acordei ? DS.hhmm((DS.min(f.acordei) - (metaSono.value || 480) + 1440) % 1440) : ''));

    async function abrir() {
      dia.value = R.hojeStr(); passo.value = 0; selo.value = '';
      const p = planos.value[amanha.value], c = cfg.value || DS.CFG_PADRAO;
      Object.assign(f, { acordei: p?.acordei || DS.acordarDe(calc.value?.ocorrencias(amanha.value), c), tipo: p?.tipo || DS.tipoPadrao(c, amanha.value), pular: [...(p?.pular || [])], horas: { ...(p?.horas || {}) }, extras: [], nome: '', hora: '' });
      Object.assign(tl, { cel: '', red: '' }); try { const t = await db.dTela.get(dia.value); if (t) Object.assign(tl, { cel: t.celular ? hm(t.celular) : '', red: t.redes ? hm(t.redes) : '' }); } catch { /* ok */ }
      inicial = JSON.stringify([f, tl]); const r = rascunho.ler('revisao', dia.value); if (r) { Object.assign(f, r.f); Object.assign(tl, r.tl); }
      aberto.value = true;
    }
    let inicial = '';
    watch([f, tl], () => { if (aberto.value && !selo.value && JSON.stringify([f, tl]) !== inicial) rascunho.gravar('revisao', dia.value, { f, tl }); });
    const linhas = computed(() => { const n = pendentes.value.length;
      return [n ? n + (n > 1 ? ' pendentes' : ' pendente') : 'nada pendente', tl.cel || tl.red ? `${tl.cel || '–'} no celular, ${tl.red || '–'} em redes` : 'em branco', f.acordei, cfg.value?.tipos.find((t) => t.id === f.tipo)?.nome || '', f.extras.map((x) => x.nome).join(', ') || f.nome.trim() || 'nada anotado']; });
    async function concluir() {
      if (selo.value) return; selo.value = new Date().toTimeString().slice(0, 5);
      try { await gravar(); } catch (e) { selo.value = ''; avisar('Não salvou: ' + (e?.message || e) + '. Tente de novo.'); return; }
      rascunho.apagar('revisao'); setTimeout(() => { if (selo.value) aberto.value = false; }, 1300);
    }
    async function gravar() {
      if (tl.cel !== '' || tl.red !== '') { const c = tl.cel === '' ? 0 : lerDuracao(tl.cel), r = tl.red === '' ? 0 : lerDuracao(tl.red); if (isNaN(c) || isNaN(r)) avisar('Tempo de tela não salvo: use 220, 3h40 ou 1h30min1s'); else await salvarTela(dia.value, Math.round(c), Math.round(r)); }
      if (f.nome.trim()) { f.extras.push({ nome: f.nome.trim(), hora: f.hora }); f.nome = ''; }
      const p = planos.value[amanha.value];
      await DS.salvarPlano(amanha.value, { acordei: f.acordei, tipo: f.tipo, pular: f.pular, horas: f.horas, dispensado: false, previsto: !(p && !p.previsto && !p.dispensado) });
      while (f.extras.length) { const x = f.extras[0]; await salvarCompromisso({ tipo: 'comp', titulo: x.nome, data: amanha.value, hora: x.hora || '' }); f.extras.shift(); } // sai da lista ao salvar: repetir depois de um erro não duplica
      await DS.marcarRevisao(dia.value, { feita: true });
      avisar('Boa noite! Amanhã está planejado' + (deitar.value ? ' · deite às ' + deitar.value : ''));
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
    return { ic, PARTES, selo, linhas, hojeTxt: () => new Date().toLocaleDateString('pt-BR'), dataTxt: computed(() => new Date(dia.value + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })), tl, META_TELA, cfg, aberto, passo, dia, amanha, f, resumo, pendentes, nomeP, marcarP, paraAmanha, deitar, metaSono, concluir, depois, fmtR, fmtDur, hm };
  },
  template: `
  <Passos v-if="aberto && cfg" livro="noite" titulo="Revisão da noite" etiqueta="Descanse. Amanhã tem mais." :partes="PARTES" v-model:passo="passo" fechar="Depois" @fechar="depois" v-slot="{ k }">
    <template v-if="k==='hoje'"><h2>Como foi hoje</h2><p class="dc-mao dc-sub">{{ dataTxt }}</p>
      <template v-if="resumo">
        <div class="dc-hoje"><div class="dc-anel" :style="{ '--p': resumo.p || 0 }"><b>{{ resumo.p == null ? '–' : resumo.p + '%' }}</b><small>{{ resumo.f }} de {{ resumo.t }}</small></div><div class="dc-foto"><img src="img/diario/s-refugio.webp" alt=""></div></div>
        <div class="dc-fatos">
          <div><span v-html="ic('gota')"></span><b class="dc-mao">{{ resumo.litros.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) }} L</b><small>de {{ resumo.meta.toLocaleString('pt-BR') }} L</small></div>
          <div><span v-html="ic('pata')"></span><b class="dc-mao">{{ resumo.passeios }}</b><small>{{ resumo.minLua }} min</small></div>
          <div><span v-html="ic('moeda')"></span><b class="dc-mao">{{ resumo.gastos == null ? '—' : fmtR(resumo.gastos) }}</b><small>gastos</small></div>
        </div>
      </template>
      <h3>{{ pendentes.length ? 'Ficou pendente (' + pendentes.length + ')' : 'Nada pendente' }}</h3>
      <div v-for="o in pendentes" :key="o.id" class="dc-car"><span class="dc-t">{{ nomeP(o) }}<small>{{ o.hora || 'sem horário' }}</small></span>
        <button class="dc-q" @click="marcarP(o, 'f')" :aria-label="'Fiz: ' + nomeP(o)">✓</button><button class="dc-q" @click="marcarP(o, 'n')" :aria-label="'Não fiz: ' + nomeP(o)">✕</button><button class="dc-q" @click="paraAmanha(o)" :aria-label="'Passar para amanhã: ' + nomeP(o)">→</button></div>
      <p v-if="pendentes.length" class="dc-nota">A seta passa para amanhã e não conta no % de hoje.</p>
    </template>
    <template v-else-if="k==='tela'"><h2>Tempo de tela</h2><p class="dc-mao dc-sub">quanto o celular levou do dia?</p><img class="dc-des" src="img/diario/s-detox.webp" alt="">
      <div class="dc-dupla"><label class="dc-bil fita"><span class="dc-rot"><span v-html="ic('cel')"></span>Celular</span><input v-model="tl.cel" type="text" placeholder="ex.: 3h40" autocomplete="off"><small>meta {{ hm(META_TELA.celular) }}</small></label>
        <label class="dc-bil fita"><span class="dc-rot"><span v-html="ic('balao')"></span>Redes</span><input v-model="tl.red" type="text" placeholder="ex.: 1h10" autocomplete="off"><small>meta {{ hm(META_TELA.redes) }}</small></label></div>
      <p class="dc-nota">Copie os números do Bem-estar digital (3h40, 1h30min1s, 1:30 ou 220 minutos). Pode deixar em branco.</p></template>
    <template v-else-if="k==='fecho'"><h2>Fechar o dia</h2><p class="dc-mao dc-sub">confira e carimbe</p>
      <button v-for="(t, i) in linhas" :key="i" class="dc-res" @click="passo = i"><span v-html="ic(PARTES[i].ic)"></span><span>{{ PARTES[i].aba }}</span><span class="dc-mao">{{ t }}</span></button>
      <button class="dc-lugar" :class="{ posto: selo }" :disabled="!!selo" @click="concluir"><span v-if="selo" class="dc-carimbo">Dia registrado<small>{{ hojeTxt() }}, {{ selo }}</small></span><template v-else>Toque para carimbar</template></button></template>
    <template v-else>
      <PlanoCampos :f="f" :dia="amanha" :cfg="cfg" :parte="k" :pergunta="{ acordar: 'Hora de acordar amanhã', tipo: 'Que dia será amanhã?', extras: 'algo diferente amanhã?' }[k]"></PlanoCampos>
      <div v-if="k==='acordar' && deitar" class="dc-bil fita dc-dormir"><img src="img/diario/l-dormindo.webp" alt=""><span>Para dormir {{ fmtDur(metaSono) }}, deite às<b class="dc-mao">{{ deitar }}</b></span></div>
      <img v-if="k==='tipo'" class="dc-des" src="img/diario/s-viagens.webp" alt=""><img v-if="k==='extras'" class="dc-des dc-lua" src="img/diario/l-correndo.webp" alt="">
    </template>
  </Passos>`
};
