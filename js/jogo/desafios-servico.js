// Desafios de conhecimento: montar, registrar e limitar tentativas (1 por dia por desafio).
import { db, uid, agora } from '../db.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { DE_FRASES, DE_PALAVRAS, MAQUINA } from '../dados/desafios.js';
import { MATE1, MATE2 } from '../dados/tome.js';
import { TRANS_DE } from '../dados/transmissoes.js';
import { DESAFIO, TOME_REGIAO } from './config.js';
import { sorte } from './motor.js';

const embaralhar = (arr, semente) => arr.map((x, i) => [sorte(semente + '|' + i), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

// ---------- registros ----------
async function registrar(r) { await db.jRegistros.put({ id: uid(), excluido: false, data: hojeStr(), ...r, atualizadoEm: agora() }); }
export const registrarDesafio = (posto, sub, ok) => registrar({ tipo: ok ? 'desafio' : 'tentativa', posto, sub });
export const registrarMaquina = (nivel, ok) => registrar({ tipo: ok ? 'maquina' : 'tentativa', posto: -1, sub: 'maquina', nivel });
export const tentouHoje = (registros, posto, sub, dia = hojeStr()) => registros.some((r) => !r.excluido && r.data === dia && r.posto === posto && r.sub === sub && (r.tipo === 'tentativa' || r.tipo === 'desafio' || r.tipo === 'maquina'));
export const desafiosResolvidos = (registros) => registros.filter((r) => !r.excluido && r.tipo === 'desafio').map((r) => ({ posto: r.posto, sub: r.sub, data: r.data }));
export const niveisMaquina = (registros) => registros.filter((r) => !r.excluido && r.tipo === 'maquina').map((r) => ({ nivel: r.nivel, data: r.data }));

// ---------- alemão: 5 perguntas de múltipla escolha ----------
// vocab: itens da aba Alemão [{ termo, traducao }] (entram junto com a base)
export function montarAlemao(regiao, posto, vocab = [], dia = hojeStr()) {
  const s = `de|${posto}|${dia}`;
  const palavras = [...DE_PALAVRAS, ...vocab.filter((v) => v.termo && v.traducao).map((v) => [v.termo, v.traducao])];
  const frases = DE_FRASES.slice(0, Math.min(DE_FRASES.length, 10 + regiao * 3)); // frases mais longas nas regiões seguintes
  const nFrases = regiao === 0 ? 2 : 3;
  const escolhidas = [...embaralhar(frases, s + 'f').slice(0, nFrases).map((x) => [...x, 'f']), ...embaralhar(palavras, s + 'p').slice(0, DESAFIO.alemao.perguntas - nFrases).map((x) => [...x, 'p'])];
  return escolhidas.map(([de, pt, tipo], i) => {
    const pool = (tipo === 'f' ? frases : palavras).map((x) => x[1]).filter((x) => x !== pt);
    const erradas = embaralhar([...new Set(pool)], s + 'e' + i).slice(0, 3);
    const opcoes = embaralhar([pt, ...erradas], s + 'o' + i);
    return { de, opcoes, certa: opcoes.indexOf(pt) };
  });
}

// ---------- velho Tomé: puzzles de mate ----------
export function montarTome(regiao, posto) {
  const tipos = TOME_REGIAO(regiao);
  const m1 = embaralhar(MATE1, 'tome1|' + posto), m2 = embaralhar(MATE2, 'tome2|' + posto);
  let i1 = 0, i2 = 0;
  return tipos.map((t) => (t === 'm1' ? { tipo: 'm1', fen: m1[i1++][0], sol: m1[i1 - 1][1] } : { tipo: 'm2', fen: m2[i2++][0], sol: m2[i2 - 1][1] }));
}

// ---------- máquina pensante ----------
export function montarMaquina(nivel, dia = hojeStr()) {
  const N = MAQUINA.find((m) => m.nivel === nivel); if (!N) return null;
  const qs = embaralhar(N.perguntas, `maq|${nivel}|${dia}`).slice(0, DESAFIO.maquina.perguntas);
  return { ...N, perguntas: qs.map(([p, ops, c, exp], i) => { const ordem = embaralhar(ops.map((o, k) => k), `maq${nivel}${dia}${i}`); return { p, opcoes: ordem.map((k) => ops[k]), certa: ordem.indexOf(c), exp }; }) };
}

// ---------- transmissão da Anna: mensagem inteira em alemão + perguntas de compreensão em português ----------
export function montarDecifrar(regiao, dia = hojeStr()) {
  const T = TRANS_DE[Math.max(0, Math.min(TRANS_DE.length - 1, regiao))];
  return { ...T, regiao, perguntas: T.perguntas.map(([p, ops, c], i) => { const ordem = embaralhar(ops.map((o, k) => k), `dec|${regiao}|${dia}|${i}`); return { p, opcoes: ordem.map((k) => ops[k]), certa: ordem.indexOf(c) }; }) };
}
// regiões cuja transmissão já foi decifrada (o posto 9, 19, 29… guarda o registro)
export const decifradas = (registros) => [...new Set(registros.filter((r) => !r.excluido && r.tipo === 'desafio' && r.sub === 'decifrar').map((r) => Math.floor(r.posto / 10)))].sort((a, b) => a - b);
