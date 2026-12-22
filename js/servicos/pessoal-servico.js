// Metas pessoais (automáticas ou manuais) e Leituras / lista pessoal (livros, filmes, séries, cursos, lugares…).
import { db, uid, agora } from '../db.js';
import { hojeStr, somaDias, difDias } from './rotina-servico.js';
import { MORAL, OCOS } from '../jogo/config.js';

export const TIPOS_LEIT = { livro: 'Livro', filme: 'Filme', serie: 'Série', curso: 'Curso', lugar: 'Lugar', outro: 'Outro' };
export const STATUS_LEIT = { quero: 'Quero', andamento: 'Em andamento', concluido: 'Concluído', abandonado: 'Abandonado' };
export const FONTES = {
  estudo: { nome: 'Horas de estudo (todas as sessões)', unidade: 'h' },
  caixinha: { nome: 'Valor guardado numa caixinha (Finanças)', unidade: 'R$' },
  rotina: { nome: 'Média de % da rotina', unidade: '%' },
  agua: { nome: 'Dias com a água concluída', unidade: 'dias' },
  duo: { nome: 'Dias de Duolingo feitos', unidade: 'dias' },
  leituras: { nome: 'Itens concluídos em Hobbies', unidade: 'itens' },
  pos: { nome: 'Aulas da Pós concluídas', unidade: 'aulas' },
  posDias: { nome: 'Dias com a meta de estudo da Pós', unidade: 'dias' },
  atividade: { nome: 'Dias com uma atividade da Rotina feita', unidade: 'dias', ref: 'Nome da atividade (ou parte dele)' },
  chamado: { nome: 'Vezes que um Chamado do rádio foi feito', unidade: 'vezes', ref: 'Nome do Chamado (ou parte dele)' },
  ccRating: { nome: 'Rating do Chess.com (atual)', unidade: 'rating', ref: 'Ritmo: rapida, blitz ou bullet', atual: true },
  duoScore: { nome: 'Score do Duolingo (atual)', unidade: 'score', atual: true },
  ccPartidas: { nome: 'Partidas jogadas no Chess.com', unidade: 'partidas' },
  ccVitorias: { nome: 'Vitórias no Chess.com', unidade: 'vitórias' },
  deUnidades: { nome: 'Unidades de alemão concluídas (aba Alemão)', unidade: 'unidades' },
  // v2.35.0: metas do jogo (aba Jogo da Ficha). Valem baú e troféu, sem XP nem recursos (não alimentam o próprio jogo)
  jPosto: { nome: 'Posto da jornada (0 a 100)', unidade: 'postos', atual: true, jogo: true },
  jPostos: { nome: 'Postos conquistados no período', unidade: 'postos', jogo: true },
  jNivel: { nome: 'Nível do sobrevivente', unidade: '', atual: true, jogo: true },
  jFirmes: { nome: 'Dias firmes (moral 70 ou mais)', unidade: 'dias', jogo: true },
  jChamados: { nome: 'Chamados do rádio cumpridos', unidade: 'Chamados', jogo: true },
  jCalma: { nome: 'Noites tranquilas (7 dias em Silêncio)', unidade: 'noites', jogo: true },
  jSemCerco: { nome: 'Dias fora do Cerco dos Ocos', unidade: 'dias', jogo: true },
  jBaus: { nome: 'Baús abertos', unidade: 'baús', jogo: true },
  jBase: { nome: 'Níveis construídos na Base (4 estruturas × 3)', unidade: 'níveis', atual: true, jogo: true },
  jTrofeus: { nome: 'Troféus conquistados', unidade: 'troféus', atual: true, jogo: true }
};
export const ehJogo = (m) => !!FONTES[m.fonte]?.jogo;

// v2.38.0: checklist de meta manual. Todos com valor = soma os feitos; senão cada item tem o mesmo peso.
export function progressoItens(alvo, itens) {
  if (!itens?.length) return null;
  const feitos = itens.filter((i) => i.feito);
  const v = itens.every((i) => i.valor > 0) ? feitos.reduce((a, i) => a + i.valor, 0) : alvo * feitos.length / itens.length;
  return Math.round(v * 100) / 100;
}
// quantidade mostrada: na parte de meta acumulada, só o que é do mês (0/1.199)
export const doMes = (m) => (m.paiId && m.de != null && !FONTES[m.fonte]?.atual ? [Math.max(0, (m.atual || 0) - m.de), m.alvo - m.de] : [m.atual || 0, m.alvo]);

