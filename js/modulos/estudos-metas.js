// Estudos › Metas: metas pessoais automáticas (dados do app) ou manuais, com prazo anual, trimestral, mensal ou livre.
import { reactive, ref, computed, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, lerNumero, fmtNum } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { criarCalc, hojeStr, lerCfgAgua } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import { diasDeEstudo } from '../servicos/estudos-servico.js';
import * as F from '../servicos/fin-servico.js';
import * as P from '../servicos/pessoal-servico.js';

const PERIODOS = { ano: 'Ano', trimestre: 'Trimestre', mes: 'Mês', livre: 'Livre' };
const ICONES = { estudo: '⏱', duo: '🔥', agua: '💧', rotina: '✅', leituras: '📚', caixinha: '💰', manual: '✍️', pos: '🎓', posDias: '📘', atividade: '✅', chamado: '📻' };
const GRUPOS = Object.keys(P.PRAZOS); // curto, medio, longo (Encomendas, Contratos, Juramentos)
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export default {
  components: { Modal },
  setup() {
    const hoje = hojeStr();
    const metas = vivo(() => db.pMetas.toArray(), []);
    const leituras = vivo(() => db.pLeituras.toArray(), []);
    const sessoes = vivo(() => db.sessoes.toArray(), []);
    const atividades = vivo(() => db.atividades.toArray(), []), marcacoes = vivo(() => db.marcacoes.toArray(), []), agua = vivo(() => db.agua.toArray(), []);
    const viagens = vivo(() => db.viagens.toArray(), []), cfg = vivo(() => lerCfgAgua(), null), inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
    const finLiberado = F.desbloqueadoRecente();
    const finRaw = vivo(async () => finLiberado ? { contas: await db.fContas.toArray(), cartoes: await db.fCartoes.toArray(), categorias: await db.fCategorias.toArray(), caixinhas: await db.fCaixinhas.toArray(), fixas: await db.fFixas.toArray(), lancs: await db.fLanc.toArray(), inicio: await db.meta.get('finInicio') } : null, null);
    const caixas = computed(() => {
      const r = finRaw.value; if (!r) return null;
      const f = F.criarFin({ ...r, cotacao: 5.3, hoje, inicio: r.inicio?.data || '' }, 'tudo');
      return Object.fromEntries(f.metas.map((x) => [x.id, { saldo: x.saldo, nome: x.nome }]));
    });
    const casaDados = casaVivo(), planosDia = vivo(() => DS.lerPlanos(), {}), diaCfg = vivo(() => DS.lerCfg(), DS.CFG_PADRAO);
    const calc = computed(() => cfg.value && criarCalc({ casa: casaDados.value, planos: planosDia.value, diaCfg: diaCfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: cfg.value, hoje, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value), inicio: inicioCont.value?.data || '' }));
    // fontes do jogo: aulas da Pós, dias com meta da Pós, atividades da Rotina, Chamados do rádio
    const aulas = vivo(() => db.aulas.toArray(), []), unidades = vivo(() => db.unidades.toArray(), []), disciplinas = vivo(() => db.disciplinas.toArray(), []);
    const jCh = vivo(() => db.jChamados.toArray(), []), jReg = vivo(() => db.jRegistros.toArray(), []);
    // Duolingo/alemão e Chess.com
    const ccCache = vivo(() => db.meta.get('chesscomCache'), null), xPart = vivo(() => db.xPartidas.toArray(), []);
    const lUni = vivo(() => db.lUnidades.toArray(), []), lIt = vivo(() => db.lItens.toArray(), []);
    const ccRating = (ritmo) => ccCache.value?.[ritmo] ?? null;
    const ccPartidas = computed(() => xPart.value.filter((p) => !p.excluido && p.origem === 'chesscom').map((p) => ({ data: p.data, resultado: p.resultado })));
    const deUnidades = computed(() => lUni.value.filter((u) => !u.excluido && (u.idioma || 'de') === 'de' && u.status === 'concluida' && u.fim).map((u) => u.fim));
    const dePalavras = computed(() => lIt.value.filter((x) => !x.excluido && (x.idioma || 'de') === 'de').map((x) => x.dataCriacao || String(x.criadoEm || '').slice(0, 10)));
    const posAulas = computed(() => {
      const disc = new Set(disciplinas.value.filter((d) => d.cursoId === 'pos-puc' && !d.excluido).map((d) => d.id));
      const uni = new Set(unidades.value.filter((u) => disc.has(u.disciplinaId) && !u.excluido).map((u) => u.id));
      return aulas.value.filter((a) => !a.excluido && a.concluida && a.concluidaEm && uni.has(a.unidadeId)).map((a) => a.concluidaEm);
    });
    const posDias = computed(() => diasDeEstudo(sessoes.value, metasEstudo.value));
    const atividadeDias = (txt) => {
      const t = norm(txt); if (!t) return new Set();
      const ids = new Set(atividades.value.filter((a) => !a.excluido && norm(a.nome).includes(t)).map((a) => a.id));
      return new Set(marcacoes.value.filter((m) => ids.has(m.atividadeId) && (m.valor === 'f' || m.valor === 'o')).map((m) => m.data));
    };
    const chamadoDatas = (txt) => {
      const t = norm(txt); if (!t) return [];
      const ids = new Set(jCh.value.filter((c) => !c.excluido && (norm(c.nome).includes(t) || norm(c.jogoNome).includes(t))).map((c) => c.id));
      return jReg.value.filter((r) => !r.excluido && r.tipo === 'chamado' && ids.has(r.chamadoId)).map((r) => r.data);
    };
    const duoDias = computed(() => new Set(marcacoes.value.filter((m) => m.atividadeId === 'duolingo' && (m.valor === 'f' || m.valor === 'o')).map((m) => m.data)));
    const lista = computed(() => {
      const c = calc.value;
      return P.calcularMetas(metas.value, { hoje, sessoes: sessoes.value, leituras: leituras.value, duoDias: duoDias.value, caixinhas: caixas.value, posAulas: posAulas.value, posDias: posDias.value, atividadeDias, chamadoDatas, ccRating, ccPartidas: ccPartidas.value, deUnidades: deUnidades.value, dePalavras: dePalavras.value,
        aguaDia: (s) => c ? c.litros(s) >= c.cfgEm(s).limiar : false,
        rotinaDia: (s) => { const d = c?.dia(s); return d && !d.viagem && !d.antes ? d : null; } });
    });
    const filtro = ref('ativas');
    const ativas = computed(() => lista.value.filter((m) => m.estado !== 'concluida' && m.estado !== 'encerrada').sort((a, b) => a.fim.localeCompare(b.fim)));
    const concluidas = computed(() => lista.value.filter((m) => m.estado === 'concluida').sort((a, b) => (b.concluidaEm || b.fim).localeCompare(a.concluidaEm || a.fim)));
    const encerradas = computed(() => lista.value.filter((m) => m.estado === 'encerrada').sort((a, b) => b.fim.localeCompare(a.fim)));
    const grupos = computed(() => GRUPOS.map((k) => ({ k, ...P.PRAZOS[k], itens: ativas.value.filter((m) => m.prazo === k) })).filter((g) => g.itens.length));
    async function combinadas() { const n = await P.usarMetasCombinadas(); avisar(n ? `${n} metas de 2027 adicionadas` : 'As metas combinadas já estão aqui'); }
    const visiveis = computed(() => (filtro.value === 'concluidas' ? concluidas.value : encerradas.value));
    // guarda o dia em que a meta foi batida (uma vez)
    watch(lista, (l) => { for (const m of l) if (m.estado === 'concluida' && !m.concluidaEm) db.pMetas.update(m.id, { concluidaEm: hoje, atualizadoEm: new Date().toISOString() }); });
    const icone = (m) => (m.tipo === 'manual' ? ICONES.manual : ICONES[m.fonte] || '🎯');
    // quanto falta e em que ritmo para bater no prazo
    function ritmo(m) {
      if (m.estado === 'concluida' || m.estado === 'encerrada' || m.estado === 'aguardando' || m.bloqueado) return '';
      if (m.estado === 'futura') return 'começa em ' + fd(m.inicio).slice(0, 5);
      if (m.fonte === 'rotina') return m.atual >= m.alvo ? 'acima do alvo' : `faltam ${m.alvo - m.atual} pts na média`;
      const falta = Math.max(0, m.alvo - m.atual), dias = Math.max(1, m.restamDias + 1);
      if (m.unidade === 'dias') return falta > dias ? `faltam ${fmtNum(falta)} dias e restam ${dias} no prazo: não dá mais para bater` : `faltam ${fmtNum(falta)} ${falta === 1 ? 'dia' : 'dias'} · restam ${dias} até ${fd(m.fim).slice(0, 5)}`;
      const [div, nome] = dias > 60 ? [dias / 30, 'mês'] : dias > 14 ? [dias / 7, 'semana'] : [dias, 'dia'];
      const porX = falta / div;
      const txt = m.unidade === 'h' ? hmH(porX) : fmtV(m, porX);
      return `faltam ${fmtV(m, falta)} · ≈ ${txt} por ${nome}`;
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
    return { metas, fd, grupos, ativas, concluidas, encerradas, icone, ritmo, visiveis, filtro, ed, nova, editar, salvar, excluir, pm, abrirProgresso, somar, definir, fmtV, perTxt, estTxt, FONTES: P.FONTES, TIPOS: P.TIPOS_LEIT, PERIODOS, caixasOpc, finLiberado, combinadas, temCombinadas: computed(() => P.IDS_COMBINADAS.every((id) => metas.value.some((m) => m.id === id))), novasComb: computed(() => P.IDS_COMBINADAS.filter((id) => !metas.value.some((m) => m.id === id)).length + (metas.value.some((m) => m.id === 'meta27-jur-xadrez' && m.tipo === 'manual' && !m.excluido) ? 1 : 0)), nomesAtiv: computed(() => atividades.value.filter((a) => !a.excluido).map((a) => a.nome)), nomesCh: computed(() => jCh.value.filter((c) => !c.excluido).map((c) => c.nome)) };
  },
  template: `
  <div class="pilha metas">
    <div class="seg-visao"><button :class="{ ativo: filtro==='ativas' }" @click="filtro='ativas'">Ativas · {{ ativas.length }}</button><button :class="{ ativo: filtro==='concluidas' }" @click="filtro='concluidas'">Concluídas · {{ concluidas.length }}</button><button :class="{ ativo: filtro==='encerradas' }" @click="filtro='encerradas'">Encerradas · {{ encerradas.length }}</button></div>
    <template v-if="filtro==='ativas'">
      <button v-if="!temCombinadas || novasComb" class="btn met-comb" @click="combinadas">{{ metas.some((m) => m.id.startsWith('meta27-')) ? 'Adicionar ' + novasComb + ' metas novas (Duolingo e Chess.com)' : 'Usar as metas combinadas de 2027' }}</button>
      <div v-if="!ativas.length" class="caixa pilha cur-vazio"><span class="cur-vazio-ico">🎯</span><b>Nenhuma meta ativa</b><p class="suave">Metas automáticas contam sozinhas com os dados do app (estudo, Duolingo, água, rotina, leituras, caixinhas). As manuais você atualiza.</p><button class="btn primario" @click="nova">+ Nova meta</button></div>
      <section v-for="g in grupos" :key="g.k" class="pilha-p">
        <h3 class="rotulo">{{ g.nome }} <span class="suave">· {{ g.sub }} · {{ g.itens.length }}</span></h3>
        <p class="met-lore">"{{ g.lore }}" · ao concluir: +{{ g.xp }} XP e baú</p>
        <div class="met-grade"><template v-for="m in g.itens" :key="m.id"><div class="met-card" :class="m.estado" role="button" tabindex="0" @click="editar(m)" @keyup.enter="editar(m)">
          <div class="met-topo">
            <span class="anel cur-anel met-anel" :style="{ '--p': m.bloqueado ? 0 : m.pct }"><b>{{ icone(m) }}</b></span>
            <span class="cresce pilha-p"><b>{{ m.nome }}</b><small class="suave">{{ perTxt(m) }} · {{ m.tipo==='auto' ? 'automática' : 'manual' }}{{ m.tipo==='manual' && m.ini > m.inicio ? ' · desde ' + fd(m.ini).slice(0, 5) : '' }}</small></span>
            <button v-if="m.tipo==='manual' && m.estado!=='concluida'" class="btn mini" @click.stop="abrirProgresso(m)">Atualizar</button>
          </div>
          <template v-if="m.bloqueado"><span class="suave">🔒 Abra Finanças com a senha para ver esta meta.</span></template>
          <template v-else>
            <div class="entre"><b class="num">{{ fmtV(m, m.atual) }} <small class="suave">de {{ fmtV(m, m.alvo) }}</small></b><span class="met-est" :class="m.estado">{{ estTxt[m.estado] }}</span></div>
            <span class="met-barra"><i :style="{ width: m.pct + '%' }"></i><em v-if="m.estado==='ritmo' || m.estado==='atrasada'" :style="{ left: m.espPct + '%' }" :data-tip="'Esperado hoje: ' + fmtV(m, m.esperado)"></em></span>
            <small class="suave">{{ m.estado==='concluida' ? (m.concluidaEm ? 'Batida em ' + fd(m.concluidaEm) : 'Meta batida') : m.estado==='aguardando' ? 'A contagem ainda não começou (período de teste).' : m.estado==='encerrada' ? m.pct + '% feito até ' + fd(m.fim) : m.pct + '% feito · ' + ritmo(m) }}</small>
          </template>
        </div></template></div>
      </section>
    </template>
    <template v-else>
      <p v-if="!visiveis.length" class="vazio">{{ filtro==='concluidas' ? 'Nenhuma meta concluída ainda.' : 'Nenhuma meta encerrada sem bater.' }}</p>
      <div class="met-grade"><template v-for="m in visiveis" :key="m.id"><div class="met-card" :class="m.estado" role="button" tabindex="0" @click="editar(m)" @keyup.enter="editar(m)">
          <div class="met-topo">
            <span class="anel cur-anel met-anel" :style="{ '--p': m.bloqueado ? 0 : m.pct }"><b>{{ icone(m) }}</b></span>
            <span class="cresce pilha-p"><b>{{ m.nome }}</b><small class="suave">{{ perTxt(m) }} · {{ m.tipo==='auto' ? 'automática' : 'manual' }}{{ m.tipo==='manual' && m.ini > m.inicio ? ' · desde ' + fd(m.ini).slice(0, 5) : '' }}</small></span>
            <button v-if="m.tipo==='manual' && m.estado!=='concluida'" class="btn mini" @click.stop="abrirProgresso(m)">Atualizar</button>
          </div>
          <template v-if="m.bloqueado"><span class="suave">🔒 Abra Finanças com a senha para ver esta meta.</span></template>
          <template v-else>
            <div class="entre"><b class="num">{{ fmtV(m, m.atual) }} <small class="suave">de {{ fmtV(m, m.alvo) }}</small></b><span class="met-est" :class="m.estado">{{ estTxt[m.estado] }}</span></div>
            <span class="met-barra"><i :style="{ width: m.pct + '%' }"></i><em v-if="m.estado==='ritmo' || m.estado==='atrasada'" :style="{ left: m.espPct + '%' }" :data-tip="'Esperado hoje: ' + fmtV(m, m.esperado)"></em></span>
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
      <div class="acoes"><button v-if="ed.v.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
    </Modal>
    <Modal v-if="pm.aberto" :titulo="pm.m.nome" @fechar="pm.aberto=false">
      <div class="acoes"><button class="btn" @click="somar(-1)">− 1</button><button class="btn primario" @click="somar(1)">+ 1</button></div>
      <label class="campo">Ou defina o total ({{ pm.m.unidade || 'número' }}) <input v-model="pm.valor" inputmode="decimal"></label>
      <div class="acoes"><button class="btn" @click="pm.aberto=false">Cancelar</button><button class="btn primario" @click="definir">Salvar</button></div>
    </Modal>
  </div>`
};
