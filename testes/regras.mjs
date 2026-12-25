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
// v2.49.0: teto do cartão, faturas antigas, "posso gastar" e plano do ano
{ const T = await import('data:text/javascript,' + encodeURIComponent(fs.readFileSync(new URL('../js/servicos/fin-teto.js', import.meta.url), 'utf8')));
  const g = (o) => ({ tipo: 'desp', cartaoId: 'k', data: '2027-01-10', fatura: '2027-02', valor: 100, valorBRL: 100, ...o });
  assert.deepEqual([g(), g({ parcela: { n: 1, total: 3, totalValor: 300 } }), g({ parcela: { n: 2, total: 3 } }), g({ parcBanco: { n: 4, total: 6 } }), g({ parcBanco: { n: 1, total: 6 } }), g({ fixaId: 'f' }), g({ tipo: 'rec' }), g({ excluido: true }), { tipo: 'transf', valorDe: 9 }].map(T.valorNovo), [100, 300, 0, 0, 600, 0, -100, 0, 0]);
  assert.equal(T.usoCartao([g(), g({ cartaoId: null, contaId: 'c' })]), 100);
  assert.deepEqual([[1049, 1500], [1050, 1500], [1349, 1500], [1350, 1500], [1500, 1500], [1500.01, 1500], [0, 0], [1, 0]].map(([u, t]) => T.nivelTeto(u, t).txt), ['dentro do teto', 'passou de 70%', 'passou de 70%', 'passou de 90%', 'passou de 90%', 'passou do teto', 'dentro do teto', 'passou do teto']);
  const venc = (k, f) => f + '-20', K = [{ id: 'k' }];
  // vencem em fevereiro: compra de janeiro e parcela antiga; compra nova de fevereiro já conta no dia a dia; fixa e pagamento ficam fora
  assert.equal(T.faturasAntigas([g(), g({ data: '2027-02-05', parcela: { n: 2, total: 3 } }), g({ data: '2027-02-01' }), g({ fixaId: 'f' }), g({ fatura: '2027-03' }), g({ tipo: 'rec', valor: 30, valorBRL: 30 })], K, '2027-02', venc), 170);
  const P = [{ id: 'ano|2027', teto: { '2027-01': 1500, '2027-06': 0 }, aporte: { '2027-01': 800 } }, { id: '2027-03|tudo', renda: 5 }];
  const jan = T.planoDoMes(P, '2027-01', '2027-01|tudo', 4000); assert.deepEqual([jan.guardar, jan.teto, jan.faturas], [800, 1500, 4000]);
  assert.equal(T.contaDoMes(10000, 5000, jan).lim, 1700); assert.equal(T.planoDoMes(P, '2027-06', 'x', 0).teto, 0);
  assert.deepEqual(T.planoDoMes(P, '2027-03', '2027-03|tudo', 9), P[1]); const antes = T.contaDoMes(100, 20, { guardar: 10 }); assert.equal(antes.lim, 70); assert.equal(antes.v(g({ parcela: { n: 2, total: 3 } })), 100);
  const topo = (id) => ({ id, nome: id }); assert.deepEqual(T.dividir([g({ categoriaId: 'mercado' }), g({ categoriaId: 'lazer' }), g({ categoriaId: 'lazer', ess: 'e' })], topo), { e: 200, s: 100, total: 300, pct: 33 });
  assert.equal(T.sugerirCombinado(336.2, 444.65, 14), 220); assert.equal(T.sugerirCombinado(100, null, 5), 90); assert.equal(T.sugerirCombinado(100, -5, 5), 0);
  assert.deepEqual(T.projetar('2027', { '2027-02': 100, '2027-03': 50 }, 1000, '2027-02', 40).slice(0, 3).map((p) => p.total), [null, 1060, 1110]);
  console.log('teto ok'); }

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
