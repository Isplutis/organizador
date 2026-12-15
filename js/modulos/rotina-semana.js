// Rotina > Semana: faixa da semana (dom–sáb) com anéis, cabeçalho do dia, sem horário, linha do tempo e Nesta semana.
import { icone } from '../icones.js';
import { ref, computed, inject, provide, onUnmounted, watch } from '../../lib/vue.esm-browser.prod.js';
import { CONTADORES, somarDia } from '../servicos/saude-servico.js';
import { db, vivo, fmtNum } from '../db.js';
import * as A from '../servicos/extras-servico.js';
import * as LU from '../servicos/lua-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { avisar, Modal } from '../ui.js';
import * as R from '../servicos/rotina-servico.js';
import { duoIdioma, hm } from '../servicos/estudos-servico.js';
import { podeConcluir, podeDose } from './checar-rotina.js';

const SIGLAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];


// Uma linha de atividade/compromisso (usada em Sem horário, Com horário e Resolvidas)
const Item = {
  props: { it: Object },
  setup() { return inject('rsCtx'); },
  template: `
 <div v-if="it.passeio" class="linha rs-linha rs-passeio cresce" :class="{ ok: it.passeio.feitos >= it.passeio.meta && !it.passeio.forca, falhou: it.passeio.atrasado, justo: !!it.passeio.forca && !it.passeio.prox }">
    <button class="linha-info" @click="irPasseio" aria-label="Registrar passeio"><strong><span v-html="icone('pata', 16)"></span> Passear com a Lua</strong><small class="suave">{{ it.passeio.forca && !it.passeio.prox ? it.passeio.feitos + ' feito(s) hoje' : it.passeio.feitos + ' de ' + it.passeio.meta }}{{ it.passeio.prox ? ' · próximo ' + it.passeio.prox + (it.passeio.atrasado ? ' (atrasado)' : '') : it.passeio.forca ? '' : ' · meta cumprida' }}{{ it.passeio.min ? ' · ' + it.passeio.min + ' min hoje' : '' }}</small><small v-if="it.passeio.forca" class="suave rs-justo">☂ {{ it.passeio.forca.n }} com força maior{{ it.passeio.forca.motivo ? ' · ' + it.passeio.forca.motivo : '' }} · não conta no %</small></button>
    <button v-if="editavel" class="btn-st f rs-pas-add" @click="irPasseio" aria-label="Registrar passeio">+</button>
    <button v-if="editavel && (it.passeio.forca || it.passeio.feitos < it.passeio.meta)" class="btn-st j" :class="{ on: !!it.passeio.forca }" @click="forcaPasseio(it.passeio)" :aria-label="it.passeio.forca ? 'Desfazer força maior do passeio' : 'Passeio não deu por força maior'">☂</button>
  </div>
  <div v-else-if="it.comp" class="linha rs-linha lembrete-comp cresce" :class="{ ok: it.comp.feito, 'lembrete-lua': it.comp.lua }">
    <span class="linha-info"><strong>{{ it.comp.titulo }}</strong><small class="suave">{{ it.comp.pas ? it.comp.sub : it.comp.lua ? (it.comp.sub || 'Lua') + ' · não conta no %' : 'compromisso' + (it.comp.sub ? ' · ' + it.comp.sub : '') }}</small></span>
    <button v-if="it.comp.podeFeito" class="btn-st f" :class="{ on: it.comp.feito }" @click="feitoComp(it.comp)" aria-label="Feito">✓</button>
    <button v-if="it.comp.podeFeito && it.comp.lua && !it.comp.feito && it.comp.lua.acao !== 'desfazer'" class="btn-st o" @click="lavFez(it.comp)" :aria-label="'Lavinia fez: ' + it.comp.titulo">L</button>
  </div>
  <div v-else class="linha rs-linha cresce" :class="{ ok: it.o.st==='f' || it.o.st==='o', falhou: it.o.st==='n', justo: it.o.st==='j', 'casa-it': it.o.a.casa }">
    <button class="linha-info" @click="it.o.a.casa ? irCasa() : r.editar(it.o.a)" :aria-label="'Editar ' + it.o.a.nome">
      <strong><span v-if="it.o.a.casa" class="casa-ic">{{ it.o.a.ic }}</span>{{ it.o.a.nome }}</strong>
      <span v-if="it.o.a.casa && !it.o.hora && it.o.st!=='o'" class="suave">casa{{ it.o.a.chamado ? ' · vale Chamado' : '' }}{{ it.o.atrasada ? ' · atrasada ' + it.o.atrasada + ' dia(s)' : '' }}</span>
      <span v-if="it.o.a.agua" class="suave">{{ fmtNum(litros) }} / {{ fmtNum(cfgDia.meta) }} L · conclui com {{ fmtNum(cfgDia.limiar) }} L</span>
      <span v-else-if="it.o.a.duo" class="suave">Hoje: {{ duoIdioma(sel) }}{{ it.o.marca==='o' ? ' · ' + it.o.a.outraPessoa + ' fez' : '' }}</span>
      <span v-else-if="it.h && it.h!=='—'" class="suave" :class="{ 'tl-atraso': it.atrasada }">{{ it.atrasada ? it.atrasoTxt : (it.o.a.modoHora === 'ate' ? 'até ' + it.h : 'às ' + it.h) }}{{ it.o.marca==='o' ? ' · ' + it.o.a.outraPessoa + ' fez' : '' }}</span>
      <span v-else-if="it.o.surpresa || it.o.marca==='o'" class="suave">{{ it.o.surpresa ? 'Surpresa do dia' : '' }}{{ it.o.marca==='o' ? it.o.a.outraPessoa + ' fez' : '' }}</span>
      <span v-if="it.o.marca==='j'" class="suave rs-justo">☂ força maior{{ motivoDe(it.o.id) ? ' · ' + motivoDe(it.o.id) : '' }} · não conta no %</span>
      <span v-if="it.o.a.agua" class="barra barra-saude"><i :style="{ width: Math.min(100, litros / cfgDia.meta * 100) + '%' }"></i></span>
    </button>
    <template v-if="it.o.a.agua">
      <button v-if="sel===r.hoje.value" class="btn rs-agua" @click="irAgua">{{ it.o.st==='f' ? '✓' : '+' }}</button>
      <span v-else class="selo-st" :class="it.o.st">{{ it.o.st==='f' ? 'Feita' : 'Falha' }}</span>
    </template>
    <template v-else-if="editavel">
      <button class="btn-st f" :class="{ on: it.o.marca==='f' }" @click="marcar(it.o,'f')" aria-label="Feita">✓</button>
      <button v-if="it.o.a.outraPessoa" class="btn-st o" :class="{ on: it.o.marca==='o' }" @click="marcar(it.o,'o')" :aria-label="it.o.a.outraPessoa + ' fez'">{{ it.o.a.outraPessoa[0] }}</button>
      <button class="btn-st n" :class="{ on: it.o.marca==='n' }" @click="marcar(it.o,'n')" aria-label="Não feita">✕</button>
      <button class="btn-st j" :class="{ on: it.o.marca==='j' }" @click="forca(it.o)" aria-label="Não deu por força maior">☂</button>
    </template>
    <span v-else class="selo-st" :class="it.o.st">{{ it.o.st==='o' ? it.o.a.outraPessoa + ' fez' : { f: 'Feita', n: 'Falha', j: 'Força maior', p: 'Pendente', x: 'Futuro' }[it.o.st] }}</span>
  </div>`
};

