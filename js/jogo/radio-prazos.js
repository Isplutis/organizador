// Prazos reais para o Rádio (v2.31.1): Casa, Lua, Trabalho, Finanças, Saúde e compromissos numa forma só.
// Usado em Próximos (30 dias) e no Hoje (Finanças, Saúde e compromissos de hoje/atrasados). Finanças vem do resumo do Reconstrução, só com o cofre aberto.
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import * as CA from '../servicos/casa-servico.js';
import * as L from '../servicos/lua-servico.js';
import { fmtR } from '../servicos/fin-servico.js';
import { rec } from '../servicos/resumo-servico.js';
import { hojeStr, somaDias } from '../servicos/rotina-servico.js';

export const ORIGEM = { casa: ['Casa', '#C9A27A'], lua: ['Lua', '#E2B6C4'], trabalho: ['Trabalho', '#F3A39A'], financas: ['Finanças', '#8C9EF0'], saude: ['Saúde', '#E8695C'], comp: ['Compromisso', '#9CD3E4'], lazer: ['Lazer', '#E8A0B4'] };
const dm = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);

export function usarPrazos(dias = 30) {
  const hoje = hojeStr(), fim = somaDias(hoje, dias);
  const casa = vivo(() => db.casaTarefas.toArray(), []), cfg = vivo(() => CA.lerCfg(), {});
  const marcs = vivo(() => db.marcacoes.where('atividadeId').startsWith('casa:').toArray(), []);
  const planos = vivo(() => db.luaPlanos.toArray(), []);
  const tarefas = vivo(() => db.wTarefas.toArray(), []);
  const comps = vivo(() => db.aCompromissos.where('data').between(somaDias(hoje, -7), fim, true, true).toArray(), []);
  const consultas = vivo(() => db.sConsultas.where('data').between(hoje, fim, true, true).toArray(), []);
  return computed(() => {
    const r = [], add = (o, x) => r.push({ ...x, o, tag: ORIGEM[o][0], cor: ORIGEM[o][1], atr: x.d < hoje, d: x.d < hoje ? hoje : x.d, dOrig: x.d });
    for (const x of CA.proximas(casa.value.filter((t) => !t.excluido && !t.pausadaEm && !['diaria', 'semanal'].includes(t.freq)), cfg.value, marcs.value, hoje))
      if (x.prox && x.prox <= fim) add('casa', { k: 'c' + x.t.id, d: x.prox, ic: x.t.ic || '🔧', t: x.t.nome, s: CA.QUEM[x.quem], ir: 'casa' });
    for (const p of planos.value) if (!p.excluido && p.ativo !== false && p.cat !== 'remedio' && p.proxima && p.proxima <= fim)
      add('lua', { k: 'l' + p.id, d: p.proxima, ic: L.CATS[p.cat]?.ic || '🐾', t: p.nome, s: 'Lua', ir: 'lua' });
    for (const t of tarefas.value) if (!t.excluido && t.prazo && t.prazo <= fim && !['feito', 'caixa'].includes(t.status))
      add('trabalho', { k: 'w' + t.id, d: t.prazo, ic: '💼', t: t.titulo, s: 'prazo', ir: 'trabalho' });
    for (const c of comps.value) if (!c.excluido && !c.de && c.data >= hoje && !c.feitos?.[c.data]) add('comp', { k: 'a' + c.id, d: c.data, ic: '📅', t: c.titulo, s: c.hora || 'compromisso', ir: 'rotina' });
    for (const c of consultas.value) if (!c.excluido && !c._bloq) add('saude', { k: 's' + c.id, d: c.data, ic: '🩺', t: 'Consulta' + (c.especialidade ? ' · ' + c.especialidade : ''), s: [c.hora, c.medico].filter(Boolean).join(' · ') || 'consulta', ir: 'saude' });
    for (const x of rec.dados?.vence || []) if (x.data >= hoje && x.data <= fim) // contas e faturas ainda não pagas
      add('financas', { k: 'f' + x.nome + x.data, d: x.data, ic: x.nome.startsWith('Fatura') ? '💳' : '💰', t: x.nome, s: fmtR(x.v / 100), ir: 'financas' });
    return r.sort((a, b) => a.d.localeCompare(b.d) || (b.atr ? 1 : 0) - (a.atr ? 1 : 0));
  });
}
export { dm };
