// Ajustes únicos pedidos pelo Bernardo (07/12/2026). Idempotentes e com ids fixos: rodar de novo, ou em outro aparelho, não duplica nada.
// Rodam ao abrir o app e depois de cada sincronização (os dados podem chegar do Drive depois).
import { db, agora } from '../db.js';

const ENSAIO = '2026-12-07';
export const INICIO_2027 = '2027-01-01'; // a jornada de verdade (o que vem antes é ensaio) // Rotina 2027 em ensaio desde esta data (antes valia só a partir de 01/01/2027)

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
    // 5) Detox: celular no horário de trabalho (só para marcar no app)
    if (!(await db.dHabitos.get('dh-celular-trabalho'))) {
      await db.dHabitos.put({ id: 'dh-celular-trabalho', nome: 'Celular no horário de trabalho (só vale para marcar no app)', inicio: '2026-12-07', ativo: true, excluido: false, atualizadoEm: agora() });
    }
    // 6) Juramento do alemão passa a contar sozinho pelo Score do Duolingo (Fase 10, aprovado em 07/12)
    const ja = await db.pMetas.get('meta27-jur-alemao');
    if (ja && !ja.excluido && ja.tipo === 'manual' && !ja.migScore) {
      // o último Score que você informou na meta vira o primeiro registro do histórico (se ainda não houver nenhum)
      if (+ja.progresso > 0 && !(await db.lScore.count())) await db.lScore.put({ id: 'sc-' + String(ja.atualizadoEm || '2026-12-04').slice(0, 10), data: String(ja.atualizadoEm || '2026-12-04').slice(0, 10), valor: +ja.progresso, excluido: false, atualizadoEm: agora() });
      await db.pMetas.update(ja.id, { tipo: 'auto', fonte: 'duoScore', unidade: 'score', migScore: true, atualizadoEm: agora() });
    }
    // 7) Rotina 2027: "Duolingo alemão (10 min)" vira "Alemão e Xadrez (10 min)" (o dia alterna; pedido de 07/12). Só se o nome ainda for o original.
    const duo = await db.atividades.get('r27-duo');
    if (duo && !duo.excluido && duo.nome === 'Duolingo alemão (10 min)') await db.atividades.update('r27-duo', { nome: 'Alemão e Xadrez (10 min)', atualizadoEm: agora() });
    // 8) Duolingo duplicado na Rotina: fica só a missão das 22h15 (r27-duo); a antiga "duolingo" (sem horário) é desativada, não apagada
    const velho = await db.atividades.get('duolingo'), novo = await db.atividades.get('r27-duo');
    if (velho && !velho.excluido && !velho.desativadoEm && novo && !novo.excluido && !novo.desativadoEm) {
      const h = new Date(), hoje = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
      await db.atividades.update('duolingo', { desativadoEm: hoje, atualizadoEm: agora() });
    }
    // 9) A jornada de verdade começa em 01/01/2027 (decisão de 07/12): o que vier antes é ensaio. Na primeira abertura a partir de 01/01,
    //    o início passa para 01/01/2027 (nível, recursos, postos e troféus recomeçam; registros do app e o livro ficam guardados). Só uma vez.
    {
      const h = new Date(), hoje = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
      const j = await db.meta.get('jogo');
      if (hoje >= INICIO_2027 && j && j.inicio && j.inicio < INICIO_2027 && !j.zerado2027) await db.meta.put({ ...j, inicio: INICIO_2027, ensaioDesde: j.inicio, zerado2027: true, atualizadoEm: agora() });
    }
    // 10) "Puzzles de xadrez" sai do sorteio do Rádio (08/12): repetia o desafio diário, que só aparece nos dias de xadrez. Histórico fica.
    for (const c of await db.jChamados.toArray()) if (!c.excluido && c.ativo !== false && /^puzzles de xadrez$/i.test(c.nome || '')) await db.jChamados.update(c.id, { ativo: false, atualizadoEm: agora() });
    // 11) Alemão e Xadrez (08/12): nome e lore no jogo falavam só de xadrez. Troca só se ainda for o texto automático.
    for (const id of ['r27-duo', 'duolingo']) {
      const a = await db.atividades.get(id);
      if (a && !a.excluido && (!a.jogoNome || /tom[eéá]|partida|frequ[eê]ncia estrangeira/i.test(a.jogoNome))) await db.atividades.update(id, { jogoNome: 'Frequência e tabuleiro', jogoLore: 'Um dia, a frequência estrangeira em alemão; no outro, uma partida com Seu Tomás. Dez minutos que abrem os caminhos do Vale.', atualizadoEm: agora() });
    }
  } catch (e) { console.error('ajustesUnicos', e); }
}
