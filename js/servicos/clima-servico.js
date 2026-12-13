// Clima · "Céu do Vale" (v2.10.0, pedido de 13/12/2026). Com lore, sem XP (decisão dele).
// Previsão: Open-Meteo (grátis, sem chave). Local: GPS do celular; nome da cidade pelo OpenStreetMap (Nominatim).
// O local fica neste aparelho (localStorage), não sincroniza.
import { metaPasseio } from './lua-servico.js';
import { versaoEm, somaDias } from './rotina-servico.js';
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* cheio */ } };
export const CHUVA_PCT = 50; // a partir daqui a hora conta como "vai chover"

// Códigos do tempo (WMO) → texto, ícone e nome no jogo
export function tempo(code) {
  const c = +code;
  if (c === 0) return { t: 'Céu limpo', i: '☀️', jn: 'Sol limpo sobre o Vale' };
  if (c <= 2) return { t: 'Poucas nuvens', i: '🌤️', jn: 'Nuvens de cinza esparsas' };
  if (c === 3) return { t: 'Nublado', i: '☁️', jn: 'Teto de cinzas' };
  if (c === 45 || c === 48) return { t: 'Neblina', i: '🌫️', jn: 'Neblina baixa (não é a Névoa)' };
  if (c >= 51 && c <= 57) return { t: 'Garoa', i: '🌦️', jn: 'Garoa de cinzas' };
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return { t: c >= 65 || c === 82 ? 'Chuva forte' : 'Chuva', i: '🌧️', jn: c >= 65 || c === 82 ? 'Chuva ácida pesada' : 'Chuva ácida no Vale', chuva: true };
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { t: 'Neve', i: '❄️', jn: 'Neve sobre as ruínas', neve: true };
  if (c >= 95) return { t: 'Tempestade', i: '⛈️', jn: 'Tempestade elétrica', chuva: true };
  return { t: '—', i: '🌡️', jn: 'Céu incerto' };
}

// ---------- local ----------
export const localSalvo = () => ler('climaLocal'); // { lat, lng, nome, em }
export function pedirGPS() {
  return new Promise((ok, erro) => {
    if (!navigator.geolocation) return erro(new Error('Este aparelho não informa a localização'));
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: +p.coords.latitude.toFixed(3), lng: +p.coords.longitude.toFixed(3) }), (e) => erro(new Error(e.code === 1 ? 'Permissão de localização negada' : 'Não consegui a localização agora')), { timeout: 15000, maximumAge: 30 * 60e3 });
  });
}
async function nomeDe(lat, lng) {
  try { const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&accept-language=pt-BR&lat=${lat}&lon=${lng}`); const j = await r.json(); const a = j.address || {}; return a.city || a.town || a.village || a.municipality || a.county || ''; } catch { return ''; }
}
// usa o GPS; se mudou de cidade (mais de ~5 km), atualiza o nome
export async function atualizarLocal() {
  const p = await pedirGPS(), ant = localSalvo();
  const longe = !ant || Math.abs(ant.lat - p.lat) + Math.abs(ant.lng - p.lng) > 0.05;
  const loc = { ...p, nome: longe ? (await nomeDe(p.lat, p.lng)) || ant?.nome || 'Aqui' : ant.nome, em: Date.now() };
  gravar('climaLocal', loc); return loc;
}
// busca por nome (quando o GPS é negado, e para o destino das viagens)
export async function buscarCidade(nome) {
  const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&name=' + encodeURIComponent(nome)); const j = await r.json(); const x = j.results?.[0];
  return x ? { lat: x.latitude, lng: x.longitude, nome: x.name } : null;
}
export function usarCidade(c) { const loc = { ...c, em: Date.now(), manual: true }; gravar('climaLocal', loc); return loc; }

// ---------- previsão (cache de 30 min por local) ----------
export async function previsao(lat, lng, meu = false) {
  const k = `clima|${lat.toFixed(2)},${lng.toFixed(2)}`, c = ler(k);
  if (c && Date.now() - c.t < 30 * 60e3) return c.d;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&timezone=auto&forecast_days=16`
    + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m'
    + '&hourly=temperature_2m,precipitation_probability,weather_code'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset';
  try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); const d = await r.json(); gravar(k, { t: Date.now(), d }); if (meu) gravar('climaUltima', { t: Date.now(), d }); return d; }
  catch (e) { if (c) return c.d; throw e; }
}
// última previsão do local do celular (para as notificações, sem rede)
export const ultimaPrevisao = () => ler('climaUltima')?.d || null;

