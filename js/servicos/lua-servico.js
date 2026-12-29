// Lua (pet): perfil, passeios, saúde (vacinas, preventivos, remédios, peso, sintomas, exames, bucal), alimentação, banho, veterinários e consultas.
// Tabelas: luaReg (registros com data), luaPlanos (o que se repete/agenda), luaVets (contatos). Configurações em meta 'luaPerfil' e 'luaCfg'.
import { horaSemEla } from './casa-servico.js';
import { db, agora, uid } from '../db.js';
import { hojeStr, somaDias, difDias, marcar, versaoEm, podeEditar } from './rotina-servico.js';
import { rechavear, passeiosNosHorarios } from './passos-servico.js';

export const ATIV_PASSEIO = 'lua-passeio';
export const CFG_PADRAO = { passeios: { meta: 2, minutos: 30, horarios: [] }, refeicoes: { horarios: ['08:00', '19:00'], gDia: 0, racao: '' }, pessoas: ['Eu', 'Lavinia'] };
export const CATS = {
  vacina: { n: 'Vacina', ic: '💉', grupo: 'prev' }, vermifugo: { n: 'Vermífugo', ic: '🪱', grupo: 'prev' }, antipulgas: { n: 'Antipulgas', ic: '🐜', grupo: 'prev' },
  checkup: { n: 'Check-up', ic: '🩺', grupo: 'prev' }, bucal: { n: 'Limpeza de tártaro', ic: '🦷', grupo: 'prev' }, banho: { n: 'Banho e tosa', ic: '🛁', grupo: 'rotina' }, unhas: { n: 'Unhas', ic: '✂️', grupo: 'rotina' }, remedio: { n: 'Remédio', ic: '💊', grupo: 'trat' }
};
// sugestões de preventivos (intervalo em dias) — o usuário edita tudo antes de salvar
export const SUG_PLANOS = [['vacina', 'V10 (polivalente)', 365], ['vacina', 'Raiva', 365], ['vacina', 'Gripe canina', 365], ['vacina', 'Giárdia', 365], ['vermifugo', 'Vermífugo', 90], ['antipulgas', 'Antipulgas', 30], ['checkup', 'Check-up anual', 365], ['banho', 'Banho', 15], ['unhas', 'Cortar as unhas', 30], ['bucal', 'Limpeza de tártaro', 365]];

const vivo = (x) => !x.excluido;
export async function lerPerfil() { return (await db.meta.get('luaPerfil')) || { chave: 'luaPerfil', nome: 'Lua', docs: [] }; }
export async function salvarPerfil(p) { await db.meta.put({ ...p, chave: 'luaPerfil', atualizadoEm: agora() }); }
export async function lerCfg() { const c = await db.meta.get('luaCfg'); return { ...CFG_PADRAO, ...(c || {}), passeios: { ...CFG_PADRAO.passeios, ...(c?.passeios || {}) }, refeicoes: { ...CFG_PADRAO.refeicoes, ...(c?.refeicoes || {}) } }; }
// Meta de passeios do dia (v2.7.0): padrão + exceções por dia da semana em passeios.porDia { '0'..'6': { meta, minutos } }
// passeiosAntes (29/12): os dias de antes continuam com a meta que valia
export function metaPasseio(cfg, dia) { const p = cfg?.passeiosAntes && dia < cfg.passeiosAntes.ate ? cfg.passeiosAntes : cfg?.passeios, o = p?.porDia?.[new Date(dia + 'T12:00').getDay()] || {}; return { meta: o.meta ?? p?.meta ?? 2, minutos: o.minutos ?? p?.minutos ?? 30 }; }
// horários de antes de uma mudança: [{ ate (dia em que mudou), horarios }]; os dias anteriores continuam com os que valiam
const guardarHorarios = (antes, depois) => { const h = hojeStr(), a = antes?.horarios || [], l = (antes?.horariosAntes || []); return JSON.stringify(a) === JSON.stringify(depois?.horarios || []) || l.some((x) => x.ate === h) ? l : [...l, { ate: h, horarios: a }]; };
export const horariosEm = (x, dia) => (x?.horariosAntes || []).find((v) => dia < v.ate)?.horarios || x?.horarios || [];
export async function salvarCfg(c) {
  const a = await db.meta.get('luaCfg');
  if (c.refeicoes) c = { ...c, refeicoes: { ...c.refeicoes, horariosAntes: guardarHorarios(a?.refeicoes || CFG_PADRAO.refeicoes, c.refeicoes) } };
  await db.meta.put({ ...a, ...c, chave: 'luaCfg', atualizadoEm: agora() }); await garantirPasseio();
}

