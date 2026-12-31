// Tião Retrovisor (v2.23.0): conversa de 1 por dia no balcão, confiança de 0 a 5 canecas, pedidos e o arco dele.
// Tudo é recalculado das conversas gravadas (meta 'taverna', sincroniza) e do histórico do jogo: nunca tira recursos.
import { db, agora } from '../db.js';
import { somaDias } from '../servicos/rotina-servico.js';
import { PERGUNTAS, PEDIDOS, PEDIDO_OPS, LEMBRANCAS, ARCO, FINAIS, abertura } from '../dados/taverneiro.js';

export const NOME = 'Tião Retrovisor';
const LIMIARES = [0, 3, 8, 15, 24, 35]; // pontos para 0..5 canecas
const SUMIDO = 4; // dias sem aparecer antes de a confiança começar a cair (1 ponto por dia)
const dif = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);

// a conversa de número i (a cada 6, um pedido)
export function conversaDe(i) {
  if (i % 6 === 5) { const p = PEDIDOS[Math.floor(i / 6) % PEDIDOS.length]; return { pedido: p, txt: p.txt, ops: PEDIDO_OPS.map(([t, r]) => ({ t, r: 0, s: 1, fala: r })) }; }
  const [txt, ops] = PERGUNTAS[(i - Math.floor(i / 6)) % PERGUNTAS.length];
  return { txt, ops: ops.map(([t, s, r, fala]) => ({ t, s, r, fala })) };
}

export async function lerTaverna() { return (await db.meta.get('taverna')) || { chave: 'taverna', conversas: {} }; }
async function salvar(mud) { const t = await lerTaverna(); await db.meta.put({ ...t, ...mud, chave: 'taverna', atualizadoEm: agora() }); }
// Perguntas que os registros conseguem conferir: [resposta afirmativa, prova]. A prova devolve true, false ou null (sem registro: vale a palavra dele).
const vivos = (l) => l.filter((x) => !x.excluido), doDia = async (tab, d) => vivos(await db[tab].where('data').equals(d).toArray());
const PROVAS = {
  'O suficiente.': async (d) => { const m = (await db.sDia.get(d + '|relogio'))?.real; return m == null ? null : m >= 420; }, // 7 h
  'Comeu e pediu mais.': async (d) => (await doDia('luaReg', d)).some((r) => r.tipo === 'refeicao') || null,
  'Dentro do combinado.': async (d) => { const D = (await db.meta.get('finJogo'))?.dias || {}, v = Array.from({ length: new Date(d + 'T12:00').getDay() + 1 }, (_, i) => D[somaDias(d, -i)]).filter((x) => x != null); return v.length ? v.every(Boolean) : null; },
  'Estudei.': async (d) => (await doDia('sessoes', d)).length > 0 || (await db.marcacoes.where('data').equals(d).toArray()).some((m) => ['r27-pos', 'r27-duo'].includes(m.atividadeId) && m.valor === 'f') || null,
  'Água, juro.': async (d) => (await doDia('agua', d)).reduce((a, x) => a + (+x.ml || 0), 0) >= 1000 || null
};
export async function sinceridade(ops, op, dia) {
  const sim = ops.findIndex((o) => PROVAS[o.t]); if (sim < 0) return null;
  const v = await PROVAS[ops[sim].t](dia); return v == null ? null : +(v === (op === sim));
}
export async function responder(dia, op, ops = []) { const s = await sinceridade(ops, op, dia), t = await lerTaverna(); await salvar({ conversas: { ...(t.conversas || {}), [dia]: s == null ? { op } : { op, s } } }); }
export async function verCapitulo(n) { const t = await lerTaverna(); await salvar({ vistos: [...new Set([...(t.vistos || []), n])] }); }
export const marcarPremio = () => salvar({ premio5: true });

// estado do Tião hoje
export function estadoTaverna(t, E, hoje, nome = 'Bernardo') {
  const conv = t?.conversas || {}, dias = Object.keys(conv).filter((d) => d <= hoje && conv[d]?.op != null).sort();
  const fechado = (d) => E.historico.find((h) => h.data === d && !h.aberto);
  let pts = 0, rumo = 0, ant = null; const lembrancas = [], pedidos = [];
  const sumir = (a, b) => { const g = dif(a, b); if (g > SUMIDO) pts = Math.max(0, pts - (g - SUMIDO)); };
  dias.forEach((d, i) => {
    if (ant) sumir(ant, d);
    const c = conversaDe(i), op = c.ops[conv[d].op];
    if (c.pedido) {
      pts += 1;
      if (conv[d].op === 0) { const h = fechado(d), ok = !!h && h.moral != null && h.moral >= c.pedido.min;
        pedidos.push({ data: d, ok, aberto: !h, p: c.pedido }); if (ok) { pts += 4; if (lembrancas.length < LEMBRANCAS.length) lembrancas.push(LEMBRANCAS[lembrancas.length]); } }
    } else if (op) { pts += (conv[d].s ?? op.s) ? 2 : 1; rumo += op.r || 0; }
    ant = d;
  });
  if (ant && ant < hoje) sumir(ant, hoje);
  const canecas = LIMIARES.filter((l) => pts >= l).length - 1;
  const prox = LIMIARES[canecas + 1] ?? null;
  // conversa de hoje (já respondida ou não)
  const idxHoje = conv[hoje]?.op != null ? dias.indexOf(hoje) : dias.length;
  const hojeC = conversaDe(idxHoje), resp = conv[hoje]?.op != null ? hojeC.ops[conv[hoje].op] : null;
  // o último dia fechado (comentário dele) e o aviso dos Ocos na véspera (2 canecas)
  const ult = [...E.historico].reverse().find((h) => !h.aberto && !h.viagem && h.data < hoje);
  const v = E.ocosHoje?.v || 0, aviso = canecas >= 2 && v >= 55 && v < 75;
  const fala = abertura({ nome, canecas, ontem: ult, ocos: v, aviso });
  // pedido de ontem: ele comenta o resultado
  const pedOntem = pedidos.find((p) => p.data === somaDias(hoje, -1) && !p.aberto);
  // arco: capítulos liberados pela região e pela confiança; o final no Farol
  const regiao = E.postoInfo?.regiao ?? 0, vistos = new Set(t?.vistos || []);
  const capitulos = ARCO.map(([req, txt], n) => ({ n, txt, req, livre: n <= regiao && canecas >= req })).filter((c) => c.livre);
  if (E.posto >= 100) capitulos.push({ n: 10, livre: true, txt: canecas >= 5 ? (rumo > 0 ? FINAIS.estrada : FINAIS.balcao) : FINAIS.curto });
  const novo = capitulos.find((c) => !vistos.has(c.n)) || null;
  return { lidos: capitulos.filter((c) => vistos.has(c.n)), canecas, pts, prox, rumo, fala, hojeC, resp, respondeu: !!resp, lembrancas, pedidos, pedOntem, capitulos, novo, aviso,
    fiado: canecas >= 4, premio: canecas >= 5 && !t?.premio5 };
}
