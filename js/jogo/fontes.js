// Converte os registros do app (via criarCalc da Rotina) em "dias do jogo".
// Puro: não acessa o banco — recebe o calc já montado.
import { ID_PASSEIO, LAZER } from './config.js';
import { PRAZOS, prazoDe, areaDaMeta } from '../servicos/pessoal-servico.js';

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
    passeio: o.a?.id === ID_PASSEIO, rot: !o.a?.agua, // rot: entra no sorteio das 3 prioridades
    ocos: /\blixo\b|\bluz(es)?\b/i.test(o.a?.nome || o.t?.nome || ''), // a Rotina já diz que atraem os Ocos
    // tarefa da Casa que é Chamado (triagem "Eu faço" semanal/mensal): fica na Rotina e vale como Chamado no jogo
    chamado: o.surpresa ? (o.a?.jogoTamanho || 'medio') : o.t?.noRadio ? (o.t.freq === 'mensal' ? 'grande' : 'medio') : null,
    urgente: !!o.atrasada
  };
}

// dias: de inicio até hoje (inclusive). descansos: Set de datas marcadas como descanso.
// bonus: { 'AAAA-MM-DD': [{ id, area }] } — ações que dão XP/recursos mas não pesam na moral (ex.: dia com Finanças registrada)
// luaDia(s): itens da aba Lua no dia (remédios, refeições, cuidados) [{ k, feito }] · leituras: Hobbies (concluídos dão bônus)
export function diasDoJogo(calc, { inicio, hoje, descansos = new Set(), bonus = {}, radios = {}, chamados = [], registros = [], metas = [], luaDia = null, leituras = [] }) {
  const extras = itensDoJogo({ radios, chamados, registros, metas, leituras });
  const r = [];
  if (!calc || !inicio || inicio > hoje) return r;
  for (let s = inicio; s <= hoje; s = somaDias(s, 1)) {
    if (calc.viagemEm(s)) { r.push({ data: s, viagem: true, itens: [] }); continue; }
    const itens = calc.ocorrencias(s).map((o) => [o, calc.status(o, s)]).filter(([, st]) => st !== 'j').map(([o, st]) => itemDe(o, st)); // força maior não conta
    for (const b of bonus[s] || []) itens.push({ feito: true, bonus: true, ...b });
    itens.push(...(extras[s] || []));
    if (luaDia) for (const x of luaDia(s)) itens.push({ id: x.k, area: 'laco', feito: !!x.feito, pendente: !x.feito && s === hoje });
    r.push({ data: s, itens, descanso: descansos.has(s), fechado: s < hoje });
  }
  return r;
}

// Comércio: cada dia com pelo menos um lançamento em Finanças (só usa a data, que não é cifrada)
// finJogo (Fase 3): { dias: { data: true/false }, meses: { 'AAAA-MM': true/false } } — só se ficou dentro do "posso gastar" (sem valores)
export function bonusFinancas(lancs, finJogo = null) {
  const r = {};
  for (const l of lancs) if (!l.excluido && l.data && !r[l.data]) r[l.data] = [{ id: 'fin|' + l.data, area: 'comercio' }];
  for (const [d, ok] of Object.entries(finJogo?.dias || {})) if (ok) (r[d] ||= []).push({ id: 'finok|' + d, area: 'comercio', xp: 10, rec: 6 });
  for (const [m, ok] of Object.entries(finJogo?.meses || {})) {
    if (!ok) continue; const d = new Date(+m.slice(0, 4), +m.slice(5, 7), 0); const ult = m + '-' + String(d.getDate()).padStart(2, '0');
    (r[ult] ||= []).push({ id: 'finmes|' + m, area: 'comercio', xp: 120, rec: 30, bau: true });
  }
  // Fase 6: saúde financeira 70+ no mês fechado = +5 de moral no 1º dia do mês seguinte
  for (const [m, ok] of Object.entries(finJogo?.saude70 || {})) {
    if (!ok) continue; const y = +m.slice(0, 4), mm = +m.slice(5, 7), prox = mm === 12 ? `${y + 1}-01-01` : `${y}-${String(mm + 1).padStart(2, '0')}-01`;
    (r[prox] ||= []).push({ id: 'finsaude|' + m, area: 'comercio', xp: 20, rec: 5, moral: 5 });
  }
  // v2.29.0: saldos conferidos num domingo = +15 XP; mês com depósito em todas as metas = baú no último dia
  for (const [d, ok] of Object.entries(finJogo?.conferido || {})) if (ok) (r[d] ||= []).push({ id: 'finconf|' + d, area: 'comercio', xp: 15, rec: 4 });
  for (const [m, ok] of Object.entries(finJogo?.metasMes || {})) { if (!ok) continue; const ult = m + '-' + String(new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate()).padStart(2, '0');
    (r[ult] ||= []).push({ id: 'finmetas|' + m, area: 'comercio', xp: 40, rec: 10, bau: true }); }
  // 07/12: fatura do cartão paga em dia = +XP de Comércio no dia do pagamento
  for (const [ch, d] of Object.entries(finJogo?.faturas || {})) if (d) (r[d] ||= []).push({ id: 'finfat|' + ch, area: 'comercio', xp: 40, rec: 10 });
  return r;
}

