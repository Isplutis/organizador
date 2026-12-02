// Motor do jogo (RPG medieval): XP por habilidade, nível geral, vida, sequência, desmaio e ouro.
// Nada disso fica salvo: tudo é recalculado dos mesmos dados sincronizados (desmarcar tira o XP; aparelhos sempre batem).
// Guardados: herói (jHeroi), gastos de ouro (jGastos), ajustes das fontes (meta 'jogoCfg') e resumo de Finanças (meta 'jogoRiqueza').
// Valores aprovados em 02/12/2026 (doc "Etapa 2 — Motor do jogo"). O usuário pode mudar habilidade e XP de cada fonte.
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, uid, agora } from '../db.js';
import { somaDias, difDias, hojeStr } from './rotina-servico.js';
import * as CA from './casa-servico.js';

export const HABS = [
  { k: 'disciplina', n: 'Disciplina', ic: '🛡️', de: 'Rotina, Bom dia, Revisão, Diário' },
  { k: 'ordem', n: 'Ordem', ic: '🏰', de: 'Tarefas da Casa' },
  { k: 'erudicao', n: 'Erudição', ic: '📜', de: 'Estudo, aulas, leituras' },
  { k: 'idiomas', n: 'Idiomas', ic: '🗣️', de: 'Duolingo, cartas, frases' },
  { k: 'estrategia', n: 'Estratégia', ic: '♞', de: 'Treinos de xadrez' },
  { k: 'vigor', n: 'Vigor', ic: '❤️', de: 'Água, sono, exercício' },
  { k: 'vinculo', n: 'Vínculo', ic: '🐾', de: 'Lua' },
  { k: 'riqueza', n: 'Riqueza', ic: '💰', de: 'Finanças e compras' }
];
export const nomeHab = (k) => HABS.find((h) => h.k === k)?.n || k;

export const CLASSES = [
  { k: 'cavaleiro', n: 'Cavaleiro', ic: '⚔️', hab: 'disciplina', lema: 'Honra a palavra dada todos os dias' },
  { k: 'guardiao', n: 'Guardião', ic: '🏰', hab: 'ordem', lema: 'Mantém o castelo em ordem' },
  { k: 'mago', n: 'Mago', ic: '🔮', hab: 'erudicao', lema: 'Busca o saber nos pergaminhos' },
  { k: 'bardo', n: 'Bardo', ic: '🎻', hab: 'idiomas', lema: 'Fala as línguas de todos os reinos' },
  { k: 'estrategista', n: 'Estrategista', ic: '♞', hab: 'estrategia', lema: 'Pensa três lances à frente' },
  { k: 'monge', n: 'Monge', ic: '🧘', hab: 'vigor', lema: 'Corpo forte, mente serena' },
  { k: 'druida', n: 'Druida', ic: '🌿', hab: 'vinculo', lema: 'Cuida dos seus companheiros' },
  { k: 'mercador', n: 'Mercador', ic: '⚖️', hab: 'riqueza', lema: 'Cada moeda tem seu lugar' }
];
export const classeDe = (k) => CLASSES.find((c) => c.k === k) || null;

export const DIFS = { facil: { n: 'Fácil', xp: 5, dano: 5 }, media: { n: 'Média', xp: 10, dano: 10 }, dificil: { n: 'Difícil', xp: 20, dano: 15 } };

