// DEPOIS DA QUEDA — leitura/gravação do jogo e estado ao vivo para as telas.
import { computed, watch, shallowRef, effect, stop, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { publicarEstado } from './cena.js';
import { db, vivo, uid, agora } from '../db.js';
import { criarCalc, hojeStr, lerCfgAgua } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import { diasDeEstudo } from '../servicos/estudos-servico.js';
import { diasDoJogo, bonusFinancas } from './fontes.js';
import { simular, nivel } from './motor.js';
import { avaliarConquistas } from './conquistas.js';
import { marcosDetox, estadoHabito } from '../servicos/detox-servico.js';
import { bonusEstudos, diasDesafio, recordeSeq } from '../servicos/estudos-hub.js';
import { bonusSaude, fichaCompleta, semanasPeso } from '../servicos/saude-servico.js';
import { bonusTreino } from '../servicos/treino-servico.js';
import { ESTRUTURAS, CUSTO_NIVEL, custoEstrutura, CONSERTO, EFEITO } from './config.js';
import { ROTINA_2027 } from './lore.js';
import { desafiosResolvidos, niveisMaquina } from './desafios-servico.js';
import * as LU from '../servicos/lua-servico.js';
import { bonusViagens } from '../servicos/viagens-servico.js';
import { bonusTrabalho } from '../servicos/trabalho-servico.js';
import { bonusCompras } from '../servicos/compras-jogo.js';
import { bonusLavinia } from '../servicos/lavinia-servico.js';
import { bonusSemana, juntarNosDias, eventoEm, eventoDaSemana, domingoDe, progressoExpedicao, desafioDaSemana, xpPorPilar, statusPrioridades, EVENTOS, DICAS_PILAR } from './semana-servico.js';

// meta 'jogo': { inicio: 'AAAA-MM-DD', descansos: [datas] }
const juntarBonus = (...L) => { const r = {}; for (const b of L) for (const [d, v] of Object.entries(b || {})) (r[d] ||= []).push(...v); return r; };
const somaDiaJ = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
export async function lerJogo() { return (await db.meta.get('jogo')) || { chave: 'jogo', inicio: '', descansos: [] }; }
export async function salvarJogo(mud) { const j = await lerJogo(); await db.meta.put({ ...j, ...mud, chave: 'jogo', atualizadoEm: agora() }); }
export const iniciarJogo = (data = hojeStr()) => salvarJogo({ inicio: data });
export async function alternarDescanso(dia) {
  const j = await lerJogo(), d = new Set(j.descansos || []);
  d.has(dia) ? d.delete(dia) : d.add(dia);
  await salvarJogo({ descansos: [...d].sort() });
}

// Livro: só eventos exclusivos do jogo. Nunca se apaga de verdade (excluido = true), para a sincronização.
async function registrar(ev) { const id = uid(); await db.jLivro.put({ excluido: false, data: hojeStr(), ...ev, id, atualizadoEm: agora() }); return id; }
export const gastar = (recursos, motivo = '', item = null) => registrar({ tipo: 'gasto', recursos, motivo, ...(item ? { item } : {}) });
export const receber = (recursos, motivo = '') => registrar({ tipo: 'ganho', recursos, motivo });
export const construir = (estrutura) => registrar({ tipo: 'construir', estrutura });
export const consertar = (estrutura) => registrar({ tipo: 'consertar', estrutura });
export const desfazer = (id) => db.jLivro.update(id, { excluido: true, atualizadoEm: agora() });

// O que dá para pagar agora (as telas usam antes de gravar)
export function podeConstruir(E, k) {
  const st = E.estruturas[k]; if (!st || st.nivel >= 3) return false;
  return ESTRUTURAS[k].custo.every((r) => E.recursos[r] >= custoEstrutura(E, k, st.nivel));
}
export function custoConserto(E, k) {
  const st = E.estruturas[k]; if (!st?.danificada) return 0;
  const of = E.estruturas.oficina, nOf = of.danificada ? 0 : of.nivel;
  return Math.round(CUSTO_NIVEL[st.nivel - 1] * CONSERTO * (1 - EFEITO.oficina[nOf]));
}

// Estado ao vivo. Recalcula quando qualquer registro muda.
// calcExterno: o computed criarCalc que a tela já tem (evita carregar tudo de novo)
// v2.35.0: último estado do jogo calculado em qualquer tela aberta (Refúgio, Ficha…); as metas do jogo leem daqui
export const jogoAtual = shallowRef(null);
const LUA_ID = { dose: (r) => `lua-d-${r.planoId}-${r.data}-${r.hora}`, refeicao: (r) => `lua-r-${r.data}-${r.slot}`, aplicacao: (r) => 'lua-a-' + r.id };
export function jogoVivo(calcExterno = null) {
  const hoje = hojeStr();
  const jogo = vivo(() => lerJogo(), null);
  const livro = vivo(() => db.jLivro.toArray(), []);
  // só a data dos lançamentos (campo não cifrado)
  const lancDatas = vivo(async () => (await db.fLanc.toArray()).map((l) => ({ data: l.data, excluido: l.excluido })), []);
  const chamados = vivo(() => db.jChamados.toArray(), []);
  const registros = vivo(() => db.jRegistros.toArray(), []);
  const radios = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('radio-')).toArray()).map((m) => [m.chave.slice(6), m])), {});
  const metas = vivo(() => db.pMetas.toArray(), []);
  // minutos de Pós por semana (segunda-feira), para a trava da passagem de região
  const sessoesPos = vivo(async () => (await db.sessoes.toArray()).filter((x) => !x.excluido && x.cursoId === 'pos-puc'), []);
  const posSemanas = computed(() => { const r = {}; for (const x of sessoesPos.value) { const d = new Date(x.data + 'T12:00'); d.setDate(d.getDate() - d.getDay()); const k = d.toISOString().slice(0, 10); r[k] = (r[k] || 0) + (x.minutos || 0); } return r; }); // domingo a sábado
  const posDias = computed(() => sessoesPos.value.reduce((r, x) => { r[x.data] = (r[x.data] || 0) + (+x.minutos || 0); return r; }, {}));
  // Pós concluída (todas as disciplinas cadastradas e todas as aulas feitas): a trava da Pós deixa de existir
  const posConcluida = vivo(async () => {
    const c = await db.cursos.get('pos-puc'); if (!c) return false;
    const ds = (await db.disciplinas.toArray()).filter((d) => d.cursoId === 'pos-puc' && !d.excluido);
    if (!ds.length || ds.length < (c.totalDisciplinas || 0)) return false;
    const ids = new Set(ds.map((d) => d.id)), us = new Set((await db.unidades.toArray()).filter((u) => ids.has(u.disciplinaId) && !u.excluido).map((u) => u.id));
    const au = (await db.aulas.toArray()).filter((a) => us.has(a.unidadeId) && !a.excluido);
    return au.length > 0 && au.every((a) => a.concluida);
  }, false);
  // aba Lua (remédios, refeições, cuidados) e Hobbies
  const luaRegs = vivo(() => db.luaReg.toArray(), []), luaPlanos = vivo(() => db.luaPlanos.toArray(), []);
  const luaPorDia = computed(() => { const r = {}; for (const x of luaRegs.value) (r[x.data] ||= []).push(x); return r; });
  const leituras = vivo(() => db.pLeituras.toArray(), []);
  const calc = calcExterno || calcProprio(hoje);
  const habitos = vivo(async () => (await db.dHabitos.toArray()).filter((h) => !h.excluido), []);
  const recaidas = vivo(() => db.dRecaidas.toArray(), []);
  // v2.21.0: o caderno saiu; cada aula concluída (Pós e Cursos) faz o papel da página (XP, baú a cada 10 e fragmento do Farol)
  const aulasC = vivo(async () => (await db.aulas.toArray()).filter((a) => a.concluida && !a.excluido && a.concluidaEm).map((a) => ({ id: a.id, data: a.concluidaEm })), []), eDesafio = vivo(() => db.eDesafio.toArray(), []); // Estudos: só datas e contagens
  // Saúde e Treino (Fase 7): só datas e marcos; o conteúdo cifrado não é lido
  const sMiss = vivo(() => db.sMissoes.toArray(), []), sCons = vivo(() => db.sConsultas.toArray(), []), sExa = vivo(() => db.sExames.toArray(), []), sPeso = vivo(() => db.sPeso.toArray(), []),
    sMed = vivo(() => db.sMedidas.toArray(), []), sFot = vivo(async () => (await db.sFotos.toArray()).map((f) => ({ id: f.id, data: f.data, mes: f.mes, excluido: f.excluido })), []), tTre = vivo(() => db.tTreinos.toArray(), []),
    sSos = vivo(() => db.sFicha.get('sos'), null);
  const diaPlanos = vivo(() => DS.lerPlanos(), {});
  const datasEsp = vivo(async () => (await db.meta.get('datasEspeciais'))?.lista || [], []); // datas especiais (v2.1) // 3 prioridades do dia (Bom dia)
  const cItens = vivo(() => db.itens.toArray(), []), cMovs = vivo(() => db.movimentos.toArray(), []), compJogo = vivo(() => db.meta.get('compJogo'), null); // Compras (Fase 12)
  const wTar = vivo(() => db.wTarefas.toArray(), []), wPla = vivo(() => db.wPlanos.toArray(), []), wHor = vivo(() => db.wHoras.toArray(), []), wRev = vivo(() => db.wRevisao.toArray(), []); const wAg = vivo(() => db.wAgenda.toArray(), []); // Trabalho (Fase 11)
  const xPart = vivo(() => db.xPartidas.toArray(), []), ccCache = vivo(() => db.meta.get('chesscomCache'), null); // Xadrez: rating do Chess.com (troféus)
  const vPai = vivo(() => db.vPaises.toArray(), []), vVia = vivo(() => db.vViagens.toArray(), []); // Viagens (Fase 8)
  const hobDes = vivo(async () => (await db.meta.get('hobDesafios'))?.lista || [], []);
  const finJogo = vivo(() => db.meta.get('finJogo'), null);
  const lvReg = vivo(() => db.lvReg.toArray(), []), lvMarc = vivo(() => db.marcacoes.filter((m) => m.atividadeId === 'r27-abrir').toArray(), []); // Lavinia (v2.24.0) // dias/meses dentro do "posso gastar" (sem valores)
  // desafios e níveis da Máquina valem dentro da jornada atual: recomeçar traz os desafios de volta
  const regsJornada = computed(() => { const ini = jogo.value?.inicio || ''; return registros.value.filter((r) => (r.data || '') >= ini); });
  let ultimoCtx = null;
  // o estado refaz a jornada inteira: ao abrir, ~40 consultas chegam uma a uma; junta tudo e calcula uma vez
  const base = shallowRef(null); let espera = null;
  const calcular = effect(() => { base.value = montar(); }, { scheduler: () => { clearTimeout(espera); espera = setTimeout(calcular, 30); } });
  onUnmounted(() => { clearTimeout(espera); stop(calcular); });
  function montar() {
    const j = jogo.value;
    if (!j?.inicio || !calc.value) return null;
    try {
      const dias = diasDoJogo(calc.value, { inicio: j.inicio, hoje, descansos: new Set(j.descansos || []), bonus: juntarBonus(bonusFinancas(lancDatas.value, finJogo.value), marcosDetox(habitos.value, recaidas.value, hoje), bonusEstudos(aulasC.value, eDesafio.value, hoje), bonusSaude({ missoes: sMiss.value, consultas: sCons.value, exames: sExa.value, pesos: sPeso.value, medidas: sMed.value, fotos: sFot.value }, hoje), bonusTreino(tTre.value, hoje), bonusViagens({ paises: vPai.value, viagens: vVia.value }, j.inicio, hoje), bonusTrabalho({ tarefas: wTar.value, planos: wPla.value, horas: wHor.value, revisoes: wRev.value, agenda: wAg.value }, j.inicio, hoje), bonusCompras({ itens: cItens.value, movimentos: cMovs.value, compJogo: compJogo.value }, j.inicio, hoje), LU.bonusLua({ regs: luaRegs.value, planos: luaPlanos.value }, j.inicio, hoje), bonusLavinia({ regs: lvReg.value, marcacoes: lvMarc.value }, j.inicio, hoje)), radios: radios.value, chamados: chamados.value.filter((c) => !c.excluido), registros: registros.value, metas: metas.value, leituras: leituras.value,
        luaDia: (d) => (luaPorDia.value[d] || []).filter((r) => !r.excluido && LUA_ID[r.tipo]).map((r) => ({ k: LUA_ID[r.tipo](r) })) });
      const ctxSemana = { dias, aguaDias: new Set(aguaDias.value), listas: compJogo.value?.listas || {}, planos: diaPlanos.value,
        posMin: (d) => posDias.value[d] || 0,
        checkins: Object.fromEntries(Object.entries(wHor.value.reduce((m, h) => { if (!h.excluido && /^checkin-/.test(h.origem || '')) (m[h.data] ||= new Set()).add(h.origem); return m; }, {})).map(([d, s]) => [d, s.size])) };
      juntarNosDias(dias, bonusSemana(dias, ctxSemana, hoje)); ultimoCtx = ctxSemana;
      // dia especial (aniversários etc.): baú garantido no fim do dia (conta só a partir do dia em que a data foi cadastrada)
      for (const d of dias) for (const x of datasEsp.value) if (!x.excluido && x.md === d.data.slice(5) && d.data >= (x.desde || '') && d.data < hoje) d.itens.push({ feito: true, bonus: true, id: 'especial|' + x.id + '|' + d.data, area: 'laco', xp: 30, rec: 10, bau: true }); // Expedição, Desafio do pilar fraco, eventos com prêmio, 3 prioridades
      return simular(dias, livro.value, { evento: eventoEm, desafios: desafiosResolvidos(regsJornada.value), posSemanas: posSemanas.value, maquina: niveisMaquina(regsJornada.value), posConcluida: posConcluida.value, fichaCompleta: fichaCompleta(sSos.value) });
    } catch (e) { console.error('[jogo]', e); return null; }
  }
  // ---------- conquistas (troféus): calculadas dos registros; a data de cada uma fica gravada por jornada ----------
  const duoDias = vivo(async () => (await db.marcacoes.where('atividadeId').anyOf('duolingo', 'r27-duo').toArray()).filter((m) => m.valor === 'f' || m.valor === 'o').map((m) => m.data), []);
  const salvas = vivo(async () => (await db.meta.get('jConquistas')) || null, 'carregando'); // 'carregando' até ler: nunca gravar por cima antes disso
  const aguaDias = computed(() => {
    const c = calc.value, ini = jogo.value?.inicio; if (!c || !ini) return [];
    const r = []; try { for (let d = ini; d <= hoje; d = somaDiaJ(d, 1)) { const m = c.cfgEm(d)?.meta; if (m && c.litros(d) >= m) r.push(d); } } catch { /* sem dados de água */ }
    return r;
  });
  // o rating fica guardado, mas os troféus dele só saem depois da primeira partida registrada na jornada
  const jogouXadrez = (ini) => xPart.value.some((p) => !p.excluido && p.data >= ini);
  const conquistas = computed(() => {
    const E = base.value, ini = jogo.value?.inicio; if (!E || !ini) return [];
    const L = avaliarConquistas({ E, inicio: ini, hoje, registros: registros.value, chamados: chamados.value, radios: radios.value, lancDatas: lancDatas.value.filter((l) => !l.excluido).map((l) => l.data),
      sessoesPos: sessoesPos.value, posSemanas: posSemanas.value, posConcluida: posConcluida.value, leituras: leituras.value, luaRegs: luaRegs.value, metas: metas.value, duoDias: duoDias.value, aguaDias: aguaDias.value, desafios: desafiosResolvidos(regsJornada.value),
      detoxRecorde: Math.max(0, ...habitos.value.map((h) => estadoHabito(h.inicio < ini ? { ...h, inicio: ini } : h, recaidas.value.filter((r) => r.data >= ini), hoje).recorde)),
      aulasDatas: aulasC.value.map((a) => a.data), hobDesafios: hobDes.value, treinos: tTre.value, missoesSaude: sMiss.value, semanasPeso: semanasPeso(sPeso.value, hoje), desafioRecorde: recordeSeq(diasDesafio(eDesafio.value)),
      viagens: vVia.value, paises: vPai.value,
      ratingMax: jogouXadrez(ini) ? Math.max(0, ...xPart.value.filter((p) => !p.excluido && p.data >= ini && p.meuRating).map((p) => +p.meuRating), ...['rapida', 'blitz', 'bullet'].map((k) => +(ccCache.value?.[k] || 0))) : 0, luaGuardiao: LU.mesesGuardiao(luaRegs.value, luaPlanos.value, hoje).map(LU.dataGuardiao) });
    const sv = salvas.value === 'carregando' ? null : salvas.value;
    const g = sv?.inicio === ini ? sv.lista || {} : {};
    return L.map((k) => ({ ...k, data: g[k.id] || k.data || (k.pct >= 1 ? hoje : ''), feita: !!g[k.id] || k.pct >= 1 }));
  });
  watch(conquistas, async (L) => {
    const ini = jogo.value?.inicio; if (!ini || !L.length || salvas.value === 'carregando') return;
    const sv = salvas.value, g = sv?.inicio === ini ? { ...(sv.lista || {}) } : {};
    const novas = L.filter((k) => k.pct >= 1 && !g[k.id]); if (!novas.length) return;
    for (const k of novas) g[k.id] = hoje;
    await db.meta.put({ chave: 'jConquistas', inicio: ini, lista: g, atualizadoEm: agora() });
  });
  const estado = computed(() => {
    const E = base.value; if (!E) return null;
    const bonus = conquistas.value.filter((k) => k.feita).reduce((a, k) => a + k.xp, 0);
    return { ...E, xpConquistas: bonus, xp: E.xp + bonus, nivel: nivel(E.xp + bonus) };
  });
  watch([estado, conquistas], ([e, c]) => { if (e) jogoAtual.value = { E: e, trofeus: c.filter((k) => k.feita).length }; }, { immediate: true });
  // a semana no Vale (Rádio): evento, expedição, desafio do pilar fraco e as 3 prioridades de hoje
  const semana = computed(() => {
    if (!base.value || !ultimoCtx) return null;
    const c = ultimoCtx, dom = domingoDe(hoje), ev = eventoDaSemana(dom);
    const ds = desafioDaSemana(dom, c.dias);
    const feitoPilar = ds ? xpPorPilar(c.dias, dom, hoje)[ds.area] : 0;
    return { dom, evento: { k: ev, ...EVENTOS[ev] }, expedicao: progressoExpedicao(dom, c, hoje),
      desafio: ds ? { ...ds, feito: Math.min(ds.alvo, feitoPilar), dica: DICAS_PILAR[ds.area] } : null,
      prioridades: statusPrioridades(hoje, c.planos, c.dias.find((d) => d.data === hoje)) };
  });
  watch(() => estado.value?.postoInfo?.regiao, (r) => { if (r == null) return; const n = String(Math.min(9, r) + 1); document.documentElement.dataset.regiao = n; try { localStorage.setItem('regiaoAtual', n); } catch { /* ok */ } }, { immediate: true });
  watch(estado, publicarEstado, { immediate: true }); // cena e etiquetas do topo
  return { estado, jogo, hoje, chamados, registros, radios, livro, calc, conquistas, semana };
}