// ---------- leituras ----------
// hora 'AAAA-MM-DDTHH:00' → { temp, pct, code }
export function naHora(p, dia, hora) {
  const i = (p?.hourly?.time || []).indexOf(`${dia}T${String(hora).slice(0, 2)}:00`);
  return i < 0 ? null : { temp: Math.round(p.hourly.temperature_2m[i]), pct: p.hourly.precipitation_probability[i] ?? 0, code: p.hourly.weather_code[i] };
}
export function doDia(p, dia) {
  const i = (p?.daily?.time || []).indexOf(dia);
  return i < 0 ? null : { dia, max: Math.round(p.daily.temperature_2m_max[i]), min: Math.round(p.daily.temperature_2m_min[i]), pct: p.daily.precipitation_probability_max[i] ?? 0, code: p.daily.weather_code[i], nasce: p.daily.sunrise[i]?.slice(11), poe: p.daily.sunset[i]?.slice(11) };
}
// horas de chuva de um dia (prob ≥ CHUVA_PCT), a partir de 'desde' (HH:MM)
export const horasDeChuva = (p, dia, desde = '00:00') => (p?.hourly?.time || []).map((t, i) => ({ t, pct: p.hourly.precipitation_probability[i] ?? 0 })).filter((x) => x.t.startsWith(dia) && x.t.slice(11) >= desde.slice(0, 2) + ':00' && x.pct >= CHUVA_PCT);
// clima para a mala: pela média das máximas dos dias da viagem
export function climaDaMala(p, dias) {
  const ds = dias.map((d) => doDia(p, d)).filter(Boolean); if (!ds.length) return null;
  if (ds.some((d) => tempo(d.code).neve)) return 'neve';
  const m = ds.reduce((a, d) => a + d.max, 0) / ds.length;
  return m >= 27 ? 'calor' : m >= 16 ? 'ameno' : 'frio';
}

// ---------- avisos (Refúgio e aba Clima) ----------
// ctx: { hoje, agoraHM, luaCfg, passeiosHoje (n), atividades } · devolve [{ ico, txt, ir }]
const hh = (h) => h.slice(0, 2) + 'h' + (h.slice(3, 5) !== '00' ? h.slice(3, 5) : '');
const DSEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export function avisos(p, { hoje, agoraHM, luaCfg, passeiosHoje = 0, atividades = [] }) {
  if (!p) return [];
  const out = [];
  // Lua: passeios de hoje que ainda faltam
  if (luaCfg) {
    // passeios sem horário fixo (v2.14.0): se ainda falta passeio, olha as próximas 3 horas
    const meta = metaPasseio(luaCfg, hoje).meta, h0 = +agoraHM.slice(0, 2);
    const faltam = passeiosHoje >= meta ? [] : [1, 2, 3].map((k) => h0 + k).filter((h) => h < 24).map((h) => String(h).padStart(2, '0') + ':00');
    const molhados = faltam.map((h) => ({ h, x: naHora(p, hoje, h) })).filter((o) => o.x && o.x.pct >= CHUVA_PCT);
    if (molhados.length) { const o = molhados[0]; out.push({ ico: '🐾', txt: `Chuva provável às ${hh(o.h)} (${o.x.pct}%): passeie com a Lua antes, se der.`, ir: 'lua' }); }
  }
  // Futebol da Rotina (atividade com "futebol" no nome): previsão no horário, nos próximos 7 dias
  const fut = atividades.find((a) => !a.excluido && !a.desativadoEm && /futebol/i.test(a.nome || ''));
  if (fut) for (let i = 0; i < 7; i++) {
    const d = somaDias(hoje, i), hs = versaoEm(fut.versoes, d)?.horarios?.[new Date(d + 'T12:00').getDay()] || [];
    for (const h of hs) { if (i === 0 && h < agoraHM) continue; const x = naHora(p, d, h); if (!x) continue;
      out.push({ ico: '⚽', txt: `Futebol ${i === 0 ? 'hoje' : i === 1 ? 'amanhã' : DSEM[new Date(d + 'T12:00').getDay()]} ${hh(h)}:  ${tempo(x.code).t.toLowerCase()}, ${x.temp}°, chance de chuva ${x.pct}%${x.pct >= CHUVA_PCT ? ' — leve uma muda de roupa' : ''}.`, ir: 'rotina' }); }
    if (out.some((o) => o.ico === '⚽')) break;
  }
  return out;
}

// Viagens: previsão do destino quando a viagem começa em até 15 dias (limite da previsão). Usa a hospedagem do roteiro ou o nome do destino.
export async function previsaoViagem(v, hoje) {
  if (!v?.inicio || !v.fim || v.fim < hoje || v.inicio > somaDias(hoje, 15)) return null;
  let c = v.hospedagem && Number.isFinite(v.hospedagem.lat) ? { lat: v.hospedagem.lat, lng: v.hospedagem.lng } : null;
  if (!c && v.destino) { const k = 'climaDest|' + v.destino; c = ler(k); if (!c) { c = await buscarCidade(v.destino); if (c) gravar(k, c); } }
  return c ? previsao(c.lat, c.lng) : null;
}