// v2.38.0: focos do ano em qualquer prazo. Troféus e vagas são calculados (nada é apagado; desmarcar um item desfaz).
const ganhou = (m, hoje) => (m.fonte === 'rotina' ? m.estado === 'concluida' && m.fim < hoje : m.estado === 'concluida' || !!((FONTES[m.fonte]?.atual || m.fonte === 'caixinha') && m.concluidaEm));
export const instanciasFoco = (lista, id) => lista.filter((m) => (m.id === id || m.grupoId === id) && !m.excluido).sort((a, b) => a.inicio.localeCompare(b.inicio));
export const focoAtivo = (lista, id, hoje) => instanciasFoco(lista, id).some((m) => !ganhou(m, hoje) && m.estado !== 'encerrada');
export function focosDe(pref, lista, hoje) {
  const ids = (pref?.ids || []).filter((id) => focoAtivo(lista, id, hoje));
  const atuais = ids.map((id) => { const l = instanciasFoco(lista, id); return l.find((m) => m.fim >= hoje && !ganhou(m, hoje)) || l[l.length - 1]; });
  const hist = { ...(pref?.hist || {}), ...Object.fromEntries((pref?.ids || []).map((id) => [id, null])) };
  const trofeus = Object.entries(hist).flatMap(([id, ate]) => instanciasFoco(lista, id).filter((m) => ganhou(m, hoje) && (!ate || (m.concluidaEm || m.fim) <= ate)))
    .sort((a, b) => (b.concluidaEm || b.fim).localeCompare(a.concluidaEm || a.fim));
  return { ids, atuais, trofeus };
}
// sala de troféus: um grupo por ano e um cartão por meta; a que repete mostra os meses batidos
export function salaDe(trofeus, lista, anoAtual) {
  const anos = new Map([[anoAtual, new Map()]]);
  for (const m of trofeus) {
    const ano = m.fim.slice(0, 4), id = m.grupoId || m.id, c = anos.get(ano) || anos.set(ano, new Map()).get(ano);
    const t = c.get(id) || c.set(id, { id, m, n: 0, ganhos: new Set() }).get(id);
    t.n++; t.ganhos.add(+m.fim.slice(5, 7));
  }
  return [...anos].sort((a, b) => b[0].localeCompare(a[0])).map(([ano, c]) => {
    const cartoes = [...c.values()].map((t) => ({ ...t, repete: instanciasFoco(lista, t.id).length > 1 }));
    return { ano, cartoes, total: cartoes.reduce((s, t) => s + t.n, 0) };
  });
}
// ao trocar os focos: quem saiu guarda a data (troféus ganhos até ali continuam)
export function novoHist(pref, ids, hoje) {
  const hist = { ...(pref?.hist || {}) };
  for (const id of pref?.ids || []) if (!ids.includes(id)) hist[id] = hoje; else hist[id] = null;
  for (const id of ids) hist[id] = null;
  return hist;
}

// Prazos das metas no jogo DEPOIS DA QUEDA (pela duração da meta)
export const PRAZOS = {
  curto: { nome: 'Encomendas', sub: 'curto prazo · até 1 mês', lore: 'Os postos vizinhos pedem coisas pelo rádio; quem entrega no prazo ganha confiança.', xp: 300, rec: 40 },
  medio: { nome: 'Contratos', sub: 'médio prazo · até 3 meses', lore: 'O Farol oferece contratos a quem prova que aguenta uma estação inteira.', xp: 1000, rec: 100 },
  semestral: { nome: 'Juramentos', sub: 'semestre · até 6 meses', lore: 'Promessas feitas diante da fogueira, a você e ao grupo. Não se quebram; demoram.', xp: 1800, rec: 150 },
  longo: { nome: 'Pactos', sub: 'ano · mais de 6 meses', lore: 'Acordos firmados com o posto inteiro. Quem cumpre o Pacto muda o destino do Vale.', xp: 3000, rec: 250 }
};
// v2.33.0: partes de uma meta dividida (mês, trimestre, semestre) valem menos e não dão baú; o ano mantém o prêmio cheio
export const PARTE = { curto: { xp: 50, rec: 5 }, medio: { xp: 150, rec: 15 }, semestral: { xp: 300, rec: 30 } };
export const premioDe = (m) => (m.paiId ? PARTE[prazoDe(m)] : PRAZOS[prazoDe(m)]) || PRAZOS[prazoDe(m)];
// v2.33.0: os marcos de 25/50/75% saíram (o trimestre e o semestre fazem esse papel)
export const MARCOS = [25, 50, 75];
export const temMarcos = () => false;
// passo da semana: o que falta dividido pelas semanas que restam (dias: no máximo 7 por semana)
export function passoSemana(m) {
  if ((m.estado !== 'ritmo' && m.estado !== 'atrasada') || m.bloqueado || m.fonte === 'rotina' || !(m.alvo > 0)) return null;
  const falta = Math.max(0, m.alvo - (m.atual || 0)), sem = Math.max(1, Math.ceil(((m.restamDias || 0) + 1) / 7));
  const n = m.unidade === 'dias' ? Math.min(7, Math.ceil(falta / sem)) : m.unidade === 'h' ? Math.ceil(falta / sem * 2) / 2 : Math.ceil(falta / sem);
  return n > 0 ? n : null;
}
const PRAZO_PER = { mes: 'curto', trimestre: 'medio', semestre: 'semestral', ano: 'longo' };
export function prazoDe(m) { if (PRAZO_PER[m.periodo]) return PRAZO_PER[m.periodo]; const d = difDias(m.fim, m.inicio) + 1; return d <= 35 ? 'curto' : d <= 100 ? 'medio' : d <= 200 ? 'semestral' : 'longo'; }
// como a meta conta: 'chegar' a um valor (rating, score, manuais acumuladas) ou 'somar' no período (aulas, dias, horas)
export const contaDe = (m) => (m.tipo === 'manual' || m.fonte === 'caixinha' || FONTES[m.fonte]?.atual ? 'chegar' : 'somar');
export const areaDaMeta = (m) => (['estudo', 'pos', 'posDias', 'duo', 'leituras'].includes(m.fonte) ? 'foco' : m.fonte === 'caixinha' ? 'comercio' : 'disciplina');

