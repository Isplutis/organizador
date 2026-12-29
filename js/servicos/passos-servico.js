// Rotina › Dia (v2.40.0): o passo a passo do dia. Puro (sem banco), para poder testar em testes/regras.mjs.
export const minutos = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
const min = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
export const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const durTxt = (m) => (m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''));

// ---------- checklist por atividade: avisos = { 'HH:MM' ou '' (sem horário): { i: [itens] } }. Só conclui com tudo marcado ----------
// o texto de lembrete da v2.40.0 ({ t }) vira o primeiro item
export const itensDe = (a) => a?.i ?? (a?.t ? [a.t] : []);
export const chaveItens = ({ tabela, id, hora }) => `${tabela}:${id || ''}|${hora || ''}`;
// l: itens que a Lavinia pode fazer · a: { item: ação } (abre o Trabalho ou soma num contador). Os do Trabalho saem em dia sem trabalho
export const DO_TRABALHO_IT = ['missoes', 'manha', 'cafe', 'noite'];
export function avisoDe(avisos, hora, util = true) {
  const v = avisos?.[hora || ''], i = itensDe(v).filter((t) => util || !DO_TRABALHO_IT.includes(v.a?.[t]));
  return i.length ? { i, ...(v.l?.length ? { l: v.l } : {}), ...(v.a ? { a: v.a } : {}) } : null;
}
// passeios do dia em cada horário da Rotina: primeiro o horário escolhido (slot), depois o livre mais perto da hora em que saiu
export function passeiosNosHorarios(hs, ps) {
  const r = hs.map(() => null), resto = [];
  for (const p of ps) { const i = hs.indexOf(p.slot); if (i >= 0 && !r[i]) r[i] = p; else resto.push(p); }
  for (const p of resto) {
    const livres = hs.map((h, i) => [Math.abs(min(h) - min(p.inicio || '00:00')), i]).filter(([, i]) => !r[i]).sort((a, b) => a[0] - b[0]);
    if (livres.length) r[livres[0][1]] = p;
  }
  return r;
}
// mudou só um horário: o lembrete acompanha o horário novo
export function rechavear(avisos, antes, depois) {
  if (!avisos) return avisos;
  const saiu = antes.filter((h) => !depois.includes(h)), entrou = depois.filter((h) => !antes.includes(h));
  if (saiu.length !== 1 || entrou.length !== 1 || !avisos[saiu[0]]) return avisos;
  const { [saiu[0]]: a, ...resto } = avisos; return { ...resto, [entrou[0]]: a };
}

// ---------- nomes e durações ----------
// uma atividade com vários horários (Refeições, Trabalho) ganha o nome de cada momento
export function nomeDe(a, hora) {
  const h = hora || '';
  if (a.id === 'r27-cafe' && h) return h < '10:30' ? 'Café da manhã' : h < '15:00' ? 'Almoço' : h < '18:00' ? 'Café da tarde' : 'Jantar';
  if (a.id === 'r27-abrir' && h) return h < '18:00' ? 'Trabalho' : 'Check-in e planejar amanhã'; // 19:30: rotina antiga
  return a.nome;
}
const DUR = { 'r27-acordar': 5, 'r27-duo': 10, 'r27-ronda': 5, 'r27-gastos': 5, 'r27-futebol': 90, 'r27-luzes': 15, 'r27-escritorio': 20, 'r27-agua': 5, 'r27-prioridades': 5, 'r27-pia': 10, 'r27-sairfut': 25, 'r27-ler': 25, 'r27-mapa': 20, 'r27-financas': 20, 'r27-revisao': 10, 'lua-passeio': 30 };
export function duracao(a, hora) {
  if (+a.duracao) return +a.duracao;
  if (a.id === 'r27-pos') return hora === '07:05' ? 55 : hora === '06:30' ? 30 : 50;
  if (a.id === 'r27-cafe') return hora < '15:00' ? 30 : hora < '18:00' ? 15 : hora < '21:00' ? 20 : 30;
  if (a.id === 'r27-abrir') return hora < '16:00' ? 180 : hora < '18:00' ? 90 : 15;
  if (a.id === 'lua-passeio' && hora === '16:45') return 15;
  return DUR[a.id] || 30;
}

// base: [{ k, id, hora, dur, ... }] com horário → passos ordenados com ini/fim em minutos
export function montarPassos(base, { util = false } = {}) {
  const L = base.map((p) => ({ ...p, ini: min(p.hora), fim: min(p.hora) + p.dur })).sort((a, b) => a.ini - b.ini || a.fim - b.fim);
  const manha = L.find((p) => p.id === 'r27-abrir' && p.hora < '12:00'), tardes = L.filter((p) => p.id === 'r27-abrir' && p.hora >= '12:00'), noite = tardes[0];
  if (manha && tardes.length < 2) manha.fim = noite ? noite.ini : 18 * 60 + 30;
  const fog = L.find((p) => p.id === 'r27-fogueira'), luz = L.find((p) => p.id === 'r27-pia') || L.find((p) => p.id === 'r27-luzes');
  if (fog) fog.fim = luz && luz.ini > fog.ini ? luz.ini : fog.ini + 60;
  // bloco livre: o maior intervalo da manhã antes do trabalho (dias úteis)
  if (util && manha) {
    let fim = 6 * 60, livre = null;
    for (const p of L) { if (p.ini > manha.ini) break; if (p.ini - fim >= 30 && (!livre || p.ini - fim > livre.fim - livre.ini)) livre = { ini: fim, fim: p.ini }; fim = Math.max(fim, p.fim); }
    if (livre) L.push({ k: 'livre', id: 'livre', livre: true, nome: 'Bloco livre', ...livre, hora: hhmm(livre.ini) });
  }
  return L.sort((a, b) => a.ini - b.ini || a.fim - b.fim);
}
// passo de agora: o que começou por último e ainda está aberto; sem nenhum, o trabalho em andamento
export function passoAgora(passos, m) {
  const no = passos.filter((p) => p.ini <= m && m < p.fim);
  const p = no.filter((x) => !x.pronto).sort((a, b) => b.ini - a.ini || a.fim - b.fim)[0];
  if (p) return p;
  const t = no.find((x) => x.id === 'r27-abrir'); return t ? { ...t, andamento: true } : null;
}
export const proximoPasso = (passos, m) => passos.find((p) => p.ini > m && !p.pronto) || null;
