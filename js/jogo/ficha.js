// FICHA DO SOBREVIVENTE: score da semana (moral), radar de equilíbrio por pilar, semana em números e o cartão "Meu sonho".
// Pilares = as 6 áreas do jogo: Disciplina, Corpo (Vigor), Mente (Foco), Lar (Engenho), Laços (Laço), Finanças (Comércio).
// Nota de um pilar na semana (0 a 10) = parte do que estava previsto naquela área que foi cumprido (Rotina + Chamados do rádio;
// em Finanças também conta cada dia com lançamento).
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { Modal, avisar } from '../ui.js';
import { jogoVivo } from './jogo-servico.js';
import { AREAS, MORAL } from './config.js';
import { areaDe } from './fontes.js';
import { somaDias, segundaDe } from '../servicos/rotina-servico.js';
import { metasVivas } from '../servicos/metas-vivas.js';

const PILARES = [['disciplina', 'Disciplina'], ['vigor', 'Corpo'], ['foco', 'Mente'], ['engenho', 'Lar'], ['laco', 'Laços'], ['comercio', 'Finanças']];
const virg = (n, d = 1) => (n == null ? '–' : n.toFixed(d).replace('.', ','));

export default {
  components: { Modal },
  emits: ['ir'],
  setup() {
    const { estado: E, jogo, hoje, chamados, registros, radios, calc } = jogoVivo();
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
        for (const o of c.ocorrencias(d)) { if (o.a.agua) continue; const st = c.status(o, d), a = r[areaDe(o)]; if (!a) continue; a.t++; if (c.feito(st)) a.f++; }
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
      pontos: pilares.value.map((p, i) => ({ xy: pt(i, 9 * (p.v ?? 0)), cor: p.cor, sem: p.v == null })),
      rotulos: pilares.value.map((p, i) => ({ xy: pt(i, 110), t: p.n + ' ' + (p.v == null ? '–' : virg(p.v)) }))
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
        [E.value ? 'Nível ' + E.value.nivel.nivel : '–', E.value ? E.value.nivel.xpNoNivel + ' / ' + E.value.nivel.xpProx + ' XP' : '']
      ];
    });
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
    return { E, jogo, pilares, radar, maiorEvol, focar, score, difScore, faixa, numeros, sonho, fmtSonho, ativas, trocando, escolher, virg };
  },
  template: `
  <section class="fc">
    <p v-if="jogo && !jogo.inicio" class="vazio">A ficha começa a contar quando a jornada começa (toque em Refúgio › Começar a jornada).</p>
    <template v-else>
    <section class="fc-score">
      <div class="fc-anel" role="img" :aria-label="'Score da semana ' + virg(score)">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" stroke="rgba(236,230,220,.12)" stroke-width="9" fill="none"/><circle cx="50" cy="50" r="42" :stroke="faixa ? faixa[1] : '#F2A24A'" stroke-width="9" fill="none" stroke-linecap="round" :stroke-dasharray="((score || 0) / 10 * 264).toFixed(0) + ' 264'" transform="rotate(-90 50 50)"/></svg>
        <b>{{ virg(score) }}</b></div>
      <div class="fc-sc-t"><span class="tj-et">SCORE DA SEMANA</span>
        <b v-if="faixa">Moral {{ faixa[0] }}<template v-if="E"> · {{ E.postoInfo.regiaoNome }}, posto {{ E.postoInfo.idx + 1 }}</template></b><b v-else>Sem dias fechados ainda</b>
        <span v-if="difScore != null" :class="difScore >= 0 ? 'fc-up' : 'fc-down'">{{ difScore >= 0 ? '+' : '' }}{{ virg(difScore) }} em relação à semana passada</span>
        <small>A moral da semana, de 0 a 10.</small></div>
    </section>
    <section class="fc-card">
      <div class="fc-cab"><span class="tj-et">EQUILÍBRIO DA SEMANA</span><small>0 a 10</small></div>
      <svg viewBox="0 0 300 250" class="fc-radar" role="img" :aria-label="'Equilíbrio por pilar: ' + pilares.map((p) => p.n + ' ' + (p.v == null ? 'sem dados' : virg(p.v))).join(', ')">
        <polygon v-for="(a, i) in radar.aneis" :key="'a' + i" :points="a" fill="none" stroke="rgba(236,230,220,.10)"/>
        <line v-for="(e, i) in radar.eixos" :key="'e' + i" x1="150" y1="122" :x2="e[0]" :y2="e[1]" stroke="rgba(236,230,220,.10)"/>
        <polygon :points="radar.forma" fill="rgba(242,162,74,.18)" stroke="#F2A24A" stroke-width="2"/>
        <circle v-for="(p, i) in radar.pontos" :key="'p' + i" :cx="p.xy[0]" :cy="p.xy[1]" r="4" :fill="p.sem ? 'transparent' : p.cor"/>
        <text v-for="(r, i) in radar.rotulos" :key="'r' + i" :x="r.xy[0]" :y="r.xy[1] + 4" text-anchor="middle" font-size="11" fill="#B3AA9C">{{ r.t }}</text>
      </svg>
      <div class="fc-dest">
        <span class="fc-bom" v-if="maiorEvol">▲ Maior evolução: <b>{{ maiorEvol.n }}</b></span><span class="fc-bom" v-else>▲ Nenhum pilar subiu ainda</span>
        <span class="fc-foco" v-if="focar">● Pilar a focar: <b>{{ focar.n }}</b></span>
      </div>
    </section>
    <section class="fc-sec"><span class="tj-et">SEMANA EM NÚMEROS</span>
      <div class="fc-nums"><div v-for="(x, i) in numeros" :key="i"><b>{{ x[0] }}</b><small>{{ x[1] }}</small></div></div></section>
    <section v-if="sonho" class="fc-sonho">
      <div class="fc-sonho-in"><span class="tj-et" style="color:#5BC0BE">MEU SONHO · {{ sonho.prazo === 'longo' ? 'JURAMENTO' : sonho.prazo === 'medio' ? 'CONTRATO' : 'ENCOMENDA' }}</span>
        <b class="fc-sonho-n">{{ sonho.nome }}</b>
        <div class="fc-sonho-bar"><span><i :style="{ width: Math.min(100, sonho.pct || 0) + '%' }"></i></span><b>{{ Math.round(sonho.pct || 0) }}%</b></div>
        <small>{{ fmtSonho(sonho) }}{{ sonho.restamDias ? ' · faltam ' + sonho.restamDias + ' dias' : '' }} · <button class="fc-link" @click="trocando = true">trocar o sonho</button></small>
        <small class="fc-obs">A foto do seu sonho chega na próxima fase (imagens personalizadas).</small></div>
    </section>
    <p v-else class="vazio">Crie uma meta em Mais › Metas para ela virar o seu cartão "Meu sonho".</p>
    </template>
    <Modal v-if="trocando" titulo="Qual é o seu sonho?" @fechar="trocando = false">
      <button v-for="m in ativas" :key="m.id" class="chl-item chl-txt" style="width:100%" @click="escolher(m)"><b>{{ m.nome }}</b><span>{{ Math.round(m.pct || 0) }}% · {{ fmtSonho(m) }}</span></button>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="trocando = false">Cancelar</button></div>
    </Modal>
  </section>`
};
