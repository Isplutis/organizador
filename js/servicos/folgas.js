// Dias sem trabalho em dia útil (v2.47.0): feriados nacionais (cada um liga e desliga) e folgas avulsas.
// Num dia de folga: sem missões, check-ins e lembretes do Trabalho, e "Trabalho: abrir e fechar" e "Revisão da semana" saem da Rotina.
// Meta 'folgas' { dias: { 'AAAA-MM-DD': true | false }, nomes: { dia: nome } } sincroniza; só guarda o que foge do padrão abaixo.
import { shallowRef } from '../../lib/vue.esm-browser.prod.js';
import { db, agora, liveQuery } from '../db.js';

// [data, nome, ligado de fábrica]. Só os que caem em dia útil. shortcut: lista até 2027, acrescentar 2028 no fim do ano que vem.
export const FERIADOS = [['2026-12-25', 'Natal', true], ['2027-01-01', 'Ano-Novo', true], ['2027-02-08', 'Segunda de Carnaval', false], ['2027-02-09', 'Carnaval', false], ['2027-03-26', 'Sexta-feira Santa', true],
  ['2027-04-21', 'Tiradentes', true], ['2027-05-27', 'Corpus Christi', false], ['2027-09-07', 'Independência', true], ['2027-10-12', 'Nossa Senhora Aparecida', true],
  ['2027-11-02', 'Finados', true], ['2027-11-15', 'Proclamação da República', true]];
const PADRAO = Object.fromEntries(FERIADOS.map(([d, , on]) => [d, on]));
// itens da Rotina que só existem em dia de trabalho
export const DO_TRABALHO = ['r27-abrir', 'r27-revisao'];

const cfg = shallowRef({ dias: {}, nomes: {}, tipo: {} });
liveQuery(async () => {
  const c = await db.meta.get('folgas');
  // o tipo de dia escolhido no Bom dia também decide: Folga ou Doente tira o trabalho; qualquer outro mantém
  const pl = await db.meta.where('chave').startsWith('diaPlano-').toArray();
  return { dias: c?.dias || {}, nomes: c?.nomes || {}, tipo: Object.fromEntries(pl.filter((p) => !p.dispensado && p.tipo).map((p) => [p.chave.slice(9), ['folga', 'doente'].includes(p.tipo)])) };
}).subscribe({ next: (v) => { cfg.value = v; }, error: (e) => console.error('[folgas]', e) });

export const ehFolga = (d) => cfg.value.dias[d] ?? cfg.value.tipo[d] ?? PADRAO[d] ?? false;
export const ehUtil = (d) => ![0, 6].includes(new Date(d + 'T12:00').getDay()) && !ehFolga(d);
export const nomeFolga = (d) => cfg.value.nomes[d] || FERIADOS.find(([x]) => x === d)?.[1] || 'Folga';
export async function marcarFolga(dia, on, nome = '') {
  const c = (await db.meta.get('folgas')) || { chave: 'folgas', dias: {}, nomes: {} };
  await db.meta.put({ ...c, dias: { ...c.dias, [dia]: !!on }, nomes: nome ? { ...c.nomes, [dia]: nome } : c.nomes, atualizadoEm: agora() });
}
// de hoje em diante, para a lista da tela: feriados + folgas avulsas
export const proximasFolgas = (hoje) => [...new Set([...FERIADOS.map(([d]) => d), ...Object.keys(cfg.value.dias)])].filter((d) => d >= hoje).sort().map((d) => ({ d, nome: nomeFolga(d), on: ehFolga(d) }));