export default {
  emits: ['grade'],
  components: { Item, Modal },
  setup() {
    const r = inject('rot');
    const sel = ref(sessionStorage.getItem('rotinaDia') || r.hoje.value); sessionStorage.removeItem('rotinaDia');
    const c = computed(() => r.calc.value);
    const seg = computed(() => R.inicioSemana(sel.value));
    // progresso "bruto" do dia (também no período de teste): feitas / total, sem contar dias futuros
    const bruto = (s) => { if (s > r.hoje.value) return { f: 0, t: c.value.ocorrencias(s).length }; const o = c.value.ocorrencias(s); return { f: o.filter((x) => c.value.feito(c.value.status(x, s))).length, t: o.length }; };
    const dias = computed(() => SIGLAS.map((sg, i) => {
      const s = R.somaDias(seg.value, i), d = c.value.dia(s), fut = s > r.hoje.value;
      const b = bruto(s);
      return { s, sg, num: R.pd(s).getDate(), viagem: !!d.viagem, p: fut || !b.t ? 0 : Math.round(b.f / b.t * 100), vazio: !b.t, fut, hoje: s === r.hoje.value, teste: !!d.antes };
    }));
    // Semanas futuras: só visualização (para planejar viagens), até 1 ano à frente
    const limite = computed(() => R.somaDias(r.hoje.value, 364));
    const mudarSemana = (n) => { const s = R.somaDias(sel.value, n * 7); sel.value = s > limite.value ? limite.value : s; };
    const ehSemanaAtual = computed(() => R.somaDias(seg.value, 7) > limite.value);

    const pct = (x) => (x == null ? '–' : x + '%');
    const pDia = computed(() => { const d = c.value.dia(sel.value); return d.t ? Math.round(d.f / d.t * 100) + '%' : '–'; });
    // Semana e Mês só com dias completos (até ontem): o dia de hoje aparece no anel, sem misturar pendentes
    const ontem = computed(() => R.somaDias(r.hoje.value, -1));
    const ate = (fim) => (fim > ontem.value ? ontem.value : fim);
    const pSemana = computed(() => { const f = ate(R.somaDias(seg.value, 6)); return f < seg.value ? '–' : pct(c.value.periodo(seg.value, f)); });
    const pMes = computed(() => { const i = sel.value.slice(0, 8) + '01'; const f = ate(R.somaDias(R.ds(new Date(R.pd(i).getFullYear(), R.pd(i).getMonth() + 1, 1)), -1)); return f < i ? '–' : pct(c.value.periodo(i, f)); });

    const editavel = computed(() => R.podeEditar(sel.value, r.hoje.value));
    const fmtIni = computed(() => c.value.inicio ? c.value.inicio.split('-').reverse().join('/') : '');
    const aviso = computed(() => {
      if (c.value.antesDoInicio(sel.value)) return `Período de teste: não conta nos percentuais nem na Constância (contagem começa em ${fmtIni.value}).` + (R.difDias(sel.value, r.hoje.value) < -1 ? ' Bloqueado para alteração.' : '');
      const d = R.difDias(sel.value, r.hoje.value);
      return d > 0 ? 'Dia futuro — não é possível marcar.' : d === 0 ? '' : d === -1 ? 'Ontem — último dia editável. Sem marcação conta como falha.' : 'Bloqueado — só hoje e ontem podem ser alterados.';
    });
    const ocs = computed(() => c.value.ocorrencias(sel.value).map((o) => ({ ...o, st: c.value.status(o, sel.value), marca: c.value.marcaDe(o.id) })));
    // atividades fora da rotina no dia (não contam no percentual)
    const compromissos = vivo(() => db.aCompromissos.toArray(), []);
    // lembretes da Lua (remédios, refeições, preventivos, banho): não contam no %
    const luaRegs = vivo(() => db.luaReg.toArray(), []), luaPlanos = vivo(() => db.luaPlanos.toArray(), []), luaCfg = vivo(() => LU.lerCfg(), LU.CFG_PADRAO);
    const compsDia = computed(() => [...A.itensDoDia(sel.value, { hoje: r.hoje.value, compromissos: compromissos.value, fixas: [], lancs: [], cartoes: [], pedidos: [], viagens: [], cursos: [], disciplinas: [], google: [] }),
      ...LU.itensRotina(sel.value, { regs: luaRegs.value, planos: luaPlanos.value, cfg: luaCfg.value, hoje: r.hoje.value })]);
    // sem horário primeiro (para lembrar cedo); depois por horário, com os compromissos intercalados
    // Resolvidas (feitas, falhas e compromissos feitos) saem das listas e vão para o bloco no fim — só em dias editáveis
    const resolvido = (x) => (x.passeio || x.comp?.pas ? false : x.comp ? !!x.comp.feito : x.o.a.agua ? x.o.st === 'f' : !!x.o.marca);
    const separar = computed(() => R.podeEditar(sel.value, r.hoje.value));
    const ordA = (a, b) => ((a.o?.a.ordem ?? 9999) - (b.o?.a.ordem ?? 9999));
    const ehTopo = (o) => o.a.id === 'estudar-pos' && o.st !== 'f' && o.st !== 'o';
    // Passeio da Lua: um item fixo (meta do dia, próximo horário previsto) + cada passeio salvo no horário real
    const ehPasseio = (o) => o.a.id === LU.ATIV_PASSEIO;
    const passeiosDia = computed(() => luaRegs.value.filter((x) => !x.excluido && x.tipo === 'passeio' && x.data === sel.value).sort((a, b) => (a.inicio || '').localeCompare(b.inicio || '')));
    const passeioIt = computed(() => {
      const sl = ocs.value.filter(ehPasseio).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
      if (!sl.length) return null;
      // força maior (☂) nos horários que faltavam: saem da meta do dia e não ficam pendentes
      const justos = sl.filter((o) => o.st === 'j');
      // v2.19.2: feitos = passeios registrados no dia; previstos = meta do dia (padrão ou exceção do dia da semana)
      const feitos = passeiosDia.value.length, pend = sl.filter((o) => o.st !== 'f' && o.st !== 'o' && o.st !== 'j');
      const prox = pend[0]?.hora || '', dn = new Date(), agoraHM = String(dn.getHours()).padStart(2, '0') + ':' + String(dn.getMinutes()).padStart(2, '0');
      const forca = justos.length ? { n: justos.length, motivo: c.value.motivoDe(justos[0].id), ocs: justos } : null;
      return { k: 'lua-passeio-fixo', h: prox || sl[sl.length - 1].hora || '23:59', passeio: { meta: LU.metaPasseio(luaCfg.value, sel.value).meta, feitos, prox, forca, atrasado: !!prox && sel.value === r.hoje.value && prox < agoraHM, min: passeiosDia.value.reduce((a, x) => a + (x.min || 0), 0) } };
    });
    const passeiosComp = computed(() => passeiosDia.value.map((x) => ({ k: 'lua-pr-' + x.id, hora: x.inicio || '', titulo: `🐾 Passeio · ${x.min || 0} min${x.xixi ? ' 💧' : ''}${x.coco ? ' 💩' : ''}`, sub: (x.quem && x.quem !== 'Eu' ? x.quem + ' levou' : 'eu levei') + (x.obs ? ' · ' + x.obs : ''), feito: true, podeFeito: false, lua: true, pas: true })));
    function irPasseio() { if (!editavel.value) return avisar('Só hoje e ontem podem ser alterados'); sessionStorage.setItem('luaPasseioRotina', sel.value); location.hash = 'lua'; }
    const topo = computed(() => ocs.value.filter(ehTopo).map((o) => ({ k: o.id, o })));
    const semHoraTodos = computed(() => [...ocs.value.filter((o) => !o.hora && !ehTopo(o) && !ehPasseio(o)).map((o) => ({ k: o.id, o })), ...compsDia.value.filter((x) => !x.hora).map((x) => ({ k: x.k, comp: x }))].sort(ordA));
    const comHoraTodos = computed(() => [...ocs.value.filter((o) => o.hora && !ehTopo(o) && !ehPasseio(o)).map((o) => ({ k: o.id, o, h: o.hora })), ...(passeioIt.value ? [passeioIt.value] : []), ...passeiosComp.value.filter((x) => x.hora).map((x) => ({ k: x.k, comp: x, h: x.hora })), ...passeiosComp.value.filter((x) => !x.hora).map((x) => ({ k: x.k, comp: x, h: '23:58' })), ...compsDia.value.filter((x) => x.hora).map((x) => ({ k: x.k, comp: x, h: x.hora }))].sort((a, b) => a.h.localeCompare(b.h)));
    const semHoraTudo = computed(() => (separar.value ? semHoraTodos.value.filter((x) => !resolvido(x)) : semHoraTodos.value));
    // tarefas da Casa ficam junto com o resto (07/12: só o degradê diferencia)
    const semHora = semHoraTudo;
    const casaSem = computed(() => semHoraTudo.value.filter((x) => x.o?.a.casa));
    const semHoraSemCasa = computed(() => semHoraTudo.value.filter((x) => !x.o?.a.casa));
    const casaTot = computed(() => ocs.value.filter((o) => o.a.casa && !o.hora));
    const casaFeitas = computed(() => casaTot.value.filter((o) => o.st === 'f' || o.st === 'o').length);
    const casaAberto = ref(sessionStorage.getItem('rsCasa') === '1');
    const alternarCasa = () => { casaAberto.value = !casaAberto.value; sessionStorage.setItem('rsCasa', casaAberto.value ? '1' : '0'); };
    const comHora = computed(() => (separar.value ? comHoraTodos.value.filter((x) => !resolvido(x)) : comHoraTodos.value));
    const resolvidas = computed(() => (separar.value ? [...semHoraTodos.value.filter(resolvido).map((x) => ({ ...x, h: '—' })), ...comHoraTodos.value.filter(resolvido)] : []));
    const resAberto = ref(false);
    // plano do dia (rotina adaptativa)
    const planosDia = vivo(() => DS.lerPlanos(), {}), diaCfgV = vivo(() => DS.lerCfg(), DS.CFG_PADRAO);
    const planoTxt = computed(() => {
      if (sel.value !== r.hoje.value) return null;
      const p = planosDia.value[sel.value]; if (!p || p.dispensado) return { vazio: true };
      const t = diaCfgV.value.tipos.find((x) => x.id === p.tipo), d = DS.deslocamento(p, diaCfgV.value);
      return { txt: `${t ? t.ic + ' ' + t.nome : ''} · acordei ${p.acordei}${d ? ` (${d > 0 ? '+' : '−'}${Math.abs(d)} min)` : ''}${p.pular?.length ? ' · ' + p.pular.length + ' pulada(s)' : ''}` };
    });
    const abrirPlano = () => window.dispatchEvent(new CustomEvent('abrir-plano-dia'));
    const abrirRevisao = () => window.dispatchEvent(new CustomEvent('abrir-revisao'));
    const noite = computed(() => sel.value === r.hoje.value && new Date().getHours() >= 18);
    async function feitoComp(x) { if (x.lua) { if (!R.podeEditar(sel.value)) return avisar('Só hoje e ontem podem ser alterados'); let quem = null; if (!x.feito) { const ok = await podeDose(x); if (!ok) return; if (ok === 'alt') quem = 'Lavinia'; } await LU.marcarRotina(x, sel.value, !x.feito, quem); return; } if (x.comp && x.podeFeito) await A.marcarFeito(x.comp, sel.value, !x.feito); }
    const irAgua = () => { sessionStorage.setItem('saudeAba', 'agua'); location.hash = 'saude'; };
    const cfgDia = computed(() => c.value.cfgEm(sel.value));
    const litros = computed(() => c.value.litros(sel.value));
    const semanaisTodas = computed(() => c.value.semanaisAtivas(sel.value).map((a) => ({ a, ...c.value.semanaAtual(a, sel.value) })));
    // "Estudar a Pós" fica fixa no topo até a meta do dia ser cumprida
    const posTopo = computed(() => (sel.value === r.hoje.value ? semanaisTodas.value.find((w) => w.a.id === 'estudar-pos' && !w.noDia) : null));
    const semanais = computed(() => semanaisTodas.value.filter((w) => w !== posTopo.value));
    const soAgua = computed(() => !r.atividades.value.some((a) => !a.agua && !a.excluido));

    // ----- cabeçalho do dia -----
    const prog = computed(() => bruto(sel.value));
    const pProg = computed(() => prog.value.t ? Math.round(prog.value.f / prog.value.t * 100) : 0);
    const emTeste = computed(() => c.value.antesDoInicio(sel.value));
    const tituloDia = computed(() => { const d = R.difDias(sel.value, r.hoje.value); const t = R.pd(sel.value).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', ''); return d === 0 ? 'Hoje · ' + t : d === -1 ? 'Ontem · ' + t : t.charAt(0).toUpperCase() + t.slice(1); });
    // ----- linha do tempo: marca "agora" e atrasadas -----
    const agoraMin = ref(new Date().getHours() * 60 + new Date().getMinutes());
    const tm = setInterval(() => { const d = new Date(); agoraMin.value = d.getHours() * 60 + d.getMinutes(); }, 60000); onUnmounted(() => clearInterval(tm));
    const mins = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
    const ehHoje = computed(() => sel.value === r.hoje.value);
    const linhaTempo = computed(() => {
      const l = comHora.value.map((it) => {
        const atraso = ehHoje.value && ((it.o && it.o.st === 'p') || (it.passeio && it.passeio.prox)) ? agoraMin.value - mins(it.h) : 0;
        return { ...it, passou: ehHoje.value && mins(it.h) <= agoraMin.value, atrasada: atraso > 0, atrasoTxt: atraso >= 60 ? `atrasada há ${Math.floor(atraso / 60)}h${atraso % 60 ? String(atraso % 60).padStart(2, '0') : ''}` : `atrasada há ${atraso} min` };
      });
      const i = ehHoje.value ? l.findIndex((x) => mins(x.h) > agoraMin.value) : -1;
      return { l, agora: ehHoje.value ? (i < 0 ? l.length : i) : -1 };
    });
    const agoraTxt = computed(() => `${String(Math.floor(agoraMin.value / 60)).padStart(2, '0')}:${String(agoraMin.value % 60).padStart(2, '0')}`);
    const menu = ref(false);
    const vazioTxt = computed(() => {
      if (ocs.value.length || compsDia.value.length) return '';
      if (soAgua.value) return '';
      const criadas = r.atividades.value.filter((a) => !a.agua && !a.excluido).map((a) => a.criadoEm).sort()[0];
      return criadas && sel.value < criadas ? 'Antes de você criar as atividades: nada para marcar neste dia.' : sel.value > r.hoje.value ? 'Nenhuma atividade prevista para este dia.' : 'Nenhuma atividade neste dia.';
    });
    // itens da Lua: "Lavinia fez" conclui sem as perguntas (15/12)
    async function lavFez(x) { if (!R.podeEditar(sel.value)) return avisar('Só hoje e ontem podem ser alterados'); await LU.marcarRotina(x, sel.value, true, 'Lavinia'); avisar('✓ Lavinia fez · ' + x.titulo); }
    async function fizSemanal(w) { if (await podeConcluir(w.a.id, '', sel.value)) await R.semanalFeito(sel.value, w.a.id); }
    async function marcar(o, v) {
      if (!editavel.value) return avisar('Bloqueado para alteração');
      if (v === 'f' && o.marca !== 'f' && !(await podeConcluir(o.a.id, o.horaOrig ?? o.hora, sel.value))) return;
      await R.marcar(sel.value, o.a.id, o.horaOrig ?? o.hora, o.marca === v ? null : v, v === 'o' && o.t?.pessoas?.length === 1 ? o.t.pessoas[0] : null);
    }
    // Força maior (v2.5.11): não feita por algo fora do seu controle; não conta no % nem como falha
    const fm = ref(null); // { o | passeio, motivo }
    function forca(o) {
      if (!editavel.value) return avisar('Bloqueado para alteração');
      if (o.marca === 'j') return R.marcar(sel.value, o.a.id, o.horaOrig ?? o.hora, null).then(() => avisar('↺ Força maior desfeita'));
      fm.value = { o, motivo: '' };
    }
    async function forcaPasseio(ps) {
      if (!editavel.value) return avisar('Bloqueado para alteração');
      if (ps?.forca) { for (const o of ps.forca.ocs) await R.marcar(sel.value, o.a.id, o.horaOrig ?? o.hora, null); return avisar('↺ Força maior do passeio desfeita'); }
      fm.value = { passeio: true, motivo: '' };
    }
    async function confirmarForca() {
      const x = fm.value; fm.value = null;
      if (x.passeio) await R.marcarDia(sel.value, LU.ATIV_PASSEIO, 'j', x.motivo);
      else await R.marcar(sel.value, x.o.a.id, x.o.horaOrig ?? x.o.hora, 'j', null, x.motivo);
      avisar('☂ Força maior registrada' + (x.motivo ? ' · ' + x.motivo : '') + ': não conta como falha');
    }
    const motivoDe = (id) => c.value.motivoDe(id);
    async function sugerir() { await R.adicionarSugestoes(R.SUGESTOES.map((x) => x.nome)); avisar('Atividades carregadas. Toque no nome para editar.'); }
    const viagem = computed(() => c.value.viagemEm(sel.value));
    const podeViagem = computed(() => sel.value >= R.somaDias(r.hoje.value, -1));
    const fmtData = (x) => R.pd(x).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

    // ----- cartões por hábito (v2.15.0): um cartão por atividade, com contador; filtro por período -----
    const PERS = [['tudo', 'Tudo'], ['dia', 'Sem horário'], ['manha', 'Manhã'], ['tarde', 'Tarde'], ['noite', 'Noite']];
    const per = ref(sessionStorage.getItem('rsPer') || 'tudo'); watch(per, (v) => sessionStorage.setItem('rsPer', v));
    const perDe = (h) => (!h ? 'dia' : h < '12:00' ? 'manha' : h < '18:00' ? 'tarde' : 'noite');
    const NOME_PER = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite', dia: 'Ao longo do dia · sem horário' };
    const AREA_N = { disciplina: 'disciplina', vigor: 'vigor', foco: 'foco', engenho: 'engenho', laco: 'laço', comercio: 'comércio' };
    const CONT = Object.fromEntries(Object.entries(CONTADORES).map(([k, x]) => [x.ativ, { k, ...x }]));
    const sDia = vivo(() => db.sDia.toArray(), []);
    const nCont = (k) => sDia.value.find((x) => x.id === sel.value + '|' + k)?.n || 0;
    const ofensivas = computed(() => { const m = {}; if (sel.value !== r.hoje.value) return m; for (const x of c.value.constancia(R.somaDias(r.hoje.value, -45))) m[x.id] = x.atual; return m; });
    const cartoes = computed(() => {
      const g = new Map();
      for (const o of ocs.value) { if (ehTopo(o) || ehPasseio(o)) continue; const k = o.a.id; /* v2.18.0: tarefas da Casa uma a uma */ if (!g.has(k)) g.set(k, []); g.get(k).push(o); }
      const l = [];
      for (const [k, os] of g) {
        const a = os[0].a, cont = CONT[a.id];
        const feitos = os.filter((o) => o.st === 'f' || o.st === 'o').length, justos = os.filter((o) => o.st === 'j').length, total = os.length - justos;
        const pend = os.find((o) => !o.marca && o.st !== 'f' && o.st !== 'x'), hora = pend?.hora || os[0].hora;
        const ok = a.agua ? os[0].st === 'f' : total > 0 && feitos >= total;
        let num, meta = 0, un = '';
        if (a.agua) { num = fmtNum(litros.value); meta = fmtNum(cfgDia.value.meta); un = 'L'; }
        else if (cont && cont.meta > 1) { num = nCont(cont.k); meta = cont.meta; un = cont.un || ''; }
        else if (total > 1) { num = feitos; meta = total; }
        const atrasada = ehHoje.value && !!pend?.hora && mins(pend.hora) < agoraMin.value;
        const outra = os.some((o) => o.st === 'o') && a.outraPessoa;
        const sub = [atrasada ? 'atrasada' : '', a.casa ? 'casa' + (a.chamado ? ' · vale Chamado' : '') : '', a.jogoArea ? AREA_N[a.jogoArea] : '', outra ? a.outraPessoa + ' fez' : '',
          justos && !total ? '☂ força maior' : '', ofensivas.value[a.id] > 1 ? ofensivas.value[a.id] + ' dias seguidos' : ''].filter(Boolean).join(' · ');
        l.push({ k, a, os, cor: R.corDe(a), hora, per: perDe(hora), num, meta, un, ok, sub, atrasada, falhou: !ok && os.some((o) => o.st === 'n'), justo: !!justos && !total, cont });
      }
      const pi = passeioIt.value;
      if (pi) { const ps = pi.passeio; l.push({ k: 'passeio', a: { id: LU.ATIV_PASSEIO, nome: 'Passeios da Lua' }, cor: R.corDe({ id: LU.ATIV_PASSEIO }), hora: '', per: 'dia', num: ps.feitos, meta: ps.meta, un: '',
        ok: ps.feitos >= ps.meta && !ps.forca, sub: ps.feitos + (ps.feitos === 1 ? ' feito' : ' feitos') + ' · ' + ps.meta + ' previstos' + (ps.forca ? ' · ☂ força maior' : '') + (ofensivas.value[LU.ATIV_PASSEIO] > 1 ? ' · ' + ofensivas.value[LU.ATIV_PASSEIO] + ' dias seguidos' : ''), passeio: pi }); }
      return l;
    });
    // lembretes e compromissos (não contam no %) ficam como linhas no período do horário deles
    const linhasExtra = computed(() => [...compsDia.value.map((x) => ({ k: x.k, comp: x, h: x.hora || '', per: perDe(x.hora) })), ...passeiosComp.value.map((x) => ({ k: x.k, comp: x, h: x.hora || '', per: perDe(x.hora) }))]);
    const grupos = computed(() => ['dia', 'manha', 'tarde', 'noite'].filter((p) => per.value === 'tudo' || per.value === p).map((p) => {
      const cs = cartoes.value.filter((x) => x.per === p).sort((x, y) => (x.hora || '99').localeCompare(y.hora || '99') || !!x.a.casa - !!y.a.casa);
      const ex = linhasExtra.value.filter((x) => x.per === p).map((e) => ({ ...e, cor: R.corDe({ id: e.k }) }));
      const linhas = [...cs.map((x) => ({ k: x.k, x, h: x.hora || '99' })), ...ex.map((e) => ({ k: e.k, e, h: e.h || '99' }))].sort((a, b) => a.h.localeCompare(b.h));
      const feita = (l) => (l.x ? l.x.ok || l.x.falhou : l.e.comp.feito); // v2.19.1: feitas e não feitas vão para RESOLVIDAS, no fim
      return { p, nome: NOME_PER[p], cs, linhas: linhas.filter((l) => !feita(l)), prontas: linhas.filter(feita), extras: ex, feitos: cs.filter((x) => x.ok).length };
    }).filter((g) => g.cs.length || g.extras.length));
    const feitas = computed(() => grupos.value.flatMap((g) => g.prontas));
    const verFeitas = ref(sessionStorage.getItem('rsFeitas') === '1');
    watch(verFeitas, (v) => sessionStorage.setItem('rsFeitas', v ? '1' : '0'));
    const opc = ref(null); // cartão com as opções abertas
    const mais = ref(false); // v2.18.0: ⋯ Mais do dia (números, prioridades, Pós, planejar, grade, novo hábito, viagem)
    async function tocar(x) {
      if (x.passeio) return irPasseio();
      if (!editavel.value) return avisar(sel.value > r.hoje.value ? 'Dia futuro: não dá para marcar' : 'Bloqueado para alteração');
      if (x.a.agua) { if (sel.value !== r.hoje.value) return irAgua(); await R.beber(500); return avisar('💧 +500 ml'); }
      if (x.cont) { const n = nCont(x.cont.k); await somarDia(x.cont.k, n >= x.cont.meta ? -n : 1, sel.value); return; }
      const o = x.os.find((y) => !y.marca && y.st !== 'f');
      if (o) return marcar(o, 'f');
      const ult = [...x.os].reverse().find((y) => y.marca === 'f');
      if (ult) return marcar(ult, 'f'); // tudo feito: o toque desfaz o último
      opc.value = x;
    }
    provide('rsCtx', { lavFez, forca, forcaPasseio, motivoDe, irCasa: () => { location.hash = 'casa'; }, icone, r, sel, editavel, marcar, feitoComp, irPasseio, irAgua, litros, cfgDia, duoIdioma, fmtNum });
    const MOTIVOS = R.MOTIVOS_FORCA;
    return { feitas, verFeitas, mais, PERS, per, grupos, cartoes, tocar, opc, fm, confirmarForca, MOTIVOS, icone, semHoraTudo, semHoraSemCasa, posTopo, topo, casaSem, casaTot, casaFeitas, casaAberto, alternarCasa, irCasa: () => { location.hash = 'casa'; }, planoTxt, abrirPlano, abrirRevisao, noite, resolvidas, resAberto, prog, pProg, emTeste, tituloDia, linhaTempo, agoraTxt, ehHoje, menu, vazioTxt, semHora, comHora, feitoComp, irAgua, r, sel, dias, mudarSemana, ehSemanaAtual, pDia, pSemana, pMes, editavel, aviso, ocs, cfgDia, litros, semanais, soAgua,
      irLavinia: () => { location.hash = 'lavinia'; }, irEstudos: () => { sessionStorage.setItem('estudosAba', 'pos'); location.hash = 'estudos'; }, duoIdioma, hm, marcar, fizSemanal, lavFez, sugerir, viagem, podeViagem, fmtData, fmtHora: R.fmtHora, fmtNum, R };
  },
  template: `
  <div class="rs">
    <div class="rs-topo">
      <div class="rs-fx">
        <div class="rs-fx-l">
          <div class="anel rs-fx-anel" :style="{ '--p': pProg }"><div><b class="num">{{ prog.t ? pProg + '%' : '–' }}</b></div></div>
          <div class="rs-fx-t"><b>{{ tituloDia }}</b><small>{{ prog.t ? prog.f + ' de ' + prog.t : 'sem atividades' }}<template v-if="!emTeste"> · semana {{ pSemana }} · mês {{ pMes }}</template></small></div>
          <button class="rs-fx-mais" aria-label="Mais do dia: números, prioridades, Pós, planejar" @click="mais = true">⋯</button>
        </div>
        <div class="nav-semana">
          <button class="btn-mini" @click="mudarSemana(-1)" aria-label="Semana anterior">‹</button>
          <div class="faixa-dias rs-faixa">
            <button v-for="d in dias" :key="d.s" class="dia rs-dia" :class="{ sel: d.s===sel, fut: d.fut, hoje: d.hoje }" @click="sel=d.s" :aria-label="d.sg + ' ' + d.num">
              <small>{{ d.sg }}</small>
              <span class="mini-anel" :class="{ vazio: d.fut || d.vazio, teste: d.teste }" :style="{ '--p': d.p }"><b>{{ d.viagem ? '✈' : d.num }}</b></span>
            </button>
          </div>
          <button class="btn-mini" @click="mudarSemana(1)" :disabled="ehSemanaAtual" aria-label="Próxima semana">›</button>
        </div>
      </div>
      <p v-if="aviso" class="dica" :class="{ alerta: !editavel && !emTeste }">{{ aviso }}</p>
      <div v-if="viagem" class="faixa-viagem"><span>✈ Viagem {{ fmtData(viagem.inicio) }}–{{ fmtData(viagem.fim) }} · não conta nos percentuais</span></div>

    </div>
    <div class="rs-esq">
      <div v-if="soAgua && editavel" class="cartao-vazio"><p>Nenhuma atividade cadastrada ainda.</p><button class="btn" @click="r.editar()">+ Criar do zero</button></div>
      <p v-if="vazioTxt" class="vazio">{{ vazioTxt }}</p>

      <div v-if="cartoes.length" class="hb-chips" role="tablist" aria-label="Período do dia">
        <button v-for="[k, n] in PERS" :key="k" role="tab" :aria-selected="per === k" :class="{ on: per === k }" @click="per = k">{{ n }}</button>
      </div>
      <section v-for="g in grupos" v-show="g.linhas.length" :key="g.p" class="hb-grupo">
        <h2 class="hb-et"><span>{{ g.nome }}</span><small>{{ g.feitos }}/{{ g.cs.length }}</small></h2>
        <template v-for="l in g.linhas" :key="l.k"><div v-if="l.x" class="hb" :class="{ cor: !!l.x.a.casa || l.x.k === 'passeio', ok: l.x.ok, falhou: l.x.falhou, atrasada: l.x.atrasada && !l.x.ok, justo: l.x.justo }" :style="{ '--c': l.x.cor }">
          <button class="hb-h" :aria-label="'Opções de ' + l.x.a.nome" @click="opc = l.x">{{ l.x.hora || '—' }}</button>
          <button class="hb-info" :aria-label="'Opções de ' + l.x.a.nome" @click="opc = l.x"><b>{{ l.x.a.nome }}</b><small v-if="l.x.sub">{{ l.x.sub }}</small></button>
          <button class="hb-bt" :aria-label="(l.x.meta ? 'Somar em ' : l.x.ok ? 'Desmarcar ' : 'Marcar ') + l.x.a.nome" @click="tocar(l.x)">
            <b v-if="l.x.meta">{{ l.x.num }}<i>/{{ l.x.meta }}{{ l.x.un ? ' ' + l.x.un : '' }}</i></b><b v-else>{{ l.x.ok ? '✓' : l.x.justo ? '☂' : l.x.falhou ? '✕' : '' }}</b>
          </button>
        </div>
        <div v-else class="hb" :class="{ cor: !!l.e.comp.lua, ok: l.e.comp.feito }" :style="{ '--c': l.e.cor }">
          <span class="hb-h">{{ l.e.h || '—' }}</span>
          <span class="hb-info"><b>{{ l.e.comp.titulo }}</b><small>{{ l.e.comp.pas ? l.e.comp.sub : l.e.comp.lua ? (l.e.comp.sub || 'Lua') + ' · não conta no %' : 'compromisso' + (l.e.comp.sub ? ' · ' + l.e.comp.sub : '') }}</small></span>
          <button v-if="l.e.comp.podeFeito && l.e.comp.lua && !l.e.comp.feito && l.e.comp.lua.acao !== 'desfazer'" class="hb-bt hb-lav" :aria-label="'Lavinia fez: ' + l.e.comp.titulo" @click="lavFez(l.e.comp)"><b>L</b></button>
          <button v-if="l.e.comp.podeFeito" class="hb-bt" :aria-label="(l.e.comp.feito ? 'Desmarcar ' : 'Marcar ') + l.e.comp.titulo" @click="feitoComp(l.e.comp)"><b>{{ l.e.comp.feito ? '✓' : '' }}</b></button>
        </div></template>
      </section>
      <section v-if="feitas.length" class="hb-grupo hb-feitas">
        <button class="hb-et hb-et-bt" :aria-expanded="verFeitas" @click="verFeitas = !verFeitas"><span>RESOLVIDAS</span><small>{{ feitas.length }} · {{ verFeitas ? 'recolher ▴' : 'ver ▾' }}</small></button>
        <template v-if="verFeitas">
        <template v-for="l in feitas" :key="l.k"><div v-if="l.x" class="hb" :class="{ cor: !!l.x.a.casa || l.x.k === 'passeio', ok: l.x.ok, falhou: l.x.falhou, atrasada: l.x.atrasada && !l.x.ok, justo: l.x.justo }" :style="{ '--c': l.x.cor }">
          <button class="hb-h" :aria-label="'Opções de ' + l.x.a.nome" @click="opc = l.x">{{ l.x.hora || '—' }}</button>
          <button class="hb-info" :aria-label="'Opções de ' + l.x.a.nome" @click="opc = l.x"><b>{{ l.x.a.nome }}</b><small v-if="l.x.sub">{{ l.x.sub }}</small></button>
          <button class="hb-bt" :aria-label="(l.x.meta ? 'Somar em ' : l.x.ok ? 'Desmarcar ' : 'Marcar ') + l.x.a.nome" @click="tocar(l.x)">
            <b v-if="l.x.meta">{{ l.x.num }}<i>/{{ l.x.meta }}{{ l.x.un ? ' ' + l.x.un : '' }}</i></b><b v-else>{{ l.x.ok ? '✓' : l.x.justo ? '☂' : l.x.falhou ? '✕' : '' }}</b>
          </button>
        </div>
        <div v-else class="hb" :class="{ cor: !!l.e.comp.lua, ok: l.e.comp.feito }" :style="{ '--c': l.e.cor }">
          <span class="hb-h">{{ l.e.h || '—' }}</span>
          <span class="hb-info"><b>{{ l.e.comp.titulo }}</b><small>{{ l.e.comp.pas ? l.e.comp.sub : l.e.comp.lua ? (l.e.comp.sub || 'Lua') + ' · não conta no %' : 'compromisso' + (l.e.comp.sub ? ' · ' + l.e.comp.sub : '') }}</small></span>
          <button v-if="l.e.comp.podeFeito && l.e.comp.lua && !l.e.comp.feito && l.e.comp.lua.acao !== 'desfazer'" class="hb-bt hb-lav" :aria-label="'Lavinia fez: ' + l.e.comp.titulo" @click="lavFez(l.e.comp)"><b>L</b></button>
          <button v-if="l.e.comp.podeFeito" class="hb-bt" :aria-label="(l.e.comp.feito ? 'Desmarcar ' : 'Marcar ') + l.e.comp.titulo" @click="feitoComp(l.e.comp)"><b>{{ l.e.comp.feito ? '✓' : '' }}</b></button>
        </div></template>
        </template>
      </section>
      <p v-if="cartoes.length" class="hb-dica">Botão: marca ou soma · nome: Lavinia fez, força maior, falhei, editar.</p>
    </div>

    <div class="rs-dir">
      <template v-if="semanais.length">
        <h2 class="rotulo rs-et c-lil">Nesta semana</h2>
        <div v-for="w in semanais" :key="w.a.id" class="linha rs-linha" :class="{ ok: w.feitos >= w.meta }">
          <button class="linha-info" @click="r.editar(w.a)">
            <strong>{{ w.a.nome }}</strong>
            <span class="rs-pontos" :aria-label="w.feitos + ' de ' + w.meta"><i v-for="n in Math.max(w.meta, w.feitos)" :key="n" :class="{ on: n <= w.feitos, bonus: n > w.meta }"></i></span>
            <span class="suave">{{ w.feitos }} de {{ w.meta }} {{ w.a.estudo ? 'dias' : '' }}{{ w.feitos > w.meta ? ' (bônus!)' : '' }}{{ w.a.estudo ? ' · completa pelo cronômetro' : '' }}</span>
          </button>
          <button v-if="w.a.estudo" class="btn" @click="irEstudos">Estudar</button>
          <button v-else-if="w.a.id === 'r27-massagem'" class="btn" @click="irLavinia">Cronometrar</button>
          <template v-else-if="editavel">
            <button v-if="w.noDia" class="btn" @click="R.semanalDesfazer(sel, w.a.id)">Desfazer</button>
            <button class="btn primario rs-fiz" @click="fizSemanal(w)">+ Fiz</button>
          </template>
        </div>
      </template>
    </div>
    <Modal v-if="opc" :titulo="opc.a.nome" @fechar="opc = null">
      <p v-if="opc.sub" class="dica">{{ opc.sub }}</p>
      <template v-if="opc.passeio"><Item :it="opc.passeio"></Item></template>
      <template v-else>
        <div v-for="o in cartoes.find((y) => y.k === opc.k)?.os || []" :key="o.id" class="hb-op"><span class="num">{{ o.hora || (opc.k === 'casa' ? '' : 'dia') }}</span><Item :it="{ k: o.id, o, h: o.hora }"></Item></div>
      </template>
      <div class="acoes"><button v-if="!opc.a.casa && !opc.passeio && opc.a.id" class="btn" @click="r.editar(opc.a); opc = null">Editar hábito</button><span class="espaco"></span><button class="btn primario" @click="opc = null">Pronto</button></div>
    </Modal>
    <Modal v-if="mais" titulo="Mais do dia" @fechar="mais = false">
      <slot name="mais"></slot>
      <div v-if="posTopo" class="linha rs-linha rs-pos-topo">
        <button class="linha-info" @click="irEstudos"><strong>{{ posTopo.a.nome }}</strong><span class="suave">hoje ainda não · {{ posTopo.feitos }} de {{ posTopo.meta }} dias na semana</span></button>
        <button class="btn primario" @click="irEstudos">Estudar</button>
      </div>
      <Item v-for="it in topo" :key="it.k" :it="it"></Item>
      <div class="rs-mais-bts">
        <button v-if="planoTxt" class="btn" @click="mais = false; abrirPlano()">{{ planoTxt.vazio ? '☼ Planejar o dia' : '☼ ' + planoTxt.txt }}</button>
        <button v-if="noite" class="btn" @click="mais = false; abrirRevisao()">🌙 Revisão da noite</button>
        <button class="btn" @click="mais = false; $emit('grade')">Grade por hora</button>
        <button class="btn" @click="mais = false; r.editar()">+ Novo hábito</button>
        <button v-if="viagem && podeViagem" class="btn" @click="mais = false; r.abrirViagem(viagem)">✈ Editar viagem</button>
        <button v-else-if="podeViagem" class="btn" @click="mais = false; r.abrirViagem({ inicio: sel })">✈ Marcar viagem</button>
      </div>
      <div class="acoes"><span class="espaco"></span><button class="btn primario" @click="mais = false">Pronto</button></div>
    </Modal>
    <Modal v-if="fm" titulo="Não deu por força maior" @fechar="fm = null">
      <p class="dica">{{ fm.passeio ? 'Passeio da Lua' : fm.o.a.nome }}: não conta como falha nem entra no % do dia (também não dá XP).</p>
      <div class="rg-op"><button v-for="m in MOTIVOS" :key="m" type="button" :class="{ on: fm.motivo === m }" @click="fm.motivo = fm.motivo === m ? '' : m">{{ m }}</button></div>
      <label class="campo">Motivo (opcional) <input v-model="fm.motivo" maxlength="80" placeholder="Ex.: estava chovendo" @keyup.enter="confirmarForca"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="fm = null">Cancelar</button><button class="btn primario" @click="confirmarForca">☂ Registrar</button></div>
    </Modal>
  </div>`
};
