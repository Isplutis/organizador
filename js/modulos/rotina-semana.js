// Rotina › Dia (v2.40.0): resumo do dia, cartão Agora, Casa e Chamados, passo a passo, sem horário e Metas da semana.
import { icone } from '../icones.js';
import { ref, reactive, computed, inject, provide, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { CONTADORES, somarDia } from '../servicos/saude-servico.js';
import { db, vivo, fmtNum } from '../db.js';
import * as A from '../servicos/extras-servico.js';
import * as LU from '../servicos/lua-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { avisar, Modal } from '../ui.js';
import * as R from '../servicos/rotina-servico.js';
import { duoIdioma, hm } from '../servicos/estudos-servico.js';
import { podeConcluir, podeDose } from './checar-rotina.js';
import * as P from '../servicos/passos-servico.js';
import { avisoLua, alvoLua } from '../servicos/lavinia-servico.js';
import { marcarChamado, lerRadios } from '../jogo/chamados-servico.js';
import { areaDe } from '../jogo/fontes.js';
import { AREAS } from '../jogo/config.js';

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
    async function feitoComp(x) { if (x.lua) { if (!R.podeEditar(sel.value)) return avisar('Só hoje e ontem podem ser alterados'); let quem = null; if (!x.feito) { const ok = await podeDose(x, sel.value); if (!ok) return; if (ok === 'alt') quem = 'Lavinia'; } await LU.marcarRotina(x, sel.value, !x.feito, quem); return; } if (x.comp && x.podeFeito) await A.marcarFeito(x.comp, sel.value, !x.feito); }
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

    // ----- itens sem horário: um cartão por atividade, com contador (v2.15.0) -----
    const CONT = Object.fromEntries(Object.entries(CONTADORES).map(([k, x]) => [x.ativ, { k, ...x }]));
    const sDia = vivo(() => db.sDia.toArray(), []);
    const nCont = (k) => sDia.value.find((x) => x.id === sel.value + '|' + k)?.n || 0;
    const ofensivas = computed(() => { const m = {}; if (sel.value !== r.hoje.value) return m; for (const x of c.value.constancia(R.somaDias(r.hoje.value, -45))) m[x.id] = x.atual; return m; });
    const cartoes = computed(() => {
      const g = new Map();
      for (const o of ocs.value) { if (ehTopo(o) || ehPasseio(o)) continue; if (o.hora || o.a.casa) continue; const k = o.a.id; if (!g.has(k)) g.set(k, []); g.get(k).push(o); }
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
        const sub = [outra ? a.outraPessoa + ' fez' : '',
          justos && !total ? '☂ força maior' : '', ofensivas.value[a.id] > 1 ? ofensivas.value[a.id] + ' dias seguidos' : ''].filter(Boolean).join(' · ');
        l.push({ k, a, os, cor: corArea(os[0]), hora, num, meta, un, ok, sub, atrasada, falhou: !ok && os.some((o) => o.st === 'n'), justo: !!justos && !total, cont });
      }
      return l;
    });
    // ----- passo a passo (v2.40.0) -----
    const corArea = (o) => (o.a.cor ? o.a.cor : AREAS[areaDe(o)]?.cor || '#F2A24A');
    const LACO = AREAS.laco.cor, rotulo = (t) => String(t).replace(/^[^\p{L}\p{N}]+/u, '');
    // checklist e onde ele é guardado, para cada tipo de item
    const alvoDe = (it) => { if (it.passeio) return { tabela: 'atividades', id: LU.ATIV_PASSEIO, hora: '' };
      if (it.o) return it.o.a.agua ? null : it.o.a.casa ? { tabela: 'casaTarefas', id: it.o.a.id.slice(5), hora: it.o.horaOrig ?? it.o.hora } : { tabela: 'atividades', id: it.o.a.id, hora: it.o.horaOrig ?? it.o.hora };
      return alvoLua(it.comp); };
    const avisoIt = (it) => (it.passeio ? P.avisoDe(r.atividades.value.find((a) => a.id === LU.ATIV_PASSEIO)?.avisos, '') : it.o ? P.avisoDe(it.o.a.avisos, it.o.horaOrig ?? it.o.hora) : avisoLua(it.comp));
    const metaIt = vivo(() => db.meta.where('chave').startsWith('itens-').toArray(), []);
    const marcado = (it, t) => { const a = alvoDe(it); return !!a && !!metaIt.value.find((m) => m.chave === 'itens-' + sel.value)?.m?.[P.chaveItens(a)]?.includes(t); };
    const marcaIt = (it, t, on) => R.marcarItemLista(sel.value, P.chaveItens(alvoDe(it)), t, on);
    const cont = (it) => { const i = avisoIt(it)?.i; return i ? `☐ ${i.filter((t) => marcado(it, t)).length}/${i.length}` : ''; };
    const passos = computed(() => {
      const b = [], fut = sel.value > r.hoje.value;
      const pos = ocs.value.filter((o) => o.a.id === 'r27-pos' && o.hora);
      for (const o of ocs.value) {
        if (!o.hora || ehTopo(o) || ehPasseio(o)) continue;
        const ok = o.st === 'f' || o.st === 'o', it = { k: o.id, o, h: o.hora };
        const n = pos.length > 1 && o.a.id === 'r27-pos' ? `${o.a.nome}, bloco ${pos.indexOf(o) + 1}` : P.nomeDe(o.a, o.hora);
        const hOrig = o.horaOrig ?? o.hora;
        b.push({ k: o.id, id: o.a.id, hora: o.hora, dur: P.duracao(o.a, hOrig), nome: n, it, cor: corArea(o), ok, falhou: !ok && !!o.marca && o.marca !== 'j', justo: o.st === 'j', pronto: ok || !!o.marca || fut, conta: true,
          sub: o.st === 'o' ? o.a.outraPessoa + ' fez' : o.st === 'j' ? 'força maior' : o.nota || '', aviso: avisoIt(it) });
      }
      for (const x of compsDia.value) { if (!x.hora) continue; const it = { k: x.k, comp: x, h: x.hora };
        b.push({ k: x.k, id: x.lua ? 'lua-item' : 'comp', hora: x.hora, dur: x.lua ? 5 : 60, nome: rotulo(x.titulo), it, lua: !!x.lua, cor: x.lua ? LACO : '#9CD3E4', ok: !!x.feito, falhou: !x.feito && naoFiz(x), pronto: !!x.feito || naoFiz(x) || fut, conta: false, sub: x.sub || (x.lua ? '' : 'compromisso'), aviso: avisoIt(it) }); }
      const pi = passeioIt.value;
      if (pi) { const ps = pi.passeio, ok = ps.feitos >= ps.meta && !ps.forca; b.push({ k: 'passeio', id: LU.ATIV_PASSEIO, hora: P.horaPasseio({ feitos: ps.feitos, meta: ps.meta, fds: [0, 6].includes(R.pd(sel.value).getDay()), horarios: luaCfg.value?.passeios?.horarios }), dur: 25, nome: 'Passear com a Lua', it: pi, passeio: true, cor: LACO, ok, justo: !!ps.forca, pronto: ok || !!ps.forca || fut, conta: true,
        sub: ps.forca ? 'força maior' : `${ps.feitos} de ${ps.meta} hoje` + (ps.min ? ` · ${ps.min} min` : ''), aviso: avisoIt(pi) }); }
      return P.montarPassos(b, { util: ![0, 6].includes(R.pd(sel.value).getDay()) });
    });
    const periodos = computed(() => [['Manhã', 0, 720], ['Tarde', 720, 1080], ['Noite', 1080, 1500]].map(([nome, a, b]) => { const l = passos.value.filter((p) => p.ini >= a && p.ini < b), c = l.filter((p) => p.conta); return { nome, l, f: c.filter((p) => p.ok).length, t: c.length }; }).filter((x) => x.l.length));
    const atrasado = (p) => ehHoje.value && !p.livre && !p.pronto && p.fim <= agoraMin.value;
    const agoraP = computed(() => { if (!ehHoje.value) return null; const a = P.passoAgora(passos.value, agoraMin.value), prox = P.proximoPasso(passos.value, agoraMin.value);
      const p = a || prox; return p ? { p, eAgora: !!a, prox: a ? prox : null, falta: P.durTxt(a ? p.fim - agoraMin.value : p.ini - agoraMin.value), pct: a ? Math.round((agoraMin.value - p.ini) / (p.fim - p.ini) * 100) : 0 } : { vazio: true }; });
    const posDia = computed(() => { const l = passos.value.filter((p) => p.id === 'r27-pos'), s = (x) => x.reduce((a, p) => a + p.fim - p.ini, 0); return { t: s(l), f: s(l.filter((p) => p.ok)) }; });
    const nAtras = computed(() => passos.value.filter((p) => p.conta && atrasado(p)).length);
    const temaDia = computed(() => { const tem = (id) => passos.value.some((p) => p.id === id); return [posDia.value.t ? 'Pós ' + P.durTxt(posDia.value.t) : '', tem('r27-abrir') ? 'trabalho' : '', tem('r27-futebol') ? 'futebol' : '', tem('r27-revisao') ? 'revisão da semana' : '', tem('r27-mapa') ? 'plano da semana' : ''].filter(Boolean).join(' · '); });
    const FITA = [330, 1410], fitaX = (m) => Math.max(0, Math.min(100, (m - FITA[0]) / (FITA[1] - FITA[0]) * 100));
    // ----- Casa e Chamados: vencem no dia ou estão atrasados, sem horário -----
    const radios = vivo(() => lerRadios(), {}), chams = vivo(() => db.jChamados.toArray(), []), jReg = vivo(() => db.jRegistros.toArray(), []);
    const soltos = computed(() => {
      const l = ocs.value.filter((o) => !o.hora && (o.a.casa || ['r27-cama', 'r27-ronda'].includes(o.a.id))).map((o) => { const it = { k: o.id, o }, ok = o.st === 'f' || o.st === 'o';
        return { k: o.id, it, nome: o.a.nome, or: 'Casa', cor: AREAS.engenho.cor, ok, falhou: !ok && o.st === 'n', aviso: avisoIt(it), sub: o.st === 'j' ? 'força maior' : o.atrasada ? `atrasada ${o.atrasada} dia${o.atrasada > 1 ? 's' : ''}` : '' }; });
      for (const x of compsDia.value) if (!x.hora && x.lua) l.push({ k: x.k, it: { k: x.k, comp: x }, nome: rotulo(x.titulo), or: 'Lua', cor: LACO, ok: !!x.feito, falhou: !x.feito && naoFiz(x), sub: x.sub });
      for (const id of radios.value[sel.value]?.ids || []) { const c = chams.value.find((x) => x.id === id); if (c && !c.excluido) l.push({ k: 'ch-' + id, ch: id, nome: c.nome, or: 'Lazer', cor: AREAS.foco.cor, extra: true, ok: jReg.value.some((x) => !x.excluido && x.tipo === 'chamado' && x.chamadoId === id && x.data === sel.value), sub: 'Chamado do rádio, não pesa no dia' }); }
      return l;
    });
    const casaPend = computed(() => soltos.value.filter((x) => x.or === 'Casa' && !x.ok).map((x) => x.nome));
    const semHoraDia = computed(() => [...cartoes.value.filter((x) => !['r27-cama', 'r27-ronda'].includes(x.k)), ...compsDia.value.filter((x) => !x.hora && !x.lua).map((x) => ({ k: x.k, comp: x, a: { nome: rotulo(x.titulo) }, cor: '#9CD3E4', ok: !!x.feito, falhou: !x.feito && naoFiz(x), sub: x.sub || 'compromisso' }))]);
    // toque no quadradinho: ✓ → Lavinia (onde houver) → ✕ não fiz → limpo (22/12)
    const naoFiz = (x) => !!metaIt.value.find((m) => m.chave === 'itens-' + sel.value)?.m?.['nf:' + x.k]?.length;
    const marcarNaoFiz = (k, on) => R.marcarItemLista(sel.value, 'nf:' + k, '✕', on);
    async function ciclo(it) {
      if (!editavel.value) return avisar(sel.value > r.hoje.value ? 'Dia futuro: não dá para marcar' : 'Bloqueado para alteração');
      const o = it.o, x = it.comp;
      if (o) { const m = o.marca; return marcar(o, !m ? 'f' : m === 'f' ? (o.a.outraPessoa ? 'o' : 'n') : m === 'o' ? 'n' : m); }
      if (!x.podeFeito) return;
      if (naoFiz(x)) return marcarNaoFiz(x.k, false);
      if (!x.feito) return feitoComp(x);
      const reg = x.lua?.reg;
      if (reg && reg.quem !== 'Lavinia') return LU.salvarReg({ ...reg, quem: 'Lavinia' });
      await feitoComp(x);
      return marcarNaoFiz(x.lua?.acao === 'desfazer' ? `lua-p-${reg.planoId}-${sel.value}` : x.k, true);
    }
    const simbolo = (p) => (p.ok ? (p.it?.o?.marca === 'o' || p.it?.comp?.lua?.reg?.quem === 'Lavinia' ? 'L' : '✓') : p.falhou ? '✕' : p.justo ? '☂' : '');
    async function tocarPasso(p) {
      if (p.passeio) return irPasseio();
      if (p.ch) { if (!editavel.value) return avisar('Bloqueado para alteração'); return marcarChamado(sel.value, p.ch, !p.ok); }
      return ciclo(p.it);
    }
    const irPos = () => { location.hash = 'pos'; }, irTrab = () => { sessionStorage.setItem('trabAba', 'hoje'); location.hash = 'trabalho'; };
    // opções de um item: marcações, checklist e editar
    const novoIt = ref('');
    function abrirOpc(p) { if (p.livre || p.ch) return; const it = p.it || (p.comp ? { k: p.k, comp: p.comp } : { k: p.k, o: p.os?.[0] }); novoIt.value = '';
      opc.value = { k: p.k, nome: p.nome || p.a.nome, sub: p.passeio ? '' : p.sub, hora: p.hora || '', it, a: it.o && !it.o.a.casa ? it.o.a : null, alvo: alvoDe(it), itens: [...(avisoIt(it)?.i || [])] }; }
    // o item aberto acompanha os dados (marcou, muda na hora)
    const opcIts = computed(() => { const x = opc.value; if (!x) return []; if (x.it.passeio) return passeioIt.value ? [passeioIt.value] : []; if (x.it.comp) return [{ k: x.k, comp: compsDia.value.find((c) => c.k === x.it.comp.k) || x.it.comp }];
      return ocs.value.filter((o) => (x.hora || x.it.o?.a.casa ? o.id === x.it.o.id : o.a.id === x.it.o?.a.id && !o.hora)).map((o) => ({ k: o.id, o, h: o.hora })); });
    async function salvarItens(l) { opc.value.itens = l; await R.salvarAviso(opc.value.alvo, l); }
    async function addIt() { const t = novoIt.value.trim(); if (!t) return; novoIt.value = ''; if (!opc.value.itens.includes(t)) await salvarItens([...opc.value.itens, t]); }
    const opc = ref(null); // cartão com as opções abertas
    const mais = ref(false); // v2.18.0: ⋯ Mais do dia (números, prioridades, Pós, planejar, grade, novo hábito, viagem)
    async function tocar(x) {
      if (x.passeio) return irPasseio();
      if (!editavel.value) return avisar(sel.value > r.hoje.value ? 'Dia futuro: não dá para marcar' : 'Bloqueado para alteração');
      if (x.a.agua) { if (sel.value !== r.hoje.value) return irAgua(); await R.beber(500); return avisar('💧 +500 ml'); }
      if (x.cont) { const n = nCont(x.cont.k); await somarDia(x.cont.k, n >= x.cont.meta ? -n : 1, sel.value); return; }
      if (x.os.length === 1) return ciclo({ o: x.os[0] });
      const o = x.os.find((y) => !y.marca && y.st !== 'f');
      if (o) return marcar(o, 'f');
      const ult = [...x.os].reverse().find((y) => y.marca === 'f');
      if (ult) return marcar(ult, 'f'); // tudo feito: o toque desfaz o último
      abrirOpc(x);
    }
    provide('rsCtx', { lavFez, forca, forcaPasseio, motivoDe, irCasa: () => { location.hash = 'casa'; }, icone, r, sel, editavel, marcar, feitoComp, irPasseio, irAgua, litros, cfgDia, duoIdioma, fmtNum });
    const MOTIVOS = R.MOTIVOS_FORCA;
    return { ciclo, simbolo, passos, periodos, atrasado, agoraP, posDia, nAtras, temaDia, fitaX, agoraMin, soltos, casaPend, semHoraDia, tocarPasso, irPos, irTrab, abrirOpc, opcIts, novoIt, addIt, salvarItens, marcado, marcaIt, cont, durTxt: P.durTxt, hhmm: P.hhmm, mais, cartoes, tocar, opc, fm, confirmarForca, MOTIVOS, icone, semHoraTudo, semHoraSemCasa, posTopo, topo, casaSem, casaTot, casaFeitas, casaAberto, alternarCasa, irCasa: () => { location.hash = 'casa'; }, planoTxt, abrirPlano, abrirRevisao, noite, resolvidas, resAberto, prog, pProg, emTeste, tituloDia, linhaTempo, agoraTxt, ehHoje, menu, vazioTxt, semHora, comHora, feitoComp, irAgua, r, sel, dias, mudarSemana, ehSemanaAtual, pDia, pSemana, pMes, editavel, aviso, ocs, cfgDia, litros, semanais, soAgua,
      irLavinia: () => { location.hash = 'lavinia'; }, irEstudos: () => { sessionStorage.setItem('estudosAba', 'pos'); location.hash = 'estudos'; }, duoIdioma, hm, marcar, fizSemanal, lavFez, sugerir, viagem, podeViagem, fmtData, fmtHora: R.fmtHora, fmtNum, R };
  },
  template: `
  <div class="rs">
    <div class="rs-topo">
      <div class="rs-fx">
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
        <div class="pdia-cab"><div><h2>{{ tituloDia }}</h2><small v-if="temaDia">{{ temaDia }}</small></div><button class="rs-fx-mais" aria-label="Mais do dia: números, prioridades, Pós, planejar" @click="mais = true">⋯</button></div>
        <div class="pdia-res">
          <div class="pdia-anel" :style="{ '--p': pProg }"><div><b>{{ prog.f }}/{{ prog.t }}</b><small>feitos</small></div></div>
          <dl>
            <div><dt>Pós</dt><dd>{{ posDia.t ? durTxt(posDia.f) + ' de ' + durTxt(posDia.t) : 'folga' }}</dd></div>
            <div><dt>Faltam</dt><dd>{{ prog.t - prog.f }}</dd></div>
            <div v-if="ehHoje"><dt>Para trás</dt><dd :class="{ ruim: nAtras }">{{ nAtras || 'nenhum' }}</dd></div>
            <div v-if="!emTeste"><dt>Semana · mês</dt><dd>{{ pSemana }} · {{ pMes }}</dd></div>
          </dl>
        </div>
        <div v-if="passos.length" class="pdia-fita" role="img" aria-label="O dia em blocos, das 5h30 às 23h30"><i v-for="p in passos" :key="p.k" :class="{ ok: p.ok }" :style="{ '--c': p.livre ? '#7d756a' : p.cor, left: fitaX(p.ini) + '%', width: Math.max(.6, fitaX(p.fim) - fitaX(p.ini)) + '%' }"></i><u v-if="ehHoje" :style="{ left: fitaX(agoraMin) + '%' }"></u></div>
      </div>
      <p v-if="aviso" class="dica" :class="{ alerta: !editavel && !emTeste }">{{ aviso }}</p>
      <div v-if="viagem" class="faixa-viagem"><span>✈ Viagem {{ fmtData(viagem.inicio) }}–{{ fmtData(viagem.fim) }} · não conta nos percentuais</span></div>

    </div>
    <div class="rs-esq">
      <div v-if="soAgua && editavel" class="cartao-vazio"><p>Nenhuma atividade cadastrada ainda.</p><button class="btn" @click="r.editar()">+ Criar do zero</button></div>
      <p v-if="vazioTxt" class="vazio">{{ vazioTxt }}</p>

      <section v-if="agoraP" class="pdia-agora" :style="{ '--c': agoraP.vazio ? '#8FC27A' : agoraP.p.livre ? '#B3AA9C' : agoraP.p.cor }">
        <template v-if="agoraP.vazio"><h2>Nada mais por hoje</h2><p>{{ nAtras ? nAtras + ' passo(s) ficaram para trás.' : 'Você passou por todos os passos do dia.' }}</p></template>
        <template v-else>
          <div class="pdia-l"><span class="pdia-q">{{ agoraP.eAgora ? 'Agora' : 'A seguir, em ' + agoraP.falta }}</span><span class="pdia-n">{{ hhmm(agoraP.p.ini) }} às {{ hhmm(agoraP.p.fim) }}</span></div>
          <h2>{{ agoraP.p.nome }}</h2>
          <template v-if="agoraP.p.aviso"><label v-for="t in agoraP.p.aviso.i" :key="t" class="pdia-op"><input type="checkbox" :checked="marcado(agoraP.p.it, t)" :disabled="!editavel" @change="marcaIt(agoraP.p.it, t, $event.target.checked)"> {{ t }}</label></template>
          <p v-if="agoraP.p.livre">{{ casaPend.length ? 'Casa hoje: ' + casaPend.join(', ') + '.' : 'A casa está em dia. Dá para adiantar a Pós.' }}</p>
          <p v-else-if="agoraP.p.sub">{{ agoraP.p.sub }}</p>
          <template v-if="agoraP.eAgora"><span class="pdia-b"><i :style="{ width: agoraP.pct + '%' }"></i></span><p>Faltam {{ agoraP.falta }}</p></template>
          <div class="pdia-bts">
            <button v-if="agoraP.p.livre" class="btn primario" @click="irPos">Estudar a Pós</button>
            <button v-else-if="agoraP.p.andamento" class="btn primario" @click="irTrab">Abrir o Trabalho</button>
            <button v-else class="btn primario" @click="tocarPasso(agoraP.p)">{{ agoraP.p.passeio ? 'Registrar passeio' : agoraP.p.id === 'r27-abrir' && agoraP.p.hora < '12:00' ? 'Começar' : agoraP.p.id === 'r27-revisao' ? 'Fazer a revisão' : 'Concluir' }}</button>
            <button v-if="agoraP.p.lua" class="btn" @click="lavFez(agoraP.p.it.comp)">Lavinia fez</button>
            <button v-if="agoraP.p.id === 'r27-pos'" class="btn" @click="irPos">⏱ Foco</button>
          </div>
          <p v-if="agoraP.prox">Depois: <b>{{ agoraP.prox.nome }}</b>, às {{ hhmm(agoraP.prox.ini) }}</p>
        </template>
      </section>

      <section v-if="soltos.length" class="pdia-cx"><h2>Casa e Chamados</h2>
        <div v-for="p in soltos" :key="p.k" class="pdia-it" :class="{ ok: p.ok }" :style="{ '--c': p.cor }">
          <button class="pdia-ck" :aria-pressed="p.ok" :aria-label="(p.ok ? 'Desmarcar ' : 'Concluir ') + p.nome" @click="tocarPasso(p)">{{ simbolo(p) }}</button>
          <component :is="p.ch ? 'span' : 'button'" class="pdia-tx" @click="abrirOpc(p)"><b>{{ p.nome }}</b><small><i>{{ p.or }}</i>{{ p.sub ? ' · ' + p.sub : '' }}</small><small v-if="p.aviso" class="pdia-av">{{ cont(p.it) }}</small></component>
        </div>
      </section>

      <section v-if="passos.length" class="pdia-cx"><h2>Passo a passo</h2>
        <template v-for="g in periodos" :key="g.nome">
          <div class="pdia-per"><span>{{ g.nome }}</span><span class="pdia-n">{{ g.f }}/{{ g.t }}</span></div>
          <ol class="pdia-pas">
            <li v-for="p in g.l" :key="p.k" :class="{ ok: p.ok, ag: agoraP && agoraP.eAgora && agoraP.p.k === p.k, atr: atrasado(p) || p.falhou, justo: p.justo }" :style="{ '--c': p.livre ? '#7d756a' : p.cor }">
              <span class="pdia-h">{{ p.hora }}</span><span class="pdia-t"></span>
              <component :is="p.livre ? 'span' : 'button'" class="pdia-tx" @click="abrirOpc(p)"><b>{{ p.nome }}</b><small v-if="p.livre">{{ durTxt(p.fim - p.ini) }}: Pós extra, casa ou natação</small><small v-else-if="p.falhou">não feito</small><small v-else-if="atrasado(p)">ficou para trás{{ p.sub ? ' · ' + p.sub : '' }}</small><small v-else-if="p.sub">{{ p.sub }}</small><small v-if="p.aviso" class="pdia-av">{{ cont(p.it) }}</small></component>
              <span v-if="!p.livre" class="pdia-bk">
                <button v-if="p.id !== 'comp' || p.it.comp.podeFeito" class="pdia-ck" :aria-pressed="p.ok" :aria-label="p.passeio ? 'Registrar passeio' : (p.ok ? 'Desmarcar ' : 'Concluir ') + p.nome + ', ' + p.hora" @click="tocarPasso(p)">{{ p.passeio && !p.ok && !p.justo ? '+' : simbolo(p) }}</button>
              </span>
            </li>
          </ol>
        </template>
        <p class="pdia-dica">Toque no nome para montar o checklist, marcar força maior ou editar.</p>
      </section>
    </div>

    <div class="rs-dir">
      <template v-if="semanais.length">
        <section class="pdia-cx"><h2>Metas da semana</h2>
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
        </div></section>
      </template>
      <section v-if="semHoraDia.length" class="pdia-cx"><h2>Sem horário</h2>
        <div v-for="x in semHoraDia" :key="x.k" class="pdia-it" :class="{ ok: x.ok, atr: x.falhou }" :style="{ '--c': x.cor }">
          <button class="pdia-ck" :class="{ larga: x.meta }" :aria-label="(x.meta ? 'Somar em ' : x.ok ? 'Desmarcar ' : 'Concluir ') + x.a.nome" @click="x.comp ? ciclo(x) : tocar(x)">{{ x.meta ? x.num + '/' + x.meta + (x.un === 'L' ? ' L' : '') : x.ok ? (x.os?.[0].marca === 'o' || x.comp?.lua?.reg?.quem === 'Lavinia' ? 'L' : '✓') : x.justo ? '☂' : x.falhou ? '✕' : '' }}</button>
          <button class="pdia-tx" @click="abrirOpc(x)"><b>{{ x.a.nome }}</b><small v-if="x.sub">{{ x.sub }}</small><small v-if="x.os && cont({ o: x.os[0] })" class="pdia-av">{{ cont({ o: x.os[0] }) }}</small></button>
        </div>
      </section>
    </div>
    <Modal v-if="opc" :titulo="opc.nome + (opc.hora ? ', ' + opc.hora : '')" @fechar="opc = null">
      <Item v-for="it in opcIts" :key="it.k" :it="it"></Item>
      <template v-if="opc.alvo">
        <p class="pdia-q">Checklist</p>
        <div v-for="t in opc.itens" :key="t" class="pdia-it"><label class="pdia-op"><input type="checkbox" :checked="marcado(opc.it, t)" :disabled="!editavel" @change="marcaIt(opc.it, t, $event.target.checked)"> {{ t }}</label><button class="btn" :aria-label="'Remover ' + t" @click="salvarItens(opc.itens.filter((x) => x !== t))">×</button></div>
        <div class="pdia-it"><input v-model="novoIt" maxlength="120" aria-label="Novo item" placeholder="Ex.: colocar o ômega 3" @keyup.enter="addIt"><button class="btn" @click="addIt">Adicionar</button></div>
        <p class="dica">Só conclui com tudo marcado. Os itens voltam desmarcados no dia seguinte{{ opc.hora ? '; vale só para este horário' : '' }}.</p>
      </template>
      <div class="acoes"><button v-if="opc.a" class="btn" @click="r.editar(opc.a); opc = null">Editar atividade</button><span class="espaco"></span><button class="btn primario" @click="opc = null">Fechar</button></div>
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
