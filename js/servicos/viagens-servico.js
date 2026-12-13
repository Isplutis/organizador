// Viagens (Fase 8): países no globo (quero ir / planejada / já fui) e viagens com roteiro, mala, orçamento e SOS.
// Tabelas: vPaises (id = código do país no mapa) e vViagens. Nada aqui é cifrado: o SOS precisa abrir sem senha.
// A pausa do jogo e da Rotina continua sendo a tabela antiga `viagens` (rotinaId liga as duas).
import { db, agora, uid } from '../db.js';
import { hojeStr, somaDias, difDias } from './rotina-servico.js';

export const STATUS = { quero: { n: 'Quero ir', cor: '#E2B6C4' }, plan: { n: 'Planejada', cor: '#6FB3C8' }, fui: { n: 'Já fui', cor: '#E0A458' } };
export const MALA_PADRAO = ['Passaporte e documentos', 'Cartões e um pouco de dinheiro local', 'Seguro-viagem impresso', 'Carregador e adaptador de tomada', 'Remédios de uso contínuo', 'Roupas para o clima', 'Casaco', 'Kit de higiene', 'Óculos de sol e protetor', 'Garrafa de água'];
const vivo = (x) => !x.excluido;
// categoria dos itens padrão da mala (v2.8.0; itens antigos sem categoria são encaixados por aqui)
export const CAT_PADRAO = { 'Passaporte e documentos': 'Documentos', 'Cartões e um pouco de dinheiro local': 'Documentos', 'Seguro-viagem impresso': 'Documentos', 'Carregador e adaptador de tomada': 'Eletrônicos', 'Remédios de uso contínuo': 'Remédios', 'Roupas para o clima': 'Roupas', Casaco: 'Roupas', 'Kit de higiene': 'Higiene', 'Óculos de sol e protetor': 'Outros', 'Garrafa de água': 'Outros' };

// ---------- países ----------
export async function marcarPais(id, nome, status, extra = {}) {
  const atual = await db.vPaises.get(id);
  if (!status) { if (atual) await db.vPaises.update(id, { excluido: true, atualizadoEm: agora() }); return; }
  const desde = status === 'fui' ? (extra.desde || (atual?.status === 'fui' && !atual.excluido ? atual.desde : hojeStr())) : null;
  await db.vPaises.put({ ...(atual || {}), id, nome, status, desde, nota: extra.nota ?? atual?.nota ?? '', excluido: false, atualizadoEm: agora() });
}
// status visto no globo: "já fui" ganha; país de viagem marcada (ainda não terminada) aparece como planejada
export function mapaStatus(paises, viagens, hoje = hojeStr()) {
  const m = {};
  for (const p of paises.filter(vivo)) m[p.id] = p.status;
  for (const v of viagens.filter(vivo)) if (!v.feita && (v.fim || v.inicio || hoje) >= hoje) for (const id of v.paises || []) if (m[id] !== 'fui') m[id] = 'plan';
  return m;
}

