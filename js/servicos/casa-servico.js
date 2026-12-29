// Casa: tarefas domésticas. Fixas (diária/semanal em dias da semana) ou por intervalo (mensal, bimestral, semestral, a cada N dias,
// contando da última vez feita). Marcações ficam em "marcacoes" com atividadeId 'casa:<id>' (contam no % da Rotina) e "quem" fez.
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, agora, vivo } from '../db.js';
import { hojeStr, somaDias, difDias } from './rotina-servico.js';

const SEMENTE = '2026-12-01T00:00:00.000Z';
export const FREQS = [{ k: 'diaria', n: 'Diária' }, { k: 'semanal', n: 'Semanal' }, { k: 'mensal', n: 'Mensal', d: 30 }, { k: 'bimestral', n: 'Bimestral', d: 60 }, { k: 'semestral', n: 'Semestral', d: 182 }, { k: 'cada', n: 'A cada N dias' }];
export const intervalo = (t) => (t.freq === 'cada' ? Math.max(1, +t.cada || 1) : FREQS.find((f) => f.k === t.freq)?.d || 0);
export const ehFixa = (t) => t.freq === 'diaria' || t.freq === 'semanal';
export const ICDIA = ['💗', '🚿', '🍳', '🛋️', '🧺', '🪴', '🧹'];

export async function lerCfg() { const c = await db.meta.get('casaCfg'); return { pessoas: [], ...(c || {}) }; }
// períodos em que ela esteve fora: [{ de, ate (o dia da volta, não conta) | null }]. Antes da v2.47.0 só existia "desde".
export const periodosFora = (cfg) => cfg?.fora?.periodos || (cfg?.fora?.on ? [{ de: cfg.fora.desde || '', ate: null }] : []);
const foraEm = (periodos, s) => periodos.find((p) => p.de <= s && (!p.ate || s < p.ate)) || null;
// semana do mestrado (v2.62.0): ela viaja no domingo à tarde e volta na sexta à tarde. Ligado, de segunda a quinta ela não está.
export const semEla = (periodos, s) => !!foraEm(periodos || [], s) && [1, 2, 3, 4].includes(new Date(s + 'T12:00').getDay());
export const ligacaoEm = (periodos, s) => semEla(periodos, s) && new Date(s + 'T12:00').getDay() !== 3; // na quarta tem futebol
export const metaMassagem = (vezes, periodos, s) => (foraEm(periodos || [], s) ? Math.min(vezes, 2) : vezes);
// quarta sem ela: ninguém está em casa às 20:00, então ele sai para o futebol às 19:50 e a Lua recebe antes, às 19:45
export const HORA_QUARTA = { lua: { '20:00': '19:45' }, 'r27-sairfut': { '19:35': '19:50' } };
export const horaSemEla = (k, h, periodos, s) => (HORA_QUARTA[k]?.[h] && semEla(periodos, s) && new Date(s + 'T12:00').getDay() === 3 ? HORA_QUARTA[k][h] : h);
export async function mudarFora(on, hoje = hojeStr()) {
  const c = await lerCfg();
  const periodos = periodosFora(c).map((p) => (p.ate ? p : { ...p, ate: hoje })).filter((p) => !p.ate || p.de < p.ate);
  if (on) periodos.push({ de: hoje, ate: null });
  await salvarCfg({ ...c, fora: { on, desde: on ? (c.fora?.on ? c.fora.desde : hoje) : c.fora?.desde, periodos } });
}
export async function salvarCfg(c) { await db.meta.put({ ...JSON.parse(JSON.stringify(c)), chave: 'casaCfg', atualizadoEm: agora() }); }

