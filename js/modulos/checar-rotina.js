// v2.24.0: perguntas obrigatórias antes de concluir um item da Rotina (usado em todos os lugares que marcam "feito").
import { checar } from '../ui.js';
import { perguntasDe, perguntasLua } from '../servicos/lavinia-servico.js';

export async function podeConcluir(atividadeId, hora, data) { const q = perguntasDe(atividadeId, hora, data); return !q || checar(q); }
// lembrete de remédio da Lua (item da Rotina vindo da área Lua)
// devolve true (eu dei, com as perguntas), 'alt' (a Lavinia deu: sem perguntas) ou false (fica aberto)
export async function podeDose(item) { const q = perguntasLua(item); return !q || checar({ ...q, alternativa: 'A Lavinia deu' }); }
