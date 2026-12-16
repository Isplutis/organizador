// Estudos › Metas: metas pessoais automáticas (dados do app) ou manuais, com prazo anual, trimestral, mensal ou livre.
import { reactive, ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { lerNumero, fmtNum } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as F from '../servicos/fin-servico.js';
import * as P from '../servicos/pessoal-servico.js';
import { metasVivas } from '../servicos/metas-vivas.js';
import { imagensVivas, ImagemPicker } from '../servicos/imagens-servico.js';

const PERIODOS = { ano: 'Ano', trimestre: 'Trimestre', mes: 'Mês', livre: 'Livre' };
const ICONES = { estudo: '⏱', duo: '🔥', agua: '💧', rotina: '✅', leituras: '📚', caixinha: '💰', manual: '✍️', pos: '🎓', posDias: '📘', atividade: '✅', chamado: '📻' };
const GRUPOS = Object.keys(P.PRAZOS); // curto, medio, longo (Encomendas, Contratos, Juramentos)
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export default {
  components: { Modal, ImagemPicker },
  setup() {
    const imgs = imagensVivas(), picker = ref(null); // foto da meta (cartão no estilo "Meu sonho")
    const { hoje, metas, lista, caixas, finLiberado, atividades, jCh } = metasVivas();
    const filtro = ref('ativas');
    const ativas = computed(() => lista.value.filter((m) => m.estado !== 'concluida' && m.estado !== 'encerrada').sort((a, b) => a.fim.localeCompare(b.fim)));
    const concluidas = computed(() => lista.value.filter((m) => m.estado === 'concluida').sort((a, b) => (b.concluidaEm || b.fim).localeCompare(a.concluidaEm || a.fim)));
    const encerradas = computed(() => lista.value.filter((m) => m.estado === 'encerrada').sort((a, b) => b.fim.localeCompare(a.fim)));
    // busca, filtro por prazo, ordenação e grupos que recolhem (Fase 6)
    const busca = ref(''), fPrazo = ref(''), ordem = ref(localStorage.getItem('metasOrdem') || 'prazo');
    const recolhidos = ref((() => { try { return JSON.parse(localStorage.getItem('metasRecolhidos')) || []; } catch { return []; } })());
    const alternarGrupo = (k) => { recolhidos.value = recolhidos.value.includes(k) ? recolhidos.value.filter((x) => x !== k) : [...recolhidos.value, k]; try { localStorage.setItem('metasRecolhidos', JSON.stringify(recolhidos.value)); } catch { /* sem armazenamento */ } };
    const mudarOrdem = (v) => { ordem.value = v; try { localStorage.setItem('metasOrdem', v); } catch { /* sem armazenamento */ } };
    const passa = (m) => { const q = norm(busca.value.trim()); return !q || norm(m.nome).includes(q); };
    const ordenar = (L) => [...L].sort(ordem.value === 'progresso' ? (a, b) => (b.pct || 0) - (a.pct || 0) : ordem.value === 'nome' ? (a, b) => a.nome.localeCompare(b.nome, 'pt-BR') : (a, b) => a.fim.localeCompare(b.fim));
    const grupos = computed(() => GRUPOS.filter((k) => !fPrazo.value || fPrazo.value === k).map((k) => ({ k, ...P.PRAZOS[k], itens: ordenar(ativas.value.filter((m) => m.prazo === k && passa(m))) })).filter((g) => g.itens.length));
    async function combinadas() { const n = await P.usarMetasCombinadas(); avisar(n ? `${n} metas de 2027 adicionadas` : 'As metas combinadas já estão aqui'); }
    const visiveis = computed(() => (filtro.value === 'concluidas' ? concluidas.value : encerradas.value).filter(passa));
    const icone = (m) => (m.tipo === 'manual' ? ICONES.manual : ICONES[m.fonte] || '🎯');
    // quanto falta e em que ritmo para bater no prazo
    function ritmo(m) {
      if (m.estado === 'concluida' || m.estado === 'encerrada' || m.estado === 'aguardando' || m.bloqueado) return '';
      if (m.estado === 'futura') return 'começa em ' + fd(m.inicio).slice(0, 5);
      if (m.fonte === 'rotina') return m.atual >= m.alvo ? 'acima do alvo' : `faltam ${m.alvo - m.atual} pts na média`;
      const falta = Math.max(0, m.alvo - m.atual), dias = Math.max(1, m.restamDias + 1), ps = P.passoSemana(m); // v2.32.0: passo da semana
      if (m.unidade === 'dias') return falta > dias ? `faltam ${fmtNum(falta)} dias e restam ${dias} no prazo: não dá mais para bater` : `faltam ${fmtNum(falta)} ${falta === 1 ? 'dia' : 'dias'} · passo da semana: ${ps} ${ps === 1 ? 'dia' : 'dias'}`;
      return `faltam ${fmtV(m, falta)}` + (ps ? ` · passo da semana: ${m.unidade === 'h' ? hmH(ps) : fmtV(m, ps)}` : '');
    }
    const hmH = (h) => { const min = Math.round(h * 60); return min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min} min`; };

    const ed = reactive({ aberto: false, v: {} });
    const anoAtual = hoje.slice(0, 4), triAtual = String(Math.floor((+hoje.slice(5, 7) - 1) / 3) + 1);
    function nova() { Object.assign(ed, { aberto: true, v: { nome: '', tipo: 'auto', fonte: 'estudo', caixinhaId: '', filtroTipo: '', ref: '', alvo: '', unidade: '', periodo: 'ano', ano: anoAtual, tri: triAtual, mes: hoje.slice(0, 7), inicio: hoje, fim: '' } }); }
    function editar(m) { Object.assign(ed, { aberto: true, v: { id: m.id, nome: m.nome, tipo: m.tipo, fonte: m.fonte || 'estudo', caixinhaId: m.caixinhaId || '', filtroTipo: m.filtroTipo || '', ref: m.ref || '', alvo: String(m.alvo).replace('.', ','), unidade: m.unidade, periodo: m.periodo, ano: m.inicio.slice(0, 4), tri: String(Math.floor((+m.inicio.slice(5, 7) - 1) / 3) + 1), mes: m.inicio.slice(0, 7), inicio: m.inicio, fim: m.fim } }); }
    async function salvar() {
      const v = ed.v, alvo = lerNumero(v.alvo);
      if (!v.nome.trim()) return avisar('Informe o nome');
      if (!(alvo > 0)) return avisar('Informe o alvo');
      if (v.tipo === 'auto' && v.fonte === 'caixinha' && !v.caixinhaId) return avisar(finLiberado ? 'Escolha a caixinha' : 'Abra Finanças (senha) para escolher a caixinha');
      if (v.fonte === 'ccRating' && !v.ref) v.ref = 'rapida';
      if (v.tipo === 'auto' && P.FONTES[v.fonte]?.ref && !String(v.ref || '').trim()) return avisar('Informe o nome da atividade ou do Chamado');
      if (v.periodo === 'livre' && (!v.inicio || !v.fim || v.fim < v.inicio)) return avisar('Datas inválidas');
      await P.salvarMeta({ ...v, alvo }); ed.aberto = false; avisar('Meta salva');
    }
    async function excluir() { if (!(await confirmar({ titulo: `Excluir a meta “${ed.v.nome}”?`, ok: 'Excluir', perigo: true }))) return; await P.excluirMeta(ed.v.id); ed.aberto = false; avisar('Meta excluída'); }
    const pm = reactive({ aberto: false, m: null, valor: '' });
    const abrirProgresso = (m) => Object.assign(pm, { aberto: true, m, valor: String(m.atual).replace('.', ',') });
    async function somar(n) { await P.progressoManual(pm.m.id, (pm.m.atual || 0) + n); pm.aberto = false; avisar('Progresso atualizado'); }
    async function definir() { const v = lerNumero(pm.valor); if (!(v >= 0)) return avisar('Valor inválido'); await P.progressoManual(pm.m.id, v); pm.aberto = false; avisar('Progresso atualizado'); }

    const fmtV = (m, x) => m.unidade === 'R$' ? F.fmtR(x) : fmtNum(Math.round(x * 10) / 10) + (m.unidade ? ' ' + m.unidade : '');
    const fd = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(2, 4);
    const perTxt = (m) => m.periodo === 'ano' ? 'Ano ' + m.inicio.slice(0, 4) : m.periodo === 'trimestre' ? `${Math.floor((+m.inicio.slice(5, 7) - 1) / 3) + 1}º tri ${m.inicio.slice(0, 4)}` : m.periodo === 'mes' ? new Date(m.inicio + 'T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : `${fd(m.inicio)} a ${fd(m.fim)}`;
    const estTxt = { concluida: 'Concluída 🏆', encerrada: 'Prazo encerrado', futura: 'Ainda não começou', ritmo: 'No ritmo', atrasada: 'Abaixo do ritmo', aguardando: 'Aguardando dados' };
    const caixasOpc = computed(() => caixas.value ? Object.entries(caixas.value).map(([id, x]) => ({ id, nome: x.nome })) : []);
    return { MARCOS: P.MARCOS, temMarcos: P.temMarcos, busca, fPrazo, ordem, mudarOrdem, recolhidos, alternarGrupo, imgs, picker, metas, fd, grupos, ativas, concluidas, encerradas, icone, ritmo, visiveis, filtro, ed, nova, editar, salvar, excluir, pm, abrirProgresso, somar, definir, fmtV, perTxt, estTxt, FONTES: P.FONTES, TIPOS: P.TIPOS_LEIT, PERIODOS, caixasOpc, finLiberado, combinadas, temCombinadas: computed(() => P.IDS_COMBINADAS.every((id) => metas.value.some((m) => m.id === id))), novasComb: computed(() => P.IDS_COMBINADAS.filter((id) => !metas.value.some((m) => m.id === id)).length + (metas.value.some((m) => m.id === 'meta27-jur-xadrez' && m.tipo === 'manual' && !m.excluido) ? 1 : 0)), nomesAtiv: computed(() => atividades.value.filter((a) => !a.excluido).map((a) => a.nome)), nomesCh: computed(() => jCh.value.filter((c) => !c.excluido).map((c) => c.nome)) };
  },
  template: `
  <div class="pilha metas">
    <div class="seg-visao"><button :class="{ ativo: filtro==='ativas' }" @click="filtro='ativas'">Ativas · {{ ativas.length }}</button><button :class="{ ativo: filtro==='concluidas' }" @click="filtro='concluidas'">Concluídas · {{ concluidas.length }}</button><button :class="{ ativo: filtro==='encerradas' }" @click="filtro='encerradas'">Encerradas · {{ encerradas.length }}</button></div>
    <div class="met-ferr"><input v-model="busca" type="search" placeholder="Buscar meta" aria-label="Buscar meta">
      <select :value="ordem" aria-label="Ordenar metas" @change="mudarOrdem($event.target.value)"><option value="prazo">Prazo final</option><option value="progresso">Progresso</option><option value="nome">Nome</option></select></div>
    <div v-if="filtro==='ativas'" class="met-chips"><button v-for="p in [['', 'Todos os prazos'], ['curto', 'Curto'], ['medio', 'Médio'], ['longo', 'Longo']]" :key="p[0]" class="chip" :class="{ ativo: fPrazo === p[0] }" :aria-pressed="fPrazo === p[0]" @click="fPrazo = p[0]">{{ p[1] }}</button></div>
    <template v-if="filtro==='ativas'">
      <button v-if="!temCombinadas || novasComb" class="btn met-comb" @click="combinadas">{{ metas.some((m) => m.id.startsWith('meta27-')) ? 'Adicionar ' + novasComb + ' metas novas (Duolingo e Chess.com)' : 'Usar as metas combinadas de 2027' }}</button>
      <div v-if="!ativas.length" class="caixa pilha cur-vazio"><span class="cur-vazio-ico">🎯</span><b>Nenhuma meta ativa</b><p class="suave">Metas automáticas contam sozinhas com os dados do app (estudo, Duolingo, água, rotina, leituras, caixinhas). As manuais você atualiza.</p><button class="btn primario" @click="nova">+ Nova meta</button></div>
      <section v-for="g in grupos" :key="g.k" class="pilha-p">
        <button class="met-gcab" :aria-expanded="!recolhidos.includes(g.k)" @click="alternarGrupo(g.k)"><span class="met-gt"><b>{{ g.nome }} <em>{{ g.itens.length }}</em></b><small>{{ g.sub }}</small></span><span class="suave">{{ recolhidos.includes(g.k) ? 'expandir ▾' : 'recolher ▴' }}</span></button>
        <template v-if="!recolhidos.includes(g.k)"><p class="met-lore">"{{ g.lore }}" · ao concluir: +{{ g.xp }} XP e baú</p>
        <div class="met-grade"><template v-for="m in g.itens" :key="m.id"><div class="met-card" :class="m.estado" role="button" tabindex="0" @click="editar(m)" @keyup.enter="editar(m)">
          <div v-if="imgs['meta:' + m.id]" class="met-img" :style="{ backgroundImage: 'linear-gradient(180deg,rgba(11,13,16,0) 40%,rgba(11,13,16,.6)),url(' + imgs['meta:' + m.id] + ')' }"><button class="met-img-bt" @click.stop="picker = m">trocar foto</button></div>
          <div class="met-topo">
            <span class="anel cur-anel met-anel" :style="{ '--p': m.bloqueado ? 0 : m.pct }"><b>{{ icone(m) }}</b></span>
            <span class="cresce pilha-p"><b>{{ m.nome }}</b><small class="suave">{{ perTxt(m) }} · {{ m.tipo==='auto' ? 'automática' : 'manual' }}{{ m.tipo==='manual' && m.ini > m.inicio ? ' · desde ' + fd(m.ini).slice(0, 5) : '' }}</small></span>
            <button v-if="m.tipo==='manual' && m.estado!=='concluida'" class="btn mini" @click.stop="abrirProgresso(m)">Atualizar</button>
          </div>
          <template v-if="m.bloqueado"><span class="suave">🔒 Abra Finanças com a senha para ver esta meta.</span></template>
          <template v-else>
            <div class="entre"><b class="num">{{ fmtV(m, m.atual) }} <small class="suave">de {{ fmtV(m, m.alvo) }}</small></b><span class="met-est" :class="m.estado">{{ estTxt[m.estado] }}</span></div>
            <span class="met-barra"><i :style="{ width: m.pct + '%' }"></i><em v-if="m.estado==='ritmo' || m.estado==='atrasada'" :style="{ left: m.espPct + '%' }" :data-tip="'Esperado hoje: ' + fmtV(m, m.esperado)"></em><b v-for="p in (temMarcos(m) ? MARCOS : [])" :key="p" class="met-mc" :class="{ ok: m.marcos && m.marcos[p] }" :style="{ left: p + '%' }" :title="'Marco de ' + p + '%'"></b></span>
            <small class="suave">{{ m.estado==='concluida' ? (m.concluidaEm ? 'Batida em ' + fd(m.concluidaEm) : 'Meta batida') : m.estado==='aguardando' ? 'A contagem ainda não começou (período de teste).' : m.estado==='encerrada' ? m.pct + '% feito até ' + fd(m.fim) : m.pct + '% feito · ' + ritmo(m) }}</small>
          </template>
        </div></template></div></template>
      </section>
    </template>
    <template v-else>
      <p v-if="!visiveis.length" class="vazio">{{ filtro==='concluidas' ? 'Nenhuma meta concluída ainda.' : 'Nenhuma meta encerrada sem bater.' }}</p>
      <div class="met-grade"><template v-for="m in visiveis" :key="m.id"><div class="met-card" :class="m.estado" role="button" tabindex="0" @click="editar(m)" @keyup.enter="editar(m)">
          <div v-if="imgs['meta:' + m.id]" class="met-img" :style="{ backgroundImage: 'linear-gradient(180deg,rgba(11,13,16,0) 40%,rgba(11,13,16,.6)),url(' + imgs['meta:' + m.id] + ')' }"><button class="met-img-bt" @click.stop="picker = m">trocar foto</button></div>
          <div class="met-topo">
            <span class="anel cur-anel met-anel" :style="{ '--p': m.bloqueado ? 0 : m.pct }"><b>{{ icone(m) }}</b></span>
            <span class="cresce pilha-p"><b>{{ m.nome }}</b><small class="suave">{{ perTxt(m) }} · {{ m.tipo==='auto' ? 'automática' : 'manual' }}{{ m.tipo==='manual' && m.ini > m.inicio ? ' · desde ' + fd(m.ini).slice(0, 5) : '' }}</small></span>
            <button v-if="m.tipo==='manual' && m.estado!=='concluida'" class="btn mini" @click.stop="abrirProgresso(m)">Atualizar</button>
          </div>
          <template v-if="m.bloqueado"><span class="suave">🔒 Abra Finanças com a senha para ver esta meta.</span></template>
          <template v-else>
            <div class="entre"><b class="num">{{ fmtV(m, m.atual) }} <small class="suave">de {{ fmtV(m, m.alvo) }}</small></b><span class="met-est" :class="m.estado">{{ estTxt[m.estado] }}</span></div>
            <span class="met-barra"><i :style="{ width: m.pct + '%' }"></i><em v-if="m.estado==='ritmo' || m.estado==='atrasada'" :style="{ left: m.espPct + '%' }" :data-tip="'Esperado hoje: ' + fmtV(m, m.esperado)"></em><b v-for="p in (temMarcos(m) ? MARCOS : [])" :key="p" class="met-mc" :class="{ ok: m.marcos && m.marcos[p] }" :style="{ left: p + '%' }" :title="'Marco de ' + p + '%'"></b></span>
            <small class="suave">{{ m.estado==='concluida' ? (m.concluidaEm ? 'Batida em ' + fd(m.concluidaEm) : 'Meta batida') : m.estado==='aguardando' ? 'A contagem ainda não começou (período de teste).' : m.estado==='encerrada' ? m.pct + '% feito até ' + fd(m.fim) : m.pct + '% feito · ' + ritmo(m) }}</small>
          </template>
        </div></template></div>
    </template>
    <button class="fab" @click="nova" aria-label="Nova meta">+</button>
    <Modal v-if="ed.aberto" :titulo="ed.v.id ? 'Editar meta' : 'Nova meta'" @fechar="ed.aberto=false">
      <label class="campo">Nome <input v-model="ed.v.nome" placeholder="Ex.: Estudar 200 h, Ler 12 livros"></label>
      <div class="abas-seg"><button :class="{ ativo: ed.v.tipo==='auto' }" @click="ed.v.tipo='auto'">Automática</button><button :class="{ ativo: ed.v.tipo==='manual' }" @click="ed.v.tipo='manual'">Manual</button></div>
      <template v-if="ed.v.tipo==='auto'">
        <label class="campo">Medir por <select v-model="ed.v.fonte"><option v-for="(f,k) in FONTES" :key="k" :value="k">{{ f.nome }}</option></select></label>
        <label v-if="ed.v.fonte==='caixinha'" class="campo">Caixinha <select v-model="ed.v.caixinhaId" :disabled="!finLiberado"><option value="">{{ finLiberado ? 'Escolha…' : '🔒 abra Finanças (senha)' }}</option><option v-for="c in caixasOpc" :key="c.id" :value="c.id">{{ c.nome }}</option></select></label>
        <label v-if="ed.v.fonte==='ccRating'" class="campo">Ritmo <select v-model="ed.v.ref"><option value="rapida">Rápida</option><option value="blitz">Blitz</option><option value="bullet">Bullet</option></select></label>
        <label v-else-if="FONTES[ed.v.fonte]?.ref" class="campo">{{ FONTES[ed.v.fonte].ref }} <input v-model="ed.v.ref" :list="ed.v.fonte==='atividade' ? 'met-ativ' : 'met-ch'" placeholder="Ex.: Apagar as luzes"></label>
        <datalist id="met-ativ"><option v-for="n in nomesAtiv" :key="n" :value="n"></option></datalist><datalist id="met-ch"><option v-for="n in nomesCh" :key="n" :value="n"></option></datalist>
        <label v-if="ed.v.fonte==='leituras'" class="campo">Tipo <select v-model="ed.v.filtroTipo"><option value="">Todos</option><option v-for="(n,k) in TIPOS" :key="k" :value="k">{{ n }}</option></select></label>
      </template>
      <div class="grade-2">
        <label class="campo">Alvo ({{ ed.v.tipo==='auto' ? FONTES[ed.v.fonte].unidade : 'número' }}) <input v-model="ed.v.alvo" inputmode="decimal"></label>
        <label v-if="ed.v.tipo==='manual'" class="campo">Unidade <input v-model="ed.v.unidade" placeholder="ex.: km, viagens"></label>
      </div>
      <label class="campo">Prazo <select v-model="ed.v.periodo"><option v-for="(n,k) in PERIODOS" :key="k" :value="k">{{ n }}</option></select></label>
      <div class="grade-2">
        <label v-if="ed.v.periodo==='ano' || ed.v.periodo==='trimestre'" class="campo">Ano <input v-model="ed.v.ano" inputmode="numeric"></label>
        <label v-if="ed.v.periodo==='trimestre'" class="campo">Trimestre <select v-model="ed.v.tri"><option v-for="q in ['1','2','3','4']" :key="q" :value="q">{{ q }}º</option></select></label>
        <label v-if="ed.v.periodo==='mes'" class="campo">Mês <input type="month" v-model="ed.v.mes"></label>
        <label v-if="ed.v.periodo==='livre'" class="campo">Início <input type="date" v-model="ed.v.inicio"></label>
        <label v-if="ed.v.periodo==='livre'" class="campo">Fim <input type="date" v-model="ed.v.fim"></label>
      </div>
      <button v-if="ed.v.id" class="btn" style="width:100%;margin-top:6px" @click="picker = ed.v">{{ imgs['meta:' + ed.v.id] ? 'Trocar a foto da meta' : '+ Foto da meta' }}</button>
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
    <ImagemPicker v-if="picker" :chave="'meta:' + picker.id" titulo="Foto da meta" :tem-imagem="!!imgs['meta:' + picker.id]" @fechar="picker = null"/>
    <Modal v-if="pm.aberto" :titulo="pm.m.nome" @fechar="pm.aberto=false">
      <div class="acoes"><button class="btn" @click="somar(-1)">− 1</button><button class="btn primario" @click="somar(1)">+ 1</button></div>
      <label class="campo">Ou defina o total ({{ pm.m.unidade || 'número' }}) <input v-model="pm.valor" inputmode="decimal"></label>
      <div class="acoes"><button class="btn" @click="pm.aberto=false">Cancelar</button><button class="btn primario" @click="definir">Salvar</button></div>
    </Modal>
  </div>`
};
