// v2.37.0: cena da aba (imagem de fundo) e etiquetas do topo. O jogo publica o estado aqui; o casco (app.js) só lê.
import { reactive } from '../../lib/vue.esm-browser.prod.js';

const guardado = (() => { try { return localStorage.getItem('cenaNivel') || 'base'; } catch { return 'base'; } })();
export const cena = reactive({ nivel: guardado, posto: null, moral: null, ocos: '', nivelJogo: null, bolsa: null });

export function publicarEstado(E) {
  if (!E) return;
  const v = E.ocosHoje?.v || 0;
  cena.nivel = v >= 75 ? 'cerco' : v >= 50 ? 'rondando' : 'base';
  try { localStorage.setItem('cenaNivel', cena.nivel); } catch { /* ok */ }
  cena.posto = E.postoInfo; cena.moral = E.moralHoje; cena.ocos = E.ocosHoje?.nome || 'Silêncio';
  cena.nivelJogo = E.nivel?.nivel; cena.bolsa = Math.round(Object.values(E.recursos || {}).reduce((a, b) => a + b, 0));
}

const BANNER = { compras: 'financas', estoque: 'financas', estudos: 'pos' }; // rotas que usam o banner de outra
const ABAS = { refugio: 1, radio: 1, taverna: 1, ficha: 1, areas: 1, mapa: 1 };
export const ehAba = (k) => !!ABAS[k];
export function imagemDaCena(aba, periodo, pc) {
  const p = pc ? '-pc' : '';
  if (aba === 'refugio') return `img/cena/refugio-${cena.nivel}-${periodo}${p}.webp`;
  if (aba === 'taverna') return `img/cena/taverna${cena.nivel === 'cerco' ? '-cerco' : ''}${p}.webp`;
  if (aba === 'radio' || aba === 'triagem' || aba === 'reserva') return `img/cena/radio${p}.webp`;
  if (aba === 'ficha') return `img/cena/ficha${p}.webp`;
  if (aba === 'areas') return `img/cena/mochila${p}.webp`;
  if (aba === 'mapa') return `img/jogo/mapa-r${(cena.posto?.regiao ?? 0) + 1}.webp`;
  return `img/banner/${BANNER[aba] || aba}.webp`;
}

export function etiquetas(aba, { periodo, hora, pendentes, sub }) {
  const p = cena.posto, NP = { amanhecer: 'Amanhecer', dia: 'Dia', entardecer: 'Entardecer', noite: 'Noite' };
  const posto = p && (p.chegou ? 'No destino' : `Posto ${p.idx + 1} de 10`);
  const l = {
    refugio: [posto, cena.moral != null && 'Moral ' + cena.moral, cena.ocos && 'Ocos · ' + cena.ocos, `${NP[periodo]} · ${hora}`],
    radio: [pendentes ? `${pendentes} Chamado${pendentes > 1 ? 's' : ''} pendente${pendentes > 1 ? 's' : ''}` : 'Nada pendente', cena.ocos && 'Ocos · ' + cena.ocos],
    mapa: [p && `Região ${p.regiao + 1} de 10`, p && `${p.chegou ? 10 : p.idx} de 10 postos`],
    taverna: [cena.nivel === 'cerco' ? 'Fechada' : 'Aberta', cena.bolsa != null && `Bolsa ${cena.bolsa}`],
    ficha: [cena.nivelJogo && 'Nível ' + cena.nivelJogo, cena.moral != null && 'Moral ' + cena.moral],
    areas: ['20 áreas', '3 grupos']
  }[aba] || [sub];
  return l.filter(Boolean);
}

// Dica da Lua (menu do PC): uma por dia. Só coisas do app, nada da história.
const DICAS = [
  'Toque numa tarefa da Rotina: 1x fiz, 2x não fiz, 3x desmarca.', 'Um Chamado cumprido afasta os Ocos em 10 pontos.',
  'Dia firme é moral 70 ou mais. Três deles seguram qualquer semana.', 'Troque as missões da Oficina até as 11h sem perder o XP.',
  'Esconder uma área na Mochila não apaga nada.', 'Exporte um backup de vez em quando: Ajustes › Backup.',
  'Escreva um prêmio de verdade no quadro da Taverna.', 'Uma conversa por dia no balcão já conta.',
  'Escolha até 5 Pactos como focos do ano na Ficha.', 'Água, frutas e passeios somam direto pelo Refúgio.', 'Me leva para passear? Rende Laço.'
];
export const dicaDoDia = () => DICAS[Math.floor(Date.now() / 864e5) % DICAS.length];
export const poseDaLua = (periodo) => (cena.nivel === 'cerco' ? 'alerta' : cena.nivel === 'rondando' ? 'curiosa' : { amanhecer: 'sentada', dia: 'correndo', entardecer: 'deitada', noite: 'dormindo' }[periodo]);
