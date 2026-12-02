// Motor do jogo (RPG medieval): XP por habilidade e nível geral, calculados a partir do que o app já registra.
// Nada de XP fica salvo: tudo é recalculado dos mesmos dados sincronizados (desmarcar tira o XP; aparelhos sempre batem).
// Valores aprovados em 02/12/2026 (doc "Etapa 2 — Motor do jogo"). Ajuste aqui, num lugar só.
import { computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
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
  { k: 'cavaleiro', n: 'Cavaleiro', hab: 'disciplina' }, { k: 'guardiao', n: 'Guardião', hab: 'ordem' },
  { k: 'mago', n: 'Mago', hab: 'erudicao' }, { k: 'bardo', n: 'Bardo', hab: 'idiomas' },
  { k: 'estrategista', n: 'Estrategista', hab: 'estrategia' }, { k: 'monge', n: 'Monge', hab: 'vigor' },
  { k: 'druida', n: 'Druida', hab: 'vinculo' }, { k: 'mercador', n: 'Mercador', hab: 'riqueza' }
];

export const DIFS = { facil: { n: 'Fácil', xp: 5, dano: 5 }, media: { n: 'Média', xp: 10, dano: 10 }, dificil: { n: 'Difícil', xp: 20, dano: 15 } };

// XP de cada fonte e limites por dia (em XP)
export const VAL = {
  casaFixa: 10, casaIntervalo: 30, semanaBonus: 20, agua: 15, dia90: 25,
  escovacao: 5, preventivo: 15,
  estudoMin: 1, estudoCap: 120, aula: 15, concluido: 50,
  carta: 1, cartaCap: 50, fraseDe: 5, fraseCap: 5, xadrez: 5, xadrezCap: 50,
  sono: 15, bomDia: 5, diario: 10, revisao: 15,
  lanc: 2, lancCap: 20, banco: 10,
  bonusClasse: 0.1, outraPessoa: 0.5
};

// Curva: cada nível pede 10% mais que o anterior. Habilidade começa em 100; nível geral em 400.
export const BASE_HAB = 100, BASE_GERAL = 400, FATOR = 1.1;
export function nivelDe(xp, base = BASE_HAB) {
  let n = 1, precisa = base, resto = Math.max(0, xp);
  while (resto >= precisa) { resto -= precisa; n++; precisa = base * FATOR ** (n - 1); }
  return { n, noNivel: Math.floor(resto), precisa: Math.round(precisa), pct: Math.min(100, Math.round(resto / precisa * 100)) };
}

