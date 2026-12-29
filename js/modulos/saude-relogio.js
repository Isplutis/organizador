// Saúde (v2.48.0): Atividade, Sono, Consciência Plena, Nutrição e Informações Vitais. Os números do Galaxy Watch são digitados
// à noite (dá para corrigir qualquer dia) e o estresse vem do print. O dia e o período escolhidos valem para todas as abas.
import { ref, reactive, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { lerNumero } from '../db.js';
import { Modal, avisar, confirmar } from '../ui.js';
import * as S from '../servicos/saude-servico.js';
import * as SN from '../servicos/sono-servico.js';
import * as R from '../servicos/rotina-servico.js';
import * as G from '../servicos/relogio-servico.js';
import { lerEstresse } from '../servicos/estresse-leitor.js';
import { Graf, CORES, NIVEIS, diasAte } from './graf-saude.js';
import Agua from './agua.js';

const { hm } = G;
const fn = (v, c = 0) => (v == null ? '–' : v.toLocaleString('pt-BR', { maximumFractionDigits: c }));
const dd = (s) => s.slice(8) + '/' + s.slice(5, 7);
const media = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const hora = (h) => { const m = Math.round(h * 60); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const nivelDe = (v) => (v < 25 ? 0 : v < 50 ? 1 : v < 75 ? 2 : 3);

// ---------- peças ----------
const Cartao = {
  components: { Graf }, props: { titulo: String, campo: [String, Function], g: Object, leg: Array, largo: Boolean, sub: String }, inheritAttrs: false,
  setup(p) {
    const sv = inject('sv');
    const texto = computed(() => {
      if (p.sub) return p.sub;
      const vals = (ds) => ds.map((d) => (typeof p.campo === 'function' ? p.campo(sv.D.value[d] || {}) : sv.D.value[d]?.[p.campo])).filter((v) => v != null);
      const a = media(vals(sv.dias.value)), b = media(vals(diasAte(R.somaDias(sv.dia.value, -sv.per.value), sv.per.value)));
      if (a == null) return 'sem registros no período';
      const x = b ? Math.round((a - b) / b * 100) : null;
      return 'média ' + p.g.f(a) + (x == null ? '' : x === 0 ? ' · igual ao período anterior' : ` · ${x > 0 ? '+' : '−'}${Math.abs(x)}% sobre o período anterior`);
    });
    return { sv, texto };
  },
  template: `<section class="f3-card" :class="{ 'rl-largo': largo }"><div class="rl-cab"><h3>{{ titulo }}</h3><small>{{ texto }}</small></div>
    <Graf v-bind="g" :titulo="titulo + ': ' + texto" :D="sv.D.value" :dias="sv.dias.value" :dia="sv.dia.value" @dia="sv.ir"></Graf>
    <div v-if="leg" class="rl-leg"><span v-for="[c, t] in leg" :key="t"><i :style="{ background: c }"></i>{{ t }}</span></div></section>`
};
const Regua = {
  props: { k: String, v: Number },
  setup(p) {
    const f = G.FAIXAS[p.k], n = f.length - 1;
    const pos = computed(() => { if (p.v == null) return null; let i = 0; while (i < n - 1 && p.v >= f[i + 1][0]) i++; return (i + Math.max(0, Math.min(1, (p.v - f[i][0]) / (f[i + 1][0] - f[i][0])))) / n * 100; });
    return { f: f.slice(0, -1), pos };
  },
  template: `<div><div class="rl-regua"><i v-for="r in f" :key="r[1]" :style="{ background: r[2] }"></i><b v-if="pos != null" :style="{ left: pos + '%' }"></b></div>
    <div class="rl-leg"><span v-for="r in f" :key="r[1]"><i :style="{ background: r[2] }"></i>{{ r[1] }} {{ r[0] }}+</span></div></div>`
};
const Aneis = {
  props: { l: Array },
  setup: (p) => ({ aneis: computed(() => p.l.map(([v, m, c], i) => { const r = 52 - i * 15, C = 2 * Math.PI * r; return { r, c, d: C * Math.min(1, (v || 0) / m) + ' ' + C }; })) }),
  template: `<svg viewBox="0 0 120 120" class="rl-aneis" aria-hidden="true"><template v-for="a in aneis" :key="a.r"><circle cx="60" cy="60" :r="a.r" fill="none" stroke="#302a25" stroke-width="11"/><circle cx="60" cy="60" :r="a.r" fill="none" :stroke="a.c" stroke-width="11" :stroke-dasharray="a.d" transform="rotate(-90 60 60)"/></template></svg>`
};
const legFaixa = (k) => G.FAIXAS[k].slice(0, -1).map((r) => [r[2], r[1]]);
const gPassos = (sv, H) => ({ tipo: 'barras', series: [['passos', (d) => (d.passos >= sv.M.value.passos ? CORES[1] : '#8a7f70')]], f: fn, meta: sv.M.value.passos, H });
const gScore = (H) => ({ tipo: 'linha', series: [['score', '#ffd98a']], f: fn, min: 30, max: 100, faixas: 'score', H });

// ---------- Hoje: resumo do dia ----------
export const SaudeResumo = {
  components: { Cartao },
  setup() {
    const sv = inject('sv'), x = computed(() => sv.D.value[sv.dia.value] || {}), M = sv.M;
    const falta = computed(() => [['passos', 'atividade'], ['score', 'sono'], ['est', 'estresse'], ['antiox', 'antioxidante'], ['ages', 'AGEs']].filter(([k]) => x.value[k] == null));
    const cards = computed(() => {
      const v = x.value, e = v.est, mx = e && Math.max(...e.pct), cont = (k) => S.CONTADORES[k].meta;
      return [
        ['ativ', 'Passos', fn(v.passos), `meta ${fn(M.value.passos)}${v.ativo != null ? ' · ' + hm(v.ativo) + ' ativos' : ''}`],
        ['sono', 'Pontuação do sono', fn(v.score), v.real != null ? (v.score != null ? G.faixa('score', v.score)[1] + ' · ' : '') + hm(v.real) + ' de sono' : v.score != null ? G.faixa('score', v.score)[1] : 'sem registro'],
        ['mente', 'Estresse', e ? NIVEIS[e.pct.indexOf(mx)] : '–', e ? mx + '% do tempo' : 'sem print neste dia'],
        ['nutri', 'Água', fn(v.agua || 0, 1) + ' L', `meta ${fn(M.value.agua, 1)} L${S.CONTADORES.fruta.off ? '' : ` · ${v.fruta || 0} de ${cont('fruta')} frutas`}`],
        ['vit', 'Antioxidante', fn(v.antiox), G.faixa('antiox', v.antiox)?.[1] || 'sem registro'],
        ['vit', 'Índice AGEs', fn(v.ages), G.faixa('ages', v.ages)?.[1] || 'sem registro']];
    });
    return { sv, falta, cards, gP: computed(() => gPassos(sv)), gS: gScore() };
  },
  template: `<div class="rl-g">
    <section class="f3-card rl-largo"><h3>{{ falta.length ? 'Falta registrar: ' + falta.map((q) => q[1]).join(', ') : 'Dia completo ✓' }}</h3>
      <div v-if="falta.length" class="rl-fila"><button v-if="falta.some((q) => q[0] !== 'est')" class="btn" @click="sv.registrar('tudo')">Preencher os números</button><button v-if="falta.some((q) => q[0] === 'est')" class="btn" @click="sv.irAba('mente')">Anexar print do estresse</button></div></section>
    <div class="rl-largo rl-cards"><button v-for="c in cards" :key="c[1]" class="sd-num" @click="sv.irAba(c[0])"><small>{{ c[1] }}</small><b class="rl-n">{{ c[2] }}</b><small>{{ c[3] }}</small></button></div>
    <Cartao titulo="Passos" campo="passos" :g="gP"></Cartao><Cartao titulo="Pontuação do sono" campo="score" :g="gS"></Cartao></div>`
};

// ---------- Atividade ----------
export const SaudeAtividade = {
  components: { Cartao, Aneis },
  setup() {
    const sv = inject('sv'), x = computed(() => sv.D.value[sv.dia.value] || {}), M = sv.M;
    const tem = computed(() => G.CAMPOS.ativ[1].some(([c]) => x.value[c] != null));
    const linhas = computed(() => [['Passos', fn(x.value.passos), fn(M.value.passos), CORES[1]], ['Tempo ativo', hm(x.value.ativo), hm(M.value.ativo), '#4FD1E0'], ['Calorias da atividade', fn(x.value.cal), fn(M.value.cal) + ' kcal', CORES[3]]]);
    const aneis = computed(() => [[x.value.passos, M.value.passos, CORES[1]], [x.value.ativo, M.value.ativo, '#4FD1E0'], [x.value.cal, M.value.cal, CORES[3]]]);
    const g = computed(() => ({ passos: gPassos(sv, 270), ativo: { tipo: 'barras', series: [['ativo', '#4FD1E0']], f: hm, meta: M.value.ativo } }));
    const gd = { tipo: 'linha', series: [['dist', '#A99BF2']], f: (v) => fn(v, 1) }, gc = { tipo: 'barras', series: [[(d) => (d.total != null ? d.total - (d.cal || 0) : 0), '#6f6253'], ['cal', CORES[3]]], f: fn };
    return { sv, x, tem, linhas, aneis, g, gd, gc, fn, leg1: [[CORES[1], 'bateu a meta'], ['#8a7f70', 'abaixo'], ['#ffd98a', 'meta']], leg2: [[CORES[3], 'da atividade'], ['#6f6253', 'do corpo em repouso (total menos atividade)']] };
  },
  template: `<div class="rl-g">
    <section class="f3-card"><div class="rl-cab"><h3>Atividade do dia</h3><button class="btn" @click="sv.metas()">Metas</button></div>
      <template v-if="tem"><div class="rl-anel"><Aneis :l="aneis"></Aneis><div class="rl-nums um"><div v-for="l in linhas" :key="l[0]"><small>{{ l[0] }}</small><span><b class="rl-n" :style="{ color: l[3] }">{{ l[1] }}</b> <small>de {{ l[2] }}</small></span></div></div></div>
        <div class="rl-nums"><div><small>Total de calorias gastas</small><b class="rl-n">{{ fn(x.total) }} kcal</b></div><div><small>Distância na atividade</small><b class="rl-n">{{ fn(x.dist, 2) }} km</b></div></div></template>
      <p v-else>Nenhum número neste dia.</p>
      <button class="btn" @click="sv.registrar('ativ')">{{ tem ? 'Editar este dia' : 'Registrar' }}</button></section>
    <Cartao titulo="Passos" campo="passos" :g="g.passos" :leg="leg1"></Cartao><Cartao titulo="Tempo ativo" campo="ativo" :g="g.ativo"></Cartao>
    <Cartao titulo="Distância (km)" campo="dist" :g="gd"></Cartao><Cartao titulo="Calorias gastas" campo="total" :g="gc" :leg="leg2" largo></Cartao></div>`
};

// ---------- Sono ----------
const FASES = [['prof', 'Profundo', '#6A72E8'], ['leve', 'Leve', '#4AA8F0'], ['rem', 'REM', '#4FD1E0'], ['acord', 'Acordado', '#F0803C']];
export const SaudeSono = {
  components: { Cartao, Regua },
  setup() {
    const sv = inject('sv'), x = computed(() => sv.D.value[sv.dia.value] || {}), f = computed(() => G.faixa('score', x.value.score));
    const tem = computed(() => G.CAMPOS.sono[1].some(([c]) => x.value[c] != null));
    const fases = computed(() => FASES.map(([k, t, c]) => [t, k === 'leve' ? G.leve(x.value) : x.value[k], c]));
    const nums = computed(() => [['Tempo real de sono', x.value.real, '#ECE6DC'], ...fases.value, ['Latência do sono', x.value.lat, '#ffd98a']]);
    const semFase = (d) => (d.real != null && d.prof == null ? d.real : 0); // noite antiga ou sem as fases digitadas
    const gf = computed(() => ({ tipo: 'barras', series: [[semFase, '#6f6253'], ['prof', FASES[0][2]], [(d) => G.leve(d) || 0, FASES[1][2]], [(d) => (d.prof != null ? d.rem : 0), FASES[2][2]], ['acord', FASES[3][2]]], f: (v) => fn(v / 60, 1) + 'h', meta: sv.M.value.sono, H: 250, rot: (d) => hm(d.real) }));
    const min = (v) => fn(v) + ' min';
    return { sv, x, f, tem, fases, nums, gf, hm, fn, gs: gScore(300), gl: { tipo: 'linha', series: [['lat', '#A99BF2']], f: min }, ga: { tipo: 'barras', series: [['acord', FASES[3][2]]], f: min },
      legS: legFaixa('score'), legF: computed(() => [...FASES.map((q) => [q[2], q[1]]), ['#6f6253', 'sem as fases'], ['#ffd98a', 'meta de ' + hm(sv.M.value.sono)]]) };
  },
  template: `<div class="rl-g">
    <section class="f3-card"><h3>Noite que terminou neste dia</h3>
      <p v-if="!tem">Nenhuma noite neste dia.</p>
      <template v-else-if="x.antigo"><b class="rl-n rl-gr">{{ hm(x.real) }}</b><small>Registro antigo: só tem a duração, de quando deitou até levantar. O registro original não muda.</small></template>
      <template v-else><div v-if="x.score != null"><b class="rl-n rl-gr" :style="{ color: f[2] }">{{ fn(x.score) }}</b> <b>{{ f[1] }}</b></div><Regua v-if="x.score != null" k="score" :v="x.score"></Regua>
        <div v-if="x.prof != null" class="rl-comp" aria-hidden="true"><i v-for="p in fases" :key="p[0]" :style="{ background: p[2], flex: p[1] || 0 }"></i></div>
        <div class="rl-nums"><div v-for="n in nums" :key="n[0]"><small>{{ n[0] }}</small><b class="rl-n" :style="{ color: n[2] }">{{ hm(n[1]) }}</b></div></div></template>
      <button class="btn" @click="sv.registrar('sono')">{{ !tem ? 'Registrar' : x.antigo ? 'Completar' : 'Editar esta noite' }}</button></section>
    <Cartao titulo="Pontuação do sono" campo="score" :g="gs" :leg="legS"></Cartao><Cartao titulo="Fases de cada noite" campo="real" :g="{ ...gf, f: gf.f }" :leg="legF" largo></Cartao>
    <Cartao titulo="Latência do sono" campo="lat" :g="gl"></Cartao><Cartao titulo="Tempo acordado" campo="acord" :g="ga"></Cartao></div>`
};

// ---------- Consciência Plena: estresse ----------
export const SaudeMente = {
  components: { Cartao, Graf, Modal },
  setup() {
    const sv = inject('sv'), e = computed(() => sv.D.value[sv.dia.value]?.est || null), pontos = computed(() => G.pontosDe(e.value));
    const arq = ref(null), erro = ref(''), lendo = ref(false), sobre = ref(false), conf = ref(null);
    async function arquivo(f) {
      if (!f || lendo.value) return; erro.value = ''; lendo.value = true; const u = URL.createObjectURL(f);
      try {
        const i = new Image(); i.src = u; await i.decode();
        const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
        const r = lerEstresse(g.getImageData(0, 0, c.width, c.height));
        if (r.erro) erro.value = r.erro; else conf.value = { ...r, pct: r.pct.map(String), dia: sv.dia.value, erro: '' };
      } catch { erro.value = 'Não consegui abrir esta imagem.'; }
      URL.revokeObjectURL(u); lendo.value = false; if (arq.value) arq.value.value = '';
    }
    async function salvar() {
      const c = conf.value, p = c.pct.map((t) => G.lerValor(t)), s = p.reduce((a, b) => a + b, 0);
      if (!(s >= 97 && s <= 103)) { c.erro = 'As porcentagens precisam somar cerca de 100.'; conf.value = { ...c }; return; }
      await G.salvarEstresse(c.dia, { pct: p.map(Math.round), pontos: c.pontos, pico: c.pico }); conf.value = null; avisar('Estresse de ' + dd(c.dia) + ' salvo');
    }
    async function remover() { const d = sv.dia.value; if (await confirmar({ titulo: 'Remover estresse', texto: `Apagar a leitura de ${dd(d)}?`, ok: 'Remover', perigo: true })) await G.excluirEstresse(d); }
    const calor = computed(() => diasAte(sv.dia.value, 14).reverse().map((d) => {
      const h = Array.from({ length: 24 }, () => []); for (const p of G.pontosDe(sv.D.value[d]?.est)) h[Math.floor(p.h)].push(p.v);
      return { d, h: h.map((l, i) => { const m = media(l); return m == null ? { i } : { i, cor: CORES[nivelDe(m)], t: `${dd(d)} ${i}h: ${NIVEIS[nivelDe(m)]}` }; }) };
    }));
    const gn = { tipo: 'barras', series: [0, 1, 2, 3].map((i) => [(d) => d.est?.pct[i], CORES[i]]), f: (v) => fn(v) + '%', max: 100, rot: false, H: 220 };
    return { sv, e, pontos, arq, erro, lendo, sobre, conf, arquivo, salvar, remover, calor, gn, NIVEIS, CORES, dd, hora, leg: NIVEIS.map((n, i) => [CORES[i], n]) };
  },
  template: `<div class="rl-g">
    <section class="f3-card rl-largo"><div class="rl-cab"><h3>Linha do tempo do estresse</h3><small v-if="e">pico às {{ hora(e.pico) }}</small></div>
      <Graf v-if="e" tipo="curva" titulo="Linha do tempo do estresse" :pontos="pontos" :H="230"></Graf><p v-else>Nenhum print em {{ dd(sv.dia.value) }}.</p></section>
    <section v-if="e" class="f3-card"><h3>Tempo em cada nível</h3><div v-for="(v, i) in e.pct" :key="i" class="rl-pc"><small>{{ NIVEIS[i] }}</small><span><i :style="{ background: CORES[i], width: v + '%' }"></i></span><b class="rl-n">{{ v }}%</b></div><button class="fc-link" @click="remover">remover esta leitura</button></section>
    <section class="f3-card" :class="{ 'rl-largo': !e }"><div class="rl-solta" :class="{ on: sobre }" @dragover.prevent="sobre = true" @dragleave="sobre = false" @drop.prevent="sobre = false; arquivo($event.dataTransfer.files[0])">
      <h3>{{ e ? 'Trocar o print de ' : 'Anexe o print de ' }}{{ dd(sv.dia.value) }}</h3><p>No Samsung Health, abra Estresse e role até o gráfico e as quatro barras aparecerem inteiros.</p>
      <button class="btn primario" :disabled="lendo" @click="arq.click()">{{ lendo ? 'Lendo…' : 'Escolher print' }}</button><input ref="arq" type="file" accept="image/*" hidden @change="arquivo($event.target.files[0])">
      <p v-if="erro" class="rl-erro" role="alert">{{ erro }}</p><small>A imagem é lida neste aparelho e não é guardada. Só os valores ficam.</small></div></section>
    <section class="f3-card rl-largo"><div class="rl-cab"><h3>Estresse por hora, 14 dias</h3><small>toque numa data para abrir</small></div>
      <div class="rl-calor"><div v-for="l in calor" :key="l.d"><button :class="{ sel: l.d === sv.dia.value }" @click="sv.ir(l.d)">{{ dd(l.d) }}</button><i v-for="c in l.h" :key="c.i" :style="c.cor ? { background: c.cor } : null" :data-tip="c.t"></i></div>
        <div aria-hidden="true"><span></span><span v-for="h in 24" :key="h">{{ (h - 1) % 6 ? '' : (h - 1) + 'h' }}</span></div></div>
      <div class="rl-leg"><span v-for="[c, t] in leg" :key="t"><i :style="{ background: c }"></i>{{ t }}</span></div></section>
    <Cartao titulo="Níveis por dia" sub="% do tempo em cada nível" :g="gn" largo></Cartao>
    <Modal v-if="conf" titulo="Confira a leitura" @fechar="conf = null"><p class="dica">Compare com o seu print antes de salvar em <b>{{ dd(conf.dia) }}</b>.</p>
      <Graf tipo="curva" titulo="Curva lida do print" :pontos="conf.pontos" :H="200"></Graf><small class="suave">Das {{ hora(conf.pontos[0].h) }} às {{ hora(conf.pontos[conf.pontos.length - 1].h) }} · pico às {{ hora(conf.pico) }}</small>
      <div class="grade-2"><label v-for="(n, i) in NIVEIS" :key="n" class="campo">{{ n }} (%)<input v-model="conf.pct[i]" inputmode="numeric" @input="conf = { ...conf, erro: '' }"></label></div><p v-if="conf.erro" class="rl-erro" role="alert">{{ conf.erro }}</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="conf = null">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div></Modal></div>`
};

// ---------- Nutrição: água, frutas, creatina e suco detox ----------
export const SaudeNutri = {
  components: { Cartao, Agua, Modal },
  setup() {
    const sv = inject('sv'), rot = inject('rot'), x = computed(() => sv.D.value[sv.dia.value] || {}), ehHoje = computed(() => sv.dia.value === sv.hoje.value);
    const conts = computed(() => Object.entries(S.CONTADORES).filter(([, c]) => !c.off).map(([k, c]) => ({ k, ...c, v: x.value[k] || 0 })));
    const quando = () => (ehHoje.value ? ' hoje' : ' em ' + dd(sv.dia.value));
    async function somar(c, d) { const n = await S.somarDia(c.k, d, sv.dia.value); if (d > 0) avisar(n >= c.meta ? (n === c.meta ? '✓ ' + c.n + ': meta do dia batida' : c.ico + ' ' + n + quando()) : c.ico + ' ' + n + ' de ' + c.meta); }
    async function alternar(c) { await S.somarDia(c.k, c.v ? -1 : 1, sv.dia.value); if (!c.v) avisar('✓ ' + c.n + (c.dose && sv.cfg.value.creatinaG ? ' · ' + fn(sv.cfg.value.creatinaG, 1) + ' g' : '') + quando()); }
    const dose = reactive({ aberto: false, g: '' }), fruta = reactive({ aberto: false, n: '' });
    async function salvarDose() { const g = lerNumero(String(dose.g)); if (!(g > 0)) return avisar('Informe a dose em gramas'); await S.salvarCfg({ creatinaG: g }); dose.aberto = false; avisar('Dose salva'); }
    async function salvarFruta() { const n = parseInt(fruta.n, 10); if (!(n >= 1 && n <= 20)) return avisar('De 1 a 20 porções'); await S.salvarMetaFruta(n); fruta.aberto = false; avisar('Meta de frutas: ' + n); }
    // água de um dia que já passou
    const recs = computed(() => rot.cfg.value?.recipientes || []);
    async function beber(ml) { await R.beber(ml, sv.dia.value); avisar(`+${ml} ml em ${dd(sv.dia.value)}`); }
    async function desfazer() { const u = await R.desfazerAgua(sv.dia.value); avisar(u ? `Removido: ${u.ml} ml` : 'Nada para desfazer neste dia'); }
    const g = computed(() => ({ agua: { tipo: 'barras', series: [['agua', '#4AA8F0']], f: (v) => fn(v, 1), meta: sv.M.value.agua }, fruta: { tipo: 'barras', series: [['fruta', CORES[1]]], f: (v) => fn(v, 1), meta: S.CONTADORES.fruta.meta } }));
    const quadros = computed(() => { const l = diasAte(sv.dia.value, 30); return [['creatina', 'Creatina', '#ffd98a'], ['detox', 'Suco detox', CORES[1]]].filter(([k]) => !S.CONTADORES[k].off).map(([k, t, c]) => { const q = l.map((d) => ({ d, on: !!sv.D.value[d]?.[k] })); return { k, t, c, q, n: q.filter((y) => y.on).length }; }); });
    return { sv, x, ehHoje, conts, somar, alternar, dose, fruta, salvarDose, salvarFruta, recs, beber, desfazer, g, quadros, fn, dd };
  },
  template: `<div class="rl-g">
    <div v-if="ehHoje" class="rl-largo"><Agua></Agua></div>
    <section v-else class="f3-card"><h3>Água em {{ dd(sv.dia.value) }}</h3><div><b class="rl-n rl-gr">{{ fn(x.agua || 0, 2) }} L</b> <small>de {{ fn(sv.M.value.agua, 1) }} L</small></div>
      <div class="rl-fila"><button v-for="r in recs" :key="r.id" class="btn" @click="beber(r.ml)">+ {{ r.ml }} ml</button><button class="btn" :disabled="!x.agua" @click="desfazer">↶ Desfazer</button></div><small>Mudar a água de um dia passado também muda a Rotina daquele dia.</small></section>
    <section v-if="conts.length" class="f3-card" :class="{ 'rl-largo': false }"><h3>Do dia</h3>
      <div v-for="c in conts" :key="c.k" class="sd-cont"><span class="sd-cont-n"><b>{{ c.ico }} {{ c.n }}</b><small v-if="c.k === 'fruta'">{{ c.v }} de {{ c.meta }} {{ c.meta === 1 ? 'porção' : c.un }}{{ c.v >= c.meta ? ' ✓' : '' }}<button class="fc-link" @click="fruta.n = c.meta; fruta.aberto = true"> · alterar meta</button></small><small v-else-if="c.dose"><button class="fc-link" @click="dose.g = sv.cfg.value.creatinaG || ''; dose.aberto = true">{{ sv.cfg.value.creatinaG ? fn(sv.cfg.value.creatinaG, 1) + ' g por dia · alterar' : 'definir a dose (g)' }}</button></small><small v-else>1× ao dia</small></span>
        <template v-if="c.k === 'fruta'"><button class="btn-icone" :aria-label="'Desfazer ' + c.n" :disabled="!c.v" @click="somar(c, -1)">↶</button><button class="btn primario" :aria-label="'Somar ' + c.n" @click="somar(c, 1)">+1</button></template>
        <button v-else class="btn" :class="{ primario: !c.v }" :aria-pressed="!!c.v" :aria-label="(c.v ? 'Desmarcar ' : 'Marcar ') + c.n" @click="alternar(c)">{{ c.v ? '✓ feito' : 'Tomei' }}</button></div></section>
    <Cartao v-if="conts.some((c) => c.k === 'fruta')" titulo="Frutas por dia" campo="fruta" :g="g.fruta"></Cartao><Cartao titulo="Água por dia (L)" campo="agua" :g="g.agua" :largo="ehHoje"></Cartao>
    <section v-for="q in quadros" :key="q.k" class="f3-card"><div class="rl-cab"><h3>{{ q.t }}</h3><small>{{ q.n }} em 30 dias</small></div><div class="rl-quad"><i v-for="y in q.q" :key="y.d" :style="y.on ? { background: q.c } : null" :data-tip="dd(y.d) + (y.on ? ': feito' : ': não')"></i></div></section>
    <Modal v-if="fruta.aberto" titulo="Meta de frutas" @fechar="fruta.aberto = false"><label class="campo">Porções por dia <input v-model="fruta.n" inputmode="numeric" @keyup.enter="salvarFruta"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="fruta.aberto = false">Cancelar</button><button class="btn primario" @click="salvarFruta">Salvar</button></div></Modal>
    <Modal v-if="dose.aberto" titulo="Dose de creatina" @fechar="dose.aberto = false"><label class="campo">Gramas por dia <input v-model="dose.g" inputmode="decimal" placeholder="ex.: 5" autofocus></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="dose.aberto = false">Cancelar</button><button class="btn primario" @click="salvarDose">Salvar</button></div></Modal></div>`
};

// ---------- Informações Vitais ----------
export const SaudeVitais = {
  components: { Cartao, Regua },
  setup() {
    const sv = inject('sv');
    const l = computed(() => [['antiox', 'Índice antioxidante', 'De 0 a 100. Quanto mais alto, melhor.', 30, 100], ['ages', 'Índice AGEs', 'Média diária. Quanto mais baixo, melhor.', 300, 460]].map(([k, t, s, min, max]) => {
      const v = sv.D.value[sv.dia.value]?.[k] ?? null; return { k, t, s, v, f: G.faixa(k, v), leg: legFaixa(k), g: { tipo: 'linha', series: [[k, '#ffd98a']], f: fn, min, max, faixas: k, H: 250 } }; }));
    return { sv, l, fn };
  },
  template: `<div class="rl-g"><template v-for="i in l" :key="i.k">
    <section class="f3-card"><h3>{{ i.t }}</h3><template v-if="i.f"><div><b class="rl-n rl-gr" :style="{ color: i.f[2] }">{{ fn(i.v) }}</b> <b>{{ i.f[1] }}</b></div><Regua :k="i.k" :v="i.v"></Regua><small>{{ i.s }}</small></template><p v-else>Nenhum valor neste dia.</p>
      <button class="btn" @click="sv.registrar('vit')">{{ i.f ? 'Editar' : 'Registrar' }}</button></section>
    <Cartao :titulo="i.t + ' no período'" :campo="i.k" :g="i.g" :leg="i.leg"></Cartao></template></div>`
};

// ---------- janelas: registro do dia e metas ----------
export const Registro = {
  components: { Modal }, props: { grupo: String }, emits: ['fechar'],
  setup(p, { emit }) {
    const sv = inject('sv'), dia = sv.dia.value, x = sv.D.value[dia] || {};
    const grupos = (G.CAMPOS[p.grupo] ? [p.grupo] : ['ativ', 'sono', 'vit']).map((k) => G.CAMPOS[k]);
    const t = reactive({}); for (const [, l] of grupos) for (const [c, , u] of l) t[c] = x[c] == null || (x.antigo && c === 'real') ? '' : u === 'm' ? hm(x[c]) : String(x[c]).replace('.', ',');
    const r = computed(() => G.conferir(t));
    const nota = (c) => { const { v, erros } = r.value; if (erros[c]) return erros[c]; if (v[c] == null) return ''; if (G.FAIXAS[c]) return G.faixa(c, v[c])[1]; if (c === 'real' && v.prof != null) return 'Leve: ' + hm(G.leve(v)); return ''; };
    async function salvar() { if (Object.keys(r.value.erros).length) return avisar('Corrija os campos em vermelho'); await G.salvarDia(dia, r.value.v); emit('fechar'); avisar('Dia ' + dd(dia) + ' salvo'); }
    return { grupos, t, r, nota, salvar, dia, dd };
  },
  template: `<Modal :titulo="'Registro de ' + dd(dia)" @fechar="$emit('fechar')"><form class="rl-form" @submit.prevent="salvar"><small class="suave">Tempo: 7h12, 7:12 ou 432. Campo vazio fica sem registro.</small>
    <fieldset v-for="[n, l] in grupos" :key="n"><legend>{{ n }}</legend><label v-for="[c, rot, u] in l" :key="c" class="campo"><span>{{ rot }}</span><input v-model="t[c]" :name="c" :inputmode="u === 'm' ? 'text' : 'decimal'" autocomplete="off" :aria-invalid="!!r.erros[c]"><em :class="{ 'rl-erro': r.erros[c] }">{{ nota(c) }}</em></label></fieldset>
    <div class="acoes"><span class="espaco"></span><button type="button" class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario">Salvar</button></div></form></Modal>`
};
export const Metas = {
  components: { Modal }, emits: ['fechar'],
  setup(_, { emit }) {
    const sv = inject('sv'), M = sv.M.value;
    const l = [['passos', 'Passos', 100], ['ativo', 'Tempo ativo', 5], ['cal', 'Calorias da atividade (kcal)', 10]].map(([k, n, p]) => { const m = media(diasAte(sv.dia.value, 7).map((d) => sv.D.value[d]?.[k]).filter((v) => v != null)); return { k, n, sug: m ? Math.round(m * 1.1 / p) * p : null }; });
    const txt = (k, v) => (k === 'ativo' ? hm(v) : String(v)), t = reactive({ passos: txt('passos', M.passos), ativo: txt('ativo', M.ativo), cal: txt('cal', M.cal), sono: hm(M.sono) });
    const usar = () => { for (const i of l) if (i.sug) t[i.k] = txt(i.k, i.sug); };
    async function salvar() {
      const v = { passos: G.lerValor(t.passos), ativo: G.lerTempo(t.ativo), cal: G.lerValor(t.cal) }, s = G.lerTempo(t.sono);
      if (!(v.passos > 0 && v.ativo > 0 && v.cal > 0)) return avisar('Informe um número maior que zero em cada meta');
      if (!(s >= 240 && s <= 720)) return avisar('Meta de sono entre 4h e 12h');
      await S.salvarCfg({ metasRelogio: v }); if (s !== M.sono) await SN.salvarMeta(s); emit('fechar'); avisar('Metas salvas');
    }
    return { l, t, txt, usar, salvar, temSug: l.some((i) => i.sug) };
  },
  template: `<Modal titulo="Metas diárias" @fechar="$emit('fechar')"><form class="rl-form" @submit.prevent="salvar"><small class="suave">Sugestão: média dos últimos 7 dias mais 10%.</small>
    <fieldset><label v-for="i in l" :key="i.k" class="campo"><span>{{ i.n }}</span><input v-model="t[i.k]" :name="'meta-' + i.k" autocomplete="off"><em>{{ i.sug ? 'sugestão: ' + txt(i.k, i.sug) : 'sem registros ainda' }}</em></label><label class="campo"><span>Sono por noite</span><input v-model="t.sono" name="meta-sono" autocomplete="off"><em></em></label></fieldset>
    <button v-if="temSug" type="button" class="btn" @click="usar">Usar as sugestões</button>
    <div class="acoes"><span class="espaco"></span><button type="button" class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario">Salvar</button></div></form></Modal>`
};