// período → [início, fim]
export function intervalo(periodo, ref = {}) {
  const ano = ref.ano || hojeStr().slice(0, 4);
  if (periodo === 'ano') return [`${ano}-01-01`, `${ano}-12-31`];
  if (periodo === 'trimestre') { const q = +ref.tri || Math.floor((+hojeStr().slice(5, 7) - 1) / 3) + 1, m1 = (q - 1) * 3 + 1, m3 = m1 + 2; return [`${ano}-${String(m1).padStart(2, '0')}-01`, `${ano}-${String(m3).padStart(2, '0')}-${new Date(+ano, m3, 0).getDate()}`]; }
  if (periodo === 'semestre') { const s1 = +ref.sem === 1 || (!ref.sem && +hojeStr().slice(5, 7) <= 6); return s1 ? [`${ano}-01-01`, `${ano}-06-30`] : [`${ano}-07-01`, `${ano}-12-31`]; }
  if (periodo === 'mes') { const m = ref.mes || hojeStr().slice(0, 7); const [a, mm] = m.split('-').map(Number); const ult = new Date(a, mm, 0).getDate(); return [`${m}-01`, `${m}-${ult}`]; }
  return [ref.inicio || hojeStr(), ref.fim || somaDias(hojeStr(), 90)];
}

// ---------- v2.33.0: meta do ano dividida em 12 meses, 4 trimestres e 2 semestres ----------
// plano = 12 valores do mês. 'chegar': valor a ter no fim do mês. 'somar': quantidade do mês.
const MESES = Array.from({ length: 12 }, (_, i) => i);
const redondo = (x, dec) => Math.round(x * 10 ** dec) / 10 ** dec;
// meses de uma meta com datas fixas (v2.34.0): um pedaço por mês; um último mês com menos de 7 dias entra no anterior
export function mesesDe(inicio, fim) {
  const r = []; let a = inicio;
  while (a <= fim) {
    const [y, m] = a.split('-').map(Number), ult = `${a.slice(0, 7)}-${new Date(y, m, 0).getDate()}`;
    r.push({ inicio: a, fim: ult < fim ? ult : fim }); a = somaDias(ult, 1);
  }
  if (r.length > 1 && difDias(r[r.length - 1].fim, r[r.length - 1].inicio) < 6) r[r.length - 2].fim = r.pop().fim;
  return r;
}
export function dividirPlano(conta, de, alvo, dec = 0, desde = 0, plano = [], total = 12) {
  const p = plano.slice(0, desde), n = total - desde;
  if (conta === 'chegar') { const ini = desde ? p[desde - 1] : de; for (let k = 1; k <= n; k++) p.push(redondo(ini + (alvo - ini) * k / n, dec)); p[total - 1] = alvo; return p; }
  const falta = alvo - p.reduce((a, x) => a + x, 0);
  for (let k = 1; k <= n; k++) p.push(redondo(falta * k / n, dec) - redondo(falta * (k - 1) / n, dec));
  return p.map((x) => redondo(x, dec));
}
// muda um mês e reajusta os seguintes para fechar o ano
export const reajustarPlano = (conta, de, alvo, plano, i, valor, dec = 0) => dividirPlano(conta, de, alvo, dec, i + 1, [...plano.slice(0, i), valor], plano.length);
// trimestre (q = 0..3) e semestre (s = 0..1) a partir dos meses
export const somaPlano = (conta, plano, a, b) => (conta === 'chegar' ? plano[b] : redondo(plano.slice(a, b + 1).reduce((x, y) => x + y, 0), 2));
export const planoTri = (conta, plano, q) => somaPlano(conta, plano, q * 3, q * 3 + 2);
export const planoSem = (conta, plano, s) => somaPlano(conta, plano, s * 6, s * 6 + 5);

