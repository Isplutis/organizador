// FICHA DO SOBREVIVENTE: score da semana (moral), radar de equilíbrio por pilar, semana em números e o Focos do ano e Foco da semana.
// Pilares = as 6 áreas do jogo: Disciplina, Corpo (Vigor), Mente (Foco), Lar (Engenho), Laços (Laço), Finanças (Comércio).
// Nota de um pilar na semana (0 a 10) = parte do que estava previsto naquela área que foi cumprido (Rotina + Chamados do rádio;
// em Finanças também conta cada dia com lançamento).
import { CATS_CONQ } from './conquistas.js';
import { ref, computed, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { Modal, avisar } from '../ui.js';
import { jogoVivo } from './jogo-servico.js';
import { tituloNivel, AREAS, MORAL } from './config.js';
import { areaDe } from './fontes.js';
import { diasComLanc } from '../servicos/fin-conta.js';
import { somaDias, segundaDe } from '../servicos/rotina-servico.js';
import { metasVivas, focosVivos, salvarFocos } from '../servicos/metas-vivas.js';
import { imagensVivas, ImagemPicker } from '../servicos/imagens-servico.js';
import { passoSemana, PRAZOS, ehJogo, focosDe, focoAtivo, doMes } from '../servicos/pessoal-servico.js';
import Metas from '../modulos/estudos-metas.js';
const ARTE_CAT = { Metas: ['#5BC0BE', 'img/banner/metas.webp'], 'Constância': ['#F2A24A', 'img/cena/refugio-base-entardecer-pc.webp'], Jornada: ['#C9B48A', 'img/jogo/mapa-r1.webp'], 'Rádio': ['#B49BE0', 'img/cena/radio-pc.webp'], Mente: ['#8C9EF0', 'img/banner/pos.webp'], Corpo: ['#6FB3C8', 'img/banner/treino.webp'], 'Laços': ['#E2B6C4', 'img/banner/lavinia.webp'], 'Finanças': ['#8FC27A', 'img/banner/financas.webp'] };

const PILARES = [['disciplina', 'Disciplina'], ['vigor', 'Corpo'], ['foco', 'Mente'], ['engenho', 'Lar'], ['laco', 'Laços'], ['comercio', 'Finanças']];
const virg = (n, d = 1) => (n == null ? '–' : n.toFixed(d).replace('.', ','));

export default {
  components: { Modal, ImagemPicker, Metas },
  props: { aba: String },
  emits: ['ir'],
  setup(props) {
    // v2.32.0: duas abas — Semana (score, atributos, histórico) e Juramentos (metas + troféus)
    const abaF = ref(props.aba || sessionStorage.getItem('fichaAba') || 'sem');
    const irAba = (k) => { abaF.value = k; sessionStorage.setItem('fichaAba', k); };
    const { estado: E, jogo, hoje, chamados, registros, radios, calc, conquistas } = jogoVivo();
    const lancDatas = vivo(async () => diasComLanc(await db.fLanc.toArray(), await db.meta.get('finJogo')), []);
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
    const difScore = computed(() => (score.value != null && moralAnt.value != null ? (Math.round((score.value - moralAnt.value / 10) * 10) || 0) / 10 : null));
    const faixa = computed(() => { const m = E.value?.moralSemana; return m == null ? null : m >= MORAL.firme ? ['Firme', '#8FC27A'] : m >= MORAL.abalada ? ['Abalada', '#F2C14A'] : ['Crítica', '#E8695C']; });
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
    const MV = metasVivas();
    // v2.36.0: Focos do ano (até 5 Pactos escolhidos)
    const focosPref = focosVivos();
    const meusFocos = computed(() => focosDe(focosPref.value, MV.lista.value, MV.hoje));
    const focoIds = computed(() => meusFocos.value.ids);
    const focos = computed(() => meusFocos.value.atuais);
    const pactosOpc = computed(() => MV.lista.value.filter((m) => !m.paiId && !m.grupoId && !ehJogo(m) && focoAtivo(MV.lista.value, m.id, MV.hoje)).sort((a, b) => b.fim.localeCompare(a.fim) || a.nome.localeCompare(b.nome, 'pt-BR')));
    const selFocos = ref([]);
    const abrirFocos = () => { selFocos.value = [...focoIds.value]; trocando.value = true; };
    const marcarFoco = (id) => { const L = selFocos.value; if (L.includes(id)) selFocos.value = L.filter((x) => x !== id); else if (L.length < 5) selFocos.value = [...L, id]; else avisar('São no máximo 5 focos'); };
    async function guardarFocos() { await salvarFocos(selFocos.value); trocando.value = false; avisar('Focos do ano salvos'); }
    const estTag = { ritmo: ['no ritmo', 'ok'], atrasada: ['abaixo', 'atr'], concluida: ['feita', 'feita'], futura: ['ainda não', 'ag'], aguardando: ['aguardando', 'ag'] };
    const fmtSonho = (m) => { const R = m.fonte === 'caixinha' || m.unidade === 'R$'; const f = (v) => (R ? 'R$ ' + fmtNum(Math.round(v)) : fmtNum(Math.round(v * 10) / 10)); return f(m.atual || 0) + ' de ' + f(m.alvo || 0); };
    const trocando = ref(false);
    // ---------- conquistas ----------
    const imgs = imagensVivas();
    const vendo = ref(''); const cat = ref('Todas'); const trofeu = ref(null); const picker = ref('');
    const nFeitas = computed(() => conquistas.value.filter((k) => k.feita).length);
    const proxima = computed(() => [...conquistas.value].filter((k) => !k.feita).sort((a, b) => b.pct - a.pct)[0] || null);
    const cats = computed(() => [['Todas', conquistas.value.length], ...CATS_CONQ.map((c) => [c, conquistas.value.filter((k) => k.cat === c).length])]);
    const lista = computed(() => conquistas.value.filter((k) => cat.value === 'Todas' || k.cat === cat.value).sort((a, b) => (b.feita - a.feita) || (b.pct - a.pct)));
    const arte = (k) => { const img = imgs.value['trofeu:' + k.id] || (k.metaId && imgs.value['meta:' + k.metaId]); const [cor, pad] = ARTE_CAT[k.cat] || ['#F2A24A', 'img/cena/refugio-base-dia-pc.webp']; return { img: img || pad, cor, propria: !!img }; };
    const fmtD = (d) => (d ? d.split('-').reverse().slice(0, 2).join('/') : '');
    const faltaTxt = (k) => (k.alvo > 1 ? Math.round(k.v) + ' de ' + k.alvo : 'ainda não');
    const ultimas = computed(() => conquistas.value.filter((k) => k.feita).sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 2));
    // histórico: só os 2 pilares mais fracos, a não ser que peça os 6
    const todosPil = ref(false);
    const mapaVis = computed(() => { const M = historico.value.mapa; if (todosPil.value) return M; const num = (m) => (m.med === '–' ? 99 : parseFloat(m.med.replace(',', '.'))); return [...M].sort((a, b) => num(a) - num(b)).slice(0, 2); });
    // Foco da semana (v2.36.0): 3 passos, primeiro dos 5 focos do ano (pelo mês de agora), depois as mais atrasadas; escolhidos na segunda e guardados
    const semSalva = vivo(() => db.meta.get('fichaFoco'), 'carregando');
    const fmtP = (m, n) => (m.unidade === 'R$' ? 'R$ ' + fmtNum(Math.round(n)) : fmtNum(n) + (m.unidade ? ' ' + m.unidade : ''));
    function escolherSemana() {
      const atraso = (m) => ((m.esperado || 0) - (m.atual || 0)) / m.alvo;
      // v2.33.0: meta dividida entra pelo mês (não pelo ano, trimestre ou semestre)
      const foco = (m) => focoIds.value.includes(m.paiId || m.grupoId || m.id);
      const L = MV.lista.value.filter((m) => passoSemana(m) && !m.dividida && !ehJogo(m) && !(m.paiId && m.prazo !== 'curto')).sort((a, b) => foco(b) - foco(a) || (b.estado === 'atrasada') - (a.estado === 'atrasada') || atraso(b) - atraso(a) || a.fim.localeCompare(b.fim));
      return L.slice(0, 3).map((m) => ({ t: 'meta', id: m.id, base: m.atual || 0, passo: passoSemana(m) }));
    }
    watch([() => MV.lista.value, semSalva, focosPref], () => {
      const sv = semSalva.value, fs = focoIds.value.join(), novos = MV.lista.value.length ? escolherSemana() : [];
      // refaz na segunda, quando os focos mudam ou quando antes faltavam metas para os 3 passos
      const valido = (it) => { const m = MV.lista.value.find((x) => x.id === it.id); return m && !m.dividida && !m.excluido; }; // meta dividida depois de escolhida: o passo vai para o mês
      if (sv === 'carregando' || !novos.length || (sv?.seg === seg && sv.focos === fs && sv.itens.every(valido) && (sv.itens.length >= 3 || novos.length <= sv.itens.length))) return;
      db.meta.put({ chave: 'fichaFoco', seg, focos: fs, itens: novos, atualizadoEm: new Date().toISOString() });
    });
    const estaSemana = computed(() => {
      const sv = semSalva.value, its = sv && sv !== 'carregando' && sv.seg === seg ? sv.itens : escolherSemana();
      return its.map((it) => {
        if (it.t === 'trofeu') { const k = conquistas.value.find((x) => x.id === it.id); return k && { key: it.id, feito: k.feita, t: k.nome, s: 'Troféu perto · ' + k.crit + ' · ' + faltaTxt(k), pct: Math.round(k.pct * 100), cor: '#B49BE0', trofeu: k }; }
        const m = MV.lista.value.find((x) => x.id === it.id); if (!m) return null;
        const at = m.atual || 0, feito = m.estado === 'concluida' || at >= it.base + it.passo;
        const nf = focoIds.value.indexOf(m.paiId || m.grupoId || m.id) + 1;
        return { key: it.id, feito, t: '+' + fmtP(m, it.passo) + ' · ' + m.nome, s: (nf ? 'Foco ' + nf + ' · ' : '') + PRAZOS[m.prazo].nome.slice(0, -1) + ' · ' + fmtP(m, doMes(m)[0]) + ' de ' + fmtP(m, doMes(m)[1]) + (m.estado === 'atrasada' ? ' · abaixo do ritmo' : ' · no ritmo'), pct: Math.max(0, Math.min(100, Math.round((at - it.base) / it.passo * 100))), cor: m.estado === 'atrasada' ? '#F2C14A' : '#8FC27A' };
      }).filter(Boolean);
    });
    const feitosSemana = computed(() => estaSemana.value.filter((x) => x.feito).length);
    const domTxt = fmtD(somaDias(seg, 6));
    return { PRAZOS, abaF, irAba, todosPil, mapaVis, estaSemana, feitosSemana, domTxt, diasSem, melhorDia, avisos, histAba, irHist, historico, diasJornada, recorde, ultimas, vendo, cat, cats, lista, trofeu, picker, arte, fmtD, faltaTxt, nFeitas, proxima, conquistas, E, jogo, pilares, radar, maiorEvol, focar, score, difScore, faixa,  MORAL, tituloNivel, fmtSonho, trocando, virg, focos, pactosOpc, selFocos, abrirFocos, marcarFoco, guardarFocos, estTag };
  },
  template: `
  <section class="fc">
    <template v-if="vendo === 'conquistas'">
      <button class="btn-voltar" @click="vendo = ''">‹ Ficha</button>
      <div class="cq-chips"><button v-for="c in cats" :key="c[0]" :class="{ on: cat === c[0] }" @click="cat = c[0]">{{ c[0] }} <small>{{ c[1] }}</small></button></div>
      <div class="cq-grade">
        <button v-for="k in lista" :key="k.id" class="cq-card" :class="{ ok: k.feita }" @click="trofeu = k">
          <span v-if="k.feita" class="cq-img" :style="{ backgroundImage: 'linear-gradient(180deg,rgba(15, 13, 12, 0),rgba(15, 13, 12, 0.55)),url(' + arte(k).img + ')' }"><i>🏆</i></span>
          <span v-else class="cq-img cq-bloq">🔒</span>
          <b>{{ k.nome }}</b><small>{{ k.crit }}</small>
          <em v-if="k.feita" class="cq-data">conquistada em {{ fmtD(k.data) }}</em>
          <span v-else class="cq-prog"><span class="tj-bar"><i :style="{ width: Math.round(k.pct * 100) + '%' }"></i></span><small>{{ Math.round(k.pct * 100) }}%</small></span>
        </button>
      </div>
      <p class="dica ajuda">Cada troféu tem uma imagem do jogo. Ao conquistar, toque nele para trocar pela sua.</p>
    </template>
    <template v-else>
    <header v-if="!jogo || jogo.inicio" class="fc2-topo"><span>DIA {{ diasJornada }}<template v-if="E"> · {{ E.postoInfo.regiaoNome.toUpperCase() }}, POSTO {{ E.postoInfo.idx + 1 }}</template></span></header>
    <div class="ap-abas" role="tablist"><button role="tab" :class="{ on: abaF === 'sem' }" :aria-selected="abaF === 'sem'" @click="irAba('sem')">Semana</button><button role="tab" :class="{ on: abaF === 'jur' }" :aria-selected="abaF === 'jur'" @click="irAba('jur')">Juramentos</button><button role="tab" :class="{ on: abaF === 'jogo' }" :aria-selected="abaF === 'jogo'" @click="irAba('jogo')">Jogo</button></div>
    <template v-if="abaF === 'sem'">
    <p v-if="jogo && !jogo.inicio" class="vazio com-lua">A ficha começa a contar quando a jornada começa (toque em Refúgio › Começar a jornada).</p>
    <template v-else>
    <section class="fc2-sec"><h3>Registro do sobrevivente</h3>
      <div class="fc2-cx fc2-reg">
        <div class="fc2-niv"><b>{{ E ? 'Nível ' + E.nivel.nivel + ' · ' + tituloNivel(E.nivel.nivel) : '–' }}</b><small v-if="E">{{ E.nivel.xpNoNivel }} / {{ E.nivel.xpProx }} XP</small></div>
        <span class="tj-bar"><i :style="{ width: E ? Math.min(100, E.nivel.xpNoNivel / E.nivel.xpProx * 100) + '%' : '0%' }"></i></span>
        <small class="fc2-reg-l">{{ diasJornada }} {{ diasJornada === 1 ? 'dia' : 'dias' }} de jornada · recorde de {{ recorde }} {{ recorde === 1 ? 'dia firme' : 'dias firmes seguidos' }} · {{ nFeitas }} {{ nFeitas === 1 ? 'troféu' : 'troféus' }}</small>
      </div>
    </section>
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
        <div v-if="avisos.length" class="fc2-lista fc2-avs"><span class="tj-et">O QUE MUDA A SEMANA</span><div v-for="(a, i) in avisos" :key="i" class="fc2-av"><i :style="{ background: a.cor }"></i><span><b>{{ a.t }}</b><small>{{ a.s }}</small></span></div></div>
      </div>
    </section>
    <section class="fc2-sec"><h3>Histórico</h3>
      <div class="ap-abas" role="tablist"><button role="tab" :class="{ on: histAba === 'sem' }" :aria-selected="histAba === 'sem'" @click="irHist('sem')">8 semanas</button><button role="tab" :class="{ on: histAba === 'mes' }" :aria-selected="histAba === 'mes'" @click="irHist('mes')">6 meses</button></div>
      <div class="fc2-cx fc2-hist">
        <span class="tj-et">{{ histAba === 'sem' ? 'SCORE DAS ÚLTIMAS 8 SEMANAS' : 'SCORE MÉDIO POR MÊS' }}</span>
        <div class="fc2-cols"><span v-for="(c, i) in historico.col" :key="i"><small>{{ c.txt }}</small><b :style="{ height: c.alt + 'px', background: i === historico.n - 1 ? '#F2A24A' : c.v == null ? 'rgba(236,230,220,.1)' : c.firme ? '#8FC27A' : 'rgba(242,193,74,.6)' }"></b><small>{{ c.l }}</small></span></div>
        <span class="tj-et">ATRIBUTOS POR {{ histAba === 'sem' ? 'SEMANA' : 'MÊS' }}</span>
        <div class="fc2-mapa" role="table" :aria-label="'Notas dos atributos por ' + (histAba === 'sem' ? 'semana' : 'mês')">
          <div role="row" class="cab" :style="{ gridTemplateColumns: '64px repeat(' + historico.n + ', minmax(0, 1fr)) 34px' }"><span></span><small v-for="(l, i) in historico.cab" :key="i" role="columnheader" :class="{ atual: i === historico.n - 1 }"><i>{{ l.m }}</i>{{ l.t }}</small><small role="columnheader">média</small></div>
          <div v-for="m in mapaVis" :key="m.n" role="row" :style="{ gridTemplateColumns: '64px repeat(' + historico.n + ', minmax(0, 1fr)) 34px' }"><b role="rowheader"><i :style="{ background: m.cor }"></i>{{ m.n }}</b><span v-for="(x, i) in m.cel" :key="i" role="cell" :class="['q-' + (x.f || 'x'), { atual: i === historico.n - 1 }]">{{ x.txt }}</span><em role="cell" :class="'q-' + (m.fm || 'x')">{{ m.med }}</em></div>
        </div>
        <button class="fc-link" @click="todosPil = !todosPil">{{ todosPil ? 'só os 2 mais fracos' : 'ver os 6 pilares' }}</button>
        <div class="fc2-leg2"><span class="q-f">0–3</span> fraco <span class="q-m">4–6</span> médio <span class="q-b">7–10</span> firme <span class="q-x">–</span> sem dados</div>
        <small class="fc2-nota-p">Cada número é a nota do pilar {{ histAba === 'sem' ? 'naquela semana' : 'naquele mês' }}, de 0 a 10. Uma linha que fica vermelha ou amarela por várias {{ histAba === 'sem' ? 'semanas' : 'meses' }} é o pilar que você vem deixando de lado. A coluna da direita é a média.</small>
      </div>
    </section>
    </template>
    </template>
    <div v-else-if="abaF === 'jogo'" class="fc-metas"><Metas escopo="jogo"></Metas></div>
    <template v-else>
    <section class="fc2-cx fc-semana">
      <div class="fc-sem-topo"><span class="tj-et">FOCO DA SEMANA · ATÉ DOMINGO {{ domTxt }}</span><small>{{ feitosSemana }} de {{ estaSemana.length }}</small></div>
      <p v-if="!estaSemana.length" class="fc-sem-vazio">Nenhuma meta com passo para esta semana. Escolha os focos do ano abaixo ou crie uma meta.</p>
      <component :is="x.trofeu ? 'button' : 'div'" v-for="x in estaSemana" :key="x.key" class="fc-sem-it" :class="{ feito: x.feito }" @click="x.trofeu && (trofeu = x.trofeu)"><i :style="{ borderColor: x.cor, background: x.feito ? x.cor : 'transparent' }" aria-hidden="true">{{ x.feito ? '✓' : '' }}</i><span><b>{{ x.t }}</b><small>{{ x.s }}</small><span v-if="!x.feito" class="tj-bar"><i :style="{ width: x.pct + '%', background: x.cor }"></i></span></span></component>
      <small class="fc-sem-nota">Escolhidos sozinhos toda segunda: o passo da semana das metas mais abaixo do ritmo, primeiro entre os focos do ano.</small>
    </section>
    <section class="fc2-cx fc-focos">
      <div class="fc-sem-topo"><span class="tj-et">FOCOS DO ANO · {{ focos.length }} DE 5</span><button class="fc-link" @click="abrirFocos">Escolher</button></div>
      <p v-if="!focos.length" class="fc-sem-vazio">Escolha até 5 metas para acompanhar de perto. O Foco da semana passa a sair deles.</p>
      <div v-for="(m, i) in focos" :key="m.id" class="fc-foco"><span class="fc-foco-n">{{ i + 1 }}</span>
        <span class="fc-foco-t"><b>{{ m.nome }}</b><span class="met-barra"><i :style="{ width: Math.min(100, m.pct || 0) + '%' }"></i><em v-if="m.estado === 'ritmo' || m.estado === 'atrasada'" :style="{ left: m.espPct + '%' }"></em></span><small>{{ fmtSonho(m) }}{{ m.estado === 'atrasada' && m.espPct < 100 ? ' · ritmo pede ' + fmtSonho({ ...m, atual: m.esperado }).split(' de ')[0] : '' }}</small></span>
        <span v-if="estTag[m.estado]" class="fc-tag" :class="estTag[m.estado][1]">{{ estTag[m.estado][0] }}</span></div>
      <small v-if="focos.length" class="fc-sem-nota">A linha clara na barra é onde você deveria estar hoje.</small>
    </section>
    <div class="fc-metas"><Metas></Metas></div>
    <section v-if="conquistas.length" class="fc2-sec"><h3 class="fc2-h-l">Troféus · {{ nFeitas }} de {{ conquistas.length }} <button class="fc-link" @click="vendo = 'conquistas'">ver todas ›</button></h3>
      <div class="fc2-cx fc2-conq">
        <button v-if="proxima" class="fc2-prox" @click="trofeu = proxima"><span><b>Próxima: {{ proxima.nome }}</b><small>{{ faltaTxt(proxima) }}</small></span><small>{{ proxima.crit }}</small><span class="tj-bar"><i :style="{ width: Math.round(proxima.pct * 100) + '%' }"></i></span></button>
        <div class="fc2-ult"><button v-for="k in ultimas" :key="k.id" @click="trofeu = k"><b>🏆 {{ k.nome }}</b><small>{{ fmtD(k.data) }}</small></button><button class="fc2-misterio" @click="vendo = 'conquistas'"><b>?</b><small>a descobrir</small></button></div>
      </div>
    </section>
    </template>
    </template>
    <Modal v-if="trofeu" :titulo="trofeu.nome" @fechar="trofeu = null">
      <div class="cq-det" :class="{ bloq: !trofeu.feita }" :style="trofeu.feita ? { backgroundImage: 'linear-gradient(180deg,rgba(15, 13, 12, 0) 40%,rgba(15, 13, 12, 0.9)),url(' + arte(trofeu).img + ')' } : null">
        <span class="cq-selo">{{ trofeu.feita ? '🏆 CONQUISTADA EM ' + fmtD(trofeu.data) : '🔒 ' + faltaTxt(trofeu) }}</span></div>
      <span class="tj-et">{{ trofeu.cat.toUpperCase() }}</span>
      <p class="cq-lore">"{{ trofeu.lore }}"</p>
      <p class="dica">Critério: {{ trofeu.crit }} · recompensa: {{ trofeu.premio || '+' + trofeu.xp + ' XP' }}</p>
      <div class="acoes"><button v-if="trofeu.feita" class="btn" @click="picker = 'trofeu:' + trofeu.id">{{ arte(trofeu).propria ? 'Trocar a imagem' : 'Usar uma foto minha' }}</button><span class="espaco"></span><button class="btn" @click="trofeu = null">Fechar</button></div>
    </Modal>
    <ImagemPicker v-if="picker" :chave="picker" :tem-imagem="!!(trofeu && arte(trofeu).propria)" @fechar="picker = ''"/>
    <Modal v-if="trocando" titulo="Focos do ano" @fechar="trocando = false">
      <p class="dica">Escolha até 5 metas ({{ selFocos.length }} de 5). A ordem em que você marca é a ordem dos focos.</p>
      <p v-if="!pactosOpc.length" class="dica">Nenhum Pacto ainda. Crie uma meta com prazo Ano em Juramentos.</p>
      <button v-for="m in pactosOpc" :key="m.id" class="chl-item chl-txt fc-foco-op" :class="{ on: selFocos.includes(m.id) }" style="width:100%" @click="marcarFoco(m.id)"><b>{{ selFocos.includes(m.id) ? '★ ' + (selFocos.indexOf(m.id) + 1) + ' · ' : '' }}{{ m.nome }}</b><span>{{ Math.round(m.pct || 0) }}% · {{ fmtSonho(m) }}</span></button>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="trocando = false">Cancelar</button><button class="btn primario" @click="guardarFocos">Salvar</button></div>
    </Modal>
  </section>`
};
