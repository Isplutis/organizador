// Saúde (Fase 7): peso, medidas, fotos do progresso (cifradas), ficha SOS (clara) e privada (cifrada), consultas,
// sintomas e exames (cifrados) e missões de saúde em etapas. Nada é apagado: exclusão = excluido: true.
import { db, uid } from '../db.js';
import { liveQuery } from '../../lib/dexie.mjs';
import { reactive } from '../../lib/vue.esm-browser.prod.js';
import { hojeStr, somaDias, inicioSemana, marcar, marcarAcao, versaoEm, pd } from './rotina-servico.js';

const agora = () => new Date().toISOString();
const toque = () => ({ atualizadoEm: agora(), excluido: false });

// ---------- contadores do dia (v2.6.0): frutas (meta 3), creatina e suco detox (1×) ----------
// tipo → meta do dia e a atividade da Rotina que é marcada sozinha quando a meta é batida
export const CONTADORES = reactive({
  fruta: { n: 'Frutas', ico: '🍎', meta: 3, un: 'porções', ativ: 'r27-fruta' },
  creatina: { n: 'Creatina', ico: '💪', meta: 1, ativ: 'r27-agua', item: 'creatina', dose: true }, // v2.7.0 (dose em g no saudeCfg.creatinaG)
  detox: { n: 'Suco detox', ico: '🥤', meta: 1, ativ: 'r27-detox' }
});
// v2.55.1: atividade pausada (ou excluída) na Rotina esconde o contador; os registros ficam e ele volta ao reativar
liveQuery(() => db.atividades.bulkGet(Object.values(CONTADORES).map((c) => c.ativ))).subscribe({ next: (l) => { Object.values(CONTADORES).forEach((c, i) => { c.off = !!(l[i]?.excluido || l[i]?.desativadoEm); }); }, error: (e) => console.error('[contadores]', e) });
// v2.38.0: meta de frutas editável (chave própria porque sincroniza; saudeCfg é do aparelho)
liveQuery(() => db.meta.get('frutaMeta')).subscribe({ next: (c) => { CONTADORES.fruta.meta = c?.valor || 3; }, error: (e) => console.error('[frutas]', e) });
export async function salvarMetaFruta(n) {
  await db.meta.put({ chave: 'frutaMeta', valor: n, atualizadoEm: agora() });
  CONTADORES.fruta.meta = n;
  // o nome da atividade acompanha o número; metas que a procuram pelo nome vão junto
  const a = await db.atividades.get('r27-fruta'); if (!a) return;
  const porcoes = (t) => String(t || '').replace(/\d+ porç(ão|ões) de fruta/i, n + (n === 1 ? ' porção de fruta' : ' porções de fruta'));
  const nome = porcoes(a.nome); if (nome === a.nome) return;
  await db.atividades.update(a.id, { nome, atualizadoEm: agora() });
  for (const m of await db.pMetas.toArray()) {
    const mud = {}; if (m.ref === a.nome) mud.ref = nome; if (porcoes(m.nome) !== m.nome) mud.nome = porcoes(m.nome);
    if (Object.keys(mud).length) await db.pMetas.update(m.id, { ...mud, atualizadoEm: agora() });
  }
}
export async function somarDia(tipo, delta, data = hojeStr()) {
  const id = data + '|' + tipo, ant = (await db.sDia.get(id))?.n || 0, n = Math.max(0, ant + delta), c = CONTADORES[tipo];
  await db.sDia.put({ id, data, tipo, n, ...toque() });
  // marca/desmarca a atividade da Rotina só ao cruzar a meta (não mexe numa marcação feita à mão)
  // (a creatina é um item da água ao acordar)
  if (c && (ant >= c.meta) !== (n >= c.meta)) {
    if (c.item) { await marcarAcao(data, c.item, n >= c.meta); return n; }
    const a = await db.atividades.get(c.ativ), hora = versaoEm(a?.versoes, data)?.horarios?.[pd(data).getDay()]?.[0] || '';
    if (a && !a.excluido) await marcar(data, c.ativ, hora, n >= c.meta ? 'f' : null);
  }
  return n;
}
// ---------- peso e IMC ----------
export async function salvarPeso(data, kg) { await db.sPeso.put({ id: data, data, kg: Math.round(kg * 10) / 10, ...toque() }); }
export const imc = (kg, alturaCm) => (kg && alturaCm ? Math.round(kg / ((alturaCm / 100) ** 2) * 10) / 10 : null);
export const faixaImc = (v) => (v == null ? '' : v < 18.5 ? 'abaixo do peso' : v < 25 ? 'peso adequado' : v < 30 ? 'sobrepeso' : 'obesidade');
export async function lerCfg() { return (await db.meta.get('saudeCfg')) || { chave: 'saudeCfg', altura: null, metaCintura: null }; }
export async function salvarCfg(c) { await db.meta.put({ ...(await lerCfg()), ...c, chave: 'saudeCfg', atualizadoEm: agora() }); }