// ---------- viagens ----------
export function novaViagem() {
  return { nome: '', destino: '', paises: [], inicio: '', fim: '', comLavinia: true, pausar: true, roteiro: {}, mala: MALA_PADRAO.map((t) => ({ t, ok: false, cat: CAT_PADRAO[t] || 'Outros' })), orcamento: { total: 0, caixinhaId: '', gastos: [] }, sos: { embaixada: '', emergencia: '', seguro: '', apolice: '', hospital: '', contatos: '', obs: '' }, notas: '' };
}
export async function salvarViagem(v) {
  const id = v.id || uid();
  const reg = JSON.parse(JSON.stringify({ ...v, id, excluido: false, atualizadoEm: agora() }));
  reg.rotinaId = await sincPausa(reg);
  await db.vViagens.put(reg);
  return { id, avisoPausa: reg._avisoPausa || '' };
}
// liga/desliga os dias de viagem na Rotina (tabela antiga `viagens`: nada conta no % e o jogo pausa)
async function sincPausa(v) {
  const ontem = somaDias(hojeStr(), -1);
  const ligado = v.rotinaId ? await db.viagens.get(v.rotinaId) : null;
  if (!v.pausar || !v.inicio || !v.fim) { if (ligado && !ligado.excluido && ligado.fim >= ontem) await db.viagens.update(ligado.id, { excluido: true, atualizadoEm: agora() }); return null; }
  if (v.fim < ontem) return ligado?.id || null; // viagem já passou: não mexe no histórico
  const inicio = ligado && ligado.inicio < ontem ? ligado.inicio : (v.inicio < ontem ? ontem : v.inicio);
  if (difDias(v.fim, inicio) > 60) { v._avisoPausa = 'A Rotina pausa no máximo 60 dias por viagem: os dias não foram marcados.'; return ligado?.id || null; }
  const outras = (await db.viagens.toArray()).filter((t) => vivo(t) && t.id !== ligado?.id && t.inicio <= v.fim && inicio <= t.fim);
  if (outras.length) { v._avisoPausa = 'Já existe outra viagem marcada na Rotina nesses dias: a pausa não foi criada.'; return ligado?.id || null; }
  const reg = { inicio, fim: v.fim, atividades: ligado?.atividades || [], atualizadoEm: agora(), excluido: false };
  if (ligado) { await db.viagens.update(ligado.id, reg); return ligado.id; }
  const nid = uid(); await db.viagens.add({ id: nid, ...reg }); return nid;
}
export async function excluirViagem(v) {
  await db.vViagens.update(v.id, { excluido: true, atualizadoEm: agora() });
  const ontem = somaDias(hojeStr(), -1);
  if (v.rotinaId) { const t = await db.viagens.get(v.rotinaId); if (t && !t.excluido && t.fim >= ontem && t.inicio >= ontem) await db.viagens.update(t.id, { excluido: true, atualizadoEm: agora() }); }
}
// Voltei: a viagem vira "feita" e os países dela viram "já fui" (data = fim da viagem)
export async function concluirViagem(v, nomes) {
  const fim = v.fim && v.fim <= hojeStr() ? v.fim : hojeStr();
  for (const id of v.paises || []) await marcarPais(id, nomes[id] || id, 'fui', { desde: fim });
  await db.vViagens.update(v.id, { feita: true, feitaEm: fim, atualizadoEm: agora() });
}
// mala pronta: guarda a data em que ficou completa (só conta se for antes da partida)
export async function marcarMala(v, i, ok) {
  const mala = JSON.parse(JSON.stringify(v.mala || [])); if (!mala[i]) return;
  mala[i].ok = ok;
  const completa = mala.length > 0 && mala.every((x) => x.ok);
  const hoje = hojeStr();
  const malaPronta = completa ? (v.malaPronta || hoje) : (v.malaPronta && v.inicio && v.inicio <= hoje ? v.malaPronta : null); // depois de partir, não desfaz
  await db.vViagens.update(v.id, { mala, malaPronta, atualizadoEm: agora() });
}
export const salvarCampo = (id, campos) => db.vViagens.update(id, { ...JSON.parse(JSON.stringify(campos)), atualizadoEm: agora() });

// dias de cada viagem (para o roteiro e o calendário)
export function diasDe(v) { const out = []; if (!v.inicio || !v.fim || v.fim < v.inicio) return out; for (let d = v.inicio, n = 0; d <= v.fim && n < 120; d = somaDias(d, 1), n++) out.push(d); return out; }
export function contagem(v, hoje = hojeStr()) {
  if (!v.inicio) return { txt: 'sem data', n: null, fase: 'sem' };
  if (v.feita || (v.fim && v.fim < hoje)) return { txt: 'feita', n: null, fase: 'feita' };
  if (v.inicio <= hoje) return { txt: 'em viagem · dia ' + (difDias(hoje, v.inicio) + 1), n: 0, fase: 'agora' };
  const n = difDias(v.inicio, hoje); return { txt: n === 1 ? 'amanhã' : 'faltam ' + n + ' dias', n, fase: 'futura' };
}
// orçamento: quanto falta por mês até a partida (o guardado vem da caixinha, se Finanças estiver aberta)
export function orcamento(v, guardado, hoje = hojeStr()) {
  const total = +v.orcamento?.total || 0, gastos = (v.orcamento?.gastos || []).reduce((a, g) => a + (+g.valor || 0), 0);
  const falta = Math.max(0, total - (guardado || 0));
  const meses = v.inicio && v.inicio > hoje ? Math.max(1, Math.ceil(difDias(v.inicio, hoje) / 30)) : 1;
  return { total, guardado: guardado ?? null, falta, porMes: falta / meses, meses, gastos, pct: total ? Math.min(100, Math.round((guardado || 0) / total * 100)) : 0 };
}