async function gravarFilha(id, base, soNova = {}) {
  const ex = await db.pMetas.get(id);
  if (ex) await db.pMetas.update(id, { ...base, excluido: false }); // mantém concluidaEm e criadoEm
  else await db.pMetas.add({ id, progresso: 0, criadoEm: agora(), ...base, ...soNova, excluido: false });
}
async function gravarPartes(pai, partes, conta, ids) {
  const comum = { nome: pai.nome, tipo: pai.tipo, fonte: pai.fonte, caixinhaId: pai.caixinhaId, ref: pai.ref, filtroTipo: pai.filtroTipo, unidade: pai.unidade, paiId: pai.id, atualizadoEm: agora() };
  for (const x of partes) {
    const [inicio, fim] = x.r ? intervalo(x.periodo, x.r) : [x.inicio, x.fim], id = pai.id + '-' + x.suf; ids.add(id);
    await gravarFilha(id, { ...comum, periodo: x.periodo, inicio, fim, alvo: x.alvo, de: conta === 'chegar' ? x.de : null });
  }
}
async function sincronizarFilhas(pai) {
  const filhas = await db.pMetas.filter((x) => x.paiId === pai.id && !x.excluido).toArray();
  const ids = new Set();
  if (pai.dividida && pai.periodo === 'ano' && pai.plano?.length === 12) {
    const conta = contaDe(pai), ano = pai.inicio.slice(0, 4), pl = pai.plano, de = pai.de ?? 0;
    const partes = [
      ...MESES.map((i) => ({ suf: 'm' + String(i + 1).padStart(2, '0'), periodo: 'mes', r: { mes: `${ano}-${String(i + 1).padStart(2, '0')}` }, alvo: pl[i], de: i ? pl[i - 1] : de })),
      ...[0, 1, 2, 3].map((q) => ({ suf: 't' + (q + 1), periodo: 'trimestre', r: { ano, tri: q + 1 }, alvo: planoTri(conta, pl, q), de: q ? pl[q * 3 - 1] : de })),
      ...[0, 1].map((s) => ({ suf: 's' + (s + 1), periodo: 'semestre', r: { ano, sem: s + 1 }, alvo: planoSem(conta, pl, s), de: s ? pl[5] : de }))];
    await gravarPartes(pai, partes, conta, ids);
  }
  if (pai.dividida && pai.periodo !== 'ano' && pai.plano?.length) { // datas fixas: só os meses até a data
    const conta = contaDe(pai), pl = pai.plano, de = pai.de ?? 0, M = mesesDe(pai.inicio, pai.fim);
    if (M.length === pl.length) await gravarPartes(pai, M.map((x, i) => ({ suf: 'm' + x.inicio.slice(0, 7), periodo: 'mes', inicio: x.inicio, fim: x.fim, alvo: pl[i], de: i ? pl[i - 1] : de })), conta, ids);
  }
  if (pai.repete && pai.periodo === 'mes') { // repetir todo mês até dezembro: uma meta solta por mês

    const [a, mm] = pai.inicio.slice(0, 7).split('-').map(Number);
    for (let m = mm + 1; m <= 12; m++) {
      const mes = `${a}-${String(m).padStart(2, '0')}`, [inicio, fim] = intervalo('mes', { mes }), id = pai.id + '-r' + String(m).padStart(2, '0'); ids.add(id);
      await gravarFilha(id, { nome: pai.nome, tipo: pai.tipo, fonte: pai.fonte, caixinhaId: pai.caixinhaId, ref: pai.ref, filtroTipo: pai.filtroTipo, unidade: pai.unidade, alvo: pai.alvo, periodo: 'mes', inicio, fim, grupoId: pai.id, atualizadoEm: agora() },
        { itens: (pai.itens || []).map((i) => ({ ...i, feito: false })) }); // cada mês começa com a lista em branco
    }
  }
  const velhas = [...filhas, ...(await db.pMetas.filter((x) => x.grupoId === pai.id && !x.excluido).toArray())].filter((x) => !ids.has(x.id));
  for (const x of velhas) await db.pMetas.update(x.id, { excluido: true, atualizadoEm: agora() });
}

export async function salvarMeta(m) {
  const [inicio, fim] = intervalo(m.periodo, m);
  const base = { nome: m.nome.trim(), tipo: m.tipo, fonte: m.tipo === 'auto' ? m.fonte : null, caixinhaId: m.fonte === 'caixinha' ? m.caixinhaId : null, ref: FONTES[m.fonte]?.ref && m.tipo === 'auto' ? (m.ref || '').trim() : '', filtroTipo: m.fonte === 'leituras' ? (m.filtroTipo || '') : '',
    alvo: m.alvo, unidade: m.tipo === 'auto' ? FONTES[m.fonte].unidade : (m.unidade || '').trim(), periodo: m.periodo, inicio, fim, atualizadoEm: agora(), excluido: false,
    dividida: !!m.dividida && m.periodo !== 'mes', plano: m.dividida ? m.plano : null, de: m.dividida && m.de != null ? m.de : null, repete: m.periodo === 'mes' && !!m.repete,
    itens: m.tipo === 'manual' ? (m.itens || []).filter((i) => i.t.trim()).map((i) => ({ id: i.id, t: i.t.trim(), valor: i.valor > 0 ? i.valor : null, feito: !!i.feito })) : [] };
  const pItens = progressoItens(base.alvo, base.itens); if (pItens != null) base.progresso = pItens;
  const id = m.id || uid();
  // meta manual nova que chega a um valor parte do ponto de partida (ex.: rating 550)
  if (m.id) await db.pMetas.update(id, base); else await db.pMetas.add({ id, progresso: base.tipo === 'manual' && base.de != null ? base.de : 0, criadoEm: agora(), ...base });
  await sincronizarFilhas({ id, ...base });
  return id;
}
export const progressoManual = (id, valor) => db.pMetas.update(id, { progresso: Math.max(0, valor), atualizadoEm: agora() });
export async function marcarItem(metaId, itemId) {
  const m = await db.pMetas.get(metaId), itens = m.itens.map((i) => (i.id === itemId ? { ...i, feito: !i.feito } : i));
  await db.pMetas.update(metaId, { itens, progresso: progressoItens(m.alvo, itens), atualizadoEm: agora() });
}
export async function excluirMeta(id) {
  const ids = [id, ...(await db.pMetas.filter((x) => (x.paiId === id || x.grupoId === id) && !x.excluido).toArray()).map((x) => x.id)];
  for (const i of ids) await db.pMetas.update(i, { excluido: true, atualizadoEm: agora() });
}

