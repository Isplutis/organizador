// Rádio do dia: escolhe 1–3 Chamados. Puro (sem banco) para poder testar.
import { RADIO } from './config.js';
import { sorte } from './motor.js';

const pdt = (s) => new Date(s + 'T12:00');
const ds = (d) => d.toISOString().slice(0, 10);
const somaDias = (s, n) => { const d = pdt(s); d.setDate(d.getDate() + n); return ds(d); };
export const segundaDe = (s) => somaDias(s, -((pdt(s).getDay() + 6) % 7));
const periodoDe = (c, s) => (c.periodo === 'mes' ? [s.slice(0, 8) + '01', ds(new Date(+s.slice(0, 4), +s.slice(5, 7), 0, 12))] : [segundaDe(s), somaDias(segundaDe(s), 6)]);

// feitos: [{ chamadoId, data }] · radios: { data: { ids } } (dias anteriores) · adiadosPara: ids empurrados para este dia
export function sortearRadio(dia, chamados, { feitos = [], radios = {}, adiadosPara = [] } = {}) {
  const ativos = chamados.filter((c) => c.ativo !== false && !c.excluido);
  const fds = [0, 6].includes(pdt(dia).getDay());
  const base = fds ? RADIO.fimSemana : RADIO.util;
  const ontem = radios[somaDias(dia, -1)]?.ids || [];
  const cand = [];
  for (const c of ativos) {
    if (adiadosPara.includes(c.id)) continue;
    const [ini, fim] = periodoDe(c, dia);
    const feitosP = feitos.filter((f) => f.chamadoId === c.id && f.data >= ini && f.data <= fim).length;
    const falta = (c.vezes || 1) - feitosP;
    if (falta <= 0) continue;
    // dias preferidos (0 = domingo): só entra nesses dias, e a urgência conta só os que restam
    const dow = pdt(dia).getDay();
    if (c.dias?.length && !c.dias.includes(dow)) continue;
    let diasRest = 0;
    for (let s = dia; s <= fim; s = somaDias(s, 1)) if (!c.dias?.length || c.dias.includes(pdt(s).getDay())) diasRest++;
    const urg = falta / diasRest;                  // 1 = precisa ser hoje
    const rep = ontem.includes(c.id) ? 0.4 : 1;   // evita repetir o de ontem
    cand.push({ id: c.id, urg, score: urg * rep + (c.dias?.length ? 0.5 : 0) + sorte(dia + '|' + c.id) * 0.35 }); // dia certo tem prioridade
  }
  cand.sort((a, b) => b.score - a.score);
  // quantidade do dia: o que falta no período dividido pelos dias restantes (arredondado), entre o mínimo e o teto
  const demanda = cand.reduce((a, x) => a + Math.min(1, x.urg), 0);
  const obrig = cand.filter((x) => x.urg >= 1).length;
  const n = Math.max(0, Math.min(RADIO.max - adiadosPara.length, Math.max(base, obrig, Math.round(demanda))));
  return [...adiadosPara, ...cand.slice(0, n).map((x) => x.id)];
}

// Candidatos para trocar um Chamado de hoje (os que não estão no rádio e ainda faltam no período)
export function opcoesTroca(dia, chamados, ids, feitos = []) {
  return chamados.filter((c) => c.ativo !== false && !c.excluido && !ids.includes(c.id)).filter((c) => {
    const [ini, fim] = periodoDe(c, dia);
    return feitos.filter((f) => f.chamadoId === c.id && f.data >= ini && f.data <= fim).length < (c.vezes || 1);
  });
}
