// Rotina › Dia (v2.40.0): o passo a passo do dia. Puro (sem banco), para poder testar em testes/regras.mjs.
const min = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
export const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const durTxt = (m) => (m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''));

// ---------- checklist por atividade: avisos = { 'HH:MM' ou '' (sem horário): { i: [itens] } }. Só conclui com tudo marcado ----------
// o texto de lembrete da v2.40.0 ({ t }) vira o primeiro item
export const itensDe = (a) => a?.i ?? (a?.t ? [a.t] : []);
export const chaveItens = ({ tabela, id, hora }) => `${tabela}:${id || ''}|${hora || ''}`;
export const avisoDe = (avisos, hora) => { const i = itensDe(avisos?.[hora || '']); return i.length ? { i } : null; };
// mudou só um horário: o lembrete acompanha o horário novo
// passeio da Lua: a linha anda para o próximo horário a cada passeio; sem horários salvos, vale ao acordar, 12h, 17h e 20h
export function horaPasseio({ feitos, meta, fds, horarios }) {
  const l = horarios?.length ? horarios : [fds ? '07:05' : '06:05', '12:00', '17:00', '20:00'];
  return l[Math.max(0, Math.min(feitos, meta - 1, l.length - 1))];
}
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
  if (a.id === 'r27-cafe' && h) return h < '10:30' ? 'Café com a Lavinia' : h < '15:00' ? 'Almoço' : h < '18:00' ? 'Café da tarde' : 'Jantar';
  if (a.id === 'r27-abrir' && h) return h < '12:00' ? 'Trabalho' : 'Check-in e planejar amanhã';
  return a.nome;
}
const DUR = { 'r27-acordar': 5, 'r27-duo': 10, 'r27-ronda': 5, 'r27-gastos': 5, 'r27-futebol': 90, 'r27-luzes': 25, 'r27-ler': 25, 'r27-mapa': 20, 'r27-financas': 20, 'r27-revisao': 10, 'lua-passeio': 25 };
export function duracao(a, hora) {
  if (+a.duracao) return +a.duracao;
  if (a.id === 'r27-pos') return hora === '07:05' ? 55 : hora >= '09:30' ? 90 : 30;
  if (a.id === 'r27-cafe') return hora < '08:30' ? 30 : hora < '15:00' ? 45 : hora < '18:00' ? 15 : 60;
  if (a.id === 'r27-abrir') return 15; // o da manhã estica até o do fim do dia (abaixo)
  return DUR[a.id] || 30;
}

// base: [{ k, id, hora, dur, ... }] com horário → passos ordenados com ini/fim em minutos
export function montarPassos(base, { util = false } = {}) {
  const L = base.map((p) => ({ ...p, ini: min(p.hora), fim: min(p.hora) + p.dur })).sort((a, b) => a.ini - b.ini || a.fim - b.fim);
  const manha = L.find((p) => p.id === 'r27-abrir' && p.hora < '12:00'), noite = L.find((p) => p.id === 'r27-abrir' && p.hora >= '12:00');
  if (manha) manha.fim = noite ? noite.ini : 18 * 60 + 30;
  const fog = L.find((p) => p.id === 'r27-fogueira'), luz = L.find((p) => p.id === 'r27-luzes');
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
  const t = no.find((x) => x.id === 'r27-abrir' && x.hora < '12:00'); return t ? { ...t, andamento: true } : null;
}
export const proximoPasso = (passos, m) => passos.find((p) => p.ini > m && !p.pronto) || null;