// Fontes de XP além das atividades. lim = quantas vezes por dia (null = sem limite). hab null = a da atividade.
export const FONTES = [
  { k: 'casaFixa', n: 'Tarefa da Casa diária ou semanal', hab: null, xp: 10, lim: null, de: 'Casa', obs: 'habilidade de cada tarefa' },
  { k: 'casaIntervalo', n: 'Tarefa da Casa por intervalo', hab: null, xp: 30, lim: null, de: 'Casa', obs: 'habilidade de cada tarefa' },
  { k: 'agua', n: 'Meta de água', hab: 'vigor', xp: 15, lim: 1, de: 'Saúde' },
  { k: 'sono', n: 'Meta de sono', hab: 'vigor', xp: 15, lim: 1, de: 'Saúde' },
  { k: 'dia90', n: 'Dia com 90% ou mais', hab: 'disciplina', xp: 25, lim: 1, de: 'Rotina' },
  { k: 'semana', n: 'Meta semanal batida', hab: null, xp: 20, lim: null, de: 'Rotina', obs: 'habilidade da atividade' },
  { k: 'bomdia', n: 'Bom dia feito', hab: 'disciplina', xp: 5, lim: 1, de: 'Rotina' },
  { k: 'revisao', n: 'Revisão da noite', hab: 'disciplina', xp: 15, lim: 1, de: 'Rotina' },
  { k: 'diario', n: 'Diário', hab: 'disciplina', xp: 10, lim: 1, de: 'Rotina' },
  { k: 'estudo', n: 'Minuto de estudo', hab: 'erudicao', xp: 1, lim: 120, de: 'Evolução' },
  { k: 'aula', n: 'Aula concluída', hab: 'erudicao', xp: 15, lim: null, de: 'Evolução' },
  { k: 'concluido', n: 'Livro, filme ou série concluído', hab: 'erudicao', xp: 50, lim: null, de: 'Evolução' },
  { k: 'cartas', n: 'Carta de idioma revisada', hab: 'idiomas', xp: 1, lim: 50, de: 'Evolução' },
  { k: 'frase', n: 'Frase no diário em alemão', hab: 'idiomas', xp: 5, lim: 1, de: 'Evolução' },
  { k: 'xadrez', n: 'Treino de xadrez', hab: 'estrategia', xp: 5, lim: 10, de: 'Evolução' },
  { k: 'escovacao', n: 'Escovação da Lua', hab: 'vinculo', xp: 5, lim: 1, de: 'Lua' },
  { k: 'preventivo', n: 'Vacina ou preventivo da Lua', hab: 'vinculo', xp: 15, lim: null, de: 'Lua' },
  { k: 'lanc', n: 'Lançamento ou compra registrada', hab: 'riqueza', xp: 2, lim: 10, de: 'Finanças e Compras' },
  { k: 'banco', n: 'Caixa de entrada do banco revisada', hab: 'riqueza', xp: 10, lim: 1, de: 'Finanças' },
  { k: 'deposito', n: 'Depósito em caixinha', hab: 'riqueza', xp: 10, lim: 3, de: 'Finanças', obs: 'contado ao abrir Finanças' },
  { k: 'mesOrc', n: 'Mês dentro do orçamento', hab: 'riqueza', xp: 100, lim: null, de: 'Finanças', obs: 'contado ao abrir Finanças' }
];
// mesclar padrão com os ajustes do usuário (meta 'jogoCfg': { fontes: { k: { hab, xp } } })
export function fontesCom(cfg) {
  const aj = cfg?.fontes || {};
  return Object.fromEntries(FONTES.map((f) => [f.k, { ...f, hab: aj[f.k]?.hab || f.hab, xp: Number.isFinite(+aj[f.k]?.xp) ? Math.max(0, +aj[f.k].xp) : f.xp }]));
}

export const REGRAS = { bonusClasse: 0.1, outraPessoa: 0.5, vidaMax: 100, tetoDano: 40, vidaPosDesmaio: 50, perdaOuroDesmaio: 0.1,
  semanaFalhou: 15, ameacaDia: 2, orcamentoEstourado: 10, curaAgua: 5, curaSono: 5, curaDia90: 10, corteSequencia: 0.8 };

// Curva: cada nível pede 10% mais que o anterior. Habilidade começa em 100; nível geral em 400.
export const BASE_HAB = 100, BASE_GERAL = 400, FATOR = 1.1;
export function nivelDe(xp, base = BASE_HAB) {
  let n = 1, precisa = base, resto = Math.max(0, xp);
  while (resto >= precisa) { resto -= precisa; n++; precisa = base * FATOR ** (n - 1); }
  return { n, noNivel: Math.floor(resto), precisa: Math.round(precisa), pct: Math.min(100, Math.round(resto / precisa * 100)) };
}

