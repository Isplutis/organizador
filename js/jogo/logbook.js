// Logbook (v2.1): linha do tempo da jornada, diário da semana e retrospectiva do mês — tudo do estado do jogo (datas e números, nunca conteúdo).
import { AREAS, MORAL, REGIOES, NOMES_POSTOS } from './config.js';
import { nivel } from './motor.js';
import { somaDias } from '../servicos/rotina-servico.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const hDe = (E, d) => E.historico.find((h) => h.data === d);
export function linhaDoTempo(E, inicio) {
  if (!E || !inicio) return [];
  const r = [{ data: inicio, t: 'Dia 1 · a jornada começa', s: 'nível 1', c: '#C9B48A' }];
  for (const ev of E.eventos) {
    const h = hDe(E, ev.data), info = h ? `moral ${h.moral ?? '–'} · nível ${h.xpTotal != null ? nivel(h.xpTotal).nivel : '–'}` : '';
    if (ev.tipo === 'posto') {
      const g = ev.posto, reg = Math.floor(g / 10), i = g % 10;
      r.push(i === 9 ? { data: ev.data, t: g === 99 ? 'Fim da jornada' : `Região ${reg + 2} · ${REGIOES[reg + 1]}`, s: info, c: '#8FC27A' } : { data: ev.data, t: `Posto ${i + 2} conquistado · ${NOMES_POSTOS[reg]?.[i + 1] || ''}`, s: info, c: '#F2A24A' });
    } else if (ev.tipo === 'nevoa') r.push({ data: ev.data, t: 'A Névoa avançou', s: 'recuou um posto', c: '#9FB0AD' });
    else if (ev.tipo === 'resgate') r.push({ data: ev.data, t: 'O rádio reacendeu', s: 'posto recuperado', c: '#F2A24A' });
  }
  return r.reverse();
}
const FRASES = [
  (x) => `${x.firmes} ${x.firmes === 1 ? 'dia firme' : 'dias firmes'} nesta semana.`,
  (x) => x.postos ? `${x.postos === 1 ? 'Um posto novo' : x.postos + ' postos novos'} no mapa.` : 'Nenhum posto novo; o caminho esperou.',
  (x) => x.falhas ? `${x.falhas === 1 ? 'Um Chamado perdido' : x.falhas + ' Chamados perdidos'} para os Ocos.` : 'Nenhum Chamado perdido para os Ocos.',
  (x) => x.baus ? `${x.baus === 1 ? 'Um baú aberto' : x.baus + ' baús abertos'} na fogueira.` : '',
  (x) => x.forte ? `${x.forte} foi o pilar que mais trabalhou.` : '',
  (x) => x.nevoa ? 'A Névoa chegou perto demais.' : x.firmes >= 5 ? 'A Lavinia disse que a torre nunca esteve tão segura.' : x.firmes <= 2 ? 'Semana difícil. A Lua dormiu encostada em mim todas as noites.' : 'Uma semana comum no Refúgio.'
];
function resumo(E, ini, fim) {
  const h = E.historico.filter((x) => x.data >= ini && x.data <= fim && !x.viagem);
  const ev = E.eventos.filter((x) => x.data >= ini && x.data <= fim);
  const areas = {}; for (const x of h) for (const [k, v] of Object.entries(x.areas || {})) areas[k] = (areas[k] || 0) + v;
  const ord = Object.keys(AREAS).sort((a, b) => (areas[b] || 0) - (areas[a] || 0));
  return { dias: h.length, firmes: h.filter((x) => x.moral != null && x.moral >= MORAL.firme).length, postos: ev.filter((x) => x.tipo === 'posto').length, falhas: ev.filter((x) => x.tipo === 'falha').length,
    nevoa: ev.some((x) => x.tipo === 'nevoa'), baus: E.baus.filter((b) => b.data >= ini && b.data <= fim).length, forte: areas[ord[0]] ? AREAS[ord[0]].nome : '', fraco: AREAS[ord[ord.length - 1]].nome, areas, h };
}
// diário da semana: uma página por semana fechada (domingo a sábado)
export function diarioSemanas(E, inicio, hoje) {
  if (!E || !inicio) return [];
  const r = []; let dom = somaDias(inicio, -new Date(inicio + 'T12:00').getDay());
  for (; somaDias(dom, 6) < hoje; dom = somaDias(dom, 7)) {
    const x = resumo(E, dom, somaDias(dom, 6)); if (!x.dias) continue;
    r.push({ dom, fim: somaDias(dom, 6), txt: FRASES.map((f) => f(x)).filter(Boolean).join(' ') });
  }
  return r.reverse();
}
// retrospectiva de um mês (AAAA-MM)
export function retroDoMes(E, m) {
  if (!E) return null;
  const ini = m + '-01', d = new Date(ini + 'T12:00'); d.setMonth(d.getMonth() + 1); d.setDate(0); const fim = d.toISOString().slice(0, 10);
  const x = resumo(E, ini, fim); if (!x.dias) return null;
  // melhor semana: maior média de moral entre as semanas que começam no mês
  let melhor = '–', mm = -1;
  for (let s = ini; s <= fim; s = somaDias(s, 7)) { const L = x.h.filter((h) => h.data >= s && h.data <= somaDias(s, 6) && h.moral != null); if (!L.length) continue; const med = Math.round(L.reduce((a, h) => a + h.moral, 0) / L.length); if (med > mm) { mm = med; melhor = `${s.slice(8, 10)}/${s.slice(5, 7)} · moral ${med}`; } }
  return { mes: m, nome: MESES[+m.slice(5, 7) - 1], firmes: x.firmes, postos: x.postos, cresceu: x.forte || '–', fraco: x.fraco, melhor };
}
export function retrospectivas(E, inicio, hoje) {
  if (!E || !inicio) return [];
  const r = []; const d = new Date(inicio.slice(0, 7) + '-15T12:00');
  while (d.toISOString().slice(0, 7) < hoje.slice(0, 7)) { const x = retroDoMes(E, d.toISOString().slice(0, 7)); if (x) r.push(x); d.setMonth(d.getMonth() + 1); }
  return r.reverse();
}