// ---------- medidas (todo mês) ----------
export const MEDIDAS = [['cintura', 'Cintura'], ['abdomen', 'Abdômen'], ['peito', 'Peito'], ['braco', 'Braço'], ['coxa', 'Coxa']];
export async function salvarMedidas(data, vals) { await db.sMedidas.put({ id: data, data, ...vals, ...toque() }); }

// ---------- fotos do progresso (cifradas com a senha de Finanças) ----------
export async function salvarFoto(data, img) { await db.sFotos.put({ id: uid(), data, mes: data.slice(0, 7), img, ...toque() }); }
export async function excluirFoto(id) { await db.sFotos.update(id, { excluido: true, atualizadoEm: agora() }); }

// ---------- ficha médica ----------
export const FICHA_SOS = { id: 'sos', sangue: '', alergias: '', contatoNome: 'Lavinia', contatoTel: '', planoNome: '', planoNumero: '' };
export const FICHA_PRIV = { id: 'privada', remedios: '', condicoes: '', cirurgias: '', medicos: '', obs: '' };
export async function lerFicha(id) { const r = await db.sFicha.get(id); return { ...(id === 'sos' ? FICHA_SOS : FICHA_PRIV), ...(r && !r.excluido ? r : {}) }; }
export async function salvarFicha(f) { await db.sFicha.put({ ...JSON.parse(JSON.stringify(f)), ...toque() }); }
export const fichaCompleta = (sos) => !!(sos && sos.sangue && sos.contatoTel);

// ---------- consultas (claras: entram no jogo e na agenda) ----------
export async function salvarConsulta(c) {
  await db.sConsultas.put({ id: c.id || uid(), data: c.data, hora: c.hora || '', medico: (c.medico || '').trim(), especialidade: (c.especialidade || '').trim(), preparo: (c.preparo || '').trim(),
    feita: !!c.feita, nota: (c.nota || '').trim(), missaoId: c.missaoId || '', ...toque() });
}
export async function excluirConsulta(id) { await db.sConsultas.update(id, { excluido: true, atualizadoEm: agora() }); }

// ---------- sintomas e exames (cifrados) ----------
export async function salvarSintoma(s) { await db.sSintomas.put({ id: s.id || uid(), data: s.data || hojeStr(), hora: s.hora || '', nome: s.nome.trim(), intensidade: s.intensidade || 'media', obs: (s.obs || '').trim(), ...toque() }); }
export async function excluirSintoma(id) { await db.sSintomas.update(id, { excluido: true, atualizadoEm: agora() }); }
export async function salvarExame(e) { await db.sExames.put({ id: e.id || uid(), data: e.data || hojeStr(), nome: e.nome.trim(), status: e.status || 'pendente', resultado: (e.resultado || '').trim(), link: (e.link || '').trim(), ...toque() }); }
export async function excluirExame(id) { await db.sExames.update(id, { excluido: true, atualizadoEm: agora() }); }
// padrões dos sintomas (30 dias): quantas vezes cada um, período do dia
export function padroesSintomas(lista, hoje = hojeStr()) {
  const desde = somaDias(hoje, -30), L = lista.filter((s) => !s.excluido && !s._bloq && s.data >= desde), por = {};
  for (const s of L) { const k = s.nome.toLowerCase(); (por[k] ||= { nome: s.nome, n: 0, tarde: 0, noite: 0, forte: 0 }); const p = por[k]; p.n++; const h = +(s.hora || '12').slice(0, 2); if (h >= 12 && h < 18) p.tarde++; if (h >= 18) p.noite++; if (s.intensidade === 'forte') p.forte++; }
  return Object.values(por).sort((a, b) => b.n - a.n);
}