// Habilidade sugerida pelo nome (o usuário confirma na revisão)
const SUG = [
  ['vigor', /[áa]gua|rem[ée]dio|academia|treino|caminhad|corrid|dormir|alongar|exerc/i],
  ['erudicao', /estud|\bler\b|leitura|livro|aula|curso|p[óo]s\b/i],
  ['idiomas', /duolingo|alem[ãa]o|ingl[êe]s|espanhol|idioma/i],
  ['estrategia', /xadrez/i],
  ['vinculo', /\blua\b|passear|ra[çc][ãa]o|pet\b|comedouro/i],
  ['ordem', /arrumar|lavar|limpar|lixo|louça|organizar/i]
];
export function sugerirHab(a) {
  if (a?.agua) return 'vigor';
  if (a?.duo || a?.id === 'duolingo') return 'idiomas';
  if (a?.estudo) return 'erudicao';
  return SUG.find(([, r]) => r.test(a?.nome || ''))?.[0] || 'disciplina';
}
export const habDe = (a) => a?.habilidade || sugerirHab(a);
export const difDe = (a) => (DIFS[a?.dificuldade] ? a.dificuldade : 'media');
// tarefa da Casa: habilidade própria (padrão Ordem; "Lua" no nome sugere Vínculo)
export const habTarefa = (t) => t?.habilidade || (/\blua\b|comedouro|pet\b/i.test(t?.nome || '') ? 'vinculo' : 'ordem');

// XP de uma marcação (aviso "+10 XP · Disciplina" e cálculo)
export function xpDaMarcacao(a, valor, tarefaCasa = null, F = fontesCom(null)) {
  if (valor !== 'f' && valor !== 'o') return null;
  const meio = valor === 'o' ? REGRAS.outraPessoa : 1;
  if (tarefaCasa) return { xp: Math.floor((CA.ehFixa(tarefaCasa) ? F.casaFixa.xp : F.casaIntervalo.xp) * meio), hab: habTarefa(tarefaCasa) };
  if (!a) return null;
  return { xp: Math.floor(DIFS[difDe(a)].xp * meio), hab: habDe(a) };
}

const vivos = (arr) => (arr || []).filter((x) => x && !x.excluido);
const mesDe = (s) => s.slice(0, 7);
const ultimoDiaMes = (m) => { const [a, mm] = m.split('-').map(Number); return `${m}-${String(new Date(a, mm, 0).getDate()).padStart(2, '0')}`; };

