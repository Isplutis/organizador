// Contas do Treino com os números do Galaxy Watch (natação e futebol). Só contas puras, testadas em regras.mjs.
import { lerValor, lerTempo } from './relogio-servico.js';
import { somaDias, inicioSemana } from './rotina-servico.js';

// [campo, nome, 'n' número | 'r' ritmo m:ss, mínimo, máximo]
export const CAMPOS = {
  natacao: [['dist', 'Distância (m)', 'n', 10, 20000], ['piscina', 'Piscina (m)', 'n', 10, 100], ['ritmo', 'Ritmo médio (por 100 m)', 'r', 40, 600], ['swolf', 'SWOLF médio', 'n', 10, 200], ['bracadas', 'Braçadas (total)', 'n', 1, 20000]],
  futebol: [['km', 'Distância (km)', 'n', 0.1, 30]]
};
const CORACAO = [['fcm', 'FC média (bpm)', 'n', 40, 230], ['fcx', 'FC máxima (bpm)', 'n', 40, 230], ['cal', 'Calorias (kcal)', 'n', 1, 5000]];
export const camposDe = (tipo) => (CAMPOS[tipo] ? [...CAMPOS[tipo], ...CORACAO] : []);
export const ESTILOS = [['crawl', 'Crawl', '#4AA8F0'], ['costas', 'Costas', '#A99BF2'], ['peito', 'Peito', '#5CC46A'], ['borb', 'Borboleta', '#F0803C']];

export const mmss = (s) => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
// 2:05 · 2'05" · 125 → segundos (lerTempo lê "a:b" como a × 60 + b, que serve igual para min:seg)
export const lerRitmo = (txt) => lerTempo(String(txt ?? '').replace(/['’′]/, ':').replace(/["”″]/, ''));

// textos do formulário → { minutos, rel: números do relógio, erros }
export function conferirTreino(tipo, txt) {
  const rel = {}, erros = {}, minutos = lerTempo(txt.minutos);
  if (!(minutos >= 1 && minutos <= 600)) erros.minutos = 'Use 45, 0:45 ou 1h05';
  for (const [c, , u, a, b] of camposDe(tipo)) {
    const q = (u === 'r' ? lerRitmo : lerValor)(txt[c]); if (q == null) continue;
    if (q >= a && q <= b) rel[c] = q; else erros[c] = u === 'r' ? 'Use 2:05' : `De ${a.toLocaleString('pt-BR')} a ${b.toLocaleString('pt-BR')}`;
  }
  if (rel.fcm > rel.fcx) erros.fcx = 'Menor que a média';
  if (tipo === 'natacao') {
    const est = {}; let soma = 0;
    for (const [k] of ESTILOS) {
      const m = lerValor(txt[k + 'M']), s = lerValor(txt[k + 'S']);
      if (m != null && !(m > 0 && m <= 20000)) erros[k + 'M'] = 'Metros inválidos';
      if (s != null && !(s >= 10 && s <= 200)) erros[k + 'S'] = 'De 10 a 200'; else if (s != null && m == null) erros[k + 'M'] = 'Faltam os metros';
      if (m > 0) { est[k] = s == null ? { m } : { m, s }; soma += m; }
    }
    if (soma) rel.est = est;
    if (soma && rel.dist == null && !erros.dist) erros.dist = 'Informe o total';
    else if (soma > rel.dist) erros.dist = `Os estilos somam ${soma.toLocaleString('pt-BR')} m`;
  }
  return { minutos, rel, erros };
}

// sem o ritmo do relógio, estima pelo tempo total (conta também as pausas)
export const ritmoDe = (t) => t.rel?.ritmo ?? (t.rel?.dist ? t.minutos * 60 / t.rel.dist * 100 : null);
export const voltasDe = (t) => (t.rel?.dist && t.rel?.piscina ? Math.round(t.rel.dist / t.rel.piscina) : null);

export function recordes(nat) {
  const r = [], melhor = (k, n, L, v, menor) => { let m = null; for (const t of L) { const x = v(t); if (x != null && (m == null || (menor ? x < m.v : x > m.v))) m = { k, n, v: x, data: t.data }; } if (m) r.push(m); };
  const L = [...nat].sort((a, b) => a.data.localeCompare(b.data)), longas = L.filter((t) => t.rel?.dist >= 200);
  melhor('dist', 'Maior distância', L, (t) => t.rel?.dist);
  melhor('ritmo', 'Melhor ritmo', longas, (t) => t.rel.ritmo, true);
  melhor('swolf', 'Menor SWOLF', longas, (t) => t.rel.swolf, true);
  melhor('voltas', 'Mais voltas', L, voltasDe);
  melhor('min', 'Mais tempo', L, (t) => t.minutos);
  const mes = {}; for (const t of L) if (t.rel?.dist) mes[t.data.slice(0, 7)] = (mes[t.data.slice(0, 7)] || 0) + t.rel.dist;
  melhor('mes', 'Maior mês', Object.entries(mes).map(([m, v]) => ({ data: m, v })), (t) => t.v);
  return r;
}
export function porEstilo(nat) {
  const total = nat.reduce((a, t) => a + (t.rel?.dist || 0), 0);
  return ESTILOS.map(([k, n, cor]) => {
    const L = nat.filter((t) => t.rel?.est?.[k]).sort((a, b) => a.data.localeCompare(b.data)).map((t) => t.rel.est[k]), c = L.filter((e) => e.s != null), m = L.reduce((a, e) => a + e.m, 0);
    const med = (l) => l.reduce((a, e) => a + e.s * e.m, 0) / l.reduce((a, e) => a + e.m, 0), meio = Math.floor(c.length / 2);
    return { k, n, cor, m, pct: total ? m / total * 100 : 0, swolf: c.length ? med(c) : null, dif: meio >= 2 ? med(c.slice(meio)) - med(c.slice(0, meio)) : null };
  }).filter((e) => e.m);
}
// semanas (dom a sáb) com quantas natações, e quantas seguidas bateram a meta; a atual só soma quando já bateu
export function constancia(nat, hoje, meta, n = 12) {
  const c = {}; for (const t of nat) { const s = inicioSemana(t.data); c[s] = (c[s] || 0) + 1; }
  const ini = inicioSemana(hoje); let seq = c[ini] >= meta ? 1 : 0;
  for (let s = somaDias(ini, -7); c[s] >= meta; s = somaDias(s, -7)) seq++;
  return { seq, semanas: Array.from({ length: n }, (_, i) => { const s = somaDias(ini, -7 * (n - 1 - i)); return { s, n: c[s] || 0 }; }) };
}