// valor de uma meta do jogo a partir do estado calculado pelo motor (J = { E, trofeus })
const naFaixa = (m, d) => d >= m.inicio && d <= m.fim;
function valorJogo(m, { E, trofeus }) {
  if (m.fonte === 'jPosto') return E.posto || 0;
  if (m.fonte === 'jNivel') return E.nivel?.nivel || 0;
  if (m.fonte === 'jBase') return Object.values(E.estruturas || {}).reduce((a, x) => a + (x.nivel || 0), 0);
  if (m.fonte === 'jTrofeus') return trofeus || 0;
  if (m.fonte === 'jPostos') return (E.eventos || []).filter((x) => x.tipo === 'posto' && naFaixa(m, x.data)).length;
  if (m.fonte === 'jCalma') return (E.eventos || []).filter((x) => x.tipo === 'calma' && naFaixa(m, x.data)).length;
  if (m.fonte === 'jFirmes') return (E.historico || []).filter((x) => x.moral != null && x.moral >= MORAL.firme && !x.aberto && naFaixa(m, x.data)).length;
  if (m.fonte === 'jSemCerco') return (E.ocosHist || []).filter((x) => x.v < OCOS.cerco && naFaixa(m, x.data)).length;
  if (m.fonte === 'jBaus') return (E.baus || []).filter((x) => naFaixa(m, x.data)).length;
  return 0;
}
// ctx: { sessoes, leituras, aguaDia(s)->bool, duoDias:Set, rotinaDia(s)->{f,t}|null, caixinhas:{id:{saldo,nome}}|null, hoje,
//        posAulas:[datas], posDias:Set, atividadeDias(texto)->Set, chamadoDatas(texto)->[datas] }
export function calcularMetas(metas, ctx) {
  const hoje = ctx.hoje || hojeStr();
  const L = calcularMetas1(metas, ctx, hoje);
  // v2.33.0: meta dividida que soma: o que faltou nos meses que já acabaram é repartido entre os meses que ainda não começaram
  const mud = {};
  for (const pai of L.filter((m) => m.dividida && m.plano && contaDe(m) === 'somar')) {
    const meses = L.filter((x) => x.paiId === pai.id && x.periodo === 'mes').sort((a, b) => a.inicio.localeCompare(b.inicio));
    const pl = (x) => pai.plano[meses.indexOf(x)] ?? 0; // valor planejado do mês (pela posição: vale para ano e datas fixas)
    const fut = meses.filter((x) => x.inicio > hoje), base = fut.reduce((a, x) => a + pl(x), 0);
    if (!fut.length || !(base > 0)) continue;
    const resto = pai.alvo - meses.filter((x) => x.fim < hoje).reduce((a, x) => a + x.atual, 0) - meses.filter((x) => x.inicio <= hoje && x.fim >= hoje).reduce((a, x) => a + x.alvo, 0);
    const dec = pai.unidade === 'h' ? 1 : 0;
    let acc = 0, prev = 0; // arredonda pelo acumulado: a soma fecha exata no alvo
    for (const x of fut) { acc += pl(x); const c = Math.round(Math.max(0, resto) * acc / base * 10 ** dec) / 10 ** dec; mud[x.id] = Math.round((c - prev) * 10 ** dec) / 10 ** dec; prev = c; }
    const alvoDe = (x) => mud[x.id] ?? x.alvo;
    for (const g of L.filter((x) => x.paiId === pai.id && x.periodo !== 'mes')) mud[g.id] = meses.filter((x) => x.inicio >= g.inicio && x.fim <= g.fim).reduce((a, x) => a + alvoDe(x), 0);
  }
  if (!Object.keys(mud).length) return L;
  return calcularMetas1(metas.map((m) => (m.id in mud ? { ...m, alvo: mud[m.id] } : m)), ctx, hoje);
}
function calcularMetas1(metas, ctx, hoje) {
  const porId = Object.fromEntries(metas.map((m) => [m.id, m]));
  return metas.filter((m) => !m.excluido).map((m) => {
    const fimC = m.fim < hoje ? m.fim : hoje;
    let atual = m.progresso || 0, bloqueado = false, semDados = false;
    const pai = m.paiId && porId[m.paiId];
    if (pai && pai.tipo === 'manual') atual = pai.progresso || 0; // parte de meta manual: lê o total do ano
    else if (m.tipo === 'auto') {
      if (m.fonte === 'estudo') atual = ctx.sessoes.filter((s) => !s.excluido && s.data >= m.inicio && s.data <= m.fim).reduce((a, s) => a + s.minutos, 0) / 60;
      else if (m.fonte === 'leituras') atual = ctx.leituras.filter((l) => !l.excluido && l.status === 'concluido' && (l.fim || '') >= m.inicio && (l.fim || '') <= m.fim && (!m.filtroTipo || l.tipo === m.filtroTipo)).length;
      else if (m.fonte === 'agua' || m.fonte === 'duo' || m.fonte === 'rotina') {
        let n = 0, f = 0, t = 0;
        for (let s = m.inicio; s <= fimC; s = somaDias(s, 1)) {
          if (m.fonte === 'agua' && ctx.aguaDia(s)) n++;
          if (m.fonte === 'duo' && ctx.duoDias.has(s)) n++;
          if (m.fonte === 'rotina') { const d = ctx.rotinaDia(s); if (d && d.t) { f += d.f; t += d.t; } }
        }
        atual = m.fonte === 'rotina' ? (t ? Math.round(f / t * 100) : 0) : n;
        if (m.fonte === 'rotina' && !t) semDados = true;
      } else if (m.fonte === 'pos') atual = (ctx.posAulas || []).filter((d) => d >= m.inicio && d <= m.fim).length;
      else if (m.fonte === 'posDias') atual = [...(ctx.posDias || [])].filter((d) => d >= m.inicio && d <= fimC).length;
      else if (m.fonte === 'atividade') atual = [...(ctx.atividadeDias?.(m.ref) || [])].filter((d) => d >= m.inicio && d <= fimC).length;
      else if (m.fonte === 'chamado') atual = (ctx.chamadoDatas?.(m.ref) || []).filter((d) => d >= m.inicio && d <= m.fim).length;
      else if (m.fonte === 'duoScore') { if (ctx.duoScore == null) semDados = true; else atual = ctx.duoScore; }
      else if (m.fonte === 'ccRating') { const v = ctx.ccRating?.(m.ref || 'rapida'); if (v == null) semDados = true; else atual = v; }
      else if (m.fonte === 'ccPartidas' || m.fonte === 'ccVitorias') atual = (ctx.ccPartidas || []).filter((p) => p.data >= m.inicio && p.data <= m.fim && (m.fonte === 'ccPartidas' || p.resultado === 'v')).length;
      else if (m.fonte === 'deUnidades') atual = (ctx.deUnidades || []).filter((d) => d >= m.inicio && d <= m.fim).length;
      else if (m.fonte === 'caixinha') { if (!ctx.caixinhas) bloqueado = true; else atual = ctx.caixinhas[m.caixinhaId]?.saldo || 0; }
      else if (m.fonte === 'jChamados') atual = (ctx.chamadosFeitos || []).filter((d) => d >= m.inicio && d <= m.fim).length;
      else if (FONTES[m.fonte]?.jogo) { const J = ctx.jogo; if (!J) semDados = true; else atual = valorJogo(m, J); }
    }
    const de = m.de ?? null, faixa = m.alvo - (de || 0); // 'de': ponto de partida (metas que chegam a um valor)
    const pct = faixa > 0 ? Math.max(0, Math.min(100, Math.round((atual - (de || 0)) / faixa * 100))) : m.alvo > 0 ? Math.min(100, Math.round(atual / m.alvo * 100)) : 0;
    // meta manual começa do zero ao ser criada: o ritmo conta a partir da criação
    const ini = m.tipo === 'manual' && m.criadoEm && m.criadoEm.slice(0, 10) > m.inicio ? m.criadoEm.slice(0, 10) : m.inicio;
    const total = Math.max(1, difDias(m.fim, ini) + 1), passados = Math.min(total, Math.max(0, difDias(fimC, ini) + 1));
    const esperado = de != null ? de + faixa * passados / total : m.fonte === 'rotina' || FONTES[m.fonte]?.atual ? m.alvo : m.alvo * passados / total;
    const concluida = atual >= m.alvo;
    const estado = concluida ? 'concluida' : semDados && m.fim >= hoje ? 'aguardando' : m.fim < hoje ? 'encerrada' : hoje < m.inicio ? 'futura' : de == null && (m.fonte === 'rotina' || FONTES[m.fonte]?.atual) ? (atual >= m.alvo ? 'ritmo' : 'atrasada') : atual >= esperado * 0.97 ? 'ritmo' : 'atrasada';
    const restamDias = Math.max(0, difDias(m.fim, hoje));
    return { ...m, prazo: prazoDe(m), atual, pct, esperado, estado, bloqueado, restamDias, ini, passadosPct: Math.round(passados / total * 100), espPct: faixa > 0 ? Math.max(0, Math.min(100, Math.round((esperado - (de || 0)) / faixa * 100))) : 0 };
  });
}