// ---------------- XP ----------------
// ctx: { calc, hoje, cfg, classe, marcacoes, atividades, tarefas, sessoes, aulas, leituras, revDia, lDiario, treinos, luaReg, sono, metaSono,
//        diario, revisoes, planos, lancs, compras, imports, riqueza }
export function calcularXP(ctx) {
  const hoje = ctx.hoje || hojeStr(), ev = [], F = fontesCom(ctx.cfg);
  const usados = {};
  // fonte: chave em F (usa xp/hab/limite de lá), ou { hab, xp } direto (atividades)
  const add = (d, k, unidades, rotulo, hab = null, xpDireto = null) => {
    if (!d || d > hoje) return;
    const f = F[k], h = hab || f?.hab; if (!h) return;
    let xp = xpDireto != null ? xpDireto : Math.round((f?.xp || 0) * unidades);
    if (f?.lim != null && xpDireto == null) {
      const cap = f.lim * f.xp, chave = d + '|' + k, ja = usados[chave] || 0;
      xp = Math.min(xp, cap - ja); if (xp <= 0) return;
      usados[chave] = ja + xp;
    }
    if (xp > 0) ev.push({ d, hab: h, xp, fonte: k, rotulo });
  };

  // ---- Rotina ----
  const c = ctx.calc;
  let ini = hoje;
  if (c) {
    const datas = [...vivos(ctx.marcacoes).map((m) => m.data), ...(ctx.atividades || []).map((a) => (a.criadoEm || '').slice(0, 10))].filter(Boolean).sort();
    ini = datas[0] || hoje; if (difDias(hoje, ini) > 730) ini = somaDias(hoje, -730);
    for (let s = ini; s <= hoje; s = somaDias(s, 1)) {
      for (const o of c.ocorrencias(s)) {
        if (o.a.casa) continue; // Casa conta à parte (pelas marcações)
        const st = c.status(o, s);
        if (st !== 'f' && st !== 'o') continue;
        if (o.a.agua) { add(s, 'agua', 1, 'Meta de água'); continue; }
        const r = xpDaMarcacao(o.a, st, null, F); if (r) add(s, 'rotina', 0, o.a.nome + (st === 'o' ? ' (outra pessoa)' : ''), r.hab, r.xp);
      }
      const d = c.dia(s, s === hoje);
      if (d.t && d.f / d.t >= 0.9) add(s, 'dia90', 1, 'Dia com 90% ou mais');
    }
    const ativ = new Map((ctx.atividades || []).map((a) => [a.id, a]));
    for (const m of vivos(ctx.marcacoes)) {
      if (m.hora !== '*' || !(m.valor === 'f' || m.valor === 'o')) continue;
      const a = ativ.get(m.atividadeId); if (!a || a.excluido) continue;
      const r = xpDaMarcacao(a, m.valor, null, F); if (r) add(m.data, 'rotina', 0, a.nome, r.hab, r.xp);
    }
    for (const w of c.semanasFechadas(ini, hoje)) if (w.ok) add(somaDias(w.seg, 6), 'semana', 1, 'Meta semanal: ' + w.a.nome, habDe(w.a));
  }

  // ---- Casa ----
  const tar = new Map((ctx.tarefas || []).map((t) => [t.id, t]));
  for (const m of vivos(ctx.marcacoes)) {
    if (!m.atividadeId?.startsWith('casa:') || !(m.valor === 'f' || m.valor === 'o')) continue;
    const t = tar.get(m.atividadeId.slice(5)) || { freq: 'diaria', nome: 'Tarefa da Casa' };
    const r = xpDaMarcacao(null, m.valor, t, F); add(m.data, CA.ehFixa(t) ? 'casaFixa' : 'casaIntervalo', 0, t.nome + (m.valor === 'o' ? ' (outra pessoa)' : ''), r.hab, r.xp);
  }

  // ---- Evolução ----
  const min = {};
  for (const s of vivos(ctx.sessoes)) min[s.data] = (min[s.data] || 0) + (s.minutos || 0);
  for (const [d, m] of Object.entries(min)) add(d, 'estudo', m, `Estudo (${m} min)`);
  for (const a of vivos(ctx.aulas)) if (a.concluida && a.concluidaEm) add(a.concluidaEm, 'aula', 1, 'Aula concluída');
  for (const l of vivos(ctx.leituras)) if (l.status === 'concluido' && l.fim) add(l.fim.slice(0, 10), 'concluido', 1, 'Concluído: ' + (l.titulo || ''));
  for (const r of vivos(ctx.revDia)) add(r.data, 'cartas', r.total || 0, `${r.total || 0} cartas revisadas`);
  for (const f of vivos(ctx.lDiario)) add((f.data || '').slice(0, 10), 'frase', 1, 'Frase em alemão');
  for (const t of vivos(ctx.treinos)) if (t.tipo !== 'manual') add(t.data, 'xadrez', 1, 'Treino de xadrez');

  // ---- Lua (passeios vêm pela atividade da Rotina) ----
  for (const r of vivos(ctx.luaReg)) {
    if (r.tipo === 'escovacao') add(r.data, 'escovacao', 1, 'Escovação da Lua');
    else if (r.tipo === 'aplicacao') add(r.data, 'preventivo', 1, r.nome || 'Vacina ou preventivo');
  }

  // ---- Saúde: sono ----
  for (const d of diasSonoOk(ctx.sono, ctx.metaSono)) add(d, 'sono', 1, 'Meta de sono');

  // ---- Bom dia, Diário, Revisão ----
  for (const [d, p] of Object.entries(ctx.planos || {})) if (p && p.acordei && !p.previsto && !p.dispensado) add(d, 'bomdia', 1, 'Bom dia');
  for (const x of vivos(ctx.diario)) add(x.data, 'diario', 1, 'Diário');
  for (const d of ctx.revisoes || []) add(d, 'revisao', 1, 'Revisão da noite');

  // ---- Finanças e Compras (só datas e contagens) ----
  for (const l of vivos(ctx.lancs)) add(l.data, 'lanc', 1, 'Lançamento registrado');
  for (const x of vivos(ctx.compras)) if (x.status !== 'aberta' && x.data) add(x.data, 'lanc', 1, 'Compra registrada');
  for (const x of vivos(ctx.imports)) if ((x.status === 'confirmado' || x.status === 'ignorado') && x.atualizadoEm) add(x.atualizadoEm.slice(0, 10), 'banco', 1, 'Caixa de entrada do banco revisada');
  const R = ctx.riqueza || {};
  for (const [d, n] of Object.entries(R.dep || {})) add(d, 'deposito', n, `Depósito em caixinha${n > 1 ? ' (' + n + ')' : ''}`);
  for (const [m, x] of Object.entries(R.meses || {})) if (x.dentro) add(ultimoDiaMes(m), 'mesOrc', 1, 'Mês dentro do orçamento');

  // ---- totais ----
  const bruto = Object.fromEntries(HABS.map((h) => [h.k, 0]));
  for (const e of ev) bruto[e.hab] = (bruto[e.hab] || 0) + e.xp;
  const habClasse = classeDe(ctx.classe)?.hab;
  const porHab = { ...bruto };
  if (habClasse) porHab[habClasse] = Math.round(bruto[habClasse] * (1 + REGRAS.bonusClasse));
  const total = Object.values(porHab).reduce((a, b) => a + b, 0);
  const deHoje = ev.filter((e) => e.d === hoje);
  return {
    porHab, total, geral: nivelDe(total, BASE_GERAL), ini,
    habs: HABS.map((h) => ({ ...h, xp: porHab[h.k], nivel: nivelDe(porHab[h.k]), classe: h.k === habClasse })),
    hoje: deHoje, xpHoje: deHoje.reduce((a, e) => a + e.xp, 0), eventos: ev
  };
}

