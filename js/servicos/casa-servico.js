// Casa: tarefas domésticas. Fixas (diária/semanal em dias da semana) ou por intervalo (mensal, bimestral, semestral, a cada N dias,
// contando da última vez feita). Marcações ficam em "marcacoes" com atividadeId 'casa:<id>' (contam no % da Rotina) e "quem" fez.
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, uid, agora, vivo } from '../db.js';
import { hojeStr, somaDias, difDias } from './rotina-servico.js';

const SEMENTE = '2026-12-01T00:00:00.000Z';
export const FREQS = [{ k: 'diaria', n: 'Diária' }, { k: 'semanal', n: 'Semanal' }, { k: 'mensal', n: 'Mensal', d: 30 }, { k: 'bimestral', n: 'Bimestral', d: 60 }, { k: 'semestral', n: 'Semestral', d: 182 }, { k: 'cada', n: 'A cada N dias' }];
export const intervalo = (t) => (t.freq === 'cada' ? Math.max(1, +t.cada || 1) : FREQS.find((f) => f.k === t.freq)?.d || 0);
export const ehFixa = (t) => t.freq === 'diaria' || t.freq === 'semanal';
export const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const ICDIA = ['💗', '🚿', '🍳', '🛋️', '🧺', '🪴', '🧹'];

export async function lerCfg() { const c = await db.meta.get('casaCfg'); return { pessoas: [], ...(c || {}) }; }
export async function salvarCfg(c) { await db.meta.put({ ...JSON.parse(JSON.stringify(c)), chave: 'casaCfg', atualizadoEm: agora() }); }
export async function salvarTarefa(t) {
  const v = JSON.parse(JSON.stringify(t)), id = v.id || uid();
  await db.casaTarefas.put({ desde: hojeStr(), pessoas: [], dias: [], rotina: true, hora: '', ...v, id, nome: (v.nome || '').trim(), atualizadoEm: agora(), excluido: false });
  return id;
}
export const excluirTarefa = (id) => db.casaTarefas.update(id, { excluido: true, atualizadoEm: agora() });
export const pausarTarefa = (t, pausar) => db.casaTarefas.update(t.id, { pausadaEm: pausar ? hojeStr() : null, atualizadoEm: agora() });
export async function salvarNota(n) { const v = JSON.parse(JSON.stringify(n)); await db.casaNotas.put({ criadoEm: agora(), ...v, id: v.id || uid(), texto: (v.texto || '').trim(), atualizadoEm: agora(), excluido: false }); }
export const excluirNota = (id) => db.casaNotas.update(id, { excluido: true, atualizadoEm: agora() });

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
const ativa = (t, s) => !t.excluido && (t.desde || '') <= s && (!t.pausadaEm || s < t.pausadaEm);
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
  for (const t of tarefas) {
    if (!ativa(t, s) || (soRotina && t.rotina === false)) continue;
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
export function paraRotina(tarefas, cfg) {
  const ligado = foraLigado(cfg), uteis = cfg?.fora?.modo !== 'todos';
  return tarefas.filter((t) => !t.excluido && (!t.fora || ligado)).map((t) => {
    const minha = quemEfetivo(t, cfg) !== 'lavinia';
    let dias = t.dias || [];
    if (t.fora && uteis && (t.freq === 'diaria' || t.freq === 'semanal')) { dias = (dias.length ? dias : [1, 2, 3, 4, 5]).filter((d) => d >= 1 && d <= 5); if (!dias.length) return null; }
    return { ...t, dias, rotina: minha && t.rotina !== false, noRadio: minha && !!t.noRadio };
  }).filter(Boolean);
}
// dados da Casa para o cálculo da Rotina (usar dentro de setup)
export function casaVivo() {
  const t = vivo(() => db.casaTarefas.toArray(), []), c = vivo(() => lerCfg(), { pessoas: [] });
  return computed(() => ({ tarefas: paraRotina(t.value, c.value), pessoas: c.value.pessoas || [] }));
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
export const COMODOS = [
  { k: 'banheiro', n: 'Banheiro', ic: '🚿' }, { k: 'cozinha', n: 'Cozinha', ic: '🍳' }, { k: 'sala', n: 'Sala', ic: '🛋️' },
  { k: 'quarto', n: 'Quarto', ic: '🛏️' }, { k: 'lavanderia', n: 'Lavanderia', ic: '🧺' }, { k: 'pet', n: 'Lua / Pet', ic: '🐾' }, { k: 'geral', n: 'Casa toda', ic: '🏠' }
];
const REGRAS = [
  ['pet', /\bpet\b|\blua\b|comedouro/i], ['banheiro', /banheiro|box|vaso|toalha/i], ['quarto', /guarda-roupa|sapato|\bcama\b|quarto/i], ['lavanderia', /roupa|lençol|lencol|passar|enxoval|máquina de lavar|cobertor/i],
  ['cozinha', /cozinha|fogão|fogao|forno|geladeira|pia|louça|louca|micro|exaustor|armários da cozinha/i],
  ['sala', /sala|tv|sofá|sofa|estante|decora|cortina|tapete/i], ['quarto', /guarda-roupa|sapato|cama|quarto/i]
];
export const comodoDe = (t) => t.comodo || REGRAS.find(([, r]) => r.test(t.nome))?.[0] || 'geral';