// Atividade de passeio na Rotina (conta no %). Os horários moram na Rotina: aqui só cria se faltar (pausada continua pausada)
export async function garantirPasseio() {
  if (await db.atividades.get(ATIV_PASSEIO)) return;
  await db.atividades.put({ id: ATIV_PASSEIO, nome: 'Passeio com a Lua', tipo: 'fixo', modoHora: 'as', agua: false, outraPessoa: 'Lavinia', versoes: [{ desde: hojeStr(), horarios: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, []])) }], criadoEm: hojeStr(), desativadoEm: null, atualizadoEm: agora(), excluido: false });
}

// ---- registros ----
export async function salvarReg(r) { const id = r.id || uid(); await db.luaReg.put({ excluido: false, ...r, id, atualizadoEm: agora() }); return id; }
export const excluirReg = (id) => db.luaReg.update(id, { excluido: true, atualizadoEm: agora() });
export async function salvarPlano(p) {
  const id = p.id || uid(), a = p.id ? await db.luaPlanos.get(p.id) : null;
  const mudou = a && p.horarios ? { horariosAntes: guardarHorarios(a, p), ...(a.avisos ? { avisos: rechavear(a.avisos, a.horarios || [], p.horarios) } : {}) } : {};
  await db.luaPlanos.put({ ativo: true, excluido: false, ...(a || {}), ...p, id, ...mudou, atualizadoEm: agora() }); return id;
}
export const excluirPlano = (id) => db.luaPlanos.update(id, { excluido: true, atualizadoEm: agora() });
export async function salvarVet(v) { const id = v.id || uid(); await db.luaVets.put({ excluido: false, ...v, id, atualizadoEm: agora() }); return id; }
export const excluirVet = (id) => db.luaVets.update(id, { excluido: true, atualizadoEm: agora() });

// Passeio: salva e acerta a atividade da Rotina — cada passeio preenche o horário escolhido (slot) ou o mais perto
// (outra pessoa levou = "outra pessoa fez"); excluir um passeio desfaz a marcação. Só hoje/ontem são editáveis.
export async function registrarPasseio(p) {
  const id = await salvarReg({ tipo: 'passeio', ...p });
  await sincPasseiosRotina(p.data);
  return id;
}
// direto na Rotina, sem abrir a aba da Lua: um passeio naquele horário
export const passeioNoHorario = (data, hora, quem = 'Eu') => registrarPasseio({ data, inicio: hora || new Date().toTimeString().slice(0, 5), slot: hora || '', min: 0, xixi: true, coco: false, quem, obs: '' });
export async function sincPasseiosRotina(dia) {
  const a = await db.atividades.get(ATIV_PASSEIO);
  if (!a || a.excluido || !podeEditar(dia)) return;
  const hs = [...(versaoEm(a.versoes, dia)?.horarios?.[new Date(dia + 'T12:00').getDay()] || [])].sort();
  const ps = (await db.luaReg.where('data').equals(dia).toArray()).filter((r) => !r.excluido && r.tipo === 'passeio').sort((x, y) => (x.inicio || '').localeCompare(y.inicio || ''));
  const marcs = (await db.marcacoes.where('data').equals(dia).toArray()).filter((m) => m.atividadeId === ATIV_PASSEIO);
  if (!hs.length) { // sem horário: feito ao bater a meta do dia ("outra pessoa fez" se nenhum foi seu)
    const meta = metaPasseio(await lerCfg(), dia).meta, v = ps.length >= meta ? (ps.some((p) => !p.quem || p.quem === 'Eu') ? 'f' : 'o') : null, atual = marcs.find((m) => !m.hora)?.valor || null;
    if (v !== atual && (v || atual === 'f' || atual === 'o')) await marcar(dia, ATIV_PASSEIO, '', v, v === 'o' ? ps[0]?.quem : null);
    return;
  }
  const noHorario = passeiosNosHorarios(hs, ps);
  for (let i = 0; i < hs.length; i++) {
    const p = noHorario[i], v = p ? (p.quem && p.quem !== 'Eu' ? 'o' : 'f') : null, atual = marcs.find((m) => m.hora === hs[i])?.valor || null;
    if (v !== atual && (v || atual === 'f' || atual === 'o')) await marcar(dia, ATIV_PASSEIO, hs[i], v, p?.quem || null);
  }
}