// datas em que cada tarefa foi feita (a partir das marcações)
export function feitasPor(marcacoes) {
  const m = {};
  for (const x of marcacoes) if (x.atividadeId?.startsWith('casa:') && (x.valor === 'f' || x.valor === 'o')) (m[x.atividadeId.slice(5)] ||= []).push(x);
  for (const k in m) m[k].sort((a, b) => a.data.localeCompare(b.data));
  return m;
}
// próxima data devida de uma tarefa por intervalo, considerando feitas antes de "s"
export function vencimento(t, feitas, s = hojeStr()) {
  const ant = (feitas || []).filter((x) => x.data < s);
  return ant.length ? somaDias(ant[ant.length - 1].data, intervalo(t)) : (t.inicio || t.desde);
}
const ativa = (t, s) => !t.excluido && (t.desde || '') <= s && (!t.pausadaEm || s < t.pausadaEm) && !t.pausas?.some((p) => p.de <= s && s < p.ate);
export const pausar = (id, hoje = hojeStr()) => db.casaTarefas.update(id, { pausadaEm: hoje, atualizadoEm: agora() });
export const ativar = (t, hoje = hojeStr()) => db.casaTarefas.update(t.id, { pausadaEm: null, pausas: [...(t.pausas || []), { de: t.pausadaEm, ate: hoje }], atualizadoEm: agora() }); // os dias parados não viram falha
// atividade "virtual" usada no To-Do / cálculo da Rotina
const cacheA = new Map();
export function atividadeDe(t, pessoas) {
  const nomes = (t.pessoas || []).map((id) => pessoas.find((p) => p.id === id)?.nome).filter(Boolean);
  const k = t.id + t.atualizadoEm + nomes.join() + !!t.noRadio;
  if (!cacheA.has(k)) cacheA.set(k, { id: 'casa:' + t.id, nome: t.nome, casa: true, avisos: t.avisos, chamado: !!t.noRadio, ic: t.ic || '🏠', tipo: 'casa', modoHora: 'as', outraPessoa: nomes.length === 1 ? nomes[0] : nomes.length ? 'Outra pessoa' : '' });
  return cacheA.get(k);
}
// ocorrências de um dia: fixas no dia da semana; por intervalo no dia devido, hoje se atrasada, ou no dia em que foi feita
export function ocorrencias(tarefas, pessoas, feitas, s, hoje = hojeStr(), soRotina = false) {
  const dow = new Date(s + 'T12:00').getDay(), r = [];
  for (const t0 of tarefas) {
    if (!ativa(t0, s)) continue;
    const t = t0.periodos ? naData(t0, s) : t0;
    if (!t || (soRotina && t.rotina === false)) continue;
    let entra = false, atrasada = 0;
    if (t.freq === 'diaria') entra = !(t.dias?.length) || t.dias.includes(dow);
    else if (t.freq === 'semanal') entra = (t.dias || []).includes(dow);
    else {
      const f = feitas[t.id] || [], v = vencimento(t, f, s);
      if (s === v || f.some((x) => x.data === s)) entra = true;
      else if (s === hoje && v < hoje) { entra = true; atrasada = difDias(hoje, v); }
    }
    if (entra) { const h = t.hora || ''; r.push({ a: atividadeDe(t, pessoas), t, hora: h, id: `${s}|casa:${t.id}|${h}`, atrasada }); }
  }
  return r;
}

// Lista inicial (inspirada no quadro "Organização do lar"); ids fixos para não duplicar entre aparelhos
const SEMANA = {
  1: ['Limpar banheiro', 'Espelho do banheiro', 'Box do banheiro', 'Desinfetar vasos', 'Limpar armários do banheiro', 'Trocar toalhas'],
  2: ['Fogão e forno', 'Armários da cozinha', 'Chão da cozinha', 'Geladeira', 'Pia', 'Janela da cozinha'],
  3: ['TV', 'Organização geral da sala', 'Sofá', 'Estantes', 'Decoração'],
  4: ['Separar roupas', 'Lavar roupas', 'Estender roupas', 'Secar lençóis', 'Dobrar roupas'],
  5: ['Limpar cortinas', 'Limpar tapetes', 'Limpar espaço pet', 'Regar plantas', 'Trocar toalhas', 'Lavar lixo'],
  6: ['Limpar aspirador', 'Passar roupa', 'Organizar enxoval', 'Chão do banheiro', 'Chão da sala', 'Chão da cozinha'],
  0: ['Organizar guarda-roupa', 'Organizar sapatos', 'Juntar roupas', 'Lavar comedouros da Lua', 'Recolher lixo']
};
const DIARIAS = [['Aspirar a casa', '🧹'], ['Lavar louças', '🍽️'], ['Recolher lixo', '🗑️'], ['Higienizar piso', '🧽'], ['Juntar roupas sujas', '🧺'], ['Juntar brinquedos da Lua', '🧸'], ['Limpar espaço pet', '🐾']];
const INTERVALOS = {
  mensal: [['Lavar geladeira', '🧊'], ['Lavar tapetes', '🧶'], ['Lavar cortinas', '🪟'], ['Lavar cobertores', '🛏️'], ['Lavar janelas e portas', '🚪'], ['Limpar ar-condicionado', '❄️'], ['Limpar atrás dos móveis', '🛋️'], ['Lavar máquina e forno', '🫧']],
  bimestral: [['Lavar garagem', '🚗'], ['Roupas no sol', '☀️'], ['Limpar micro-ondas', '📟'], ['Limpar exaustor', '💨'], ['Organizar armários', '🗄️'], ['Filtro da máquina de lavar', '🧺']],
  semestral: [['Doar roupas', '👕'], ['Tirar remédios vencidos', '💊'], ['Doar brinquedos', '🧸'], ['Devolver emprestados', '📦'], ['Organizar documentos', '📁'], ['Limpar lustres', '💡']]
};
export async function garantirCasa() {
  if (await db.meta.get('casaSemente') || await db.meta.get('casa1512')) return; // v2.31.0: a semente antiga não volta
  const hoje = hojeStr(), lista = [];
  let o = 0;
  for (const [dow, nomes] of Object.entries(SEMANA)) nomes.forEach((n, i) => lista.push({ id: `cs-s${dow}-${i}`, nome: n, ic: ICDIA[dow], freq: 'semanal', dias: [+dow], ordem: o++ }));
  DIARIAS.forEach(([n, ic], i) => lista.push({ id: `cs-d-${i}`, nome: n, ic, freq: 'diaria', dias: [], ordem: o++ }));
  for (const [freq, itens] of Object.entries(INTERVALOS)) {
    const d = FREQS.find((f) => f.k === freq).d;
    // espalha a 1ª vez ao longo do intervalo para não vencer tudo no mesmo dia
    itens.forEach(([n, ic], i) => lista.push({ id: `cs-${freq[0]}-${i}`, nome: n, ic, freq, inicio: somaDias(hoje, Math.round((i + 1) * d / (itens.length + 1))), dias: [], ordem: o++ }));
  }
  for (const t of lista) if (!(await db.casaTarefas.get(t.id))) await db.casaTarefas.put({ pessoas: [], rotina: true, hora: '', desde: hoje, ...t, atualizadoEm: SEMENTE, excluido: false });
  await db.meta.put({ chave: 'casaSemente', valor: true, atualizadoEm: SEMENTE });
}

