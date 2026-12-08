// Estudos › Atividades (antes “Leituras”): lista pessoal (livros, filmes, séries, cursos, lugares, outros) com status, progresso e nota.
import { reactive, ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as P from '../servicos/pessoal-servico.js';
import { lerHoras, fmtHoras } from '../servicos/estudos-servico.js';
import { imagensVivas, ImagemPicker } from '../servicos/imagens-servico.js';

const ICO = { livro: '📚', filme: '🎬', serie: '📺', curso: '🎓', lugar: '📍', outro: '✨' };
const CURTO = { quero: 'Quero', andamento: 'Agora', concluido: 'Feitos', abandonado: 'Parei' };

export default {
  components: { Modal, ImagemPicker },
  setup() {
    const imgs = imagensVivas(), picker = ref(null); // capa / foto de cada item (galeria, câmera ou link)
    const itens = vivo(() => db.pLeituras.toArray(), []);
    const tipo = ref(sessionStorage.getItem('leitTipo') || ''), status = ref(sessionStorage.getItem('leitStatus') || 'andamento');
    const irTipo = (k) => { tipo.value = k; sessionStorage.setItem('leitTipo', k); };
    const irStatus = (k) => { status.value = k; sessionStorage.setItem('leitStatus', k); };
    const vivos = computed(() => itens.value.filter((l) => !l.excluido));
    const contagem = computed(() => Object.fromEntries(Object.keys(P.STATUS_LEIT).map((s) => [s, vivos.value.filter((l) => l.status === s && (!tipo.value || l.tipo === tipo.value)).length])));
    const lista = computed(() => vivos.value.filter((l) => l.status === status.value && (!tipo.value || l.tipo === tipo.value))
      .sort((a, b) => status.value === 'concluido' ? (b.fim || '').localeCompare(a.fim || '') : (b.atualizadoEm || '').localeCompare(a.atualizadoEm || '')));
    const ed = reactive({ aberto: false, v: {} });
    function novo() { Object.assign(ed, { aberto: true, v: { titulo: '', tipo: tipo.value || 'livro', status: status.value === 'concluido' ? 'concluido' : status.value, detalhe: '', link: '', paginas: '', paginaAtual: '', nota: 0, comentario: '' } }); }
    function editar(l) { Object.assign(ed, { aberto: true, v: { horas: fmtHoras(l.horas), comLavinia: !!l.comLavinia, id: l.id, titulo: l.titulo, tipo: l.tipo, status: l.status, detalhe: l.detalhe || '', link: l.link || '', paginas: l.paginas ? String(l.paginas) : '', paginaAtual: l.paginaAtual ? String(l.paginaAtual) : '', nota: l.nota || 0, comentario: l.comentario || '' } }); }
    async function salvar() {
      const v = ed.v;
      if (!v.titulo.trim()) return avisar('Informe o título');
      const paginas = v.paginas ? parseInt(v.paginas, 10) : null, paginaAtual = v.paginaAtual ? parseInt(v.paginaAtual, 10) : 0;
      if (v.tipo === 'livro' && paginas && paginaAtual > paginas) return avisar('Página atual maior que o total');
      const horas = lerHoras(v.horas); if (Number.isNaN(horas)) return avisar('Horas: use 1h50min, 50min ou 2,5');
      await P.salvarLeitura({ ...v, paginas, paginaAtual, horas }); ed.aberto = false; avisar('Salvo');
    }
    async function excluir() { if (!(await confirmar({ titulo: `Excluir “${ed.v.titulo}”?`, ok: 'Excluir', perigo: true }))) return; await P.excluirLeitura(ed.v.id); ed.aberto = false; avisar('Excluído'); }
    const pg = reactive({ aberto: false, l: null, valor: '' });
    const abrirPag = (l) => Object.assign(pg, { aberto: true, l, valor: String(l.paginaAtual || 0) });
    async function salvarPag() {
      const n = parseInt(pg.valor, 10);
      if (!(n >= 0)) return avisar('Página inválida');
      const fim = await P.avancarPaginas(pg.l, n - (pg.l.paginaAtual || 0)); pg.aberto = false;
      if (fim) { avisar('Última página! Marque como concluído e dê sua nota.'); editar({ ...pg.l, paginaAtual: n, status: 'concluido' }); ed.v.status = 'concluido'; }
    }
    // desafios do ano (Fase 6)
    const desLista = vivo(() => P.lerDesafiosHob(), []);
    const desafios = computed(() => desLista.value.filter((d) => d.ano === ano).map((d) => ({ ...d, prog: P.progressoDesafio(d, vivos.value) })));
    const des = reactive({ aberto: false, nome: '', tipo: 'livro', alvo: '12', comLavinia: false });
    const novoDesafio = () => Object.assign(des, { aberto: true, nome: '', tipo: tipo.value || 'livro', alvo: '12', comLavinia: false });
    async function salvarDesafio() {
      const alvo = parseInt(des.alvo, 10); if (!des.nome.trim()) return avisar('Dê um nome ao desafio'); if (!(alvo > 0)) return avisar('Informe a quantidade');
      await P.salvarDesafiosHob([...desLista.value, { id: crypto.randomUUID(), nome: des.nome.trim(), tipo: des.tipo, alvo, comLavinia: des.comLavinia, ano }]); des.aberto = false; avisar('Desafio criado');
    }
    async function apagarDesafio(d) { if (await confirmar({ titulo: 'Remover desafio?', texto: d.nome, ok: 'Remover', perigo: true })) await P.salvarDesafiosHob(desLista.value.filter((x) => x.id !== d.id)); }
    // resumo do ano e ações rápidas
    const ano = new Date().getFullYear().toString();
    const resumo = computed(() => { const c = vivos.value.filter((l) => l.status === 'concluido' && (l.fim || '').startsWith(ano)); const notas = c.filter((l) => l.nota).map((l) => l.nota); const pags = vivos.value.filter((l) => l.tipo === 'livro').reduce((a, l) => a + ((l.status === 'concluido' && (l.fim || '').startsWith(ano)) ? (l.paginas || 0) : (l.status === 'andamento' ? (l.paginaAtual || 0) : 0)), 0); const horas = vivos.value.filter((l) => (l.tipo === 'filme' || l.tipo === 'serie') && ((l.fim || l.inicio || '').startsWith(ano) || l.status === 'andamento')).reduce((a, l) => a + (+l.horas || (l.tipo === 'filme' && l.status === 'concluido' ? 2 : 0)), 0); return { horas: Math.round(horas), n: c.length, livros: c.filter((l) => l.tipo === 'livro').length, pags, media: notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1).replace('.', ',') : '—' }; });
    const porAno = computed(() => { if (status.value !== 'concluido') return null; const g = {}; for (const l of lista.value) (g[(l.fim || '????').slice(0, 4)] ||= []).push(l); return Object.entries(g).sort((a, b) => b[0].localeCompare(a[0])); });
    async function mais10(l) { const fim = await P.avancarPaginas(l, 10); if (fim) { avisar('Última página! Dê sua nota.'); editar({ ...l, paginaAtual: l.paginas, status: 'concluido' }); ed.v.status = 'concluido'; } }
    async function comecar(l) { await P.salvarLeitura({ ...l, status: 'andamento' }); avisar('Começou: ' + l.titulo); }
    const fd = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
    const abrirLink = (u) => window.open(u, '_blank', 'noopener');
    return { imgs, picker, desafios, des, novoDesafio, salvarDesafio, apagarDesafio, ICO, CURTO, resumo, porAno, mais10, comecar, ano, tipo, status, irTipo, irStatus, contagem, lista, ed, novo, editar, salvar, excluir, pg, abrirPag, salvarPag, fd, abrirLink, TIPOS: P.TIPOS_LEIT, STATUS: P.STATUS_LEIT };
  },
  template: `
  <div class="pilha hobbies">
    <div class="hob-resumo">
      <div><b class="num">{{ resumo.n }}</b><small>concluídos em {{ ano }}</small></div>
      <div><b class="num">{{ resumo.pags.toLocaleString('pt-BR') }}</b><small>páginas lidas</small></div>
      <div><b class="num">{{ resumo.horas }}h</b><small>de filmes e séries</small></div>
      <div><b class="num">{{ resumo.media }}</b><small>nota média ★</small></div>
    </div>
    <div class="hob-tipos"><button :class="{ ativo: !tipo }" @click="irTipo('')"><span>✦</span>Todos</button><button v-for="(n,k) in TIPOS" :key="k" :class="{ ativo: tipo===k }" @click="irTipo(k)" :aria-label="n"><span>{{ ICO[k] }}</span>{{ n }}</button></div>
    <div class="seg-visao hob-status"><button v-for="(n,k) in STATUS" :key="k" :class="{ ativo: status===k }" @click="irStatus(k)">{{ CURTO[k] }} <small>{{ contagem[k] }}</small></button><button :class="{ ativo: status==='desafios' }" @click="irStatus('desafios')">Desafios <small>{{ desafios.length }}</small></button></div>
    <section v-if="status==='desafios'" class="f3-card"><div class="f3-cab"><span class="tj-et">DESAFIOS DE {{ ano }}</span><button class="fc-link" @click="novoDesafio">+ desafio</button></div>
      <p v-if="!desafios.length" class="dica">Ex.: 12 livros no ano, 1 filme por semana com a Lavinia (52), 3 séries.</p>
      <div v-for="d in desafios" :key="d.id" class="hob-des"><div class="f3-cab"><b>{{ d.nome }}</b><small>{{ d.prog }} de {{ d.alvo }}{{ d.prog >= d.alvo ? ' ✓' : '' }}</small></div>
        <span class="e5y-bar"><i :style="{ width: Math.min(100, d.prog / d.alvo * 100) + '%' }"></i></span>
        <small>{{ d.tipo ? TIPOS[d.tipo] : 'qualquer tipo' }}{{ d.comLavinia ? ' · só com a Lavinia' : '' }} · <button class="fc-link" @click="apagarDesafio(d)">remover</button></small></div></section>
    <div v-if="!lista.length && status!=='desafios'" class="caixa pilha cur-vazio"><span class="cur-vazio-ico">{{ tipo ? ICO[tipo] : '✨' }}</span><b>Nada aqui ainda</b><p class="suave">Livros, filmes, séries, cursos e lugares que você quer, está fazendo ou já fez.</p><button class="btn primario" @click="novo">+ Adicionar</button></div>
    <template v-if="porAno">
      <section v-for="[a, itens] in porAno" :key="a" class="pilha-p"><h3 class="rotulo">{{ a }} <span class="suave">· {{ itens.length }}</span></h3>
        <div class="met-grade"><template v-for="l in itens" :key="l.id"><div class="hob-card" :class="'t-' + l.tipo">
          <div class="hob-topo">
            <button v-if="imgs['hob:' + l.id]" class="hob-capa" :style="{ backgroundImage: 'url(' + imgs['hob:' + l.id] + ')' }" :aria-label="'Trocar a capa de ' + l.titulo" @click="picker = l"></button>
            <button v-else class="hob-ico hob-ico-b" :aria-label="'Pôr capa em ' + l.titulo" @click="picker = l">{{ ICO[l.tipo] }}<i>+ capa</i></button>
            <button class="cresce pilha-p btn-sem hob-info" @click="editar(l)"><b>{{ l.titulo }}</b><small class="suave">{{ TIPOS[l.tipo] }}{{ l.detalhe ? ' · ' + l.detalhe : '' }}</small></button>
            <span v-if="l.nota" class="estrelas hob-est" :aria-label="l.nota + ' de 5'">{{ '★'.repeat(l.nota) }}<i>{{ '★'.repeat(5 - l.nota) }}</i></span>
          </div>
          <template v-if="l.tipo==='livro' && l.paginas && l.status==='andamento'">
            <span class="met-barra"><i :style="{ width: Math.round((l.paginaAtual||0) / l.paginas * 100) + '%' }"></i></span>
            <div class="entre"><button class="btn-link" @click="abrirPag(l)">pág. {{ l.paginaAtual || 0 }} de {{ l.paginas }} · {{ Math.round((l.paginaAtual||0) / l.paginas * 100) }}%</button><button class="btn mini primario" @click="mais10(l)">+10 pág.</button></div>
          </template>
          <div v-if="l.status==='quero'" class="entre"><small class="suave">{{ l.tipo==='livro' && l.paginas ? l.paginas + ' páginas' : 'Na sua lista' }}</small><button class="btn mini primario" @click="comecar(l)">▶ Começar</button></div>
          <p v-if="l.comentario" class="leit-coment">“{{ l.comentario }}”</p>
          <span v-if="l.status==='concluido' && l.fim" class="dica">Concluído em {{ fd(l.fim) }}{{ l.inicio ? ' · começou ' + fd(l.inicio) : '' }}</span>
          <button v-if="l.link" class="btn-link esq" @click="abrirLink(l.link)">Abrir link ↗</button>
        </div></template></div></section>
    </template>
    <div v-else class="met-grade"><template v-for="l in lista" :key="l.id"><div class="hob-card" :class="'t-' + l.tipo">
          <div class="hob-topo">
            <button v-if="imgs['hob:' + l.id]" class="hob-capa" :style="{ backgroundImage: 'url(' + imgs['hob:' + l.id] + ')' }" :aria-label="'Trocar a capa de ' + l.titulo" @click="picker = l"></button>
            <button v-else class="hob-ico hob-ico-b" :aria-label="'Pôr capa em ' + l.titulo" @click="picker = l">{{ ICO[l.tipo] }}<i>+ capa</i></button>
            <button class="cresce pilha-p btn-sem hob-info" @click="editar(l)"><b>{{ l.titulo }}</b><small class="suave">{{ TIPOS[l.tipo] }}{{ l.detalhe ? ' · ' + l.detalhe : '' }}</small></button>
            <span v-if="l.nota" class="estrelas hob-est" :aria-label="l.nota + ' de 5'">{{ '★'.repeat(l.nota) }}<i>{{ '★'.repeat(5 - l.nota) }}</i></span>
          </div>
          <template v-if="l.tipo==='livro' && l.paginas && l.status==='andamento'">
            <span class="met-barra"><i :style="{ width: Math.round((l.paginaAtual||0) / l.paginas * 100) + '%' }"></i></span>
            <div class="entre"><button class="btn-link" @click="abrirPag(l)">pág. {{ l.paginaAtual || 0 }} de {{ l.paginas }} · {{ Math.round((l.paginaAtual||0) / l.paginas * 100) }}%</button><button class="btn mini primario" @click="mais10(l)">+10 pág.</button></div>
          </template>
          <div v-if="l.status==='quero'" class="entre"><small class="suave">{{ l.tipo==='livro' && l.paginas ? l.paginas + ' páginas' : 'Na sua lista' }}</small><button class="btn mini primario" @click="comecar(l)">▶ Começar</button></div>
          <p v-if="l.comentario" class="leit-coment">“{{ l.comentario }}”</p>
          <span v-if="l.status==='concluido' && l.fim" class="dica">Concluído em {{ fd(l.fim) }}{{ l.inicio ? ' · começou ' + fd(l.inicio) : '' }}</span>
          <button v-if="l.link" class="btn-link esq" @click="abrirLink(l.link)">Abrir link ↗</button>
        </div></template></div>
    <button class="fab" @click="novo" aria-label="Adicionar">+</button>
    <ImagemPicker v-if="picker" :chave="'hob:' + picker.id" :titulo="'Capa de ' + picker.titulo" :tem-imagem="!!imgs['hob:' + picker.id]" @fechar="picker=null"></ImagemPicker>
    <Modal v-if="ed.aberto" :titulo="ed.v.id ? 'Editar' : 'Adicionar'" @fechar="ed.aberto=false">
      <label class="campo">Título <input v-model="ed.v.titulo"></label>
      <div class="grade-2">
        <label class="campo">Tipo <select v-model="ed.v.tipo"><option v-for="(n,k) in TIPOS" :key="k" :value="k">{{ n }}</option></select></label>
        <label class="campo">Status <select v-model="ed.v.status"><option v-for="(n,k) in STATUS" :key="k" :value="k">{{ n }}</option></select></label>
      </div>
      <label class="campo">{{ ed.v.tipo==='livro' ? 'Autor' : ed.v.tipo==='lugar' ? 'Cidade / país' : 'Detalhe (opcional)' }} <input v-model="ed.v.detalhe"></label>
      <div v-if="ed.v.tipo==='livro'" class="grade-2">
        <label class="campo">Total de páginas <input v-model="ed.v.paginas" inputmode="numeric"></label>
        <label v-if="ed.v.status!=='concluido'" class="campo">Página atual <input v-model="ed.v.paginaAtual" inputmode="numeric"></label>
      </div>
      <div v-if="ed.v.status==='concluido'" class="campo"><span>Nota</span><div class="estrelas-ed"><button v-for="n in 5" :key="n" :class="{ on: n <= ed.v.nota }" :aria-label="n + ' estrelas'" @click="ed.v.nota = ed.v.nota===n ? 0 : n">★</button></div></div>
      <label v-if="ed.v.status==='concluido'" class="campo">Por que essa nota? (opcional) <textarea v-model="ed.v.comentario" maxlength="280" rows="3" placeholder="Uma frase curta sobre o que achou"></textarea><small class="suave">{{ (ed.v.comentario || '').length }}/280</small></label>
      <label v-if="ed.v.tipo==='filme' || ed.v.tipo==='serie'" class="campo">Horas assistidas (opcional) <input v-model="ed.v.horas" placeholder="Ex.: 1h50min"></label>
      <label v-if="['filme','serie','livro','lugar','outro'].includes(ed.v.tipo)" class="campo campo-check"><input v-model="ed.v.comLavinia" type="checkbox"> Com a Lavinia</label>
      <label class="campo">Link (opcional) <input v-model="ed.v.link" inputmode="url"></label>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
    <Modal v-if="des.aberto" titulo="Novo desafio do ano" @fechar="des.aberto=false">
      <label class="campo">Nome <input v-model="des.nome" placeholder="Ex.: 12 livros em 2027"></label>
      <label class="campo">Conta só <select v-model="des.tipo"><option value="">qualquer tipo</option><option v-for="(n,k) in TIPOS" :key="k" :value="k">{{ n }}</option></select></label>
      <label class="campo">Quantos concluídos no ano <input v-model="des.alvo" inputmode="numeric"></label>
      <label class="campo campo-check"><input v-model="des.comLavinia" type="checkbox"> Só os feitos com a Lavinia</label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="des.aberto=false">Cancelar</button><button class="btn primario" @click="salvarDesafio">Salvar</button></div>
    </Modal>
    <Modal v-if="pg.aberto" :titulo="pg.l.titulo" @fechar="pg.aberto=false">
      <label class="campo">Estou na página (de {{ pg.l.paginas }}) <input v-model="pg.valor" inputmode="numeric" autofocus @keyup.enter="salvarPag"></label>
      <div class="acoes"><button class="btn" @click="pg.aberto=false">Cancelar</button><button class="btn primario" @click="salvarPag">Salvar</button></div>
    </Modal>
  </div>`
};