// ---------- jogo ----------
// país novo visitado: +XP de Laço e baú no dia (só países marcados como "já fui" depois do início do jogo)
// mala pronta antes da partida: +XP de Disciplina
export function bonusViagens({ paises = [], viagens = [] }, inicio = '', hoje = hojeStr()) {
  const r = {}, add = (d, it) => { if (d && d < hoje && (!inicio || d >= inicio)) (r[d] ||= []).push(it); };
  for (const p of paises.filter((x) => vivo(x) && x.status === 'fui' && x.desde)) add(p.desde, { id: 'pais|' + p.id, area: 'laco', xp: 120, rec: 30, bau: true });
  for (const v of viagens.filter((x) => vivo(x) && x.malaPronta && x.inicio && x.malaPronta <= x.inicio)) add(v.malaPronta, { id: 'mala|' + v.id, area: 'disciplina', xp: 60, rec: 15 });
  return r;
}
export const malasProntas = (viagens, depois) => viagens.filter((v) => vivo(v) && v.malaPronta && v.inicio && v.malaPronta <= v.inicio && depois(v.malaPronta)).length;
export const paisesNovos = (paises, depois) => paises.filter((p) => vivo(p) && p.status === 'fui' && depois(p.desde)).length;
// capítulo do Diário do Vale para cada país novo (texto fixo por país: o mesmo em qualquer aparelho)
const CAP = [
  (n) => `Cruzei a fronteira de ${n}. Do outro lado, ninguém tinha ouvido falar dos Ocos, e o céu parecia mais largo.`,
  (n) => `${n}: anotei o nome no mapa do Refúgio com tinta nova. A Lavinia guardou uma pedra do caminho para a estante.`,
  (n) => `Em ${n} as pessoas ainda contam histórias de antes da Queda. Voltei com a mochila mais leve e a cabeça cheia.`,
  (n) => `Chegamos a ${n} pela estrada velha. Cada placa enferrujada virou uma lembrança que o Vale não tem.`
];
export function capituloPais(p) { let h = 0; for (const c of String(p.id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return CAP[h % CAP.length](p.nome || 'um país novo'); }

// ---------- Roteiro com mapa (v2.8.0, pedido de 13/12; tudo grátis e sem chave) ----------
// v.hospedagem = { nome, lat, lng } · v.lugares = [{ id, nome, local, lat, lng, dia: 'AAAA-MM-DD' | '', ordem }] · v.modo = 'pe' | 'carro' | 'transp'
// Distância em linha reta × fator de ruas; tempo pela velocidade média do modo. É estimativa (sem trânsito).
export const MODOS = { pe: { n: 'A pé', kmh: 4.5, fator: 1.25, extra: 0 }, carro: { n: 'Carro / app', kmh: 22, fator: 1.35, extra: 3 }, transp: { n: 'Metrô / ônibus', kmh: 18, fator: 1.35, extra: 8 } };
const rad = (g) => (g * Math.PI) / 180;
export function distKm(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function trecho(a, b, modo = 'carro') {
  const m = MODOS[modo] || MODOS.carro, km = distKm(a, b) * m.fator;
  return { km: Math.round(km * 10) / 10, min: Math.max(1, Math.round((km / m.kmh) * 60 + (km > 0.3 ? m.extra : 0))) };
}
// "-22.95, -43.21" · link do Google Maps (@lat,lng · q=lat,lng · ll=lat,lng · !3dlat!4dlng)
export function lerCoord(txt) {
  const t = decodeURIComponent(String(txt || '')).trim();
  const ok = (a, b) => { const lat = +a, lng = +b; return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0) ? { lat, lng } : null; };
  const num = '(-?\\d{1,3}(?:\\.\\d+)?)';
  const pads = [new RegExp('!3d' + num + '!4d' + num), new RegExp('@' + num + ',' + num), new RegExp('[?&](?:q|ll|query|destination)=' + num + ',\\s*' + num), new RegExp('^' + num + '\\s*[,; ]\\s*' + num + '$')];
  for (const p of pads) { const m = t.match(p); if (m) return ok(m[1], m[2]); }
  return null;
}
const comCoord = (l) => l && Number.isFinite(l.lat) && Number.isFinite(l.lng);
// vizinho mais próximo a partir de 'ini' (a hospedagem, ou o primeiro lugar)
export function ordenarPerto(lugares, ini) {
  const resto = lugares.filter(comCoord), out = [];
  let atual = comCoord(ini) ? ini : resto[0];
  while (resto.length) { let k = 0; for (let i = 1; i < resto.length; i++) if (distKm(atual, resto[i]) < distKm(atual, resto[k])) k = i; atual = resto.splice(k, 1)[0]; out.push(atual); }
  return [...out, ...lugares.filter((l) => !comCoord(l))];
}
// Sugerir dias: percorre os lugares do mais perto ao mais longe (vizinho mais próximo) e divide em blocos iguais, um por dia.
// Devolve { id: { dia, ordem } }. Lugares sem coordenada vão para o último dia.
export function sugerirDias(lugares, hosp, dias) {
  if (!dias.length) return {};
  const ord = ordenarPerto(lugares, hosp), r = {}, n = Math.ceil(ord.length / dias.length) || 1;
  ord.forEach((l, i) => { r[l.id] = { dia: dias[Math.min(dias.length - 1, Math.floor(i / n))], ordem: i }; });
  return r;
}
// trechos do dia: hospedagem → lugares (na ordem) → hospedagem
export function trechosDia(lugaresDoDia, hosp, modo) {
  const pts = [...(comCoord(hosp) ? [hosp] : []), ...lugaresDoDia.filter(comCoord), ...(comCoord(hosp) ? [hosp] : [])], out = [];
  for (let i = 1; i < pts.length; i++) out.push(trecho(pts[i - 1], pts[i], modo));
  return out;
}

// ---------- Mala por categoria (v2.8.0) ----------
// item: { t, ok, cat, qtd } · itens antigos sem cat aparecem em "Outros"
export const CATS_MALA = ['Documentos', 'Roupas', 'Higiene', 'Remédios', 'Eletrônicos', 'Outros'];
export const CLIMAS = { calor: 'Calor / praia', ameno: 'Ameno', frio: 'Frio', neve: 'Neve' };
export function sugerirMala(v, clima = 'ameno') {
  const dias = Math.max(1, diasDe(v).length || 3), roupa = Math.min(dias, 7);
  const L = [
    ['Documentos', 'Documento com foto (RG ou passaporte)'], ['Documentos', 'Cartões e um pouco de dinheiro local'], ['Documentos', 'Reservas e passagens (no celular)'],
    ['Roupas', 'Blusas e camisetas', roupa], ['Roupas', 'Calcinhas / cuecas', dias + 1], ['Roupas', 'Meias', roupa], ['Roupas', 'Pijama', 1], ['Roupas', 'Calças', Math.ceil(roupa / 3)], ['Roupas', 'Tênis confortável', 1],
    ['Higiene', 'Escova e pasta de dente'], ['Higiene', 'Desodorante'], ['Higiene', 'Shampoo e condicionador'], ['Higiene', 'Protetor solar'],
    ['Remédios', 'Remédios de uso contínuo'], ['Remédios', 'Analgésico e antialérgico'],
    ['Eletrônicos', 'Carregador do celular'], ['Eletrônicos', 'Carregador portátil'], ['Eletrônicos', 'Fones de ouvido'],
    ['Outros', 'Garrafa de água'], ['Outros', 'Óculos de sol']
  ];
  if (clima === 'calor') L.push(['Roupas', 'Roupa de banho', 2], ['Roupas', 'Shorts / bermudas', Math.ceil(roupa / 2)], ['Roupas', 'Chinelo', 1], ['Outros', 'Boné ou chapéu'], ['Higiene', 'Repelente']);
  if (clima === 'ameno') L.push(['Roupas', 'Casaco leve', 1]);
  if (clima === 'frio' || clima === 'neve') L.push(['Roupas', 'Casaco quente', 1], ['Roupas', 'Blusa de frio', Math.ceil(roupa / 2)], ['Roupas', 'Segunda pele', 2], ['Roupas', 'Gorro e luvas', 1], ['Higiene', 'Hidratante e protetor labial']);
  if (clima === 'neve') L.push(['Roupas', 'Bota impermeável', 1], ['Roupas', 'Calça impermeável', 1]);
  // 076 = Brasil (código numérico do globo): fora do Brasil entram passaporte, seguro e adaptador
  if ((v.paises || []).some((p) => p !== '076')) L.push(['Documentos', 'Passaporte'], ['Documentos', 'Seguro-viagem impresso'], ['Eletrônicos', 'Adaptador de tomada']);
  const tem = new Set((v.mala || []).map((x) => norm(x.t)));
  return L.filter(([, t]) => !tem.has(norm(t))).map(([cat, t, qtd]) => ({ t, cat, qtd: qtd || 0, ok: false }));
}
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