// Aplicação de um plano (vacina, preventivo, banho…): registra e agenda a próxima
export async function aplicar(plano, dados) {
  const data = dados.data || hojeStr();
  const prox = plano.intervaloDias > 0 ? somaDias(data, plano.intervaloDias) : null;
  const id = await salvarReg({ tipo: 'aplicacao', planoId: plano.id, cat: plano.cat, nome: plano.nome, data, vetId: dados.vetId || null, lote: dados.lote || '', valor: dados.valor || 0, obs: dados.obs || '', proxAntes: plano.proxima || null, ...(dados.quem ? { quem: dados.quem } : {}) });
  await db.luaPlanos.update(plano.id, { proxima: prox, ativo: prox ? plano.ativo !== false : false, atualizadoEm: agora() });
  return id;
}
export async function desfazerAplicacao(reg) {
  await excluirReg(reg.id);
  if (reg.planoId) await db.luaPlanos.update(reg.planoId, { proxima: reg.proxAntes, ativo: true, atualizadoEm: agora() });
}

// ---- dados agregados ----
export function criarLua({ regs, planos, vets, perfil, cfg, hoje = hojeStr(), atividades = [], marcacoes = [] }) {
  const R = regs.filter(vivo), P = planos.filter(vivo);
  const doTipo = (t) => R.filter((r) => r.tipo === t).sort((a, b) => (b.data + (b.hora || b.inicio || '')).localeCompare(a.data + (a.hora || a.inicio || '')));
  const passeios = doTipo('passeio'), pesos = doTipo('peso'), sintomas = doTipo('sintoma'), exames = doTipo('exame'), consultas = doTipo('consulta'), aplicacoes = doTipo('aplicacao'), escov = doTipo('escovacao'), marcos = doTipo('marco');
  const passHoje = passeios.filter((p) => p.data === hoje);
  const minHoje = passHoje.reduce((a, p) => a + (p.min || 0), 0);
  // sequência de dias batendo a meta de passeios
  const metaDe = (d) => metaPasseio(cfg, d), metaHoje = metaDe(hoje);
  let seq = 0; for (let d = passHoje.length >= metaHoje.meta ? hoje : somaDias(hoje, -1); ; d = somaDias(d, -1)) { if (passeios.filter((p) => p.data === d).length >= metaDe(d).meta) seq++; else break; if (seq > 999) break; }
  const ultimos7 = Array.from({ length: 7 }, (_, i) => { const d = somaDias(hoje, i - 6); const ps = passeios.filter((p) => p.data === d); return { d, n: ps.length, min: ps.reduce((a, p) => a + (p.min || 0), 0) }; });
  // planos: preventivos, banho e tratamentos
  const planosAtivos = P.filter((p) => p.ativo !== false);
  const prev = planosAtivos.filter((p) => p.cat !== 'remedio' && p.proxima).map((p) => ({ ...p, dias: difDias(p.proxima, hoje) })).sort((a, b) => a.proxima.localeCompare(b.proxima));
  const trat = planosAtivos.filter((p) => p.cat === 'remedio' && (!p.fim || p.fim >= hoje) && (!p.inicio || p.inicio <= hoje));
  const tratEnc = P.filter((p) => p.cat === 'remedio' && p.fim && p.fim < hoje).sort((a, b) => b.fim.localeCompare(a.fim));
  const dosesHoje = R.filter((r) => r.tipo === 'dose' && r.data === hoje);
  const refeicoesHoje = R.filter((r) => r.tipo === 'refeicao' && r.data === hoje);
  const pesoAtual = pesos[0]?.kg ?? null;
  const idade = perfil.nascimento ? idadeTxt(perfil.nascimento, hoje) : '';
  const custos = [...consultas, ...exames, ...aplicacoes].filter((r) => r.valor > 0);
  const vetPor = Object.fromEntries(vets.filter(vivo).map((v) => [v.id, v]));
  const alertas = prev.filter((p) => p.dias <= 7).map((p) => ({ k: p.id, txt: `${CATS[p.cat]?.ic || ''} ${p.nome}: ${p.dias < 0 ? 'atrasado ' + -p.dias + ' dia(s)' : p.dias === 0 ? 'hoje' : 'em ' + p.dias + ' dia(s)'}`, nivel: p.dias < 0 ? 'alto' : 'medio' }));
  const retornos = consultas.filter((c) => c.retorno && c.retorno >= hoje).sort((a, b) => a.retorno.localeCompare(b.retorno));
  return { metaDe, metaHoje, passeios, passHoje, minHoje, seq, ultimos7, pesos, pesoAtual, sintomas, exames, consultas, aplicacoes, escov, marcos, prev, trat, tratEnc, dosesHoje, refeicoesHoje, idade, custos, vetPor, alertas, retornos,
    vets: vets.filter(vivo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), planos: P };
}
export function idadeTxt(nasc, hoje = hojeStr()) {
  let m = (+hoje.slice(0, 4) - +nasc.slice(0, 4)) * 12 + (+hoje.slice(5, 7) - +nasc.slice(5, 7)); if (+hoje.slice(8, 10) < +nasc.slice(8, 10)) m--;
  if (m < 0) return ''; const a = Math.floor(m / 12), r = m % 12;
  return a ? `${a} ano${a > 1 ? 's' : ''}${r ? ' e ' + r + (r > 1 ? ' meses' : ' mês') : ''}` : `${r} ${r === 1 ? 'mês' : 'meses'}`;
}

