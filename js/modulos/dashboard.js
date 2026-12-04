// Início: widgets sobre o fundo borrado (Agora + linha do tempo, frase, anel, água, Lua, frequência, Casa, sono), personalizáveis em ordem, tamanho e o que aparece.
import { ref, reactive, computed, watch, nextTick, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { criarCalc, hojeStr, lerCfgAgua, beber, ritmoAgua, marcar, somaDias, segundaDe, pd } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import * as A from '../servicos/extras-servico.js';
import * as S from '../servicos/sono-servico.js';
import { diasDeEstudo } from '../servicos/estudos-servico.js';
import { passeio, iniciarPasseio, pedirFim } from './lua-estado.js';
import { periodo } from './abertura.js';
import { fraseDoDia } from '../dados/frases.js';
import { ARTE, PALETA } from './inicio-arte.js';
import TurnoJogo from '../jogo/turno.js';
const ICO = {
  agua: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>', sono: '<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/>',
  lua: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6.5" r="2"/><circle cx="17" cy="9" r="2"/><path d="M12 12c-3 0-5.5 3-5.5 5.2 0 1.6 1.3 2.3 2.8 2.3 1.1 0 1.8-.6 2.7-.6s1.6.6 2.7.6c1.5 0 2.8-.7 2.8-2.3C17.5 15 15 12 12 12z"/>',
  casa: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>', fogo: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 3 1-1-2 0-4 0-5z"/>',
  check: '<path d="M5 12l5 5 9-10"/>', mais: '<path d="M12 5v14M5 12h14"/>', cfg: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'
};
import * as LU from '../servicos/lua-servico.js';

export default {
  components: { Modal, TurnoJogo },
  emits: ['ir'],
  setup(props, { emit }) {
    const hoje = hojeStr();
    const atividades = vivo(() => db.atividades.toArray(), []);
    const marcacoes = vivo(() => db.marcacoes.toArray(), []);
    const agua = vivo(() => db.agua.toArray(), []);
    const cfg = vivo(() => lerCfgAgua(), null);
    const viagens = vivo(() => db.viagens.toArray(), []);
    const sessoes = vivo(() => db.sessoes.toArray(), []);
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
    const casaDados = casaVivo(), planosDia = vivo(() => DS.lerPlanos(), {}), diaCfg = vivo(() => DS.lerCfg(), DS.CFG_PADRAO);
    const calc = computed(() => cfg.value && criarCalc({ casa: casaDados.value, planos: planosDia.value, diaCfg: diaCfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: cfg.value, hoje, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value), inicio: inicioCont.value?.data || '' }));
    // ---------- virada: na primeira semana depois do início da contagem, oferece apagar o histórico de teste ----------
    const perguntado = vivo(() => db.meta.get('recomecoPerguntado'), 'carregando');
    const paraOferta = watch([inicioCont, perguntado], async ([ic, pg]) => {
      if (ic === null || pg === 'carregando') return; // ainda carregando
      const ini = ic?.data; paraOferta();
      if (!ini || hoje < ini || hoje > somaDias(ini, 7) || pg?.data === ini) return;
      await db.meta.put({ chave: 'recomecoPerguntado', data: ini, atualizadoEm: new Date().toISOString() });
      const ok = await confirmar({ titulo: 'Começar limpo?', texto: `A contagem começou em ${ini.split('-').reverse().join('/')}. Quer abrir “Apagar histórico” para escolher o que do período de teste apagar? (Nada é apagado sem você confirmar.)`, ok: 'Abrir' });
      if (ok) { sessionStorage.setItem('cfgSec', 'inicio'); emit('ir', 'mais'); }
    });
    // ---------- relógio e horário (paleta) ----------
    const agoraMin = ref(new Date().getHours() * 60 + new Date().getMinutes());
    const tm = setInterval(() => { const d = new Date(); agoraMin.value = d.getHours() * 60 + d.getMinutes(); }, 30000); onUnmounted(() => clearInterval(tm));
    const per = computed(() => periodo(agoraMin.value));
    const saudacao = computed(() => { const h = Math.floor(agoraMin.value / 60); return (h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite') + ', Bernardo'; });
    const dataTxt = computed(() => { const d = new Date(); const z = (n) => String(n).padStart(2, '0'); return d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + z(Math.floor(agoraMin.value / 60)) + ':' + z(agoraMin.value % 60); });
    const hm2 = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    // ---------- Agora + linha do tempo ----------
    const ocsHoje = computed(() => calc.value ? calc.value.ocorrencias(hoje).filter((o) => !o.a.agua).map((o) => ({ ...o, st: calc.value.status(o, hoje) })) : []);
    const pendentesHoje = computed(() => ocsHoje.value.filter((o) => o.st === 'p'));
    const proxima = computed(() => { const p = pendentesHoje.value; const c = p.filter((o) => o.hora).sort((a, b) => a.hora.localeCompare(b.hora)); const x = c[0] || p[0]; return x ? { ...x, atrasada: !!x.hora && hm2(x.hora) < agoraMin.value } : null; });
    const proximaTxt = computed(() => { const x = proxima.value; if (!x) return ''; if (x.nota) return (x.hora ? x.hora + ' · ' : '') + x.nota; if (!x.hora) return 'sem horário'; const d = hm2(x.hora) - agoraMin.value; if (d < 0) return 'era às ' + x.hora + ' · há ' + (-d < 60 ? -d + ' min' : Math.floor(-d / 60) + 'h'); return x.hora + ' · daqui a ' + (d < 60 ? d + ' min' : Math.floor(d / 60) + 'h' + (d % 60 ? String(d % 60).padStart(2, '0') : '')); });
    const ehPasseio = (o) => o.a.id === LU.ATIV_PASSEIO;
    async function feitoProxima() { const x = proxima.value; if (!x) return; if (ehPasseio(x)) return botaoPasseio(); await marcar(hoje, x.a.id, x.horaOrig ?? x.hora, 'f'); avisar('✓ ' + x.a.nome + ' · toque nela na linha do tempo para desmarcar'); }
    // toque num item da linha do tempo: marca/desmarca (passeio e compromisso abrem a aba certa)
    async function tocarLinha(x) {
      if (x.o && ehPasseio(x.o)) { sessionStorage.setItem('luaAba', 'hoje'); return emit('ir', 'lua'); }
      if (!x.o) return emit('ir', 'rotina');
      const feito = calc.value.feito(x.o.st);
      await marcar(hoje, x.o.a.id, x.o.horaOrig ?? x.o.hora, feito ? null : 'f');
      avisar(feito ? '↺ ' + x.n + ' desmarcada' : '✓ ' + x.n);
    }
    LU.sincPasseiosRotina(hoje); // passeios da Rotina sempre iguais aos registrados na Lua
    const compromissos = vivo(() => db.aCompromissos.toArray(), []);
    const compsHoje = computed(() => A.itensDoDia(hoje, { hoje, compromissos: compromissos.value, fixas: [], lancs: [], cartoes: [], pedidos: [], viagens: [], cursos: [], disciplinas: [], google: [] }).filter((x) => !x.feito));
    const linha = computed(() => {
      const L = ocsHoje.value.filter((o) => o.hora).map((o) => ({ o, h: o.hora, n: o.a.nome, st: calc.value.feito(o.st) ? 'f' : o.st === 'n' ? 'n' : 'p' }));
      for (const c of compsHoje.value) if (c.hora) L.push({ h: c.hora, n: c.titulo, st: 'c' });
      L.sort((a, b) => a.h.localeCompare(b.h));
      const idx = L.filter((x) => hm2(x.h) <= agoraMin.value).length;
      return { itens: L, agora: 30 + (idx - 0.5) * 76, largura: 60 + L.length * 76 };
    });
    const tlRef = ref(null); const setTl = (el) => { if (el && el !== tlRef.value) { tlRef.value = el; el.scrollLeft = Math.max(0, linha.value.agora - el.clientWidth / 2); } };
    watch(() => linha.value.agora, (x) => nextTick(() => { if (tlRef.value) tlRef.value.scrollLeft = Math.max(0, x - tlRef.value.clientWidth / 2); }), { immediate: true });
    // ---------- anel do dia ----------
    const rotina = computed(() => { const d = calc.value?.dia(hoje); if (d?.viagem) return { pct: 0, txt: 'dia de viagem', vazio: true }; if (d?.antes) { const t = ocsHoje.value, f = t.filter((o) => calc.value.feito(o.st)).length; return t.length ? { pct: Math.round(f / t.length * 100), txt: `${f} de ${t.length} hoje` } : { pct: 0, txt: 'sem atividades', vazio: true }; } return d && d.t ? { pct: Math.round(d.f / d.t * 100), txt: `${d.f} de ${d.t} hoje` } : { pct: 0, txt: 'sem atividades', vazio: true }; });
    // ---------- frase do dia ----------
    const pulo = ref(0);
    const frase = computed(() => fraseDoDia(hoje, pulo.value));
    const arte = computed(() => ARTE[per.value]), paleta = computed(() => PALETA[per.value]);
    // ---------- água ----------
    const litros = computed(() => calc.value?.litros(hoje) || 0);
    const meta = computed(() => calc.value?.cfgEm(hoje).meta || 3);
    const garrafa = computed(() => cfg.value?.recipientes?.[0]);
    const ritmo = computed(() => {
      if (!cfg.value || !calc.value) return '';
      const regs = agua.value.filter((x) => x.data === hoje && !x.excluido).sort((a, b) => (b.hora || '').localeCompare(a.hora || ''));
      const r = ritmoAgua({ total: litros.value, meta: meta.value, acorda: cfg.value.acorda || '06:00', dorme: cfg.value.dorme || '22:00', agoraMin: agoraMin.value, ultimaHora: regs[0]?.hora ?? null, ml: garrafa.value?.ml || 500 });
      return r.estado === 'meta' ? 'meta batida ✓' : r.estado === 'acima' ? 'acima do ritmo' : r.estado === 'abaixo' ? 'abaixo do ritmo' : r.estado === 'ritmo' ? 'no ritmo · próxima ' + r.proxima : '';
    });
    async function addGarrafa() { if (!garrafa.value) return; await beber(garrafa.value.ml); avisar(`+${garrafa.value.ml} ml (${garrafa.value.nome})`); }
    // ---------- Lua ----------
    const luaRegs = vivo(() => db.luaReg.toArray(), []), luaPlanos = vivo(() => db.luaPlanos.toArray(), []), luaVets = vivo(() => db.luaVets.toArray(), []), luaCfg = vivo(() => LU.lerCfg(), LU.CFG_PADRAO), luaPerfil = vivo(() => LU.lerPerfil(), {});
    const lua = computed(() => { const D = LU.criarLua({ regs: luaRegs.value, planos: luaPlanos.value, vets: luaVets.value, perfil: luaPerfil.value || {}, cfg: luaCfg.value }); const p = luaPerfil.value || {}; const prox = (luaCfg.value.passeios.horarios || []).find((h) => hm2(h) > agoraMin.value); return { n: D.passHoje.length, meta: luaCfg.value.passeios.meta, alerta: D.alertas[0]?.txt || '', nome: p.nome || 'Lua', prox }; });
    const seg = ref(Date.now()); const ts = setInterval(() => { seg.value = Date.now(); }, 1000); onUnmounted(() => clearInterval(ts));
    const passeioTxt = computed(() => { if (!passeio.value) return ''; const s = Math.max(0, Math.floor((seg.value - new Date(passeio.value.inicio)) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; });
    function botaoPasseio() { if (passeio.value) { pedirFim.value = true; sessionStorage.setItem('luaAba', 'hoje'); emit('ir', 'lua'); } else { iniciarPasseio(); avisar('🐾 Passeio começou'); } }
    // ---------- frequência (semana e mês) ----------
    const nivel = (p) => (p >= 90 ? 'h4' : p >= 70 ? 'h3' : p >= 50 ? 'h2' : 'h1');
    const pctDia = (s) => { const c = calc.value; if (!c) return null; const d = c.dia(s, s === hoje); if (d.viagem) return { v: true }; if (d.antes || !d.t) return null; return { p: Math.round(d.f / d.t * 100) }; };
    const freq = computed(() => {
      const c = calc.value; if (!c) return null;
      let seq = 0; for (let i = 1; i < 400; i++) { const r = pctDia(somaDias(hoje, -i)); if (!r || r.v) { if (r?.v) continue; break; } if (r.p >= 80) seq++; else break; }
      const rh = pctDia(hoje); if (rh && !rh.v && rh.p >= 80) seq++;
      const segD = segundaDe(hoje), LET = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
      const semana = LET.map((l, i) => { const s = somaDias(segD, i), r = s > hoje ? null : pctDia(s); return { l, s, hoje: s === hoje, fut: s > hoje, p: r && !r.v ? r.p : null, cls: s === hoje ? 'andamento' : s > hoje ? 'fut' : r?.v ? 'viagem' : r ? nivel(r.p) : 'vazio' }; });
      const ini = hoje.slice(0, 8) + '01', vazios = pd(ini).getDay(), nDias = new Date(+hoje.slice(0, 4), +hoje.slice(5, 7), 0).getDate();
      const mes = Array.from({ length: nDias }, (_, i) => { const s = hoje.slice(0, 8) + String(i + 1).padStart(2, '0'), r = s > hoje ? null : pctDia(s); return { d: i + 1, s, p: r && !r.v ? r.p : null, cls: s === hoje ? 'andamento' : s > hoje ? 'fut' : r?.v ? 'viagem' : r ? nivel(r.p) : 'vazio' }; });
      return { seq, semana, mes, vazios, mesNome: pd(ini).toLocaleDateString('pt-BR', { month: 'long' }) };
    });
    const fqPag = ref(0), fqRef = ref(null); const setFq = (el) => { fqRef.value = el; };
    const fqRolou = (e) => { fqPag.value = Math.round(e.target.scrollLeft / e.target.clientWidth); };
    const fqIr = (n) => { fqPag.value = n; fqRef.value?.scrollTo({ left: n * fqRef.value.clientWidth, behavior: 'smooth' }); };
    const irDia = (s) => { sessionStorage.setItem('rotinaAba', 'semana'); sessionStorage.setItem('rotinaDia', s); emit('ir', 'rotina'); };
    // ---------- Casa (tarefas de hoje) ----------
    const casaHoje = computed(() => ocsHoje.value.filter((o) => o.t).map((o) => ({ o, f: calc.value.feito(o.st), n: o.a.nome, q: o.atrasada ? 'venceu há ' + o.atrasada + (o.atrasada === 1 ? ' dia' : ' dias') : (calc.value.feito(o.st) ? 'feito' : o.hora || 'hoje'), venc: !!o.atrasada && !calc.value.feito(o.st) })).sort((a, b) => a.f - b.f));
    const casaTodos = ref(false);
    async function marcarCasa(it) { await marcar(hoje, it.o.a.id, it.o.horaOrig ?? it.o.hora, it.f ? null : 'f'); }
    // ---------- sono ----------
    const noites = vivo(() => db.sSono.toArray(), []), cochilos = vivo(() => db.sCochilos.toArray(), []), metaSono = vivo(() => S.lerMeta(), S.META_PADRAO);
    const sono = computed(() => S.analisar(noites.value, cochilos.value, metaSono.value, hoje));
    const sonoSemana = computed(() => { const L = []; for (let i = 6; i >= 0; i--) { const s = somaDias(hoje, -i); const n = noites.value.find((x) => !x.excluido && x.levantou && x.data === s); L.push(n ? Math.min(100, S.minutosEntre(n.deitou, n.levantou) / (metaSono.value || 480) * 100) : 4); } return L; });
    // ---------- widgets personalizáveis (ordem, tamanho, mostrar) ----------
    const WIDGETS = [['turno', 'Depois da Queda · Turno de hoje', 'G'], ['agora', 'Agora + linha do tempo', 'G'], ['frase', 'Frase do dia', 'P'], ['anel', 'Anel do dia', 'P'], ['agua', 'Água', 'P'], ['lua', 'Lua', 'P'], ['freq', 'Frequência da rotina', 'G'], ['casa', 'Casa', 'G'], ['sono', 'Sono', 'P']];
    const pref = vivo(() => db.meta.get('inicioWidgets'), null);
    const ordem = computed(() => { const o = (pref.value?.ordem || []).filter((k) => WIDGETS.some((w) => w[0] === k)); const novos = WIDGETS.map((w) => w[0]).filter((k) => !o.includes(k)); return [...novos.filter((k) => k === 'turno'), ...o, ...novos.filter((k) => k !== 'turno')]; }); // o Turno do jogo entra no topo mesmo com ordem salva
    const tamanho = (k) => pref.value?.tam?.[k] || WIDGETS.find((w) => w[0] === k)[2];
    // v2 (04/12): o Anel do dia fica escondido por padrão (o anel de Moral do Turno faz o papel); quem religar em Personalizar mantém
    const ocultos = computed(() => new Set([...(pref.value?.ocultos || []), ...(pref.value?.v2 ? [] : ['anel'])]));
    const visiveis = computed(() => ordem.value.filter((k) => !ocultos.value.has(k)));
    const pers = reactive({ aberto: false, ordem: [], ocultos: [], tam: {} });
    const abrirPers = () => Object.assign(pers, { aberto: true, ordem: [...ordem.value], ocultos: [...ocultos.value], tam: Object.fromEntries(WIDGETS.map((w) => [w[0], tamanho(w[0])])) });
    const nomeW = (k) => WIDGETS.find((w) => w[0] === k)?.[1] || k;
    function mover(i, d) { const j = i + d; if (j < 0 || j >= pers.ordem.length) return; const o = [...pers.ordem]; [o[i], o[j]] = [o[j], o[i]]; pers.ordem = o; }
    function alternar(k) { pers.ocultos = pers.ocultos.includes(k) ? pers.ocultos.filter((x) => x !== k) : [...pers.ocultos, k]; }
    async function salvarPers() { await db.meta.put({ chave: 'inicioWidgets', v2: true, ordem: [...pers.ordem], ocultos: [...pers.ocultos], tam: { ...pers.tam }, atualizadoEm: new Date().toISOString() }); pers.aberto = false; avisar('Início atualizado'); }
    const padraoPers = () => Object.assign(pers, { ordem: WIDGETS.map((w) => w[0]), ocultos: ['anel'], tam: Object.fromEntries(WIDGETS.map((w) => [w[0], w[2]])) });
    const ico = (k, n = 14) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ''}</svg>`;
    return { calc, ATIV_PASSEIO: LU.ATIV_PASSEIO, tocarLinha, saudacao, dataTxt, per, proxima, proximaTxt, feitoProxima, linha, setTl, rotina, frase, pulo, arte, paleta, litros, meta, ritmo, garrafa, addGarrafa, lua, passeio, passeioTxt, botaoPasseio,
      freq, fqPag, setFq, fqRolou, fqIr, irDia, casaHoje, casaTodos, marcarCasa, sono, sonoSemana, fmtDur: S.fmtDur, visiveis, tamanho, pers, abrirPers, nomeW, mover, alternar, salvarPers, padraoPers, ico, fmtNum };
  },
  template: `
  <section class="ini2">
    <header class="ini2-cab"><div><h2>{{ saudacao }}</h2><p>{{ dataTxt }}</p></div>
      <button class="ini2-pers" aria-label="Personalizar o Início" @click="abrirPers" v-html="ico('cfg', 18)"></button></header>
    <div class="ini2-grade">
      <template v-for="k in visiveis" :key="k">
        <section v-if="k==='turno'" class="w2 turno" :class="'t-' + tamanho(k)"><TurnoJogo :calc="calc" @ir="$emit('ir', $event)"/></section>
        <section v-else-if="k==='agora'" class="w2 agora" :class="'t-' + tamanho(k)">
          <div class="ag-top" v-if="proxima"><div class="cresce"><span class="et" :style="{ color: proxima.atrasada ? '#FF6B6B' : '#FF8A5B' }"><i></i>{{ proxima.atrasada ? 'ATRASADA' : 'A SEGUIR' }}</span><h3>{{ proxima.a.nome }}</h3><p>{{ proximaTxt }}</p></div>
            <button v-if="proxima.a.id === ATIV_PASSEIO" class="feito pas" :class="{ andando: passeio }" :aria-label="passeio ? 'Voltei do passeio' : 'Começar passeio'" @click="feitoProxima">{{ passeio ? '■' : '▶' }}</button>
            <button v-else class="feito" :aria-label="'Marcar ' + proxima.a.nome + ' como feita'" @click="feitoProxima" v-html="ico('check', 26)"></button></div>
          <div class="ag-top" v-else><div><span class="et" style="color:#7FB3FF"><i></i>TUDO EM DIA</span><h3>{{ rotina.vazio ? 'Dia livre' : 'Rotina de hoje concluída ✓' }}</h3></div></div>
          <div v-if="linha.itens.length" class="tl" :ref="setTl"><div class="tl-in" :style="{ width: linha.largura + 'px' }"><div class="tl-l"></div><div class="tl-agora" :style="{ left: linha.agora + 'px' }"><span>agora</span></div>
            <button v-for="(x, i) in linha.itens" :key="i" class="tl-i" :class="x.st" :style="{ left: (30 + i * 76) + 'px' }" :aria-label="x.n + ' às ' + x.h" @click="tocarLinha(x)"><i></i><b>{{ x.h }}</b><small>{{ x.n }}</small></button></div></div>
        </section>
        <section v-else-if="k==='frase'" class="w2 frase" :class="'t-' + tamanho(k)" :style="{ background: paleta.fundo, borderColor: paleta.borda }">
          <span class="et" :style="{ color: paleta.cor }"><i></i>FRASE DO DIA</span><p class="fr">{{ frase.t }}</p><small v-if="frase.a" class="fr-a" :style="{ color: paleta.cor }">— {{ frase.a }}</small>
          <div class="fr-arte" v-html="arte"></div><button class="fr-b" :style="{ color: paleta.cor, borderColor: paleta.borda }" aria-label="Outra frase" @click="pulo++">↻</button>
        </section>
        <section v-else-if="k==='anel'" class="w2 anel" :class="'t-' + tamanho(k)" role="button" tabindex="0" @click="$emit('ir','rotina')">
          <svg viewBox="0 0 120 120" class="an" aria-hidden="true"><circle cx="60" cy="60" r="48" stroke="rgba(255,255,255,.08)" stroke-width="14" fill="none"/><circle cx="60" cy="60" r="48" stroke="#7FB3FF" stroke-width="14" fill="none" stroke-linecap="round" :stroke-dasharray="(rotina.pct / 100 * 302).toFixed(0) + ' 302'" transform="rotate(-90 60 60)"/></svg>
          <div class="an-c"><small>HOJE</small><b class="an-n">{{ rotina.vazio ? '–' : rotina.pct + '%' }}</b><em class="an-s">{{ rotina.txt }}</em></div>
        </section>
        <section v-else-if="k==='agua'" class="w2 agua" :class="'t-' + tamanho(k)">
          <span class="et" style="color:#4FD1E0" v-html="ico('agua') + ' ÁGUA'"></span><b class="big">{{ fmtNum(litros) }}<small> L</small></b><span class="sub">de {{ fmtNum(meta) }} L{{ ritmo ? ' · ' + ritmo : '' }}</span>
          <div class="bar"><i :style="{ width: Math.min(100, litros / meta * 100) + '%', background: '#4FD1E0' }"></i></div>
          <button v-if="garrafa" class="acao" style="background:#4FD1E0;color:#062A30" @click="addGarrafa"><span v-html="ico('mais', 15)"></span>{{ garrafa.nome }}</button>
        </section>
        <section v-else-if="k==='lua'" class="w2 lua" :class="'t-' + tamanho(k)">
          <span class="et" style="color:#B58CFF"><span v-html="ico('lua')"></span> {{ lua.nome.toUpperCase() }}</span><b class="big">{{ lua.n }}<small> /{{ lua.meta }}</small></b>
          <span class="sub">{{ passeio ? 'passeio em andamento · ' + passeioTxt : lua.alerta || (lua.n >= lua.meta ? 'passeios do dia feitos ✓' : lua.prox ? 'próximo às ' + lua.prox : 'passeios hoje') }}</span>
          <div class="pz2"><i v-for="n in lua.meta" :key="n" :class="{ on: n <= lua.n, meio: passeio && n === lua.n + 1 }"></i></div>
          <button class="acao" :style="passeio ? 'background:#FF8A5B;color:#2A1206' : 'background:#B58CFF;color:#1C0E33'" @click="botaoPasseio">{{ passeio ? '■ Voltei do passeio' : '▶ Começar passeio' }}</button>
        </section>
        <section v-else-if="k==='freq' && freq" class="w2 freq" :class="'t-' + tamanho(k)">
          <div class="fq-esq"><span class="et" style="color:#7FB3FF" v-html="ico('fogo') + ' SEQUÊNCIA'"></span><b class="fq-n">{{ freq.seq }}<small> {{ freq.seq === 1 ? 'dia' : 'dias' }}</small></b><span class="sub">dias acima de 80%</span>
            <div class="fq-hoje"><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="10" stroke="rgba(255,255,255,.12)" stroke-width="4" fill="none"/><circle cx="13" cy="13" r="10" stroke="#7FB3FF" stroke-width="4" fill="none" :stroke-dasharray="(rotina.pct / 100 * 63).toFixed(0) + ' 63'" transform="rotate(-90 13 13)" stroke-linecap="round"/></svg><b>{{ rotina.txt }}</b></div></div>
          <div class="fq-dir"><div class="fq-tab"><button :class="{ on: fqPag===0 }" @click="fqIr(0)">Semana</button><button :class="{ on: fqPag===1 }" @click="fqIr(1)">{{ freq.mesNome }}</button></div>
            <div class="fq-rolo" :ref="setFq" @scroll.passive="fqRolou">
              <div class="fq-p"><div class="sem"><button v-for="d in freq.semana" :key="d.s" class="sd" :disabled="d.fut" @click="irDia(d.s)"><b>{{ d.p != null && !d.hoje ? d.p + '%' : '' }}</b><i :class="d.cls" :style="d.hoje ? { '--p': rotina.pct } : null"></i><small :class="{ hj: d.hoje }">{{ d.l }}</small></button></div></div>
              <div class="fq-p"><div class="mes-cab"><span v-for="(l, i) in ['D','S','T','Q','Q','S','S']" :key="i">{{ l }}</span></div><div class="mes"><i v-for="n in freq.vazios" :key="'v' + n" class="vz"></i><button v-for="d in freq.mes" :key="d.s" :class="d.cls" :disabled="d.cls==='fut'" :title="d.d + (d.p != null ? ' · ' + d.p + '%' : '')" @click="irDia(d.s)"></button></div></div>
            </div>
            <div class="fq-dots"><i :class="{ on: fqPag===0 }"></i><i :class="{ on: fqPag===1 }"></i><span>arraste ↔</span></div></div>
        </section>
        <section v-else-if="k==='casa'" class="w2 casa" :class="'t-' + tamanho(k)">
          <div class="cs-top"><span class="et" style="color:#F5C542" v-html="ico('casa') + ' CASA · HOJE'"></span><span class="sub">{{ casaHoje.filter((c) => c.f).length }} de {{ casaHoje.length }}</span></div>
          <p v-if="!casaHoje.length" class="sub">Nenhuma tarefa da Casa hoje ✓</p>
          <button v-for="c in casaHoje.slice(0, casaTodos ? 99 : 6)" :key="c.o.id" class="ck" :class="{ ok: c.f }" @click="marcarCasa(c)"><span class="cb">{{ c.f ? '✓' : '' }}</span><span class="ct">{{ c.n }}<small :class="{ venc: c.venc }">{{ c.q }}</small></span></button>
          <button v-if="casaHoje.length > 6" class="cs-mais" @click="casaTodos = !casaTodos">{{ casaTodos ? 'Mostrar menos' : '+ ' + (casaHoje.length - 6) + ' tarefas' }}</button>
        </section>
        <section v-else-if="k==='sono'" class="w2 sono" :class="'t-' + tamanho(k)" role="button" tabindex="0" @click="$emit('ir','saude')">
          <span class="et" style="color:#9AA8FF" v-html="ico('sono') + ' SONO'"></span>
          <template v-if="sono.aberta"><b class="big">💤</b><span class="sub">dormindo desde {{ sono.aberta.deitou.slice(11, 16) }}</span></template>
          <template v-else><b class="big">{{ sono.ultima ? fmtDur(sono.ultima.dur) : '—' }}</b><span class="sub">{{ sono.ultima ? 'última noite' : 'registre sua noite' }}</span></template>
          <div class="sn"><i v-for="(h, i) in sonoSemana" :key="i" :style="{ height: h + '%' }"></i></div><span class="sub">média {{ fmtDur(sono.media7) }}</span>
        </section>
      </template>
    </div>
    <Modal v-if="pers.aberto" titulo="Personalizar o Início" @fechar="pers.aberto=false">
      <p class="dica">Ligue ou desligue, mude a ordem com as setas e escolha o tamanho: P (quadrado), M (largura toda, baixo) ou G (largo).</p>
      <div v-for="(k, i) in pers.ordem" :key="k" class="pers-item pers2" :class="{ off: pers.ocultos.includes(k) }">
        <label class="caixa-linha cresce"><input type="checkbox" :checked="!pers.ocultos.includes(k)" @change="alternar(k)"> {{ nomeW(k) }}</label>
        <span class="tam"><button v-for="t in ['P','M','G']" :key="t" :class="{ on: pers.tam[k]===t }" @click="pers.tam[k]=t">{{ t }}</button></span>
        <button class="btn mini" :disabled="i===0" :aria-label="'Subir ' + nomeW(k)" @click="mover(i, -1)">↑</button><button class="btn mini" :disabled="i===pers.ordem.length-1" :aria-label="'Descer ' + nomeW(k)" @click="mover(i, 1)">↓</button>
      </div>
      <div class="acoes"><button class="btn" @click="padraoPers">Restaurar padrão</button><span class="espaco"></span><button class="btn" @click="pers.aberto=false">Cancelar</button><button class="btn primario" @click="salvarPers">Salvar</button></div>
    </Modal>
  </section>`
};
