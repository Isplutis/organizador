// Metas vivas: dados e cálculo das metas (usado na aba Metas e, em segundo plano, no Início para registrar a conclusão e dar o XP).
import { computed, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { criarCalc, hojeStr, lerCfgAgua } from './rotina-servico.js';
import * as DS from './dia-servico.js';
import { casaVivo } from './casa-servico.js';
import { diasDeEstudo } from './estudos-servico.js';
import * as F from './fin-servico.js';
import * as P from './pessoal-servico.js';
import { jogoAtual } from '../jogo/jogo-servico.js';

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function metasVivas() {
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
  const lUni = vivo(() => db.lUnidades.toArray(), []);
  const ccRating = (ritmo) => ccCache.value?.[ritmo] ?? null;
  const scores = vivo(() => db.lScore.toArray(), []); // Score do Duolingo (Fase 10)
  const duoScore = computed(() => { const l = scores.value.filter((x) => !x.excluido).sort((a, b) => a.data.localeCompare(b.data)); return l.length ? l[l.length - 1].valor : null; });
  const ccPartidas = computed(() => xPart.value.filter((p) => !p.excluido && p.origem === 'chesscom').map((p) => ({ data: p.data, resultado: p.resultado })));
  const deUnidades = computed(() => lUni.value.filter((u) => !u.excluido && (u.idioma || 'de') === 'de' && u.status === 'concluida' && u.fim).map((u) => u.fim));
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
  const duoDias = computed(() => new Set(marcacoes.value.filter((m) => (m.atividadeId === 'duolingo' || m.atividadeId === 'r27-duo' || m.atividadeId === 'duo-gelo') && (m.valor === 'f' || m.valor === 'o')).map((m) => m.data)));
  const chamadosFeitos = computed(() => jReg.value.filter((r) => !r.excluido && r.tipo === 'chamado').map((r) => r.data)); // metas do jogo
  const lista = computed(() => {
    const c = calc.value;
    return P.calcularMetas(metas.value, { jogo: jogoAtual.value, chamadosFeitos: chamadosFeitos.value, duoScore: duoScore.value, hoje, sessoes: sessoes.value, leituras: leituras.value, duoDias: duoDias.value, caixinhas: caixas.value, posAulas: posAulas.value, posDias: posDias.value, atividadeDias, chamadoDatas, ccRating, ccPartidas: ccPartidas.value, deUnidades: deUnidades.value,
      aguaDia: (s) => c ? c.litros(s) >= c.cfgEm(s).limiar : false,
      rotinaDia: (s) => { const d = c?.dia(s); return d && !d.viagem && !d.antes ? d : null; } });
  });
  // guarda o dia em que a meta foi batida (uma vez) — é isso que dá o XP no jogo
  watch(lista, (l) => {
    for (const m of l) {
      if (m.estado === 'concluida' && !m.concluidaEm) db.pMetas.update(m.id, { concluidaEm: hoje, atualizadoEm: new Date().toISOString() });
      // marcos: o dia em que passou de 25/50/75% (uma vez), também com XP no jogo
      if (m.bloqueado || !P.temMarcos(m) || !['ritmo', 'atrasada', 'concluida'].includes(m.estado)) continue;
      const novos = P.MARCOS.filter((p) => (m.pct || 0) >= p && !m.marcos?.[p]);
      if (novos.length) db.pMetas.update(m.id, { marcos: { ...(m.marcos || {}), ...Object.fromEntries(novos.map((p) => [p, hoje])) }, atualizadoEm: new Date().toISOString() });
    }
  }, { immediate: true });
  return { hoje, metas, lista, caixas, finLiberado, atividades, jCh };
}
// v2.36.0: os 5 Pactos em foco do ano (Ficha e aba Ano da árvore)
// shortcut: uma lista só (não por ano); trocar de ano = escolher de novo.
export const focosVivos = () => vivo(() => db.meta.get('focosAno'), null);
export async function salvarFocos(ids) {
  const pref = await db.meta.get('focosAno'), L = ids.slice(0, 5), d = new Date();
  await db.meta.put({ chave: 'focosAno', ids: L, hist: P.novoHist(pref, L, hojeStr()), atualizadoEm: d.toISOString() });
}
