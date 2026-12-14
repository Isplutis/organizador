// FICHA DO SOBREVIVENTE: score da semana (moral), radar de equilíbrio por pilar, semana em números e o cartão "Meu sonho".
// Pilares = as 6 áreas do jogo: Disciplina, Corpo (Vigor), Mente (Foco), Lar (Engenho), Laços (Laço), Finanças (Comércio).
// Nota de um pilar na semana (0 a 10) = parte do que estava previsto naquela área que foi cumprido (Rotina + Chamados do rádio;
// em Finanças também conta cada dia com lançamento).
import { CATS_CONQ } from './conquistas.js';
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { Modal, avisar } from '../ui.js';
import { jogoVivo } from './jogo-servico.js';
import { tituloNivel, AREAS, MORAL } from './config.js';
import { areaDe } from './fontes.js';
import { somaDias, segundaDe } from '../servicos/rotina-servico.js';
import { metasVivas } from '../servicos/metas-vivas.js';
import { imagensVivas, ImagemPicker } from '../servicos/imagens-servico.js';
const ARTE_CAT = { 'Constância': ['#F2A24A', 'img/jogo/vale.webp'], Jornada: ['#C9B48A', 'img/jogo/mapa-vale.webp'], 'Rádio': ['#B49BE0', 'img/jogo/vale-borrado.webp'], Mente: ['#8C9EF0', 'img/jogo/vale-borrado.webp'], Corpo: ['#6FB3C8', 'img/jogo/vale.webp'], 'Laços': ['#E2B6C4', 'img/jogo/vale.webp'], 'Finanças': ['#8FC27A', 'img/jogo/vale-borrado.webp'] };

const PILARES = [['disciplina', 'Disciplina'], ['vigor', 'Corpo'], ['foco', 'Mente'], ['engenho', 'Lar'], ['laco', 'Laços'], ['comercio', 'Finanças']];
const virg = (n, d = 1) => (n == null ? '–' : n.toFixed(d).replace('.', ','));

