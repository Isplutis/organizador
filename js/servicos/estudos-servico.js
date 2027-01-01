// Regras do módulo Estudos (Pós, Cursos, Duolingo) — sem interface.
import { db, uid, agora, r3 } from '../db.js';
import { ds, pd, hojeStr, somaDias, difDias, segundaDe, inicioSemana, versaoEm, marcar } from './rotina-servico.js';

// Registros criados automaticamente usam data antiga: qualquer edição real sempre vence na sincronização.
const SEMENTE = '2026-11-25T00:00:00.000Z';
export const META_INICIAL_MIN = 300; // 5h por semana
export const DIAS_ESTUDO = 5;

// ---------- Leitura de duração: "12", "12min", "1h05", "1:05", "1h" ----------
// Lê tempo em minutos (aceita segundos): 12 · 12min · 6min17seg · 6m17s · 1h05 · 1h50min · 1h2min30s · 1:05 (h:mm)
// v2.5.9: opcoes.doisPontos = 'ms' (tempo de aula: 08:15 = 8 min 15 s) ou 'hm' (padrão: 1:20 = 1 h 20 min); 1:05:37 = h:mm:ss
export function lerDuracao(txt, opcoes = {}) {
  const t = String(txt || '').toLowerCase().replace(/\s/g, '').replace(',', '.');
  let m = t.match(/^(\d+):(\d{1,2}):(\d{1,2})$/); if (m) return Math.round(+m[1] * 3600 + +m[2] * 60 + +m[3]) / 60;
  m = t.match(/^(\d+):(\d{1,2})$/); if (m) return opcoes.doisPontos === 'ms' ? Math.round(+m[1] * 60 + +m[2]) / 60 : +m[1] * 60 + +m[2];
  m = t.match(/^(\d+)h(\d{1,2})$/); if (m) return +m[1] * 60 + +m[2];
  m = t.match(/^(?:(\d+(?:\.\d+)?)h)?(?:(\d+)(?:min|m))?(?:(\d+)(?:seg|s))?$/);
  if (m && (m[1] || m[2] || m[3])) return Math.round(((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0))) / 60;
  m = t.match(/^(\d+(?:\.\d+)?)$/); if (m) return +m[1];
  return NaN;
}
// Tempo de aula para exibir/editar (v2.5.9): 08:15 (min:seg) · 1:05:37 (h:min:seg)
export const fmtDur = (min) => { const s = Math.max(0, Math.round((min || 0) * 60)), h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60, z = (n) => String(n).padStart(2, '0'); return h ? h + ':' + z(mi) + ':' + z(se) : z(mi) + ':' + z(se); };
// Horas (Hobbies): aceita 1h50min · 1h50 · 50min · 2,5 (horas) · 1:50. Devolve horas decimais.
export function lerHoras(txt) {
  const t = String(txt || '').trim(); if (!t) return null;
  if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.')) || null;
  const min = lerDuracao(t, { doisPontos: 'hm' }); return min > 0 ? min / 60 : NaN;
}
export const fmtHoras = (h) => { if (!(h > 0)) return ''; const m = Math.round(h * 60); return Math.floor(m / 60) ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') + 'min' : '') : m + 'min'; };
export const hm = (min) => { min = Math.max(0, Math.round(min || 0)); const h = Math.floor(min / 60), m = min % 60; return h ? `${h}h${String(m).padStart(2, '0')}` : `${m} min`; };

// ---------- Dados iniciais (ids fixos: não duplicam entre aparelhos) ----------
export async function garantirEstudos() {
  if (await db.cursos.get('pos-puc')) return;
  const base = { atualizadoEm: SEMENTE, excluido: false };
  await db.transaction('rw', ['cursos', 'disciplinas', 'unidades', 'aulas', 'atividades', 'meta', 'duoRating'], async () => {
    await db.cursos.put({ id: 'pos-puc', tipo: 'pos', nome: 'Pós Analytics & BI — PUC Minas', inicio: '2026-07-01', prazoConteudo: '2027-12-31', prazoFinal: '2028-01-31', totalDisciplinas: 13, notaMin: 60, ...base });
    await db.disciplinas.put({ id: 'pos-d1', cursoId: 'pos-puc', ordem: 1, nome: 'Inteligência e Performance Corporativa', prova: { obtido: null, maximo: null }, ...base });
    const U = [[15, 15], [11, 15], [11, null], [8, null]];
    for (let i = 0; i < U.length; i++) {
      const uId = `pos-d1-u${i + 1}`;
      await db.unidades.put({ id: uId, disciplinaId: 'pos-d1', ordem: i + 1, nome: `Unidade ${i + 1}`, atividade: { obtido: U[i][1], maximo: 15 }, ...base });
      for (let a = 1; a <= U[i][0]; a++) await db.aulas.put({ id: `${uId}-a${a}`, unidadeId: uId, secaoId: null, ordem: a, nome: '', concluida: false, duracaoMin: null, concluidaEm: null, ...base });
    }
    const todos = (hs) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, hs]));
    if (!(await db.atividades.get('estudar-pos'))) await db.atividades.put({ id: 'estudar-pos', nome: 'Estudar a Pós', tipo: 'semanal', modoHora: 'ate', agua: false, estudo: 'pos-puc', outraPessoa: '', versoes: [{ desde: hojeStr(), vezes: DIAS_ESTUDO, aleatoria: false }], criadoEm: hojeStr(), desativadoEm: null, ...base });
    if (!(await db.atividades.get('duolingo'))) await db.atividades.put({ id: 'duolingo', nome: 'Duolingo', tipo: 'fixo', modoHora: 'ate', agua: false, duo: true, outraPessoa: '', versoes: [{ desde: hojeStr(), horarios: todos([]) }], criadoEm: hojeStr(), desativadoEm: null, ...base });
    if (!(await db.meta.get('duoBase'))) await db.meta.put({ chave: 'duoBase', valor: 51, data: '2026-11-24', atualizadoEm: SEMENTE });
    if (!(await db.duoRating.count())) await db.duoRating.put({ id: 'r-2026-11-25', data: '2026-11-25', valor: 492, atualizadoEm: SEMENTE, excluido: false });
  });
}

