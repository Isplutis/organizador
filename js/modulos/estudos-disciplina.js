// Estudos > disciplina (v2.39.0): unidades, seções e subseções com aulas e atividades (★) na ordem,
// tempo feito/total em cada parte, modo Organizar (ordem, mover, criar, renomear) e janela de foco.
import { reactive, ref, computed, inject, provide } from '../../lib/vue.esm-browser.prod.js';
import { lerNumero, fmtNum } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as E from '../servicos/estudos-servico.js';
import PosFoco from './pos-foco.js';

const tempo = (s) => E.hm(s.mf) + ' de ' + (s.est ? '≈' : '') + E.hm(s.mt);
const tabela = (x) => (x.t === 'ativ' ? 'posAtiv' : 'aulas');

// um lugar (unidade, seção ou subseção): itens na ordem e, abaixo, as seções de dentro
const PosBloco = {
  name: 'PosBloco',
  props: { b: Object, nivel: String, u: Object, secId: String, org: Boolean, prox: String },
  setup() { const ac = inject('posAc'); return { ac, tempo, fmtNum, fmtDur: E.fmtDur, nomeAula: (a) => a.nome || 'Aula ' + a.n }; },
  template: `
  <div class="pb">
    <template v-if="!org">
      <div v-if="b.itens.length" class="pb-g">
        <template v-for="x in b.itens" :key="x.id">
          <button v-if="x.t==='aula'" class="pb-q" :class="{ on: x.concluida, prox: x.id===prox }" :data-tip="nomeAula(x)" :aria-label="nomeAula(x) + (x.concluida ? ', concluída' : '')" @click="ac.aula(x)">{{ x.n }}</button>
          <button v-else class="pb-at" :class="{ on: x.obtido != null }" :aria-label="'Atividade ' + x.nome + ', vale ' + fmtNum(x.maximo) + ' pontos'" @click="ac.ativ(x)"><span>★</span>{{ fmtNum(x.maximo) }}</button>
        </template>
      </div>
      <button v-for="x in b.itens.filter((i) => i.t==='ativ')" :key="'l' + x.id" class="pb-leg" @click="ac.ativ(x)"><span>★ {{ x.nome }}</span><b v-if="x.obtido != null" class="ok">feita · {{ fmtNum(x.obtido) }}/{{ fmtNum(x.maximo) }}</b><b v-else class="pend">a fazer · {{ fmtNum(x.maximo) }} pts</b></button>
      <div v-for="s in b.subs" :key="s.id" :class="nivel==='uni' ? 'pb-sec' : 'pb-sub'">
        <div class="entre"><b>{{ s.nome }}</b><small class="suave">{{ tempo(s.st) }}{{ s.st.x ? ' · ' + fmtNum(s.st.o) + '/' + fmtNum(s.st.x) + ' pts' : '' }}</small></div>
        <PosBloco :b="s" :nivel="nivel==='uni' ? 'sec' : 'sub'" :u="u" :sec-id="s.id" :prox="prox"></PosBloco>
      </div>
      <p v-if="!b.itens.length && !b.subs.length" class="pb-vazio">Vazio. Use Organizar para adicionar.</p>
    </template>
    <template v-else>
      <div v-for="(x, i) in b.itens" :key="x.id" class="pb-it">
        <span class="cresce">{{ x.t==='ativ' ? '★ ' + x.nome + ' · ' + fmtNum(x.maximo) + ' pts' : '▢ ' + nomeAula(x) + (x.duracaoMin ? ' · ' + fmtDur(x.duracaoMin) : '') }}</span>
        <button class="btn-icone pb-c" :aria-label="'Subir ' + (x.nome || nomeAula(x))" :disabled="!i" @click="ac.ordem(b.itens, i, -1)">↑</button>
        <button class="btn-icone pb-c" :aria-label="'Descer ' + (x.nome || nomeAula(x))" :disabled="i===b.itens.length-1" @click="ac.ordem(b.itens, i, 1)">↓</button>
        <button class="btn-icone pb-c" :aria-label="'Mover ' + (x.nome || nomeAula(x)) + ' para outro lugar'" @click="ac.mover(x)">⇄</button>
        <button class="btn-icone pb-c" :aria-label="'Editar ' + (x.nome || nomeAula(x))" @click="x.t==='ativ' ? ac.ativ(x) : ac.ren(x)">✎</button>
      </div>
      <template v-for="(s, i) in b.subs" :key="s.id">
        <div class="pb-it" :class="nivel==='uni' ? 'k-sec' : 'k-sub'">
          <b class="cresce">{{ s.nome }}</b>
          <button class="btn-icone pb-c" :aria-label="'Subir ' + s.nome" :disabled="!i" @click="ac.ordem(b.subs, i, -1)">↑</button>
          <button class="btn-icone pb-c" :aria-label="'Descer ' + s.nome" :disabled="i===b.subs.length-1" @click="ac.ordem(b.subs, i, 1)">↓</button>
          <button class="btn-icone pb-c" :aria-label="'Mover ' + s.nome + ' para outro lugar'" @click="ac.mover(s)">⇄</button>
          <button class="btn-icone pb-c" :aria-label="'Editar ' + s.nome" @click="ac.ren(s)">✎</button>
        </div>
        <div class="pb-filhos"><PosBloco :b="s" :nivel="nivel==='uni' ? 'sec' : 'sub'" :u="u" :sec-id="s.id" org></PosBloco></div>
      </template>
      <div class="pb-add">
        <button class="btn" @click="ac.novo('aula', u, secId)">+ aulas</button>
        <button class="btn" @click="ac.novo('ativ', u, secId)">+ atividade</button>
        <button v-if="nivel!=='sub'" class="btn" @click="ac.novo(nivel==='uni' ? 'sec' : 'sub', u, secId)">{{ nivel==='uni' ? '+ seção' : '+ subseção' }}</button>
      </div>
    </template>
  </div>`
};

