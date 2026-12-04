// Converte os registros do app (via criarCalc da Rotina) em "dias do jogo".
// Puro: não acessa o banco — recebe o calc já montado.
import { ID_PASSEIO } from './config.js';

const somaDias = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

// Área do jogo de cada ocorrência da Rotina. Uma atividade pode fixar a sua com o campo jogoArea.
export function areaDe(o) {
  const a = o.a || {};
  if (a.jogoArea) return a.jogoArea;
  if (o.t || String(o.id).includes('|casa:')) return 'engenho';
  if (a.id === ID_PASSEIO || /\blua\b/i.test(a.nome || '')) return 'laco';
  if (a.agua || a.aguaMl) return 'vigor';
  if (a.estudo || /estud|ler |leitura|duolingo|curso|aula|alem[aã]o|xadrez/i.test(a.nome || '')) return 'foco';
  if (/rem[eé]dio|treino|academia|caminh|corr|alonga|dormir|sono|[aá]gua|vitamina/i.test(a.nome || '')) return 'vigor';
  if (/finan|conta|pagar|or[cç]amento|gasto/i.test(a.nome || '')) return 'comercio';
  return 'disciplina';
}

// Até os Chamados do rádio existirem, as atividades "aleatórias" (surpresa) fazem o papel deles (tamanho médio).
export function itemDe(o, st) {
  return {
    id: o.id, area: areaDe(o), feito: st === 'f' || st === 'o', pendente: st === 'p',
    passeio: o.a?.id === ID_PASSEIO,
    chamado: o.surpresa ? (o.a?.jogoTamanho || 'medio') : null,
    urgente: !!o.atrasada
  };
}

// dias: de inicio até hoje (inclusive). descansos: Set de datas marcadas como descanso.
// bonus: { 'AAAA-MM-DD': [{ id, area }] } — ações que dão XP/recursos mas não pesam na moral (ex.: dia com Finanças registrada)
export function diasDoJogo(calc, { inicio, hoje, descansos = new Set(), bonus = {} }) {
  const r = [];
  if (!calc || !inicio || inicio > hoje) return r;
  for (let s = inicio; s <= hoje; s = somaDias(s, 1)) {
    if (calc.viagemEm(s)) { r.push({ data: s, viagem: true, itens: [] }); continue; }
    const itens = calc.ocorrencias(s).map((o) => itemDe(o, calc.status(o, s)));
    for (const b of bonus[s] || []) itens.push({ id: b.id, area: b.area, feito: true, bonus: true });
    r.push({ data: s, itens, descanso: descansos.has(s), fechado: s < hoje });
  }
  return r;
}

// Comércio: cada dia com pelo menos um lançamento em Finanças (só usa a data, que não é cifrada)
export function bonusFinancas(lancs) {
  const r = {};
  for (const l of lancs) if (!l.excluido && l.data && !r[l.data]) r[l.data] = [{ id: 'fin|' + l.data, area: 'comercio' }];
  return r;
}
