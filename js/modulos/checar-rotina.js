// v2.24.0: perguntas obrigatórias antes de concluir um item da Rotina (usado em todos os lugares que marcam "feito").
import { checar } from '../ui.js';
import { db } from '../db.js';
import { avisoDe, chaveItens } from '../servicos/passos-servico.js';
import { sextaDe } from '../servicos/trabalho-servico.js';
import { hojeStr, marcarItemLista } from '../servicos/rotina-servico.js';
import { perguntasDe, avisoLua, alvoLua } from '../servicos/lavinia-servico.js';

const irTrabalho = (v) => { try { sessionStorage.setItem('abrirEncerrar', v); } catch { /* ok */ } setTimeout(() => { location.hash = 'trabalho'; window.dispatchEvent(new CustomEvent('abrir-encerrar')); }, 400); };
// abrir: false = só confere e devolve (usado na própria aba Trabalho)
export async function podeConcluir(atividadeId, hora, data, abrir = true) {
  // v2.40.0: a Revisão da semana só conclui depois de escrita no Trabalho (salvar lá já marca aqui)
  if (atividadeId === 'r27-revisao' && abrir) { const r = await db.wRevisao.get(sextaDe(data)); if (!r || r.excluido) { irTrabalho('revisao'); return false; } }
  const casa = String(atividadeId).startsWith('casa:'), a = await (casa ? db.casaTarefas.get(atividadeId.slice(5)) : db.atividades.get(atividadeId));
  const alvo = casa ? { tabela: 'casaTarefas', id: atividadeId.slice(5), hora } : { tabela: 'atividades', id: atividadeId, hora };
  const ok = await conferir(data, alvo, avisoDe(a?.avisos, hora), perguntasDe(atividadeId, hora, data), a?.nome);
  // v2.26.0: começar o trabalho abre as missões de hoje; encerrar abre o check-in da tarde e o Encerrar o dia
  if (ok && abrir && atividadeId === 'r27-abrir' && data === hojeStr()) irTrabalho((hora || '') < '12:00' ? 'hoje' : 'checkin-tarde');
  return ok;
}
// junta as perguntas fixas com o checklist; com tudo já marcado (e sem pergunta fixa) conclui direto
async function conferir(data, alvo, av, fixas, nome, extra = {}) {
  const itens = av?.i || [], ch = chaveItens(alvo), feitos = itens.length ? (await db.meta.get('itens-' + data))?.m?.[ch] || [] : [];
  const n = fixas?.perguntas.length || 0, marc = [...Array(n).fill(false), ...itens.map((t) => feitos.includes(t))];
  if (marc.every(Boolean)) return true;
  return checar({ ...extra, titulo: fixas?.titulo || nome, perguntas: [...(fixas?.perguntas || []), ...itens], marc,
    aoMarcar: (i, on) => { if (i >= n) marcarItemLista(data, ch, itens[i - n], on); } });
}
// checklist de remédio ou refeição da Lua (item da Rotina vindo da área Lua)
// devolve true (eu dei, com tudo marcado), 'alt' (a Lavinia deu: sem checklist) ou false (fica aberto)
export async function podeDose(item, data = hojeStr()) {
  const av = avisoLua(item); if (!av) return true;
  return conferir(data, alvoLua(item), av, null, item.lua.acao === 'dose' ? item.lua.plano.nome : 'Refeição da Lua', { alternativa: 'A Lavinia deu' });
}