// ---------- missões de saúde (etapas) ----------
export const MISSOES_PADRAO = [
  { id: 'missao-siso', nome: 'Tirar o siso', ico: '🦷', trofeu: 'Sorriso de sobrevivente', lore: 'Dente ruim derruba batedor na pior hora. A enfermeira do Farol diz: resolva antes da subida da serra.',
    etapas: ['Consulta com o dentista', 'Raio-X panorâmico', 'Extração', 'Recuperação (7 dias)'] },
  { id: 'missao-tdah', nome: 'Avaliação de TDAH', ico: '🧠', trofeu: 'Mente mapeada', lore: 'Conhecer o próprio mapa é metade da travessia. O Arquivo do Farol guarda um capítulo sobre mentes inquietas.',
    etapas: ['Escolher o psiquiatra', 'Primeira consulta (levar o relatório das Ocorrências)', 'Escalas e exames', 'Retorno', 'Plano de tratamento'] }
];
export async function garantirMissoes() {
  if (await db.meta.get('mig-sMissoes-1')) return;
  for (const m of MISSOES_PADRAO) if (!(await db.sMissoes.get(m.id))) await db.sMissoes.put({ ...m, prazo: '', etapas: m.etapas.map((t, i) => ({ id: m.id + '-e' + i, t, feito: false, feitoEm: null, prazo: '' })), concluidaEm: null, atualizadoEm: '2026-12-07T00:00:00Z', excluido: false });
  await db.meta.put({ chave: 'mig-sMissoes-1', valor: true });
}
export async function salvarMissao(m) {
  m = JSON.parse(JSON.stringify(m)); // tira os proxies do Vue antes de gravar
  const etapas = (m.etapas || []).filter((e) => e.t && e.t.trim());
  const todas = etapas.length && etapas.every((e) => e.feito);
  await db.sMissoes.put({ ...m, id: m.id || uid(), etapas, concluidaEm: todas ? (m.concluidaEm || hojeStr()) : null, ...toque() });
}
export async function alternarEtapa(m, eid) {
  const etapas = m.etapas.map((e) => (e.id === eid ? { ...e, feito: !e.feito, feitoEm: e.feito ? null : hojeStr() } : e));
  await salvarMissao({ ...m, etapas });
  return etapas.find((e) => e.id === eid).feito;
}

// ---------- jogo: tudo vira bônus por data (sem conteúdo cifrado) ----------
export function bonusSaude({ missoes = [], consultas = [], exames = [], pesos = [], medidas = [], fotos = [] }, hoje = hojeStr()) {
  const r = {}, add = (d, it) => { if (d && d < hoje) (r[d] ||= []).push(it); };
  for (const m of missoes.filter((x) => !x.excluido)) {
    for (const e of m.etapas || []) if (e.feito && e.feitoEm) add(e.feitoEm, { id: 'saude-etapa|' + e.id, area: 'vigor', xp: 60, rec: 15 });
    if (m.concluidaEm) add(m.concluidaEm, { id: 'saude-missao|' + m.id, area: 'vigor', xp: 150, rec: 40, bau: true });
  }
  for (const c of consultas.filter((x) => !x.excluido && x.feita)) add(c.data, { id: 'consulta|' + c.id, area: 'vigor', xp: 50, rec: 30 });
  for (const e of exames.filter((x) => !x.excluido && !x._bloq && x.status === 'feito')) add(e.data, { id: 'exame|' + e.id, area: 'vigor', xp: 50, rec: 30 });
  // peso: 1 registro por semana (domingo a sábado) vale +20 XP
  const sem = new Set(); for (const p of pesos.filter((x) => !x.excluido).sort((a, b) => a.data.localeCompare(b.data))) { const s = inicioSemana(p.data); if (sem.has(s)) continue; sem.add(s); add(p.data, { id: 'peso|' + s, area: 'vigor', xp: 20, rec: 5 }); }
  // medida do mês: baú (uma por mês)
  const meses = new Set(); for (const md of medidas.filter((x) => !x.excluido).sort((a, b) => a.data.localeCompare(b.data))) { const k = md.data.slice(0, 7); if (meses.has(k)) continue; meses.add(k); add(md.data, { id: 'medida|' + k, area: 'vigor', xp: 30, rec: 10, bau: true }); }
  // foto do mês: +XP (uma por mês; só a data é lida)
  const mf = new Set(); for (const f of fotos.filter((x) => !x.excluido && x.data).sort((a, b) => a.data.localeCompare(b.data))) { if (mf.has(f.mes)) continue; mf.add(f.mes); add(f.data, { id: 'foto|' + f.mes, area: 'vigor', xp: 20, rec: 5 }); }
  return r;
}
// semanas seguidas com peso registrado (para o troféu "Corpo de batedor")
export function semanasPeso(pesos, hoje = hojeStr()) {
  const S = new Set(pesos.filter((p) => !p.excluido).map((p) => inicioSemana(p.data)));
  let best = 0, run = 0; const ini = [...S].sort()[0]; if (!ini) return 0;
  for (let s = ini; s <= inicioSemana(hoje); s = somaDias(s, 7)) { run = S.has(s) ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}