// Habilidade sugerida pelo nome (o usuário confirma na revisão inicial)
const SUG = [
  ['vigor', /[áa]gua|rem[ée]dio|academia|treino|caminhad|corrid|dormir|alongar|exerc/i],
  ['erudicao', /estud|\bler\b|leitura|livro|aula|curso|p[óo]s\b/i],
  ['idiomas', /duolingo|alem[ãa]o|ingl[êe]s|espanhol|idioma/i],
  ['estrategia', /xadrez/i],
  ['vinculo', /\blua\b|passear|ra[çc][ãa]o|pet\b/i],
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

// XP de uma marcação (para o aviso "+10 XP · Disciplina" ao marcar)
export function xpDaMarcacao(a, valor, tarefaCasa = null) {
  if (valor !== 'f' && valor !== 'o') return null;
  const meio = valor === 'o' ? VAL.outraPessoa : 1;
  if (tarefaCasa) return { xp: Math.floor((CA.ehFixa(tarefaCasa) ? VAL.casaFixa : VAL.casaIntervalo) * meio), hab: 'ordem' };
  if (!a) return null;
  return { xp: Math.floor(DIFS[difDe(a)].xp * meio), hab: habDe(a) };
}

// ---------------- cálculo ----------------
// ctx: { calc, hoje, marcacoes, tarefas (casa), sessoes, aulas, leituras, revDia, lDiario, treinos, luaReg, sono, metaSono,
//        diario, revisoes (Set de datas), planos ({data: plano}), lancs, compras, imports, classe }
export function calcularXP(ctx) {
  const hoje = ctx.hoje || hojeStr(), ev = [];
  const porDiaFonte = {}; // limites diários
  const add = (d, hab, xp, fonte, rotulo, cap = null) => {
    if (!d || d > hoje || !(xp > 0)) return;
    if (cap != null) {
      const k = d + '|' + fonte, ja = porDiaFonte[k] || 0;
      xp = Math.min(xp, cap - ja); if (xp <= 0) return;
      porDiaFonte[k] = ja + xp;
    }
    ev.push({ d, hab, xp, fonte, rotulo });
  };
  const vivos = (arr) => (arr || []).filter((x) => x && !x.excluido);

  // ---- Rotina (atividades + água + dia ≥ 90%) ----
  const c = ctx.calc;
  if (c) {
    const datas = [...vivos(ctx.marcacoes).map((m) => m.data), ...(ctx.atividades || []).map((a) => (a.criadoEm || '').slice(0, 10))].filter(Boolean).sort();
    let ini = datas[0] || hoje; if (difDias(hoje, ini) > 730) ini = somaDias(hoje, -730);
    for (let s = ini; s <= hoje; s = somaDias(s, 1)) {
      for (const o of c.ocorrencias(s)) {
        if (o.a.casa) continue; // Casa conta à parte (pelas marcações)
        const st = c.status(o, s);
        if (st !== 'f' && st !== 'o') continue;
        if (o.a.agua) { add(s, 'vigor', VAL.agua, 'agua', 'Meta de água'); continue; }
        const r = xpDaMarcacao(o.a, st); if (r) add(s, r.hab, r.xp, 'rotina', o.a.nome + (st === 'o' ? ' (outra pessoa)' : ''));
      }
      const d = c.dia(s, s === hoje);
      if (d.t && d.f / d.t >= 0.9) add(s, 'disciplina', VAL.dia90, 'dia90', 'Dia com 90% ou mais');
    }
    // semanais ("+ Fiz"): cada marcação da semana + bônus quando a semana fecha batendo a meta
    const ativ = new Map((ctx.atividades || []).map((a) => [a.id, a]));
    for (const m of vivos(ctx.marcacoes)) {
      if (m.hora !== '*' || !(m.valor === 'f' || m.valor === 'o')) continue;
      const a = ativ.get(m.atividadeId); if (!a || a.excluido) continue;
      const r = xpDaMarcacao(a, m.valor); if (r) add(m.data, r.hab, r.xp, 'rotina', a.nome);
    }
    for (const w of c.semanasFechadas(ini, hoje)) if (w.ok) add(somaDias(w.seg, 6), habDe(w.a), VAL.semanaBonus, 'semana', 'Meta semanal: ' + w.a.nome);
  }

  // ---- Casa ----
  const tar = new Map((ctx.tarefas || []).map((t) => [t.id, t]));
  for (const m of vivos(ctx.marcacoes)) {
    if (!m.atividadeId?.startsWith('casa:') || !(m.valor === 'f' || m.valor === 'o')) continue;
    const t = tar.get(m.atividadeId.slice(5)) || { freq: 'diaria', nome: 'Tarefa da Casa' };
    const r = xpDaMarcacao(null, m.valor, t); add(m.data, 'ordem', r.xp, 'casa', t.nome);
  }

  // ---- Erudição ----
  const min = {};
  for (const s of vivos(ctx.sessoes)) min[s.data] = (min[s.data] || 0) + (s.minutos || 0);
  for (const [d, m] of Object.entries(min)) add(d, 'erudicao', Math.round(m * VAL.estudoMin), 'estudo', `Estudo (${m} min)`, VAL.estudoCap);
  for (const a of vivos(ctx.aulas)) if (a.concluida && a.concluidaEm) add(a.concluidaEm, 'erudicao', VAL.aula, 'aula', 'Aula concluída');
  for (const l of vivos(ctx.leituras)) if (l.status === 'concluido' && l.fim) add(l.fim.slice(0, 10), 'erudicao', VAL.concluido, 'concluido', 'Concluído: ' + (l.titulo || l.nome || ''));

  // ---- Idiomas (Duolingo vem pela atividade da Rotina) ----
  for (const r of vivos(ctx.revDia)) add(r.data, 'idiomas', (r.total || 0) * VAL.carta, 'cartas', `${r.total || 0} cartas revisadas`, VAL.cartaCap);
  for (const f of vivos(ctx.lDiario)) add((f.data || '').slice(0, 10), 'idiomas', VAL.fraseDe, 'frase', 'Frase em alemão', VAL.fraseCap);

  // ---- Estratégia ----
  for (const t of vivos(ctx.treinos)) if (t.tipo !== 'manual') add(t.data, 'estrategia', VAL.xadrez, 'xadrez', 'Treino de xadrez', VAL.xadrezCap);

  // ---- Vínculo (passeios vêm pela atividade da Rotina) ----
  for (const r of vivos(ctx.luaReg)) {
    if (r.tipo === 'escovacao') add(r.data, 'vinculo', VAL.escovacao, 'escovacao', 'Escovação da Lua', VAL.escovacao);
    else if (r.tipo === 'aplicacao') add(r.data, 'vinculo', VAL.preventivo, 'preventivo', r.nome || 'Vacina ou preventivo');
  }

  // ---- Vigor: sono ----
  const metaSono = ctx.metaSono || 480;
  for (const n of vivos(ctx.sono)) {
    if (!n.levantou || !n.data) continue;
    const dur = (new Date(n.levantou) - new Date(n.deitou)) / 60000;
    if (dur >= metaSono) add(n.data, 'vigor', VAL.sono, 'sono', 'Meta de sono', VAL.sono);
  }

  // ---- Disciplina: Bom dia, Diário, Revisão ----
  for (const [d, p] of Object.entries(ctx.planos || {})) if (p && p.acordei && !p.previsto && !p.dispensado) add(d, 'disciplina', VAL.bomDia, 'bomdia', 'Bom dia', VAL.bomDia);
  for (const x of vivos(ctx.diario)) add(x.data, 'disciplina', VAL.diario, 'diario', 'Diário', VAL.diario);
  for (const d of ctx.revisoes || []) add(d, 'disciplina', VAL.revisao, 'revisao', 'Revisão da noite', VAL.revisao);

  // ---- Riqueza (só datas e status: funciona com Finanças trancada) ----
  for (const l of vivos(ctx.lancs)) add(l.data, 'riqueza', VAL.lanc, 'lanc', 'Lançamento registrado', VAL.lancCap);
  for (const x of vivos(ctx.compras)) if (x.status !== 'aberta' && x.data) add(x.data, 'riqueza', VAL.lanc, 'lanc', 'Compra registrada', VAL.lancCap);
  for (const x of vivos(ctx.imports)) if ((x.status === 'confirmado' || x.status === 'ignorado') && x.atualizadoEm) add(x.atualizadoEm.slice(0, 10), 'riqueza', VAL.banco, 'banco', 'Caixa de entrada do banco revisada', VAL.banco);

  // ---- totais ----
  const bruto = Object.fromEntries(HABS.map((h) => [h.k, 0]));
  for (const e of ev) bruto[e.hab] = (bruto[e.hab] || 0) + e.xp;
  const habClasse = CLASSES.find((x) => x.k === ctx.classe)?.hab;
  const porHab = { ...bruto };
  if (habClasse) porHab[habClasse] = Math.round(bruto[habClasse] * (1 + VAL.bonusClasse));
  const total = Object.values(porHab).reduce((a, b) => a + b, 0);
  const deHoje = ev.filter((e) => e.d === hoje);
  return {
    porHab, total, geral: nivelDe(total, BASE_GERAL),
    habs: HABS.map((h) => ({ ...h, xp: porHab[h.k], nivel: nivelDe(porHab[h.k]), classe: h.k === habClasse })),
    hoje: deHoje, xpHoje: deHoje.reduce((a, e) => a + e.xp, 0), eventos: ev
  };
}

// ---------------- dados vivos (usar dentro de setup) ----------------
export function jogoVivo(calcRef) {
  const q = (t) => vivo(() => db.table(t).toArray(), []);
  const T = {
    marcacoes: q('marcacoes'), atividades: q('atividades'), tarefas: q('casaTarefas'), sessoes: q('sessoes'), aulas: q('aulas'), leituras: q('pLeituras'),
    revDia: q('lRevDia'), lDiario: q('lDiario'), treinos: q('xTreinos'), luaReg: q('luaReg'), sono: q('sSono'), diario: q('diario'),
    lancs: q('fLanc'), compras: q('cmCompras'), imports: q('fImport')
  };
  const metaSono = vivo(async () => (await db.meta.get('sonoMeta'))?.minutos || 480, 480);
  const metaJ = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('revisao-') || m.chave.startsWith('diaPlano-') || m.chave === 'jogoRevisao').toArray()).map((m) => [m.chave, m])), {});
  return computed(() => {
    const M = metaJ.value, revisoes = [], planos = {};
    for (const [k, v] of Object.entries(M)) {
      if (k.startsWith('revisao-') && v.feita) revisoes.push(k.slice(8));
      else if (k.startsWith('diaPlano-')) planos[k.slice(9)] = v;
    }
    const ctx = { calc: calcRef.value, hoje: hojeStr(), metaSono: metaSono.value, revisoes, planos, classe: null };
    for (const [k, r] of Object.entries(T)) ctx[k] = r.value;
    return { ...calcularXP(ctx), revisado: !!M.jogoRevisao?.feita };
  });
}