function diasSonoOk(sono, metaSono = 480) {
  const ok = new Set();
  for (const n of vivos(sono)) {
    if (!n.levantou || !n.data || !n.deitou) continue;
    if ((new Date(n.levantou) - new Date(n.deitou)) / 60000 >= metaSono) ok.add(n.data);
  }
  return ok;
}

// ---------------- vida, sequência, desmaio e ouro ----------------
// Dano de um dia fecha à meia-noite; ontem ainda pode ser corrigido (o recálculo devolve a vida).
export function calcularVida(ctx, xp) {
  const c = ctx.calc, hoje = ctx.hoje || hojeStr(), heroi = ctx.heroi;
  const vazio = { vida: REGRAS.vidaMax, previsto: 0, curaHoje: 0, seq: 0, melhorSeq: 0, desmaios: [], ouro: 0, ouroHoje: 0, dias: [] };
  if (!c) return vazio;
  const criado = heroi?.criadoEm ? heroi.criadoEm.slice(0, 10) : null;
  const tarefas = vivos(ctx.tarefas), feitas = CA.feitasPor(vivos(ctx.marcacoes));
  const tarPorId = new Map((ctx.tarefas || []).map((t) => [t.id, t]));
  const sonoOk = diasSonoOk(ctx.sono, ctx.metaSono);
  // semanas fechadas que falharam: dano no sábado
  const semFalha = {};
  for (const w of c.semanasFechadas(xp.ini || hoje, hoje)) if (!w.ok) { const d = somaDias(w.seg, 6); semFalha[d] = (semFalha[d] || 0) + 1; }
  // Lua: dias de atraso de vacinas/preventivos (pela história das aplicações + o atraso atual)
  const luaAtraso = {};
  const marcaAtraso = (de, ate) => { for (let s = de; s <= ate; s = somaDias(s, 1)) luaAtraso[s] = (luaAtraso[s] || 0) + 1; };
  for (const r of vivos(ctx.luaReg)) if (r.tipo === 'aplicacao' && r.proxAntes && r.data > r.proxAntes) marcaAtraso(somaDias(r.proxAntes, 1), somaDias(r.data, -1));
  for (const p of vivos(ctx.luaPlanos)) if (p.ativo !== false && p.cat !== 'remedio' && p.proxima && p.proxima < hoje) marcaAtraso(somaDias(p.proxima, 1), hoje);
  const meses = ctx.riqueza?.meses || {};

  const danoDe = (o) => o.a.casa ? DIFS[(o.t || tarPorId.get(o.a.id.slice(5)))?.dificuldade || 'media'].dano : DIFS[difDe(o.a)].dano;
  function diaJogo(s) {
    const ehHoje = s === hoje;
    if (c.viagemEm(s) || c.antesDoInicio(s)) return { dano: 0, prev: 0, cura: 0, semDano: true };
    let dano = 0, prev = 0, cura = 0;
    for (const o of c.ocorrencias(s)) {
      const st = c.status(o, s);
      if (o.a.agua) { if (st === 'f') cura += REGRAS.curaAgua; continue; }
      if (st === 'n') dano += danoDe(o); else if (ehHoje && st === 'p') prev += danoDe(o);
    }
    dano += (semFalha[s] || 0) * REGRAS.semanaFalhou;
    // Casa: tarefas por intervalo atrasadas (o dia do vencimento já conta como atividade não feita)
    for (const t of tarefas) {
      if (CA.ehFixa(t) || (t.desde || '') > s || (t.pausadaEm && s >= t.pausadaEm)) continue;
      const f = feitas[t.id] || [];
      if (f.some((x) => x.data === s)) continue;
      const v = CA.vencimento(t, f, s);
      if (v < s) { if (ehHoje) prev += REGRAS.ameacaDia; else dano += REGRAS.ameacaDia; }
    }
    const lua = (luaAtraso[s] || 0) * REGRAS.ameacaDia; if (ehHoje) prev += lua; else dano += lua;
    if (s.slice(8) === '01') { const m = meses[mesDe(somaDias(s, -1))]; if (m?.estouradas) dano += m.estouradas * REGRAS.orcamentoEstourado; }
    if (sonoOk.has(s)) cura += REGRAS.curaSono;
    const d = c.dia(s, ehHoje); if (d.t && d.f / d.t >= 0.9) cura += REGRAS.curaDia90;
    return { dano, prev, cura };
  }

  // ouro por dia (metade do XP, sem bônus de classe), só a partir da criação do herói
  const ouroDia = {};
  if (criado) for (const e of xp.eventos) if (e.d >= criado) ouroDia[e.d] = (ouroDia[e.d] || 0) + Math.floor(e.xp / 2);
  const gastoDia = {};
  for (const g of vivos(ctx.gastos)) gastoDia[g.data] = (gastoDia[g.data] || 0) + Math.max(0, +g.ouro || 0);

  // replay: vida e ouro desde a criação; sequência em todo o histórico
  let vida = REGRAS.vidaMax, ouro = 0, seq = 0, melhorSeq = 0, previsto = 0, curaHoje = 0;
  const desmaios = [], dias = [];
  const inicioSeq = xp.ini || hoje, inicio = criado && criado < inicioSeq ? criado : inicioSeq;
  for (let s = inicio; s <= hoje; s = somaDias(s, 1)) {
    const ativo = criado && s >= criado, ehHoje = s === hoje;
    let desmaiou = false, j = null;
    if (ativo) {
      j = diaJogo(s);
      ouro += (ouroDia[s] || 0) - (gastoDia[s] || 0); if (ouro < 0) ouro = 0;
      if (ehHoje) { previsto = s === criado ? 0 : Math.min(REGRAS.tetoDano, j.dano + j.prev); curaHoje = j.cura; }
      else {
        const dano = s === criado ? 0 : Math.min(REGRAS.tetoDano, j.dano); // o dia da criação não dá dano
        vida -= dano;
        if (vida <= 0) { desmaiou = true; desmaios.push(s); ouro -= Math.floor(ouro * REGRAS.perdaOuroDesmaio); vida = REGRAS.vidaPosDesmaio; }
        else vida = Math.min(REGRAS.vidaMax, vida + j.cura);
        dias.push({ d: s, vida, dano, cura: desmaiou ? 0 : j.cura, desmaio: desmaiou, semDano: !!j.semDano });
      }
    }
    // sequência: dias com 80% ou mais; viagem e teste não contam nem quebram; hoje só soma (não quebra)
    if (!c.viagemEm(s) && !c.antesDoInicio(s)) {
      const d = c.dia(s, ehHoje);
      if (d.t) { const ok = d.f / d.t >= REGRAS.corteSequencia; if (ok) seq++; else if (!ehHoje) seq = 0; }
    }
    if (desmaiou) seq = 0;
    melhorSeq = Math.max(melhorSeq, seq);
  }
  return { vida, previsto, curaHoje, seq, melhorSeq, desmaios, ouro, ouroHoje: ouroDia[hoje] || 0, dias: dias.slice(-30), diaCriacao: criado === hoje };
}