// fora: períodos de "Lavinia fora"; muda só a hora mostrada, a marcação continua no horário do cadastro
// ---- itens no To-Do da Rotina (lembretes que não contam no %) ----
export function itensRotina(dia, { regs, planos, cfg, hoje = hojeStr(), fora = [] }) {
  const R = regs.filter(vivo), out = [], naHora = (h) => horaSemEla('lua', h, fora, dia);
  for (const p of planos.filter(vivo)) {
    if (p.ativo === false) continue;
    if (p.cat === 'remedio') {
      if ((p.inicio && dia < p.inicio) || (p.fim && dia > p.fim)) continue;
      for (const h of horariosEm(p, dia)) {
        const feito = R.find((r) => r.tipo === 'dose' && r.planoId === p.id && r.data === dia && r.hora === h);
        out.push({ k: `lua-d-${p.id}-${dia}-${h}`, hora: naHora(h), titulo: `💊 ${p.nome}${p.dose ? ' · ' + p.dose : ''}`, sub: feito?.quem ? 'remédio da Lua · ' + feito.quem + ' deu' : 'remédio da Lua', feito: !!feito, podeFeito: true, lua: { acao: 'dose', plano: p, hora: h, reg: feito } });
      }
    } else if (p.proxima && (p.proxima === dia || (dia === hoje && p.proxima < hoje))) {
      const atras = p.proxima < dia ? ` · atrasado desde ${p.proxima.slice(8, 10)}/${p.proxima.slice(5, 7)}` : '';
      out.push({ k: `lua-p-${p.id}-${dia}`, hora: '', titulo: `${CATS[p.cat]?.ic || '🐾'} ${p.nome} da Lua`, sub: (CATS[p.cat]?.n || '') + atras, feito: false, podeFeito: true, lua: { acao: 'plano', plano: p } });
    }
  }
  // aplicações feitas no dia continuam visíveis como resolvidas
  for (const a of R.filter((r) => r.tipo === 'aplicacao' && r.data === dia)) out.push({ k: `lua-a-${a.id}`, hora: '', titulo: `${CATS[a.cat]?.ic || '🐾'} ${a.nome} da Lua`, sub: a.quem ? a.quem + ' fez' : 'feito', feito: true, podeFeito: true, lua: { acao: 'desfazer', reg: a } });
  horariosEm(cfg.refeicoes, dia).forEach((h, i) => {
    const feito = R.find((r) => r.tipo === 'refeicao' && r.data === dia && r.slot === i);
    out.push({ k: `lua-r-${dia}-${i}`, hora: naHora(h), titulo: `🥣 Refeição da Lua`, sub: (cfg.refeicoes.racao || 'alimentação') + (feito?.quem ? ' · ' + feito.quem + ' deu' : ''), feito: !!feito, podeFeito: true, lua: { acao: 'refeicao', slot: i, hora: h, reg: feito, avisos: cfg.refeicoes.avisos } });
  });
  return out;
}
export async function marcarRotina(item, dia, feito, quem = null) {
  const L = item.lua;
  if (L.acao === 'dose') { if (feito) await salvarReg({ tipo: 'dose', planoId: L.plano.id, data: dia, hora: L.hora, ...(quem ? { quem } : {}) }); else if (L.reg) await excluirReg(L.reg.id); }
  else if (L.acao === 'refeicao') { if (feito) await salvarReg({ tipo: 'refeicao', data: dia, slot: L.slot, hora: L.hora, ...(quem ? { quem } : {}) }); else if (L.reg) await excluirReg(L.reg.id); }
  else if (L.acao === 'plano' && feito) await aplicar(L.plano, { data: dia, quem });
  else if (L.acao === 'desfazer' && !feito) await desfazerAplicacao(L.reg);
}


