// v2.24.0: perguntas obrigatórias antes de concluir um item da Rotina (usado em todos os lugares que marcam "feito").
import { checar } from '../ui.js';
import { db } from '../db.js';
import { avisoDe, chaveItens, nomeDe } from '../servicos/passos-servico.js';
import { ehUtil } from '../servicos/folgas.js';
import { hojeStr, marcarItemLista } from '../servicos/rotina-servico.js';
import { perguntasDe, avisoLua, alvoLua } from '../servicos/lavinia-servico.js';

// itens que abrem o Trabalho no lugar certo
const ABRE = { missoes: 'hoje', manha: 'checkin-manha', cafe: 'cafe', noite: 'checkin-tarde' };
export const temAcao = (a) => !!ABRE[a];
export const abrirAcao = (a) => irTrabalho(ABRE[a]);
const irTrabalho = (v) => { try { sessionStorage.setItem('abrirEncerrar', v); } catch { /* ok */ } setTimeout(() => { location.hash = 'trabalho'; window.dispatchEvent(new CustomEvent('abrir-encerrar')); }, 400); };
export async function podeConcluir(atividadeId, hora, data) {
  const casa = String(atividadeId).startsWith('casa:'), a = await (casa ? db.casaTarefas.get(atividadeId.slice(5)) : db.atividades.get(atividadeId));
  const alvo = casa ? { tabela: 'casaTarefas', id: atividadeId.slice(5), hora } : { tabela: 'atividades', id: atividadeId, hora };
  return conferir(data, alvo, avisoDe(a?.avisos, hora, ehUtil(data)), perguntasDe(atividadeId, hora, data), a && nomeDe(a, hora));
}
// junta as perguntas fixas com o checklist; com tudo já marcado (e sem pergunta fixa) conclui direto
async function conferir(data, alvo, av, fixas, nome, extra = {}) {
  const itens = av?.i || [], ch = chaveItens(alvo), feitos = itens.length ? (await db.meta.get('itens-' + data))?.m?.[ch] || [] : [];
  const n = fixas?.perguntas.length || 0, marc = [...Array(n).fill(false), ...itens.map((t) => (feitos.includes('L:' + t) ? 'L' : feitos.includes(t)))], vazio = Array(n).fill(null);
  if (marc.every(Boolean)) return true;
  return checar({ ...extra, titulo: fixas?.titulo || nome, perguntas: [...(fixas?.perguntas || []), ...itens], marc, lav: [...vazio, ...itens.map((t) => !!av.l?.includes(t))],
    abrir: [...vazio, ...itens.map((t) => (data === hojeStr() && temAcao(av.a?.[t]) ? () => abrirAcao(av.a[t]) : null))],
    aoMarcar: (i, on) => { if (i >= n) marcarItemLista(data, ch, itens[i - n], on); } });
}
// checklist de remédio ou refeição da Lua (item da Rotina vindo da área Lua)
// devolve true (eu dei, com tudo marcado), 'alt' (a Lavinia deu: sem checklist) ou false (fica aberto)
export async function podeDose(item, data = hojeStr()) {
  const av = avisoLua(item); if (!av) return true;
  return conferir(data, alvoLua(item), av, null, item.lua.acao === 'dose' ? item.lua.plano.nome : 'Refeição da Lua', { alternativa: 'A Lavinia deu' });
}
