// DEPOIS DA QUEDA — telas do jogo na barra de baixo: secao='refugio' (tela inicial: Agora, Turno de hoje, a base, desafios, lazer)
// e secao='radio' (Chamados do dia, lista, negociação). Construir abre em tela cheia por cima; a Taverna tem aba própria.
import { ref, reactive, computed, watch, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { avisar, confirmar, Modal } from '../ui.js';
import { jogoVivo, iniciarJogo, alternarDescanso, salvarJogo, limparDuplicadasLua, lerMercador } from './jogo-servico.js';
import { salvarLeitura } from '../servicos/pessoal-servico.js';
import { AREAS, faixaMoral, MORAL, TAMANHOS, LAZER } from './config.js';
import * as CH from './chamados-servico.js';
import { opcoesTroca } from './radio.js';
import ChamadosLista from './chamados-lista.js';
import RadioGerenciar from './radio-gerenciar.js';
import { usarOfensiva } from '../modulos/duo-ofensiva.js';
import DuoHoje from '../modulos/duo-hoje.js';
import AguaRapida from '../modulos/agua-rapida.js';
import LuaHoje from '../modulos/lua-hoje.js';
import FutebolHoje from '../modulos/futebol-hoje.js';
import ClimaHoje from '../modulos/clima-hoje.js';
import RefugioBolhas from '../modulos/refugio-bolhas.js';
import { DUO_IDS } from '../servicos/estudos-servico.js';
import Rotina2027 from './rotina-2027-ui.js';
import Refugio from './refugio.js';
import { AjCab, salvo } from '../modulos/aj-ui.js';
import * as W from '../servicos/trabalho-servico.js';
import { DesafioAlemao, DesafioTome, DesafioMaquina, DesafioDecifrar } from './desafios-ui.js';
import ArquivoRadio from './arquivo.js';
import * as DZ from './desafios-servico.js';
import { MAQUINA } from '../dados/desafios.js';
import { metasVivas } from '../servicos/metas-vivas.js';
// roda em segundo plano no Início: registra metas concluídas (o XP entra mesmo sem abrir a aba Metas)
const MetasVigia = { setup() { metasVivas(); return {}; }, template: '<span hidden></span>' };
import { DESAFIO } from './config.js';
import * as DS from '../servicos/dia-servico.js';
import { db, vivo } from '../db.js';
import { marcar, somaDias, beber as beberAgua } from '../servicos/rotina-servico.js';
import { ATIV_PASSEIO, cuidadosVencidos, CATS as LUA_CATS } from '../servicos/lua-servico.js';
import { capituloPais } from '../servicos/viagens-servico.js';
import { atrasadas as atrasadasTrab } from '../servicos/trabalho-servico.js';
import { areaDe } from './fontes.js';
import * as EH from '../servicos/estudos-hub.js';
import { loreSugerida } from './lore.js';
import { ESTRUTURAS } from './config.js';
import { REGIOES_LORE, LORES } from '../dados/lore-postos.js';

const FAIXA = { firme: ['Firme', '#8FC27A'], abalada: ['Abalada', '#F2C14A'], critica: ['Crítica', '#E8695C'] };
const LUA = { animada: 'A Lua está animada', tranquila: 'A Lua cochila perto do fogo', preocupada: 'A Lua está inquieta', abatida: 'A Lua está abatida' };
// O que a Lavinia está fazendo (depende da moral da semana; sorteada por dia)
const FRASES_LAVI = {
  nevoa: ['Lavinia reforçou a porta da torre.', 'Lavinia passou a noite de vigia na janela.', 'Lavinia racionou a lenha: a Névoa está perto.'],
  critica: ['Lavinia está preocupada com você.', 'Lavinia deixou um bilhete: "um passo de cada vez".', 'Lavinia sentou do seu lado em silêncio.', 'Lavinia guardou o último pedaço de pão para você.'],
  abalada: ['Lavinia guardou sua parte do jantar.', 'Lavinia remendou seu casaco.', 'Lavinia pediu ajuda para buscar água amanhã cedo.', 'Lavinia escreveu no diário: "dias melhores vêm".'],
  firme: ['Lavinia acendeu a fogueira.', 'Lavinia está cantarolando enquanto cozinha.', 'Lavinia achou ervas novas perto do lago.', 'Lavinia marcou no mapa o próximo posto.', 'Lavinia consertou o rádio sozinha e está orgulhosa.', 'Lavinia separou um livro para vocês lerem juntos.']
};
const fmtData = (s) => s.split('-').reverse().join('/');
const difDias = (a, b) => Math.round((new Date(a + 'T12:00') - new Date(b + 'T12:00')) / 864e5);

export default {
  components: { Modal, AjCab, RefugioBolhas, ChamadosLista, RadioGerenciar, DuoHoje, AguaRapida, LuaHoje, FutebolHoje, ClimaHoje, Rotina2027, DesafioAlemao, DesafioTome, DesafioMaquina, DesafioDecifrar, ArquivoRadio, MetasVigia, Refugio },
  props: { calc: { type: Object, default: null }, secao: { type: String, default: 'refugio' } },
  emits: ['ir'],
  setup(props, { emit }) {
    const { estado, jogo, hoje, chamados, registros, radios, livro, calc, semana } = jogoVivo(props.calc ? computed(() => props.calc) : null);
    const E = estado;
    const diaN = computed(() => (jogo.value?.inicio ? difDias(hoje, jogo.value.inicio) + 1 : 0));
    const faixaSem = computed(() => FAIXA[E.value?.faixaSemana] || null);
    const faixaHoje = computed(() => FAIXA[faixaMoral(E.value?.moralHoje)] || null);
    const lavinia = computed(() => {
      const e = E.value; if (!e) return '';
      const L = FRASES_LAVI[e.nevoa ? 'nevoa' : e.faixaSemana || 'firme'] || FRASES_LAVI.firme;
      let h = 0; for (const ch of hoje + (e.faixaSemana || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      return L[h % L.length]; // muda a cada dia e com a moral da semana
    });
    const recursos = computed(() => Object.values(AREAS).map((a) => ({ n: a.rnome, v: E.value?.recursos[a.recurso] ?? 0, cor: a.cor })));
    const posto = computed(() => E.value?.postoInfo);
    const ultimo = computed(() => { const ev = E.value?.eventos || []; return ev[ev.length - 1] || null; });
    const hojeH = computed(() => E.value?.historico.find((h) => h.data === hoje));
    const descansoHoje = computed(() => (jogo.value?.descansos || []).includes(hoje));
    const descansoValeu = computed(() => !!hojeH.value?.descanso);
    const dash = computed(() => ((E.value?.moralHoje ?? 0) / 100 * 264).toFixed(0));

    async function comecar() { await iniciarJogo(hoje); avisar('A jornada começou. Boa sorte lá fora.'); }
    async function descansar() {
      await alternarDescanso(hoje);
      avisar(descansoHoje.value ? 'Descanso desfeito' : 'Dia de descanso: hoje não conta para a moral');
    }
    // configurações da jornada
    const cfg = ref(null);
    const cfgDeAj = ref(false); // aberto pela tela de Ajustes: ‹ volta para lá
    const abrirCfg = (deAj) => { cfgDeAj.value = deAj === true; cfg.value = { inicio: jogo.value?.inicio || hoje }; window.scrollTo(0, 0); };
    const fecharCfg = () => { cfg.value = null; if (cfgDeAj.value) emit('ir', 'mais'); };
    if (props.secao === 'refugio' && sessionStorage.getItem('jogoCfg')) { sessionStorage.removeItem('jogoCfg'); const p = watch(jogo, (j) => { if (j) { abrirCfg(true); setTimeout(() => p()); } }, { immediate: true }); } // aberto por Ajustes
    async function salvarCfg() {
      if (!cfg.value.inicio || cfg.value.inicio > hoje) return avisar('Escolha uma data até hoje');
      if (cfg.value.inicio === jogo.value?.inicio) return;
      if (!(await confirmar({ titulo: 'Recomeçar a jornada?', texto: `A jornada vai ser recalculada a partir de ${fmtData(cfg.value.inicio)}. Gastos e construções de antes dessa data deixam de contar. Seus registros do app não são apagados.`, ok: 'Recomeçar' }))) return;
      await salvarJogo({ inicio: cfg.value.inicio }); salvo(); // v2.19.0: salva ao mudar, a página continua aberta
    }
    async function voltarApresentacao() {
      if (!(await confirmar({ titulo: 'Voltar à apresentação?', texto: 'A jornada fica desligada até você tocar em "Começar a jornada" de novo. Seus registros do app não são apagados.', ok: 'Voltar' }))) return;
      await salvarJogo({ inicio: '', descansos: [] }); cfg.value = null;
    }
    // ---------- Rádio de hoje ----------
    const ativos = computed(() => chamados.value.filter((c) => !c.excluido && c.ativo !== false));
    watch(() => [jogo.value?.inicio, ativos.value.length, radios.value[hoje]], ([ini, n, r]) => { if (ini && n && !r) CH.garantirRadio(hoje); }, { immediate: true });
    const regsVivos = computed(() => registros.value.filter((r) => !r.excluido));
    const radioHoje = computed(() => {
      const ids = radios.value[hoje]?.ids || [];
      const adiados = new Set(regsVivos.value.filter((r) => r.tipo === 'adiar' && r.data === hoje).map((r) => r.chamadoId));
      const feitos = new Set(regsVivos.value.filter((r) => r.tipo === 'chamado' && r.data === hoje).map((r) => r.chamadoId));
      const jaAdiadoParaHoje = new Set(regsVivos.value.filter((r) => r.tipo === 'adiar' && r.para === hoje).map((r) => r.chamadoId));
      return ids.map((id) => chamados.value.find((c) => c.id === id)).filter((c) => c && !c.excluido && (c.ativo !== false || feitos.has(c.id))).map((c) => ({ c, feito: feitos.has(c.id), adiado: adiados.has(c.id), obrigatorio: jaAdiadoParaHoje.has(c.id) }));
    });
    const marcarCh = async (x) => { await CH.marcarChamado(hoje, x.c.id, !x.feito); if (!x.feito) avisar('✓ ' + (x.c.jogoNome || x.c.nome)); };
    const neg = ref(null); // { x, modo: 'menu' | 'troca' }
    const usadas = computed(() => CH.negociacoesUsadas(registros.value, hoje));
    const limiteNeg = computed(() => E.value?.negociacao || { dia: 1, semana: 4 });
    const podeNegociar = computed(() => usadas.value.dia < limiteNeg.value.dia && usadas.value.semana < limiteNeg.value.semana);
    const custoTxt = (tipo) => { const c = E.value && CH.custoNegociacao(E.value, tipo); if (!c) return 'sem recursos'; const [r, v] = Object.entries(c)[0]; return v + ' ' + (Object.values(AREAS).find((a) => a.recurso === r)?.rnome || r); };
    const trocas = computed(() => (neg.value ? opcoesTroca(hoje, chamados.value, radios.value[hoje]?.ids || [], regsVivos.value.filter((r) => r.tipo === 'chamado').map((r) => ({ chamadoId: r.chamadoId, data: r.data }))) : []));
    async function trocar(para) {
      const custo = CH.custoNegociacao(E.value, 'troca'); if (!custo) { neg.value = null; return avisar('Recursos insuficientes para negociar'); }
      await CH.trocarChamado(hoje, neg.value.x.c.id, para.id, custo); neg.value = null; avisar('O rádio mudou a transmissão');
    }
    async function adiar() {
      const custo = CH.custoNegociacao(E.value, 'adiar'); if (!custo) { neg.value = null; return avisar('Recursos insuficientes para negociar'); }
      const ok = await CH.adiarChamado(hoje, neg.value.x.c.id, custo); neg.value = null;
      avisar(ok ? 'Adiado para amanhã (amanhã não dá para adiar de novo)' : 'Este já foi adiado uma vez: hoje é obrigatório');
    }
    const lista = ref(false);
    // Rádio em abas (v2.5): Hoje · Semana · Gerenciar · Arquivo
    const radioAba = ref(sessionStorage.getItem('radioAba') || 'hoje');
    const irRadio = (k) => { radioAba.value = k; sessionStorage.setItem('radioAba', k); };
    const gerenciando = computed(() => props.secao === 'radio' && radioAba.value === 'gerenciar');
    const rgDeAj = ref(sessionStorage.getItem('ajDe') === 'radio'); if (rgDeAj.value) sessionStorage.removeItem('ajDe');
    const sairGerenciar = () => { irRadio('hoje'); if (rgDeAj.value) { rgDeAj.value = false; emit('ir', 'mais'); } };
    const editarNoGerenciar = () => { neg.value = null; sessionStorage.setItem('rgAba', 'chamados'); irRadio('gerenciar'); };
    // ---------- lazer ----------
    const lazerHoje = computed(() => { const r = {}; for (const l of regsVivos.value) if (l.tipo === 'lazer' && l.data === hoje) r[l.sub] = (r[l.sub] || 0) + 1; return r; });
    const comLavi = ref(false);
    const ultimoLazer = computed(() => regsVivos.value.filter((l) => l.tipo === 'lazer' && l.data === hoje).sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)))[0]);
    async function lazer(sub) {
      const L = LAZER[sub];
      if ((lazerHoje.value[sub] || 0) >= L.max) return avisar('Limite de hoje atingido para ' + L.nome.toLowerCase() + ' (ainda vale registrar amanhã)');
      await CH.registrarLazer(sub, sub === 'filme' || sub === 'episodio' ? comLavi.value : false);
      avisar('+' + L.xp + ' XP · ' + L.nome + (sub === 'livroFim' ? ' · baú garantido!' : ''));
    }
    const desfazerLazer = async () => { if (ultimoLazer.value) { await CH.desfazerRegistro(ultimoLazer.value.id); avisar('Último registro desfeito'); } };
    // ---------- trabalho estendeu ----------
    const planoHoje = vivo(() => db.meta.get('diaPlano-' + hoje), null);
    const trabFim = computed(() => planoHoje.value?.trabalhoFim || '');
    const trab = ref(null);
    const agoraHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const abrirTrab = () => { trab.value = { fim: trabFim.value || agoraHM() }; };
    async function salvarTrab(limpar = false) {
      await DS.trabalhoEstendeu(hoje, limpar ? null : trab.value.fim); trab.value = null;
      avisar(limpar ? 'Noite de volta ao normal' : 'A noite foi reorganizada a partir das ' + (planoHoje.value?.trabalhoFim || ''));
    }
    const r27 = ref(false);
    // telas do jogo (tela cheia por cima do app)
    const tela = ref(null);
    const abrirTela = (t) => { tela.value = t; document.body.style.overflow = 'hidden'; };
    const fecharTela = () => { tela.value = null; document.body.style.overflow = ''; };
    limparDuplicadasLua();
    // ---------- aleatórias da Rotina → Chamados ----------
    const atividadesTodas = vivo(() => db.atividades.toArray(), []);
    const aleatorias = computed(() => CH.aleatoriasAtivas(atividadesTodas.value, hoje));
    async function migrarAleatorias() {
      const n = aleatorias.value.length;
      if (!(await confirmar({ titulo: `Virar ${n} aleatória(s) em Chamados?`, texto: aleatorias.value.map((a) => a.nome).join(', ') + '. Cada uma vira um Chamado com a mesma frequência por semana e sai da Rotina a partir de hoje (o histórico continua).', ok: 'Virar Chamados' }))) return;
      const feitos = await CH.aleatoriasParaChamados(atividadesTodas.value); avisar(`${feitos} Chamado(s) criados a partir das aleatórias`);
    }
    // ---------- lazer unificado com Hobbies (filme / livro / série terminados) ----------
    const leiturasHob = vivo(() => db.pLeituras.toArray(), []);
    const hob = ref(null); // { tipo, titulo, comLavinia }
    const opcoesHob = computed(() => (hob.value ? leiturasHob.value.filter((l) => !l.excluido && l.tipo === hob.value.tipo && l.status !== 'concluido').map((l) => l.titulo) : []));
    const abrirHob = (tipo) => { hob.value = { tipo, titulo: '', comLavinia: comLavi.value }; };
    async function salvarHob() {
      const h = hob.value, t = h.titulo.trim(); if (!t) return avisar('Dê o nome');
      const ex = leiturasHob.value.find((l) => !l.excluido && l.tipo === h.tipo && l.titulo.trim().toLowerCase() === t.toLowerCase());
      const id = await salvarLeitura({ ...(ex ? JSON.parse(JSON.stringify(ex)) : {}), titulo: t, tipo: h.tipo, status: 'concluido' });
      await db.pLeituras.update(id, { comLavinia: !!h.comLavinia });
      const L = LAZER[{ livro: 'livroFim', filme: 'filme', serie: 'serieFim' }[h.tipo]];
      hob.value = null; avisar(`+${L.xp} XP · ${t} entrou em Hobbies como concluído` + (L.bau ? ' · baú garantido!' : ''));
    }
    const vigiar = ref(false); setTimeout(() => { vigiar.value = true; }, 4000); // depois que o Início carregou
    // ---------- desafios de conhecimento ----------
    const dz = ref(null); // 'alemao' | 'tome' | 'maquina'
    const desafiosPosto = computed(() => {
      const e = E.value; if (!e || e.postoInfo.chegou) return [];
      return e.postoInfo.desafios.map((sub) => {
        const feito = !e.postoInfo.faltam.includes(sub);
        const tentou = sub !== 'pos' && DZ.tentouHoje(registros.value, e.posto, sub, hoje);
        const nome = DESAFIO[sub].nome;
        const info = sub === 'pos' ? `${DESAFIO.pos.semanas} semanas seguidas com ${DESAFIO.pos.minutosSemana / 60} h de Pós (o cronômetro da Pós conta)` : sub === 'tome' ? `${DESAFIO.tome.puzzles} puzzles de xeque-mate` : sub === 'decifrar' ? `ler a mensagem inteira em alemão e acertar ${DESAFIO.decifrar.acertos} de ${DESAFIO.decifrar.perguntas} perguntas sobre ela` : `decifrar ${DESAFIO.alemao.acertos} de ${DESAFIO.alemao.perguntas} trechos`;
        return { sub, nome, feito, tentou, info };
      });
    });
    const MAQ_LORE = 'No porão da torre há um computador de antes da Queda. Ele só responde a quem fala a língua dele: IA e dados.';
    const maq = computed(() => { const n = E.value?.maquina || 0; const prox = MAQUINA.find((m) => m.nivel === n + 1); return { n, prox, tentou: DZ.tentouHoje(registros.value, -1, 'maquina', hoje) }; });
    // poderes da máquina (calculados dos seus registros)
    const poderes = computed(() => {
      const e = E.value; if (!e) return [];
      const n = e.maquina || 0, r = [], H = e.historico.filter((h) => h.moral != null && !h.descanso && !h.viagem);
      if (n >= 1) { const seg = (() => { const d = new Date(hoje + 'T12:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); })(); const sem = H.filter((h) => h.data >= seg); const m = sem.length ? Math.round(sem.reduce((a, h) => a + h.moral, 0) / sem.length) : null; r.push({ t: 'Moral prevista da semana', v: m == null ? 'sem dados ainda' : (FAIXA[faixaMoral(m)]?.[0] || '') + ' · ' + m }); }
      if (n >= 2) r.push({ t: 'Névoa', v: e.nevoa ? 'já avançou: reacenda o rádio' : e.seqCritica ? `${e.seqCritica} dia(s) crítico(s) seguidos — mais ${MORAL.nevoaDias - e.seqCritica} e ela avança` : 'longe por enquanto' });
      if (n >= 3) { const DOW = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']; const g = {}; for (const h of H.filter((x) => !x.aberto)) { const d = new Date(h.data + 'T12:00').getDay(); (g[d] ||= []).push(h.moral); } const piores = Object.entries(g).filter(([, v]) => v.length >= 2).map(([d, v]) => [d, v.reduce((a, b) => a + b, 0) / v.length]).sort((a, b) => a[1] - b[1]); r.push({ t: 'Seu dia mais difícil', v: piores.length ? `${DOW[piores[0][0]]} (moral média ${Math.round(piores[0][1])})` : 'preciso de mais semanas' }); }
      if (n >= 4) { const ordem = [...radioHoje.value].filter((x) => !x.feito && !x.adiado).sort((a, b) => ['rapido', 'medio', 'grande'].indexOf(a.c.tamanho) - ['rapido', 'medio', 'grande'].indexOf(b.c.tamanho)); r.push({ t: 'Ordem sugerida dos Chamados', v: ordem.length ? ordem.map((x) => x.c.jogoNome || x.c.nome).join(' → ') + ' (comece pelo rápido: embalo)' : 'nada pendente' }); }
      if (n >= 5) { const mes = hoje.slice(0, 7); const hm = e.historico.filter((h) => h.data.startsWith(mes)); const ms = hm.filter((h) => h.moral != null && !h.descanso); const firmes = ms.filter((h) => h.moral >= MORAL.firme && !h.aberto).length; r.push({ t: 'Relatório do mês', v: `${hm.reduce((a, h) => a + (h.xp || 0), 0)} XP · moral média ${ms.length ? Math.round(ms.reduce((a, h) => a + h.moral, 0) / ms.length) : '–'} · ${firmes} dias firmes · ${regsVivos.value.filter((x) => x.tipo === 'chamado' && x.data.startsWith(mes)).length} Chamados` }); }
      return r;
    });
    // ---------- Agora e Turno de hoje (a Rotina do dia como missões) ----------
    const agoraMin = ref(new Date().getHours() * 60 + new Date().getMinutes());
    const tmr = setInterval(() => { const d = new Date(); agoraMin.value = d.getHours() * 60 + d.getMinutes(); }, 30000);
    onUnmounted(() => clearInterval(tmr));
    const hm2 = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    const missao = (o) => {
      const c = calc.value, a = o.a, sug = (!a.jogoNome || !a.jogoLore) ? loreSugerida(a.nome, areaDe(o)) : null;
      const area = AREAS[areaDe(o)];
      return { o, id: o.id || (a.id + '|' + (o.hora || '')), nome: a.jogoNome || sug.jogoNome, real: a.nome, lore: a.jogoLore || sug.jogoLore, hora: o.hora || '', nota: o.nota || '',
        feito: c.feito(o.st), falhou: o.st === 'n', justo: o.st === 'j', outro: o.st === 'o', outraPessoa: a.outraPessoa || '', area: area?.nome || '', cor: area?.cor || '#F2A24A', passeio: a.id === ATIV_PASSEIO, estudo: a.noite === 'estudo' || areaDe(o) === 'foco' };
    };
    const ocsHoje = computed(() => (calc.value ? calc.value.ocorrencias(hoje).filter((o) => !o.a.agua).map((o) => ({ ...o, st: calc.value.status(o, hoje) })) : []));
    const missoes = computed(() => ocsHoje.value.map(missao));
    const turnoHoje = computed(() => {
      // sem horário no topo (organizadas por área e nome); com horário na linha do tempo
      const g = [['Ao longo do dia', []], ['Manhã', []], ['Tarde', []], ['Noite', []]];
      const ord = (a, b) => a.hora && b.hora ? a.hora.localeCompare(b.hora) : (a.area || '~').localeCompare(b.area || '~', 'pt') || a.real.localeCompare(b.real, 'pt');
      for (const m of [...missoes.value].sort(ord)) {
        const h = m.hora ? hm2(m.hora) : null; g[h == null ? 0 : h < 720 ? 1 : h < 1080 ? 2 : 3][1].push(m);
      }
      return g.filter((x) => x[1].length);
    });
    const feitosHoje = computed(() => missoes.value.filter((m) => m.feito).length);
    // Casa: tarefas semanais/mensais ficam na Rotina e valem Chamado; o Rádio só mostra (marcar aqui = marcar na Rotina)
    const casaChamados = computed(() => missoes.value.filter((m) => m.o.a.casa && m.o.a.chamado));
    const agora = computed(() => {
      const p = missoes.value.filter((m) => !m.feito && !m.falhou && !m.justo); const c = p.filter((m) => m.hora).sort((a, b) => a.hora.localeCompare(b.hora));
      const x = c[0] || p[0]; return x ? { ...x, atrasada: !!x.hora && hm2(x.hora) < agoraMin.value - 30 } : null;
    });
    async function cumprir(m) {
      if (m.passeio) { sessionStorage.setItem('luaAba', 'hoje'); return emit('ir', 'lua'); }
      await marcar(hoje, m.o.a.id, m.o.horaOrig ?? m.o.hora, m.feito ? null : 'f');
      avisar(m.feito ? '↺ ' + m.nome + ' desmarcada' : '✓ ' + m.nome);
    }
    // Turno de hoje (v2.5.3): 1º toque = feito · 2º = não fiz · 3º = desmarca
    async function ciclo(m) {
      if (m.passeio && !m.feito && !m.falhou && !m.justo) return cumprir(m);
      // ✓ fiz → (outra pessoa fez) → ✕ não fiz → ☂ força maior → desmarca
      const outra = m.outraPessoa;
      const prox = m.justo ? null : m.falhou ? 'j' : m.outro ? 'n' : m.feito ? (outra ? 'o' : 'n') : 'f';
      const quem = prox === 'o' && m.o.t?.pessoas?.length === 1 ? m.o.t.pessoas[0] : null;
      const ok = await marcar(hoje, m.o.a.id, m.o.horaOrig ?? m.o.hora, prox, quem);
      if (ok === false) return avisar('Esse dia não pode mais ser editado');
      avisar(prox === 'f' ? '✓ ' + m.nome : prox === 'o' ? '✓ ' + outra + ' fez · ' + m.nome : prox === 'n' ? '✕ ' + m.nome + ' · não fiz' : prox === 'j' ? '☂ ' + m.nome + ' · força maior (não conta como falha). Motivo: na Rotina' : '↺ ' + m.nome + ' desmarcada');
    }
    const focar = () => emit('ir', 'pos');
    // ---------- a base ----------
    const base = computed(() => Object.entries(E.value?.estruturas || {}).filter(([, x]) => x.nivel).map(([k, x]) => ({ k, nome: ESTRUTURAS[k]?.nome || k, nivel: x.nivel, dano: !!x.danificada })));
    // ---------- Diário do Vale ----------
    const capitulo = computed(() => {
      const e = E.value; if (!e) return null; const p = e.postoInfo;
      if (p.chegou) { const f = LORES()[9][9]; return { n: 100, titulo: 'O Farol', texto: f.diario, radio: f.radio, prox: '' }; }
      const LR = LORES()[p.regiao];
      if (LR) return { img: 'img/postos/p' + (p.regiao * 10 + p.idx) + '.webp', n: p.regiao * 10 + p.idx + 1, titulo: p.nome, texto: LR[p.idx]?.diario, radio: LR[p.idx]?.radio, trad: LR[p.idx]?.trad, prox: p.idx < 9 ? 'Próximo capítulo ao conquistar o posto ' + (p.idx + 2) + '.' : (p.regiao === 0 ? 'O próximo capítulo está depois da Passagem do Norte.' : 'O próximo capítulo está na próxima região.') };
      return { n: p.idx + 1, titulo: p.regiaoNome, texto: REGIOES_LORE[p.regiao], prox: '' };
    });
    // ---------- Triagem da Casa e Reserva ----------
    const proxMes = (() => { const d = new Date(hoje + 'T12:00'); d.setDate(1); d.setMonth(d.getMonth() + 1); return d.toISOString().slice(0, 7); })();
    const planoProx = vivo(async () => ((await db.meta.get('finPlanos'))?.meses || []).includes(proxMes), true);
    const lembrarPlano = computed(() => +hoje.slice(8, 10) >= 25 && !planoProx.value);
    const nomeProx = new Date(proxMes + '-15T12:00').toLocaleDateString('pt-BR', { month: 'long' });
    // Fase 6: livros terminados viram páginas do Diário do Vale (estante do Refúgio)
    const estanteDb = vivo(() => db.pLeituras.toArray(), []);
    const missoesSaude = vivo(async () => (await db.sMissoes.toArray()).filter((m) => !m.excluido && m.concluidaEm), []);
    const estante = computed(() => estanteDb.value.filter((l) => !l.excluido && l.tipo === 'livro' && l.status === 'concluido' && l.fim && (!jogo.value?.inicio || l.fim >= jogo.value.inicio)).sort((a, b) => b.fim.localeCompare(a.fim)));
    // Fase 8: países visitados viram capítulos do Diário do Vale; cuidados vencidos da Lua viram Chamados da Farejadora
    const paisesDb = vivo(() => db.vPaises.toArray(), []);
    // relatórios de expedição (Expedição da semana cumprida): uma página curta no Diário do Vale
    const REL = ['Voltamos antes da Névoa, com a mochila pesada e as botas gastas.', 'Uma semana inteira na estrada. A Lua dormiu a viagem de volta inteira.', 'Mapa atualizado, mantimentos no depósito, ninguém ferido.', 'Saímos com dúvida e voltamos com sobra. O Refúgio comeu bem esta noite.', 'O rádio ficou ligado a semana toda esperando a nossa volta. Voltamos.'];
    const relatorios = computed(() => (estado.value?.baus || []).filter((b) => String(b.id).startsWith('expedicao|')).map((b, i) => ({ id: b.id, data: b.data, txt: REL[i % REL.length] })).reverse());
    // datas especiais (v2.1)
    const datasEspM = vivo(() => db.meta.get('datasEspeciais'), null);
    const datasEsp = computed(() => (datasEspM.value?.lista || []).filter((x) => !x.excluido));
    const nd = reactive({ nome: '', data: '' });
    async function addData() { if (!nd.nome.trim() || !nd.data) return avisar('Dê um nome e escolha a data'); const l = datasEspM.value?.lista || []; await db.meta.put({ chave: 'datasEspeciais', lista: [...l, { id: 'de' + Date.now().toString(36), nome: nd.nome.trim(), md: nd.data.slice(5), desde: hoje, excluido: false }], atualizadoEm: new Date().toISOString() }); Object.assign(nd, { nome: '', data: '' }); avisar('Data especial guardada'); }
    async function removerData(x) { const l = (datasEspM.value?.lista || []).map((y) => (y.id === x.id ? { ...y, excluido: true } : y)); await db.meta.put({ chave: 'datasEspeciais', lista: l, atualizadoEm: new Date().toISOString() }); }
    const especialHoje = computed(() => datasEsp.value.filter((x) => x.md === hoje.slice(5)));
    const mapaViajante = computed(() => paisesDb.value.filter((p) => !p.excluido && p.status === 'fui' && p.desde && (!jogo.value?.inicio || p.desde >= jogo.value.inicio)).sort((a, b) => b.desde.localeCompare(a.desde)).map((p) => ({ ...p, txt: capituloPais(p) })));
    const luaPlanosDb = vivo(() => db.luaPlanos.toArray(), []);
    const chamadosLua = computed(() => cuidadosVencidos(luaPlanosDb.value, hoje).map((p) => ({ ...p, ic: LUA_CATS[p.cat]?.ic || '🐾' })));
    const wTarefas = vivo(() => db.wTarefas.toArray(), []);
    const urgTrab = computed(() => atrasadasTrab(wTarefas.value, hoje));
    const irTrab = () => { sessionStorage.setItem('trabAba', 'hoje'); emit('ir', 'trabalho'); };
    const irLua = () => { sessionStorage.setItem('luaAba', 'saude'); emit('ir', 'lua'); };
    const irPlanejar = () => { sessionStorage.setItem('finAba', 'planejar'); emit('ir', 'financas'); };
    // Estudos: desafio diário de xadrez lembrado no Turno
    const eDes = vivo(() => db.eDesafio.toArray(), []);
    const estudoPend = computed(() => ({ desafio: !EH.diasDesafio(eDes.value).has(hoje) }));
    const irEstudo = () => emit('ir', 'xadrez');
    const casaInfo = vivo(async () => ({ triagem: !!(await db.meta.get('casaTriagem')), tarefas: (await db.casaTarefas.toArray()).filter((t) => !t.excluido).length, reserva: (await db.casaTarefas.toArray()).filter((t) => !t.excluido && t.reserva).length }), { triagem: true, tarefas: 0, reserva: 0 });
    // ---------- Rádio: pendentes (selo na barra de baixo) ----------
    watch(() => radioHoje.value.filter((x) => !x.feito && !x.adiado).length, (n) => window.dispatchEvent(new CustomEvent('radio-pendentes', { detail: n })), { immediate: true });
    // para as notificações (lembrete de Chamados e da Expedição): o que o Rádio sabe hoje
    watch(() => [radioHoje.value.filter((x) => !x.feito && !x.adiado).length + casaChamados.value.filter((m) => !m.feito).length, semana.value?.dom, semana.value ? semana.value.expedicao.filter((e) => e.feito < e.alvo).length : null, !!E.value?.ocosHoje?.cerco],
      ([p, dom, f, cerco]) => { try { localStorage.setItem('notifJogo', JSON.stringify({ data: hoje, radioPend: p, expDom: dom, expFalta: f, cerco })); } catch { /* */ } }, { immediate: true });
    // Ontem no Vale (v2.5.7): na primeira abertura do dia, o que você ganhou no último dia jogado
    const REC_INFO = { ...Object.fromEntries(Object.values(AREAS).map((a) => [a.recurso, { n: a.rnome, cor: a.cor }])), combustivel: { n: 'Combustível', cor: '#E07A5F' } };
    const DSEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    const ontemVisto = ref((() => { try { return localStorage.getItem('ontemVisto'); } catch { return null; } })());
    const ontem = computed(() => {
      const h = [...(E.value?.historico || [])].reverse().find((x) => x.data < hoje);
      if (!h) return null;
      const quando = DSEM[new Date(h.data + 'T12:00').getDay()] + ' ' + h.data.slice(8) + '/' + h.data.slice(5, 7);
      return { titulo: (h.data === somaDias(hoje, -1) ? 'ONTEM NO VALE · ' : 'ÚLTIMO DIA NO VALE · ') + quando, viagem: !!h.viagem, descanso: !!h.descanso, moral: h.moral, xp: h.xp || 0, feitos: h.feitos ?? null, total: h.total ?? null,
        areas: Object.entries(h.areas || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, n: AREAS[k]?.nome || k, v, cor: AREAS[k]?.cor || '#B3AA9C' })),
        rec: Object.entries(h.rec || {}).filter(([, v]) => v).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, n: REC_INFO[k]?.n || k, v, cor: REC_INFO[k]?.cor || '#B3AA9C' })) };
    });
    const mostrarOntem = computed(() => !!ontem.value && ontemVisto.value !== hoje);
    const fecharOntem = () => { ontemVisto.value = hoje; try { localStorage.setItem('ontemVisto', hoje); } catch { /* */ } };
    const duoOf = usarOfensiva(), ehDuoM = (m) => DUO_IDS.includes(m.o.a.id);
    // faixa da semana no Rádio: Chamados feitos / sorteados em cada dia (dom–sáb)
    const semanaCh = computed(() => { const dom = new Date(hoje + 'T12:00'); dom.setDate(dom.getDate() - dom.getDay());
      return 'DSTQQSS'.split('').map((l, i) => { const d = new Date(dom); d.setDate(dom.getDate() + i); const s = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        return { s, l, n: d.getDate(), hoje: s === hoje, t: radios.value[s]?.ids?.length || 0, f: new Set(regsVivos.value.filter((r) => r.tipo === 'chamado' && r.data === s).map((r) => r.chamadoId)).size }; }); });
    const radioTotal = computed(() => radioHoje.value.length + casaChamados.value.length + chamadosLua.value.length + urgTrab.value.length);
    const radioFeitos = computed(() => radioHoje.value.filter((x) => x.feito).length + casaChamados.value.filter((m) => m.feito).length);
    const irNotif = () => { sessionStorage.setItem('cfgSec', 'notif'); emit('ir', 'mais'); };
    // ---------- Refúgio (v2.13.0): cartões que arrastam, ações rápidas e "Mais do dia", com ordem escolhida em Organizar ----------
    const CARTOES = { duo: 'Duolingo', futebol: 'Futebol', lua: 'Lua', clima: 'Céu de hoje', agua: 'Água', lazer: 'Lazer · bônus', especial: 'Dia especial', estudo: 'Também no estudo' };
    const ACOES = { agua: ['+500 ml', '💧', '#6FB7E0', 'Beber 500 ml'], lua: ['Sair c/ Lua', '🐾', '#E2B6C4', 'Abrir o passeio da Lua'], radio: ['Rádio', '📻', '#F2A24A', 'Abrir o Rádio'],
      jogos: ['Jogos', '⚽', '#7FCB9B', 'Jogos de hoje'], foco: ['Foco', '⏱', '#B49BE0', 'Começar foco'], clima: ['Céu', '⛅', '#8FC7E8', 'Abrir o clima'], rotina: ['Rotina', '✓', '#C9A27A', 'Abrir a Rotina'], saude: ['Saúde', '♥', '#E8695C', 'Abrir a Saúde'] };
    const lerOrg = () => { try { return JSON.parse(localStorage.getItem('refugioOrg')) || {}; } catch { return {}; } };
    const orgS = ref(lerOrg()), org = ref(false);
    const ordem = (salvo, todos) => { const o = (salvo || []).filter((k) => todos[k]); return [...o, ...Object.keys(todos).filter((k) => !o.includes(k))]; };
    const ordemCartoes = computed(() => ordem(orgS.value.cartoes, CARTOES));
    const cartoesOn = computed(() => ordemCartoes.value.filter((k) => !(orgS.value.off || []).includes(k)));
    const acoesSel = computed(() => (orgS.value.acoes || ['agua', 'lua', 'radio', 'jogos', 'foco']).filter((k) => ACOES[k]));
    const acoesOn = computed(() => acoesSel.value.map((k) => ({ k, n: ACOES[k][0], ic: ACOES[k][1], cor: ACOES[k][2], rot: ACOES[k][3] })));
    const gravarOrg = (mud) => { orgS.value = { ...orgS.value, ...mud }; try { localStorage.setItem('refugioOrg', JSON.stringify(orgS.value)); } catch { /* */ } };
    const moverCartao = (k, d) => { const o = [...ordemCartoes.value], i = o.indexOf(k), j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; gravarOrg({ cartoes: o }); };
    const alternarCartao = (k) => { const off = orgS.value.off || []; gravarOrg({ off: off.includes(k) ? off.filter((x) => x !== k) : [...off, k] }); };
    const alternarAcao = (k) => { const a = acoesSel.value; if (a.includes(k)) gravarOrg({ acoes: a.filter((x) => x !== k) }); else if (a.length >= 5) avisar('Até 5 ações rápidas'); else gravarOrg({ acoes: [...a, k] }); };
    const radioPend = computed(() => radioHoje.value.filter((x) => !x.feito && !x.adiado).length);
    async function acao(k) {
      if (k === 'agua') { await beberAgua(500); return avisar('💧 +500 ml'); }
      if (k === 'lua') { sessionStorage.setItem('luaAba', 'hoje'); return emit('ir', 'lua'); }
      if (k === 'foco') return focar();
      emit('ir', { radio: 'radio', jogos: 'futebol', clima: 'clima', rotina: 'rotina', saude: 'saude' }[k]);
    }
    // ---------- Refúgio (v2.23.0): Ocos, próximas da Rotina, missões do Trabalho, recursos e história do posto ----------
    const oc = computed(() => E.value?.ocosHoje || { v: 0, i: 0, nome: 'Silêncio', cor: '#8FC27A', defesa: {} });
    const ocosMotivo = computed(() => { const u = oc.value.ult; if (!u) return 'Ainda sem dias fechados na jornada.'; if (!u.sobe && !u.desce) return 'O último dia fechado não mexeu na ameaça.';
      return [u.sobe && 'subiu ' + u.sobe, u.desce && 'caiu ' + u.desce].filter(Boolean).join(' e ').replace(/^./, (c) => c.toUpperCase()) + ' no último dia fechado.'; });
    const proximas = computed(() => { const p = missoes.value.filter((m) => !m.feito && !m.falhou && !m.justo && !m.outro); return [...p.filter((m) => m.hora).sort((a, b) => a.hora.localeCompare(b.hora)), ...p.filter((m) => !m.hora)].slice(0, 3); });
    const wPlanos = vivo(() => db.wPlanos.toArray(), []);
    const oficina = computed(() => {
      const p = W.planoDe(wPlanos.value, hoje), util = ![0, 6].includes(new Date(hoje + 'T12:00').getDay()); if (!p && !util) return null;
      const st = W.missoesStatus(p, wTarefas.value.filter((t) => !t.excluido));
      return { p, its: st?.its || [], feitas: st?.feitas || 0, total: st?.total || 0, vale: W.valeXpPlano(p), troca: agoraMin.value < W.TROCA_ATE };
    });
    async function alternarMissao(t) { await W.moverTarefa(t, t.status === 'feito' ? 'afazer' : 'feito'); if (t.status !== 'feito') avisar('✓ ' + t.titulo); }
    const trocarMissoes = () => { sessionStorage.setItem('abrirEncerrar', 'hoje'); emit('ir', 'trabalho'); };
    const totalRec = computed(() => recursos.value.reduce((a, r) => a + r.v, 0));
    const merc = vivo(() => lerMercador(), { reais: [] });
    const proxPremio = computed(() => (merc.value?.reais || []).filter((r) => !r.excluido).sort((a, b) => a.preco - b.preco).find((r) => r.preco > totalRec.value) || null);
    const aguaHoje = vivo(async () => (await db.agua.where('data').equals(hoje).toArray()).filter((x) => !x.excluido).reduce((a, x) => a + (+x.ml || 0), 0), 0);
    const hist = ref(false);
    const irTransmissao = () => { sessionStorage.setItem('radioAba', 'arquivo'); emit('ir', 'radio'); };
    return { oc, ocosMotivo, proximas, oficina, alternarMissao, trocarMissoes, totalRec, proxPremio, aguaHoje, hist, irTransmissao, hm2, semanaCh, CARTOES, ACOES, org, ordemCartoes, cartoesOn, acoesSel, acoesOn, moverCartao, alternarCartao, alternarAcao, acao, radioPend, orgOff: computed(() => orgS.value.off || []), ontem, mostrarOntem, fecharOntem, agoraMin, duoOf, ehDuoM, ciclo, irNotif, radioAba, irRadio, editarNoGerenciar, radioTotal, radioFeitos, datasEsp, nd, addData, removerData, especialHoje, relatorios, semana, ensaio: hoje < '2027-01-01', urgTrab, irTrab, casaChamados, missoesSaude, estante, mapaViajante, chamadosLua, irLua, estudoPend, irEstudo, lembrarPlano, nomeProx, irPlanejar, casaInfo, agora, turnoHoje, feitosHoje, nMissoes: computed(() => missoes.value.filter((m) => !m.justo).length), cumprir, focar, base, capitulo, livro, tela, abrirTela, fecharTela, aleatorias, migrarAleatorias, hob, opcoesHob, abrirHob, salvarHob, vigiar, dz, desafiosPosto, maq, MAQ_LORE, poderes, trabFim, trab, abrirTrab, salvarTrab, r27, radioHoje, marcarCh, neg, podeNegociar, usadas, limiteNeg, custoTxt, trocas, trocar, adiar, lista, chamados, ativos, TAMANHOS, AREAS, LAZER, lazerHoje, comLavi, lazer, ultimoLazer, desfazerLazer,
      E, jogo, diaN, faixaSem, faixaHoje, lavinia, LUA, recursos, posto, ultimo, descansoHoje, descansoValeu, dash, comecar, descansar, gerenciando, rgDeAj, sairGerenciar, cfg, abrirCfg, fecharCfg, cfgDeAj, salvarCfg, voltarApresentacao, MORAL, fmtData };
  },
  template: `
  <div class="tj" :class="{ 'so-ap': cfg || gerenciando }">
    <section v-if="gerenciando" class="ap">
      <AjCab :voltar="rgDeAj ? 'Ajustes' : 'Rádio'" area="CANAL 7" titulo="Rádio" sub="O que o rádio pode sortear para você." @voltar="sairGerenciar"></AjCab>
      <RadioGerenciar :chamados="chamados" :aleatorias="aleatorias.length" @ir="$emit('ir', $event)" @migrar="migrarAleatorias"/>
    </section>
    <section v-if="cfg" class="ap">
      <AjCab :voltar="cfgDeAj ? 'Ajustes' : 'Refúgio'" area="JOGO" titulo="Jornada" sub="Como o jogo conta os seus dias." @voltar="fecharCfg"></AjCab>
      <section class="ap-sec"><h3>Jornada</h3><div class="ap-card">
        <label class="ap-l"><span class="ap-t"><b>Início da jornada</b></span><input type="date" v-model="cfg.inicio" @change="salvarCfg"></label>
        <button class="ap-l ap-acao" @click="cfg = null; r27 = true">Montar a rotina de 2027</button>
        <button class="ap-l ap-acao" @click="voltarApresentacao">Voltar à apresentação</button>
      </div><p class="ap-nota">Mudar a data recalcula o jogo a partir dela (pede confirmação). Use na virada para começar em 01/01/2027. Nenhum registro do app é apagado.</p></section>
      <section class="ap-sec"><h3>Momentos</h3><div class="ap-card">
        <button class="ap-l" @click="cfg = null; irNotif()"><span class="ap-t"><b>Notificações e lembretes</b></span><span class="ap-ch">›</span></button>
      </div></section>
      <section class="ap-sec"><h3>Datas especiais</h3><div class="ap-card">
        <div v-for="x in datasEsp" :key="x.id" class="ap-l"><span class="ap-t"><b>{{ x.nome }}</b><small>{{ x.md.split('-').reverse().join('/') }}</small></span><button class="ap-perigo" style="border:0;background:none;min-height:44px" @click="removerData(x)">remover</button></div>
        <div class="ap-l"><input v-model="nd.nome" placeholder="Ex.: aniversário da Lua" aria-label="Nome da data" style="flex:1;width:auto;min-width:0"><input type="date" v-model="nd.data" aria-label="Data" style="width:150px;flex:none"></div>
        <button class="ap-l ap-add" @click="addData">Nova data especial</button>
      </div><p class="ap-nota">Aniversários e datas importantes viram um cartão no Refúgio e rendem um baú garantido no fim do dia.</p></section>
    </section>
    <button v-if="secao === 'refugio' && lembrarPlano" class="tj-triagem tj-plano" @click="irPlanejar"><span class="tj-et">POSTO DE TROCA · PLANO DO MÊS</span><b>Planeje {{ nomeProx }} antes de começar</b><small>Leva 3 minutos: renda, contas fixas e limites por categoria.</small></button>
    <button v-if="secao !== 'radio' && !casaInfo.triagem && casaInfo.tarefas" class="tj-triagem" @click="$emit('ir', 'triagem')"><span class="tj-et">TRIAGEM DA CASA · PENDENTE</span><b>Escolha o que é seu agora</b><small>{{ casaInfo.tarefas }} tarefas: o que for da Lavinia ou ficar para depois vai para a Reserva, sem cobrar nada.</small></button>
    <template v-if="jogo && !jogo.inicio">
      <div class="tj-hero"><div class="tj-hero-in">
        <span class="tj-et">DEPOIS DA QUEDA</span>
        <h3>Seis anos depois da Queda.</h3>
        <p class="tj-txt">Você, a Lavinia e a Lua têm uma torre, uma fogueira e um rádio que repete: "Aqui é o Farol". O que você faz no dia a dia mantém o Refúgio de pé.</p>
        <div class="tj-av"><img src="img/jogo/lavinia.webp" alt="Lavinia"><img src="img/jogo/lua.webp" alt="A Lua"></div>
      </div></div>
      <div class="tj-corpo">
        <p class="tj-txt">Para testar em dezembro, comece hoje. Na virada do ano você recomeça em 01/01/2027.</p>
        <button class="tj-btn" @click="comecar">Começar a jornada</button>
      </div>
    </template>
    <template v-else-if="E">
      <div v-if="secao === 'refugio'" class="rf-hero">
        <div class="rf-hero-top"><span class="tj-et rf-sub">{{ ensaio ? 'ENSAIO · ' : '' }}DIA {{ diaN }} · {{ posto.regiaoNome.toUpperCase() }} · POSTO {{ posto.idx + 1 }}/10</span>
          <div class="rf-hero-bts"><button class="rf-ic" aria-label="Organizar cartões" @click="org = true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg></button>
          <button class="rf-ic" aria-label="Configurar a jornada" @click="abrirCfg()">⋯</button></div></div>
        <div class="rf-anel" role="img" :aria-label="'Moral de hoje ' + (E.moralHoje ?? 'sem dados') + ', ' + feitosHoje + ' de ' + nMissoes + ' missões'">
          <svg viewBox="0 0 290 290" aria-hidden="true"><circle cx="145" cy="145" r="136" fill="none" stroke="rgba(236,230,220,.10)" stroke-width="8"/>
            <circle cx="145" cy="145" r="136" fill="none" :stroke="faixaHoje ? faixaHoje[1] : '#F2A24A'" stroke-width="8" stroke-linecap="round" :stroke-dasharray="(nMissoes ? feitosHoje / nMissoes * 854.5 : 0) + ' 855'" transform="rotate(-90 145 145)"/>
            <circle cx="145" cy="145" r="124" fill="none" stroke="rgba(242,162,74,.25)" stroke-width="1" stroke-dasharray="2 6"/></svg>
          <div class="tj-hero rf-cena"><div class="rf-cena-in"><small>MORAL</small><b>{{ E.moralHoje ?? '–' }}</b><span>{{ nMissoes ? feitosHoje + ' de ' + nMissoes + ' missões' : 'sem missões hoje' }}</span></div></div>
        </div>
        <h3 class="rf-posto">{{ posto.nome.toUpperCase() }}</h3>
        <p class="rf-frase"><template v-if="faixaSem">Moral da semana: <b :style="{ color: faixaSem[1] }">{{ faixaSem[0] }}</b> · </template>{{ lavinia }} {{ LUA[E.luaHumor] }}.</p>
      </div>
      <div v-else-if="secao !== 'radio'" class="tj-hero"><div class="tj-hero-in">
        <div class="tj-topo"><span class="tj-et">{{ ensaio ? 'ENSAIO · ' : '' }}DIA {{ diaN }} · {{ posto.regiaoNome.toUpperCase() }} · POSTO {{ posto.idx + 1 }}/10</span>
          <button class="tj-cfg" aria-label="Configurar a jornada" @click="abrirCfg()">⋯</button></div>
        <div class="tj-linha">
          <div class="tj-esq">
            <h3>{{ posto.nome }}</h3>
            <span class="tj-sub" v-if="faixaSem">Moral da semana: <b :style="{ color: faixaSem[1] }">{{ faixaSem[0] }} · {{ E.moralSemana }}</b></span>
            <span class="tj-sub" v-else>A moral da semana aparece após o primeiro dia.</span>
            <span class="tj-grupo"><span class="tj-av"><img src="img/jogo/lavinia.webp" alt="Lavinia"><img src="img/jogo/lua.webp" alt="A Lua"></span>{{ lavinia }} {{ LUA[E.luaHumor] }}.</span>
          </div>
          <div class="tj-anel" role="img" :aria-label="'Moral de hoje: ' + (E.moralHoje ?? 'sem dados')">
            <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" stroke="rgba(236,230,220,.12)" stroke-width="9" fill="none"/><circle cx="50" cy="50" r="42" :stroke="faixaHoje ? faixaHoje[1] : '#F2A24A'" stroke-width="9" fill="none" stroke-linecap="round" :stroke-dasharray="dash + ' 264'" transform="rotate(-90 50 50)"/></svg>
            <div><small>MORAL</small><b>{{ E.moralHoje ?? '–' }}</b></div>
          </div>
        </div>
      </div></div>
      <div class="tj-corpo">
        <template v-if="secao === 'radio'">
          <section v-if="radioAba !== 'gerenciar'" class="rdp" aria-label="Painel do rádio">
            <div class="rdp-topo"><span class="rdp-falante" aria-hidden="true"></span>
              <div class="rdp-visor"><small>CANAL 7 · FM {{ { hoje: '96.4', semana: '101.8', arquivo: '106.2' }[radioAba] }}</small><b>{{ posto.regiaoNome.toUpperCase() }} · POSTO {{ posto.idx + 1 }}/10</b><span>{{ ensaio ? 'ENSAIO · ' : '' }}DIA {{ diaN }} · MORAL {{ E.moralHoje ?? '–' }}</span></div>
              <button class="rdp-engr" aria-label="Gerenciar Chamados" @click="irRadio('gerenciar')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg></button></div>
            <div class="rdp-dial" aria-hidden="true"><span v-for="n in [88, 92, 96, 100, 104, 108]" :key="n" class="rdp-num" :style="{ left: 4 + (n - 88) / 20 * 92 + '%' }">{{ n }}</span><i v-for="t in 21" :key="t" class="rdp-tick" :class="{ g: (t - 1) % 4 === 0 }" :style="{ left: 4 + (t - 1) * 4.6 + '%' }"></i><span class="rdp-agulha" :style="{ left: { hoje: '22%', semana: '55%', arquivo: '86%' }[radioAba] }"></span></div>
            <div class="rdp-leds">
              <span v-if="E.nevoa"><i class="led v"></i><span><b>A Névoa avançou.</b> 3 dias seguidos com moral {{ MORAL.resgateMin }}+ recuperam o posto.</span></span>
              <span><i class="led a"></i><span>Chamados de hoje: <b>{{ radioFeitos }}/{{ radioTotal }}</b></span></span>
            </div>
            <div class="rdp-teclas" role="tablist" aria-label="Sintonia"><button v-for="[k, n, f] in [['hoje', 'Hoje', '96.4'], ['semana', 'Semana', '101.8'], ['arquivo', 'Arquivo', '106.2']]" :key="k" role="tab" :aria-selected="radioAba === k" :class="{ on: radioAba === k }" @click="irRadio(k)"><small>FM {{ f }}</small><b>{{ n }}</b></button></div>
          </section>
        </template>
        <div v-if="E.nevoa && secao !== 'radio'" class="tj-nevoa"><b>A Névoa avançou.</b> Faça 3 dias seguidos com moral {{ MORAL.resgateMin }} ou mais para reacender o rádio e recuperar o posto.</div>
        <template v-if="secao === 'refugio'">
        <RefugioBolhas @ir="$emit('ir', $event)"></RefugioBolhas>
        <section class="oc-card" :class="'oc-n' + oc.i" :style="{ '--oc': oc.cor }" aria-label="Ameaça dos Ocos">
          <div class="oc-cab"><span class="tj-et">OCOS · {{ oc.nome.toUpperCase() }}</span><b>{{ oc.v }} <small>/ 100</small></b></div>
          <div class="oc-bar" role="meter" aria-label="Ameaça dos Ocos" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="oc.v"><i :style="{ width: Math.max(2, oc.v) + '%' }"></i><span style="left:25%"></span><span style="left:50%"></span><span style="left:75%"></span></div>
          <small class="oc-mot">{{ ocosMotivo }}</small>
          <button v-if="oc.cerco" class="oc-alerta urg" @click="$emit('ir', 'radio')"><span><b>Defender a torre</b><small>Cumpra todos os Chamados de hoje ({{ oc.defesa.feitos }}/{{ oc.defesa.total }}) e feche o dia com moral 70+ (agora {{ oc.defesa.moral ?? '–' }}). Senão, os Ocos derrubam uma estrutura.</small></span><i>Rádio ›</i></button>
          <button v-else-if="oc.v >= 50" class="oc-alerta" @click="$emit('ir', 'radio')"><span><b>Ocos rondando a torre.</b><small>Cada Chamado cumprido hoje afasta 10. Chamado perdido custa 50% a mais.</small></span><i>Rádio ›</i></button>
          <p v-else-if="oc.v >= 25" class="oc-txt">Pegadas perto da cerca. Um dia firme afasta 8.</p>
        </section>
        <section class="rf-sec" aria-label="Próximas da Rotina"><div class="rf-cab"><span class="tj-et">PRÓXIMAS DA ROTINA</span><button class="tj-link" @click="$emit('ir', 'rotina')">o dia ›</button></div>
          <button v-for="m in proximas" :key="m.id" class="rf-tk" :class="{ atras: m.hora && hm2(m.hora) < agoraMin - 30 }" :aria-label="'Cumprir ' + m.real" @click="cumprir(m)">
            <span class="rf-tk-h">{{ m.hora || 'hoje' }}</span><span class="rf-tk-t"><b>{{ m.real }}</b><small>{{ m.nome }}</small></span><span class="rf-tk-ck" aria-hidden="true">{{ m.passeio ? '🐾' : '' }}</span></button>
          <p v-if="!proximas.length" class="tj-txt">{{ nMissoes ? 'Tudo da Rotina cumprido hoje. A fogueira está acesa.' : 'Sem atividades na Rotina hoje.' }}</p>
        </section>
        <section v-if="oficina" class="rf-sec" aria-label="Missões do Trabalho"><div class="rf-cab"><span class="tj-et">OFICINA · MISSÕES DE HOJE</span><span class="rf-cont">{{ oficina.feitas }}/{{ oficina.total || 3 }}{{ oficina.vale ? ' · +60 XP' : '' }}</span></div>
          <button v-for="t in oficina.its" :key="t.id" class="rf-tk" :class="{ feito: t.status === 'feito' }" :aria-pressed="t.status === 'feito'" @click="alternarMissao(t)">
            <span class="rf-tk-ck2" aria-hidden="true">{{ t.status === 'feito' ? '✓' : '' }}</span><span class="rf-tk-t"><b>{{ t.titulo }}</b></span></button>
          <p class="rf-nota">{{ !oficina.p ? 'Nenhuma missão escolhida ontem.' : oficina.vale ? 'Escolhidas no "Encerrar o dia".' : 'Escolhidas depois das 11h: não valem XP.' }} {{ oficina.troca ? 'Não deu? Troque até as 11h sem perder o XP.' : '' }}
            <button v-if="oficina.troca || !oficina.p" class="tj-link" @click="trocarMissoes">{{ oficina.p ? 'trocar' : 'escolher' }}</button></p>
        </section>
        <section v-if="acoesOn.length" class="rf-sec"><div class="rf-cab"><span class="tj-et">MAIS DO DIA</span><button class="tj-link" @click="org = true">organizar</button></div>
          <div class="rf-acoes">
            <button v-for="a in acoesOn" :key="a.k" class="rf-acao" :aria-label="a.rot" @click="acao(a.k)"><span :style="{ '--c': a.cor }">{{ a.ic }}<i v-if="a.k === 'radio' && radioPend" class="rf-selo">{{ radioPend }}</i></span><small>{{ a.k === 'agua' ? (aguaHoje / 1000).toFixed(1).replace('.', ',') + ' L · +500' : a.n }}</small></button>
          </div>
        </section>
        <section class="rf-sec rf-rec" aria-label="Recursos"><div class="rf-cab"><span class="tj-et">RECURSOS · {{ totalRec }}</span><button class="tj-link" @click="$emit('ir', 'taverna')">Taverna ›</button></div>
          <div class="rf-rec-g"><span v-for="r in recursos" :key="r.n"><b :style="{ color: r.cor }">{{ r.v }}</b><small>{{ r.n }}</small></span></div>
          <p v-if="proxPremio" class="rf-nota">Próximo prêmio: <b>{{ proxPremio.nome }}</b> · faltam {{ proxPremio.preco - totalRec }}</p>
        </section>
        <section v-if="cartoesOn.length" class="rf-sec" aria-label="Hoje no Vale">
          <div class="rf-cab"><span class="tj-et">HOJE NO VALE · ARRASTE ›</span></div>
          <div class="rf-trilho" role="list">
            <template v-for="k in cartoesOn" :key="k">
            <div v-if="k === 'duo'" class="rf-slide">
<DuoHoje @ir="$emit('ir', $event)"></DuoHoje>
            </div>
            <div v-else-if="k === 'futebol'" class="rf-slide">
<FutebolHoje @ir="$emit('ir', $event)"></FutebolHoje>
            </div>
            <div v-else-if="k === 'lua'" class="rf-slide">
<LuaHoje @ir="$emit('ir', $event)"></LuaHoje>
            </div>
            <div v-else-if="k === 'clima'" class="rf-slide">
<ClimaHoje @ir="$emit('ir', $event)"></ClimaHoje>
            </div>
            <div v-else-if="k === 'agua'" class="rf-slide">
<AguaRapida @ir="$emit('ir', $event)"></AguaRapida>
            </div>
            <div v-else-if="k === 'especial'" class="rf-slide">
        <section v-if="secao === 'refugio' && especialHoje.length" class="tj-radio tj-esp"><span class="tj-et" style="color:#E2B6C4">HOJE É UM DIA ESPECIAL</span><b v-for="x in especialHoje" :key="x.id" class="tj-esp-t">{{ x.nome }}</b><small>A fogueira está mais alta hoje. Ao fim do dia, um baú garantido.</small></section>
            </div>
            <div v-else-if="k === 'lazer'" class="rf-slide">
        <div class="tj-lazer">
          <div class="tj-rd-cab"><span class="tj-et">LAZER · BÔNUS</span><label class="tj-lavi"><input type="checkbox" v-model="comLavi"> com a Lavinia</label></div>
          <div class="tj-lz-bt">
            <button @click="abrirHob('filme')">Filme</button>
            <button @click="lazer('episodio')">Episódio<small v-if="lazerHoje.episodio">{{ lazerHoje.episodio }}</small></button>
            <button @click="lazer('livro')">Leitura<small v-if="lazerHoje.livro">{{ lazerHoje.livro }}</small></button>
            <button @click="abrirHob('livro')">Terminei livro/série</button>
          </div>
          <button v-if="ultimoLazer" class="tj-link" @click="desfazerLazer">desfazer último</button>
        </div>
            </div>
            <div v-else-if="k === 'estudo'" class="rf-slide">
        <section v-if="secao === 'refugio' && estudoPend.desafio" class="tj-turno es5-turno"><div class="tj-nv-l"><h3>Também no estudo</h3></div>
          <button v-if="estudoPend.desafio" class="tj-ms" @click="irEstudo('xadrez')"><span class="tj-ck2"></span><span class="tj-ms-t"><b>Desafio diário de xadrez</b><small>chess.com e Duolingo · até meia-noite</small></span></button>
        </section>
            </div>
            </template>
          </div>
        </section>
        <section v-if="capitulo" class="rf-sec rf-hist"><span class="tj-et">HISTÓRIA DO POSTO {{ posto.idx + 1 }}</span>
          <button class="rf-tk" @click="hist = true"><span class="rf-tk-t"><b>Diário do posto</b><small>{{ capitulo.titulo }}</small></span><i class="rf-ir">ler ›</i></button>
          <button class="rf-tk" @click="irTransmissao"><span class="rf-tk-t"><b>Transmissão do rádio</b><small>Arquivo do Farol</small></span><i class="rf-ir">ouvir ›</i></button>
        </section>
        <details class="rf-det"><summary>Base, desafio do posto e Máquina</summary>
        <section class="tj-base">
          <div class="tj-nv-l"><h3>A base</h3><span>{{ base.length }} CONSTRUÍDA{{ base.length === 1 ? '' : 'S' }}</span></div>
          <div class="tj-base-l">
            <span v-for="b in base" :key="b.k" class="tj-est" :class="{ dano: b.dano }"><b>{{ b.nome }}</b><small>{{ b.dano ? 'danificada!' : 'nível ' + b.nivel }}</small></span>
            <span v-if="!base.length" class="tj-txt">Nenhuma estrutura ainda. Junte recursos e construa a primeira.</span>
          </div>
          <div class="tj-ag-bt"><button class="tj-btn2" @click="abrirTela('refugio')">Construir e consertar</button></div>
        </section>
        <div class="tj-nivel"><div class="tj-nv-l"><b>Nível {{ E.nivel.nivel }}</b><span>{{ E.nivel.xpNoNivel }} / {{ E.nivel.xpProx }} XP</span></div>
          <div class="tj-bar"><i :style="{ width: E.nivel.pct + '%' }"></i></div></div>
        <div class="tj-posto" v-if="!posto.chegou">
          <div class="tj-nv-l"><b>Rumo a: {{ posto.nome }}</b><span>{{ posto.progresso }} de {{ posto.dias }} dias</span></div>
          <div class="tj-pts"><i v-for="n in posto.dias" :key="n" :class="{ on: n <= posto.progresso }"></i></div>
          <small>Cada dia com moral {{ posto.limite }} ou mais conta (não precisam ser seguidos).</small>
        </div>
        <div class="tj-posto" v-else><b>Você chegou ao Farol.</b></div>
        <div v-if="desafiosPosto.length" class="tj-dz">
          <span class="tj-et">DESAFIO DESTE POSTO</span>
          <div v-for="d in desafiosPosto" :key="d.sub" class="tj-dz-it" :class="{ ok: d.feito }">
            <div class="tj-ch-t"><b>{{ d.feito ? '✓ ' : '' }}{{ d.nome }}</b><span>{{ d.info }}</span></div>
            <button v-if="!d.feito && d.sub !== 'pos'" class="tj-btn2" :disabled="d.tentou" @click="dz = d.sub">{{ d.tentou ? 'Amanhã' : 'Enfrentar' }}</button>
          </div>
        </div>
        <div class="tj-dz tj-maq">
          <div class="tj-rd-cab"><span class="tj-et">MÁQUINA PENSANTE · NÍVEL {{ maq.n }}/5</span>
            <button v-if="maq.prox" class="tj-link" :disabled="maq.tentou" @click="dz = 'maquina'">{{ maq.tentou ? 'Volte amanhã' : 'Consertar' }}</button></div>
          <p v-if="!maq.n" class="tj-txt">{{ MAQ_LORE }} Próximo: <b>{{ maq.prox.nome }}</b> (libera "{{ maq.prox.poder }}").</p>
          <div v-for="p in poderes" :key="p.t" class="tj-poder"><b>{{ p.t }}</b><span>{{ p.v }}</span></div>
          <p v-if="maq.n && maq.prox" class="tj-txt">Próximo nível: <b>{{ maq.prox.nome }}</b> → {{ maq.prox.poder }}.</p>
        </div>
        </details>
        <Modal v-if="hist && capitulo" :titulo="'Diário do posto ' + (posto.idx + 1)" @fechar="hist = false">
        <section class="tj-diario"><span class="tj-et" style="color:#6FB3C8">DIÁRIO DO VALE · CAPÍTULO {{ capitulo.n }}</span><img v-if="capitulo.img" class="tj-cap-img" :src="capitulo.img" :alt="'Ilustração: ' + capitulo.titulo" loading="lazy"><h3>{{ capitulo.titulo }}</h3>
          <p>"{{ capitulo.texto }}"</p><small v-if="capitulo.prox">{{ capitulo.prox }}</small>
          <div v-for="m in missoesSaude" :key="m.id" class="tj-estante"><span class="tj-et" style="color:#7FC98F">ENFERMARIA · {{ m.nome.toUpperCase() }}</span><p>"{{ m.lore || 'Missão de saúde cumprida.' }} Feito em {{ m.concluidaEm.split('-').reverse().join('/') }}."</p></div>
          <div v-if="relatorios.length" class="tj-estante"><span class="tj-et" style="color:#C9A27A">RELATÓRIOS DE EXPEDIÇÃO · {{ relatorios.length }}</span>
            <p v-for="r in relatorios.slice(0, 3)" :key="r.id">"{{ r.txt }}" <small>{{ r.data.split('-').reverse().join('/') }}</small></p></div>
          <div v-if="mapaViajante.length" class="tj-estante"><span class="tj-et" style="color:#E0A458">MAPA DO VIAJANTE · {{ mapaViajante.length }} {{ mapaViajante.length > 1 ? 'PAÍSES' : 'PAÍS' }}</span>
            <p v-for="p in mapaViajante.slice(0, 3)" :key="p.id">"{{ p.txt }}" <small>{{ p.desde.split('-').reverse().join('/') }}</small></p></div>
          <div v-if="estante.length" class="tj-estante"><span class="tj-et" style="color:#E2B6C4">ESTANTE DO REFÚGIO · {{ estante.length }} LIVRO{{ estante.length > 1 ? 'S' : '' }}</span>
            <p v-for="l in estante.slice(0, 3)" :key="l.id">"Li <b>{{ l.titulo }}</b> à luz da fogueira{{ l.comLavinia ? ', com a Lavinia' : '' }}.{{ l.nota ? ' ' + '★'.repeat(l.nota) : '' }}{{ l.comentario ? ' ' + l.comentario : '' }}"</p></div></section>
        </Modal>
        </template>
        <template v-if="secao === 'radio'">
        <section v-if="radioAba === 'hoje'" class="tj-radio rd-hoje">
          <div v-if="oc.cerco" class="oc-alerta urg"><span><b>Defender a torre · Ocos em Cerco</b><small>Cumpra todos os Chamados de hoje ({{ oc.defesa.feitos }}/{{ oc.defesa.total }}) e feche o dia com moral 70+. Se falhar, uma estrutura cai.</small></span></div>
          <p v-if="!radioTotal" class="tj-txt">{{ !ativos.length ? 'Nenhum Chamado na lista. Abra Gerenciar para usar a lista combinada ou criar os seus.' : 'Silêncio no rádio hoje. Nada pendente.' }}</p>
          <template v-if="radioHoje.length"><span class="rd-g">TRANSMISSÕES DE HOJE · {{ radioHoje.filter((x) => x.feito).length }}/{{ radioHoje.length }}</span>
            <div v-for="x in radioHoje" :key="x.c.id" class="rd-l rd-tk" :class="{ feito: x.feito, adiado: x.adiado }" :style="{ '--c': AREAS[x.c.area]?.cor || '#F2A24A' }">
              <button class="rd-ck" :aria-label="(x.feito ? 'Desmarcar ' : 'Marcar ') + x.c.nome" :disabled="x.adiado" @click="marcarCh(x)">{{ x.feito ? '✓' : '' }}</button>
              <span class="rd-t"><b>{{ x.c.nome }}</b><small>{{ x.c.jogoNome && x.c.jogoNome !== x.c.nome ? x.c.jogoNome + ' · ' : '' }}{{ TAMANHOS[x.c.tamanho]?.split(' ')[0].toLowerCase() }} · {{ AREAS[x.c.area]?.nome }}{{ x.obrigatorio ? ' · obrigatório' : '' }}{{ x.adiado ? ' · adiado para amanhã' : '' }}</small></span>
              <button v-if="!x.feito && !x.adiado" class="rd-mais" :aria-label="'Opções de ' + x.c.nome" @click="neg = { x, modo: 'menu' }">⋯</button>
            </div></template>
          <template v-if="casaChamados.length"><span class="rd-g" style="color:#C9A27A">CASA · ESTÃO NA ROTINA · {{ casaChamados.length }}</span>
            <div v-for="m in casaChamados" :key="m.id" class="rd-l rd-casa" :class="{ feito: m.feito }">
              <button class="rd-ck" :aria-label="(m.feito ? 'Feito: ' : 'Marcar ') + m.real" :disabled="m.feito" @click="cumprir(m)">{{ m.feito ? '✓' : '' }}</button>
              <span class="rd-t"><b>{{ m.o.a.ic }} {{ m.real }}</b><small>{{ m.nome && m.nome !== m.real ? m.nome + ' · ' : '' }}{{ m.feito ? 'cumprido' : m.o.atrasada ? 'atrasado ' + m.o.atrasada + ' dia(s)' : 'hoje' }} · Engenho</small></span>
            </div></template>
          <template v-if="chamadosLua.length"><span class="rd-g" style="color:#E2B6C4">LUA · {{ chamadosLua.length }}</span>
            <button v-for="c in chamadosLua" :key="c.id" class="rd-l rd-lua" @click="irLua"><span class="rd-ck"></span><span class="rd-t"><b>{{ c.ic }} {{ c.nome }} da Lua</b><small>venceu há {{ c.dias }} dia{{ c.dias > 1 ? 's' : '' }} · +30 XP de Laço</small></span><span class="rd-ir">Resolver ›</span></button></template>
          <template v-if="urgTrab.length"><span class="rd-g" style="color:#F3A39A">TRABALHO · URGENTE · {{ urgTrab.length }}</span>
            <button v-for="t in urgTrab" :key="t.id" class="rd-l rd-urg" @click="irTrab"><span class="rd-ck"></span><span class="rd-t"><b>⏰ {{ t.titulo }}</b><small>prazo {{ t.prazo.split('-').reverse().slice(0, 2).join('/') }} · faça ou replaneje</small></span><span class="rd-ir">Resolver ›</span></button></template>
          <button v-if="!casaInfo.triagem && casaInfo.tarefas" class="rd-linha rd-tri" @click="$emit('ir', 'triagem')"><span aria-hidden="true">⌂</span><span><b>Triagem da Casa</b> · {{ casaInfo.tarefas }} tarefas esperando você escolher</span><i>›</i></button>
          <button v-if="semana" class="rd-linha rd-pri" @click="$emit('ir', 'rotina')"><span aria-hidden="true">★</span><span><b>3 prioridades de hoje</b> · {{ semana.prioridades.total ? (semana.prioridades.total === 3 ? 'as 3: +30 XP de Disciplina' : 'escolha 3 para valer o bônus') : 'sem atividades na Rotina hoje' }}</span><b>{{ semana.prioridades.feitas }}/{{ semana.prioridades.total }}</b></button>
        </section>
        <section v-if="radioAba === 'semana' && semana" class="tj-radio tj-semana">
          <span class="tj-et">A SEMANA NO VALE · {{ semana.dom.split('-').reverse().slice(0, 2).join('/') }} A {{ (() => { const d = new Date(semana.dom + 'T12:00'); d.setDate(d.getDate() + 6); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); })() }}</span>
          <div class="rd-sem"><div v-for="d in semanaCh" :key="d.s" class="rd-sem-d" :class="{ hoje: d.hoje }"><small>{{ d.l }}</small><b>{{ d.n }}</b><span :aria-label="d.f + ' de ' + d.t + ' Chamados'"><i v-for="k in Math.max(d.t, 1)" :key="k" :class="{ on: k <= d.f }"></i></span></div></div>
          <div class="tj-sm-ev rd-boletim" :style="{ '--c': semana.evento.cor }"><span class="tj-et">BOLETIM DA SEMANA · EVENTO</span><b>{{ semana.evento.ic }} {{ semana.evento.nome }}</b><small>{{ semana.evento.txt }}</small></div>
          <div class="tj-sm-bl"><span class="tj-sm-t">EXPEDIÇÃO DA SEMANA · {{ semana.expedicao.filter((e) => e.feito >= e.alvo).length }}/3</span>
            <div v-for="e in semana.expedicao" :key="e.k" class="tj-sm-it" :class="{ ok: e.feito >= e.alvo }"><span>{{ e.feito >= e.alvo ? '✓' : '·' }} {{ e.nome }}</span><b>{{ e.feito }}/{{ e.alvo }}{{ e.un }}</b><span class="rd-bar"><i :style="{ width: Math.min(100, e.feito / e.alvo * 100) + '%' }"></i></span></div>
            <small>Cada etapa +60 XP · as 3 até sábado: +300 XP, baú e relatório no Diário do Vale.</small></div>
          <div v-if="semana.desafio" class="tj-sm-bl"><span class="tj-sm-t">DESAFIO DO PILAR FRACO · {{ semana.desafio.nome.toUpperCase() }}</span>
            <div class="tj-sm-it" :class="{ ok: semana.desafio.feito >= semana.desafio.alvo }"><span>XP de {{ semana.desafio.nome }} na semana</span><b>{{ semana.desafio.feito }}/{{ semana.desafio.alvo }}</b></div>
            <small>Rende aqui: {{ semana.desafio.dica }}. Cumprir: +100 XP e baú.</small></div>
          <div v-else class="tj-sm-bl"><span class="tj-sm-t">DESAFIO DO PILAR FRACO</span><small>Começa na segunda semana da jornada (precisa de uma semana para comparar).</small></div>
        </section>
        <ArquivoRadio v-if="radioAba === 'arquivo'"></ArquivoRadio>
        </template>
        <template v-if="secao === 'refugio'">
        <p v-if="ultimo" class="tj-ev">{{ fmtData(ultimo.data) }} · {{ ultimo.texto }}</p>
        <div class="tj-acoes">
          <button class="tj-btn2" :class="{ on: !!trabFim }" @click="abrirTrab">{{ trabFim ? 'Parei às ' + trabFim : 'Trabalho estendeu' }}</button>
          <button class="tj-btn2" :class="{ on: descansoHoje }" @click="descansar">{{ descansoHoje ? (descansoValeu ? 'Descansando hoje ✓' : 'Descanso da semana já usado') : 'Descansar hoje' }}</button>
        </div>
        </template>
      </div>
    </template>
    <div v-else class="tj-corpo"><p class="tj-txt">Carregando a jornada…</p></div>
    <MetasVigia v-if="secao === 'refugio' && vigiar && jogo && jogo.inicio"/>
    <div v-if="tela && E" class="tl-over" role="dialog" aria-label="Construir e consertar">
      <header class="tl-cab"><button class="tl-voltar" @click="fecharTela">‹ Voltar</button>
        <div class="tl-rec"><span v-for="r in recursos" :key="r.n" :title="r.n"><i :style="{ background: r.cor }"></i>{{ r.v }}</span></div></header>
      <Refugio :E="E"/>
    </div>
    <Modal v-if="org" titulo="Organizar o Refúgio" @fechar="org = false">
      <p class="dica">Mude a ordem com as setas e desligue o que não quer ver. A área continua na Mochila.</p>
      <span class="tj-et">MAIS DO DIA · ATÉ 5</span>
      <div class="rf-org-ac"><button v-for="(v, k) in ACOES" :key="k" :aria-pressed="acoesSel.includes(k)" @click="alternarAcao(k)">{{ v[1] }} {{ v[0] }}</button></div>
      <span class="tj-et">HOJE NO VALE</span>
      <div v-for="(k, i) in ordemCartoes" :key="k" class="rf-org-l">
        <button :aria-label="'Subir ' + CARTOES[k]" :disabled="!i" @click="moverCartao(k, -1)">↑</button><button :aria-label="'Descer ' + CARTOES[k]" :disabled="i === ordemCartoes.length - 1" @click="moverCartao(k, 1)">↓</button>
        <span>{{ CARTOES[k] }}</span>
        <button role="switch" class="rf-sw" :aria-checked="!orgOff.includes(k)" :aria-label="'Mostrar ' + CARTOES[k]" @click="alternarCartao(k)"><i></i></button>
      </div>
    </Modal>
    <Modal v-if="hob" :titulo="hob.tipo === 'filme' ? 'Vi um filme' : 'Terminei'" @fechar="hob = null">
      <div v-if="hob.tipo !== 'filme'" class="seg-visao"><button :class="{ ativo: hob.tipo === 'livro' }" @click="hob.tipo = 'livro'">Livro</button><button :class="{ ativo: hob.tipo === 'serie' }" @click="hob.tipo = 'serie'">Série</button></div>
      <label class="campo">Nome <input v-model="hob.titulo" list="tj-hob" placeholder="Escolha da sua lista ou digite"></label>
      <datalist id="tj-hob"><option v-for="t in opcoesHob" :key="t" :value="t"></option></datalist>
      <label v-if="hob.tipo !== 'livro'" class="tj-lavi"><input type="checkbox" v-model="hob.comLavinia"> com a Lavinia</label>
      <p class="dica">Entra em Hobbies como concluído e dá o bônus no jogo ({{ hob.tipo === 'livro' ? 'Páginas à luz de vela: baú garantido' : hob.tipo === 'serie' ? 'baú garantido' : 'Sessão do projetor' }}).</p>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="hob = null">Cancelar</button><button class="btn primario" @click="salvarHob">Salvar</button></div>
    </Modal>
    <Rotina2027 v-if="r27" @fechar="r27 = false"/>
    <DesafioAlemao v-if="dz === 'alemao'" :regiao="posto.regiao" :posto="E.posto" @fechar="dz = null"/>
    <DesafioTome v-if="dz === 'tome'" :regiao="posto.regiao" :posto="E.posto" @fechar="dz = null"/>
    <DesafioDecifrar v-if="dz === 'decifrar'" :regiao="posto.regiao" :posto="E.posto" @fechar="dz = null"/>
    <DesafioMaquina v-if="dz === 'maquina'" :nivel="maq.n + 1" @fechar="dz = null"/>
    <Modal v-if="trab" titulo="Trabalho estendeu" @fechar="trab = null">
      <p class="dica ajuda">A noite se reorganiza a partir da hora em que você parou: o estudo da noite encolhe (abaixo de 20 min sai do dia, sem contar falha) e o tempo com a Lavinia fica protegido.</p>
      <label class="campo">Parei de trabalhar às <input type="time" v-model="trab.fim"></label>
      <div class="acoes"><button v-if="trabFim" class="btn" @click="salvarTrab(true)">Voltar ao normal</button><span class="espaco"></span><button class="btn" @click="trab = null">Cancelar</button><button class="btn primario" :disabled="!trab.fim" @click="salvarTrab()">Salvar</button></div>
    </Modal>
    <ChamadosLista v-if="lista" :chamados="chamados" @fechar="lista = false"/>
    <Modal v-if="neg" :titulo="neg.x.c.jogoNome || neg.x.c.nome" @fechar="neg = null">
      <template v-if="neg.modo === 'menu'">
        <p class="dica">Negociações: {{ usadas.dia }}/{{ limiteNeg.dia }} hoje · {{ usadas.semana }}/{{ limiteNeg.semana }} na semana.</p>
        <p v-if="!podeNegociar" class="dica">Limite de negociação atingido. Este Chamado fica para hoje.</p>
        <p v-else-if="custoTxt('troca') === 'sem recursos'" class="dica">Sem recursos para negociar. Combustível vem dos dias com lançamento em Finanças.</p>
        <p v-else-if="neg.x.obrigatorio" class="dica">Este já foi adiado uma vez: não dá para adiar de novo, só trocar.</p>
        <div class="acoes" style="flex-wrap:wrap">
          <button class="btn" :disabled="!podeNegociar || custoTxt('troca') === 'sem recursos'" @click="neg.modo = 'troca'">Trocar por outro ({{ custoTxt('troca') }})</button>
          <button class="btn" :disabled="!podeNegociar || neg.x.obrigatorio || custoTxt('adiar') === 'sem recursos'" @click="adiar">Adiar para amanhã ({{ custoTxt('adiar') }})</button>
        </div>
        <div class="acoes"><button class="btn" @click="editarNoGerenciar">Editar Chamado</button><span class="espaco"></span><button class="btn" @click="neg = null">Cancelar</button></div>
      </template>
      <template v-else>
        <p class="dica">Escolha o novo Chamado ({{ custoTxt('troca') }}).</p>
        <button v-for="c in trocas" :key="c.id" class="chl-item chl-txt" style="width:100%" @click="trocar(c)"><b>{{ c.jogoNome || c.nome }}</b><span>{{ c.nome }}</span></button>
        <p v-if="!trocas.length" class="dica">Nenhum outro Chamado disponível agora.</p>
        <div class="acoes"><span class="espaco"></span><button class="btn" @click="neg.modo = 'menu'">Voltar</button></div>
      </template>
    </Modal>
  </div>`
};
