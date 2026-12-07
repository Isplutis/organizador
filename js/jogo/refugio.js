// Tela do Refúgio: construir, melhorar e consertar as estruturas (gasta recursos; efeito vale a partir de amanhã).
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar } from '../ui.js';
import { ESTRUTURAS, ESTRUTURA_INFO, CUSTO_NIVEL, custoEstrutura, AREAS } from './config.js';
import * as J from './jogo-servico.js';

const RN = Object.fromEntries(Object.values(AREAS).map((a) => [a.recurso, a.rnome]));
export default {
  props: { E: Object },
  setup(props) {
    // Fase 6: disciplina da Pós aprovada (prova lançada e nota 60%+) libera a Sala do Arquivo
    const aprovadas = vivo(async () => { const ds = (await db.disciplinas.toArray()).filter((d) => !d.excluido && d.cursoId === 'pos-puc' && d.prova?.maximo > 0 && d.prova?.obtido != null);
      const us = (await db.unidades.toArray()).filter((u) => !u.excluido);
      return ds.filter((d) => { const at = us.filter((u) => u.disciplinaId === d.id && u.atividade?.maximo > 0 && u.atividade?.obtido != null); const ob = d.prova.obtido + at.reduce((a, u) => a + u.atividade.obtido, 0), mx = d.prova.maximo + at.reduce((a, u) => a + u.atividade.maximo, 0); return mx > 0 && ob / mx >= 0.6; }).length; }, 0);
    const lista = computed(() => Object.entries(ESTRUTURAS).filter(([k, x]) => !x.requer || props.E.estruturas[k]?.nivel > 0 || (x.requer === 'disciplina' && aprovadas.value > 0)).map(([k, x]) => {
      const st = props.E.estruturas[k], n = st.nivel, prox = n < 3 ? custoEstrutura(props.E, k, n) : null;
      return { k, nome: x.nome, n, danificada: st.danificada, lore: ESTRUTURA_INFO[k].lore, agora: n ? ESTRUTURA_INFO[k].efeito(n) : 'ainda não construída', depois: n < 3 ? ESTRUTURA_INFO[k].efeito(n + 1) : null,
        custo: prox ? x.custo.map((r) => ({ r, nome: RN[r], v: prox, falta: Math.max(0, prox - props.E.recursos[r]) })) : [], pode: J.podeConstruir(props.E, k), conserto: J.custoConserto(props.E, k) };
    }));
    const construidas = computed(() => lista.value.filter((x) => x.n > 0).length);
    // ---------- Conselho da Lavinia: qual estrutura melhorar, com o motivo tirado dos seus dados ----------
    const conselho = computed(() => {
      const E = props.E, hoje = E.historico[E.historico.length - 1]?.data || '';
      const desde = (dias) => { const d = new Date(hoje + 'T12:00'); d.setDate(d.getDate() - dias); return d.toISOString().slice(0, 10); };
      const evs = (tipo, dias) => E.eventos.filter((e) => e.tipo === tipo && e.data >= desde(dias)).length;
      const criticos = E.historico.filter((h) => h.data >= desde(14) && !h.aberto && h.moral != null && !h.descanso && h.moral < 45).length;
      const xpTot = Object.values(E.atributos).reduce((a, b) => a + b, 0) || 1, parte = (k) => (E.atributos[k] || 0) / xpTot;
      const pct = (k) => Math.round(parte(k) * 100);
      const C = [];
      for (const x of lista.value) {
        if (x.danificada) { C.push({ x, p: 100, motivo: `Está danificada e sem efeito. Consertar custa só ${x.conserto} de Sucata.` }); continue; }
        if (x.n >= 3) continue;
        let p = 0, motivo = '';
        if (x.k === 'muralha') { const d = evs('dano', 28); p = d ? 40 + 15 * d : 8; motivo = d ? `Os Ocos danificaram estruturas ${d} vez(es) nas últimas 4 semanas. A muralha segura esses ataques.` : 'Nenhum ataque recente, mas uma muralha evita surpresas.'; }
        else if (x.k === 'enfermaria') { const f = evs('falha', 28); p = f ? 25 + 8 * f : 6; motivo = f ? `Você perdeu recursos em ${f} Chamado(s) não cumprido(s) nas últimas 4 semanas. A enfermaria reduz essas perdas.` : 'Poucas perdas recentes: pode esperar.'; }
        else if (x.k === 'gerador') { p = criticos ? 20 + 6 * criticos : 5; motivo = criticos ? `${criticos} dia(s) com moral crítica nas últimas 2 semanas. Descanso extra ajuda a respirar sem perder a semana.` : 'Sua moral está estável: descanso extra é luxo agora.'; }
        else if (x.k === 'oficina') { const c = evs('conserto', 60); p = c ? 15 + 10 * c : 4; motivo = c ? `Você já consertou ${c} vez(es). A oficina deixa os próximos consertos mais baratos.` : 'Sem consertos até agora.'; }
        else if (x.k === 'horta') { p = 15 + 40 * parte('disciplina'); motivo = `Disciplina (Comida) é ${pct('disciplina')}% do seu XP: o bônus de Comida rende onde você mais ganha.`; }
        else if (x.k === 'filtro') { p = 15 + 40 * parte('vigor'); motivo = `Vigor (Água) é ${pct('vigor')}% do seu XP: mais Água a cada dia de corpo em dia.`; }
        else if (x.k === 'biblioteca') { p = 15 + 40 * parte('foco'); motivo = `Foco é ${pct('foco')}% do seu XP: cada hora de estudo vale mais com a biblioteca.`; }
        else if (x.k === 'canil') { p = 10 + 30 * parte('laco'); motivo = `Laço é ${pct('laco')}% do seu XP: a Lua descansada acha mais baús nos passeios.`; }
        else if (x.k === 'radio') { p = 12; motivo = 'Mais negociações por dia: trocar ou adiar um Chamado nos dias apertados.'; }
        if (!x.n) p += 5; // estrutura nova vale mais que reforçar
        if (x.pode) p += 15;
        C.push({ x, p, motivo });
      }
      C.sort((a, b) => b.p - a.p);
      return C[0] || null;
    });
    async function construir(x) {
      if (!x.pode) return avisar('Faltam recursos');
      const txt = x.custo.map((c) => `${c.v} ${c.nome}`).join(' + ');
      if (!(await confirmar({ titulo: `${x.n ? 'Melhorar' : 'Construir'} ${x.nome}?`, texto: `Custa ${txt}. ${x.depois} (vale a partir de amanhã).`, ok: x.n ? 'Melhorar' : 'Construir' }))) return;
      await J.construir(x.k); avisar(`${x.nome} nível ${x.n + 1}`);
    }
    async function consertar(x) {
      if ((props.E.recursos.sucata || 0) < x.conserto) return avisar(`Faltam ${x.conserto - props.E.recursos.sucata} de Sucata`);
      await J.consertar(x.k); avisar(`${x.nome} consertada`);
    }
    return { lista, construidas, construir, consertar, conselho };
  },
  template: `
  <div class="tl-pg">
    <section class="tl-hero"><span class="tj-et">O REFÚGIO · A TORRE DO VALE</span><h2>Refúgio</h2>
      <p class="tj-txt">{{ construidas }} de 9 estruturas de pé. Cada uma dá um benefício real no jogo. Os Ocos podem danificar o que foi construído: conserte com Sucata.</p></section>
    <section v-if="conselho" class="tl-conselho"><span class="tj-et">CONSELHO DA LAVINIA</span>
      <b>{{ conselho.x.danificada ? 'Conserte' : conselho.x.n ? 'Melhore' : 'Construa' }} {{ ['gerador', 'filtro', 'radio', 'canil'].includes(conselho.x.k) ? 'o' : 'a' }} {{ conselho.x.nome }}</b>
      <p>{{ conselho.motivo }}</p>
      <small v-if="!conselho.x.danificada">{{ conselho.x.pode ? 'Dá para fazer agora.' : 'Ainda faltam: ' + conselho.x.custo.filter((c) => c.falta).map((c) => c.falta + ' ' + c.nome).join(' e ') + '.' }}</small>
      <button v-if="conselho.x.danificada" class="tj-btn" @click="consertar(conselho.x)">Consertar ({{ conselho.x.conserto }} Sucata)</button>
      <button v-else-if="conselho.x.pode" class="tj-btn" @click="construir(conselho.x)">{{ conselho.x.n ? 'Melhorar' : 'Construir' }}</button>
    </section>
    <div class="tl-grade">
      <section v-for="x in lista" :key="x.k" class="tl-card" :class="{ dano: x.danificada, zero: !x.n }">
        <div class="entre"><b>{{ x.nome }}</b><span class="tl-pips" :aria-label="'Nível ' + x.n + ' de 3'"><i v-for="i in 3" :key="i" :class="{ on: i <= x.n }"></i></span></div>
        <em class="tl-lore">"{{ x.lore }}"</em>
        <small :class="x.danificada ? 'tl-alerta' : x.n ? 'tl-ef' : 'tl-sub'">{{ x.danificada ? 'Danificada pelos Ocos: sem efeito até consertar' : 'Agora: ' + x.agora }}</small>
        <small v-if="x.depois" class="tl-sub">Próximo nível: {{ x.depois }}</small>
        <div v-if="x.custo.length" class="tl-custo"><span v-for="c in x.custo" :key="c.r" :class="{ falta: c.falta }">{{ c.v }} {{ c.nome }}{{ c.falta ? ' (faltam ' + c.falta + ')' : '' }}</span></div>
        <button v-if="x.danificada" class="tj-btn2" @click="consertar(x)">Consertar ({{ x.conserto }} Sucata)</button>
        <button v-else-if="x.n < 3" class="tj-btn2" :disabled="!x.pode" @click="construir(x)">{{ x.n ? 'Melhorar' : 'Construir' }}</button>
        <small v-else class="tl-max">Nível máximo</small>
      </section>
    </div>
  </div>`
};