// ---------- Leituras ----------
export async function salvarLeitura(l) {
  const base = { titulo: l.titulo.trim(), tipo: l.tipo, status: l.status, detalhe: (l.detalhe || '').trim(), link: (l.link || '').trim(),
    paginas: l.tipo === 'livro' ? (l.paginas || null) : null, paginaAtual: l.tipo === 'livro' ? (l.paginaAtual || 0) : null,
    horas: (l.tipo === 'filme' || l.tipo === 'serie') && +l.horas > 0 ? Math.round(+l.horas * 60) / 60 : null, comLavinia: !!l.comLavinia,
    nota: l.status === 'concluido' ? (l.nota || null) : null, comentario: l.status === 'concluido' ? (l.comentario || '').trim().slice(0, 280) : '', atualizadoEm: agora(), excluido: false };
  const atual = l.id ? await db.pLeituras.get(l.id) : null;
  if (l.status === 'andamento' && !atual?.inicio) base.inicio = hojeStr();
  if (l.status === 'concluido') { base.fim = atual?.fim && atual.status === 'concluido' ? atual.fim : hojeStr(); if (base.paginas) base.paginaAtual = base.paginas; }
  if (l.id) { await db.pLeituras.update(l.id, base); return l.id; }
  const id = uid(); await db.pLeituras.add({ id, criadoEm: agora(), ...base }); return id;
}
export async function avancarPaginas(l, n) {
  const pag = Math.max(0, Math.min(l.paginas || Infinity, (l.paginaAtual || 0) + n));
  const mud = { paginaAtual: pag, atualizadoEm: agora() };
  if (l.status === 'quero') { mud.status = 'andamento'; mud.inicio = hojeStr(); }
  await db.pLeituras.update(l.id, mud);
  return l.paginas && pag >= l.paginas;
}
export const excluirLeitura = (id) => db.pLeituras.update(id, { excluido: true, atualizadoEm: agora() });

