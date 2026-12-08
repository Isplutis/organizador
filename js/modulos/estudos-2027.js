// Evolução › 2027: curva de aprendizagem e trilhas do ano (Pós, cursos, alemão, xadrez, IA), ligadas ao jogo.
import { computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { somaDias, difDias } from '../servicos/rotina-servico.js';
import { MAQUINA } from '../dados/desafios.js';

const segundaDe = (s) => somaDias(s, -new Date(s + 'T12:00').getDay()); // início da semana: domingo (nome mantido)
const hm = (m) => { m = Math.round(m); return m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : m + ' min'; };
const fdm = (s) => new Date(s + 'T12:00').toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '');
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default {
  props: { ofensiva: { type: Number, default: 0 } },
  emits: ['ir'],
  setup(props) {
    const est = inject('est');
    const hoje = est.hoje.value || est.hoje;
    const ratings = vivo(() => db.duoRating.toArray(), []);
    const unidadesDe = vivo(() => db.lUnidades.toArray(), []);
    const metas = vivo(() => db.pMetas.toArray(), []);
    const regs = vivo(() => db.jRegistros.toArray(), []);
    const cc = vivo(() => db.meta.get('chesscomCache'), null);
    const notasN = vivo(async () => (await db.eNotas.toArray()).filter((n) => !n.excluido).length, 0);
    const desDias = vivo(async () => (await db.eDesafio.toArray()).filter((d) => !d.excluido).length, 0);

    // ---------- curva: horas por semana (12 semanas), Pós x cursos ----------
    const curva = computed(() => {
      const S = est.dados.sessoes.value.filter((s) => !s.excluido);
      const seg0 = segundaDe(hoje), semanas = [];
      for (let i = 11; i >= 0; i--) {
        const ini = somaDias(seg0, -7 * i), fim = somaDias(ini, 6);
        const da = S.filter((s) => s.data >= ini && s.data <= fim);
        const pos = da.filter((s) => s.cursoId === 'pos-puc').reduce((a, s) => a + s.minutos, 0);
        const outros = da.filter((s) => s.cursoId !== 'pos-puc').reduce((a, s) => a + s.minutos, 0);
        semanas.push({ ini, pos, outros, total: pos + outros, atual: i === 0 });
      }
      const max = Math.max(300, ...semanas.map((s) => s.total));
      const ult4 = semanas.slice(-5, -1), media4 = ult4.reduce((a, s) => a + s.total, 0) / 4;
      const ano = hoje.slice(0, 4), noAno = S.filter((s) => s.data.startsWith(ano)).reduce((a, s) => a + s.minutos, 0);
      const tend = ult4.length >= 2 ? ult4[ult4.length - 1].total - ult4[0].total : 0;
      return { semanas, max, media4, noAno, tend, metaPos: 300 };
    });

    // ---------- trilhas de cursos (Pós + cursos cadastrados) ----------
    function ritmoAtual(c) {
      const datas = c.discs.flatMap((d) => d.unidades.flatMap((u) => [...u.secoes.flatMap((x) => x.aulas), ...u.aulasSoltas])).filter((a) => a.concluida && a.concluidaEm).map((a) => a.concluidaEm);
      const desde = somaDias(hoje, -27);
      return datas.filter((d) => d >= desde).length / 4; // aulas por semana (média de 4 semanas)
    }
    function trilhaCurso(curso) {
      const c = est.calcDe(curso.id); if (!c) return null;
      const p = c.plano, feitas = c.tot.feitas, total = p?.totalEst || c.tot.total || 0, rest = Math.max(0, total - feitas);
      const r = ritmoAtual(c);
      const prev = r > 0 && rest > 0 ? somaDias(hoje, Math.ceil(rest / r * 7)) : null;
      const n = norm(curso.nome);
      const jogo = curso.id === 'pos-puc' ? { nome: 'Manuais do Instituto', lore: 'O Farol só abre a porta para quem terminou a formação.' }
        : /dado|cientista|data|machine|python/.test(n) ? { nome: 'Peças da máquina pensante', lore: 'Cada módulo concluído liga um circuito.' }
        : /trafego|marketing|midia|anuncio/.test(n) ? { nome: 'Pregoeiro do posto de troca', lore: 'Quem sabe anunciar atrai comerciantes para o Refúgio.' }
        : { nome: 'Manual encontrado', lore: 'Todo conhecimento antigo vale ouro depois da Queda.' };
      return { id: curso.id, nome: curso.nome, pct: total ? Math.round(feitas / total * 100) : 0, feitas, total, rest, ritmo: r, necessario: p?.ritmo || null,
        prazo: curso.prazoConteudo || null, prev, atrasoSem: c.semanasAtraso || 0, status: p?.status || null, estimado: !!p?.estimado, semMin: c.semMin, jogo };
    }
    const pos = computed(() => { const c = est.dados.cursos.value.find((x) => x.id === 'pos-puc'); return c ? trilhaCurso(c) : null; });
    const cursos = computed(() => est.dados.cursos.value.filter((c) => c.id !== 'pos-puc' && !c.excluido).map(trilhaCurso).filter(Boolean));
    const temDS = computed(() => cursos.value.some((c) => /dado|cientista|data/.test(norm(c.nome))));
    const temTrafego = computed(() => cursos.value.some((c) => /trafego/.test(norm(c.nome))));
    const semanasPos = computed(() => { // trava do jogo: 2 semanas seguidas com 5 h
      const S = est.dados.sessoes.value.filter((s) => !s.excluido && s.cursoId === 'pos-puc'), seg = segundaDe(hoje); let n = 0;
      for (let i = 1; i <= 2; i++) { const ini = somaDias(seg, -7 * i), fim = somaDias(ini, 6); if (S.filter((s) => s.data >= ini && s.data <= fim).reduce((a, s) => a + s.minutos, 0) >= 300) n++; }
      return n;
    });

    // ---------- alemão, xadrez, IA ----------
    const meta = (id) => metas.value.find((m) => m.id === id && !m.excluido);
    const resolvidos = (sub) => regs.value.filter((r) => !r.excluido && r.tipo === 'desafio' && r.sub === sub).length;
    const alemao = computed(() => {
      const us = unidadesDe.value.filter((u) => !u.excluido && (u.idioma || 'de') === 'de').sort((a, b) => a.secao - b.secao || a.numero - b.numero);
      const atual = us.filter((u) => u.status !== 'concluida')[0] || us[us.length - 1] || null;
      const m = meta('meta27-jur-alemao');
      return { atual: atual ? `Seção ${atual.secao}, Unidade ${atual.numero}${atual.titulo ? ' · ' + atual.titulo : ''}` : 'Seção 1, Unidade 2', concluidas: us.filter((u) => u.status === 'concluida').length,
        score: m ? m.progresso || 0 : null, alvo: m?.alvo || 30, transmissoes: resolvidos('alemao') };
    });
    const xadrez = computed(() => {
      const rs = ratings.value.filter((r) => !r.excluido).sort((a, b) => a.data.localeCompare(b.data));
      const m = meta('meta27-jur-xadrez');
      // meta em chess.com (atualizada na meta); o rating do Duolingo aparece à parte, com a variação de 30 dias dele
      const duo = rs[rs.length - 1]?.valor ?? null, ha30 = rs.filter((r) => r.data <= somaDias(hoje, -30)).pop()?.valor ?? null;
      const ccR = cc.value?.rapida ?? null;
      const atual = ccR ?? (m && m.tipo === 'manual' ? m.progresso || null : null) ?? duo;
      return { atual, alvo: m?.alvo || 800, sonho: 1000, duo: ccR != null || m ? duo : null, ccQuando: cc.value?.quando || null, var30: duo != null && ha30 != null ? duo - ha30 : null, mapas: resolvidos('tome'), fonte: ccR != null ? 'Chess.com (rápida)' : m ? 'Chess.com' : 'Duolingo' };
    });
    const ia = computed(() => { const n = regs.value.filter((r) => !r.excluido && r.tipo === 'maquina').reduce((a, r) => Math.max(a, r.nivel || 0), 0); return { n, prox: MAQUINA.find((m) => m.nivel === n + 1), atual: MAQUINA.find((m) => m.nivel === n) }; });

    // tudo o que os estudos mexem na história (Fase 5): estado atual e o que libera
    const lore = computed(() => {
      const anna = resolvidos('decifrar'), al = resolvidos('alemao'), frag = Math.floor(notasN.value / 10);
      return [
        { ico: '📘', cor: '#F2A24A', t: 'Pós · Manuais do Instituto', estado: `${semanasPos.value} de 2 semanas seguidas com 5 h`, efeito: 'Trava do último posto de cada região: sem a Pós em dia, a estrada para a próxima zona não abre.' },
        { ico: '📓', cor: '#B49BE0', t: 'Caderno · Arquivo do Farol', estado: `${notasN.value} página${notasN.value === 1 ? '' : 's'} · ${Math.min(frag, 10)} de 10 fragmentos`, efeito: 'Cada página rende Conhecimento; a cada 10, um baú e um fragmento da história do Farol no Arquivo do Rádio.' },
        { ico: '📻', cor: '#6FB3C8', t: 'Alemão · transmissões', estado: `${al} trecho${al === 1 ? '' : 's'} em 2 postos por região · ${anna} de 10 mensagens da Anna`, efeito: 'Postos 4 e 7 de cada região pedem trechos em alemão; o último posto pede a mensagem inteira da Anna, que abre a próxima zona.' },
        { ico: '♟', cor: '#8FC27A', t: 'Xadrez · Seu Tomás', estado: `${xadrez.value.mapas} mapa${xadrez.value.mapas === 1 ? '' : 's'} · ${desDias.value} desafio${desDias.value === 1 ? '' : 's'} diário${desDias.value === 1 ? '' : 's'}`, efeito: 'Seu Tomás entrega o mapa da próxima zona com 3 xeque-mates; o desafio diário rende um baú a cada 7 dias seguidos.' },
        { ico: '🤖', cor: '#8C9EF0', t: 'IA e dados · máquina pensante', estado: `nível ${ia.value.n} de 5`, efeito: ia.value.prox ? `Próximo: ${ia.value.prox.nome} (${ia.value.prox.poder}). Conserte pelo Refúgio, 1 tentativa por dia.` : 'Máquina acordada.' },
        { ico: '🔥', cor: '#E0A458', t: 'Duolingo · ofensiva', estado: `${props.ofensiva} dias seguidos`, efeito: 'Troféus de constância (como "Cem transmissões") e missão diária do Turno.' }
      ];
    });
    const pctBar = (v, max) => Math.max(0, Math.min(100, Math.round((v || 0) / (max || 1) * 100)));
    return { lore, notasN, curva, pos, cursos, temDS, temTrafego, semanasPos, alemao, xadrez, ia, hm, fdm, fmtNum, pctBar, abrir: est.abrir, difDias, hoje };
  },
  template: `
  <div class="f3 e5y">
    <section class="f3-card">
      <div class="f3-cab"><span class="tj-et">CURVA DE APRENDIZAGEM · 2027</span><em class="es5-tag" :style="{ '--c': curva.tend > 0 ? '#8FC27A' : curva.tend < 0 ? '#E8695C' : '#B3AA9C' }">{{ curva.tend > 0 ? '▲ subindo' : curva.tend < 0 ? '▼ caindo' : '— estável' }}</em></div>
      <div class="e5y-nums"><div><b>{{ hm(curva.media4) }}</b><small>por semana (média de 4)</small></div><div><b>{{ hm(curva.noAno) }}</b><small>no ano</small></div><div><b>{{ notasN }}</b><small>páginas no caderno</small></div></div>
      <div class="e5y-graf" role="img" :aria-label="'Horas de estudo por semana nas últimas 12 semanas; média ' + hm(curva.media4)">
        <div v-for="s in curva.semanas" :key="s.ini" class="e5y-col" :class="{ atual: s.atual }" :title="hm(s.total)"><i class="o" :style="{ height: pctBar(s.outros, curva.max) + '%' }"></i><i class="p" :style="{ height: pctBar(s.pos, curva.max) + '%' }"></i></div>
        <span class="e5y-meta" :style="{ bottom: pctBar(curva.metaPos, curva.max) + '%' }"><em>5h Pós</em></span></div>
      <small><span class="e5y-leg p"></span> Pós <span class="e5y-leg o"></span> Cursos · 12 semanas (domingo a sábado), a da direita é esta</small>
    </section>

    <section class="f3-card"><span class="tj-et">TRILHAS DO ANO</span>
      <button v-if="pos" class="e5y-tr" @click="$emit('ir', 'pos')">
        <span class="f3-cab"><b>Pós · Analytics e BI</b><b class="e5y-pct">{{ pos.pct }}%</b></span><span class="e5y-bar"><i :style="{ width: pos.pct + '%' }"></i></span>
        <small>{{ pos.feitas }} de {{ pos.total }} aulas{{ pos.estimado ? ' (estimado)' : '' }} · ritmo {{ fmtNum(Math.round(pos.ritmo * 10) / 10) }}/sem{{ pos.necessario ? ' · precisa de ' + pos.necessario + '/sem' : '' }}</small>
        <small :class="{ neg: pos.prev && pos.prazo && pos.prev > pos.prazo }">{{ pos.prev ? 'Nesse ritmo, termina em ' + fdm(pos.prev) : 'Sem aulas nas últimas 4 semanas: sem previsão' }}{{ pos.prazo ? ' · prazo ' + fdm(pos.prazo) : '' }}</small></button>
      <button v-for="c in cursos" :key="c.id" class="e5y-tr" @click="abrir({ cursoId: c.id })">
        <span class="f3-cab"><b>{{ c.nome }}</b><b class="e5y-pct">{{ c.pct }}%</b></span><span class="e5y-bar"><i :style="{ width: c.pct + '%' }"></i></span>
        <small>{{ c.feitas }} de {{ c.total }} aulas · ritmo {{ fmtNum(Math.round(c.ritmo * 10) / 10) }}/sem · {{ c.prev ? 'termina em ' + fdm(c.prev) : 'sem previsão' }}</small></button>
      <button v-if="!temDS" class="e5y-tr cta" @click="$emit('ir', 'cursos')"><b>Formação Cientista de Dados (Udemy) · 7%</b><small>Cadastre em Cursos (nome e nº de aulas) para acompanhar o ritmo.</small></button>
      <button v-if="!temTrafego" class="e5y-tr cta" @click="$emit('ir', 'cursos')"><b>Gestor de Tráfego Pago (Udemy) · 1%</b><small>Entra quando a Pós estiver em dia.</small></button>
      <button class="e5y-tr" @click="$emit('ir', 'alemao')"><span class="f3-cab"><b>Alemão</b><b class="e5y-pct">{{ alemao.score != null ? pctBar(alemao.score, alemao.alvo) + '%' : '' }}</b></span>
        <span v-if="alemao.score != null" class="e5y-bar"><i :style="{ width: pctBar(alemao.score, alemao.alvo) + '%' }"></i></span>
        <small>{{ alemao.atual }} · ofensiva {{ ofensiva }} dias · {{ alemao.concluidas }} unidades concluídas{{ alemao.score != null ? ' · Score ' + fmtNum(alemao.score) + ' de ' + alemao.alvo + ' (A2)' : '' }}</small></button>
      <button class="e5y-tr" @click="$emit('ir', 'xadrez')"><span class="f3-cab"><b>Xadrez</b><b class="e5y-pct">{{ xadrez.atual || '–' }}</b></span>
        <span v-if="xadrez.atual" class="e5y-bar"><i :style="{ width: pctBar(xadrez.atual, xadrez.alvo) + '%' }"></i></span>
        <small>{{ xadrez.atual ? xadrez.fonte + ' · meta ' + xadrez.alvo + ' (sonho ' + xadrez.sonho + ')' : 'Sem rating ainda' }}{{ xadrez.var30 != null ? ' · ' + (xadrez.var30 >= 0 ? '+' : '') + xadrez.var30 + ' em 30 dias' : '' }}</small></button>
    </section>

    <section class="f3-card f3-jogo"><span class="tj-et">O QUE OS ESTUDOS DESBLOQUEIAM NO JOGO</span>
      <div v-for="l in lore" :key="l.t" class="e5y-lore"><span class="e5y-ico" :style="{ '--c': l.cor }">{{ l.ico }}</span>
        <span><b>{{ l.t }}</b><small>{{ l.estado }}</small><em>{{ l.efeito }}</em></span></div>
    </section>
  </div>`
};