// ---------- Duolingo ----------
// Desde 07/12 a missão é a da Rotina 2027 ("Alemão e Xadrez", 22h15, id r27-duo); a antiga "duolingo" fica desativada.
// Quem lê a ofensiva/dias feitos aceita as duas (o histórico antigo continua contando).
export const DUO_IDS = ['duolingo', 'r27-duo'];
export async function marcarDuo(dia, feito) {
  const r = await db.atividades.get('r27-duo');
  const ativa = r && !r.excluido && r.criadoEm <= dia && (!r.desativadoEm || dia < r.desativadoEm);
  const hora = ativa ? (versaoEm(r.versoes, dia)?.horarios?.[pd(dia).getDay()] || [])[0] || '' : '';
  if (feito) return marcar(dia, ativa ? 'r27-duo' : 'duolingo', ativa ? hora : '', 'f');
  if (ativa) await marcar(dia, 'r27-duo', hora, null);
  return marcar(dia, 'duolingo', '', null);
}
// Idioma do dia: sorteio reproduzível (igual em qualquer aparelho), nunca 3 dias seguidos do mesmo.
const IDIOMAS = ['Alemão', 'Xadrez'];
const memoDuo = new Map();
function hashNum(t) { let h = 2166136261; for (const c of t) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
export function duoIdioma(s) {
  if (memoDuo.has(s)) return memoDuo.get(s);
  const INI = '2026-11-01';
  let a = null, b = null; // dois dias anteriores
  for (let d = INI; d <= s; d = somaDias(d, 1)) {
    let x = memoDuo.get(d);
    if (!x) { x = IDIOMAS[hashNum('duo' + d) < 0.5 ? 0 : 1]; if (a && a === b && x === a) x = IDIOMAS.find((i) => i !== a); memoDuo.set(d, x); }
    b = a; a = x;
  }
  return memoDuo.get(s);
}
// Ofensiva: base = valor ao fim do dia "data". Dia passado sem marcar zera; hoje sem marcar não zera ainda.
// v2.38.0: dia congelado (gelo) não soma nem zera
export const DUO_GELO = 'duo-gelo';
export function ofensiva(base, feitos, hoje = hojeStr(), gelo = new Set()) {
  let v = base?.valor || 0;
  for (let d = somaDias(base?.data || hoje, 1); d <= hoje; d = somaDias(d, 1)) {
    if (feitos.has(d)) v++; else if (d < hoje && !gelo.has(d)) v = 0;
  }
  return v;
}
export async function corrigirOfensiva(valorAtual, hojeFeito) {
  await db.meta.put({ chave: 'duoBase', valor: Math.max(0, valorAtual - (hojeFeito ? 1 : 0)), data: somaDias(hojeStr(), -1), atualizadoEm: agora() });
}
export async function salvarRating(valor) {
  const h = hojeStr();
  await db.duoRating.put({ id: 'r-' + h, data: h, valor, atualizadoEm: agora(), excluido: false });
}

// ---------- Cronômetro (fica no aparelho; continua contando com o app fechado) ----------
const CRON = 'cronometro';
export function lerCron() { try { return JSON.parse(localStorage.getItem(CRON)) || { disciplinaId: null, inicio: null, acumulado: 0 }; } catch { return { disciplinaId: null, inicio: null, acumulado: 0 }; } }
function gravarCron(c) { try { localStorage.setItem(CRON, JSON.stringify(c)); } catch { /* sem armazenamento */ } }
export const segundosCron = (c) => (c.acumulado || 0) + (c.inicio ? Math.floor((Date.now() - c.inicio) / 1000) : 0);
export function iniciarCron(disciplinaId) { const c = lerCron(); if (c.inicio) return c; const n = { ...c, disciplinaId: c.disciplinaId || disciplinaId, inicio: Date.now(), dia: c.dia || hojeStr() }; gravarCron(n); return n; }
export function pausarCron() { const c = lerCron(); if (!c.inicio) return c; const n = { ...c, acumulado: segundosCron(c), inicio: null }; gravarCron(n); return n; }
export async function encerrarCron(cursoId) {
  const c = lerCron(), seg = segundosCron(c);
  gravarCron({ disciplinaId: null, inicio: null, acumulado: 0 });
  const min = Math.round(seg / 60);
  if (min >= 1 && c.disciplinaId) await lancarTempo({ cursoId, disciplinaId: c.disciplinaId, data: c.dia || hojeStr(), minutos: min });
  return min;
}
export async function lancarTempo({ cursoId, disciplinaId, data, minutos }) {
  await db.sessoes.add({ id: uid(), cursoId, disciplinaId, data, minutos: Math.round(minutos), atualizadoEm: agora(), excluido: false });
}

// ---------- Edição da estrutura ----------
const toque = () => ({ atualizadoEm: agora() });
export async function salvarCurso(c) {
  if (c.id) await db.cursos.update(c.id, { nome: c.nome.trim(), prazoConteudo: c.prazoConteudo || null, totalDisciplinas: c.totalDisciplinas ? +c.totalDisciplinas : null, ...(c.certificado !== undefined ? { certificado: (c.certificado || '').trim() } : {}), ...toque() });
  else await db.cursos.add({ id: uid(), tipo: 'curso', nome: c.nome.trim(), inicio: hojeStr(), prazoConteudo: c.prazoConteudo || null, prazoFinal: null, totalDisciplinas: c.totalDisciplinas || null, notaMin: 60, ...toque(), excluido: false });
}
export async function excluirCurso(id) { await db.cursos.update(id, { excluido: true, ...toque() }); }
export async function salvarDisciplina(d) {
  if (d.id) return db.disciplinas.update(d.id, { nome: d.nome.trim(), ...toque() });
  const n = (await db.disciplinas.where('cursoId').equals(d.cursoId).filter((x) => !x.excluido).count()) + 1;
  await db.disciplinas.add({ id: uid(), cursoId: d.cursoId, ordem: n, nome: d.nome.trim(), prova: { obtido: null, maximo: null }, ...toque(), excluido: false });
}
export async function excluirDisciplina(id) { await db.disciplinas.update(id, { excluido: true, ...toque() }); }
export async function salvarProva(id, obtido, maximo, dataProva) { await db.disciplinas.update(id, { prova: { obtido, maximo }, ...(dataProva !== undefined ? { dataProva: dataProva || null } : {}), ...toque() }); }
export async function salvarUnidade(u) {
  if (u.id) return db.unidades.update(u.id, { nome: u.nome.trim(), ...toque() });
  const n = (await db.unidades.where('disciplinaId').equals(u.disciplinaId).filter((x) => !x.excluido).count()) + 1;
  const id = uid();
  await db.unidades.add({ id, disciplinaId: u.disciplinaId, ordem: n, nome: u.nome?.trim() || `Unidade ${n}`, atividade: { obtido: null, maximo: null }, ...toque(), excluido: false });
  if (u.aulas > 0) await adicionarAulas(id, null, u.aulas);
}
export async function excluirUnidade(id) { await db.unidades.update(id, { excluido: true, ...toque() }); }
export async function salvarSecao(s) {
  if (s.id) return db.secoes.update(s.id, { nome: s.nome.trim(), ...toque() });
  const n = (await db.secoes.where('unidadeId').equals(s.unidadeId).filter((x) => !x.excluido && (x.paiId || null) === (s.paiId || null)).count()) + 1;
  const id = uid();
  await db.secoes.add({ id, unidadeId: s.unidadeId, paiId: s.paiId || null, ordem: n, nome: s.nome?.trim() || `Seção ${n}`, ...toque(), excluido: false });
  if (s.aulas > 0) await adicionarAulas(s.unidadeId, id, s.aulas);
}
export async function excluirSecao(id) {
  await db.secoes.update(id, { excluido: true, ...toque() });
  for (const s of await db.secoes.filter((x) => x.paiId === id && !x.excluido).toArray()) await excluirSecao(s.id);
  for (const a of await db.posAtiv.where('secaoId').equals(id).toArray()) await db.posAtiv.update(a.id, { excluido: true, ...toque() });
  for (const a of await db.aulas.where('secaoId').equals(id).toArray()) await db.aulas.update(a.id, { excluido: true, ...toque() });
}
export async function adicionarAulas(unidadeId, secaoId, qtd) {
  const exist = await db.aulas.where('unidadeId').equals(unidadeId).filter((a) => !a.excluido).toArray();
  let ordem = exist.reduce((m, a) => Math.max(m, a.ordem), 0);
  for (let i = 0; i < qtd; i++) await db.aulas.add({ id: uid(), unidadeId, secaoId: secaoId || null, ordem: ++ordem, nome: '', concluida: false, duracaoMin: null, concluidaEm: null, ...toque(), excluido: false });
}
export async function concluirAula(id, duracaoMin, nome) {
  await db.aulas.update(id, { concluida: true, duracaoMin, concluidaEm: hojeStr(), ...(nome != null ? { nome: nome.trim() } : {}), ...toque() });
}
export async function editarAula(id, campos) { await db.aulas.update(id, { ...campos, ...toque() }); }
export async function desmarcarAula(id) { await db.aulas.update(id, { concluida: false, concluidaEm: null, ...toque() }); }
export async function editarSessao(id, campos) { await db.sessoes.update(id, { ...campos, ...toque() }); }
export async function excluirSessao(id) { await db.sessoes.update(id, { excluido: true, ...toque() }); }
export async function excluirAula(id) { await db.aulas.update(id, { excluido: true, ...toque() }); }

// ---------- v2.39.0: atividades como itens, subseções, ordem e mover ----------
// itens de um lugar (unidade ou seção): aulas e atividades dividem a mesma ordem
async function proxOrdem(unidadeId, secaoId) {
  const l = [...await db.aulas.where('unidadeId').equals(unidadeId).toArray(), ...await db.posAtiv.where('unidadeId').equals(unidadeId).toArray()];
  return l.filter((x) => !x.excluido && (x.secaoId || null) === (secaoId || null)).reduce((m, x) => Math.max(m, x.ordem || 0), 0) + 1;
}
export async function salvarAtiv(a) {
  const campos = { nome: (a.nome || '').trim() || 'Atividade', maximo: a.maximo, obtido: a.obtido ?? null, ...toque() };
  if (a.id) return db.posAtiv.update(a.id, campos);
  const id = uid();
  await db.posAtiv.add({ id, unidadeId: a.unidadeId, secaoId: a.secaoId || null, ordem: await proxOrdem(a.unidadeId, a.secaoId), ...campos, excluido: false });
  return id;
}
export async function excluirAtiv(id) { await db.posAtiv.update(id, { excluido: true, ...toque() }); }
export async function salvarPtsUnidade(id, pts) { await db.unidades.update(id, { pts: pts > 0 ? pts : null, ...toque() }); }
export async function adicionarAula(unidadeId, secaoId, nome) {
  const id = uid();
  await db.aulas.add({ id, unidadeId, secaoId: secaoId || null, ordem: await proxOrdem(unidadeId, secaoId), nome: (nome || '').trim(), concluida: false, duracaoMin: null, concluidaEm: null, ...toque(), excluido: false });
  return id;
}
// grava a ordem nova de irmãos (lista de { t: tabela, id }); aula sem nome é numerada pela posição na unidade
export async function reordenar(lista) {
  for (let i = 0; i < lista.length; i++) {
    const { t, id } = lista[i], x = await db.table(t).get(id); if (!x || x.ordem === i + 1) continue;
    await db.table(t).update(id, { ordem: i + 1, ...toque() });
  }
}
export async function moverItem(t, id, unidadeId, secaoId) {
  await db.table(t).update(id, { unidadeId, secaoId: secaoId || null, ordem: await proxOrdem(unidadeId, secaoId), ...toque() });
}
// seção leva junto subseções, aulas e atividades; ao virar subseção, as filhas ficam ao lado dela (só há 2 níveis)
export async function moverSecao(id, unidadeId, paiId) {
  const irmas = await db.secoes.where('unidadeId').equals(unidadeId).filter((x) => !x.excluido && (x.paiId || null) === (paiId || null)).count();
  await db.secoes.update(id, { unidadeId, paiId: paiId || null, ordem: irmas + 1, ...toque() });
  const ids = [id, ...(await db.secoes.filter((x) => x.paiId === id).sortBy('ordem')).map((x) => x.id)];
  let n = irmas + 1;
  for (const sid of ids) {
    if (sid !== id) await db.secoes.update(sid, { unidadeId, ...(paiId ? { paiId, ordem: ++n } : {}), ...toque() });
    for (const t of ['aulas', 'posAtiv']) for (const a of await db.table(t).where('secaoId').equals(sid).toArray()) await db.table(t).update(a.id, { unidadeId, ...toque() });
  }
}
// a antiga "Atividade" única da unidade vira uma atividade solta na unidade (id fixo: rodar em dois aparelhos não duplica)
export async function migrarAtividadesUnidade() {
  for (const u of await db.unidades.toArray()) {
    const a = u.atividade; if (!(a && a.maximo > 0)) continue;
    const id = u.id + '-at0', atualizadoEm = new Date((Date.parse(u.atualizadoEm) || 0) + 1).toISOString(); // não passa por cima de mudança feita em outro aparelho
    if (!(await db.posAtiv.get(id))) await db.posAtiv.put({ id, unidadeId: u.id, secaoId: null, ordem: 999, nome: 'Atividade da unidade', maximo: a.maximo, obtido: a.obtido ?? null, atualizadoEm, excluido: !!u.excluido });
    await db.unidades.update(u.id, { atividade: { obtido: null, maximo: null }, atualizadoEm });
  }
}

// ---------- Cálculos ----------
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
// Dias (de um curso) em que o tempo estudado atingiu a meta diária da semana
export function diasDeEstudo(sessoes, metas, cursoId = 'pos-puc') {
  const porDia = {};
  for (const s of sessoes) if (!s.excluido && s.cursoId === cursoId) porDia[s.data] = (porDia[s.data] || 0) + s.minutos;
  const ok = new Set();
  for (const [d, min] of Object.entries(porDia)) {
    // semana domingo–sábado (desde v0.22); semanas antigas guardadas com a chave da segunda continuam valendo
    const metaSem = metas['estudoMeta-' + inicioSemana(d)] ?? metas['estudoMeta-' + segundaDe(d)] ?? META_INICIAL_MIN;
    if (min >= metaSem / DIAS_ESTUDO) ok.add(d);
  }
  return ok;
}

// dados: { curso, disciplinas, unidades, secoes, aulas, sessoes, hoje, cronSeg, cronDisc }
// datas-alvo (v2.64.3): reparte o que FALTA, de hoje até o prazo, pelo nº de aulas restantes (média para as não cadastradas); concluída = null
export function datasAlvo(discs, totalDisc, mediaAulas, hoje, fim) {
  const pesos = Array.from({ length: totalDisc }, (_, i) => { const d = discs[i]; return d?.completa ? null : Math.max(0, (d?.total || mediaAulas || 1) - (d?.feitas || 0)); });
  const soma = pesos.reduce((s, x) => s + x, 0) || 1; let acc = 0;
  return pesos.map((p) => (p === null ? null : new Date(hoje.getTime() + Math.max(0, fim - hoje) * ((acc += p) / soma))));
}

export function calcCurso({ curso, disciplinas, unidades, secoes, aulas, sessoes, ativs = [], hoje = hojeStr(), cronSeg = 0, cronDisc = null }) {
  const D = disciplinas.filter((d) => d.cursoId === curso.id && !d.excluido).sort((a, b) => a.ordem - b.ordem);
  const idsD = new Set(D.map((d) => d.id));
  const U = unidades.filter((u) => idsD.has(u.disciplinaId) && !u.excluido).sort((a, b) => a.ordem - b.ordem);
  const idsU = new Set(U.map((u) => u.id));
  const S = secoes.filter((s) => idsU.has(s.unidadeId) && !s.excluido).sort((a, b) => a.ordem - b.ordem);
  const idsS = new Set(S.map((s) => s.id));
  const A = aulas.filter((a) => idsU.has(a.unidadeId) && !a.excluido && (!a.secaoId || idsS.has(a.secaoId))).sort((a, b) => a.ordem - b.ordem);
  const SES = sessoes.filter((s) => s.cursoId === curso.id && !s.excluido);
  const resumoAulas = (lista) => { const f = lista.filter((a) => a.concluida); return { total: lista.length, feitas: f.length, dur: f.reduce((s, a) => s + (a.duracaoMin || 0), 0), pct: pct(f.length, lista.length) }; };
  const nota = (itens) => { const l = itens.filter((x) => x && x.obtido != null && x.maximo > 0); const o = l.reduce((s, x) => s + x.obtido, 0), m = l.reduce((s, x) => s + x.maximo, 0); return { obtido: r3(o), maximo: r3(m), pct: pct(o, m) }; };
  const minDisc = {};
  for (const s of SES) minDisc[s.disciplinaId] = (minDisc[s.disciplinaId] || 0) + s.minutos;
  if (cronDisc) minDisc[cronDisc] = (minDisc[cronDisc] || 0) + cronSeg / 60;

  // v2.39.0: média de duração vem antes (o tempo total de cada parte usa a média nas aulas sem duração)
  const comDur0 = A.filter((a) => a.concluida && a.duracaoMin > 0), durMedia0 = comDur0.length >= 5 ? comDur0.reduce((s, a) => s + a.duracaoMin, 0) / comDur0.length : 15;
  const idsS2 = new Set(S.map((s) => s.id));
  const AT = ativs.filter((a) => idsU.has(a.unidadeId) && !a.excluido && (!a.secaoId || idsS2.has(a.secaoId)));
  const porOrdem = (a, b) => (a.ordem || 0) - (b.ordem || 0);
  // bloco = itens (aulas e atividades na ordem) + subseções; st soma tudo de dentro
  function bloco(uId, secId, cnt) {
    const itens = [...A.filter((a) => a.unidadeId === uId && (a.secaoId || null) === secId).map((a) => ({ ...a, t: 'aula' })), ...AT.filter((a) => a.unidadeId === uId && (a.secaoId || null) === secId).map((a) => ({ ...a, t: 'ativ' }))].sort(porOrdem);
    for (const x of itens) if (x.t === 'aula') x.n = ++cnt.n;
    const subs = S.filter((s) => s.unidadeId === uId && (secId ? s.paiId === secId : !s.paiId)).map((s) => ({ ...s, ...bloco(uId, s.id, cnt) }));
    const st = { a: 0, f: 0, mf: 0, mt: 0, est: false, o: 0, x: 0, feitasAt: 0 };
    for (const x of itens) {
      if (x.t === 'aula') { const m = x.duracaoMin || durMedia0; st.a++; st.mt += m; if (!x.duracaoMin) st.est = true; if (x.concluida) { st.f++; st.mf += m; } }
      else { st.x += x.maximo || 0; if (x.obtido != null) { st.o += x.obtido; st.feitasAt++; } }
    }
    for (const s of subs) { for (const k of ['a', 'f', 'mf', 'mt', 'o', 'x', 'feitasAt']) st[k] += s.st[k]; st.est = st.est || s.st.est; }
    st.pct = pct(st.f, st.a);
    return { itens, subs, st };
  }
  const aulasDe = (b) => [...b.itens.filter((x) => x.t === 'aula'), ...b.subs.flatMap(aulasDe)];
  const ativsDe = (b) => [...b.itens.filter((x) => x.t === 'ativ'), ...b.subs.flatMap(ativsDe)];

  const discs = D.map((d) => {
    const us = U.filter((u) => u.disciplinaId === d.id).map((u) => {
      const au = A.filter((a) => a.unidadeId === u.id);
      const b = bloco(u.id, null, { n: 0 }), soma = b.st.x;
      if (u.pts > 0) b.st.x = u.pts; // valor digitado na unidade vale no lugar da soma
      const secs = S.filter((s) => s.unidadeId === u.id).map((s) => ({ ...s, aulas: au.filter((a) => a.secaoId === s.id), ...resumoAulas(au.filter((a) => a.secaoId === s.id)) }));
      return { ...u, ...b, soma, ordemAulas: aulasDe(b), secoes: secs, aulasSoltas: au.filter((a) => !a.secaoId), ...resumoAulas(au) };
    });
    const r = resumoAulas(A.filter((a) => us.some((u) => u.id === a.unidadeId)));
    const n = nota([...us.flatMap((u) => ativsDe(u).map((a) => ({ obtido: a.obtido, maximo: a.maximo }))), d.prova]);
    const st = { mf: 0, mt: 0, est: false, o: 0, x: 0 };
    for (const u of us) { st.mf += u.st.mf; st.mt += u.st.mt; st.est = st.est || u.st.est; st.o += u.st.o; st.x += u.st.x; }
    const provaFeita = d.prova?.obtido != null && d.prova?.maximo > 0;
    const notaMin = curso.notaMin || 60;
    const situacao = provaFeita ? (n.pct >= notaMin ? 'Aprovado' : 'Abaixo de ' + notaMin + '%') : r.pct === 100 ? 'Falta a prova' : 'Em andamento';
    return { ...d, unidades: us, ...r, st, nota: n, provaFeita, situacao, realMin: minDisc[d.id] || 0, completa: r.pct === 100 && provaFeita };
  });

  const tot = resumoAulas(A);
  const comAulas = discs.filter((d) => d.total > 0);
  const totalDisc = Math.max(curso.totalDisciplinas || D.length, D.length);
  const mediaAulas = comAulas.length ? comAulas.reduce((s, d) => s + d.total, 0) / comAulas.length : 0;
  const faltamCadastrar = Math.max(0, totalDisc - comAulas.length);
  const totalEst = Math.round(tot.total + faltamCadastrar * mediaAulas);
  const realMin = SES.reduce((s, x) => s + x.minutos, 0) + (cronDisc ? cronSeg / 60 : 0);
  // Médias só valem com pelo menos 5 aulas com duração (antes disso: 15 min por aula e fator 1)
  const comDur = A.filter((a) => a.concluida && a.duracaoMin > 0);
  const confiavel = comDur.length >= 5;
  const durMedia = confiavel ? tot.dur / comDur.length : 15;
  const fator = confiavel && realMin > 0 ? realMin / tot.dur : 1;
  // v2.5.10: horas por disciplina (feitas = estudo real; total estimado = feitas + aulas que faltam × média × seu ritmo)
  // feitas = o maior entre as sessões de estudo registradas e o tempo das aulas concluídas (quem só marca aulas também vê as horas)
  for (const d of discs) { const rest = Math.max(0, (d.total || Math.round(mediaAulas)) - d.feitas); d.feitasMin = Math.max(d.realMin || 0, d.dur || 0); d.estTotalMin = d.feitasMin + rest * durMedia * fator; d.estAprox = !d.total || !confiavel; }
  const atual = discs.find((d) => !d.completa) || discs[discs.length - 1] || null;

  // Semana atual
  const seg = inicioSemana(hoje), dom = somaDias(seg, 6); // seg = início da semana (domingo)
  const minPorDia = {};
  for (const s of SES) if (s.data >= seg && s.data <= dom) minPorDia[s.data] = (minPorDia[s.data] || 0) + s.minutos;
  if (cronDisc) minPorDia[hoje] = (minPorDia[hoje] || 0) + cronSeg / 60;
  const semMin = Object.values(minPorDia).reduce((s, x) => s + x, 0);

  let plano = null;
  if (curso.prazoConteudo && curso.inicio) {
    const ini = pd(curso.inicio), fim = pd(curso.prazoConteudo), h = pd(hoje);
    const pctTempo = Math.round(Math.min(1, Math.max(0, (h - ini) / (fim - ini))) * 100);
    const semanasRest = Math.max(1, difDias(curso.prazoConteudo, seg) / 7);
    const restantes = Math.max(0, totalEst - tot.feitas);
    const horasRestMin = restantes * durMedia * fator;
    const necessario = horasRestMin / semanasRest;
    // a Pós tem mínimo de 5h/semana; cursos livres usam só o necessário para o prazo
    const metaSem = Math.max(curso.id === 'pos-puc' ? META_INICIAL_MIN : 0, Math.round(necessario));
    const esperado = Math.round(totalEst * pctTempo / 100);
    const atraso = esperado - tot.feitas;
    const alvos = datasAlvo(discs, totalDisc, mediaAulas, h, fim).map((t) => t && ds(t));
    plano = {
      pctTempo, pctConteudo: pct(tot.feitas, totalEst), totalEst, restantes, semanasRest, necessario, metaSem, horasRestMin, feitasMin: Math.max(realMin || 0, tot.dur || 0), aulasMin: tot.dur,
      metaDia: metaSem / DIAS_ESTUDO, ritmo: Math.ceil(restantes / semanasRest), atraso, alvos, estimado: faltamCadastrar > 0,
      status: atraso <= 0 ? 'em-dia' : atraso <= Math.max(5, totalEst * 0.03) ? 'pouco' : 'atrasado'
    };
  }
  const metaDia = plano ? plano.metaDia : curso.id === 'pos-puc' ? META_INICIAL_MIN / DIAS_ESTUDO : 0; // curso sem prazo: sem meta
  const diasSem = metaDia > 0 ? Object.values(minPorDia).filter((m) => m >= metaDia).length : 0;
  const semana = Array.from({ length: 7 }, (_, i) => { const d = somaDias(seg, i); return { d, min: Math.round(minPorDia[d] || 0), hoje: d === hoje, fut: d > hoje }; });
  // próxima aula: primeira não concluída da disciplina atual (na ordem unidade → seção → aula)
  let proxima = null;
  if (atual) for (const u of atual.unidades) { const l = u.ordemAulas; const a = l.find((x) => !x.concluida); if (a) { proxima = { aula: a, unidade: u, idx: a.n }; break; } }
  const sessoesLista = [...SES].sort((a, b) => b.data.localeCompare(a.data) || (b.atualizadoEm || '').localeCompare(a.atualizadoEm || '')).map((x) => ({ ...x, disc: D.find((d) => d.id === x.disciplinaId) }));
  const semanasAtraso = plano && plano.atraso > 0 && plano.ritmo ? Math.round(plano.atraso / Math.max(1, totalEst / Math.max(1, difDias(curso.prazoConteudo, curso.inicio) / 7))) : 0;
  const concluido = tot.total > 0 && discs.length > 0 && discs.every((d) => d.completa || (d.pct === 100 && !d.prova?.maximo));
  return { concluido, semana, proxima, sessoesLista, semanasAtraso, confiavel, curso, discs, tot, totalDisc, faltamCadastrar, realMin, fator, durMedia, atual, plano, semMin, diasSem, hojeMin: minPorDia[hoje] || 0, metaDia, seg };
}

// Guarda a meta da semana (para a rotina "Estudar a Pós" usar o mesmo valor depois)
export async function registrarMetaSemana(seg, minutos) {
  const k = 'estudoMeta-' + seg, atual = await db.meta.get(k);
  if (!atual || Math.abs(atual.minutos - minutos) >= 1) await db.meta.put({ chave: k, minutos, atualizadoEm: agora() });
}