export function calcProprio(hoje = hojeStr()) {
  const atividades = vivo(() => db.atividades.toArray(), []);
  const marcacoes = vivo(() => db.marcacoes.toArray(), []);
  const agua = vivo(() => db.agua.toArray(), []);
  const cfg = vivo(() => lerCfgAgua(), null);
  const viagens = vivo(() => db.viagens.toArray(), []);
  const sessoes = vivo(() => db.sessoes.toArray(), []);
  const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
  const casaDados = casaVivo(), planosDia = vivo(() => DS.lerPlanos(), {}), diaCfg = vivo(() => DS.lerCfg(), DS.CFG_PADRAO);

  return computed(() => cfg.value && criarCalc({ casa: casaDados.value, planos: planosDia.value, diaCfg: diaCfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: cfg.value, hoje, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value) }));
}

// Rotina combinada de 2027: cria as atividades escolhidas (valem a partir de 01/01/2027 ou da data de entrada gradual).
// Ids fixos (r27-*): dois aparelhos não duplicam. loreEm: { chave: idDaAtividadeExistente } só dá nome/lore à que já existe.
export async function criarRotina2027(chaves, loreEm = {}) {
  let criadas = 0, comLore = 0;
  for (const it of ROTINA_2027) {
    const jogo = { jogoNome: it.jn, jogoLore: it.lore, jogoArea: it.area, noite: it.noite || '' };
    if (loreEm[it.k]) { await db.atividades.update(loreEm[it.k], { ...jogo, atualizadoEm: agora() }); comLore++; continue; }
    if (!chaves.includes(it.k)) continue;
    const id = 'r27-' + it.k;
    const ex = await db.atividades.get(id);
    if (ex && !ex.excluido) continue;
    const desde = it.desde || '2027-01-01', horarios = {};
    for (const [dias, hs] of it.horas) for (const d of dias) horarios[d] = [...(horarios[d] || []), ...hs].sort();
    await db.atividades.put({ id, nome: it.nome, tipo: 'fixo', modoHora: it.modo || 'ate', agua: false, outraPessoa: '', aguaMl: it.aguaMl || 0,
      versoes: [{ desde, horarios }], criadoEm: desde, desativadoEm: null, atualizadoEm: agora(), excluido: false, ...jogo });
    criadas++;
  }
  return { criadas, comLore };
}