// ---------------- herói e gastos ----------------
export async function salvarHeroi(h) {
  const atual = await db.jHeroi.get('heroi');
  await db.jHeroi.put({ id: 'heroi', criadoEm: atual?.criadoEm || hojeStr(), ...atual, nome: (h.nome || '').trim() || 'Herói', classe: h.classe, atualizadoEm: agora(), excluido: false });
}
export async function registrarGasto(ouro, descricao) { await db.jGastos.add({ id: uid(), data: hojeStr(), ouro: Math.max(0, Math.round(ouro)), descricao, atualizadoEm: agora(), excluido: false }); }
export async function salvarCfg(fontes) { await db.meta.put({ chave: 'jogoCfg', fontes: JSON.parse(JSON.stringify(fontes)), atualizadoEm: agora() }); }

// Resumo de Finanças para o jogo (só contagens): depósitos em caixinha por dia e meses dentro/fora do orçamento.
// Chamado por Finanças quando aberta (os valores ficam cifrados; aqui só entram números de ocorrências).
export function resumoRiqueza({ lancs, categorias, finDoMes, inicio, hoje = hojeStr(), addMes }) {
  const dep = {};
  for (const l of vivos(lancs)) if (!l._bloq && l.tipo === 'transf' && l.para?.caixinhaId && l.data) dep[l.data] = (dep[l.data] || 0) + 1;
  const meses = {};
  const temOrc = vivos(categorias).some((c) => c.orcamento > 0);
  const datas = vivos(lancs).map((l) => l.data).filter(Boolean).sort();
  let m = mesDe(inicio || datas[0] || hoje); const atual = mesDe(hoje);
  if (temOrc) for (let i = 0; m < atual && i < 36; m = addMes(m, 1), i++) {
    const cats = (finDoMes(m).categoriasV || []).filter((c) => c.orcamento > 0);
    const estouradas = cats.filter((c) => c.total > c.orcamento).length;
    meses[m] = { estouradas, dentro: cats.length > 0 && estouradas === 0 };
  }
  return { dep, meses };
}
export async function gravarRiqueza(r) {
  const atual = await db.meta.get('jogoRiqueza');
  const novo = JSON.stringify({ dep: r.dep, meses: r.meses });
  if (atual && JSON.stringify({ dep: atual.dep, meses: atual.meses }) === novo) return;
  await db.meta.put({ chave: 'jogoRiqueza', dep: r.dep, meses: r.meses, atualizadoEm: agora() });
}