// Metas combinadas para 2027 (doc 10). ids fixos: dois aparelhos não duplicam; só entram se o usuário tocar no botão.
const M27 = [
  // curto (janeiro)
  ['enc-pos', 'Pós: 40 aulas em janeiro', 'auto', 'pos', '', 40, 'mes', { mes: '2027-01' }],
  ['enc-disc', 'Cadastrar as 12 disciplinas da Pós', 'manual', null, 'disciplinas', 12, 'mes', { mes: '2027-01' }],
  ['enc-luzes', '20 noites com o celular fora do quarto', 'auto', 'atividade', 'Apagar as luzes', 20, 'mes', { mes: '2027-01' }],
  ['enc-acordar', 'Acordar até 06:30 em 18 dias', 'auto', 'atividade', 'Acordar', 18, 'mes', { mes: '2027-01' }],
  ['enc-manha', 'Estudo da manhã (1 h) em 18 dias', 'auto', 'posDias', '', 18, 'mes', { mes: '2027-01' }],
  ['enc-ds', 'Data Science: 2 seções do curso', 'manual', null, 'seções', 2, 'mes', { mes: '2027-01' }],
  ['enc-duo', 'Duolingo todos os dias', 'auto', 'duo', '', 31, 'mes', { mes: '2027-01' }],
  ['enc-fisica', 'Decidir a atividade física (pesquisar, visitar, matricular)', 'manual', null, 'etapas', 3, 'mes', { mes: '2027-01' }],
  ['enc-10', 'Separar 10% do salário', 'manual', null, 'vez', 1, 'mes', { mes: '2027-01' }],
  ['enc-cc', 'Chess.com: 20 partidas em janeiro', 'auto', 'ccPartidas', '', 20, 'mes', { mes: '2027-01' }],
  ['enc-de', 'Alemão: concluir 2 unidades em janeiro', 'auto', 'deUnidades', '', 2, 'mes', { mes: '2027-01' }],
  ['enc-fruta', '3 porções de fruta por dia', 'auto', 'atividade', 'Comer 3 porções de fruta', 31, 'mes', { mes: '2027-01' }],
  ['enc-presente', 'Presente do mês para a Lavinia', 'manual', null, 'vez', 1, 'mes', { mes: '2027-01' }],
  // médio (1º trimestre)
  ['con-pos', 'Pós: 130 aulas no trimestre', 'auto', 'pos', '', 130, 'trimestre', { ano: '2027', tri: 1 }],
  ['con-ds', 'Data Science: 30% do curso', 'manual', null, '%', 30, 'trimestre', { ano: '2027', tri: 1 }],
  ['con-fisica', 'Atividade física: 12 treinos (2×/semana por 6 semanas)', 'manual', null, 'treinos', 12, 'trimestre', { ano: '2027', tri: 1 }],
  ['con-sono', 'Acordar no horário em 48 dias (rumo a 06:00)', 'auto', 'atividade', 'Acordar', 48, 'trimestre', { ano: '2027', tri: 1 }],
  ['con-10', '3 meses separando 10% ou mais', 'manual', null, 'meses', 3, 'trimestre', { ano: '2027', tri: 1 }],
  ['con-alemao', 'Alemão: concluir a Seção 1 do Duolingo', 'manual', null, 'seção', 1, 'trimestre', { ano: '2027', tri: 1 }],
  ['con-cc', 'Chess.com: rating 550 (rápida) até março', 'auto', 'ccRating', 'rapida', 550, 'trimestre', { ano: '2027', tri: 1 }],
  ['con-de', 'Alemão: 6 unidades no trimestre', 'auto', 'deUnidades', '', 6, 'trimestre', { ano: '2027', tri: 1 }],
  ['con-diario', 'Diário do mecânico: 12 semanas', 'auto', 'atividade', 'Revisão da semana', 12, 'trimestre', { ano: '2027', tri: 1 }],
  // longo (2027)
  ['jur-pos', 'Terminar a Pós (554 aulas)', 'auto', 'pos', '', 554, 'ano', { ano: '2027' }],
  ['jur-ds', 'Concluir o curso de Data Science + projeto com meus dados', 'manual', null, '%', 100, 'ano', { ano: '2027' }],
  ['jur-trafego', 'Concluir o curso de Tráfego Pago', 'manual', null, '%', 100, 'ano', { ano: '2027' }],
  ['jur-alemao', 'Alemão: Duolingo Score 30 (início do A2)', 'manual', null, 'score', 30, 'ano', { ano: '2027' }, 2],
  ['jur-xadrez', 'Xadrez: rating 1000 no Chess.com', 'auto', 'ccRating', 'rapida', 1000, 'ano', { ano: '2027' }, 400],
  ['jur-duo', 'Duolingo: 365 dias no ano', 'auto', 'duo', '', 365, 'ano', { ano: '2027' }],
  ['jur-chile', 'Lua de mel: R$ 20.000 até setembro', 'manual', null, 'R$', 20000, 'livre', { inicio: '2027-01-01', fim: '2027-09-01' }],
  ['jur-reserva', 'Reserva de emergência + primeiro investimento', 'manual', null, 'etapas', 2, 'ano', { ano: '2027' }],
  ['jur-escritorio', 'Escritório gamer/trabalho montado (lista, orçamento, montar)', 'manual', null, 'etapas', 3, 'ano', { ano: '2027' }],
  ['jur-treinos', 'Shape: 80 treinos no ano', 'manual', null, 'treinos', 80, 'ano', { ano: '2027' }],
  ['jur-foto', 'Shape: foto e medida da cintura todo mês', 'manual', null, 'meses', 12, 'ano', { ano: '2027' }],
  ['jur-promocao', 'Promoção ou aumento', 'manual', null, 'vez', 1, 'ano', { ano: '2027' }]
];
export const IDS_COMBINADAS = M27.map((x) => 'meta27-' + x[0]);
export async function usarMetasCombinadas(quando = agora()) {
  let n = 0;
  for (const [k, nome, tipo, fonte, uniOuRef, alvo, periodo, ref, progresso = 0] of M27) {
    const id = 'meta27-' + k;
    const ex = await db.pMetas.get(id);
    // a meta de xadrez antiga era manual: passa a ler o rating do Chess.com (mantém o resto)
    if (ex && !ex.excluido && tipo === 'auto' && ex.tipo === 'manual' && k === 'jur-xadrez') { await db.pMetas.update(id, { tipo, fonte, ref: uniOuRef, unidade: FONTES[fonte].unidade, nome, atualizadoEm: quando < (ex.atualizadoEm || '') ? new Date(Date.parse(ex.atualizadoEm) + 1).toISOString() : quando }); n++; continue; }
    if (ex) continue; // já existe (ou foi excluída por você): não recria
    const [inicio, fim] = intervalo(periodo, ref);
    const auto = tipo === 'auto';
    await db.pMetas.put({ id, nome, tipo, fonte: auto ? fonte : null, caixinhaId: null, filtroTipo: '', ref: auto && FONTES[fonte]?.ref ? uniOuRef : '',
      alvo, unidade: auto ? FONTES[fonte].unidade : uniOuRef, periodo, inicio, fim, progresso, criadoEm: quando, atualizadoEm: quando, excluido: false });
    n++;
  }
  return n;
}

