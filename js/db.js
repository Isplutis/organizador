// Banco local (IndexedDB) + utilitários compartilhados.
import Dexie, { liveQuery } from '../lib/dexie.mjs';
import { shallowRef, onUnmounted, watch, toRaw } from '../lib/vue.esm-browser.prod.js';
import { middlewareCripto, versao as versaoCripto } from './cripto-nucleo.js';

// db: uso normal (Finanças cifrada/decifrada automaticamente) · dbCru: dados como estão gravados (sincronização e backup)
export const db = new Dexie('organizador');
export const dbCru = new Dexie('organizador');
function esquema(db) {

// Regras de sincronização (parte B):
// - categorias, itens, lista: id + atualizadoEm + excluido (último que gravou vence)
// - movimentos: só inserção, nunca editados (saldo = soma dos deltas)
db.version(1).stores({
  categorias: 'id, atualizadoEm',
  itens: 'id, categoriaId, atualizadoEm',
  movimentos: 'id, itemId, data',
  lista: 'id, itemId, status, atualizadoEm',
  meta: 'chave'
});
// v2: Rotina + Água
// - atividades: versoes[] (edição vale de "desde" em diante); desativadoEm preserva histórico
// - marcacoes: id = "data|atividadeId|hora" (semanal: hora = '*', id aleatório)
db.version(2).stores({
  atividades: 'id, atualizadoEm',
  marcacoes: 'id, data, atividadeId',
  agua: 'id, data'
});
// v3: viagens (dias que não contam nos percentuais)
db.version(3).stores({ viagens: 'id, inicio' });
// v4: Estudos (Pós, Cursos) + Duolingo
db.version(4).stores({
  cursos: 'id', disciplinas: 'id, cursoId', unidades: 'id, disciplinaId', secoes: 'id, unidadeId',
  aulas: 'id, unidadeId, secaoId', sessoes: 'id, cursoId, data', duoRating: 'id, data'
});
// v5: Finanças
db.version(5).stores({
  fContas: 'id', fCartoes: 'id', fCategorias: 'id, paiId', fLanc: 'id, data, grupoId, fixaId', fCaixinhas: 'id, contaId', fFixas: 'id'
});
// v6: Compras online (desejos, histórico de preços, pedidos)
db.version(6).stores({ oDesejos: 'id', oPrecos: 'id, desejoId', oPedidos: 'id' });
// v7: preços da lista de compras (por unidade cheia)
db.version(7).stores({ precosMercado: 'id, itemId, chave, data' });
// v8: Metas pessoais e Leituras
db.version(8).stores({ pMetas: 'id', pLeituras: 'id' });
// v9: aCompromissos — hoje guarda as atividades fora da rotina (a Agenda foi removida na v1.6)
db.version(9).stores({ aCompromissos: 'id, data' });
// v10: Open Finance (movimentações importadas da Pluggy)
db.version(10).stores({ fImport: 'id, status, conta, data' });
// v11: Saúde › Sono
db.version(11).stores({ sSono: 'id, data', sCochilos: 'id, data' });
// v12: Duolingo › idiomas (Alemão)
db.version(12).stores({ lUnidades: 'id, idioma', lItens: 'id, idioma, unidadeId, tipo', lDiario: 'id, data', lRevDia: 'id, data' });
// v13: Duolingo › Xadrez
db.version(13).stores({ xAberturas: 'id', xPartidas: 'id, data', xTreinos: 'id, data' });
// v14: Lua (pet)
db.version(14).stores({ luaReg: 'id, tipo, data', luaPlanos: 'id', luaVets: 'id' });
// v15: diário (cifrado como Finanças; id = data)
db.version(15).stores({ diario: 'id, data' });
// v16: Casa (tarefas domésticas e notas)
db.version(16).stores({ casaTarefas: 'id', casaNotas: 'id' });
// v17: histórico de compras (carrinho aberto + compras finalizadas)
db.version(17).stores({ cmCompras: 'id, data, status' });
// v18: jogo — herói (1 registro por conta) e gastos de ouro
db.version(18).stores({ jHeroi: 'id', jGastos: 'id, data' });
// v19: gamificação abandonada (pedido do usuário em 02/12/2026) — apaga as tabelas do herói e dos gastos de ouro
db.version(19).stores({ jHeroi: null, jGastos: null });
// v20: DEPOIS DA QUEDA — livro do jogo (gastos, construções, consertos, ganhos). O resto do estado é recalculado dos registros.
db.version(20).stores({ jLivro: 'id, data' });
// v21: Chamados do rádio (lista) e registros do jogo (chamado feito, troca, adiamento, lazer)
db.version(21).stores({ jChamados: 'id', jRegistros: 'id, data, tipo' });
// v22: imagens personalizadas (troféus, metas): id = 'trofeu:<id>' | 'meta:<id>'; src = imagem reduzida (data:) ou link
db.version(22).stores({ jImagens: 'id' });
// v23: Finanças · plano do mês (id = 'AAAA-MM|visão') e investimentos (cadastro manual). Ambos cifrados.
db.version(23).stores({ fPlanos: 'id', fInvest: 'id' });
// v24: Detox (hábitos a abandonar, recaídas, tempo de tela por dia) e Ocorrências (cifrada, como o Diário)
db.version(24).stores({ dHabitos: 'id', dRecaidas: 'id, habitoId, data', dTela: 'id', dOcorr: 'id, data' });
// v25: Estudos (Fase 5): tarefas de estudo, caderno (páginas com perguntas de revisão), materiais/links, desafio diário de xadrez, sessões de foco
db.version(25).stores({ eTarefas: 'id, data', eNotas: 'id, data', eMat: 'id, trilha', eDesafio: 'id', eFoco: 'id, data' });
// v26: Saúde (peso, medidas, fotos cifradas, ficha SOS clara + ficha privada cifrada, consultas, sintomas e exames cifrados, missões) e Treino (treinos, fichas)
db.version(26).stores({ sPeso: 'id', sMedidas: 'id', sFotos: 'id, mes', sFicha: 'id', sConsultas: 'id, data', sSintomas: 'id, data', sExames: 'id, data', sMissoes: 'id', tTreinos: 'id, data', tFichas: 'id' });
// v27: Viagens (Fase 8): países do globo (quero ir / planejada / já fui) e viagens com roteiro, mala, orçamento e SOS (claros)
db.version(27).stores({ vPaises: 'id', vViagens: 'id, inicio' });
// v28: Alemão e Xadrez (Fase 10): imersão e Score do Duolingo (claros)
db.version(28).stores({ lImersao: 'id, data', lScore: 'id, data' });
// v29: Trabalho (Fase 11): tarefas e caixa de entrada, planos do dia, horas, distrações e revisão da semana (claros)
db.version(29).stores({ wTarefas: 'id, status', wPlanos: 'id', wHoras: 'id, data', wDistr: 'id, data', wRevisao: 'id' });
// v30: contadores diários de Saúde (id = 'AAAA-MM-DD|tipo': fruta, creatina, detox), claros
db.version(30).stores({ sDia: 'id, data' });
// v2.21.0 (14/12, pedido do Bernardo): apaga as tabelas das telas removidas (Diário, Ocorrências, caderno, tarefas,
// sessões e materiais de estudo, palavras, frases, revisões e imersão do alemão, aberturas e táticas de xadrez)
// e as configurações delas.
db.version(31).stores({ diario: null, dOcorr: null, eNotas: null, eTarefas: null, eFoco: null, eMat: null, lItens: null, lDiario: null, lRevDia: null, lImersao: null, xAberturas: null, xTreinos: null }).upgrade((tx) => tx.table('meta').where('chave').anyOf('gramDe', 'xadrezPadroes', 'flashAtivCriada', 'aleMarcos', 'mig-eMat-1').delete());
// v32 (v2.24.0): área Lavinia — tarefas extras da casa, tempo juntos e conversas/combinados (claros)
db.version(32).stores({ lvReg: 'id, data, tipo' });
// v33 (v2.26.0): agenda do Trabalho (blocos na grade de horário, estilo Teams)
db.version(33).stores({ wAgenda: 'id, data' });
// v34 (v2.39.0): atividades objetivas da Pós como itens (na unidade, seção ou subseção)
db.version(34).stores({ posAtiv: 'id, unidadeId, secaoId' });
// v35 (v2.59.0, 29/12): o Trabalho saiu do app; apaga as tabelas dele (doc 50 do projeto)
db.version(35).stores({ wTarefas: null, wPlanos: null, wHoras: null, wDistr: null, wRevisao: null, wAgenda: null });
// IMPORTANTE: fora a v31 e a v35, novas versões só ACRESCENTAM tabelas/campos.
}
esquema(db); esquema(dbCru);
db.use(middlewareCripto);
// Proteção geral (v2.4.5): objetos reativos do Vue (Proxy) não podem ser gravados no IndexedDB (DataCloneError).
// Antes de qualquer add/put (inclusive os gerados por update), converte para dados simples. Blob, Date etc. passam intactos.
function semProxy(v) {
  v = toRaw(v);
  if (Array.isArray(v)) return v.map(semProxy);
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) { const o = {}; for (const k in v) o[k] = semProxy(v[k]); return o; }
  return v;
}
const middlewareSemProxy = { stack: 'dbcore', name: 'semProxy', level: 100, create: (down) => ({ ...down, table: (nome) => { const t = down.table(nome); return { ...t, mutate: (req) => t.mutate(req.values && (req.type === 'add' || req.type === 'put') ? { ...req, values: req.values.map(semProxy) } : req) }; } }) };
db.use(middlewareSemProxy); dbCru.use(middlewareSemProxy);