// ---------------- dados vivos (usar dentro de setup) ----------------
export function jogoVivo(calcRef) {
  const q = (t) => vivo(() => db.table(t).toArray(), []);
  const T = {
    marcacoes: q('marcacoes'), atividades: q('atividades'), tarefas: q('casaTarefas'), sessoes: q('sessoes'), aulas: q('aulas'), leituras: q('pLeituras'),
    revDia: q('lRevDia'), lDiario: q('lDiario'), treinos: q('xTreinos'), luaReg: q('luaReg'), luaPlanos: q('luaPlanos'), sono: q('sSono'), diario: q('diario'),
    lancs: q('fLanc'), compras: q('cmCompras'), imports: q('fImport'), gastos: q('jGastos')
  };
  const heroi = vivo(() => db.jHeroi.get('heroi'), null);
  const metaSono = vivo(async () => (await db.meta.get('sonoMeta'))?.minutos || 480, 480);
  const metaJ = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('revisao-') || m.chave.startsWith('diaPlano-') || m.chave.startsWith('jogo')).toArray()).map((m) => [m.chave, m])), {});
  return computed(() => {
    const M = metaJ.value, revisoes = [], planos = {};
    for (const [k, v] of Object.entries(M)) {
      if (k.startsWith('revisao-') && v.feita) revisoes.push(k.slice(8));
      else if (k.startsWith('diaPlano-')) planos[k.slice(9)] = v;
    }
    const h = heroi.value && !heroi.value.excluido ? heroi.value : null;
    const ctx = { calc: calcRef.value, hoje: hojeStr(), metaSono: metaSono.value, revisoes, planos, classe: h?.classe || null, heroi: h, cfg: M.jogoCfg, riqueza: M.jogoRiqueza };
    for (const [k, r] of Object.entries(T)) ctx[k] = r.value;
    const xp = calcularXP(ctx);
    return { ...xp, ...calcularVida(ctx, xp), heroi: h, classe: classeDe(h?.classe), cfg: M.jogoCfg || null, revisado: (M.jogoRevisao?.v || 0) >= 2 };
  });
}