export default {
  components: { Modal, PosBloco, PosFoco },
  props: { cursoId: String, disciplinaId: String },
  setup(props) {
    const est = inject('est');
    const c = computed(() => est.calcDe(props.cursoId));
    const d = computed(() => c.value?.discs.find((x) => x.id === props.disciplinaId));
    const abertas = reactive({}), org = reactive({});
    { const u = sessionStorage.getItem('discAbrirUni'); if (u) { abertas[u] = true; sessionStorage.removeItem('discAbrirUni'); } }
    const menu = ref(false), foco = ref(false);
    const proxima = computed(() => { if (!d.value) return null; for (const u of d.value.unidades) { const a = u.ordemAulas.find((x) => !x.concluida); if (a) return { a, u }; } return null; });
    const irProxima = () => { const p = proxima.value; if (!p) return; abertas[p.u.id] = true; ac.aula(p.a); };
    const nomeAula = (a) => a.nome || `Aula ${a.n || a.ordem}`;
    const notaTxt = (x) => (x && x.maximo ? `${x.obtido != null ? fmtNum(x.obtido) : '—'}/${fmtNum(x.maximo)}` : '—');

    // Editor único (modal)
    const ed = reactive({ tipo: null, alvo: null, a: '', b: '', c: '', destinos: [] });
    const abrir = (tipo, alvo, a = '', b = '', c2 = '') => Object.assign(ed, { tipo, alvo, a: String(a ?? ''), b: String(b ?? ''), c: String(c2 ?? '') });
    const fechar = () => { ed.tipo = null; };
    const titulos = { aula: 'Aula', feita: 'Aula concluída', orgAula: 'Editar aula', ativ: 'Atividade ★', prova: 'Prova final', unidade: 'Nova unidade', renUni: 'Unidade', secao: 'Nova seção', sub: 'Nova subseção', addAulas: 'Adicionar aulas', renDisc: 'Disciplina', ren: 'Editar', pts: 'Pontos da unidade', mover: 'Mover para' };

    // todos os lugares da disciplina, para "Mover para"
    function lugares() {
      const out = [];
      d.value.unidades.forEach((u, i) => {
        const rotU = 'Unidade ' + (i + 1);
        out.push({ k: 'uni', u, sec: null, rot: u.nome === rotU ? rotU : rotU + ' · ' + u.nome });
        for (const s of u.subs) { out.push({ k: 'sec', u, sec: s, rot: rotU + ' › ' + s.nome }); for (const ss of s.subs) out.push({ k: 'sub', u, sec: ss, rot: rotU + ' › ' + s.nome + ' › ' + ss.nome }); }
      });
      return out;
    }
    const ac = {
      aula(a) { abrir(a.concluida ? 'feita' : 'aula', a, a.duracaoMin ? E.fmtDur(a.duracaoMin) : '', a.nome); },
      ativ(x) { abrir('ativ', x, x.obtido ?? '', x.maximo ?? '', x.nome); },
      novo(k, u, secId) {
        if (k === 'aula') return abrir('addAulas', { unidadeId: u.id, secaoId: secId || null });
        if (k === 'ativ') return abrir('ativ', { novo: true, unidadeId: u.id, secaoId: secId || null }, '', '', '');
        abrir(k === 'sec' ? 'secao' : 'sub', { unidadeId: u.id, paiId: secId || null });
      },
      ren(x) { if (x.t === 'aula') abrir('orgAula', x, x.duracaoMin ? E.fmtDur(x.duracaoMin) : '', x.nome); else abrir('ren', x, x.nome); },
      async ordem(lista, i, dlt) {
        const l = [...lista], j = i + dlt; if (j < 0 || j >= l.length) return;
        [l[i], l[j]] = [l[j], l[i]];
        await E.reordenar(l.map((x) => ({ t: x.t ? tabela(x) : x.disciplinaId ? 'unidades' : 'secoes', id: x.id })));
      },
      mover(x) {
        const nivel = x.t ? 'item' : x.paiId ? 'sub' : 'sec';
        const ok = (l) => nivel === 'item' || l.k !== 'sub';
        ed.destinos = lugares().filter((l) => ok(l) && l.sec?.id !== x.id).map((l) => ({ ...l, aqui: l.u.id === x.unidadeId && (l.sec?.id || null) === ((nivel === 'item' ? x.secaoId : x.paiId) || null),
          vira: nivel === 'item' ? '' : l.k === 'uni' ? (nivel === 'sub' ? 'vira seção' : '') : nivel === 'sec' ? 'vira subseção' : '' }));
        abrir('mover', { x, nivel });
      }
    };
    provide('posAc', ac);
    async function moverPara(l) {
      const { x, nivel } = ed.alvo;
      try {
        if (nivel === 'item') await E.moverItem(tabela(x), x.id, l.u.id, l.sec?.id || null);
        else await E.moverSecao(x.id, l.u.id, l.sec?.id || null);
        abertas[l.u.id] = true; org[l.u.id] = true; avisar('Movido para ' + l.rot); fechar();
      } catch (e) { avisar('Erro: ' + e.message); }
    }

    async function salvarSemConcluir() {
      const min = E.lerDuracao(ed.a, { doisPontos: 'ms' });
      if (ed.a.trim() && !(min > 0)) return avisar('Duração inválida (ex.: 08:15, 6min17s, 1h05m37s, 12m)');
      if (ed.alvo.concluida && !(min > 0)) return avisar('Aula concluída precisa ter duração');
      try { await E.editarAula(ed.alvo.id, { duracaoMin: min > 0 ? min : null, nome: ed.b.trim() }); avisar('Aula salva'); fechar(); } catch (e) { avisar('Erro: ' + e.message); }
    }
    async function salvar() {
      const t = ed.tipo, x = ed.alvo;
      if (t === 'orgAula') return salvarSemConcluir();
      try {
        if (t === 'aula' || t === 'feita') {
          const min = E.lerDuracao(ed.a, { doisPontos: 'ms' });
          if (!(min > 0)) return avisar('Informe a duração da aula (ex.: 08:15, 6min17s, 1h05m37s, 12m)');
          if (t === 'aula') await E.concluirAula(x.id, min, ed.b);
          else await E.editarAula(x.id, { duracaoMin: min, nome: ed.b.trim() });
        } else if (t === 'ativ') {
          const ob = ed.a.trim() === '' ? null : lerNumero(ed.a), mx = lerNumero(ed.b);
          if (!(mx > 0)) return avisar('Informe quantos pontos vale');
          if (ob != null && !(ob >= 0 && ob <= mx)) return avisar('Nota obtida deve estar entre 0 e o máximo');
          await E.salvarAtiv(x.novo ? { unidadeId: x.unidadeId, secaoId: x.secaoId, nome: ed.c, maximo: mx, obtido: ob } : { id: x.id, nome: ed.c || x.nome, maximo: mx, obtido: ob });
        } else if (t === 'prova') {
          const ob = ed.a.trim() === '' ? null : lerNumero(ed.a), mx = lerNumero(ed.b);
          if (!(mx > 0) && !(ob == null && ed.c)) return avisar('Informe a pontuação máxima');
          if (ob != null && !(ob >= 0 && ob <= mx)) return avisar('Nota obtida deve estar entre 0 e o máximo');
          await E.salvarProva(x.id, ob, mx > 0 ? mx : null, ed.c);
        } else if (t === 'pts') {
          const v = ed.a.trim() === '' ? null : lerNumero(ed.a);
          if (v != null && !(v > 0)) return avisar('Valor inválido');
          await E.salvarPtsUnidade(x.id, v);
        } else if (t === 'unidade') {
          const n = parseInt(ed.b || '0', 10);
          await E.salvarUnidade({ disciplinaId: props.disciplinaId, nome: ed.a, aulas: n > 0 ? n : 0 });
        } else if (t === 'renUni') {
          if (!ed.a.trim()) return avisar('Informe o nome');
          await E.salvarUnidade({ id: x.id, nome: ed.a });
        } else if (t === 'secao' || t === 'sub') {
          const n = parseInt(ed.b || '0', 10);
          await E.salvarSecao({ unidadeId: x.unidadeId, paiId: x.paiId, nome: ed.a, aulas: n > 0 ? n : 0 });
        } else if (t === 'ren') {
          if (!ed.a.trim()) return avisar('Informe o nome');
          await E.salvarSecao({ id: x.id, nome: ed.a });
        } else if (t === 'addAulas') {
          const n = parseInt(ed.a || '0', 10);
          if (!(n > 0 && n <= 100)) return avisar('Quantidade de 1 a 100');
          for (let i = 0; i < n; i++) await E.adicionarAula(x.unidadeId, x.secaoId, '');
        } else if (t === 'renDisc') {
          if (!ed.a.trim()) return avisar('Informe o nome');
          await E.salvarDisciplina({ id: props.disciplinaId, nome: ed.a });
        }
        fechar();
      } catch (e) { avisar('Erro: ' + e.message); }
    }
    async function desmarcar() { await E.desmarcarAula(ed.alvo.id); fechar(); }
    const pergunta = (titulo, texto) => confirmar({ titulo, texto, ok: 'Excluir', perigo: true });
    async function excluirAula() { if (await pergunta('Excluir esta aula?', 'Ela sai da contagem da unidade.')) { await E.excluirAula(ed.alvo.id); fechar(); } }
    async function excluirAtiv() { if (await pergunta(`Excluir “${ed.alvo.nome}”?`, 'A atividade e a nota dela saem da contagem.')) { await E.excluirAtiv(ed.alvo.id); fechar(); } }
    async function excluirUni() { if (await pergunta(`Excluir “${ed.alvo.nome}”?`, 'A unidade e as aulas dela saem da contagem.')) { await E.excluirUnidade(ed.alvo.id); fechar(); } }
    async function excluirSec() { const s = ed.alvo; if (await pergunta(`Excluir “${s.nome}”?`, 'Vão junto as subseções, aulas e atividades de dentro.')) { await E.excluirSecao(s.id); fechar(); } }
    async function excluirDisc() { menu.value = false; if (await pergunta(`Excluir a disciplina “${d.value.nome}”?`, 'Unidades, aulas e notas dela saem do plano. As sessões de estudo continuam no histórico.')) { await E.excluirDisciplina(props.disciplinaId); est.voltar(); } }
    const ordemUni = (i, dlt) => ac.ordem(d.value.unidades, i, dlt);
    const alternarOrg = (u) => { org[u.id] = !org[u.id]; abertas[u.id] = true; };
    return { tempo, foco, org, alternarOrg, ordemUni, moverPara, excluirAtiv, excluirSec, salvarSemConcluir, menu, proxima, irProxima, est, c, d, abertas, nomeAula, notaTxt, ed, abrir, fechar, titulos, salvar, desmarcar, excluirAula, excluirUni, excluirDisc, hm: E.hm, fmtNum };
  },
  template: `
  <div v-if="d" class="pilha disc" @click="menu=false">
    <div class="entre"><button class="btn-voltar" @click="est.voltar()">‹ {{ cursoId==='pos-puc' ? 'Pós' : 'Voltar' }}</button><button class="btn primario" @click.stop="foco=true">⏱ Foco</button></div>
    <div class="disc-cab">
      <div class="anel" :style="{ '--p': d.pct }"><div><b class="num">{{ d.pct }}%</b><small>conteúdo</small></div></div>
      <div class="cresce"><h2>{{ d.ordem }}. {{ d.nome }}</h2><small class="suave" :class="{ okt: d.situacao==='Aprovado', alerta: d.situacao.startsWith('Abaixo') }">{{ d.situacao }} · {{ d.feitas }}/{{ d.total }} aulas</small></div>
      <div class="aj-mais" @click.stop>
        <button class="btn-icone" aria-label="Opções da disciplina" @click="menu=!menu">⋯</button>
        <div v-if="menu" class="aj-menu"><button @click="menu=false; abrir('renDisc', null, d.nome)">Renomear</button><button class="perigo" @click="excluirDisc">Excluir disciplina</button></div>
      </div>
    </div>
    <div class="trio">
      <div class="mini-cartao"><small>Tempo das aulas</small><b>{{ tempo(d.st) }}</b><small class="suave" v-if="d.st.est">≈ estimado pela média</small></div>
      <div class="mini-cartao"><small>Pontos</small><b>{{ fmtNum(d.st.o) }} de {{ fmtNum(d.st.x) }}</b><small class="suave">nota {{ d.nota.maximo ? d.nota.pct + '%' : '—' }} · mín. {{ c.curso.notaMin || 60 }}%</small></div>
      <div class="mini-cartao"><small>Seu tempo real</small><b>{{ hm(d.realMin) }}</b><small class="suave">pelo cronômetro</small></div>
    </div>
    <button v-if="proxima" class="pos-continuar" @click="irProxima">
      <span class="pos-cont-ico">✓</span>
      <span class="cresce"><small>Próxima aula</small><b>{{ proxima.u.nome }} · {{ nomeAula(proxima.a) }}</b><small class="suave">toque para concluir</small></span><span class="suave">›</span>
    </button>
    <p class="dica">Toque num quadrado para concluir a aula. ★ é atividade que vale pontos. ≈ é tempo estimado pela média das aulas com duração.</p>

    <section v-for="(u, i) in d.unidades" :key="u.id" class="pu">
      <header class="pu-cab">
        <div class="entre"><span class="pu-tag">{{ org[u.id] ? 'ORGANIZAR · ' : '' }}UNIDADE {{ i + 1 }}</span>
          <span class="pu-bts"><template v-if="org[u.id]"><button class="btn-icone pb-c" :aria-label="'Subir ' + u.nome" :disabled="!i" @click="ordemUni(i, -1)">↑</button><button class="btn-icone pb-c" :aria-label="'Descer ' + u.nome" :disabled="i===d.unidades.length-1" @click="ordemUni(i, 1)">↓</button><button class="btn-icone pb-c" :aria-label="'Editar ' + u.nome" @click="abrir('renUni', u, u.nome)">✎</button></template>
            <button class="btn" :class="{ primario: org[u.id] }" @click="alternarOrg(u)">{{ org[u.id] ? 'Pronto' : 'Organizar' }}</button>
            <button v-if="!org[u.id]" class="btn-icone" :aria-expanded="!!abertas[u.id]" :aria-label="(abertas[u.id] ? 'Recolher ' : 'Abrir ') + u.nome" @click="abertas[u.id] = !abertas[u.id]">{{ abertas[u.id] ? '▴' : '▾' }}</button></span></div>
        <button class="pu-nome" @click="abertas[u.id] = !abertas[u.id]">{{ u.nome }}</button>
        <span class="barra"><i :style="{ width: u.st.pct + '%' }"></i></span>
        <div class="entre"><small class="suave">{{ u.st.f }}/{{ u.st.a }} aulas · {{ tempo(u.st) }}</small><button class="pu-pts" @click="abrir('pts', u, u.pts ?? '')">Atividades: {{ fmtNum(u.st.o) }} de {{ fmtNum(u.st.x) }} pts{{ u.pts ? '' : ' (soma)' }}</button></div>
      </header>
      <div v-if="abertas[u.id] || org[u.id]" class="pu-corpo">
        <PosBloco :b="u" nivel="uni" :u="u" :sec-id="null" :org="!!org[u.id]" :prox="proxima && proxima.a.id"></PosBloco>
        <p v-if="org[u.id]" class="dica">↑↓ mudam a ordem. ⇄ leva para outro lugar e troca seção por subseção. ✎ muda o nome e o tempo da aula, renomeia ou exclui.</p>
      </div>
    </section>
    <button class="btn-tracejado" @click="abrir('prova', d, d.prova?.obtido ?? '', d.prova?.maximo ?? '', d.dataProva || '')">{{ d.prova && d.prova.maximo ? 'Prova final: ' + notaTxt(d.prova) : 'Prova final: definir data e nota' }}{{ d.dataProva ? ' · ' + d.dataProva.split('-').reverse().join('/') : '' }}</button>
    <button class="btn-tracejado" @click="abrir('unidade', null, '', '')">+ Unidade</button>

    <PosFoco v-if="foco" :curso-id="cursoId" :disciplina-id="disciplinaId" @fechar="foco=false"></PosFoco>
    <Modal v-if="ed.tipo" :titulo="titulos[ed.tipo]" @fechar="fechar">
      <template v-if="ed.tipo==='aula' || ed.tipo==='feita' || ed.tipo==='orgAula'">
        <label class="campo">Duração da aula (ex.: 08:15 = 8 min 15 s · 6min17s · 1h05m37s · 12m) <input v-model="ed.a" autofocus @keyup.enter="salvar"></label>
        <label class="campo">Nome (opcional) <input v-model="ed.b" :placeholder="nomeAula(ed.alvo)"></label>
        <p class="dica ajuda">Tempo do vídeo/material. Sem duração, a aula entra no total pela média (≈).</p>
        <div class="acoes"><button v-if="ed.tipo==='feita'" class="btn" @click="desmarcar">Desmarcar</button><button class="btn perigo" @click="excluirAula">Excluir</button><span class="espaco"></span><button v-if="ed.tipo==='aula'" class="btn" @click="salvarSemConcluir">Só salvar</button><button class="btn primario" @click="salvar">{{ ed.tipo==='aula' ? '✓ Concluir' : 'Salvar' }}</button></div>
      </template>
      <template v-else-if="ed.tipo==='ativ'">
        <label class="campo">Nome <input v-model="ed.c" placeholder="ex.: U3 · Quiz 1" :autofocus="ed.alvo.novo"></label>
        <div class="grade-2"><label class="campo">Nota obtida <input v-model="ed.a" inputmode="decimal" placeholder="vazio = a fazer"></label><label class="campo">Vale quantos pontos <input v-model="ed.b" inputmode="decimal"></label></div>
        <div class="acoes"><button v-if="!ed.alvo.novo" class="btn perigo" @click="excluirAtiv">Excluir</button><span class="espaco"></span><button class="btn" @click="fechar">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
      </template>
      <template v-else-if="ed.tipo==='prova'">
        <div class="grade-2"><label class="campo">Nota obtida <input v-model="ed.a" inputmode="decimal" placeholder="vazio = não feita" autofocus></label><label class="campo">Pontuação máxima <input v-model="ed.b" inputmode="decimal"></label></div>
        <label class="campo">Data da prova <input type="date" v-model="ed.c"></label>
        <div class="acoes"><button class="btn" @click="fechar">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
      </template>
      <template v-else-if="ed.tipo==='pts'">
        <p class="dica">Soma das atividades de dentro: <b>{{ fmtNum(ed.alvo.soma) }} pts</b>.</p>
        <label class="campo">Valor da unidade (vazio = usar a soma) <input v-model="ed.a" inputmode="decimal" autofocus @keyup.enter="salvar"></label>
        <div class="acoes"><button class="btn" @click="fechar">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
      </template>
      <template v-else-if="ed.tipo==='mover'">
        <div class="pilha-p"><button v-for="l in ed.destinos" :key="l.rot" class="btn pb-dest" :class="{ aqui: l.aqui }" :disabled="l.aqui" @click="moverPara(l)"><span>{{ l.rot }}</span><small v-if="l.aqui">📍 você está aqui</small><small v-else-if="l.vira">{{ l.vira }}</small></button></div>
        <p v-if="!ed.destinos.length" class="dica">Não há outro lugar possível.</p>
        <div class="acoes"><button class="btn" @click="fechar">Cancelar</button></div>
      </template>
      <template v-else-if="ed.tipo==='unidade' || ed.tipo==='secao' || ed.tipo==='sub'">
        <label class="campo">Nome (opcional) <input v-model="ed.a" :placeholder="ed.tipo==='unidade' ? 'Unidade ' + (d.unidades.length + 1) : ed.tipo==='sub' ? 'Subseção' : 'Seção'" autofocus></label>
        <label class="campo">Nº de aulas (cria Aula 1…N) <input v-model="ed.b" inputmode="numeric"></label>
        <div class="acoes"><button class="btn" @click="fechar">Cancelar</button><button class="btn primario" @click="salvar">Criar</button></div>
      </template>
      <template v-else-if="ed.tipo==='addAulas'">
        <label class="campo">Quantas aulas? <input v-model="ed.a" inputmode="numeric" autofocus @keyup.enter="salvar"></label>
        <div class="acoes"><button class="btn" @click="fechar">Cancelar</button><button class="btn primario" @click="salvar">Adicionar</button></div>
      </template>
      <template v-else>
        <label class="campo">Nome <input v-model="ed.a" autofocus @keyup.enter="salvar"></label>
        <div class="acoes"><button v-if="ed.tipo==='renUni'" class="btn perigo" @click="excluirUni">Excluir unidade</button><button v-else-if="ed.tipo==='ren'" class="btn perigo" @click="excluirSec">Excluir</button><span class="espaco"></span><button class="btn" @click="fechar">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
      </template>
    </Modal>
  </div>
  <p v-else class="vazio">Disciplina não encontrada.</p>`
};
