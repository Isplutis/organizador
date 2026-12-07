// Diário: uma entrada por dia (id = data). Tabela "diario" é cifrada com a senha de Finanças.
import { db, agora } from '../db.js';
import * as C from './cripto-servico.js';

export const HUMORES = [{ v: 1, ic: '😞', n: 'Muito ruim' }, { v: 2, ic: '😕', n: 'Ruim' }, { v: 3, ic: '😐', n: 'Ok' }, { v: 4, ic: '🙂', n: 'Bom' }, { v: 5, ic: '😄', n: 'Ótimo' }];
export const SENTIMENTOS = ['Feliz', 'Grato', 'Calmo', 'Focado', 'Motivado', 'Orgulhoso', 'Cansado', 'Ansioso', 'Estressado', 'Sobrecarregado', 'Triste', 'Irritado', 'Sozinho', 'Entediado'];
export const vazio = (data) => ({ id: data, data, humor: 0, nota: 0, sentimentos: [], energia: 0, sonoQ: 0, desafios: '', conquistas: '', gratidao: '', texto: '' });
// estado: 'livre' (sem senha configurada: grava sem cifra) · 'aberto' · 'bloqueado'
export const estado = () => (!C.estado.ativo ? 'livre' : C.estado.aberto ? 'aberto' : 'bloqueado');
export async function ler(data) { const r = await db.diario.get(data); return r && !r.excluido && !r._bloq ? { ...vazio(data), ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) } : vazio(data); }
export async function lista() { return (await db.diario.toArray()).filter((r) => !r.excluido && !r._bloq).sort((a, b) => b.data.localeCompare(a.data)); }
export const temConteudo = (e) => !!(e.humor || e.nota || e.energia || e.sonoQ || e.sentimentos?.length || e.desafios?.trim() || e.conquistas?.trim() || e.gratidao?.trim() || e.texto?.trim());
export async function salvar(e) {
  const v = JSON.parse(JSON.stringify(e));
  for (const k of ['desafios', 'conquistas', 'gratidao', 'texto']) v[k] = (v[k] || '').trim();
  await db.diario.put({ ...v, id: v.data, atualizadoEm: agora(), excluido: false });
}
