// Começar 2027 (v2.47.0, decisão do Bernardo em 22/12): tudo o que é do período de teste sai; metas, Pós, Duolingo, Chess.com,
// cadastros da Casa e da Rotina e tudo da Lua ficam. Apagar = marcar como excluído, para a sincronização levar aos outros aparelhos.
// Só sai o que é de antes de 01/01/2027: rodar dias depois não toca no que já foi registrado em 2027.
import { db, dbCru, agora } from '../db.js';
import { limpar } from './limpeza-servico.js';
import { desbloqueadoRecente } from './fin-servico.js';

export const CORTE = '2027-01-01';
const INSTANTE = new Date(CORTE + 'T00:00').toISOString();
const velho = (r) => !r.excluido && ((r.data || '9') < CORTE || (r.atualizadoEm || '') < INSTANTE);
const zerar = async (chave, v) => { const x = await db.meta.get(chave); if (x) await db.meta.put({ ...x, ...v, chave, atualizadoEm: agora() }); };
const metasDe = (re) => db.meta.filter((m) => re.test(m.chave) && !m.apagado && m.chave.slice(-10) < CORTE);

// t: tabelas em que os registros velhos saem · f: tabela -> filtro extra · antes/depois: o que não é só marcar registros
export const GRUPOS = [
  { k: 'rotina', n: 'Rotina', d: 'Dias marcados, compromissos, Bom dia e Revisão da noite. As atividades e a ofensiva do Duolingo ficam.', t: ['aCompromissos', 'viagens'],
    n1: () => db.marcacoes.filter((m) => m.valor != null && m.data < CORTE).count(), antes: () => limpar(CORTE, ['rotina', 'casa']),
    depois: async () => { for (const m of await metasDe(/^(itens|radio)-/).toArray()) await db.meta.put({ chave: m.chave, m: {}, ids: [], apagado: true, atualizadoEm: agora() }); } },
  { k: 'saude', n: 'Saúde', d: 'Números do relógio, estresse, água, sono, frutas, creatina, peso, medidas e fotos.', t: ['agua', 'sDia', 'sSono', 'sCochilos', 'sPeso', 'sMedidas', 'sFotos'] },
  { k: 'medico', n: 'Saúde: parte médica', d: 'Ficha SOS e privada, consultas, exames e sintomas. As missões de saúde voltam ao começo.', t: ['sFicha', 'sConsultas', 'sSintomas', 'sExames'],
    depois: async () => { for (const m of await db.sMissoes.toArray()) if (velho(m)) await db.sMissoes.put({ ...m, etapas: (m.etapas || []).map((e) => ({ ...e, feito: false, feitoEm: null })), concluidaEm: null, atualizadoEm: agora() }); } },
  { k: 'treino', n: 'Treino', d: 'Treinos feitos. As fichas de treino ficam.', t: ['tTreinos'] },
  { k: 'financas', n: 'Finanças', cifra: true, d: 'Lançamentos, parcelas, fixas, planos do mês, investimentos e importações do banco. Contas, cartões, caixinhas e categorias ficam, com saldo zerado, e o Plano 2027 (tetos e aportes) também fica: informe os saldos de 01/01 depois.',
    t: ['fLanc', 'fImport', 'fFixas', 'fPlanos', 'fInvest'], f: { fPlanos: (r) => r.id !== 'ano|2027' }, depois: async () => {
      const t = agora();
      for (const c of await db.fContas.toArray()) if (!c.excluido) await db.fContas.put({ ...c, saldoInicial: { BRL: 0, USD: 0 }, atualizadoEm: t });
      for (const x of await db.fCaixinhas.toArray()) if (!x.excluido) await db.fCaixinhas.put({ ...x, saldoInicial: 0, atualizadoEm: t });
      await db.meta.bulkPut([{ chave: 'finInicio', data: CORTE, atualizadoEm: t }, { chave: 'finCorte', data: CORTE, atualizadoEm: t }, { chave: 'finJogo', dias: {}, meses: {}, atualizadoEm: t }, { chave: 'finPlanos', meses: [], atualizadoEm: t }]);
    } },
  { k: 'compras', n: 'Compras', d: 'Lista, carrinho, preços, compras feitas, desejos e pedidos.', t: ['lista', 'cmCompras', 'precosMercado', 'oDesejos', 'oPrecos', 'oPedidos'], depois: () => zerar('compJogo', { listas: {} }) },
  { k: 'itens', n: 'Itens da despensa', d: 'O cadastro dos itens e o saldo de cada um.', t: ['itens'] },
  { k: 'trabalho', n: 'Trabalho', d: 'Tarefas, missões, agenda, horas e revisões.', t: ['wTarefas', 'wPlanos', 'wHoras', 'wDistr', 'wRevisao', 'wAgenda'] },
  { k: 'cursos', n: 'Cursos (fora a Pós)', d: 'Cursos, aulas e tempo de estudo que não são da Pós, e os desafios diários de xadrez.', t: ['cursos', 'sessoes', 'eDesafio'], f: { cursos: (r) => r.id !== 'pos-puc', sessoes: (r) => r.cursoId !== 'pos-puc' } },
  { k: 'hobbies', n: 'Hobbies', d: 'Livros, filmes, séries e desafios.', t: ['pLeituras'], depois: () => zerar('hobDesafios', { lista: [] }) },
  { k: 'viagens', n: 'Viagens', d: 'Países do globo e viagens planejadas.', t: ['vPaises', 'vViagens'] },
  { k: 'detox', n: 'Detox', d: 'Recaídas e tempo de tela. Os hábitos ficam e a contagem recomeça em 01/01.', t: ['dRecaidas', 'dTela'], depois: async () => { for (const h of await db.dHabitos.toArray()) if (!h.excluido && (h.inicio || '') < CORTE) await db.dHabitos.put({ ...h, inicio: CORTE, atualizadoEm: agora() }); } },
  { k: 'lavinia', n: 'Lavinia', d: 'Tempo juntos, massagens, tarefas extras e conversas. As datas especiais ficam.', t: ['lvReg'] },
  { k: 'jogo', n: 'Jogo', d: 'Chamados feitos, gastos e construções do ensaio. Nível, recursos, postos e troféus recomeçam.', t: ['jRegistros', 'jLivro'] }
];
export const FICA = ['Metas, focos e sala de troféus das metas', 'Pós: disciplinas, aulas, atividades e tempo de estudo', 'Duolingo (score, rating e ofensiva) e Chess.com (rating e partidas)', 'Atividades da Rotina e tarefas da Casa', 'Tudo da Lua', 'Datas especiais, prêmios da Taverna, Chamados e ajustes do app'];

const alvo = (g, t) => dbCru.table(t).filter((r) => velho(r) && (!g.f?.[t] || g.f[t](r)));
export async function contar() {
  const n = {};
  for (const g of GRUPOS) { n[g.k] = g.n1 ? await g.n1() : 0; for (const t of g.t) n[g.k] += await alvo(g, t).count(); }
  return n;
}
export const precisaSenha = (ks) => ks.some((k) => GRUPOS.find((g) => g.k === k).cifra) && !desbloqueadoRecente();
export async function comecar(ks) {
  if (precisaSenha(ks)) throw new Error('Abra Finanças com a senha antes');
  let n = 0;
  for (const g of GRUPOS.filter((x) => ks.includes(x.k))) {
    if (g.antes) await g.antes();
    for (const t of g.t) n += await alvo(g, t).modify({ excluido: true, atualizadoEm: agora() });
    if (g.depois) await g.depois();
  }
  await db.meta.put({ chave: 'comeco2027', em: agora(), grupos: [...ks], atualizadoEm: agora() });
  return n;
}
