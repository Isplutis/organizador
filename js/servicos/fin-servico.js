// Finanças: o que o resto do app usa. Os números vêm do Reconstrução (resumo-servico.js) desde a v2.55.0.
// Os registros das telas antigas (tabelas f*) continuam no aparelho e no Drive, cifrados, sem nenhuma tela que os altere.
import { temChave, criptoAtivo } from '../cripto-nucleo.js';

export const fmtR = (n, dec = 2) => { const x = Number((Number(n) || 0).toFixed(dec)) || 0; return (x < 0 ? '−' : '') + 'R$ ' + Math.abs(x).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
export const desbloqueadoRecente = () => temChave() || !criptoAtivo();
