// v2.24.0: perguntas obrigatórias antes de concluir um item da Rotina (usado em todos os lugares que marcam "feito").
import { checar } from '../ui.js';
import { db } from '../db.js';
import { avisoDe } from '../servicos/passos-servico.js';
import { sextaDe } from '../servicos/trabalho-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { perguntasDe, perguntasLua } from '../servicos/lavinia-servico.js';

const irTrabalho = (v) => { try { sessionStorage.setItem('abrirEncerrar', v); } catch { /* ok */ } setTimeout(() => { location.hash = 'trabalho'; window.dispatchEvent(new CustomEvent('abrir-encerrar')); }, 400); };
// abrir: false = só confere e devolve (usado na própria aba Trabalho)
export async function podeConcluir(atividadeId, hora, data, abrir = true) {
  // v2.40.0: a Revisão da semana só conclui depois de escrita no Trabalho (salvar lá já marca aqui)
  if (atividadeId === 'r27-revisao' && abrir) { const r = await db.wRevisao.get(sextaDe(data)); if (!r || r.excluido) { irTrabalho('revisao'); return false; } }
  const casa = String(atividadeId).startsWith('casa:'), a = await (casa ? db.casaTarefas.get(atividadeId.slice(5)) : db.atividades.get(atividadeId));
  const av = avisoDe(a?.avisos, hora), q0 = perguntasDe(atividadeId, hora, data);
  const q = av?.q ? { titulo: q0?.titulo || a.nome, perguntas: [...(q0?.perguntas || []), av.t] } : q0, ok = !q || (await checar(q));
  // v2.26.0: começar o trabalho abre as missões de hoje; encerrar abre o check-in da tarde e o Encerrar o dia
  if (ok && abrir && atividadeId === 'r27-abrir' && data === hojeStr()) irTrabalho((hora || '') < '12:00' ? 'hoje' : 'checkin-tarde');
  return ok;
}
// lembrete de remédio da Lua (item da Rotina vindo da área Lua)
// devolve true (eu dei, com as perguntas), 'alt' (a Lavinia deu: sem perguntas) ou false (fica aberto)
export async function podeDose(item) { const q = perguntasLua(item); return !q || checar({ ...q, alternativa: 'A Lavinia deu' }); }