// ---------- desafios do ano em Hobbies (meta 'hobDesafios': [{ id, nome, tipo, alvo, comLavinia, ano }]) ----------
export async function lerDesafiosHob() { return (await db.meta.get('hobDesafios'))?.lista || []; }
export async function salvarDesafiosHob(lista) { await db.meta.put({ chave: 'hobDesafios', lista, atualizadoEm: agora() }); }
export function progressoDesafio(d, leituras) {
  return leituras.filter((l) => !l.excluido && l.status === 'concluido' && (l.fim || '').startsWith(d.ano) && (!d.tipo || l.tipo === d.tipo) && (!d.comLavinia || l.comLavinia)).length;
}

// ---------- v2.35.0: metas do jogo sugeridas para 2027 (aba Jogo da Ficha). ids fixos; só entram se o usuário tocar no botão ----------
// [chave, nome, fonte, alvo, periodo, ref, extra]  extra: { dividir: de } divide o ano; { repete: true } repete todo mês
const MJ = [
  ['farol', 'Chegar ao Farol (posto 100)', 'jPosto', 100, 'ano', { ano: '2027' }, { dividir: 0 }],
  ['base', 'Base completa: as 4 estruturas no nível 3', 'jBase', 12, 'ano', { ano: '2027' }, { dividir: 0 }],
  ['nivel', 'Nível 40 do sobrevivente', 'jNivel', 40, 'ano', { ano: '2027' }, { dividir: 1 }],
  ['calma', '12 Noites tranquilas no ano', 'jCalma', 12, 'ano', { ano: '2027' }, { dividir: 0 }],
  ['trofeus', '40 troféus conquistados', 'jTrofeus', 40, 'ano', { ano: '2027' }],
  ['firmes-s1', '140 dias firmes no 1º semestre', 'jFirmes', 140, 'semestre', { ano: '2027', sem: 1 }],
  ['firmes-s2', '140 dias firmes no 2º semestre', 'jFirmes', 140, 'semestre', { ano: '2027', sem: 2 }],
  ...[1, 2, 3, 4].map((q) => ['postos-t' + q, '25 postos conquistados no trimestre', 'jPostos', 25, 'trimestre', { ano: '2027', tri: q }]),
  ['cerco', 'Fora do Cerco em 28 dias', 'jSemCerco', 28, 'mes', { mes: '2027-01' }, { repete: true }],
  ['baus', '6 baús abertos', 'jBaus', 6, 'mes', { mes: '2027-01' }, { repete: true }],
  ['chamados', '50 Chamados cumpridos', 'jChamados', 50, 'mes', { mes: '2027-01' }, { repete: true }]
];
export const IDS_JOGO = MJ.map((x) => 'metaj-' + x[0]);
export async function usarMetasJogo() {
  let n = 0;
  for (const [k, nome, fonte, alvo, periodo, ref, extra = {}] of MJ) {
    const id = 'metaj-' + k;
    if (await db.pMetas.get(id)) continue; // já existe (ou foi excluída por você): não recria
    const [inicio, fim] = intervalo(periodo, ref), div = extra.dividir != null;
    const base = { nome, tipo: 'auto', fonte, caixinhaId: null, filtroTipo: '', ref: '', alvo, unidade: FONTES[fonte].unidade, periodo, inicio, fim, atualizadoEm: agora(), excluido: false,
      dividida: div, plano: div ? dividirPlano(contaDe({ tipo: 'auto', fonte }), extra.dividir, alvo) : null, de: div && FONTES[fonte].atual ? extra.dividir : null, repete: !!extra.repete };
    await db.pMetas.put({ id, progresso: 0, criadoEm: agora(), ...base });
    await sincronizarFilhas({ id, ...base });
    n++;
  }
  return n;
}
