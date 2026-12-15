// v2.24.0: perguntas obrigatórias antes de concluir um item da Rotina (usado em todos os lugares que marcam "feito").
import { checar } from '../ui.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { perguntasDe, perguntasLua } from '../servicos/lavinia-servico.js';

export async function podeConcluir(atividadeId, hora, data) {
  const q = perguntasDe(atividadeId, hora, data), ok = !q || (await checar(q));
  // v2.26.0: começar o trabalho abre as missões de hoje; encerrar abre o check-in da tarde e o Encerrar o dia
  if (ok && atividadeId === 'r27-abrir' && data === hojeStr()) {
    try { sessionStorage.setItem('abrirEncerrar', (hora || '') < '12:00' ? 'hoje' : 'checkin-tarde'); } catch { /* ok */ }
    setTimeout(() => { location.hash = 'trabalho'; window.dispatchEvent(new CustomEvent('abrir-encerrar')); }, 400);
  }
  return ok;
}
// lembrete de remédio da Lua (item da Rotina vindo da área Lua)
// devolve true (eu dei, com as perguntas), 'alt' (a Lavinia deu: sem perguntas) ou false (fica aberto)
export async function podeDose(item) { const q = perguntasLua(item); return !q || checar({ ...q, alternativa: 'A Lavinia deu' }); }
