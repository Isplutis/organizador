// Ajustes únicos pedidos pelo Bernardo (07/12/2026). Idempotentes e com ids fixos: rodar de novo, ou em outro aparelho, não duplica nada.
// Rodam ao abrir o app e depois de cada sincronização (os dados podem chegar do Drive depois).
import { db, agora } from '../db.js';

const ENSAIO = '2026-12-07'; // Rotina 2027 em ensaio desde esta data (antes valia só a partir de 01/01/2027)

export async function ajustesUnicos() {
  try {
    // 1) Rotina 2027 começa já: atividades r27-* que começavam em 01/01/2027 passam a valer desde 07/12 (as de entrada gradual mantêm a data delas)
    for (const a of await db.atividades.toArray()) {
      if (a.excluido || !String(a.id).startsWith('r27-') || a.criadoEm !== '2027-01-01') continue;
      const versoes = (a.versoes || []).map((v) => (v.desde === '2027-01-01' ? { ...v, desde: ENSAIO } : v));
      await db.atividades.update(a.id, { criadoEm: ENSAIO, versoes, atualizadoEm: agora() });
    }
    // 2) Chamado: fazer a barba toda sexta (se foi excluído de propósito, não volta)
    if (!(await db.jChamados.get('ch-barba'))) {
      await db.jChamados.put({ id: 'ch-barba', nome: 'Fazer a barba', jogoNome: 'Navalha do batedor', lore: 'Rosto limpo, máscara que veda. No posto, quem cuida de si aguenta mais um inverno.', vezes: 1, periodo: 'semana', tamanho: 'rapido', area: 'vigor', dias: [5], ativo: true, excluido: false, atualizadoEm: agora() });
    }
    // 3) Detox: parar de dormir com vídeo no YouTube
    if (!(await db.dHabitos.get('dh-youtube'))) {
      await db.dHabitos.put({ id: 'dh-youtube', nome: 'Dormir com vídeo no YouTube', inicio: ENSAIO, ativo: true, excluido: false, atualizadoEm: agora() });
    }
    // 4) Casa de volta na Rotina: tarefas que a triagem de 06/12 pausou para virar Chamado do rádio voltam para a Rotina
    //    (continuam valendo como Chamado ao serem marcadas); a cópia no rádio sai do sorteio. Reserva (Lavinia/Depois) não muda.
    for (const t of await db.casaTarefas.toArray()) {
      if (t.excluido || !t.noRadio || !t.pausadaEm || t.reserva) continue;
      await db.casaTarefas.update(t.id, { pausadaEm: null, atualizadoEm: agora() });
      const ch = await db.jChamados.get('casa-' + t.id);
      if (ch && !ch.excluido && ch.ativo !== false) await db.jChamados.update(ch.id, { ativo: false, atualizadoEm: agora() });
    }
  } catch (e) { console.error('ajustesUnicos', e); }
}
