// Rotina › Mês (v2.27.0, protótipo aprovado em 15/12): nota do mês vs mês anterior, "O que fazer agora", calendário colorido pelo %,
// ofensivas e recordes, hábitos vs mês anterior e outras áreas (horas trabalhadas e Lavinia).
import { ref, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import * as R from '../servicos/rotina-servico.js';
import { ehUtil } from '../servicos/folgas.js';

const feito = (st) => st === 'f' || st === 'o';
const pctDe = (f, t) => (t ? Math.round(f / t * 100) : null);
// agrupa as ocorrências de um dia por hábito (as tarefas da Casa viram um só) → { id: { a, f, t } } (força maior e futuro fora)
function porHabito(c, s) {
  const g = {};
  for (const o of c.ocorrencias(s)) {
    const st = c.status(o, s); if (st === 'j' || st === 'x') continue;
    const id = o.a.casa ? 'casa' : o.a.id, x = (g[id] ||= { a: o.a.casa ? { id: 'casa', nome: 'Casa', casa: true, jogoArea: 'engenho' } : o.a, f: 0, t: 0 });
    x.t++; if (feito(st)) x.f++;
  }
  return g;
}

const DOW = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const corPct = (p) => (p == null ? null : p >= 90 ? '#3FD0A0' : p >= 75 ? '#8FD9A8' : p >= 60 ? '#E0C35B' : p >= 40 ? '#F2A24A' : '#E8695C');
const FIRME = 80, SEQ = 75;
const hm = (m) => Math.floor(m / 60) + 'h' + (m % 60 ? String(Math.round(m % 60)).padStart(2, '0') : '');

export const Painel = {
  setup() {
    const r = inject('rot'), c = computed(() => r.calc.value), hoje = computed(() => r.hoje.value);
    const mes = ref(hoje.value.slice(0, 7));
    const limites = (m) => { const n = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(); return { ini: m + '-01', fim: m + '-' + String(n).padStart(2, '0'), n }; };
    const antMes = computed(() => R.ds(new Date(+mes.value.slice(0, 4), +mes.value.slice(5, 7) - 2, 1)).slice(0, 7));
    const mover = (n) => { const m = R.ds(new Date(+mes.value.slice(0, 4), +mes.value.slice(5, 7) - 1 + n, 1)).slice(0, 7); if (m <= hoje.value.slice(0, 7)) { mes.value = m; sel.value = null; } };
    const titulo = computed(() => { const t = R.pd(mes.value + '-01').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); });
    const ontem = computed(() => R.somaDias(hoje.value, -1));
    const ate = (f) => (f > ontem.value ? ontem.value : f);
    const nomeMes = (m) => R.pd(m + '-01').toLocaleDateString('pt-BR', { month: 'long' });

    // dias e hábitos de um mês (dias fechados contam; hoje aparece no calendário mas não entra nas médias)
    function calcMes(m) {
      const { ini, fim, n } = limites(m), dias = [], hab = {};
      for (let d = 1; d <= n; d++) {
        const s = m + '-' + String(d).padStart(2, '0'), fut = s > hoje.value, viagem = !!c.value.viagemEm(s), antes = c.value.antesDoInicio(s);
        const g = fut || viagem || antes ? {} : porHabito(c.value, s);
        if (s < hoje.value) for (const [id, x] of Object.entries(g)) { const h = (hab[id] ||= { a: x.a, f: 0, t: 0 }); h.f += x.f; h.t += x.t; }
        const f = Object.values(g).reduce((a, x) => a + x.f, 0), t = Object.values(g).reduce((a, x) => a + x.t, 0);
        dias.push({ d, s, dow: R.pd(s).getDay(), hoje: s === hoje.value, pct: !t ? null : Math.round(f / t * 100), f, t, g });
      }
      const lista = Object.entries(hab).filter(([, h]) => h.t).map(([id, h]) => ({ id, ...h, pct: pctDe(h.f, h.t) }));
      const nota = ate(fim) < ini ? null : c.value.periodo(ini, ate(fim));
      return { dias, lista, nota, firmes: dias.filter((x) => !x.hoje && x.pct != null && x.pct >= FIRME).length, fechados: dias.filter((x) => !x.hoje && x.pct != null).length, n };
    }
    const atual = computed(() => calcMes(mes.value)), ant = computed(() => calcMes(antMes.value));
    const dif = computed(() => (atual.value.nota == null || ant.value.nota == null ? null : atual.value.nota - ant.value.nota));
    const rotulo = computed(() => { const p = atual.value.nota; return p == null ? 'Sem dias fechados ainda' : p >= FIRME ? 'Mês firme' : p >= 65 ? 'Mês no caminho' : 'Mês abalado'; });
    const faltam = computed(() => (mes.value === hoje.value.slice(0, 7) ? atual.value.n - +hoje.value.slice(8) + 1 : 0));

    // hábitos vs mês anterior
    const habitos = computed(() => { const A = Object.fromEntries(ant.value.lista.map((h) => [h.id, h.pct]));
      return atual.value.lista.map((h) => ({ ...h, ant: A[h.id] ?? null, dif: A[h.id] == null ? null : h.pct - A[h.id] })).sort((a, b) => (a.a.ordem ?? 9999) - (b.a.ordem ?? 9999) || a.a.nome.localeCompare(b.a.nome, 'pt-BR')); });

    // "O que fazer agora": hábito mais fraco, pior dia da semana, maior evolução (ou ponto forte)
    const coach = computed(() => {
      const out = [], L = habitos.value.filter((h) => h.t >= 3);
      const fraco = [...L].sort((a, b) => a.pct - b.pct)[0];
      if (fraco && fraco.pct < 90) out.push({ ic: '🎯', cor: '#E8695C', t: `${fraco.a.nome}: ${fraco.pct}%`, txt: `É o hábito mais fraco do mês (${fraco.f} de ${fraco.t}). Comece o dia por ele ou ligue a algo que você já faz sempre.`, dia: true });
      const porDow = Array.from({ length: 7 }, () => []); for (const x of atual.value.dias) if (!x.hoje && x.pct != null) porDow[x.dow].push(x.pct);
      const med = porDow.map((l) => (l.length ? Math.round(l.reduce((a, v) => a + v, 0) / l.length) : null)), validos = med.filter((v) => v != null);
      if (validos.length >= 3) { const p = med.indexOf(Math.min(...validos)), outros = med.filter((v, i) => v != null && i !== p), mo = Math.round(outros.reduce((a, v) => a + v, 0) / outros.length);
        if (mo - med[p] >= 5) out.push({ ic: '📅', cor: '#F2B84B', t: `${DOW[p]} é o seu pior dia: ${med[p]}%`, txt: `Nos outros dias a média é ${mo}%. Planeje ${DOW[p].toLowerCase()} com menos itens ou mais cedo.` }); }
      const sobe = L.filter((h) => h.dif != null && h.dif > 0).sort((a, b) => b.dif - a.dif)[0];
      if (sobe) out.push({ ic: '📈', cor: '#3FD0A0', t: `${sobe.a.nome} subiu ${sobe.dif} pts`, txt: `A melhor evolução em relação a ${nomeMes(antMes.value)}. Continue assim.` });
      else { const forte = [...L].sort((a, b) => b.pct - a.pct)[0]; if (forte && forte.pct >= 75) out.push({ ic: '💪', cor: '#3FD0A0', t: `Ponto forte: ${forte.a.nome} (${forte.pct}%)`, txt: 'O hábito mais firme do mês. Use o embalo dele para puxar os mais fracos.' }); }
      return out;
    });

    // calendário (semana começando na segunda)
    const sel = ref(null);
    const vazios = computed(() => (atual.value.dias[0].dow + 6) % 7);
    const detalhe = computed(() => { const x = atual.value.dias.find((d) => d.d === sel.value); if (!x || x.pct == null) return null;
      return { ...x, falhas: Object.values(x.g).filter((h) => h.f < h.t).map((h) => h.a.nome) }; });
    const abrirDia = (s) => { sessionStorage.setItem('rotinaDia', s); r.irAba('semana'); };

    // ofensivas e recordes
    const seqDias = computed(() => { // dias seguidos com 75%+ até ontem, e o recorde desde o início da contagem
      const ini = c.value.inicioDados(); let atualN = 0, run = 0, rec = 0, aberto = true;
      for (let s = ontem.value; s >= ini; s = R.somaDias(s, -1)) { const d = c.value.dia(s); if (d.viagem || d.antes || !d.t) continue; const ok = d.f / d.t * 100 >= SEQ; if (aberto) { if (ok) atualN++; else aberto = false; } run = ok ? run + 1 : 0; rec = Math.max(rec, run); }
      return { atual: atualN, rec: Math.max(rec, atualN) }; });
    const melhorDia = computed(() => [...atual.value.dias].filter((x) => !x.hoje && x.pct != null).sort((a, b) => b.pct - a.pct)[0] || null);
    const ofensivaHab = computed(() => c.value.constancia(R.somaDias(hoje.value, -90)).filter((x) => x.atual > 0).sort((a, b) => b.atual - a.atual)[0] || null);

    // outras áreas: horas trabalhadas e Lavinia
    const wHoras = vivo(() => db.wHoras.toArray(), []), lvReg = vivo(() => db.lvReg.toArray(), []);
    const marcs = vivo(() => db.marcacoes.filter((m) => m.atividadeId === 'r27-abrir' || m.atividadeId === 'r27-fogueira').toArray(), []);
    const outras = computed(() => {
      const no = (d, m) => d && d.startsWith(m), uteis = (m) => { const { n } = limites(m); let k = 0; for (let d = 1; d <= n; d++) { const s = m + '-' + String(d).padStart(2, '0'); if (s <= hoje.value && ehUtil(s)) k++; } return k; };
      const minDe = (m) => wHoras.value.filter((h) => !h.excluido && no(h.data, m)).reduce((a, h) => a + h.minutos, 0);
      const porDia = {}; for (const h of wHoras.value) if (!h.excluido && no(h.data, mes.value)) porDia[h.data] = (porDia[h.data] || 0) + h.minutos;
      const diasT = Object.keys(porDia).length, mins = minDe(mes.value), minsAnt = minDe(antMes.value);
      const dias = new Set(marcs.value.filter((m) => m.valor === 'f' && no(m.data, mes.value) && m.atividadeId === 'r27-abrir' && m.hora >= '12:00').map((m) => m.data)).size;
      const noites = new Set(marcs.value.filter((m) => m.valor === 'f' && no(m.data, mes.value) && m.atividadeId === 'r27-fogueira').map((m) => m.data)).size;
      const regs = lvReg.value.filter((x) => !x.excluido && no(x.data, mes.value));
      const diasAteHoje = Math.min(atual.value.n, mes.value === hoje.value.slice(0, 7) ? +hoje.value.slice(8) : atual.value.n);
      return { mins, difMin: minsAnt ? mins - minsAnt : null, media: diasT ? Math.round(mins / diasT) : 0, longos: Object.values(porDia).filter((v) => v > 9 * 60).length,
        celTrab: dias, uteis: uteis(mes.value), noites, diasAteHoje, tarefas: regs.filter((x) => x.tipo === 'tarefa').length, juntos: regs.filter((x) => x.tipo === 'juntos').reduce((a, x) => a + (x.min || 0), 0),
        massagens: regs.filter((x) => x.tipo === 'massagem').length, massagemMin: regs.filter((x) => x.tipo === 'massagem').reduce((a, x) => a + (x.min || 0), 0) };
    });
    return { mes, mover, titulo, hoje, atual, ant, dif, rotulo, faltam, habitos, coach, sel, vazios, detalhe, abrirDia, seqDias, melhorDia, ofensivaHab, outras, nomeMes, antMes, corPct, hm, DOW, irDia: () => r.irAba('semana') };
  },
  template: `
  <div class="mp2">
    <div class="rp-nav"><button class="btn-mini" aria-label="Mês anterior" @click="mover(-1)">‹</button><b>{{ titulo }}</b><button class="btn-mini" aria-label="Próximo mês" :disabled="mes >= hoje.slice(0, 7)" @click="mover(1)">›</button></div>
    <section class="mp2-hero">
      <div class="mp2-nota" :style="{ '--p': atual.nota || 0, '--c': corPct(atual.nota) || '#453c35' }"><b>{{ atual.nota == null ? '–' : atual.nota + '%' }}</b></div>
      <div><h2>{{ rotulo }}</h2><span v-if="dif != null" class="mp2-dif" :class="dif >= 0 ? 'up' : 'down'">{{ dif >= 0 ? '▲ +' : '▼ ' }}{{ dif }} pts vs {{ nomeMes(antMes) }}</span>
        <small>{{ atual.fechados }} dias fechados · {{ atual.firmes }} dias firmes (80%+){{ faltam ? ' · faltam ' + faltam + ' dias' : '' }}</small></div>
    </section>

    <template v-if="coach.length"><h3 class="mp2-et">O que fazer agora</h3>
      <div v-for="x in coach" :key="x.t" class="mp2-coach" :style="{ '--c': x.cor }"><i>{{ x.ic }}</i><div><b>{{ x.t }}</b><span>{{ x.txt }}</span><button v-if="x.dia" class="mp2-lk" @click="irDia">ver no Dia ›</button></div></div></template>

    <h3 class="mp2-et"><span>Calendário</span><small>{{ atual.nota != null ? 'média ' + atual.nota + '%' : '' }}</small></h3>
    <section class="mp2-caixa">
      <div class="mp2-cal"><span v-for="d in ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']" :key="d" class="mp2-h">{{ d }}</span><span v-for="i in vazios" :key="'v' + i"></span>
        <button v-for="x in atual.dias" :key="x.d" class="mp2-dia" :class="{ vazio: x.pct == null, hoje: x.hoje, sel: sel === x.d }" :style="x.pct != null ? { '--c': x.hoje ? '#453c35' : corPct(x.pct) } : null" :disabled="x.pct == null" :aria-label="x.d + (x.pct != null ? ': ' + x.pct + '%' : '')" @click="sel = sel === x.d ? null : x.d">{{ x.d }}<small v-if="x.pct != null">{{ x.pct }}%</small></button></div>
      <div class="mp2-leg">menos <i style="background:#E8695C"></i><i style="background:#F2A24A"></i><i style="background:#E0C35B"></i><i style="background:#8FD9A8"></i><i style="background:#3FD0A0"></i> mais</div>
      <div v-if="detalhe" class="mp2-det"><b>{{ DOW[detalhe.dow] }}, {{ detalhe.d }} · {{ detalhe.pct }}%{{ detalhe.hoje ? ' (em andamento)' : '' }}</b>
        <div class="mp2-l"><span>Feitas</span><b>{{ detalhe.f }} de {{ detalhe.t }}</b></div>
        <div v-if="detalhe.falhas.length" class="mp2-l"><span>{{ detalhe.hoje ? 'Faltam' : 'Ficou para trás' }}</span><b>{{ detalhe.falhas.join(', ') }}</b></div>
        <button class="mp2-lk" @click="abrirDia(detalhe.s)">abrir o dia ›</button></div>
      <p v-else class="dica">Toque num dia para ver o que ficou para trás.</p>
    </section>

    <h3 class="mp2-et">Ofensivas e recordes</h3>
    <div class="mp2-rec">
      <div class="fogo"><b>🔥 {{ seqDias.atual }}</b><small>dias seguidos com 75%+ (recorde: {{ seqDias.rec }})</small></div>
      <div><b>{{ melhorDia ? melhorDia.pct + '%' : '–' }}</b><small>{{ melhorDia ? 'melhor dia · ' + String(melhorDia.d).padStart(2, '0') + '/' + mes.slice(5) : 'melhor dia' }}</small></div>
      <div class="fogo"><b>🔥 {{ ofensivaHab ? ofensivaHab.atual : 0 }}</b><small>{{ ofensivaHab ? ofensivaHab.nome + ' sem falhar' : 'maior ofensiva de hábito' }}</small></div>
      <div><b>{{ atual.firmes }}</b><small>dias firmes no mês{{ ant.fechados ? ' (' + nomeMes(antMes) + ': ' + ant.firmes + ')' : '' }}</small></div>
    </div>

    <template v-if="habitos.length"><h3 class="mp2-et"><span>Hábitos vs {{ nomeMes(antMes) }}</span><small>mês · dif.</small></h3>
    <section class="mp2-caixa">
      <div v-for="h in habitos" :key="h.id" class="mp2-hab"><span>{{ h.a.nome }}</span><b>{{ h.pct }}%</b><em :class="h.dif == null ? '' : h.dif > 0 ? 'up' : h.dif < 0 ? 'down' : ''">{{ h.dif == null ? 'novo' : (h.dif > 0 ? '▲ ' : h.dif < 0 ? '▼ ' : '') + Math.abs(h.dif) }}</em><i class="mp2-bar"><i :style="{ width: h.pct + '%', background: corPct(h.pct) }"></i></i></div>
    </section></template>

    <h3 class="mp2-et">Outras áreas no mês</h3>
    <section class="mp2-caixa">
      <div class="mp2-area"><span class="ic">💼</span><span class="t"><b>Horas trabalhadas</b><small>{{ outras.mins ? 'média ' + hm(outras.media) + ' por dia trabalhado' + (outras.longos ? ' · ' + outras.longos + (outras.longos > 1 ? ' dias' : ' dia') + ' acima de 9 h' : '') : 'registradas pelos check-ins do Trabalho' }}</small></span><span class="v">{{ hm(outras.mins) }}<small v-if="outras.difMin != null" :class="outras.difMin >= 0 ? 'up' : 'down'">{{ outras.difMin >= 0 ? '▲ ' : '▼ ' }}{{ hm(Math.abs(outras.difMin)) }}</small></span></div>
      <div class="mp2-area"><span class="ic">📵</span><span class="t"><b>Dias sem celular no trabalho</b><small>Lavinia</small></span><span class="v">{{ outras.celTrab }}/{{ outras.uteis }}</span></div>
      <div class="mp2-area"><span class="ic">💞</span><span class="t"><b>Noites sem celular com ela</b><small>Lavinia</small></span><span class="v">{{ outras.noites }}/{{ outras.diasAteHoje }}</span></div>
      <div class="mp2-area"><span class="ic">🧽</span><span class="t"><b>Tarefas extras da casa</b><small>Lavinia{{ outras.juntos ? ' · tempo juntos: ' + hm(outras.juntos) : '' }}</small></span><span class="v">{{ outras.tarefas }}</span></div>
      <div class="mp2-area"><span class="ic">💆</span><span class="t"><b>Massagens</b><small>Lavinia{{ outras.massagemMin ? ' · ' + hm(outras.massagemMin) + ' no total' : '' }}</small></span><span class="v">{{ outras.massagens }}</span></div>
    </section>
  </div>`
};