export default {
  components: { Modal, ImagemPicker },
  emits: ['ir'],
  setup() {
    const { estado: E, jogo, hoje, chamados, registros, radios, calc, conquistas } = jogoVivo();
    const lancDatas = vivo(async () => (await db.fLanc.toArray()).filter((l) => !l.excluido).map((l) => l.data), []);
    const sessoes = vivo(() => db.sessoes.toArray(), []);
    const seg = segundaDe(hoje), segAnt = somaDias(seg, -7);
    // previsto/cumprido por área num intervalo de dias
    function notas(ini, fim) {
      const c = calc.value; if (!c) return null;
      const r = Object.fromEntries(PILARES.map(([k]) => [k, { t: 0, f: 0 }]));
      const regs = registros.value.filter((x) => !x.excluido && x.tipo === 'chamado');
      for (let d = ini; d <= fim; d = somaDias(d, 1)) {
        const dia = c.dia(d, d === hoje); if (dia?.viagem || dia?.antes) continue;
        for (const o of c.ocorrencias(d)) { if (o.a.agua) continue; const st = c.status(o, d), a = r[areaDe(o)]; if (!a || st === 'j') continue; a.t++; if (c.feito(st)) a.f++; }
        for (const id of radios.value[d]?.ids || []) { const ch = chamados.value.find((x) => x.id === id); const a = ch && r[ch.area]; if (!a) continue; a.t++; if (regs.some((x) => x.chamadoId === id && x.data === d)) a.f++; }
        if (d < hoje || lancDatas.value.includes(d)) { r.comercio.t++; if (lancDatas.value.includes(d)) r.comercio.f++; }
      }
      return r;
    }
    const semana = computed(() => notas(seg, hoje));
    const anterior = computed(() => notas(segAnt, somaDias(seg, -1)));
    const pilares = computed(() => PILARES.map(([k, n]) => {
      const a = semana.value?.[k], b = anterior.value?.[k];
      const v = a?.t ? a.f / a.t * 10 : null, ant = b?.t ? b.f / b.t * 10 : null;
      return { k, n, v, ant, cor: AREAS[k].cor, dif: v != null && ant != null ? v - ant : null };
    }));
    const comDados = computed(() => pilares.value.filter((p) => p.v != null));
    const maiorEvol = computed(() => [...comDados.value].filter((p) => p.dif != null && p.dif > 0).sort((a, b) => b.dif - a.dif)[0] || null);
    const focar = computed(() => [...comDados.value].sort((a, b) => a.v - b.v)[0] || null);
    // radar (SVG 300 × 250, centro 150,122, raio 90)
    const pt = (i, r) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [150 + r * Math.cos(a), 122 + r * Math.sin(a)]; };
    const poli = (f) => PILARES.map((_, i) => pt(i, f(i)).map((x) => x.toFixed(1)).join(',')).join(' ');
    const radar = computed(() => ({
      aneis: [0.25, 0.5, 0.75, 1].map((q) => poli(() => 90 * q)),
      eixos: PILARES.map((_, i) => pt(i, 90)),
      forma: poli((i) => 9 * (pilares.value[i].v ?? 0)),
      antes: poli((i) => 9 * (pilares.value[i].ant ?? 0)), temAntes: pilares.value.some((p) => p.ant != null),
      pontos: pilares.value.map((p, i) => ({ xy: pt(i, 9 * (p.v ?? 0)), cor: p.cor, sem: p.v == null })),
      rotulos: pilares.value.map((p, i) => ({ xy: pt(i, 110), t: p.n }))
    }));
    // score da semana = moral da semana / 10; comparação com a média da semana passada
    const hist = computed(() => (E.value?.historico || []).filter((h) => h.moral != null && !h.descanso && !h.viagem));
    const moralAnt = computed(() => { const h = hist.value.filter((x) => x.data >= segAnt && x.data < seg); return h.length ? h.reduce((a, x) => a + x.moral, 0) / h.length : null; });
    const score = computed(() => (E.value?.moralSemana != null ? E.value.moralSemana / 10 : null));
    const difScore = computed(() => (score.value != null && moralAnt.value != null ? score.value - moralAnt.value / 10 : null));
    const faixa = computed(() => { const m = E.value?.moralSemana; return m == null ? null : m >= MORAL.firme ? ['Firme', '#8FC27A'] : m >= MORAL.abalada ? ['Abalada', '#F2C14A'] : ['Crítica', '#E8695C']; });
    // semana em números
    const numeros = computed(() => {
      const sem = hist.value.filter((h) => h.data >= seg), s = semana.value;
      const tot = s ? Object.values(s).reduce((a, x) => ({ t: a.t + x.t, f: a.f + x.f }), { t: 0, f: 0 }) : { t: 0, f: 0 };
      const min = sessoes.value.filter((x) => !x.excluido && x.data >= seg && x.data <= hoje).reduce((a, x) => a + (x.minutos || 0), 0);
      const hm = min >= 60 ? Math.floor(min / 60) + 'h' + (min % 60 ? String(min % 60).padStart(2, '0') : '') : min + ' min';
      return [
        [tot.t ? Math.round(tot.f / tot.t * 100) + '%' : '–', 'do previsto cumprido'],
        [registros.value.filter((r) => !r.excluido && r.tipo === 'chamado' && r.data >= seg).length, 'Chamados cumpridos'],
        [hm, 'de estudo'],
        [(E.value?.historico || []).filter((h) => h.data >= seg).reduce((a, h) => a + (h.xp || 0), 0), 'XP ganho'],
        [sem.filter((h) => !h.aberto && h.moral >= MORAL.firme).length, 'dias firmes'],
        [E.value ? 'Nível ' + E.value.nivel.nivel : '–', E.value ? tituloNivel(E.value.nivel.nivel) + ' · ' + E.value.nivel.xpNoNivel + ' / ' + E.value.nivel.xpProx + ' XP' : '']
      ];
    });
    // v2.20.0: moral de cada dia da semana (barrinhas do score)
    const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
    const diasSem = computed(() => LETRAS.map((l, i) => { const d = somaDias(seg, i), h = (E.value?.historico || []).find((x) => x.data === d);
      const v = h && h.moral != null && !h.descanso && !h.viagem ? h.moral / 10 : null; return { l, d, v, hoje: d === hoje, txt: v == null ? (h?.viagem ? '✈' : h?.descanso ? 'desc.' : '–') : virg(v), alt: v == null ? 0 : Math.round(v * 8), firme: v != null && v * 10 >= MORAL.firme }; }));
    const melhorDia = computed(() => { const c = diasSem.value.filter((x) => x.v != null); if (!c.length) return ''; const m = c.reduce((a, x) => (x.v > a.v ? x : a)); return ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'][diasSem.value.indexOf(m)] + ' (' + m.txt + ')'; });
    // o que muda a semana: até 3 avisos tirados dos atributos
    const avisos = computed(() => {
      const out = [], s = semana.value, f = focar.value;
      if (f && s?.[f.k]) { const a = s[f.k], falta = Math.max(0, Math.ceil(0.6 * a.t - a.f)); out.push({ cor: '#E8948A', t: f.n + ' está em ' + virg(f.v), s: a.f + ' de ' + a.t + ' feitos' + (falta ? '. Mais ' + falta + ' levam ' + f.n + ' a 6,0.' : '.') }); }
      const caiu = [...comDados.value].filter((p) => p.dif != null && p.dif < 0 && p.k !== f?.k).sort((a, b) => a.dif - b.dif)[0];
      if (caiu) out.push({ cor: '#F2C14A', t: caiu.n + ' caiu ' + virg(-caiu.dif), s: 'Era ' + virg(caiu.ant) + ' na semana passada.' });
      if (maiorEvol.value) out.push({ cor: '#8FC27A', t: maiorEvol.value.n + ' subiu ' + virg(maiorEvol.value.dif), s: 'O seu melhor avanço da semana.' });
      return out;
    });
    // histórico: 8 semanas ou 6 meses (score = moral média; atributos = notas do período)
    const histAba = ref(sessionStorage.getItem('fcHist') || 'sem');
    const irHist = (k) => { histAba.value = k; sessionStorage.setItem('fcHist', k); };
    const ultimoDia = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
    const historico = computed(() => {
      const per = [];
      if (histAba.value === 'sem') for (let i = 7; i >= 0; i--) { const ini = somaDias(seg, -7 * i); per.push({ ini, fim: i ? somaDias(ini, 6) : hoje, l: ini.slice(8, 10) + '/' + ini.slice(5, 7) }); }
      else { const d = new Date(hoje + 'T12:00'); for (let i = 5; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1), ym = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); per.push({ ini: ym + '-01', fim: i ? ultimoDia(ym) : hoje, l: x.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') }); } }
      const ini0 = jogo.value?.inicio || '';
      const col = per.map((p) => { const hs = hist.value.filter((h) => h.data >= p.ini && h.data <= p.fim); const v = hs.length ? hs.reduce((a, h) => a + h.moral, 0) / hs.length / 10 : null; return { ...p, v, txt: v == null ? '–' : virg(v), alt: v == null ? 2 : Math.max(2, Math.round(v * 8)), firme: v != null && v * 10 >= MORAL.firme }; });
      const ns = per.map((p) => (p.fim < ini0 ? null : notas(p.ini > ini0 ? p.ini : ini0, p.fim)));
      // v2.20.1: cada quadradinho mostra a nota e tem a cor da faixa (fraco, médio, firme), como o score
      const faixaCor = (v) => (v == null ? '' : v < 4 ? 'f' : v < 7 ? 'm' : 'b');
      const mapa = PILARES.map(([k, n]) => { const vs = ns.map((x) => { const a = x?.[k]; return a?.t ? a.f / a.t * 10 : null; }), ok = vs.filter((v) => v != null);
        const med = ok.length ? ok.reduce((a, v) => a + v, 0) / ok.length : null;
        return { n, cor: AREAS[k].cor, cel: vs.map((v) => ({ v, txt: v == null ? '–' : Math.round(v), f: faixaCor(v) })), med: med == null ? '–' : virg(med), fm: faixaCor(med) }; });
      const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
      const cab = col.map((c, i) => (histAba.value === 'sem' ? { t: c.ini.slice(8, 10), m: i === 0 || c.ini.slice(5, 7) !== col[i - 1].ini.slice(5, 7) ? MES[+c.ini.slice(5, 7) - 1] : '' } : { t: c.l, m: '' })); // semanas: dia + mês só quando muda
      return { col, mapa, n: per.length, cab };
    });
    // registro: dias de jornada e recorde de dias firmes seguidos
    const diasJornada = computed(() => (jogo.value?.inicio ? Math.round((new Date(hoje + 'T12:00') - new Date(jogo.value.inicio + 'T12:00')) / 864e5) + 1 : 0));
    const recorde = computed(() => { let r = 0, c = 0; for (const h of [...(E.value?.historico || [])].sort((a, b) => a.data.localeCompare(b.data))) { if (h.viagem || h.descanso || h.aberto) continue; c = h.moral >= MORAL.firme ? c + 1 : 0; r = Math.max(r, c); } return r; });
    // Meu sonho: a meta escolhida (padrão: a de longo prazo mais adiantada)
    const MV = metasVivas();
    const sonhoPref = vivo(() => db.meta.get('fichaSonho'), null);
    const ativas = computed(() => MV.lista.value.filter((m) => !m.excluido && (m.estado !== 'encerrada')));
    const sonho = computed(() => {
      const L = ativas.value; if (!L.length) return null;
      return L.find((m) => m.id === sonhoPref.value?.metaId) || [...L].filter((m) => m.prazo === 'longo').sort((a, b) => (b.pct || 0) - (a.pct || 0))[0] || L[0];
    });
    const fmtSonho = (m) => { const R = m.fonte === 'caixinha'; const f = (v) => (R ? 'R$ ' + fmtNum(Math.round(v)) : fmtNum(v)); return f(m.atual || 0) + ' de ' + f(m.alvo || 0); };
    const trocando = ref(false);
    async function escolher(m) { await db.meta.put({ chave: 'fichaSonho', metaId: m.id, atualizadoEm: new Date().toISOString() }); trocando.value = false; avisar('Sonho atualizado'); }
    // ---------- conquistas ----------
    const imgs = imagensVivas();
    const vendo = ref(''); const cat = ref('Todas'); const trofeu = ref(null); const picker = ref('');
    const nFeitas = computed(() => conquistas.value.filter((k) => k.feita).length);
    const proxima = computed(() => [...conquistas.value].filter((k) => !k.feita).sort((a, b) => b.pct - a.pct)[0] || null);
    const cats = computed(() => [['Todas', conquistas.value.length], ...CATS_CONQ.map((c) => [c, conquistas.value.filter((k) => k.cat === c).length])]);
    const lista = computed(() => conquistas.value.filter((k) => cat.value === 'Todas' || k.cat === cat.value).sort((a, b) => (b.feita - a.feita) || (b.pct - a.pct)));
    const arte = (k) => { const img = imgs.value['trofeu:' + k.id]; const [cor, pad] = ARTE_CAT[k.cat] || ['#F2A24A', 'img/jogo/vale.webp']; return { img: img || pad, cor, propria: !!img }; };
    const fmtD = (d) => (d ? d.split('-').reverse().slice(0, 2).join('/') : '');
    const faltaTxt = (k) => (k.alvo > 1 ? Math.round(k.v) + ' de ' + k.alvo : 'ainda não');
    const imgSonho = computed(() => (sonho.value ? imgs.value['meta:' + sonho.value.id] || '' : ''));
    const ultimas = computed(() => conquistas.value.filter((k) => k.feita).sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 2));
    return { diasSem, melhorDia, avisos, histAba, irHist, historico, diasJornada, recorde, ultimas, vendo, cat, cats, lista, trofeu, picker, arte, fmtD, faltaTxt, nFeitas, proxima, conquistas, imgSonho, E, jogo, pilares, radar, maiorEvol, focar, score, difScore, faixa, numeros, MORAL, tituloNivel, sonho, fmtSonho, ativas, trocando, escolher, virg };
  },
  template: `
  <section class="fc">
    <template v-if="vendo === 'conquistas'">
      <button class="btn-voltar" @click="vendo = ''">‹ Ficha</button>
      <div class="cq-chips"><button v-for="c in cats" :key="c[0]" :class="{ on: cat === c[0] }" @click="cat = c[0]">{{ c[0] }} <small>{{ c[1] }}</small></button></div>
      <div class="cq-grade">
        <button v-for="k in lista" :key="k.id" class="cq-card" :class="{ ok: k.feita }" @click="trofeu = k">
          <span v-if="k.feita" class="cq-img" :style="{ backgroundImage: 'linear-gradient(180deg,rgba(11,13,16,0),rgba(11,13,16,.55)),url(' + arte(k).img + ')' }"><i>🏆</i></span>
          <span v-else class="cq-img cq-bloq">🔒</span>
          <b>{{ k.nome }}</b><small>{{ k.crit }}</small>
          <em v-if="k.feita" class="cq-data">conquistada em {{ fmtD(k.data) }}</em>
          <span v-else class="cq-prog"><span class="tj-bar"><i :style="{ width: Math.round(k.pct * 100) + '%' }"></i></span><small>{{ Math.round(k.pct * 100) }}%</small></span>
        </button>
      </div>
      <p class="dica ajuda">Cada troféu tem uma imagem do jogo. Ao conquistar, toque nele para trocar pela sua.</p>
    </template>
    <p v-else-if="jogo && !jogo.inicio" class="vazio">A ficha começa a contar quando a jornada começa (toque em Refúgio › Começar a jornada).</p>
    <template v-else>
    <header class="fc2-topo"><span>DIA {{ diasJornada }}<template v-if="E"> · {{ E.postoInfo.regiaoNome.toUpperCase() }}, POSTO {{ E.postoInfo.idx + 1 }}</template></span></header>
    <section class="fc2-cx fc2-score">
      <span v-if="faixa" class="fc2-selo" :style="{ color: faixa[1], borderColor: faixa[1] }">{{ faixa[0].toUpperCase() }}</span>
      <span class="tj-et">SCORE DA SEMANA</span>
      <div class="fc2-nota"><b>{{ virg(score) }}</b><span><small>/ 10</small><em v-if="difScore != null" :class="difScore >= 0 ? 'fc-up' : 'fc-down'">{{ difScore >= 0 ? '▲ +' : '▼ ' }}{{ virg(difScore) }} vs semana passada</em><em v-else>sem semana passada para comparar</em></span></div>
      <div class="fc2-dias" role="img" :aria-label="'Moral por dia: ' + diasSem.map((d) => d.l + ' ' + d.txt).join(', ')">
        <span v-for="(d, i) in diasSem" :key="i" :class="{ hoje: d.hoje }"><small>{{ d.txt }}</small><i><b :style="{ height: d.alt + 'px', background: d.firme ? '#8FC27A' : '#F2C14A' }"></b></i><small>{{ d.l }}</small></span>
      </div>
      <p v-if="melhorDia">Melhor dia: {{ melhorDia }}. Firme a partir de {{ virg(MORAL.firme / 10) }}.</p>
      <p v-else>Os dias aparecem aqui quando fecham. Firme a partir de {{ virg(MORAL.firme / 10) }}.</p>
    </section>

    <section class="fc2-sec"><h3>Atributos · 0 a 10</h3>
      <div class="fc2-cx">
        <svg viewBox="0 0 300 250" class="fc-radar" role="img" :aria-label="'Atributos: ' + pilares.map((p) => p.n + ' ' + (p.v == null ? 'sem dados' : virg(p.v))).join(', ')">
          <polygon v-for="(a, i) in radar.aneis" :key="'a' + i" :points="a" fill="none" stroke="rgba(236,230,220,.10)"/>
          <line v-for="(e, i) in radar.eixos" :key="'e' + i" x1="150" y1="122" :x2="e[0]" :y2="e[1]" stroke="rgba(236,230,220,.10)"/>
          <polygon v-if="radar.temAntes" :points="radar.antes" fill="none" stroke="rgba(236,230,220,.5)" stroke-width="1.5" stroke-dasharray="4 4"/>
          <polygon :points="radar.forma" fill="rgba(242,162,74,.18)" stroke="#F2A24A" stroke-width="2"/>
          <circle v-for="(p, i) in radar.pontos" :key="'p' + i" :cx="p.xy[0]" :cy="p.xy[1]" r="4" :fill="p.sem ? 'transparent' : p.cor"/>
          <text v-for="(r, i) in radar.rotulos" :key="'r' + i" :x="r.xy[0]" :y="r.xy[1] + 4" text-anchor="middle" font-size="11" fill="#B3AA9C">{{ r.t }}</text>
        </svg>
        <div class="fc2-attrs">
          <span v-for="p in pilares" :key="p.k" :class="{ foco: focar && focar.k === p.k }"><i :style="{ background: p.cor }"></i><b>{{ p.n }}</b><em>{{ p.v == null ? '–' : virg(p.v) }}</em><small v-if="p.dif != null" :class="p.dif >= 0 ? 'fc-up' : 'fc-down'">{{ p.dif >= 0 ? '▲' : '▼' }}{{ virg(Math.abs(p.dif)) }}</small></span>
        </div>
        <p class="fc2-leg"><i></i> linha tracejada = semana passada</p>
      </div>
    </section>

    <section v-if="avisos.length" class="fc2-sec"><h3>O que muda a semana</h3>
      <div class="fc2-cx fc2-lista"><div v-for="(a, i) in avisos" :key="i" class="fc2-av"><i :style="{ background: a.cor }"></i><span><b>{{ a.t }}</b><small>{{ a.s }}</small></span></div></div>
    </section>

    <section class="fc2-sec"><h3>Histórico</h3>
      <div class="ap-abas" role="tablist"><button role="tab" :class="{ on: histAba === 'sem' }" :aria-selected="histAba === 'sem'" @click="irHist('sem')">8 semanas</button><button role="tab" :class="{ on: histAba === 'mes' }" :aria-selected="histAba === 'mes'" @click="irHist('mes')">6 meses</button></div>
      <div class="fc2-cx fc2-hist">
        <span class="tj-et">{{ histAba === 'sem' ? 'SCORE DAS ÚLTIMAS 8 SEMANAS' : 'SCORE MÉDIO POR MÊS' }}</span>
        <div class="fc2-cols"><span v-for="(c, i) in historico.col" :key="i"><small>{{ c.txt }}</small><b :style="{ height: c.alt + 'px', background: i === historico.n - 1 ? '#F2A24A' : c.v == null ? 'rgba(236,230,220,.1)' : c.firme ? '#8FC27A' : 'rgba(242,193,74,.6)' }"></b><small>{{ c.l }}</small></span></div>
        <span class="tj-et">ATRIBUTOS POR {{ histAba === 'sem' ? 'SEMANA' : 'MÊS' }}</span>
        <div class="fc2-mapa" role="table" :aria-label="'Notas dos atributos por ' + (histAba === 'sem' ? 'semana' : 'mês')">
          <div role="row" class="cab" :style="{ gridTemplateColumns: '64px repeat(' + historico.n + ', minmax(0, 1fr)) 34px' }"><span></span><small v-for="(l, i) in historico.cab" :key="i" role="columnheader" :class="{ atual: i === historico.n - 1 }"><i>{{ l.m }}</i>{{ l.t }}</small><small role="columnheader">média</small></div>
          <div v-for="m in historico.mapa" :key="m.n" role="row" :style="{ gridTemplateColumns: '64px repeat(' + historico.n + ', minmax(0, 1fr)) 34px' }"><b role="rowheader"><i :style="{ background: m.cor }"></i>{{ m.n }}</b><span v-for="(x, i) in m.cel" :key="i" role="cell" :class="['q-' + (x.f || 'x'), { atual: i === historico.n - 1 }]">{{ x.txt }}</span><em role="cell" :class="'q-' + (m.fm || 'x')">{{ m.med }}</em></div>
        </div>
        <div class="fc2-leg2"><span class="q-f">0–3</span> fraco <span class="q-m">4–6</span> médio <span class="q-b">7–10</span> firme <span class="q-x">–</span> sem dados</div>
        <small class="fc2-nota-p">Cada número é a nota do pilar {{ histAba === 'sem' ? 'naquela semana' : 'naquele mês' }}, de 0 a 10. Uma linha que fica vermelha ou amarela por várias {{ histAba === 'sem' ? 'semanas' : 'meses' }} é o pilar que você vem deixando de lado. A coluna da direita é a média.</small>
      </div>
    </section>

    <section class="fc2-sec"><h3>Registro do sobrevivente</h3>
      <div class="fc2-cx fc2-reg">
        <div class="fc2-niv"><b>{{ E ? 'Nível ' + E.nivel.nivel + ' · ' + tituloNivel(E.nivel.nivel) : '–' }}</b><small v-if="E">{{ E.nivel.xpNoNivel }} / {{ E.nivel.xpProx }} XP</small></div>
        <span class="tj-bar"><i :style="{ width: E ? Math.min(100, E.nivel.xpNoNivel / E.nivel.xpProx * 100) + '%' : '0%' }"></i></span>
        <div class="fc2-nums">
          <span><b>{{ diasJornada }}</b><small>dias de jornada</small></span>
          <span><b>{{ recorde }}</b><small>recorde de dias firmes seguidos</small></span>
          <span v-for="(x, i) in numeros.slice(0, 5)" :key="i"><b>{{ x[0] }}</b><small>{{ x[1] }} na semana</small></span>
        </div>
      </div>
    </section>

    <section class="fc2-sec"><h3 class="fc2-h-l">Conquistas · {{ nFeitas }} de {{ conquistas.length }} <button class="fc-link" @click="vendo = 'conquistas'">ver todas ›</button></h3>
      <div class="fc2-cx fc2-conq">
        <button v-if="proxima" class="fc2-prox" @click="trofeu = proxima"><span><b>Próxima: {{ proxima.nome }}</b><small>{{ faltaTxt(proxima) }}</small></span><small>{{ proxima.crit }}</small><span class="tj-bar"><i :style="{ width: Math.round(proxima.pct * 100) + '%' }"></i></span></button>
        <div class="fc2-ult"><button v-for="k in ultimas" :key="k.id" @click="trofeu = k"><b>🏆 {{ k.nome }}</b><small>{{ fmtD(k.data) }}</small></button><button class="fc2-misterio" @click="vendo = 'conquistas'"><b>?</b><small>a descobrir</small></button></div>
      </div>
    </section>
    <section v-if="sonho" class="fc-sonho" :style="imgSonho ? { backgroundImage: 'linear-gradient(180deg, rgba(11, 13, 16, .05), rgba(11, 13, 16, .88)), url(' + imgSonho + ')' } : null">
      <div class="fc-sonho-in"><span class="tj-et" style="color:#5BC0BE">MEU SONHO · {{ sonho.prazo === 'longo' ? 'JURAMENTO' : sonho.prazo === 'medio' ? 'CONTRATO' : 'ENCOMENDA' }}</span>
        <b class="fc-sonho-n">{{ sonho.nome }}</b>
        <div class="fc-sonho-bar"><span><i :style="{ width: Math.min(100, sonho.pct || 0) + '%' }"></i></span><b>{{ Math.round(sonho.pct || 0) }}%</b></div>
        <small>{{ fmtSonho(sonho) }}{{ sonho.restamDias ? ' · faltam ' + sonho.restamDias + ' dias' : '' }} · <button class="fc-link" @click="trocando = true">trocar o sonho</button></small>
        <button class="fc-link fc-foto" @click="picker = 'meta:' + sonho.id">{{ imgSonho ? 'trocar a foto' : '+ colocar uma foto do seu sonho' }}</button></div>
    </section>
    <section v-else class="fc2-cx fc2-sonho0"><span class="tj-et">MEU SONHO</span><small>Crie uma meta em Metas para ela virar o seu cartão "Meu sonho".</small></section>
    </template>
    <Modal v-if="trofeu" :titulo="trofeu.nome" @fechar="trofeu = null">
      <div class="cq-det" :class="{ bloq: !trofeu.feita }" :style="trofeu.feita ? { backgroundImage: 'linear-gradient(180deg,rgba(11,13,16,0) 40%,rgba(11,13,16,.85)),url(' + arte(trofeu).img + ')' } : null">
        <span class="cq-selo">{{ trofeu.feita ? '🏆 CONQUISTADA EM ' + fmtD(trofeu.data) : '🔒 ' + faltaTxt(trofeu) }}</span></div>
      <span class="tj-et">{{ trofeu.cat.toUpperCase() }}</span>
      <p class="cq-lore">"{{ trofeu.lore }}"</p>
      <p class="dica">Critério: {{ trofeu.crit }} · recompensa: +{{ trofeu.xp }} XP</p>
      <div class="acoes"><button v-if="trofeu.feita" class="btn" @click="picker = 'trofeu:' + trofeu.id">{{ arte(trofeu).propria ? 'Trocar a imagem' : 'Usar uma foto minha' }}</button><span class="espaco"></span><button class="btn" @click="trofeu = null">Fechar</button></div>
    </Modal>
    <ImagemPicker v-if="picker" :chave="picker" :tem-imagem="!!(picker.startsWith('trofeu:') ? (trofeu && arte(trofeu).propria) : imgSonho)" @fechar="picker = ''"/>
    <Modal v-if="trocando" titulo="Qual é o seu sonho?" @fechar="trocando = false">
      <button v-for="m in ativas" :key="m.id" class="chl-item chl-txt" style="width:100%" @click="escolher(m)"><b>{{ m.nome }}</b><span>{{ Math.round(m.pct || 0) }}% · {{ fmtSonho(m) }}</span></button>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="trocando = false">Cancelar</button></div>
    </Modal>
  </section>`
};