// ---- jogo (Fase 8) ----
// cuidados que, vencidos, viram "Chamados da Farejadora" no rádio do Refúgio
export const CUIDADOS = ['banho', 'unhas', 'bucal'];
export const cuidadosVencidos = (planos, hoje = hojeStr()) => planos.filter((p) => vivo(p) && p.ativo !== false && CUIDADOS.includes(p.cat) && p.proxima && p.proxima < hoje).map((p) => ({ ...p, dias: difDias(hoje, p.proxima) })).sort((a, b) => a.proxima.localeCompare(b.proxima));
const proxMes = (m) => { const [a, mm] = m.split('-').map(Number); return mm === 12 ? `${a + 1}-01-01` : `${a}-${String(mm + 1).padStart(2, '0')}-01`; };
// meses fechados com remédios e preventivos sem atraso (troféu "Guardião da Lua"); precisa ter havido algum cuidado no mês
export function mesesGuardiao(regs, planos, hoje = hojeStr()) {
  const R = regs.filter(vivo), P = planos.filter(vivo), atual = hoje.slice(0, 7);
  const apl = R.filter((r) => r.tipo === 'aplicacao' && CATS[r.cat]?.grupo === 'prev');
  const doses = new Set(R.filter((r) => r.tipo === 'dose').map((r) => r.planoId + '|' + r.data + '|' + r.hora));
  const rem = P.filter((p) => p.cat === 'remedio' && p.inicio && (p.horarios || []).length);
  const datas = [...apl.map((a) => a.data), ...rem.map((p) => p.inicio)].filter(Boolean).sort();
  if (!datas.length) return [];
  const out = [];
  for (let m = datas[0].slice(0, 7); m < atual; m = proxMes(m).slice(0, 7)) {
    const ini = m + '-01', fim = somaDias(proxMes(m), -1);
    let esperado = 0, falhou = false;
    for (const p of rem) for (let d = p.inicio > ini ? p.inicio : ini; d <= fim && (!p.fim || d <= p.fim); d = somaDias(d, 1)) for (const h of horariosEm(p, d)) { esperado++; if (!doses.has(p.id + '|' + d + '|' + h)) falhou = true; }
    for (const a of apl) {
      if (a.data >= ini && a.data <= fim) { esperado++; if (a.proxAntes && a.data > a.proxAntes) falhou = true; }
      else if (a.proxAntes && a.proxAntes <= fim && a.data > fim) falhou = true; // venceu neste mês e só foi feito depois
    }
    for (const p of P) if (CATS[p.cat]?.grupo === 'prev' && p.ativo !== false && p.proxima && p.proxima <= fim) falhou = true; // ainda em atraso
    if (esperado && !falhou) out.push(m);
  }
  return out;
}
export function bonusLua({ regs = [], planos = [] }, inicio = '', hoje = hojeStr()) {
  const r = {}, add = (d, it) => { if (d && d < hoje && (!inicio || d >= inicio)) (r[d] ||= []).push(it); };
  for (const a of regs.filter((x) => vivo(x) && x.tipo === 'aplicacao')) {
    if (a.cat === 'vacina' && (!a.proxAntes || a.data <= a.proxAntes)) add(a.data, { id: 'lua-vacina|' + a.id, area: 'laco', xp: 40, rec: 15 });
    if (CUIDADOS.includes(a.cat) && a.proxAntes && a.data > a.proxAntes) add(a.data, { id: 'lua-chamado|' + a.id, area: 'laco', xp: 30, rec: 10 });
  }
  for (const m of mesesGuardiao(regs, planos, hoje)) add(proxMes(m), { id: 'lua-guardiao|' + m, area: 'laco', xp: 100, rec: 30, bau: true });
  return r;
}
export const dataGuardiao = proxMes;
