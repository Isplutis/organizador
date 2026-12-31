// Regras da Rotina + Água (sem interface).
import { db, uid, agora } from '../db.js';
import { rechavear } from './passos-servico.js';

// ---------- Datas (sempre texto 'AAAA-MM-DD', no fuso local) ----------
const z = (n) => String(n).padStart(2, '0');
export const ds = (d) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const pd = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12);
export const hojeStr = () => ds(new Date());
export const somaDias = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
export const difDias = (a, b) => Math.round((pd(a) - pd(b)) / 864e5);
export const segundaDe = (s) => somaDias(s, -((pd(s).getDay() + 6) % 7));
// a semana da Rotina começa no domingo; Estudos continua de segunda a domingo
export const inicioSemana = (s) => somaDias(s, -pd(s).getDay());
export const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

// Versão válida numa data (edições valem de "desde" em diante)
// 3 prioridades sorteadas (v2.6.0, pedido de 13/12): sem escolha manual, valem as 3 primeiras pela ordem de um sorteio fixo do dia
// (mesmo resultado em qualquer aparelho e ao reabrir; tirar uma atividade da lista só troca essa).
const hashDia = (t) => { let h = 2166136261; for (const c of t) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const sortearPrioridades = (dia, ids) => [...ids].sort((a, b) => hashDia(dia + '|' + a) - hashDia(dia + '|' + b)).slice(0, 3);
export const prioridadesDe = (plano, dia, ids) => (plano?.prioridades?.length ? plano.prioridades : sortearPrioridades(dia, ids));
export function versaoEm(versoes, s) {
  let v = null;
  for (const x of versoes || []) if (x.desde <= s && (!v || x.desde >= v.desde)) v = x;
  return v;
}
// Pausas: períodos em que a atividade ficou desativada e depois foi reativada (não contam como falha)
const emPausa = (a, ini, fim = ini) => (a.pausas || []).some((p) => p.de <= fim && ini < p.ate);
const ativaEm = (a, s) => !a.excluido && a.criadoEm <= s && (!a.desativadoEm || s < a.desativadoEm) && !emPausa(a, s);
// Cor pastel de cada hábito (v2.15.0): a escolhida no cadastro, senão a do mapa abaixo, senão uma da paleta pelo id
export const PASTEIS = ['#FFD3A0', '#F7DDB0', '#A9D8F2', '#F6C7A6', '#CDE7A6', '#BCD0F4', '#B6E7C6', '#D5C4F2', '#F3C7A0', '#CBBEF4', '#A7E1DF', '#E3CBF2', '#A3D9C2', '#F5C3D2', '#F2D0DD', '#EAD5BE', '#D9CEF6', '#F0D4B8', '#E8C5EA'];
const COR_ID = { 'r27-acordar': '#FFD3A0', 'r27-cama': '#F7DDB0', 'r27-cafe': '#F6C7A6', 'r27-fruta': '#CDE7A6', 'r27-creatina': '#BCD0F4', 'r27-detox': '#B6E7C6', 'r27-pos': '#D5C4F2',
  'r27-abrir': '#F3C7A0', 'r27-foco': '#CBBEF4', 'r27-patrulha': '#A7E1DF', 'r27-noite': '#E3CBF2', 'r27-futebol': '#A3D9C2', 'r27-fogueira': '#F5C3D2', 'lua-passeio': '#F2D0DD',
  'r27-lixo': '#E0CDB6', 'r27-duo': '#D9CEF6', 'r27-luzes': '#F0D4B8', 'r27-ler': '#E8C5EA', 'r27-mapa': '#EBCBA4', 'r27-xadrez': '#DCD3F0', 'r27-lixo3': '#E0CDB6', 'r27-ronda': '#EAD5BE' };
export const corDe = (a) => a.cor || COR_ID[a.id] || (a.agua ? '#A9D8F2' : PASTEIS[[...String(a.id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PASTEIS.length]);

// ---------- Cálculo (a partir dos dados carregados) ----------
// inicio: "Início da contagem" — dias antes dele aparecem e podem ser marcados, mas não contam em % nem falhas
import { aplicarPlano } from './dia-servico.js';
import { ehFolga, DO_TRABALHO } from './folgas.js';
import * as CA from './casa-servico.js';
const METAS_NO_RADIO = '2026-12-29';
export function criarCalc({ atividades, marcacoes, agua, cfg, hoje, viagens = [], estudoDias = new Set(), inicio = '', planos = {}, diaCfg = null, casa = null }) {
  const antesDoInicio = (s) => !!inicio && s < inicio;
  const marc = new Map(), marcEm = new Map(), motivos = new Map(), sem = {}, litrosDia = {};
  for (const m of marcacoes) {
    if (!m.valor) continue;
    if (m.hora === '*') (sem[m.atividadeId] ||= []).push(m.data);
    else { marc.set(m.id, m.valor); marcEm.set(m.id, m.atualizadoEm); if (m.motivo) motivos.set(m.id, m.motivo); }
  }
  for (const r of agua) if (!r.excluido) litrosDia[r.data] = (litrosDia[r.data] || 0) + r.ml / 1000;
  const litros = (s) => Math.round((litrosDia[s] || 0) * 1000) / 1000;
  const cfgEm = (s) => versaoEm(cfg.versoes, s) || { meta: 3, limiar: 2.5 };
  const fora = casa?.periodos || [], ligacoes = new Map();
  // com a Lavinia fora, o tempo livre vira ligação; `base` guarda a atividade de verdade, para editar
  const ligacao = (a) => { if (!ligacoes.has(a)) ligacoes.set(a, { ...a, nome: 'Ligação com a Lavinia', avisos: {}, base: a }); return ligacoes.get(a); };
  const casaFeitas = casa ? CA.feitasPor(marcacoes) : {};
  const vivas = atividades.filter((a) => !a.excluido);
  const fixas = vivas.filter((a) => a.tipo === 'fixo');
  const semanais = vivas.filter((a) => a.tipo === 'semanal');
  const vSem = (a, s) => versaoEm(a.versoes, s) || a.versoes[0] || {};
  const ehAleatoria = (a, s) => !!vSem(a, s).aleatoria;
  const trips = viagens.filter((v) => !v.excluido);
  const viagemEm = (s) => trips.find((v) => v.inicio <= s && s <= v.fim) || null;
  const feito = (st) => st === 'f' || st === 'o';

  // ---- Atividades aleatórias: dias sorteados por semana (mesmo resultado em qualquer aparelho) ----
  // Regras (1x a 3x): sem dias seguidos; intervalo máximo G = arred. p/ cima(7/X) (1x/semana: livre).
  // 4x ou mais: dias sorteados livremente (dias seguidos permitidos).
  const memo = new Map();
  function diasAleatorios(a, seg) {
    const k = a.id + seg;
    if (memo.has(k)) return memo.get(k);
    const segIni = inicioSemana(a.criadoEm);
    let X = Math.min(7, vSem(a, seg).vezes || 1);
    const G = X === 1 ? 13 : Math.ceil(7 / X);
    const ant = seg > segIni ? diasAleatorios(a, somaDias(seg, -7)) : [];
    const ultimo = ant.length ? difDias(ant[ant.length - 1], seg) : null; // negativo (dias antes desta segunda)
    const minIdx = seg === segIni ? difDias(a.criadoEm, seg) : 0;
    const combos = (n) => { const r = []; const f = (i, acc) => { if (acc.length === n) { r.push([...acc]); return; } for (let j = i; j < 7; j++) { acc.push(j); f(j + 1, acc); acc.pop(); } }; f(minIdx, []); return r; };
    const valido = (c, comAnterior) => {
      if (X >= 4) return true;
      for (let i = 1; i < c.length; i++) { const g = c[i] - c[i - 1]; if (g < 2 || g > G) return false; }
      if (ultimo != null) { const g = c[0] - ultimo; if (g < 2 || (comAnterior && g > G)) return false; }
      // olha a semana seguinte: o último dia precisa permitir que ela respeite o intervalo máximo
      if (comAnterior && X > 1 && c[c.length - 1] < 7 - G) return false;
      return true;
    };
    let ok = [];
    for (let n = X; n >= 1 && !ok.length; n--) { const cs = combos(n); ok = cs.filter((c) => valido(c, true)); if (!ok.length) ok = cs.filter((c) => valido(c, false)); }
    const sorteio = ok.length ? ok[Math.floor(hashNum(k) * ok.length)] : [];
    const res = sorteio.map((i) => somaDias(seg, i));
    memo.set(k, res);
    return res;
  }

  function ocorrencias(s) {
    const dow = pd(s).getDay(), r = [], trip = viagemEm(s), folga = ehFolga(s);
    for (const a of fixas) {
      if (!ativaEm(a, s) || (folga && DO_TRABALHO.includes(a.id))) continue;
      const hs = versaoEm(a.versoes, s)?.horarios?.[dow];
      if (!hs) continue;
      (hs.length ? hs.map((h) => CA.horaSemEla(a.id, h, fora, s)) : [null]).forEach((h) => r.push({ a: a.id === 'r27-fogueira' && CA.ligacaoEm(fora, s) ? ligacao(a) : a, hora: h || '', id: `${s}|${a.id}|${h || ''}`, ...(a.opcionais?.includes(h) ? { opc: true } : {}) }));
    }
    for (const a of semanais) {
      if (!ativaEm(a, s) || !ehAleatoria(a, s) || s > hoje) continue; // futuro fica em segredo
      if (diasAleatorios(a, inicioSemana(s)).includes(s)) r.push({ a, hora: '', id: `${s}|${a.id}|`, surpresa: true });
    }
    if (casa) r.push(...CA.ocorrencias(casa.tarefas, casa.pessoas, casaFeitas, s, hoje, true));
    const lista = trip ? r.filter((o) => trip.atividades.includes(o.a.id)) : r;
    if (planos[s]) return aplicarPlano(lista, planos[s], diaCfg);
    return lista.sort((x, y) => (x.hora || '99').localeCompare(y.hora || '99') || x.a.nome.localeCompare(y.a.nome, 'pt-BR'));
  }
  // 'f' feita, 'o' feita por outra pessoa, 'n' falha, 'j' força maior (não conta), 'p' pendente (hoje), 'x' futuro
  function status(o, s) {
    const d = difDias(s, hoje);
    if (d > 0) return 'x';
    if (o.a.agua) return litros(s) + 1e-9 >= cfgEm(s).limiar ? 'f' : d === 0 ? 'p' : 'n';
    const v = marc.get(o.id);
    if (o.opc && (!v || v === 'n')) return 'j'; // opcional ("se der tempo"): só conta quando é feita
    return v || (d === 0 ? 'p' : 'n');
  }
  // Dias de viagem não entram em nenhum percentual
  function dia(s, soMarcadas = false) {
    let f = 0, t = 0;
    if (viagemEm(s)) return { f, t, viagem: true };
    if (antesDoInicio(s)) return { f, t, antes: true };
    for (const o of ocorrencias(s)) {
      const st = status(o, s);
      if (st === 'x' || st === 'j' || (st === 'p' && soMarcadas)) continue;
      t++; if (feito(st)) f++;
    }
    return { f, t };
  }
  // "Estudar a Pós": cada dia que atingiu a meta diária de estudo conta como feito
  const feitosNaSemana = (a, seg, dom) => (a.estudo ? [...estudoDias] : (sem[a.id] || [])).filter((d) => d >= seg && d <= dom).length;
  // Semanas fechadas das semanais NÃO aleatórias (semana com viagem não conta). A partir de 29/12/2026 elas são as "Metas da semana" do Rádio, fora do %: só as semanas de antes contam
  function semanasFechadas(ini, fim) {
    const r = [];
    for (const a of semanais) {
      for (let seg = inicioSemana(a.criadoEm < ini ? ini : a.criadoEm); ; seg = somaDias(seg, 7)) {
        const dom = somaDias(seg, 6);
        if (dom > fim || dom >= hoje || (!a.estudo && dom >= METAS_NO_RADIO)) break;
        if (dom < ini || seg < a.criadoEm || antesDoInicio(seg) || (a.desativadoEm && a.desativadoEm <= dom) || emPausa(a, seg, dom) || ehAleatoria(a, seg)) continue;
        let temViagem = false; for (let s = seg; s <= dom; s = somaDias(s, 1)) if (viagemEm(s)) temViagem = true;
        if (temViagem) continue;
        const feitos = feitosNaSemana(a, seg, dom);
        const meta = vSem(a, dom).vezes || 1;
        r.push({ a, seg, feitos, meta, ok: feitos >= meta });
      }
    }
    return r;
  }
  // % de um período: dias até ontem completos + hoje só com o que já foi marcado
  function periodo(ini, fim = hoje) {
    let f = 0, t = 0;
    for (let s = ini; s <= fim && s <= hoje; s = somaDias(s, 1)) {
      const r = dia(s, s === hoje); f += r.f; t += r.t;
    }
    for (const w of semanasFechadas(ini, fim)) { t++; if (w.ok) f++; }
    return t ? Math.round((f / t) * 100) : null;
  }
  function semanaAtual(a, s) {
    const seg = inicioSemana(s), dom = somaDias(seg, 6);
    const datas = a.estudo ? [...estudoDias].filter((d) => d >= seg && d <= dom) : (sem[a.id] || []).filter((d) => d >= seg && d <= dom);
    return { feitos: datas.length, noDia: datas.filter((d) => d === s).length, meta: a.id === 'r27-massagem' ? CA.metaMassagem(vSem(a, s).vezes || 1, fora, s) : vSem(a, s).vezes || 1 };
  }
  // só as semanais não aleatórias
  function semanaisAtivas(s) { return semanais.filter((a) => ativaEm(a, s) && !ehAleatoria(a, s)); }
  // Metas da semana (Rádio › Hoje): qualquer dia, sem sorteio e sem perder nada
  const metasSemana = (s) => semanaisAtivas(s).filter((a) => !a.estudo).map((a) => ({ a, ...semanaAtual(a, s) }));
  // Ranking de falhas até ontem (dias de viagem fora)
  function falhas(ini) {
    const fim = somaDias(hoje, -1), g = {};
    for (let s = ini; s <= fim; s = somaDias(s, 1)) {
      if (viagemEm(s) || antesDoInicio(s)) continue;
      for (const o of ocorrencias(s)) {
        const st0 = status(o, s); if (st0 === 'j') continue;
        const x = (g[o.a.id] ||= { nome: o.a.nome, t: 0, n: 0, sub: {}, horas: new Set() });
        const falhou = st0 === 'n';
        x.t++; if (falhou) x.n++;
        x.horas.add(o.hora);
        const sb = (x.sub[o.hora] ||= { t: 0, n: 0 }); sb.t++; if (falhou) sb.n++;
      }
    }
    for (const w of semanasFechadas(ini, fim)) {
      const x = (g[w.a.id] ||= { nome: w.a.nome, t: 0, n: 0, sub: {}, horas: new Set(), semanal: true });
      x.t++; if (!w.ok) x.n++;
    }
    return Object.entries(g).map(([id, x]) => ({
      id, nome: x.nome, t: x.t, n: x.n, semanal: !!x.semanal, p: x.t ? Math.round((x.n / x.t) * 100) : 0,
      sub: x.horas.size > 1 ? Object.entries(x.sub).sort().map(([h, v]) => ({ hora: h, p: Math.round((v.n / v.t) * 100), n: v.n, t: v.t })) : []
    })).sort((a, b) => b.p - a.p || b.n - a.n);
  }
  // Constância: % cumprido por atividade, dia da semana, sequências e marcas por dia (até ontem)
  function constancia(ini, fim = somaDias(hoje, -1)) {
    const g = {};
    const novo = (a, semanal) => ({ id: a.id, nome: a.nome, semanal, t: 0, f: 0, sub: {}, horas: new Set(), dow: Array.from({ length: 7 }, () => ({ t: 0, n: 0 })), seq: [], dias: {} });
    for (let s = ini; s <= fim; s = somaDias(s, 1)) {
      if (viagemEm(s) || antesDoInicio(s)) continue;
      const dw = pd(s).getDay();
      for (const o of ocorrencias(s)) {
        const st = status(o, s); if (st === 'j') continue;
        const x = (g[o.a.id] ||= novo(o.a, false));
        const ok = st === 'f' || st === 'o';
        x.t++; if (ok) x.f++;
        x.dow[dw].t++; if (!ok) x.dow[dw].n++;
        x.horas.add(o.hora); const sb = (x.sub[o.hora] ||= { t: 0, f: 0 }); sb.t++; if (ok) sb.f++;
        x.seq.push(ok); const d = (x.dias[s] ||= { t: 0, f: 0 }); d.t++; if (ok) d.f++;
      }
    }
    for (const w of semanasFechadas(ini, fim).sort((a, b) => a.seg.localeCompare(b.seg))) {
      const x = (g[w.a.id] ||= novo(w.a, true)); x.semanal = true;
      x.t++; if (w.ok) x.f++; x.seq.push(w.ok); x.dias[w.seg] = { t: 1, f: w.ok ? 1 : 0, semana: true };
    }
    return Object.values(g).map((x) => {
      let atual = 0, melhor = 0, run = 0;
      for (const ok of x.seq) { run = ok ? run + 1 : 0; melhor = Math.max(melhor, run); }
      for (let i = x.seq.length - 1; i >= 0 && x.seq[i]; i--) atual++;
      const piorDow = x.semanal ? null : x.dow.map((d, i) => ({ i, p: d.t >= 2 ? d.n / d.t : -1 })).sort((a, b) => b.p - a.p)[0];
      return { id: x.id, nome: x.nome, semanal: x.semanal, t: x.t, f: x.f, n: x.t - x.f, p: x.t ? Math.round(x.f / x.t * 100) : 0,
        dow: x.dow.map((d) => (d.t ? Math.round((d.t - d.n) / d.t * 100) : null)), piorDow: piorDow && piorDow.p > 0 ? piorDow.i : null,
        atual, melhor, dias: x.dias,
        sub: x.horas.size > 1 ? Object.entries(x.sub).sort().map(([h, v]) => ({ hora: h, p: Math.round(v.f / v.t * 100), f: v.f, t: v.t })) : [] };
    });
  }
  const inicioDados = () => { const m = vivas.reduce((x, a) => (a.criadoEm < x ? a.criadoEm : x), hoje); return inicio && inicio > m ? (inicio > hoje ? hoje : inicio) : m; };
  const marcaDe = (id) => marc.get(id);
  const motivoDe = (id) => motivos.get(id) || '';
  // Atividades que podem acontecer num dia (para escolher na viagem), ignorando a viagem
  function candidatasViagem(s) {
    const dow = pd(s).getDay();
    return vivas.filter((a) => ativaEm(a, s) && (a.tipo === 'semanal' ? ehAleatoria(a, s) : !!versaoEm(a.versoes, s)?.horarios?.[dow]));
  }
  const marcadoEm = (id) => marcEm.get(id);
  return { marcaDe, motivoDe, marcadoEm, ocorrencias, status, dia, periodo, semanaAtual, semanaisAtivas, metasSemana, falhas, constancia, litros, cfgEm, inicioDados, antesDoInicio, inicio, viagemEm, feito, candidatasViagem, trips, hoje };
}

// Número 0–1 estável a partir de um texto (sorteio reproduzível)
function hashNum(t) { let h = 2166136261; for (const c of t) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

// ---------- Gravação ----------
export const podeEditar = (s, hoje = hojeStr()) => { const d = difDias(s, hoje); return d === 0 || d === -1; };

export async function marcar(s, atividadeId, hora, valor, quem = null, motivo = '') {
  if (!podeEditar(s)) return false;
  const id = `${s}|${atividadeId}|${hora || ''}`;
  await db.marcacoes.put({ id, data: s, atividadeId, hora: hora || '', valor, quem: valor === 'o' ? quem : null, motivo: valor === 'j' ? String(motivo || '').slice(0, 80) : '', atualizadoEm: agora() });
  // Atividade que soma água ao ser concluída (ex.: "Beber 500ml ao acordar")
  const a = await db.atividades.get(atividadeId);
  if (a?.aguaMl > 0) {
    const regId = 'auto|' + id, existe = await db.agua.get(regId), concluida = valor === 'f' || valor === 'o';
    if (concluida) {
      const d = new Date();
      await db.agua.put({ id: regId, data: s, hora: `${z(d.getHours())}:${z(d.getMinutes())}`, ml: a.aguaMl, origem: a.nome, atualizadoEm: agora(), excluido: false });
    } else if (existe && !existe.excluido) await db.agua.update(regId, { excluido: true, atualizadoEm: agora() });
  }
  const ok = valor === 'f' || valor === 'o';
  // Fruta e Suco detox: marcar aqui acerta o contador da Saúde (e o contador marca aqui)
  const tipo = { 'r27-fruta': 'fruta', 'r27-detox': 'detox' }[atividadeId];
  if (tipo) { const meta = tipo === 'fruta' ? (await db.meta.get('frutaMeta'))?.valor || 3 : 1, n = (await db.sDia.get(s + '|' + tipo))?.n || 0; if (ok !== n >= meta) await gravarContador(s, tipo, ok ? meta : 0); }
  if (atividadeId === 'r27-futebol') await (await import('./treino-servico.js')).futebolDaRotina(s, ok); // import aqui dentro: o Treino importa este arquivo
  // os dois desafios de xadrez (Duolingo e Chess.com) feitos = o desafio do dia, com a sequência e o XP
  if (XAD_IDS.includes(atividadeId)) {
    const vivos = (await db.atividades.bulkGet(XAD_IDS)).filter((x) => x && !x.excluido && !x.desativadoEm);
    const feitos = (await db.marcacoes.where('data').equals(s).toArray()).filter((m) => XAD_IDS.includes(m.atividadeId) && (m.valor === 'f' || m.valor === 'o')).map((m) => m.atividadeId);
    const todos = vivos.length > 0 && vivos.every((x) => feitos.includes(x.id)), d = await db.eDesafio.get(s);
    if (todos !== !!(d && !d.excluido)) await db.eDesafio.put({ id: s, data: s, atualizadoEm: agora(), excluido: !todos });
  }
  return true;
}
export const XAD_IDS = ['r27-xadduo', 'r27-xadcc'];
const gravarContador = (data, tipo, n) => db.sDia.put({ id: data + '|' + tipo, data, tipo, n, atualizadoEm: agora(), excluido: false });
// Força maior (v2.5.11): motivos rápidos para quem não pôde fazer por algo fora do seu controle
export const MOTIVOS_FORCA = ['Chuva', 'Doença', 'Imprevisto', 'Trabalho estendeu', 'Sem acesso / local fechado'];
// Marca todos os horários de uma atividade num dia (ex.: passeio da Lua com força maior, pela tela da Lua)
export async function marcarDia(s, atividadeId, valor, motivo = '') {
  const a = await db.atividades.get(atividadeId); if (!a) return false;
  const v = versaoEm(a.versoes || [], s), hs = (v?.horarios?.[new Date(s + 'T12:00').getDay()] || []);
  const feitas = new Set((await db.marcacoes.where('data').equals(s).toArray()).filter((m) => m.atividadeId === atividadeId && (m.valor === 'f' || m.valor === 'o')).map((m) => m.hora));
  for (const h of hs.length ? hs : ['']) { if (feitas.has(h)) continue; const ok = await marcar(s, atividadeId, h, valor, null, motivo); if (ok === false) return false; }
  return true;
}
export async function semanalFeito(s, atividadeId) {
  if (!podeEditar(s)) return;
  await db.marcacoes.add({ id: uid(), data: s, atividadeId, hora: '*', valor: 'f', atualizadoEm: agora() });
}
export async function semanalDesfazer(s, atividadeId) {
  if (!podeEditar(s)) return;
  const m = (await db.marcacoes.where('data').equals(s).filter((x) => x.atividadeId === atividadeId && x.hora === '*' && x.valor).toArray())
    .sort((a, b) => a.atualizadoEm.localeCompare(b.atualizadoEm)).pop();
  if (m) await db.marcacoes.update(m.id, { valor: null, atualizadoEm: agora() });
}

// dados: { id?, nome, tipo, modoHora, horarios {dow: [..]}, vezes, aleatoria, outraPessoa, aguaMl }
export async function salvarAtividade(dados) {
  dados = JSON.parse(JSON.stringify(dados)); // remove Proxy reativo do Vue (IndexedDB não clona Proxy)
  const hoje = hojeStr();
  const versao = dados.tipo === 'semanal' ? { desde: hoje, vezes: dados.vezes, aleatoria: !!dados.aleatoria } : { desde: hoje, horarios: dados.horarios };
  const outraPessoa = (dados.outraPessoa || '').trim();
  const aguaMl = Math.max(0, Math.round(Number(dados.aguaMl) || 0));
  // jogo DEPOIS DA QUEDA: nome, lore, área e papel na noite (não criam versão nova)
  const jogo = {}; for (const k of ['jogoNome', 'jogoLore', 'jogoArea', 'noite', 'cor']) if (dados[k] !== undefined) jogo[k] = dados[k];
  if (dados.id) {
    const a = await db.atividades.get(dados.id);
    const versoes = (a.versoes || []).filter((v) => v.desde !== hoje).concat(a.agua ? [] : [versao]);
    const horasDe = (h) => [...new Set(Object.values(h || {}).flatMap((l) => (l.length ? l : [''])))];
    const avisos = a.avisos && dados.horarios ? { avisos: rechavear(a.avisos, horasDe(versaoEm(a.versoes, hoje)?.horarios), horasDe(dados.horarios)) } : {};
    // horário opcional que mudou continua opcional; passeio da Lua: a meta do dia é a quantidade de horários
    if (a.opcionais && dados.horarios) avisos.opcionais = Object.keys(rechavear(Object.fromEntries(a.opcionais.map((h) => [h, true])), horasDe(versaoEm(a.versoes, hoje)?.horarios), horasDe(dados.horarios)));
    if (a.id === 'lua-passeio' && dados.horarios) { const c = await db.meta.get('luaCfg'), porDia = { ...(c?.passeios?.porDia || {}) };
      for (let d = 0; d < 7; d++) porDia[d] = { ...porDia[d], meta: Math.max(1, (dados.horarios[d] || []).filter((h) => !(avisos.opcionais || a.opcionais || []).includes(h)).length) };
      await db.meta.put({ ...(c || { chave: 'luaCfg' }), passeios: { meta: 2, minutos: 30, horarios: [], ...(c?.passeios || {}), porDia }, atualizadoEm: agora() }); }
    await db.atividades.update(a.id, { ...avisos, nome: dados.nome.trim(), modoHora: dados.modoHora, outraPessoa, aguaMl, versoes: a.agua ? a.versoes : versoes, ...jogo, atualizadoEm: agora() });
  } else {
    await db.atividades.add({
      id: uid(), nome: dados.nome.trim(), tipo: dados.tipo, modoHora: dados.modoHora || 'ate', agua: false, outraPessoa, aguaMl,
      versoes: [versao], criadoEm: hoje, desativadoEm: null, atualizadoEm: agora(), excluido: false, ...jogo
    });
  }
}
// Checklist de um item, por horário (v2.41.0). alvo: { tabela: 'atividades' | 'casaTarefas' | 'luaPlanos' | 'luaCfg', id?, hora }
// lav: itens novos que a Lavinia pode fazer; os marcados antes e as ações continuam nos itens que ficaram
export async function salvarAviso(alvo, itens, lav = []) {
  const i = [...new Set(itens.map((t) => String(t).trim().slice(0, 120)).filter(Boolean))], k = alvo.hora || '';
  const juntar = (ant) => { const l = i.filter((t) => ant?.l?.includes(t) || lav.includes(t)), a = Object.fromEntries(Object.entries(ant?.a || {}).filter(([t]) => i.includes(t))); return { i, ...(l.length ? { l } : {}), ...(Object.keys(a).length ? { a } : {}) }; };
  if (alvo.tabela === 'luaCfg') {
    const c = await db.meta.get('luaCfg') || { chave: 'luaCfg' }, { CFG_PADRAO } = await import('./lua-servico.js'), rf = { ...CFG_PADRAO.refeicoes, ...(c.refeicoes || {}) };
    return db.meta.put({ ...c, refeicoes: { ...rf, avisos: { ...(rf.avisos || {}), [k]: juntar(rf.avisos?.[k]) } }, atualizadoEm: agora() });
  }
  const x = await db.table(alvo.tabela).get(alvo.id); if (!x) return;
  await db.table(alvo.tabela).update(alvo.id, { avisos: { ...(x.avisos || {}), [k]: juntar(x.avisos?.[k]) }, atualizadoEm: agora() });
}
// itens marcados no dia (meta 'itens-AAAA-MM-DD', sincronizada): no dia seguinte começam desmarcados
// on: true (fiz), 'L' (a Lavinia fez: guarda também 'L:' + item) ou false
export async function marcarItemLista(data, chave, texto, on) {
  await gravarItem(data, chave, texto, on);
  const m = /^atividades:([^|]*)\|(.*)$/.exec(chave), a = m && await db.atividades.get(m[1]);
  if (a?.avisos?.[m[2]]?.a?.[texto] === 'creatina') await gravarContador(data, 'creatina', on ? 1 : 0);
}
// o item que tem uma ação ('creatina') na Rotina daquele dia
export function itemDaAcao(atividades, data, acao) {
  for (const a of atividades) {
    if (!a.avisos || !ativaEm(a, data)) continue;
    for (const h of versaoEm(a.versoes, data)?.horarios?.[pd(data).getDay()] || []) { const t = Object.entries(a.avisos[h]?.a || {}).find(([, x]) => x === acao)?.[0]; if (t) return { chave: `atividades:${a.id}|${h}`, texto: t }; }
  }
  return null;
}
// feito na Saúde: o item correspondente da Rotina fica marcado
export async function marcarAcao(data, acao, on = true) { const x = itemDaAcao(await db.atividades.toArray(), data, acao); if (x) await gravarItem(data, x.chave, x.texto, on); }
async function gravarItem(data, chave, texto, on) {
  await db.transaction('rw', db.meta, async () => {
    const k = 'itens-' + data, x = await db.meta.get(k) || { chave: k, m: {} }, l = new Set(x.m[chave] || []);
    if (on) l.add(texto); else l.delete(texto);
    if (on === 'L') l.add('L:' + texto); else l.delete('L:' + texto);
    await db.meta.put({ ...x, m: { ...x.m, [chave]: [...l] }, atualizadoEm: agora() });
  });
}
// Ordem manual (Ajustes da Rotina): grava a posição sem criar nova versão
export async function ordenarAtividades(ids) {
  await db.transaction('rw', db.atividades, async () => { for (let i = 0; i < ids.length; i++) await db.atividades.update(ids[i], { ordem: i, atualizadoEm: agora() }); });
}
// Duplica com a configuração vigente hoje (nova atividade, sem histórico)
export async function duplicarAtividade(a) {
  const v = versaoEm(a.versoes, hojeStr()) || a.versoes[a.versoes.length - 1] || {};
  await salvarAtividade({ nome: a.nome + ' (cópia)', tipo: a.tipo, modoHora: a.modoHora, outraPessoa: a.outraPessoa, aguaMl: a.aguaMl, vezes: v.vezes, aleatoria: v.aleatoria, horarios: v.horarios });
}
// Desativa a partir de hoje (histórico continua)
// Reativa a partir de hoje: o período desativado vira "pausa" (sem falhas nesses dias)
export async function reativar(id) {
  const a = await db.atividades.get(id);
  if (!a?.desativadoEm) return;
  const pausas = [...(a.pausas || [])];
  if (a.desativadoEm < hojeStr()) pausas.push({ de: a.desativadoEm, ate: hojeStr() });
  await db.atividades.update(id, { desativadoEm: null, pausas, atualizadoEm: agora() });
}
const tirarPassadas = (id) => db.aCompromissos.where('data').aboveOrEqual(hojeStr()).filter((c) => c.de === id).modify({ excluido: true, atualizadoEm: agora() }); // cópias "passou de ontem"
export async function desativar(id) {
  await db.atividades.update(id, { desativadoEm: hojeStr(), atualizadoEm: agora() }); await tirarPassadas(id);
}
// Exclui de vez: some do histórico, dos % e das falhas
export async function excluirDeVez(id) {
  await db.atividades.update(id, { excluido: true, atualizadoEm: agora() }); await tirarPassadas(id);
}

const TODOS = (hs) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, hs]));
export async function garantirAgua() {
  if (await db.atividades.filter((a) => a.agua && !a.excluido).count()) return;
  await db.atividades.add({ id: 'agua-' + uid(), nome: 'Beber água', tipo: 'fixo', modoHora: 'ate', agua: true, versoes: [{ desde: '0000-01-01', horarios: TODOS([]) }],
    criadoEm: hojeStr(), desativadoEm: null, atualizadoEm: agora(), excluido: false });
}
// Ajuste único pedido pelo usuário: "Remédios da Lua" ganha a opção "Lavinia fez".
export async function migracoes() {
  // Início da contagem da rotina (pedido em 25/11): 01/12/2026. Data antiga = qualquer ajuste do usuário vence.
  if (!(await db.meta.get('inicioContagem'))) await db.meta.put({ chave: 'inicioContagem', data: '2026-12-01', atualizadoEm: '2026-11-25T00:00:00.000Z' });
  // Pedido do usuário (25/11): nova atividade, id fixo para não duplicar entre aparelhos
  if (!(await db.atividades.get('beber-500-acordar'))) {
    await db.atividades.add({ id: 'beber-500-acordar', nome: 'Beber 500ml de Água ao acordar 🫗', tipo: 'fixo', modoHora: 'ate', agua: false, outraPessoa: '', aguaMl: 500,
      versoes: [{ desde: hojeStr(), horarios: TODOS(['06:30']) }], criadoEm: hojeStr(), desativadoEm: null, atualizadoEm: '2026-11-25T00:00:00.000Z', excluido: false });
  }
  // v2.21.0: os flashcards do Alemão saíram; a atividade "Revisar flashcards (alemão)" é pausada (o histórico fica)
  { const f = await db.atividades.get('flashcards'); if (f && !f.excluido && !f.desativadoEm) await db.atividades.update('flashcards', { desativadoEm: hojeStr(), atualizadoEm: agora() }); }
  if (await db.meta.get('mig-lavinia')) return;
  const a = await db.atividades.filter((x) => !x.excluido && x.nome === 'Remédios da Lua' && !x.outraPessoa).first();
  if (a) await db.atividades.update(a.id, { outraPessoa: 'Lavinia', atualizadoEm: agora() });
  await db.meta.put({ chave: 'mig-lavinia', feito: agora() });
}
// Sugestões (lista do usuário). Só adiciona as que ainda não existem pelo nome.

// ---------- Viagens ----------
// v: { id?, inicio, fim, atividades: [ids] }. Datas a partir de ontem.
export async function salvarViagem(v) {
  const reg = { inicio: v.inicio, fim: v.fim, atividades: [...v.atividades], atualizadoEm: agora(), excluido: false };
  if (v.id) await db.viagens.update(v.id, reg); else await db.viagens.add({ id: uid(), ...reg });
}
export async function excluirViagem(id) { await db.viagens.update(id, { excluido: true, atualizadoEm: agora() }); }

// ---------- Água ----------
const CFG_PADRAO = { chave: 'agua', versoes: [{ desde: '0000-01-01', meta: 3, limiar: 2.5 }],
  recipientes: [{ id: 'garrafa', nome: 'Garrafa', ml: 500 }, { id: 'copo', nome: 'Copo', ml: 250 }] };
export async function lerCfgAgua() { return (await db.meta.get('agua')) || CFG_PADRAO; }
export async function salvarCfgAgua(mud) {
  const c = await lerCfgAgua(), hoje = hojeStr();
  const novo = { ...c, atualizadoEm: agora() };
  if (mud.meta != null || mud.limiar != null) {
    const v = versaoEm(c.versoes, hoje);
    novo.versoes = c.versoes.filter((x) => x.desde !== hoje).concat([{ desde: hoje, meta: mud.meta ?? v.meta, limiar: mud.limiar ?? v.limiar }]);
  }
  if (mud.acorda) novo.acorda = mud.acorda;
  if (mud.dorme) novo.dorme = mud.dorme;
  if (mud.recipientes) novo.recipientes = JSON.parse(JSON.stringify(mud.recipientes)); // remove o "proxy" reativo da tela
  await db.meta.put(novo);
}
// Ritmo da água: compara o que já bebeu com o esperado para a hora (meta distribuída entre acordar e dormir)
// e calcula de quanto em quanto tempo beber o recipiente principal para fechar a meta.
const hm2m = (h) => { const [a, b] = String(h || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
const m2hm = (m) => `${z(Math.floor(m / 60) % 24)}:${z(Math.round(m % 60))}`;
export function ritmoAgua({ total, meta, acorda = '06:00', dorme = '22:30', agoraMin, ultimaHora = null, ml = 500 }) {
  const ini = hm2m(acorda), fim = hm2m(dorme), dur = Math.max(60, fim - ini);
  const restante = Math.max(0, meta - total);
  if (restante <= 0) {
    // depois da meta: próximo marco de 0,5 L como bônus, com o mesmo cálculo de intervalo
    const ini0 = hm2m(acorda), fim0 = hm2m(dorme), minsR = Math.max(0, fim0 - agoraMin);
    const bonus = Math.round((Math.floor(total / 0.5 + 1e-9) * 0.5 + 0.5) * 10) / 10;
    const dosesB = Math.max(1, Math.ceil((bonus - total) * 1000 / ml));
    const intB = Math.min(minsR / dosesB, 120); // não deixa espaçar mais de 2 h: hidratação contínua
    const proxB = Math.min(fim0, Math.max(agoraMin, (ultimaHora != null ? hm2m(ultimaHora) : agoraMin) + intB));
    const passou0 = Math.max(1, Math.min(agoraMin, fim0) - ini0);
    return { estado: 'meta', texto: 'Meta batida!', excedente: total - meta, bonus, dosesBonus: dosesB, intervalo: Math.round(intB), proxima: m2hm(proxB),
      minsRest: minsR, projecao: Math.round((total + total / passou0 * minsR) * 10) / 10, fim: agoraMin >= fim0 };
  }
  if (agoraMin < ini) return { estado: 'antes', texto: `O dia começa às ${acorda}. Meta: ${String(meta).replace('.', ',')} L até ${dorme}.` };
  const passou = Math.min(agoraMin, fim) - ini;
  const esperado = meta * passou / dur, dif = total - esperado;
  const estado = agoraMin >= fim ? 'fim' : dif >= 0.1 ? 'acima' : dif <= -0.1 ? 'abaixo' : 'ritmo';
  const minsRest = Math.max(0, fim - agoraMin);
  const doses = Math.ceil(restante * 1000 / ml);
  const intervalo = doses ? minsRest / doses : 0;
  // próxima: logo, se está abaixo do ritmo; senão, intervalo depois do último gole (nunca antes de agora)
  let prox = agoraMin;
  if (estado === 'acima' || estado === 'ritmo') prox = Math.max(agoraMin, (ultimaHora != null ? hm2m(ultimaHora) : agoraMin) + intervalo);
  const taxa = passou > 0 ? total / passou : 0; // L por minuto desde que acordou
  const projecao = Math.round((total + taxa * minsRest) * 10) / 10;
  return { estado, esperado, dif, restante, doses, intervalo: Math.round(intervalo), proxima: m2hm(Math.min(prox, fim)), projecao, minsRest };
}
// Estatísticas para motivar: sequência de dias batendo a meta, recorde e média de 7 dias
export function estatAgua(calc, hoje, registros) {
  const bate = (s) => calc.litros(s) >= calc.cfgEm(s).meta;
  let seq = 0, s = bate(hoje) ? hoje : somaDias(hoje, -1);
  while (seq < 3650 && bate(s)) { seq++; s = somaDias(s, -1); }
  const dias = [...new Set(registros.filter((x) => !x.excluido && x.data < hoje).map((x) => x.data))];
  let recorde = 0, recData = null;
  for (const d of dias) { const l = calc.litros(d); if (l > recorde) { recorde = l; recData = d; } }
  let soma = 0; for (let i = 1; i <= 7; i++) soma += calc.litros(somaDias(hoje, -i));
  return { seq, hojeConta: bate(hoje), recorde, recData, media7: Math.round(soma / 7 * 10) / 10 };
}
export const fmtIntervalo = (m) => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`;

// data: um dia que já passou (Saúde › Nutrição); entra ao meio-dia
export async function beber(ml, data = null) {
  const d = new Date(), hj = ds(d), dia = data || hj;
  await db.agua.add({ id: uid(), data: dia, hora: dia === hj ? `${z(d.getHours())}:${z(d.getMinutes())}` : '12:00', ml, atualizadoEm: agora(), excluido: false });
}
export async function desfazerAgua(data = hojeStr()) {
  // registros automáticos (de atividades da Rotina) só saem desmarcando a atividade na Rotina
  const ult = (await db.agua.where('data').equals(data).filter((r) => !r.excluido && !String(r.id).startsWith('auto|')).toArray())
    .sort((a, b) => a.atualizadoEm.localeCompare(b.atualizadoEm)).pop();
  if (ult) await db.agua.update(ult.id, { excluido: true, atualizadoEm: agora() });
  return ult;
}