// Chamados do rádio e lazer registrados, por dia
export function itensDoJogo({ radios = {}, chamados = [], registros = [], metas = [], leituras = [] }) {
  const porId = Object.fromEntries(chamados.map((c) => [c.id, c]));
  const regs = registros.filter((r) => !r.excluido);
  const feito = new Set(regs.filter((r) => r.tipo === 'chamado').map((r) => r.ref));
  const adiado = new Set(regs.filter((r) => r.tipo === 'adiar').map((r) => r.data + '|' + r.chamadoId));
  const r = {};
  for (const [dia, rd] of Object.entries(radios)) {
    for (const id of rd?.ids || []) {
      const c = porId[id]; if (!c || adiado.has(dia + '|' + id)) continue;
      (r[dia] ||= []).push({ id: 'ch|' + dia + '|' + id, area: c.area || 'disciplina', chamado: c.tamanho || 'medio', feito: feito.has(dia + '|' + id) });
    }
  }
  const cont = {};
  for (const l of regs.filter((x) => x.tipo === 'lazer').sort((a, b) => String(a.atualizadoEm).localeCompare(String(b.atualizadoEm)))) {
    const L = LAZER[l.sub]; if (!L) continue;
    const k = l.data + '|' + l.sub; cont[k] = (cont[k] || 0) + 1;
    if (cont[k] > L.max) continue; // teto por dia
    const area = l.sub.startsWith('livro') ? 'foco' : l.comLavinia ? 'laco' : 'disciplina';
    (r[l.data] ||= []).push({ id: 'lz|' + l.id, area, feito: true, bonus: true, xp: L.xp, rec: L.rec, bau: !!L.bau });
  }
  // Hobbies concluídos (livro, filme, série) dão o bônus de lazer no dia em que terminaram
  const FIM = { livro: 'livroFim', filme: 'filme', serie: 'serieFim' };
  for (const l of leituras) {
    if (l.excluido || l.status !== 'concluido' || !l.fim || !FIM[l.tipo]) continue;
    const L = LAZER[FIM[l.tipo]];
    (r[l.fim] ||= []).push({ id: 'hob|' + l.id, area: l.tipo === 'livro' ? 'foco' : l.comLavinia ? 'laco' : 'disciplina', feito: true, bonus: true, xp: L.xp, rec: L.rec, bau: !!L.bau });
    if (l.tipo === 'livro') (r[l.fim] ||= []).push({ id: 'hobl|' + l.id, area: 'laco', feito: true, bonus: true, xp: 0, rec: 15 }); // Fase 6: livro terminado também rende Laço
  }
  // metas concluídas: Encomenda / Contrato / Juramento (XP pelo prazo + baú garantido)
  for (const m of metas) {
    if (m.excluido || !m.concluidaEm) continue;
    const P = PRAZOS[prazoDe(m)];
    (r[m.concluidaEm] ||= []).push({ id: 'meta|' + m.id, area: areaDaMeta(m), feito: true, bonus: true, xp: P.xp, rec: P.rec, bau: true });
  }
  for (const m of metas) { // marcos de 25/50/75% (Contratos e Juramentos): 10% do prêmio cada
    if (m.excluido || !m.marcos) continue;
    const P = PRAZOS[prazoDe(m)];
    for (const [p, d] of Object.entries(m.marcos)) (r[d] ||= []).push({ id: 'metam|' + m.id + '|' + p, area: areaDaMeta(m), feito: true, bonus: true, xp: Math.round(P.xp * 0.1), rec: Math.round(P.rec * 0.1) });
  }
  return r;
}
