// Recomeço: apaga o histórico ANTERIOR a hoje (Finanças intocada). Exclusões via flag/valor nulo para sincronizar.
import { db, agora } from '../db.js';
import { hojeStr } from './rotina-servico.js';
import * as E from './estudos-servico.js';

export async function contar(hoje = hojeStr()) {
  const antes = (x) => (x.data || '') < hoje;
  return {
    marc: await db.marcacoes.filter((m) => antes(m) && m.valor != null).count(),
    agua: await db.agua.filter((a) => antes(a) && !a.excluido).count(),
    sono: (await db.sSono.filter((a) => antes(a) && !a.excluido).count()) + (await db.sCochilos.filter((a) => antes(a) && !a.excluido).count()),
    precos: await db.precosMercado.filter((p) => antes(p) && !p.excluido).count(),
    comprados: await db.lista.filter((l) => l.status === 'comprado' && !l.excluido).count(),
    lua: await db.luaReg.filter((r) => antes(r) && !r.excluido && (r.tipo === 'passeio' || r.tipo === 'refeicao')).count()
  };
}

export async function limparAntesDeHoje(hoje = hojeStr()) {
  const t = agora(), antes = (x) => (x.data || '') < hoje;
  // preserva a ofensiva do Duolingo antes de apagar os dias
  const marcDuo = await db.marcacoes.where('atividadeId').equals('duolingo').toArray();
  const feitos = new Set(marcDuo.filter((m) => m.valor === 'f' || m.valor === 'o').map((m) => m.data));
  const ofen = E.ofensiva(await db.meta.get('duoBase'), feitos, hoje);
  await E.corrigirOfensiva(ofen, feitos.has(hoje));
  await db.transaction('rw', [db.marcacoes, db.agua, db.sSono, db.sCochilos, db.itens, db.precosMercado, db.lista, db.luaReg], async () => {
    await db.marcacoes.filter((m) => antes(m) && m.valor != null).modify({ valor: null, atualizadoEm: t });
    for (const tb of [db.agua, db.sSono, db.sCochilos, db.precosMercado]) await tb.filter((x) => antes(x) && !x.excluido).modify({ excluido: true, atualizadoEm: t });
    await db.itens.toCollection().modify({ consumoDesde: t, atualizadoEm: t });
    await db.lista.filter((l) => l.status === 'comprado' && !l.excluido).modify({ excluido: true, atualizadoEm: t });
    await db.luaReg.filter((r) => antes(r) && !r.excluido && (r.tipo === 'passeio' || r.tipo === 'refeicao')).modify({ excluido: true, atualizadoEm: t });
  });
  return ofen;
}