// Limpeza única: os remédios da Lua vêm da aba Lua (decisão de 04/12); some com os duplicados da rotina 2027
export async function limparDuplicadasLua() {
  for (const id of ['r27-coracao', 'r27-pressao']) { const a = await db.atividades.get(id); if (a && !a.excluido) await db.atividades.update(id, { excluido: true, atualizadoEm: agora() }); }
}

// ---------- Mercador ----------
// paga um total em recursos tirando primeiro dos que você tem mais (null se não der)
export function custoTotal(E, total) {
  const soma = Object.values(E.recursos).reduce((a, b) => a + b, 0); if (soma < total) return null;
  const r = {}; let falta = total;
  const ordem = Object.entries(E.recursos).sort((a, b) => b[1] - a[1]);
  while (falta > 0) { // tira em fatias para equilibrar entre os maiores
    ordem.sort((a, b) => (b[1] - (r[b[0]] || 0)) - (a[1] - (r[a[0]] || 0)));
    const [k, v] = ordem[0]; const disp = v - (r[k] || 0); if (disp <= 0) break;
    const tira = Math.min(disp, Math.max(1, Math.ceil(falta / 4)), falta); r[k] = (r[k] || 0) + tira; falta -= tira;
  }
  return falta > 0 ? null : r;
}
// fiado (Tião com 4 canecas): resgata faltando até 10%; o que falta vira dívida e sai do que você ganhar depois
export function custoFiado(E, total) {
  const soma = Object.values(E.recursos).reduce((a, b) => a + b, 0); if (soma >= total || soma < total * 0.9) return null;
  const r = { ...E.recursos }, maior = Object.entries(E.recursos).sort((a, b) => b[1] - a[1])[0][0]; r[maior] += total - soma;
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v > 0));
}
export async function lerMercador() { return (await db.meta.get('jogoMercador')) || { chave: 'jogoMercador', reais: [] }; }
export async function salvarReal(x) {
  const m = await lerMercador(), id = x.id || uid();
  const item = { id, nome: x.nome.trim(), valor: Number(x.valor) || 0, preco: Math.max(1, Math.round(Number(x.preco) || 0)), excluido: false };
  const reais = m.reais.filter((r) => r.id !== id).concat(item);
  await db.meta.put({ ...m, chave: 'jogoMercador', reais, atualizadoEm: agora() }); return id;
}
export async function excluirReal(id) { const m = await lerMercador(); await db.meta.put({ ...m, chave: 'jogoMercador', reais: m.reais.map((r) => (r.id === id ? { ...r, excluido: true } : r)), atualizadoEm: agora() }); }
export const comprarReal = (real, custo) => gastar(custo, 'Recompensa real: ' + real.nome, 'real:' + real.id + ':' + Date.now());