// v2.31.0 (Casa = Manutenção do Refúgio): quem faz é 'eu' | 'lavinia' | 'nos'. Com "Lavinia fora" ligado, as tarefas marcadas
// como `fora` entram na Rotina e as manutenções dela passam para quem estiver em `quemFora`. Desligado, tudo volta.
export const QUEM = { eu: 'Você', lavinia: 'Lavinia', nos: 'Nós dois' };
export const foraLigado = (cfg) => !!cfg?.fora?.on;
export const quemEfetivo = (t, cfg) => (foraLigado(cfg) && t.quemFora ? t.quemFora : t.quem || 'eu');
export const paraRotina = (tarefas, cfg) => { const periodos = periodosFora(cfg); return tarefas.filter((t) => !t.excluido).map((t) => ({ ...t, periodos })); };
// como a tarefa vale naquele dia: as "fora" só existem com a Lavinia fora; as dela passam para quem estiver em quemFora
function naData(t, s) {
  const p = foraEm(t.periodos, s), quem = p && t.quemFora ? t.quemFora : t.quem || 'eu';
  if (t.fora && !p) return null;
  return quem === 'lavinia' ? { ...t, rotina: false, noRadio: false } : t;
}
// dados da Casa para o cálculo da Rotina (usar dentro de setup)
export function casaVivo() {
  const t = vivo(() => db.casaTarefas.toArray(), []), c = vivo(() => lerCfg(), { pessoas: [] });
  return computed(() => ({ tarefas: paraRotina(t.value, c.value), periodos: periodosFora(c.value), pessoas: c.value.pessoas || [] }));
}
// próximas manutenções (para a Casa e o Rádio › Próximos)
export function proximas(tarefas, cfg, marcacoes, hoje = hojeStr()) {
  const feitas = feitasPor(marcacoes);
  return tarefas.filter((t) => !t.excluido && !t.pausadaEm && (!t.fora || foraLigado(cfg))).map((t) => {
    const f = feitas[t.id] || [], ult = f.length ? f[f.length - 1].data : null;
    let prox = null;
    if (ehFixa(t)) { const ds = t.freq === 'diaria' ? (t.dias?.length ? t.dias : [0, 1, 2, 3, 4, 5, 6]) : t.dias || []; for (let i = 0; i < 8 && !prox; i++) { const s = somaDias(hoje, i); if (ds.includes(new Date(s + 'T12:00').getDay()) && !f.some((x) => x.data === s)) prox = s; } }
    else prox = vencimento(t, f, somaDias(hoje, 1));
    return { t, quem: quemEfetivo(t, cfg), ult, prox, atrasada: prox && prox < hoje };
  }).sort((a, b) => (a.prox || '9').localeCompare(b.prox || '9'));
}

// Cômodos: agrupam a tela Hoje. Tarefas sem cômodo definido são classificadas pelo nome.