export { liveQuery };
// avisa quando algo é gravado, por qualquer das duas conexões (db ou dbCru) ou por outra aba: f(tabelas mudadas)
export const aoGravar = (f) => Dexie.on('storagemutated', (p) => f(new Set(Object.keys(p).map((k) => k.split('/')[3]))));
export const uid = () => crypto.randomUUID();
export const agora = () => new Date().toISOString();
export const r3 = (n) => Math.round(n * 1000) / 1000;

// "0,5" ou "0.5" -> 0.5 ; "1.250,5" -> 1250.5 ; retorna NaN se inválido
export const lerNumero = (txt) => {
  let s = String(txt ?? '').trim();
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : NaN;
};
export const fmtNum = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

// Consulta reativa: atualiza a tela sempre que o banco muda.
export function vivo(consulta, inicial) {
  const r = shallowRef(inicial); // raso: cada consulta devolve dados novos; reatividade em cada registro deixava o jogo lento
  let sub = null;
  const assinar = () => { sub?.unsubscribe(); sub = liveQuery(consulta).subscribe({ next: (v) => { r.value = v; }, error: (e) => console.error('[vivo]', e) }); };
  assinar();
  // ao abrir/fechar Finanças, relê (os dados mudam de "bloqueado" para legível e vice-versa)
  const pararW = watch(versaoCripto, assinar);
  onUnmounted(() => { sub?.unsubscribe(); pararW(); });
  return r;
}
