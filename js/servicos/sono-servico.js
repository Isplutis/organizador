// Sono: a meta (também usada na Revisão da noite) e a duração das noites antigas. As noites novas ficam em relogio-servico.js.
import { db, agora } from '../db.js';

export const META_PADRAO = 480; // 8 h
export const minutosEntre = (a, b) => Math.round((new Date(b) - new Date(a)) / 60000);
export const fmtDur = (m) => m == null || isNaN(m) ? '—' : `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, '0')}`;
export async function lerMeta() { return (await db.meta.get('sonoMeta'))?.minutos || META_PADRAO; }
export async function salvarMeta(minutos) { await db.meta.put({ chave: 'sonoMeta', minutos, atualizadoEm: agora() }); }
