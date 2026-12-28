import assert from 'node:assert';
import fs from 'node:fs';
const P=fs.readFileSync(new URL('../js/servicos/pessoal-servico.js', import.meta.url),'utf8');
const ini=P.indexOf('// v2.38.0: checklist'), fim=P.indexOf('\n}', P.indexOf('export function novoHist'))+2;
const E=fs.readFileSync(new URL('../js/servicos/estudos-servico.js', import.meta.url),'utf8');
const of=E.slice(E.indexOf('export function ofensiva'), E.indexOf('\n}', E.indexOf('export function ofensiva'))+2);
const soma=(s,n)=>{const d=new Date(s+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const m=new Function('somaDias','hojeStr','difDias','FONTES', (P.slice(ini,fim)+of).replace(/export /g,'')+';return {progressoItens,doMes,focosDe,novoHist,ofensiva,salaDe}')(soma,()=>'2027-01-10',(a,b)=>(new Date(a)-new Date(b))/864e5,{});
assert.equal(m.progressoItens(1000,[{valor:300,feito:true},{valor:700,feito:false}]),300);
assert.equal(m.progressoItens(10,[{feito:true},{feito:false}]),5);
assert.equal(m.progressoItens(10,[]),null);
assert.deepEqual(m.doMes({paiId:'a',de:1199,alvo:2398,atual:1500}),[301,1199]);
assert.deepEqual(m.doMes({alvo:5,atual:2}),[2,5]);
const L=[{id:'a',grupoId:'a',inicio:'2027-01-01',fim:'2027-01-31',estado:'concluida',concluidaEm:'2027-01-09'},{id:'a-r02',grupoId:'a',inicio:'2027-02-01',fim:'2027-02-28',estado:'futura'},{id:'b',inicio:'2027-01-01',fim:'2027-01-05',estado:'encerrada'}];
const r=m.focosDe({ids:['a','b']},L,'2027-01-10');
assert.deepEqual(r.ids,['a']); assert.equal(r.atuais[0].id,'a-r02'); assert.equal(r.trofeus.length,1);
const sala=m.salaDe(r.trofeus,L,'2027');
assert.equal(sala[0].total,1); assert.equal(sala[0].cartoes[0].repete,true); assert.ok(sala[0].cartoes[0].ganhos.has(1));
assert.equal(m.salaDe([],L,'2026')[0].total,0);
console.log('regras ok');
// v2.40.0: passo a passo do dia e lembretes por horário
{ const { montarPassos, passoAgora, proximoPasso, rechavear, avisoDe, nomeDe, duracao } = await import('data:text/javascript,' + encodeURIComponent(fs.readFileSync(new URL('../js/servicos/passos-servico.js', import.meta.url), 'utf8')));
  const p = (id, hora, pronto = false) => ({ k: id + hora, id, hora, dur: duracao({ id }, hora), pronto });
  const dia = (feitos = []) => montarPassos([['r27-pos', '06:30'], ['r27-pos', '07:05'], ['r27-cafe', '08:00'], ['r27-ronda', '09:25'], ['r27-abrir', '09:30'], ['r27-cafe', '12:30'], ['r27-abrir', '19:30']].map(([i, h]) => p(i, h, feitos.includes(i + h))), { util: true });
  const L = dia();
  const livre = L.find((x) => x.livre); assert.deepEqual([livre.ini, livre.fim], [510, 565]);
  assert.equal(L.find((x) => x.k === 'r27-abrir09:30').fim, 1170);
  assert.equal(passoAgora(L, 425).k, 'r27-pos07:05'); assert.equal(passoAgora(L, 760).k, 'r27-cafe12:30');
  assert.equal(passoAgora(dia(['r27-abrir09:30']), 700).andamento, true); assert.equal(passoAgora(L, 1300), null);
  assert.equal(proximoPasso(L, 1000).hora, '19:30'); assert.equal(nomeDe({ id: 'r27-cafe' }, '16:00'), 'Café da tarde');
  assert.deepEqual(rechavear({ '19:00': { t: 'x' } }, ['08:00', '19:00'], ['08:00', '20:00']), { '20:00': { t: 'x' } });
  assert.deepEqual(rechavear({ '19:00': { t: 'x' } }, ['19:00'], ['19:00', '20:00']), { '19:00': { t: 'x' } }); assert.equal(avisoDe({ '': { t: '' } }, ''), null);
  assert.deepEqual(avisoDe({ '': { t: 'x', q: true } }, ''), { i: ['x'] }); assert.equal(avisoDe({ '': { i: [] } }, ''), null);
  const { horaPasseio: hp } = await import('data:text/javascript,' + encodeURIComponent(fs.readFileSync(new URL('../js/servicos/passos-servico.js', import.meta.url), 'utf8')));
  assert.deepEqual([0, 1, 2, 3, 4].map((feitos) => hp({ feitos, meta: 4 })), ['06:05', '12:00', '17:00', '20:00', '20:00']); assert.equal(hp({ feitos: 2, meta: 2, fds: true }), '12:00');
  console.log('passos ok'); }
// v2.47.0: noite depois do trabalho estendido, folgas, "Lavinia fora" por período e quem vence na sincronização
{ const ler = (p) => fs.readFileSync(new URL('../js/' + p, import.meta.url), 'utf8'), fn = (t, a, b) => t.slice(t.indexOf(a), t.indexOf(b, t.indexOf(a)));
  const D = ler('servicos/dia-servico.js'), nh = new Function(fn(D, 'export const min =', '// Aplica').replace(/export /g, '') + fn(D, 'export function ajustarNoite', 'export async function trabalhoEstendeu').replace('export ', '') + ';return { ajustarNoite, acordarDe }')();
  const o = (id, hora) => ({ a: { id }, hora }), noite = [o('r27-abrir', '09:30'), o('r27-abrir', '19:30'), o('r27-gastos', '19:45'), o('r27-futebol', '20:00'), o('r27-fogueira', '21:45'), o('r27-luzes', '22:30')];
  assert.deepEqual(nh.ajustarNoite(noite, '20:30').map((x) => x.hora), ['09:30', '20:30', '20:45', '20:00', '22:00', '22:30']);
  assert.equal(nh.ajustarNoite(noite, '19:00'), noite);
  assert.equal(nh.acordarDe([{ a: { id: 'r27-acordar' }, hora: '06:30', horaOrig: '06:00' }], { acordar: '06:30' }), '06:00'); assert.equal(nh.acordarDe([], { acordar: '06:30' }), '06:30');
  const Fg = ler('servicos/folgas.js'), fg = (cfg) => new Function('cfg', fn(Fg, 'export const FERIADOS', '// itens da Rotina').replace(/export /g, '') + fn(Fg, 'export const ehFolga', 'export const nomeFolga').replace(/export /g, '') + ';return { ehFolga, ehUtil }')({ value: { dias: {}, nomes: {}, tipo: {}, ...cfg } });
  assert.deepEqual(['2026-12-24', '2026-12-25', '2026-12-26', '2027-02-09'].map(fg({}).ehUtil), [true, false, false, true]);
  assert.equal(fg({ tipo: { '2026-12-23': true } }).ehUtil('2026-12-23'), false); assert.equal(fg({ dias: { '2026-12-25': false }, tipo: { '2026-12-25': true } }).ehUtil('2026-12-25'), true);
  const C = ler('servicos/casa-servico.js'), cs = new Function(fn(C, 'export const periodosFora', 'export async function mudarFora').replace(/export /g, '') + 'const ehFixa = (t) => t.freq === "diaria" || t.freq === "semanal";' + fn(C, 'function naData', '// dados da Casa') + ';return { periodosFora, naData }')();
  const per = cs.periodosFora({ fora: { on: true, desde: '2027-01-05' } }), louca = { fora: true, freq: 'diaria', quem: 'eu', periodos: per }, gel = { freq: 'mensal', quem: 'lavinia', quemFora: 'eu', periodos: per };
  assert.equal(cs.naData(louca, '2027-01-04'), null); assert.ok(cs.naData(louca, '2027-01-05')); assert.equal(cs.naData(louca, '2027-01-09'), null);
  assert.equal(cs.naData(gel, '2027-01-04').rotina, false); assert.equal(cs.naData(gel, '2027-01-05').rotina, undefined);
  const vence = new Function(fn(ler('sync.js'), 'const venceDrive', 'let aplicando') + ';return venceDrive')();
  assert.deepEqual([vence({ atualizadoEm: '2' }, { atualizadoEm: '1' }), vence({ atualizadoEm: '1' }, { atualizadoEm: '2' }), vence({ atualizadoEm: '1', a: 1 }, { atualizadoEm: '1', a: 2 }), vence({ atualizadoEm: '1', a: 1 }, { atualizadoEm: '1', a: 1 }), vence({}, undefined)], [true, false, true, false, true]);
  console.log('revisão 2.47 ok'); }

// v2.48.0: números do relógio e leitura do print do estresse
{ const url = (t) => 'data:text/javascript,' + encodeURIComponent(t), ler = (p) => fs.readFileSync(new URL('../js/servicos/' + p, import.meta.url), 'utf8');
  const banco = new Map(); globalThis.__sDia = { get: async (k) => banco.get(k), put: async (r) => banco.set(r.id, r) };
  const G = await import(url(ler('relogio-servico.js').replace(/^import .*db\.js';$/m, "const db = { sDia: globalThis.__sDia }, agora = () => 'x';").replace(/^import .*sono-servico\.js';$/m, 'const minutosEntre = (a, b) => Math.round((new Date(b) - new Date(a)) / 60000);')));
  assert.deepEqual(['7h12', '7:12', '432', '7h', '45 min', ''].map(G.lerTempo), [432, 432, 432, 420, 45, null]); assert.ok(Number.isNaN(G.lerTempo('7h75')) && Number.isNaN(G.lerTempo('abc')));
  assert.deepEqual(['7.152', '7152', '5,29', '5.29', ''].map(G.lerValor), [7152, 7152, 5.29, 5.29, null]); assert.ok(Number.isNaN(G.lerValor('-3')));
  assert.deepEqual([59, 60, 74, 75, 85, 100].map((v) => G.faixa('score', v)[1]), ['Precisa de atenção', 'Razoável', 'Razoável', 'Boa', 'Excelente', 'Excelente']); assert.equal(G.faixa('ages', 400)[1], 'Alto'); assert.equal(G.faixa('antiox', 80)[1], 'Adequado');
  assert.ok(G.conferir({ real: '6h', prof: '5h', rem: '2h' }).erros.real); assert.ok(G.conferir({ score: '101' }).erros.score); assert.deepEqual(G.conferir({ real: '6h47', prof: '1h25', rem: '1h13' }).erros, {});
  await G.salvarDia('2026-12-22', { passos: 7000, score: 80 }); await G.salvarDia('2026-12-22', { score: null, real: 400 });
  const D = G.porDia([...banco.values(), { data: '2026-12-22', tipo: 'fruta', n: 2 }], [{ deitou: '2026-12-20T23:00', levantou: '2026-12-21T06:30' }, { deitou: '2026-12-21T23:00', levantou: '2026-12-22T06:30' }]);
  assert.deepEqual(D, { '2026-12-22': { passos: 7000, real: 400, fruta: 2 }, '2026-12-21': { real: 450, antigo: true } });
  await G.salvarDia('2026-12-22', { passos: null, real: null }); assert.equal(banco.get('2026-12-22|relogio').excluido, true);
  // print sintético com as medidas do Samsung Health: 10/20/60/10 % e a curva das 6h às 18h
  const { lerEstresse } = await import(url(ler('estresse-leitor.js'))), W = 1080, H = 1300, data = new Uint8ClampedArray(W * H * 4), C = [[10, 157, 255], [71, 208, 18], [255, 238, 62], [255, 118, 24]];
  const ret = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([...c, 255], (j * W + i) * 4); };
  ret(0, 0, W, H, [23, 24, 26]); assert.ok(lerEstresse({ width: W, height: H, data }).erro);
  ret(74, 564, 933, 3, [72, 72, 74]); for (let x = 307; x < 773; x++) ret(x, x === 540 ? 280 : 400, 1, 10, C[2]);
  [10, 20, 60, 10].forEach((v, i) => { ret(74, 729 + i * 134, 933, 62, [58, 58, 60]); ret(82, 737 + i * 134, Math.round(918 * v / 100), 46, C[i]); });
  const r = lerEstresse({ width: W, height: H, data }); assert.deepEqual(r.pct, [10, 20, 60, 10]); assert.ok(Math.abs(r.pontos[0].h - 6) < .2 && Math.abs(r.pontos.at(-1).h - 18) < .2 && Math.abs(r.pico - 12) < .1, JSON.stringify([r.pontos[0], r.pontos.at(-1), r.pico]));
  console.log('relógio 2.48 ok'); }
// v2.51.0: Finanças do zero (fin-conta.js). Números inventados: o repositório é público.
{ const F = await import('data:text/javascript,' + encodeURIComponent(fs.readFileSync(new URL('../js/servicos/fin-conta.js', import.meta.url), 'utf8')));
  assert.deepEqual(['1.500', '1500', '12,5', '12.50', 'R$ 1.234,56', '0', '', '-3', '1,2,3', 'abc', '1e9', '99999999'].map(F.lerValor), [1500, 1500, 12.5, 12.5, 1234.56, 0, NaN, NaN, NaN, NaN, NaN, NaN]);
  assert.deepEqual([F.addMes('2027-12', 1), F.addMes('2027-01', -1), F.addMes('2027-03', -15), F.difMes('2028-02', '2027-12'), F.diaSeguro('2027-02', 31), F.diaSeguro('2028-02', 30)], ['2028-01', '2026-12', '2025-12', 2, '2027-02-28', '2028-02-29']);
  // cartão que fecha dia 1 e vence dia 8; e outro que fecha 29 e vence 4 do mês seguinte
  const A = { id: 'a', nome: 'A', fechamento: 1, vencimento: 8 }, B = { id: 'b', nome: 'B', fechamento: 29, vencimento: 4 }, v = (k, d) => F.vencimentoDe(k, F.faturaDe(k, d));
  assert.deepEqual([v(A, '2027-01-01'), v(A, '2027-01-31'), v(B, '2027-01-28'), v(B, '2027-01-29'), v(A, '2027-12-05')], ['2027-02-08', '2027-02-08', '2027-02-04', '2027-03-04', '2028-01-08']);
  // agenda: uma vez, todo mês até um mês, a cada 6 meses, uma vez por ano, e o cadastro antigo sem início
  const cai = (f, L) => L.map((m) => F.noMes(f, m));
  assert.deepEqual(cai({ periodo: 'unica', inicio: '2027-02' }, ['2027-01', '2027-02', '2028-02']), [false, true, false]);
  assert.deepEqual(cai({ periodo: 'mensal', inicio: '2027-02', fim: '2027-04' }, ['2027-01', '2027-02', '2027-04', '2027-05']), [false, true, true, false]);
  assert.deepEqual(cai({ periodo: 'semestral', inicio: '2027-06', fim: '2029-12' }, ['2026-12', '2027-06', '2027-07', '2027-12', '2029-12', '2030-06']), [false, true, false, true, true, false]);
  assert.deepEqual(cai({ periodo: 'anual', inicio: '2027-03' }, ['2027-03', '2027-04', '2028-03']), [true, false, true]); assert.equal(F.noMes({ periodo: 'mensal' }, '2027-01'), true);
  // peso no dia a dia: conta da agenda não pesa, parcelado conta inteiro na compra, estorno devolve
  const g = (o) => ({ id: 'x', tipo: 'desp', categoriaId: 'mercado--0', contaId: 'c', data: '2027-01-10', valor: 100, valorBRL: 100, ...o });
  assert.deepEqual([g(), g({ parcela: { n: 1, total: 3, totalValor: 300 } }), g({ parcela: { n: 2, total: 3 } }), g({ fixaId: 'f' }), g({ tipo: 'rec', cartaoId: 'a' }), g({ tipo: 'rec' }), g({ excluido: true }), g({ _bloq: true }), g({ tipo: 'pg', fixaId: 'f' }), { tipo: 'transf' }].map(F.valorNovo), [100, 300, 0, 0, -100, 0, 0, 0, 0, 0]);
  assert.deepEqual(F.diasComLanc([{ data: '2027-01-02' }, { data: '2027-01-02' }, { data: '2027-01-05', grupoId: 'p' }, { data: '2027-02-05', grupoId: 'p' }, { data: '2027-01-09', excluido: true }]), ['2027-01-02', '2027-01-05']);
  assert.deepEqual([F.ritmo(50, 100, .5), F.ritmo(51, 100, .5), F.ritmo(101, 100, 1), F.ritmo(1, 0, .5), F.ritmo(0, 0, .5)].map((r) => r.n), ['No ritmo', 'Acima do ritmo', 'Estourou', 'Fora do teto', 'Sem teto']);
  // sem controle: impulso conta inteiro; o resto só no que passa do teto; estorno não vira negativo
  const sc = F.semControle([{ id: 1, data: '1', categoriaId: 'k', v: 60 }, { id: 2, data: '2', categoriaId: 'k', v: 60 }, { id: 3, data: '3', categoriaId: 'k', v: 10 }, { id: 4, data: '1', categoriaId: 'z', v: 5, imp: true }, { id: 5, data: '4', categoriaId: 'k', v: -30 }], () => 100);
  assert.deepEqual(sc, { 1: 0, 2: 20, 3: 10, 4: 5, 5: 0 });

  // ---------- um plano inteiro ----------
  const cat = (id, paiId) => ({ id, nome: id, tipo: 'desp', paiId }), mes = (m, o) => ({ id: 'mes|' + m, renda: 1000, casa: 300, bolsa: 0, gl: 0, certo: true, credito: false, tetos: { m: 200, l: 100 }, fat: {}, ...o });
  const D = (o = {}) => ({ categorias: [cat('m', 'mercado'), cat('l', 'lazer')], contas: [{ id: 'c1', ordem: 1 }, { id: 'c0', ordem: 0 }], cartoes: [{ ...B, contaId: 'c1' }, { ...A, contaId: 'c0' }], caixinhas: [{ id: 'cx', contaId: 'c0', saldoInicial: 500, saldoEm: '2027-01-03' }], lancs: [],
    fixas: [{ id: 'casa1', nome: 'Luz', valor: 120, dia: 10, periodo: 'mensal', inicio: '2027-01', grupo: 'casa' }, { id: 'fx', nome: 'Curso', valor: 50, dia: 31, periodo: 'mensal', inicio: '2027-01', fim: '2027-02', grupo: 'fixo' }, { id: 'ass', nome: 'Streaming', valor: 20, dia: 5, periodo: 'mensal', inicio: '2027-01', grupo: 'fixo', cartaoId: 'a' }],
    planos: [mes('2027-01', { credito: true, fat: { a: 500 } }), mes('2027-02'), { id: 'base|2027', m: '2027-01', valor: 500 }, { id: 'cfg|fin', meta: 1000 }], ...o });
  let f = F.criarFin(D(), '2026-12-28'), P = f.plano('2027').meses;
  assert.deepEqual(f.cartoes.map((k) => k.id), ['a', 'b']); assert.equal(f.reserva().esp, null); assert.equal(f.mesPlano('2026-12').vazio, true);
  // jan: 1000 − 300 casa − 50 fixo − 500 fatura − 300 dia a dia = −150, vai para o crédito e sai em fevereiro; fev: 1000 − 300 − 50 − 20 assinatura − 150 − 300 = 180
  assert.deepEqual([P[0].sobra, P[0].combinado, P[0].guarda, P[0].total, P[1].credAnt, P[1].guarda, P[1].total], [-150, 150, 0, 500, 150, 180, 680]);
  // mar em diante herda fevereiro como provisório, sem o curso que acabou: 1000 − 300 − 20 − 300 = 380
  assert.deepEqual([P[2].certo, P[2].herdado, P[2].guarda, P[2].total, f.plano('2027').bate], [false, '2027-02', 380, 1060, '2027-03']);
  assert.equal(f.plano('2028').meses[0].total, F.r2(P[11].total + 380)); // o ano seguinte continua de onde este termina
  // compra no crédito dentro do combinado não muda o fechamento; estourar no Pix sai da reserva e não aumenta o crédito
  const com = (lancs, h = '2027-01-20', o = {}) => F.criarFin(D({ lancs, ...o }), h);
  P = com([g({ id: '1', categoriaId: 'm', cartaoId: 'a', contaId: null, fatura: '2027-02', valor: 100, valorBRL: 100 })]).plano('2027').meses; assert.deepEqual([P[0].total, P[1].credAnt, P[1].total], [500, 150, 680]);
  P = com([g({ id: '1', categoriaId: 'm', valor: 400, valorBRL: 400 })]).plano('2027').meses; assert.deepEqual([P[0].combinado, P[0].guarda, P[0].total], [150, -100, 400]);
  // salário recebido troca a previsão só do mês dele; outra entrada soma; a bolsa da Lavinia que sobra entra no total
  P = com([g({ id: 's', tipo: 'rec', categoriaId: 'n-salario', valor: 1200, valorBRL: 1200 }), g({ id: 'o', tipo: 'rec', categoriaId: 'n-outra', valor: 10, valorBRL: 10 })]).plano('2027').meses; assert.deepEqual([P[0].renda, P[1].renda, P[0].total], [1210, 1000, 560]);
  P = com([], '2027-01-20', { planos: [mes('2027-01', { bolsa: 90, gl: 60 }), mes('2027-02', { bolsa: 90, gl: 120 }), { id: 'base|2027', m: '2027-01', valor: 0 }] }).plano('2027').meses; assert.deepEqual([P[0].junta, P[0].ajuda, P[1].junta, P[1].ajuda, P[1].dela], [30, 0, 0, 30, 30]);
  // agenda do mês: fatura calculada, assinatura dentro da fatura (não soma duas vezes), pago e dia 31 em mês curto
  f = com([{ id: F.idPago('casa1', '2027-02'), tipo: 'pg', fixaId: 'casa1', data: '2027-02-09', valor: 120 }], '2027-02-10');
  assert.deepEqual(f.agenda('2027-02').map((x) => [x.id, x.venc.slice(8), x.valor, x.pago, x.naFatura]), [['ass', '05', 20, false, '2027-03'], ['fat-a', '08', 20, false, null], ['casa1', '10', 120, true, null], ['fx', '28', 50, false, null]]);
  assert.deepEqual(f.totalAgenda('2027-02'), { total: 190, pago: 120 });
  // categoria apagada: o gasto continua no grupo dela
  f = com([g({ id: '1', categoriaId: 'm', valor: 30, valorBRL: 30 })], '2027-01-20', { categorias: [{ ...cat('m', 'mercado'), excluido: true }, cat('l', 'lazer')] }); const gm = f.grupos('2027-01')[0]; assert.deepEqual([gm.id, gm.gasto, gm.teto, gm.itens[0].nome], ['mercado', 30, 0, 'Categoria apagada']);

  // ---------- jogo: só sim/não e datas ----------
  const J = (lancs, h, o, ant) => F.resumoJogo(com(lancs, h, o), ant);
  let j = J([g({ id: '1', categoriaId: 'm', data: '2027-01-01', valor: 9, valorBRL: 9 }), g({ id: '2', categoriaId: 'm', data: '2027-01-02', valor: 50, valorBRL: 50 }), { id: F.idPago('fat-a', '2027-01'), tipo: 'pg', fixaId: 'fat-a', data: '2027-01-08', valor: 500 }], '2027-01-04');
  assert.deepEqual([j.dias, j.estouro['2027-01'], j.faturas], [{ '2027-01-01': true, '2027-01-02': false, '2027-01-03': true }, false, { 'a|2027-01': '2027-01-08' }]); assert.ok(!/\b(9|50|500)\b/.test(JSON.stringify(j).replace(/2027-\d\d(-\d\d)?/g, '')));
  j = J([g({ id: '1', categoriaId: 'm', data: '2027-01-31', valor: 90, valorBRL: 90 }), { id: F.idPago('fat-a', '2027-01'), tipo: 'pg', fixaId: 'fat-a', data: '2027-01-09', valor: 500 }], '2027-02-02', {}, { faturas: { 'a|2027-01': '2027-01-08' }, conferido: { '2027-01-03': true } });
  assert.deepEqual([j.dias['2027-01-31'], j.meses['2027-01'], j.saude70['2027-01'], j.faturas, j.metasMes, j.conferido], [true, true, true, {}, {}, { '2027-01-03': true }]); // o último dia do mês também é avaliado; fatura paga depois do vencimento não conta
  j = J([g({ id: '1', categoriaId: 'l', data: '2027-01-10', valor: 101, valorBRL: 101, imp: true })], '2027-02-02', { caixinhas: [{ id: 'cx', contaId: 'c0', saldoInicial: 549, saldoEm: '2027-02-01' }] }); assert.deepEqual([j.estouro['2027-01'], j.meses['2027-01'], j.saude70['2027-01'], j.metasMes['2027-01']], [true, false, false, true]);
  assert.deepEqual(J([], '2027-02-02').meses, {}); // mês sem nada lançado não ganha prêmio de mês
  assert.equal(J([], '2027-02-11', { caixinhas: [{ id: 'cx', contaId: 'c0', saldoInicial: 9999, saldoEm: '2027-02-11' }] }).metasMes['2027-01'], undefined); // conferido depois do dia 10 não vale

  // ---------- arquivo do plano ----------
  const arq = (o) => JSON.stringify({ tipo: 'plano-financas', v: 1, meta: 10, base: { m: '2027-01', valor: 5 }, cartoes: [{ id: 'a', fechamento: 1, vencimento: 8 }], caixinhas: [{ contaId: 'c0', nome: 'X', saldo: 5 }], itens: [{ id: 'i', nome: 'Luz', valor: 1, dia: 1, periodo: 'mensal', inicio: '2027-01', grupo: 'casa' }], meses: { '2027-01': { renda: 1, casa: 1, tetos: { m: 1 }, fat: { a: 1 }, certo: true } }, ...o });
  const ok = F.lerArquivoPlano(arq()); assert.deepEqual([ok.meses['2027-01'].credito, ok.itens[0].fim, ok.base.valor], [false, null, 5]);
  for (const o of [{ tipo: 'x' }, { meses: {} }, { meses: { '2027-13': { renda: 1, casa: 1 } } }, { meses: { '2027-01': { renda: '1', casa: 1 } } }, { meses: { '2027-01': { renda: 1, casa: 1, tetos: { 'a b': 1 } } } }, { itens: [{ id: 'i', nome: 'Luz', valor: -1, dia: 1, periodo: 'mensal', inicio: '2027-01', grupo: 'casa' }] }, { itens: [{ id: 'i', nome: 'Luz', valor: 1, dia: 1, periodo: 'mensal', inicio: '2027-05', fim: '2027-01', grupo: 'casa' }] }, { base: { m: 'x', valor: 1 } }, { cartoes: [{ id: 'a', fechamento: 0, vencimento: 8 }] }]) assert.throws(() => F.lerArquivoPlano(arq(o)), /Plano com erro|não é um plano/);
  assert.throws(() => F.lerArquivoPlano('{'), /JSON/);
  console.log('finanças ok'); }

// v2.52.0: banco (nomes e valores inventados)
{ const B = await import('../js/servicos/banco-conta.js'), F = await import('../js/servicos/fin-conta.js');
  assert.deepEqual(['Compra no débito|PADARIA X', 'Pix enviado Fulano de Tal', 'Pagamento com Pix 123.456.789 FULANO', 'Loja Y 2/10', 'Loja - Parcela 1/3', '99'].map(B.nomeDe), ['PADARIA X', 'Fulano de Tal', 'FULANO', 'Loja Y', 'Loja', '99']);
  const itens = [{ banco: 'MeuPluggy', contas: [{ id: 'nc', tipo: 'BANK', nome: 'Nu Pagamentos S.A.' }, { id: 'nk', tipo: 'CREDIT', nome: 'croma-platinum' }] }, { banco: 'MeuPluggy', contas: [{ id: 'mc', tipo: 'BANK', nome: 'Mercado Pago (Conta)' }] }, { banco: 'Outro', contas: [{ id: 'z', tipo: 'BANK', nome: 'Banco Z' }] }, { itemId: 'i', erro: 'x' }];
  const cat = (id, paiId) => ({ id, nome: id, tipo: 'desp', paiId }), fin = (o = {}, hoje = '2027-01-20') => F.criarFin({ categorias: [cat('mercado--0', 'mercado'), cat('n-lazer', 'lazer')], contas: [{ id: 'c-nubank' }, { id: 'c-mp' }], cartoes: [{ id: 'k-nubank', nome: 'N', contaId: 'c-nubank', fechamento: 1, vencimento: 8 }], caixinhas: [],
    fixas: [{ id: 'luz', nome: 'Energia', valor: 100, dia: 15, periodo: 'mensal', inicio: '2027-01', grupo: 'casa' }, { id: 'st', nome: 'Filmes+', valor: 20, dia: 10, periodo: 'mensal', inicio: '2027-01', grupo: 'fixo', cartaoId: 'k-nubank' }], planos: [{ id: 'mes|2027-01', renda: 1, certo: true, tetos: {}, fat: { 'k-nubank': 500 } }, { id: 'mes|2027-02', renda: 1, certo: true, tetos: {}, fat: {} }], ...o }, hoje);
  const { mapa, fora } = B.mapear(itens, fin().cartoes); assert.deepEqual([Object.values(mapa).map((x) => x.onde), fora], [['c:c-nubank', 'k:k-nubank', 'c:c-mp'], ['Banco Z']]);
  let n = 0; const t = (conta, data, descricao, valor, categoria = '', tipo = 'DEBIT', o = {}) => ({ id: 't' + n++, conta, data, descricao, valor, categoria, tipo, ...o }), g = (o) => ({ tipo: 'desp', categoriaId: 'n-lazer', ...o, valorBRL: o.valor }), C = (tx, o, k = {}) => B.conferir({ tx, mapa, fin: fin(o), desde: '2027-01-01', ...k });
  // dinheiro que só muda de lugar, entradas e parcelas antigas ficam de fora
  assert.deepEqual(C([t('nc', '2027-01-05', 'Aplicação RDB', -50, 'Investments'), t('mc', '2027-01-05', 'Dinheiro reservado Cofrinho', -50), t('mc', '2027-01-05', 'Pix enviado Eu Mesmo da Silva', -50, 'Same person transfer'), t('nc', '2027-01-05', 'Pix enviado EU MESMO DA SILVA SERVICOS', -30, 'Services'), t('nc', '2027-01-05', 'Pix recebido Fulano', 50, '', 'CREDIT'),
    t('nk', '2027-01-05', 'Pagamento recebido', -500, 'Credit card payment', 'CREDIT'), t('nk', '2027-01-05', 'Loja 3/10', 10), t('nk', '2027-01-25', 'Futura', 10), t('nk', '2026-12-31', 'Antes', 10), t('z', '2027-01-05', 'Outro banco', 10)]), []);
  // saque, devolução e compra parcelada aparecem; a parcelada vale o total
  let r = C([t('nc', '2027-01-04', 'Saque 24h', -40, 'Same person transfer - CASH'), t('nk', '2027-01-06', 'Loja', -15, '', 'CREDIT'), t('nk', '2027-01-05', 'Loja 1/3', 33.33), t('nk', '2027-01-03', 'Mercadinho', 9, 'Groceries')]);
  assert.deepEqual(r.map((x) => [x.tipo, x.total, x.parcelas, x.onde, x.cat]), [['estorno', 15, 1, 'k:k-nubank', ''], ['gasto', 99.99, 3, 'k:k-nubank', ''], ['gasto', 40, 1, 'c:c-nubank', ''], ['gasto', 9, 1, 'k:k-nubank', 'mercado--0']]);
  // cada lançamento explica um movimento só: duas corridas iguais, uma lançada, sobra uma; cartão e débito não se confundem
  const duas = [t('nk', '2027-01-05', '99', 4.9), t('nk', '2027-01-05', '99', 4.9)]; assert.equal(C(duas, { lancs: [g({ id: '1', data: '2027-01-06', valor: 4.9, cartaoId: 'k-nubank' })] }).length, 1); assert.equal(C(duas, { lancs: [g({ id: '1', data: '2027-01-05', valor: 4.9, contaId: 'c-nubank' })] }).length, 2); assert.equal(C(duas, { lancs: [g({ id: '1', data: '2027-01-10', valor: 4.9, cartaoId: 'k-nubank' })] }).length, 2);
  // o gasto que nasceu do banco continua casado depois de corrigir valor, dia e pagamento, e ensina a categoria
  const L = [g({ id: '1', data: '2027-01-12', valor: 3, contaId: 'c-mp', banco: { d: '2027-01-05', v: 4.9, o: 'k:k-nubank', p: '99' } })]; r = C(duas, { lancs: L }); assert.deepEqual([r.length, r[0].cat], [1, 'n-lazer']);
  assert.equal(C([t('nk', '2027-01-05', 'Loja 1/3', 33.33)], { lancs: [1, 2, 3].map((i) => g({ id: 'p' + i, data: `2027-0${i}-05`, valor: i < 3 ? 33.33 : 33.34, cartaoId: 'k-nubank', parcela: { n: i, total: 3, totalValor: 100 } })) }).length, 0);
  // ignorados e "sempre"
  assert.equal(C(duas, {}, { ign: [{ conta: 'k:k-nubank', data: '2027-01-05', valor: 4.9 }] }).length, 1); assert.equal(C(duas, {}, { sempre: ['99'] }).length, 0);
  // assinatura do cartão se explica sozinha, mesmo em outro dia e com preço um pouco diferente; preço igual sem o nome não basta
  assert.deepEqual(C([t('nk', '2027-01-19', 'Pg *FilmesPlus', 24), t('nk', '2027-01-19', 'Bar', 20)]).map((x) => x.nome), ['Bar']);
  // conta de Próximos: só sugere; paga com o valor do banco, some. Pagamento de fatura só aparece se houver uma em aberto
  const luz = [t('nc', '2027-01-14', 'Pagamento efetuado|ENERGIA SA', -112), t('nc', '2027-01-14', 'Pix enviado Fulano', -112)]; r = C(luz); assert.deepEqual(r.map((x) => x.agenda?.x.id || null).sort(), ['luz', null]);
  assert.equal(C(luz, { lancs: [{ id: 'pg|luz|2027-01', tipo: 'pg', fixaId: 'luz', data: '2027-01-14', valor: 112 }] }).length, 1);
  const pf = [t('nc', '2027-01-07', 'Pagamento de fatura', -480)]; r = C(pf); assert.deepEqual([r[0].tipo, r[0].agenda.x.id, r[0].agenda.mes], ['fatura', 'fat-k-nubank', '2027-01']); assert.equal(C(pf, { lancs: [{ id: 'pg|fat-k-nubank|2027-01', tipo: 'pg', data: '2027-01-07', valor: 480 }] }).length, 0);
  // fatura fechada: a parte já contratada absorve a diferença; vencimento empurrado por feriado continua no mês certo
  const ff = (venc, total, o, h) => B.faturasFechadas({ nk: [{ vencimento: venc, total }], mc: { erro: 'x' } }, mapa, fin(o, h)).map((x) => [x.m, x.app, x.base]), nova = { lancs: [g({ id: '1', data: '2026-12-30', valor: 60, cartaoId: 'k-nubank', fatura: '2027-01' })] };
  assert.deepEqual(ff('2027-01-09', 590, nova, '2027-01-02'), [['2027-01', 560, 530]]); assert.deepEqual(ff('2027-01-08', 560, nova, '2027-01-02'), []); assert.deepEqual(ff('2027-01-08', 50, nova, '2027-01-02'), [['2027-01', 560, -10]]); assert.deepEqual(ff('2027-01-08', 590, nova, '2027-01-09'), []); assert.deepEqual(ff('2027-03-08', 9, {}, '2027-03-02'), []);
  // caixinha: sem resposta ou sem nada ativo não vira saldo zero
  assert.deepEqual([{}, { investimentos: null }, { investimentos: [] }, { investimentos: [{ status: 'ACTIVE', saldo: 1.1 }, { status: 'ACTIVE', saldo: 2.2 }, { status: 'TOTAL_WITHDRAWAL', saldo: 9 }] }].map(B.guardadoNoBanco), [null, null, null, 3.3]);
  console.log('banco ok'); }

// v2.50.0: Treino, números da natação
{ const ler = (f) => fs.readFileSync(new URL('../js/servicos/' + f, import.meta.url), 'utf8').replace(/^import .*$/gm, ''), rel = ler('relogio-servico.js'), pega = (n) => { const i = rel.indexOf('export function ' + n); return rel.slice(i, rel.indexOf('\n}', i) + 2); };
  const sem = `const somaDias=(s,n)=>{const d=new Date(s+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};const inicioSemana=(s)=>somaDias(s,-new Date(s+'T12:00Z').getUTCDay());`;
  const N = await import('data:text/javascript,' + encodeURIComponent(sem + pega('lerTempo') + ';' + pega('lerValor') + ';' + ler('natacao.js')));
  assert.equal(N.lerRitmo('2:05'), 125); assert.equal(N.lerRitmo(`2'05"`), 125); assert.equal(N.lerRitmo(''), null); assert.equal(N.mmss(119.7), '2:00');
  let c = N.conferirTreino('natacao', { minutos: '45', dist: '1.500', piscina: '25', ritmo: '2:05', crawlM: '1000', crawlS: '42' });
  assert.deepEqual([c.minutos, c.rel, c.erros], [45, { dist: 1500, piscina: 25, ritmo: 125, est: { crawl: { m: 1000, s: 42 } } }, {}]);
  c = N.conferirTreino('natacao', { minutos: '', dist: '500', crawlM: '600', costasS: '40', fcm: '150', fcx: '140', ritmo: 'x' });
  assert.deepEqual(Object.keys(c.erros).sort(), ['costasM', 'dist', 'fcx', 'minutos', 'ritmo']);
  const t = (data, dist, ritmo, extra = {}) => ({ data, minutos: 40, rel: { dist, ritmo, piscina: 25, ...extra } });
  const L = [t('2027-01-05', 1000, 130), t('2027-01-07', 100, 90), t('2027-01-12', 1200, 126), t('2027-01-14', 1200, 128)], r = Object.fromEntries(N.recordes(L).map((x) => [x.k, [x.v, x.data]]));
  assert.deepEqual(r.dist, [1200, '2027-01-12']); assert.deepEqual(r.ritmo, [126, '2027-01-12']); assert.deepEqual(r.mes, [3500, '2027-01']); assert.deepEqual(r.voltas, [48, '2027-01-12']);
  assert.equal(N.ritmoDe({ minutos: 40, rel: { dist: 2000 } }), 120); assert.equal(N.ritmoDe({ minutos: 40 }), null);
  assert.equal(N.constancia(L, '2027-01-18', 2).seq, 2); assert.equal(N.constancia(L, '2027-01-14', 2).seq, 2); assert.equal(N.constancia(L, '2027-01-26', 2).seq, 0);
  assert.equal(N.porEstilo([t('2027-01-05', 1000, 130, { est: { crawl: { m: 600, s: 40 } } })])[0].pct, 60); }

// v2.53.2: check-in do Trabalho com período exato
{ const s = fs.readFileSync(new URL('../js/servicos/trabalho-servico.js', import.meta.url), 'utf8'), pega = (n) => { const i = s.indexOf('export function ' + n); return s.slice(i, s.indexOf(n === 'sobrepostos' ? '\n' : '\n}\n', i) + 2); };
  const T = await import('data:text/javascript,' + encodeURIComponent('const vivo=(x)=>x&&!x.excluido;' + ['planejadoNo', 'repartir', 'sobrepostos'].map((n) => pega(n).replace(/\/$/, '')).join('\n')));
  assert.deepEqual(T.repartir(570, 750, [], 1), [[[570, 750]]]); assert.deepEqual(T.repartir(570, 750, [], 2), [[[570, 660]], [[660, 750]]]);
  assert.deepEqual(T.repartir(570, 750, [[600, 660]], 1), [[[570, 600], [660, 750]]]); assert.deepEqual(T.repartir(570, 750, [[500, 800]], 2), [[], []]); assert.deepEqual(T.repartir(570, 750, [], 0), []);
  assert.equal(T.repartir(0, 100, [], 7).flat().reduce((a, [i, f]) => a + f - i, 0), 100);
  assert.equal(T.sobrepostos([[600, 660], [570, 600]]), false); assert.equal(T.sobrepostos([[570, 700], [580, 590], [650, 720]]), true);
  assert.deepEqual(T.planejadoNo([{ data: 'd', ini: 540, dur: 60, tarefaId: 'a' }, { data: 'd', ini: 720, dur: 90, tarefaId: 'a' }], 'd', 570, 750), { a: [[570, 600], [720, 750]] });
  const F = (await import('data:text/javascript,' + encodeURIComponent(s.split('\n').find((l) => l.startsWith('export const fimBloco'))))).fimBloco, b = { data: 'h', ini: 570, dur: 60, aberto: true };
  assert.deepEqual([F(b, 'h', 700), F(b, 'h', 500), F(b, 'outro', 700), F({ ...b, aberto: false }, 'h', 700)], [700, 630, 630, 630]); console.log('check-in ok'); }
